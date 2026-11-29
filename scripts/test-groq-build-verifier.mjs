#!/usr/bin/env node
/**
 * Regression test for scripts/verify-groq-build.mjs — the Groq half of the
 * build-time live proof.
 *
 * The script runs inside `next build`, and its two most dangerous failure modes
 * are silent:
 *
 *   1. Reporting "verified" when no key was ever configured. A missing secret
 *      must look like a missing secret.
 *   2. Reporting "verified" for an answer that came from Gemini. Test A exists
 *      precisely because a mis-wired probe would pass while proving nothing
 *      about Groq.
 *
 * Both are pinned here, through the real script, with a stubbed fetch standing
 * in for the provider. The genuine network call is proven in Vercel's build.
 */

import { spawnSync } from "node:child_process";
import { readFileSync, existsSync, unlinkSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "..");
const SCRIPT = path.join(REPO_ROOT, "scripts/verify-groq-build.mjs");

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

/* ── The recovery check must mean "Gemini answered" ─────────────────── *
 *
 * A build failed here with 19/20 and a detail reading:
 *
 *   ✗ [E] gemini answers again after the injected faults
 *        {"status":"RECOVERY-E"} after 23425ms
 *
 * The answer was correct. It just arrived from Groq, because the probe walked
 * the whole chain and Gemini was slow rather than down. A check named "gemini
 * answers" that passes on Groq's answer proves nothing about Gemini, and one
 * that fails on a correct answer proves nothing at all.
 */
const groqVerifierSrc = readFileSync(path.join(REPO_ROOT, "scripts", "verify-groq-build.mjs"), "utf8");
const eSection = groqVerifierSrc.slice(groqVerifierSrc.indexOf("/* ── E. Recovery"));

check(
  "the recovery check asks Gemini alone",
  /only: \["gemini"\]/.test(eSection),
  "otherwise it proves only that somebody in the chain answered",
);
check(
  "the recovery check still requires gemini to be the answerer",
  /answeredByGemini\s*=/.test(eSection) && /recovered\.provider === "gemini"/.test(eSection),
  "not loosened to 'any provider'",
);
check(
  "a slow moment gets a bounded retry",
  /for \(let i = 1; i <= RECOVERY_ATTEMPTS; i \+= 1\)/.test(eSection) &&
    /const RECOVERY_ATTEMPTS = [1-9][0-9]*;/.test(eSection) &&
    /manager\.resetBreakers\(\)/.test(eSection) &&
    /RECOVERY_BACKOFF_MS/.test(eSection),
  "transient-only, breaker cleared, capped at a small constant",
);
check(
  "every recovery attempt is printed",
  /recoveryTries\.join/.test(eSection),
  "try 1: timeout; try 2: answered in 900ms",
);
check(
  "the cache-replay check is tied to Gemini answering",
  /answeredByGemini && !fromCache\(recovered\)/.test(eSection),
  "no vacuous pass when nobody answered",
);

const dir = mkdtempSync(path.join(tmpdir(), "groq-proof-"));
const run = (env, name) => {
  const out = path.join(dir, `${name}.json`);
  if (existsSync(out)) unlinkSync(out);
  const res = spawnSync(process.execPath, [SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, GROQ_PROOF_PATH: out, ...env },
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
  GROQ_API_KEY: "",
  AI_CORE_GROQ_API_KEY: "",
  AI_CORE_GEMINI_API_KEY: "",
  AI_CORE_ALLOW_PAID: "",
  AI_CORE_SKIP_LIVE_PROOF: "",
};

/* ── 1. No key: skip, never verified ────────────────────────────────── */

const noKey = run(cleanEnv, "nokey");
check("no key: exit 0 (skip, not a crash)", noKey.status === 0, `exit ${noKey.status}`);
check(
  "no key: no uncaught exception",
  !/ReferenceError|TypeError|SyntaxError|is not defined/.test(noKey.output),
  "clean skip path",
);
check("no key: conclusion is 'unavailable'", noKey.report?.conclusion === "unavailable", `conclusion: ${noKey.report?.conclusion}`);
check("no key: zero checks, no fake passes", noKey.report?.summary?.total === 0, `total: ${noKey.report?.summary?.total}`);
check("no key: output says it is not a pass", /SKIPPED/i.test(noKey.output) && /Not a pass/i.test(noKey.output));

/* ── 2. Key present but unusable: fail, never pass ──────────────────── */

// A syntactically plausible but invalid key. api.groq.com is unreachable from
// the sandbox, so this exercises the failure path rather than a real 401.
const badKey = run({ ...cleanEnv, GROQ_API_KEY: "gsk_TESTONLYinvalid0000000000000000000000000000000000000000" }, "badkey");
check("bad key: exit 1", badKey.status === 1, `exit ${badKey.status}`);
check(
  "bad key: failed deliberately, not by crashing",
  badKey.report !== null && !/ReferenceError|TypeError|SyntaxError|is not defined/.test(badKey.output),
  badKey.report ? "report written" : "NO REPORT — script crashed",
);
check("bad key: conclusion is 'failed'", badKey.report?.conclusion === "failed", `conclusion: ${badKey.report?.conclusion}`);
check(
  "bad key: the Groq connectivity check did not pass",
  badKey.report?.checks?.some((c) => c.area === "A" && !c.passed),
  "unreachable call recorded as failed",
);
check(
  "bad key: privacy still holds with no working provider",
  badKey.report?.checks?.some((c) => c.area === "D" && c.passed),
  "zero sockets for student data, independent of connectivity",
);

/* ── 2b. Override is visible, never disguised as proof ──────────────── */

const overridden = run({ ...cleanEnv, AI_CORE_SKIP_LIVE_PROOF: "1" }, "override");
check("override: conclusion is 'overridden'", overridden.report?.conclusion === "overridden", `conclusion: ${overridden.report?.conclusion}`);
check("override: reason says UNVERIFIED", /UNVERIFIED/i.test(overridden.report?.reason ?? ""), "risk named");
check("override: not equivalent to a passing build", overridden.report?.summary?.total === 0);

/* ── 3. Credential material never reaches the report ────────────────── */

const sample = "gsk_TESTONLYinvalid0000000000000000000000000000000000000000";
check(
  "the key never appears in a report",
  ![noKey, badKey, overridden].some((r) => JSON.stringify(r.report ?? {}).includes(sample)),
  "scanned every report",
);

/* ── 4. Wired into the build ────────────────────────────────────────── */

const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
// The intent is "Groq is proven before the app is built", not "Groq is last".
// It was written as `groq && next build` while Groq was the final gate; adding
// OpenRouter behind it is not a regression, so the assertion is on position
// rather than on adjacency.
const groqBuild = pkg.scripts?.build ?? "";
const buildGate = readFileSync(path.join(REPO_ROOT, "scripts/build-gate.mjs"), "utf8");
check(
  "package.json build runs the gate before next build",
  /scripts\/build-gate\.mjs\s*&&/.test(pkg.scripts?.build ?? "") &&
    (pkg.scripts?.build ?? "").indexOf("scripts/build-gate.mjs") < (pkg.scripts?.build ?? "").indexOf("next build"),
  groqBuild,
);
check(
  "the gate runs the Groq verifier before the compile, after Gemini",
  buildGate.indexOf("verify-gemini-build.mjs") !== -1 &&
    buildGate.indexOf("verify-gemini-build.mjs") < buildGate.indexOf("verify-groq-build.mjs") &&
    buildGate.indexOf("verify-groq-build.mjs") < buildGate.indexOf("verify-openrouter-build.mjs"),
  "gate order mirrors provider order: gemini -> groq -> openrouter",
);
check("verify:groq exists for on-demand runs", typeof pkg.scripts?.["verify:groq"] === "string", pkg.scripts?.["verify:groq"]);

console.log(`\n${passed} checks passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
