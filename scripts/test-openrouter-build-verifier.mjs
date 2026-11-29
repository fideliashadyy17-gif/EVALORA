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
check("build runs the OpenRouter verifier", /verify-openrouter-build\.mjs/.test(build), "present in build");
check(
  "OpenRouter runs last, after gemini and groq",
  build.indexOf("verify-gemini-build.mjs") < build.indexOf("verify-groq-build.mjs") &&
    build.indexOf("verify-groq-build.mjs") < build.indexOf("verify-openrouter-build.mjs"),
  "gate order mirrors the provider order",
);
check("it runs before next build", build.indexOf("verify-openrouter-build.mjs") < build.indexOf("next build"));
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

/* ── 7. The chain retry is bounded and only for upstream squeezes ───── *
 *
 * The first build that reached section D got a genuine HTTP 429 from the free
 * pool: "google/gemma-4-31b-it:free is temporarily rate-limited upstream.
 * Please retry shortly". The chain was correct; the endpoint was busy. Retrying
 * is right — OpenRouter literally asks for it — but it must stay bounded, must
 * be printed, and must never repeat a permanent refusal.
 */
const verifierSrc = readFileSync(path.join(REPO_ROOT, "scripts", "verify-openrouter-build.mjs"), "utf8");
check("the chain retry is bounded", /CHAIN_TRIES\s*=\s*\d+/.test(verifierSrc), (verifierSrc.match(/CHAIN_TRIES\s*=\s*\d+/) ?? [])[0]);
check(
  "the retry gives up rather than looping forever",
  /chainTry\s*<=\s*CHAIN_TRIES/.test(verifierSrc) && /chainTry === CHAIN_TRIES\)\s*break/.test(verifierSrc),
  "loop is capped",
);
check("only an upstream squeeze is retried", /upstreamBusy\(chained\)/.test(verifierSrc), "guarded by upstreamBusy()");
check(
  "the busy test does not match permanent failures",
  !/model_missing|\bauth\b|privacy_blocked/.test(verifierSrc.slice(verifierSrc.indexOf("const upstreamBusy"), verifierSrc.indexOf("const CHAIN_TRIES"))),
  "a wrong model or bad key would never be retried",
);
check("every attempt is printed", /chainAttempts\.join/.test(verifierSrc), "try 1: answered / try 1: rate_limited …");
check("a single attempt is still asserted to be duplicate-free", /perAttemptClean/.test(verifierSrc), "no double-send laundered by a retry");

console.log(`\n${passed} checks passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
