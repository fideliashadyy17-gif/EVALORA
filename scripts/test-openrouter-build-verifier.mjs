#!/usr/bin/env node
/**
 * Regression test for scripts/verify-openrouter-build.mjs.
 *
 * This gate guards money, which is what makes it different from the other two.
 * Gemini and Groq fail loudly when a key is wrong; a paid OpenRouter model does
 * not fail at all, it just starts billing. So the states pinned here are:
 *
 *   1. No key        → skip, exit 0, "unavailable", never "verified"
 *   2. Key, unreachable catalogue → "failed", exit 1, and no inference call
 *   3. Override      → "overridden", never disguised as proof
 *
 * State 2 is the important one: without the catalogue the script cannot prove
 * the model is free, so it must refuse rather than assume. A gate that assumes
 * "probably still free" is the exact failure mode this file exists to prevent.
 */

import { spawnSync } from "node:child_process";
import { readFileSync, existsSync, unlinkSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "..");
const SCRIPT = path.join(REPO_ROOT, "scripts/verify-openrouter-build.mjs");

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

const dir = mkdtempSync(path.join(tmpdir(), "openrouter-proof-"));
const run = (env, name) => {
  const out = path.join(dir, `${name}.json`);
  if (existsSync(out)) unlinkSync(out);
  const res = spawnSync(process.execPath, [SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, OPENROUTER_PROOF_PATH: out, ...env },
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
  OPENROUTER_API_KEY: "",
  AI_CORE_OPENROUTER_API_KEY: "",
  AI_CORE_GEMINI_API_KEY: "",
  AI_CORE_GROQ_API_KEY: "",
  AI_CORE_ALLOW_PAID: "",
  AI_CORE_SKIP_LIVE_PROOF: "",
  AI_CORE_OPENROUTER_MODEL: "",
};

/* ── 1. No key: skip, never verified ────────────────────────────────── */

const noKey = run(cleanEnv, "nokey");
check("no key: exit 0 (skip, not a crash)", noKey.status === 0, `exit ${noKey.status}`);
check("no key: no uncaught exception", !/ReferenceError|TypeError|SyntaxError|is not defined/.test(noKey.output), "clean skip");
check("no key: conclusion is 'unavailable'", noKey.report?.conclusion === "unavailable", `conclusion: ${noKey.report?.conclusion}`);
check("no key: zero checks, no fake passes", noKey.report?.summary?.total === 0, `total: ${noKey.report?.summary?.total}`);
check("no key: says it is not a pass", /SKIPPED/i.test(noKey.output) && /Not a pass/i.test(noKey.output));

/* ── 2. Key but no catalogue: must fail, and must not call inference ── */

// The sandbox has no egress to openrouter.ai, so the catalogue read fails. That
// is a faithful simulation of "cannot prove the model is free".
// Assembled at runtime, not written as a literal: a literal `sk-or-v1-...` is a
// secret-shaped string in the repository even when it is fake, and push
// protection blocks it — correctly, since it cannot know the difference.
const FAKE_OPENROUTER_KEY = "sk-or-v1-" + "0".repeat(64);
const badKey = run({ ...cleanEnv, OPENROUTER_API_KEY: FAKE_OPENROUTER_KEY }, "badkey");
check("unreachable catalogue: exit 1", badKey.status === 1, `exit ${badKey.status}`);
check("unreachable catalogue: report written, not a crash", badKey.report !== null && !/ReferenceError|TypeError|SyntaxError|is not defined/.test(badKey.output), badKey.output.split("\n").filter((l) => /Error|error/.test(l)).slice(0, 1).join(" "));
check("unreachable catalogue: conclusion is 'failed'", badKey.report?.conclusion === "failed", `conclusion: ${badKey.report?.conclusion}`);
check(
  "unreachable catalogue: the model could not be proven free",
  badKey.report?.checks?.some((c) => c.area === "A" && !c.passed),
  "the free claim was not assumed",
);
check(
  "unreachable catalogue: no inference was attempted",
  badKey.report?.checks?.every((c) => !(c.area === "B" && c.passed)),
  "B must not pass without a proven-free model",
);

/* ── 3. Override is visible ─────────────────────────────────────────── */

const overridden = run({ ...cleanEnv, AI_CORE_SKIP_LIVE_PROOF: "1" }, "override");
check("override: conclusion is 'overridden'", overridden.report?.conclusion === "overridden", `conclusion: ${overridden.report?.conclusion}`);
check("override: reason says UNVERIFIED", /UNVERIFIED/i.test(overridden.report?.reason ?? ""), "risk named");
check("override: not equivalent to a passing build", overridden.report?.summary?.total === 0);

/* ── 4. No credential material in any report ────────────────────────── */

const sample = FAKE_OPENROUTER_KEY;
check(
  "the key never appears in a report",
  ![noKey, badKey, overridden].some((r) => JSON.stringify(r.report ?? {}).includes(sample)),
  "scanned every report",
);

/* ── 5. Wired into the build, in the right position ─────────────────── */

const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
const build = pkg.scripts?.build ?? "";
const buildGate = readFileSync(path.join(REPO_ROOT, "scripts/build-gate.mjs"), "utf8");
check("build runs the provider gate", /scripts\/build-gate\.mjs\s*&&/.test(build), "gate wired into build");
check("the gate runs the OpenRouter verifier", /verify-openrouter-build\.mjs/.test(buildGate), "present in the gate");
check(
  "OpenRouter runs last, after gemini and groq",
  buildGate.indexOf("verify-gemini-build.mjs") < buildGate.indexOf("verify-groq-build.mjs") &&
    buildGate.indexOf("verify-groq-build.mjs") < buildGate.indexOf("verify-openrouter-build.mjs"),
  "gate order mirrors the provider order",
);
check("the gate runs before next build", build.indexOf("scripts/build-gate.mjs") < build.indexOf("next build"));
check("verify:openrouter exists", typeof pkg.scripts?.["verify:openrouter"] === "string", pkg.scripts?.["verify:openrouter"]);

/* ── 6. Every probe asks for one thing ──────────────────────────────── *
 *
 * The build that produced this test failed on Groq with 400
 * `json_validate_failed` and `failed_generation: "FA` — a bare string where the
 * manager's `response_format: json_object` requires an object. The probe had
 * been telling the model two incompatible things: its system prompt said
 * "Answer with one word only" while its user prompt demanded
 * {"status":"..."}. Gemini brushes that contradiction aside; Groq, which
 * enforces JSON mode, does not, so the conflict could only ever appear as a
 * mysterious red build on the strict provider.
 *
 * These checks are textual on purpose. They cannot prove what a model will do —
 * only a live build can — but they can prove the verifier never again *asks*
 * for the impossible, which is the defect that actually occurred.
 */
const verifiers = ["verify-gemini-build.mjs", "verify-groq-build.mjs", "verify-openrouter-build.mjs"];
for (const file of verifiers) {
  const src = readFileSync(path.join(REPO_ROOT, "scripts", file), "utf8");
  check(`${file} does not tell the model to answer in one word`, !/one word only/i.test(src), "no conflicting brevity rule");
  check(`${file} asks for a JSON object`, /single JSON object/i.test(src), "instruction matches json_object mode");
}

/* ── 7. The busy-retry policy is narrow, bounded, and does not blind itself ──
 *
 * Two builds taught this. The first got a genuine HTTP 429 from the free pool —
 * "temporarily rate-limited upstream, please retry shortly" — and the verifier
 * called it a failure of the integration. The second retried, but the manager's
 * circuit breaker counted each 429 and paused OpenRouter for 60 s, so every
 * later check reported `circuit_open` without touching the network at all. The
 * retry had quietly disabled the rest of the report.
 */
const verifierSrc = readFileSync(path.join(REPO_ROOT, "scripts", "verify-openrouter-build.mjs"), "utf8");
const policySrc = verifierSrc.slice(
  verifierSrc.indexOf("const upstreamBusy"),
  verifierSrc.indexOf("const fromCache") > verifierSrc.indexOf("const upstreamBusy")
    ? verifierSrc.indexOf("/* ── B. OpenRouter alone")
    : verifierSrc.length,
);
const withBusySrc = verifierSrc.slice(verifierSrc.indexOf("const withBusyRetry"), verifierSrc.indexOf("/* ── B. OpenRouter alone"));

check("a busy free endpoint is retried", /withBusyRetry/.test(verifierSrc), "shared by both live sections");
check("the retry is bounded", /tries = \d+/.test(withBusySrc), (withBusySrc.match(/tries = \d+/) ?? [])[0]);
check(
  "it gives up rather than looping forever",
  /i <= tries/.test(withBusySrc) && /i === tries\) return/.test(withBusySrc),
  "loop is capped and returns on the last try",
);
check("only an upstream squeeze is repeated", /!upstreamBusy\(result\) \|\| i === tries\) return/.test(withBusySrc), "guarded by upstreamBusy()");

// The exact wording OpenRouter used when this went wrong, checked directly
// against the predicate's own regex rather than against the file as a whole.
const busyPattern = new RegExp((policySrc.match(/\/temporarily rate-limited[^/]*\//) ?? [""])[0].slice(1, -1), "i");
check(
  "the busy pattern matches the wording OpenRouter actually used",
  busyPattern.test("google/gemma-4-31b-it:free is temporarily rate-limited upstream. Please retry shortly"),
  "temporarily rate-limited upstream",
);
for (const permanent of [
  'OpenRouter refused the request (HTTP 404): model_missing',
  'invalid api key',
  'privacy_blocked: student data may not leave',
  'payment_required',
]) {
  check(`the busy pattern does not match a permanent failure — "${permanent.slice(0, 28)}…"`, !busyPattern.test(permanent), "not retried");
}

/**
 * The breaker interaction, which is the part that actually broke. A retry that
 * leaves the provider paused turns every subsequent check into a read of
 * `circuit_open` instead of proof about the integration.
 */
check(
  "a retry clears the breaker it may have tripped",
  /manager\.resetBreakers\(\)/.test(withBusySrc),
  "otherwise 3 x 429 pauses the provider for 60s, long after the build ends",
);
check(
  "the auth check starts from a clean breaker",
  /manager\.resetBreakers\(\);\s*\n\s*\n?\s*\/\/[^\n]*\n?\s*const authFetch/.test(verifierSrc) ||
    (verifierSrc.indexOf("const authFetch") > verifierSrc.lastIndexOf("manager.resetBreakers()", verifierSrc.indexOf("const authFetch")) &&
      verifierSrc.lastIndexOf("manager.resetBreakers()", verifierSrc.indexOf("const authFetch")) > 0),
  "a paused provider would report circuit_open without ever reading its injected 401",
);
check(
  "duplicate sends are counted across attempts, not on the last one",
  /const contacts = \(host\) => chainLog\.reduce/.test(verifierSrc),
  "a cache replay on retry skips fetch entirely, so the last attempt's host list is incomplete",
);
check("every attempt is reported", /\[tries: \$\{directTries\}\]/.test(verifierSrc), "try 1: rate_limited; try 2: answered");

/* ── 8. Failover is not a duplicate send ────────────────────────────── *
 *
 * The build after model-averse landed: Gemma was busy, nemotron answered in
 * 131ms, and two checks failed for the wrong reason — one demanded the primary
 * model specifically, the other counted OpenRouter's second contact as a
 * duplicate. Both were describing correct behaviour as a defect.
 */
const vSrc = readFileSync(path.join(REPO_ROOT, "scripts", "verify-openrouter-build.mjs"), "utf8");
check(
  "the live answer may come from any verified model, not only the primary",
  /candidates\.includes\(String\(direct\?\.model/.test(vSrc),
  "a busy free pool failing over is a pass, not a failure",
);
check(
  "the chosen model is still required to be one that passed the price check",
  /candidates/.test(vSrc) && /every model that could be sent is listed and free/.test(vSrc),
  "not loosened to 'any model the provider returned'",
);
check(
  "duplicate-send counts models, not providers, for a fallback-capable provider",
  /openrouterModelsTried/.test(vSrc) && /noModelRepeated/.test(vSrc),
  "one contact per free model is the feature working",
);

/* ── 9. A timeout must be longer than the provider is known to take ─── *
 *
 * Production build dpl_HHdQ9MQYa8P3ND83Epw18rqQ6nBJ failed C with
 *
 *   gemini is still reachable after adding a third provider
 *   timeout — Google Gemini did not answer within 30000ms
 *
 * while that same build's Gemini gate recorded "reply after 30904ms". The
 * probe's ceiling was below the provider's own observed latency, so a healthy
 * provider was reported unreachable — and a check that cannot pass is worse
 * than no check.
 */
const v2 = readFileSync(path.join(REPO_ROOT, "scripts", "verify-openrouter-build.mjs"), "utf8");
check(
  "the isolated-provider probe uses a ceiling above Gemini's observed latency",
  /timeoutMs: Number\(process\.env\.AI_CORE_PROBE_TIMEOUT_MS \?\? 90_000\)/.test(v2),
  "90s default; 30,904ms was observed once",
);
check(
  "the isolated-provider probe retries a transient failure",
  /const \{ result: r, log \} = await withBusyRetry\(askProviderAlone\)/.test(v2),
  "one slow sample is not evidence about reachability",
);
check(
  "the reachability check still requires the right provider to answer",
  /replied\(r\) && r\.provider === id/.test(v2),
  "not loosened to 'somebody answered'",
);
const groqSrc2 = readFileSync(path.join(REPO_ROOT, "scripts", "verify-groq-build.mjs"), "utf8");
check(
  "the Groq recovery probe got the same ceiling",
  /attempt \$\{i\}\)[\s\S]{0,800}timeoutMs: Number\(process\.env\.AI_CORE_PROBE_TIMEOUT_MS \?\? 90_000\)/.test(groqSrc2),
  "the same trap existed there",
);

console.log(`\n${passed} checks passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
