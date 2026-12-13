// Structural + shell-syntax gate for the continuous security workflows.
// Every `run:` block is parsed by `bash -n`; schedules, least-privilege
// permissions, protected-environment gating and non-secret artifacts are asserted.
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const yaml = require("js-yaml");

let checks = 0;
const failures = [];
function ok(cond, message) { checks += 1; if (!cond) failures.push(message); }

const FILES = [
  ".github/workflows/security-daily.yml",
  ".github/workflows/security-weekly.yml",
  ".github/workflows/security-monthly.yml",
  ".github/workflows/security-supabase-drift.yml",
];
const docs = new Map(FILES.map((f) => {
  const raw = readFileSync(f, "utf8");
  return [f, { raw, doc: yaml.load(raw, { schema: yaml.CORE_SCHEMA }) }];
}));
const triggers = (doc) => doc?.on ?? doc?.true ?? {};
const jobsOf = (doc) => Object.entries(doc?.jobs ?? {});
const CRON_RE = /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/;

for (const [file, { doc }] of docs) {
  const on = triggers(doc);
  ok(Boolean(on.workflow_dispatch !== undefined), `${file}: supports manual verification via workflow_dispatch`);
  const inputs = on.workflow_dispatch?.inputs ?? {};
  ok(!Object.keys(inputs).some((k) => /pass(word|phrase)|secret|token|api[_-]?key|credential/i.test(k)), `${file}: no credential travels as a dispatch input`);

  for (const [name, job] of jobsOf(doc)) {
    ok(job?.["continue-on-error"] !== true, `${file}#${name}: job does not swallow failures`);
    for (const [index, step] of (job?.steps ?? []).entries()) {
      ok(step?.["continue-on-error"] !== true, `${file}#${name}[${index}]: step does not swallow failures`);
      if (typeof step?.run !== "string") continue;
      ok(!step.run.includes("${{"), `${file}#${name}[${index}]: run script uses env vars, never inline \${{ }} interpolation`);
      ok(!/<<-?\s*['"]?[A-Z_]+/i.test(step.run), `${file}#${name}[${index}]: no heredoc (the class of bug test-workflow-shell-steps exists for)`);
      ok(!/curl[^|]*\|\s*(ba|z|)sh/.test(step.run), `${file}#${name}[${index}]: never pipes a remote script into a shell`);
      const syntax = spawnSync("bash", ["-n"], { input: step.run, encoding: "utf8" });
      ok(syntax.status === 0, `${file}#${name}[${index}]: bash -n accepts the run script${syntax.status === 0 ? "" : ` — ${syntax.stderr}`}`);
    }
  }

  const uploads = jobsOf(doc).flatMap(([, j]) => (j?.steps ?? []).filter((s) => String(s?.uses ?? "").startsWith("actions/upload-artifact@")));
  for (const up of uploads) {
    ok(String(up.if ?? "").includes("always()"), `${file}: evidence uploads even when a gate fails`);
    ok(Number(up.with?.["retention-days"]) >= 30, `${file}: evidence retention is explicit (>=30d)`);
  }
}

// Cadences.
{
  const daily = triggers(docs.get(FILES[0]).doc).schedule;
  const weekly = triggers(docs.get(FILES[1]).doc).schedule;
  const monthly = triggers(docs.get(FILES[2]).doc).schedule;
  ok(Array.isArray(daily) && CRON_RE.test(daily[0].cron) && daily[0].cron.endsWith(" * * *"), "daily workflow really schedules every day");
  ok(Array.isArray(weekly) && CRON_RE.test(weekly[0].cron) && weekly[0].cron.endsWith(" * * 1"), "weekly workflow really schedules on Mondays");
  ok(Array.isArray(monthly) && CRON_RE.test(monthly[0].cron) && /^\S+\s+\S+\s+1\s+\*\s+\*$/.test(monthly[0].cron), "monthly workflow really schedules on day 1 of each month");
  ok(triggers(docs.get(FILES[0]).doc).push?.branches?.includes("main"), "daily sentinel also verifies production after relevant main pushes");
  ok(Boolean(triggers(docs.get(FILES[0]).doc).pull_request), "secret-free sentinel smoke runs on monitoring PRs");
  ok(!triggers(docs.get(FILES[1]).doc).pull_request && !triggers(docs.get(FILES[2]).doc).pull_request, "weekly/monthly schedules cannot be triggered by an untrusted PR");
}

// Protected Supabase gate.
{
  const { doc, raw } = docs.get(FILES[3]);
  const job = doc.jobs["supabase-drift"];
  ok(job?.environment?.name === "security-monitoring", "Management API PAT sits behind the protected security-monitoring environment");
  const steps = job.steps;
  const guardIndex = steps.findIndex((s) => String(s.run ?? "").includes("::error"));
  const remoteIndex = steps.findIndex((s) => String(s.run ?? "").includes("supabase-remote.mjs"));
  const diffIndex = steps.findIndex((s) => String(s.run ?? "").includes("supabase-baseline.mjs diff"));
  ok(guardIndex >= 0 && guardIndex < remoteIndex, "empty-credential ::error guard runs before any API call");
  ok(/\[ -z "\$\{SUPABASE_ACCESS_TOKEN:-\}" \]/.test(steps[guardIndex]?.run ?? ""), "guard names SUPABASE_ACCESS_TOKEN explicitly");
  ok(remoteIndex >= 0 && diffIndex > remoteIndex, "snapshot is captured before the drift diff");
  ok(/--auth-config logs\/auth-config-reduced\.json/.test(steps[diffIndex]?.run ?? ""), "diff always receives the reduced Auth config (no Auth blind spot)");
  const artifactPaths = steps.filter((s) => String(s.uses ?? "").startsWith("actions/upload-artifact@")).map((s) => String(s.with?.path ?? "")).join("\n");
  ok(!artifactPaths.includes("supabase-current.json") && !artifactPaths.includes("auth-config.json"), "raw database/Auth payloads are not published as artifacts");
  ok(raw.includes("contents: read"), "drift workflow is read-only on the repository");
}

// Callers: explicit opt-in + honest NOT CONFIGURED path.
for (const file of FILES.slice(0, 3)) {
  const { doc } = docs.get(file);
  const caller = doc.jobs["supabase-drift"];
  const status = doc.jobs["supabase-status"];
  ok(caller?.uses === "./.github/workflows/security-supabase-drift.yml" && caller?.secrets === "inherit", `${file}: reuses the single protected drift workflow`);
  ok(String(caller?.if ?? "").includes("vars.SECURITY_MONITORING_SUPABASE_ENABLED == 'true'"), `${file}: drift job requires the explicit activation variable`);
  ok(String(status?.if ?? "").includes("!= 'true'"), `${file}: unconfigured state produces a visible status job, not a silent skip`);
  ok((status?.steps ?? []).some((s) => String(s.run ?? "").includes("::warning::") && String(s.run ?? "").includes("NOT CONFIGURED")), `${file}: unconfigured state is loudly labelled NOT CONFIGURED`);
  ok(doc.permissions?.contents === "read", `${file}: top-level token permission is contents:read`);
}
ok(String(docs.get(FILES[0]).doc.jobs["supabase-drift"].if).includes("pull_request"), "daily PR smoke never requests the production Management PAT");
{
  const sentinel = docs.get(FILES[0]).doc.jobs["production-sentinel"];
  const publish = sentinel.steps.find((s) => String(s.run ?? "").includes("gh pr comment"));
  ok(Boolean(publish) && publish.if === "always() && github.event_name == 'pull_request'", "sentinel evidence comment is restricted to pull_request smoke runs (no scheduled spam)");
  ok(sentinel.permissions?.contents === "read" && sentinel.permissions?.["pull-requests"] === "write" && sentinel.env?.GH_TOKEN === "${{ github.token }}", "PR evidence comment uses the ephemeral token with minimal pull-requests:write scope");
  ok(String(publish.run).includes('[ -f logs/production-sentinel.md ]'), "PR comment step tolerates an early failure without masking the sentinel verdict");
}

// Monthly report job: minimal scoped permissions, real API history.
{
  const job = docs.get(FILES[2]).doc.jobs["monthly-report"];
  ok(job.permissions?.actions === "read" && job.permissions?.contents === "write", "monthly report token is scoped to actions:read + contents:write only");
  ok(job.steps.some((s) => String(s.run ?? "").includes("monthly-report.mjs --days 30")), "monthly report covers a real 30-day window");
  ok(job.env?.GITHUB_TOKEN === "${{ github.token }}", "monthly report uses the ephemeral workflow token, never a stored PAT");
}

// Weekly preventive maintenance coverage.
{
  const steps = docs.get(FILES[1]).doc.jobs["dependencies-and-regression"].steps.map((s) => String(s.run ?? s.uses ?? "")).join("\n");
  for (const needle of ["npm ci", "dependency-sentinel.mjs", "npm run lint", "tsc --noEmit", "npm test", "test-ci-secret-hygiene.mjs", "dependabot.yml"]) {
    ok(steps.includes(needle), `weekly workflow covers ${needle}`);
  }
}

// Dependabot preventive updates.
{
  const d = yaml.load(readFileSync(".github/dependabot.yml", "utf8"), { schema: yaml.CORE_SCHEMA });
  ok(d.version === 2, "dependabot.yml schema version 2");
  const ecosystems = (d.updates ?? []).map((u) => u["package-ecosystem"]);
  ok(ecosystems.includes("npm") && ecosystems.includes("github-actions"), "Dependabot watches both npm and GitHub Actions");
  ok((d.updates ?? []).every((u) => u.schedule?.interval === "weekly"), "Dependabot cadence is weekly");
  const groups = (d.updates ?? []).flatMap((u) => Object.values(u.groups ?? {}));
  ok(groups.every((g) => !(g["update-types"] ?? []).includes("major")), "semver-major updates are never batched silently into minor/patch groups");
}

ok(existsSync("scripts/monitoring/sql/security-baseline.sql"), "read-only baseline SQL exists");
ok(existsSync("security/baseline/supabase-security-baseline.json"), "reviewed Supabase baseline JSON exists");
ok(existsSync("docs/SECURITY_MONITORING.md"), "monitoring runbook referenced by workflows exists");

const label = failures.length === 0 ? "✓" : "✗";
console.log(`\n${label} Monitoring workflows — ${checks - failures.length}/${checks} checks passed`);
if (failures.length) {
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
