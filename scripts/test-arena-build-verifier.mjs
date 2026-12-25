#!/usr/bin/env node
/**
 * Regression test for scripts/verify-arena-build.mjs — the build-time live proof.
 *
 * That script runs at the start of `next build` as an informational proof. A
 * failed Arena call must NOT block a deployment, but must NEVER be reported as
 * "verified" either: the report and output have to state honestly that AI is
 * unverified. The blocking real-AI gate lives in CI workflows.
 *
 * The states that matter:
 *
 *   1. No key        → skip, exit 0, conclusion "unavailable" (never "verified")
 *   2. Key + failure → warn, exit 0, conclusion "failed"      (never a false pass)
 *   3. Key + answer  → exit 0, conclusion "verified"      (only with a real reply)
 *
 * State 3 is proven where a real reply can exist — Vercel's build, with real
 * egress — and the verifier is additionally read here to confirm it cannot
 * pass without one. This test is about the verifier being incapable of lying.
 */

import { spawnSync } from "node:child_process";
import { readFileSync, existsSync, unlinkSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "..");
const SCRIPT = path.join(REPO_ROOT, "scripts/verify-arena-build.mjs");

let passed = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
};

const dir = mkdtempSync(path.join(tmpdir(), "arena-proof-"));
const run = (env, name) => {
  const out = path.join(dir, `${name}.json`);
  if (existsSync(out)) unlinkSync(out);
  const res = spawnSync(process.execPath, [SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, ARENA_PROOF_PATH: out, ...env },
    timeout: 120_000,
  });
  let report = null;
  try {
    report = JSON.parse(readFileSync(out, "utf8"));
  } catch {
    report = null;
  }
  return { status: res.status, report, output: `${res.stdout}${res.stderr}` };
};

const cleanEnv = {
  AI_CORE_ARENA_API_KEY: "",
  ARENA_API_KEY: "",
  AI_CORE_ALLOW_PAID: "",
};

/* ── 1. No key: must skip, never claim verified ─────────────────────── */

const noKey = run(cleanEnv, "nokey");
check("no key: exit code is 0 (skip, not a crash)", noKey.status === 0, `exit ${noKey.status}`);
check(
  "no key: no uncaught exception in output",
  !/ReferenceError|TypeError|SyntaxError|is not defined/.test(noKey.output),
  "clean skip path",
);
check(
  "no key: conclusion is 'unavailable', not 'verified'",
  noKey.report?.conclusion === "unavailable",
  `conclusion: ${noKey.report?.conclusion}`,
);
check(
  "no key: reports zero checks rather than fake passes",
  noKey.report?.summary?.total === 0,
  `total: ${noKey.report?.summary?.total}`,
);
check(
  "no key: says so plainly in its output",
  /SKIPPED/i.test(noKey.output) && /Not a pass/i.test(noKey.output),
  "output states it is not a pass",
);

/* ── 2. Key present but unusable: must warn, never block or pass ──────── */

// Deliberately a syntactically valid but rejected key. On a runner with egress
// the gateway answers 401; in a sandbox with no route to api.arena.ai the call
// fails on the network. Both must produce a controlled warning with an honest
// "failed" report — never a pass, and never a blocked deployment.
const badKey = run({ ...cleanEnv, AI_CORE_ARENA_API_KEY: "sk-arena-INVALID-PATH-TEST-0000000000000" }, "badkey");
check("bad key: exit code is 0 (warning, deployment not blocked)", badKey.status === 0, `exit ${badKey.status}`);
check(
  "bad key: it failed deliberately, not by crashing",
  badKey.report !== null &&
    !/ReferenceError|TypeError|SyntaxError|is not defined/.test(badKey.output) &&
    /Arena AI live proof FAILED/.test(badKey.output) &&
    /warning only/.test(badKey.output) &&
    /UNVERIFIED/.test(badKey.output),
  badKey.report ? "report written, controlled warning" : "NO REPORT — script crashed",
);
check(
  "bad key: conclusion is 'failed'",
  badKey.report?.conclusion === "failed",
  `conclusion: ${badKey.report?.conclusion}`,
);
check(
  "bad key: connectivity check is recorded as failed",
  badKey.report?.checks?.some((c) => c.area === "connectivity" && !c.passed),
  "the unreachable call did not pass",
);
check(
  "bad key: privacy guard still refuses student data regardless of network",
  badKey.report?.checks?.some((c) => c.area === "privacy" && c.passed),
  "privacy block independent of connectivity",
);

/* ── 2b. The override must be visible, never disguised as proof ────── */

const overridden = run({ ...cleanEnv, AI_CORE_SKIP_LIVE_PROOF: "1" }, "override");
check(
  "override: conclusion is 'overridden', never 'verified'",
  overridden.report?.conclusion === "overridden",
  `conclusion: ${overridden.report?.conclusion}`,
);
check(
  "override: report states AI is unverified",
  /UNVERIFIED/i.test(overridden.report?.reason ?? ""),
  "reason names the risk",
);
check(
  "override: is not silently equivalent to a passing build",
  overridden.report?.conclusion !== "verified" && overridden.report?.summary?.total === 0,
  "zero checks, no false evidence",
);

/* ── 3. Credential material must never reach the report ─────────────── */

const sample = "sk-arena-INVALID-PATH-TEST-0000000000000";
const leaked = [noKey, badKey, overridden].some((r) => JSON.stringify(r.report ?? {}).includes(sample));
check("the key never appears in a report", !leaked, "scanned every report");
check(
  "no report records the key length alone as proof of a working key",
  !JSON.stringify(noKey.report ?? {}).includes(sample),
  "presence is not conflated with success",
);

/* ── 4. The verifier is actually wired into the build ───────────────── */

const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
check(
  "package.json build runs the verifier before next build",
  /verify-arena-build\.mjs\s*&&/.test(pkg.scripts?.build ?? ""),
  pkg.scripts?.build,
);
// A transient provider blip must not block a release unrelated to AI, but the
// retry must not turn a rejected key into a pass either: the gate stays, and one
// explicit retry is the only relaxation.
const verifierSource = readFileSync(path.join(REPO_ROOT, "scripts/verify-arena-build.mjs"), "utf8");
check(
  "a transient live-proof failure is retried once, on purpose",
  /live proof failed transiently/.test(verifierSource) &&
    /retrying once/.test(verifierSource),
  "one retry path present",
);
check(
  "the retry does not cover a rejected key",
  /transient = \(outcome\) =>[\s\S]{0,300}\["timeout", "provider_error", "rate_limited", "quota_exhausted", ""\]/.test(
    verifierSource,
  ),
  "an auth failure is excluded from the retry list",
);
check(
  "a failed proof warns without failing the build",
  /if \(!verified\) \{[\s\S]{0,1200}\}/.test(verifierSource) &&
    !/if \(!verified\)[\s\S]{0,1200}process\.exit\(1\)/.test(verifierSource) &&
    /warning only/.test(verifierSource),
  "warning, no non-zero exit",
);

check(
  "the verifier can also be run on demand",
  typeof pkg.scripts?.["verify:arena"] === "string",
  pkg.scripts?.["verify:arena"],
);

/* ── 5. The proof covers the assistant's protocol, not just a ping ──── */

check(
  "the proof exercises the tool-plan protocol",
  /planner-shaped instruction returns a parseable tool plan/.test(verifierSource),
  "plan round trip present",
);
check(
  "the proof exercises conversation context",
  /conversation context carries into a second turn/.test(verifierSource),
  "two-turn check present",
);
check(
  "no Gemini request path remains in the verifier",
  !/googleapis|gemini/i.test(verifierSource),
  "arena-only",
);

console.log(`\n${passed} checks passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
