// GitHub Actions shell steps are scripts, and a script that never ran is not a
// script that passed.
//
// This exists because "Publish the report" failed on every run of
// live-ai-verification.yml — including on main — with
//
//   warning: here-document at line 2 delimited by end-of-file (wanted `NODE')
//   syntax error: unexpected end of file
//
// The heredoc terminator was indented two spaces deeper than the block's base
// indent. YAML strips the block's common indent, so the terminator landed at
// column 2 and bash never recognised it: the whole step aborted, the summary was
// never written, and the job went red for a reason that had nothing to do with
// the product. Nothing caught it because nothing executed the step.
//
// So this test parses each workflow with the same YAML reader Actions uses,
// extracts every `run:` script that contains a heredoc, and EXECUTES it against
// fixture data, asserting it exits 0 and does its job.
//
//   node scripts/test-workflow-shell-steps.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync as fsExists } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const yaml = require("js-yaml");

let checks = 0;
const failures = [];
function ok(cond, message) {
  checks += 1;
  if (!cond) failures.push(message);
}

const WORKFLOWS = [
  ".github/workflows/live-ai-verification.yml",
  ".github/workflows/live-mcp-verification.yml",
  ".github/workflows/live-agent-verification.yml",
  ".github/workflows/exam-browser.yml",
  ".github/workflows/build-windows.yml",
];

const base = "/tmp/evalora-workflow-shell";

/** Every run: script in a workflow, flattened across jobs and steps. */
function runScripts(path) {
  const doc = yaml.load(readFileSync(path, "utf8"));
  const found = [];
  for (const [jobName, job] of Object.entries(doc.jobs ?? {})) {
    // Reusable-workflow jobs have `uses`, not `steps`; nothing to run there.
    for (const [index, step] of (job.steps ?? []).entries()) {
      if (typeof step.run === "string") {
        found.push({ jobName, index, name: step.name ?? `step ${index}`, script: step.run });
      }
    }
  }
  return found;
}

const HEREDOC = /<<-?\s*'?"?([A-Za-z_][A-Za-z0-9_]*)'?"?/;

for (const workflow of WORKFLOWS) {
  if (!fsExists(workflow)) continue;
  const scripts = runScripts(workflow);
  ok(scripts.length > 0, `${workflow}: has shell steps to check`);

  for (const entry of scripts) {
    const match = entry.script.match(HEREDOC);
    if (!match) continue;
    const terminator = match[1];

    // The terminator must be the first thing on its line, or bash will not see
    // it once YAML has stripped the block indent.
    const lines = entry.script.split("\n");
    const terminatorLines = lines.filter((l) => l.trimEnd() === terminator);
    ok(terminatorLines.length > 0,
      `${workflow} ${entry.jobName} "${entry.name}": heredoc ${terminator} has a line of its own`);
    for (const line of terminatorLines) {
      ok(line === terminator,
        `${workflow} ${entry.jobName} "${entry.name}": heredoc ${terminator} must not be indented (found ${line.length - line.trimStart().length} spaces) — bash only ends the heredoc at column 0`);
    }
  }
}

/* ── execute the publisher, which is the one that broke ─────────────────── */

const pubPath = join(base, "publish");
rmSync(pubPath, { recursive: true, force: true });
mkdirSync(pubPath, { recursive: true });

const workflowDoc = yaml.load(readFileSync(".github/workflows/live-ai-verification.yml", "utf8"));
const publishStep = workflowDoc.jobs.verify.steps.find((s) => s.name === "Publish the report");
ok(Boolean(publishStep), "live-ai-verification: the report publisher exists");

if (publishStep) {
  const fixture = {
    summary: { total: 3, passed: 2, failed: 1, by_area: { school: { passed: 2, failed: 1 } } },
    checks: [
      { area: "school", name: "get_school_structure returns the live school", passed: true },
      { area: "mcp", name: "a write to a foreign subject is refused", passed: false, detail: "denied" },
    ],
  };
  writeFileSync(join(pubPath, "ai-live-verification.json"), JSON.stringify(fixture));
  writeFileSync(join(pubPath, "step.sh"), publishStep.run);

  const summaryPath = join(pubPath, "summary.md");
  const result = spawnSync("bash", ["step.sh"], {
    cwd: pubPath,
    encoding: "utf8",
    env: { ...process.env, GITHUB_STEP_SUMMARY: summaryPath },
  });

  ok(result.status === 0,
    `the publisher must exit 0 (exit ${result.status}): ${(result.stderr ?? "").split("\n")[0]}`);

  const summaryExists = fsExists(summaryPath);
  ok(summaryExists, "the publisher writes a step summary");
  if (summaryExists) {
    const summary = readFileSync(summaryPath, "utf8");
    ok(summary.includes("2/3 checks passed"), "the summary reports the real pass ratio");
    ok(summary.includes("get_school_structure returns the live school"), "the summary lists each check");
    ok(summary.includes("**FAIL**"), "a failing check is marked FAIL in the summary");
  }

  // The step also echoes the whole report, which is the only channel left when
  // the artifact and the summary are both unreachable to the reader.
  const echoed = (result.stdout ?? "").trim().split("\n").pop() ?? "";
  let parsed = null;
  try {
    parsed = JSON.parse(echoed);
  } catch {
    parsed = null;
  }
  ok(parsed !== null && parsed.summary?.total === 3,
    "the publisher echoes the full report as JSON for readers who cannot reach the artifact");
}

/* ── and the missing-report branch must not fail the job ────────────────── */

const emptyPath = join(base, "empty");
rmSync(emptyPath, { recursive: true, force: true });
mkdirSync(emptyPath, { recursive: true });
if (publishStep) {
  writeFileSync(join(emptyPath, "step.sh"), publishStep.run);
  const summaryPath = join(emptyPath, "summary.md");
  const result = spawnSync("bash", ["step.sh"], {
    cwd: emptyPath,
    encoding: "utf8",
    env: { ...process.env, GITHUB_STEP_SUMMARY: summaryPath },
  });
  ok(result.status === 0, `the publisher must not fail when no report exists (exit ${result.status})`);
  ok(fsExists(summaryPath) && readFileSync(summaryPath, "utf8").includes("No report was produced"),
    "the missing-report branch says so in the summary");
}

rmSync(base, { recursive: true, force: true });

if (failures.length) {
  console.error(`\nworkflow-shell-steps: ${failures.length} FAILED of ${checks}`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`workflow-shell-steps: ${checks} checks passed`);
