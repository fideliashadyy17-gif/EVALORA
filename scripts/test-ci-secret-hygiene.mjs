// Nothing secret may travel as a workflow_dispatch input, and every
// secret-dependent validation must sit behind a protected path.
//
// This exists because phase6-authenticated.yml did exactly the wrong thing and
// said so in a comment: it took four account passwords as `workflow_dispatch`
// inputs, justified by "an input is readable by the run and by nobody else".
// That is not what a dispatch input is. On a PUBLIC repository the inputs of a
// run are readable from the runs API by anyone and are retained with the run
// record. They are not registered secrets, so GitHub masks nothing. The
// repository's own artifact scan could not see them, because it only read the
// files the job wrote — not the run record it wrote them from.
//
// The brief asks for the opposite arrangement, and it is the standard one:
//
//   * secret-free checks run automatically on every push and pull request;
//   * secret-dependent checks run through a protected path (environment with
//     required reviewers), reading SECRETS and never inputs;
//   * a missing secret produces a clear error naming it, never a silent skip;
//   * a publish run cannot be cancelled by an unrelated push.
//
//   node scripts/test-ci-secret-hygiene.mjs

import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const yaml = require("js-yaml");

const DIR = ".github/workflows";
let checks = 0;
const failures = [];
function ok(cond, message) {
  checks += 1;
  if (!cond) failures.push(message);
}

const files = readdirSync(DIR).filter((f) => f.endsWith(".yml") || f.endsWith(".yaml")).sort();
ok(files.length > 10, `workflows were found (${files.length})`);

const parsed = new Map();
for (const f of files) {
  const raw = readFileSync(join(DIR, f), "utf8");
  let doc;
  try {
    doc = yaml.load(raw, { schema: yaml.CORE_SCHEMA });
  } catch (error) {
    // The `on:` key parses as the boolean true under some schemas; js-yaml's
    // default schema keeps it as the string "on". Either way a failure to parse
    // is a real defect: Actions would refuse to load the file.
    failures.push(`${f} does not parse as YAML: ${error.message}`);
    checks += 1;
    continue;
  }
  parsed.set(f, { raw, doc });
}
ok(parsed.size === files.length, "every workflow parses");

/* ─────────────────────────────────────────────────────────────────────────────
 * 1. A credential must never be an input.
 * ────────────────────────────────────────────────────────────────────────── */

/** Names that are credentials wherever they appear. */
const CREDENTIAL = /pass(word|phrase)|secret|token|api[_-]?key|anon[_-]?key|service[_-]?role|private[_-]?key|credential/i;

for (const [f, { doc }] of parsed) {
  const dispatches = doc?.on?.workflow_dispatch ?? doc?.true?.workflow_dispatch;
  if (!dispatches) continue;
  const inputs = dispatches.inputs ?? {};
  for (const name of Object.keys(inputs)) {
    ok(
      !CREDENTIAL.test(name),
      `${f}: "${name}" is a credential passed as a workflow_dispatch input — ` +
        `inputs are readable from the runs API on a public repository and are retained with the run. ` +
        `Use an environment secret.`,
    );
  }
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 2. A workflow that consumes credentials must also gate on them.
 * ────────────────────────────────────────────────────────────────────────── */

// Jobs whose steps read a password/key from secrets must either sit behind an
// environment (the protected path) or fail loudly when the secret is empty.
for (const [f, { raw, doc }] of parsed) {
  const readsSecretCredential = /secrets\.[A-Z0-9_]*(PASSWORD|SECRET|TOKEN|KEY|ROLE)/.test(raw);
  if (!readsSecretCredential) continue;

  // Which credentials must sit behind an approval gate?
  //
  // The dividing line is privilege, not secrecy. Every value below is a secret
  // in the GitHub sense, but they are not equally dangerous:
  //
  //   PRIVILEGED — bypasses or grants authority:
  //     * a Supabase service-role key (ignores every RLS policy),
  //     * any account password (can act AS a person, including a Super Admin),
  //     * a live attempt token (bearer credential for a real examination).
  //     These must be environment secrets on a protected environment.
  //
  //   PUBLIC-BY-NATURE — the anon key, and NEXT_PUBLIC_* URLs:
  //     This key ships inside the browser bundle of the deployed application.
  //     Every visitor already has it; treating it as privileged is theatre. A
  //     build that renders a public page needs it and does not need a reviewer,
  //     so it is exempt from the gate — but it must not be joined by anything
  //     privileged, which is what the next check enforces.
  const PRIVILEGED = [
    /SUPABASE_SERVICE_ROLE_KEY/,
    /SERVICE_ROLE_KEY/,
    // Supabase Management API PAT: full project administration, not read-only.
    /SUPABASE_ACCESS_TOKEN/,
    /PHASE6_[A-Z_]*PASSWORD/,
    /SUPER_ADMIN_PASSWORD/,
    /AUTOSAVE_PROBE_ATTEMPT_TOKEN/,
    /GH_PAT/,
    /PRIVATE_KEY/,
  ];
  const mustBeProtected = PRIVILEGED.some((re) => re.test(raw));
  if (!mustBeProtected) continue;

  const jobs = Object.entries(doc?.jobs ?? {});
  const protectedJobs = jobs.filter(([, j]) => j?.environment?.name || typeof j?.environment === "string");
  // A gate is the step that stops the job when a required credential is absent.
  // It takes three shapes in this repository, and all three are the same
  // behaviour — refuse, and name what is missing:
  //
  //   1. inline shell guard   `if [ -z "${VAR:-}" ]; then ... ::error ...; exit 1`
  //   2. a presence output    a step sets available=false, a later step conditioned
  //                           on it emits ::error and exits 1
  //   3. a designated failure the harness reports `unavailable`, and a step
  //                           turns that into ::error and exit 1
  //
  // What is NOT accepted: a job that reaches its harness with the credential
  // empty and lets the harness exit 0, or that carries `continue-on-error` on
  // the credential path. Those are the silent skips this test exists to catch.
  const gates = jobs.filter(([, j]) => {
    const steps = j?.steps ?? [];
    const failsLoudly = steps.some((s) => {
      const text = `${s?.run ?? ""}\n${s?.if ?? ""}`;
      if (!/::error/.test(text)) return false;
      const namesCredential =
        /\[\s*-z\s+"?\$\{?[A-Za-z0-9_]+/.test(text) ||
        /available\s*(==|!=)/.test(text) ||
        /missing/.test(text) ||
        /unavailable/i.test(text) ||
        /not configured/i.test(text) ||
        /(PASSWORD|SERVICE_ROLE_KEY|TOKEN|KEY)\b/.test(text);
      return namesCredential;
    });
    const swallows = steps.some((s) => s?.["continue-on-error"] === true && /::error/.test(String(s?.run ?? "")));
    return failsLoudly && !swallows;
  });

  ok(
    protectedJobs.length > 0,
    `${f}: reads credential secrets but declares no \`environment:\`, so there is no approval gate`,
  );

  // A job holds a credential when a PRIVILEGED secret reaches it — through the
  // job's own `env:` or through any step's `env:`. Looking only at job-level env
  // missed the workflows that wire the key per step, which is most of them.
  const credentialJobs = jobs.filter(([, j]) => {
    const scope = JSON.stringify({ job: j?.env ?? {}, steps: (j?.steps ?? []).map((s) => s?.env ?? {}) });
    return /secrets\./.test(scope) && PRIVILEGED.some((re) => re.test(scope));
  });
  ok(credentialJobs.length > 0, `${f}: credential-holding jobs were identified`);

  for (const [name] of credentialJobs) {
    const job = doc.jobs[name];
    const isProtected = Boolean(job?.environment?.name || typeof job?.environment === "string");
    ok(isProtected, `${f}#${name}: holds privileged secrets without an environment gate`);
    ok(
      gates.some(([g]) => g === name),
      `${f}#${name}: must fail with a named error when a required secret is empty`,
    );
  }
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 3. No silent skip: a strict manual run must go red without credentials.
 * ────────────────────────────────────────────────────────────────────────── */

{
  const { raw } = parsed.get("exam-browser-predicates.yml") ?? { raw: "" };
  ok(raw.includes("EXAM_PREDICATES_STRICT"), "the predicate probe stays strict on a manual dispatch");
  ok(
    /A dispatch run requires credentials/.test(raw),
    "a manual predicate run without credentials fails rather than skipping",
  );
  ok(
    !/if: .*secrets\..*!= ''/.test(raw) || raw.includes("::error"),
    "credential absence is reported, not swallowed",
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4. Secret-free checks still run automatically.
 * ────────────────────────────────────────────────────────────────────────── */

{
  const { doc } = parsed.get("exam-browser-predicates.yml") ?? {};
  const on = doc?.on ?? doc?.true ?? {};
  ok(Boolean(on.push), "the secret-free probe runs on push");
  ok(Boolean(on.pull_request) || on.pull_request === null, "and on every pull request");
  const partition = doc?.jobs?.partition;
  ok(Boolean(partition), "the secret-free job exists");
  const partitionEnv = JSON.stringify(partition?.env ?? "");
  ok(!/secrets\./.test(partitionEnv), "the secret-free job takes no secrets at all");
  const steps = (partition?.steps ?? []).map((s) => String(s?.run ?? "")).join("\n");
  for (const suite of [
    "test-exam-taxonomy.mjs",
    "test-exam-date-filter.mjs",
    "test-competition-phase-attribution.mjs",
    "test-windows-release-workflow.mjs",
  ]) {
    ok(steps.includes(suite), `the secret-free job runs ${suite}`);
  }
  ok(!/continue-on-error/.test(JSON.stringify(partition ?? {})), "no step in it is allowed to fail quietly");
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 5. A publish run is never cancellable by an unrelated push.
 * ────────────────────────────────────────────────────────────────────────── */

{
  const { doc } = parsed.get("windows-secure-browser.yml") ?? {};
  const concurrency = doc?.concurrency ?? {};
  const group = String(concurrency.group ?? "");
  const cancel = String(concurrency["cancel-in-progress"] ?? "");
  ok(concurrency.group, "the Windows workflow declares a concurrency group");
  ok(
    /inputs\.publish/.test(group) && /release_tag/.test(group),
    "a publish run gets its own group, keyed by the tag",
  );
  ok(
    cancel.includes("inputs.publish") && cancel.includes("!"),
    "cancel-in-progress is false for publish runs and true for validation",
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 6. Release publication stays explicit.
 * ────────────────────────────────────────────────────────────────────────── */

for (const [f, { raw }] of parsed) {
  if (!/action-gh-release|gh release (create|upload)/.test(raw)) continue;
  const createsRelease = /action-gh-release|gh release create/.test(raw);
  if (!createsRelease) continue;
  ok(
    /publish/.test(raw),
    `${f}: creates a release, so publication must be an explicit opt-in input`,
  );
  ok(
    /(inputs\.publish|PUBLISH|publish == 'true')/.test(raw),
    `${f}: the release step must be conditional on an explicit publish request`,
  );
}

/* ────────────────────────────────────────────────────────────────────────── */

const label = failures.length === 0 ? "✓" : "✗";
console.log(`\n${label} CI secret hygiene — ${checks - failures.length}/${checks} checks passed`);
if (failures.length) {
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
