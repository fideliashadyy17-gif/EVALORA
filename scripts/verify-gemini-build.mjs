#!/usr/bin/env node
/**
 * Build-time live proof that the configured Gemini key actually answers.
 *
 * Why this runs during `next build` rather than in the sandbox:
 *
 *   The development sandbox used to configure EVALORA has no route to
 *   generativelanguage.googleapis.com at all — DNS and direct-IP both return
 *   000. A "live" check run there would fail for network reasons and prove
 *   nothing about the key. Vercel's build machine has open egress and holds
 *   the same production environment the server runs with, so a check there is
 *   a real check: same key, same manager, same privacy filter, real socket.
 *
 * What is proven, in order:
 *
 *   1. The key is present in the *build* environment (i.e. the server runtime
 *      environment), not merely stored in a dashboard.
 *   2. A synthetic prompt gets a real answer back from Gemini through the
 *      project's own provider manager — no hand-rolled fetch.
 *   3. The privacy guard refuses that same provider when the request is marked
 *      as carrying student data, before any socket opens.
 *
 * It is skipped when no key is configured so that preview builds and forks do
 * not fail for want of a secret — but it never reports success in that case.
 *
 * Safety: the key is never printed, never written to the report, and the
 * report is redacted through the project's own `redact()` before serialising.
 */

import path from "node:path";
import Module from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORT_PATH = process.env.GEMINI_PROOF_PATH ?? path.join(REPO_ROOT, "gemini-build-proof.json");

/* ── module loading (same technique as scripts/live-provider-check.mjs) ── */

const original = Module._load;
Module._load = function (request) {
  if (request === "server-only" || request === "next/cache" || request === "next/headers") return {};
  return original.apply(this, arguments);
};

function load(file) {
  const resolved = path.resolve(REPO_ROOT, file);
  const m = new Module(resolved);
  m.filename = resolved;
  m.paths = Module._nodeModulePaths(path.dirname(resolved));
  m._compile(
    ts
      .transpileModule(readFileSync(resolved, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      })
      .outputText,
    resolved,
  );
  return m.exports;
}

const providers = load("src/lib/ai/providers.ts");
// Load the real roles module and wire the relative requires the manager uses,
// so this exercises the same code the application runs rather than a stub.
const roles = load("src/lib/ai/agents/roles.ts");
Module._load = function (request) {
  if (request === "./providers") return providers;
  if (request === "./agents/roles") return roles;
  if (request === "server-only" || request === "next/cache" || request === "next/headers") return {};
  return original.apply(this, arguments);
};
const manager = load("src/lib/ai/providerManager.ts");
Module._load = original;

const redact = typeof manager.redact === "function" ? manager.redact : (s) => String(s);

/* ── the check ─────────────────────────────────────────────────────── */

// Fixed string so a future reader can see exactly what left the building.
const SYNTHETIC_PROMPT =
  "Reply with exactly the word: PONG. This is an automated connectivity check for a school management system. Do not explain.";

// An explicit, auditable escape hatch. Without it, a transient Google outage
// on release day would block every deployment, including security fixes. With
// it, an operator can still ship — but the report says the AI was NOT proven,
// so nobody can mistake an override for evidence.
const OVERRIDDEN = process.env.AI_CORE_SKIP_LIVE_PROOF === "1";

const configuredKey = providers.PROVIDERS.gemini.keys
  .map((k) => process.env[k])
  .find((v) => typeof v === "string" && v.trim().length > 0);

const checks = [];
const record = (area, name, passed, detail) => {
  checks.push({ area, name, passed: Boolean(passed), detail: redact(String(detail ?? "")) });
};

if (OVERRIDDEN) {
  const out = {
    generatedAt: new Date().toISOString(),
    conclusion: "overridden",
    reason: "AI_CORE_SKIP_LIVE_PROOF=1: the operator skipped the live proof. AI is UNVERIFIED.",
    summary: { passed: 0, total: 0 },
    checks: [],
  };
  writeFileSync(REPORT_PATH, JSON.stringify(out, null, 2));
  console.log("⚠️  Gemini live proof SKIPPED BY OVERRIDE — AI is UNVERIFIED for this build.");
  console.log("    Unset AI_CORE_SKIP_LIVE_PROOF to restore the gate.");
  process.exit(0);
}

if (!configuredKey) {
  const out = {
    generatedAt: new Date().toISOString(),
    conclusion: "unavailable",
    reason: "No Gemini key present in the build environment; live proof skipped.",
    summary: { passed: 0, total: 0 },
    checks: [],
  };
  writeFileSync(REPORT_PATH, JSON.stringify(out, null, 2));
  console.log("⏭  Gemini live proof SKIPPED — no key in the build environment. Not a pass.");
  process.exit(0);
}

record("key", "key is present in the runtime environment", true, `present, ${configuredKey.length} chars`);

let answer = null;
let failure = null;
// The probe budget is configurable because "slow" and "broken" are different
// diagnoses and the build log is the only place we can tell them apart.
const probeTimeoutMs = Number(process.env.AI_CORE_PROBE_TIMEOUT_MS ?? 30_000) || 30_000;
const startedProbe = Date.now();
try {
  answer = await manager.generateWithProviders({
    system: "You are a connectivity probe for a school management system. Reply with a single JSON object and nothing else.",
    user: SYNTHETIC_PROMPT,
    purpose: "planner",
    containsStudentData: false,
    timeoutMs: probeTimeoutMs,
    // Same retry policy as production. The manager treats 503 "high demand"
    // and 429 as transient; a probe that disabled retries would fail on a
    // blip that real traffic rides out, and report a working integration as
    // broken. Measuring the degraded path is not the same as measuring the
    // path users take.
    retries: Number(process.env.AI_CORE_PROBE_RETRIES ?? 2),
    // allowPaid intentionally unset: free tier only. A paid provider cannot
    // answer this and the run cannot spend money.
  });
} catch (err) {
  failure = err;
}

// A single transient blip from a free-tier provider must not block a release
// that has nothing to do with AI. The probe is retried once on a transient
// failure; a rejected key or a wrong provider model still fails immediately,
// because retrying those would only delay a real diagnosis.
{
  const transient = (outcome) =>
    ["timeout", "provider_error", "rate_limited", "quota_exhausted", ""].includes(
      String(outcome?.failure?.kind ?? ""),
    ) && outcome?.ok !== true;
  if (transient(answer)) {
    console.log(
      `\n⟳ live proof failed transiently (${answer?.failure?.kind ?? "no answer"}); retrying once in 5s.`,
    );
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    failure = null;
    try {
      answer = await manager.generateWithProviders({
        system: "You are a connectivity probe for a school management system. Reply with a single JSON object and nothing else.",
        user: SYNTHETIC_PROMPT,
        purpose: "planner",
        containsStudentData: false,
        timeoutMs: probeTimeoutMs,
        retries: Number(process.env.AI_CORE_PROBE_RETRIES ?? 2),
      });
    } catch (err) {
      failure = err;
    }
  }
}

const elapsedMs = Date.now() - startedProbe;

record(
  "connectivity",
  "a real request reached Gemini and returned text",
  answer?.ok === true && typeof answer?.text === "string" && answer.text.trim().length > 0,
  failure
    ? `threw: ${failure?.message ?? failure}`
    : answer?.ok
      ? `reply after ${elapsedMs}ms: ${String(answer.text).slice(0, 120)}`
      : `failed: ${answer?.failure?.kind ?? "unknown"} — ${answer?.failure?.message ?? ""}`,
);

record(
  "connectivity",
  "the answer came from gemini, not a fallback",
  String(answer?.provider ?? "").toLowerCase() === "gemini",
  `provider: ${answer?.provider ?? "none"}, model: ${answer?.model ?? "none"}`,
);

record(
  "security",
  "the failure/attempt record contains no credential material",
  !/AIza|AQ\.Ab8|Bearer\s+[A-Za-z0-9._-]{20,}/.test(JSON.stringify(answer ?? {}) + String(failure?.message ?? "")),
  "scanned reply + attempts for key-shaped strings",
);

// The privacy guard: the same provider must be refused when student data is
// flagged. This is checked AFTER the successful call and before the report is
// written, and the manager evaluates it before its cache, so a cached reply
// cannot satisfy this check.
let blocked = null;
try {
  blocked = await manager.generateWithProviders({
    system: "probe",
    user: SYNTHETIC_PROMPT,
    purpose: "planner",
    containsStudentData: true,
    timeoutMs: 10_000,
    retries: 0,
  });
} catch (err) {
  blocked = { thrown: err?.message ?? String(err) };
}

const blockedKind = blocked?.failure?.kind ?? "";
const blockedText = JSON.stringify(blocked ?? {});
record(
  "privacy",
  "student-data requests are refused before any socket opens",
  blocked?.ok !== true && (/privacy_blocked/.test(String(blockedKind)) || /Nothing was sent/i.test(blockedText)),
  `kind: ${blockedKind || "none"}; ok: ${blocked?.ok}; text: ${String(blocked?.text ?? "").slice(0, 100)}`,
);

/* ── Diagnostics: what does this key actually have access to? ───────── */

// When connectivity fails, "which models can this key even use" is the next
// question, and guessing model ids costs a full build cycle each time. Google
// answers it directly. Model names and methods only — never the key, never a
// prompt.
const gotText = answer?.ok === true && typeof answer?.text === "string" && answer.text.trim().length > 0;
if (!gotText) {
  const base = providers.PROVIDER_ENDPOINTS.gemini;
  try {
    const res = await fetch(`${base}?key=${encodeURIComponent(configuredKey)}`, { method: "GET" });
    const payload = await res.json().catch(() => null);
    const models = Array.isArray(payload?.models) ? payload.models : [];
    const usable = models
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => String(m.name || "").replace(/^models\//, ""))
      .filter(Boolean);
    console.log(`\nDIAGNOSTIC: ListModels HTTP ${res.status}; ${usable.length} model(s) support generateContent:`);
    for (const name of usable.slice(0, 40)) console.log(`  - ${name}`);
    if (!usable.length) console.log(`  (none — body: ${redact(JSON.stringify(payload)).slice(0, 300)})`);
  } catch (err) {
    console.log(`\nDIAGNOSTIC: ListModels unavailable — ${redact(String(err?.message ?? err))}`);
  }
}

const passed = checks.filter((c) => c.passed).length;
const verified = passed === checks.length;

const out = {
  generatedAt: new Date().toISOString(),
  conclusion: verified ? "verified" : "failed",
  provider: "gemini",
  model: providers.PROVIDERS.gemini.models.generator,
  summary: { passed, total: checks.length },
  checks,
};
writeFileSync(REPORT_PATH, JSON.stringify(out, null, 2));

console.log("");
for (const c of checks) console.log(`${c.passed ? "✓" : "✗"} [${c.area}] ${c.name} — ${c.detail}`);
console.log(`\n${passed}/${checks.length} checks passed. CONCLUSION: ${out.conclusion}`);
if (out.conclusion !== "verified") {
  console.log(`Failure kind: ${answer?.failure?.kind ?? "none"} — ${answer?.failure?.message ?? "(no message)"}`);
}

// Fail the build loudly rather than ship a deployment whose AI is silently dead.
if (!verified) {
  const kind = answer?.failure?.kind ?? "";
  console.error("\nGemini live proof FAILED. Refusing to produce a deployment that claims AI works.");
  if (kind === "timeout") {
    console.error(`Gemini accepted the model but did not answer within ${probeTimeoutMs}ms.`);
    console.error("That is a real round-trip exceeding the budget, not a rejected key.");
    console.error("Re-run once; if it recurs, the free tier is saturated or the model is slow.");
  } else if (kind === "auth") {
    console.error("The key was REJECTED by Google. It is wrong, revoked, or lacks access to this model.");
  } else if (["provider_error", "rate_limited", "quota_exhausted"].includes(kind)) {
    console.error(`The failure was '${kind}', which may be transient. Re-run the build;`);
    console.error("if you must ship anyway, set AI_CORE_SKIP_LIVE_PROOF=1 and treat AI as unverified.");
  }
  process.exit(1);
}
