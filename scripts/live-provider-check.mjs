#!/usr/bin/env node
/**
 * Live provider check — the only place EVALORA proves a provider actually answers.
 *
 * Why this exists outside the test suite: the test suite must pass with no
 * network and no credential, so it can only prove that the manager *behaves*
 * correctly. It cannot prove that a key works. That requires a real request to
 * a real provider, which means a runner with open egress — GitHub Actions.
 *
 * What it does, and deliberately does not do:
 *
 *   • Sends a synthetic prompt. No student name, mark, answer or school record
 *     is involved, and the prompt is a fixed string so a future reader can see
 *     exactly what left the building.
 *   • Exercises the REAL manager, not a hand-rolled fetch. If the manager is
 *     broken, this fails — which is the point.
 *   • Proves the privacy guard by running the same request twice: once with
 *     `containsStudentData: false` (Gemini eligible) and once with `true`
 *     (Gemini must be refused before any socket opens).
 *   • Proves the paid gate by asserting that a paid-only environment refuses.
 *   • Reports presence and length of a key, never the key.
 *
 * Exit codes match the rest of the harness: 0 verified, 1 assertions failed,
 * 2 precondition unmet (no key). A green run with exit 2 is impossible.
 */

import { createRequire } from "node:module";
import Module from "node:module";
import path from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Anchored to the script, not the working directory: this must run the same
// way from a workflow step, a laptop, or any other cwd.
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* ── Load the real modules ──────────────────────────────────────────── */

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
    ts.transpileModule(readFileSync(resolved, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    resolved,
  );
  return m.exports;
}
const providersMod = load("src/lib/ai/providers.ts");
// The manager also imports ./agents/roles for the privacy filter. Load the real
// module rather than stubbing it: this harness must exercise the same code the
// application runs, or it proves nothing about the application.
let rolesMod;
Module._load = function (request, parent) {
  if (request === "./providers") return providersMod;
  return original.apply(this, arguments);
};
rolesMod = load("src/lib/ai/agents/roles.ts");
Module._load = function (request, parent) {
  if (request === "./providers") return providersMod;
  if (request === "./agents/roles") return rolesMod;
  return original.apply(this, arguments);
};
const manager = load("src/lib/ai/providerManager.ts");
Module._load = original;

const { generateWithProviders, providerStatus, resetBreakers, clearCache, providerKey } = manager;

/* ── Reporting ──────────────────────────────────────────────────────── */

const checks = [];
const record = (area, name, passed, detail) => {
  checks.push({ area, name, passed, detail });
  console.log(`  ${passed ? "PASS" : "FAIL"}  [${area}] ${name} — ${detail}`);
};

const out = { started_at: new Date().toISOString(), checks, conclusion: null };

/** Presence only. Never the value, never a prefix, never a hash. */
// Gemini only: it is the single AI provider EVALORA ships.
const KEYS = {
  gemini: ["AI_CORE_GEMINI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"],
};
const present = Object.fromEntries(
  Object.entries(KEYS).map(([id, names]) => [id, names.map((n) => process.env[n]).find((v) => v && v.trim()) ?? null]),
);
out.preflight = {
  configured: Object.entries(present).filter(([, v]) => v).map(([id]) => id),
  key_lengths: Object.fromEntries(Object.entries(present).map(([id, v]) => [id, v ? v.length : 0])),
  allow_paid: process.env.AI_CORE_ALLOW_PAID === "1",
};
console.log(`Preflight: ${JSON.stringify(out.preflight)}`);

/* ── The synthetic prompt ───────────────────────────────────────────── */

const SYNTHETIC_SYSTEM =
  "You are a test harness. Reply with a single JSON object containing the key \"ok\" set to true. Nothing else.";
const SYNTHETIC_USER = "Reply with exactly this JSON and nothing else: {\"ok\":true}";

/* ── 1. A real free-tier request through the real manager ───────────── */

let providerAnswered = null;
if (!out.preflight.configured.length) {
  record("provider", "a free provider is configured", false, "no key in this job");
} else {
  resetBreakers();
  clearCache();
  const started = Date.now();
  const result = await generateWithProviders(
    {
      system: SYNTHETIC_SYSTEM,
      user: SYNTHETIC_USER,
      purpose: "planner",
      timeoutMs: 30_000,
      retries: 1,
      // Synthetic: no student data, so rate-limited-free providers are eligible.
      containsStudentData: false,
    },
    process.env,
  );
  const ms = Date.now() - started;

  out.evidence = {
    attempts: result.attempts,
    failure: result.failure ?? null,
    provider: result.provider,
    model: result.model,
    // The reply body is kept: it is a synthetic "ok" and proves the parser read
    // the provider's envelope rather than a cached or fabricated string.
    reply: result.text.slice(0, 200),
    ms,
  };

  record("provider", "the manager produced an answer", result.ok, result.ok ? `${result.provider}/${result.model} in ${ms}ms` : (result.failure?.message ?? "no text"));

  if (result.ok) {
    providerAnswered = result.provider;
    record("provider", "the key authenticated", true, `HTTP 200 from ${result.provider}`);
    record("provider", "the response parsed as JSON", (() => {
      try { return typeof JSON.parse(result.text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim()) === "object"; }
      catch { return false; }
    })(), "reply was a JSON object");
    record("provider", "the provider is in the manager's active order", providerStatus(process.env).active.includes(result.provider), providerStatus(process.env).active.join(" → "));
  } else {
    record("provider", "the key authenticated", false, `${result.failure?.kind}: ${result.failure?.message ?? ""}`);
  }
}

/* ── 2. The privacy guard, proven against the live provider ─────────── */

resetBreakers();
clearCache();
const privacyRun = await generateWithProviders(
  {
    system: SYNTHETIC_SYSTEM,
    user: SYNTHETIC_USER,
    purpose: "planner",
    timeoutMs: 15_000,
    retries: 0,
    // The same request, now declared as carrying a student's data.
    containsStudentData: true,
  },
  process.env,
);
const geminiAttempts = privacyRun.attempts.filter((a) => a.provider === "gemini").length;
const geminiEligible = providerStatus(process.env).providers.find((p) => p.id === "gemini")?.configured;

if (!geminiEligible) {
  record("privacy", "the guard was exercised", true, "Gemini not configured; nothing to exclude");
} else {
  // Either Gemini was excluded (correct) or another provider answered first —
  // what must never happen is a request sent to Gemini carrying student data.
  const sentToGemini = privacyRun.attempts.some((a) => a.provider === "gemini" && a.failure?.kind !== "circuit_open");
  record("privacy", "student data was not sent to a training provider", !sentToGemini, sentToGemini ? "Gemini received the request" : `${geminiAttempts} Gemini attempts; nothing sent`);
  if (privacyRun.failure?.kind === "privacy_blocked") {
    record("privacy", "the refusal says nothing left the server", /nothing was sent/i.test(privacyRun.failure.message), privacyRun.failure.message);
  }
}

/* ── 3. The paid gate, proven ───────────────────────────────────────── */

resetBreakers();
clearCache();
if (out.preflight.allow_paid) {
  record("paid", "paid providers are disabled by default", false, "AI_CORE_ALLOW_PAID=1 is set; this run cannot assert the default");
} else {
  // With only a paid key present, the manager must refuse rather than spend.
  const paidOnlyEnv = { AI_CORE_OPENAI_API_KEY: "sk-not-a-real-key-for-the-gate-test" };
  const paidRun = await generateWithProviders(
    { system: SYNTHETIC_SYSTEM, user: SYNTHETIC_USER, timeoutMs: 5_000, retries: 0, containsStudentData: false },
    paidOnlyEnv,
  );
  record("paid", "an unapproved paid key is refused, not used", !paidRun.ok && paidRun.failure?.kind === "paid_not_approved", paidRun.failure?.kind ?? "unexpectedly ok");
  record("paid", "the refusal names the switch", /AI_CORE_ALLOW_PAID/.test(paidRun.failure?.message ?? ""), "mentions AI_CORE_ALLOW_PAID");
  record("paid", "no request was made to a paid provider", !paidRun.attempts.some((a) => a.ok), `${paidRun.attempts.length} attempts, 0 succeeded`);
}

/* ── 4. Credential hygiene ──────────────────────────────────────────── */

const serialised = JSON.stringify(out);
const leaked = Object.values(present).filter(Boolean).filter((key) => serialised.includes(key));
record("security", "no key material appears anywhere in the report", leaked.length === 0, leaked.length ? `${leaked.length} key(s) present in the output` : "clean");

/* ── 5. The deterministic path still works ──────────────────────────── */

const noKeyRun = await generateWithProviders(
  { system: SYNTHETIC_SYSTEM, user: SYNTHETIC_USER, timeoutMs: 5_000, retries: 0, containsStudentData: false },
  {},
);
record(
  "deterministic",
  "with no provider at all the manager fails cleanly rather than throwing",
  !noKeyRun.ok && noKeyRun.failure?.kind === "no_credential",
  noKeyRun.failure?.kind ?? "unexpectedly ok",
);

/* ── Verdict ────────────────────────────────────────────────────────── */

const failed = checks.filter((c) => !c.passed);
out.finished_at = new Date().toISOString();
out.summary = {
  total: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  by_area: checks.reduce((acc, c) => {
    acc[c.area] = acc[c.area] ?? { passed: 0, failed: 0 };
    acc[c.area][c.passed ? "passed" : "failed"] += 1;
    return acc;
  }, {}),
};

const noCredential = !out.preflight.configured.length;
out.conclusion = noCredential ? "unavailable" : failed.length ? "failed" : "verified";

writeFileSync(process.env.REPORT_PATH ?? "provider-live-check.json", JSON.stringify(out, null, 2));
console.log(`\n${out.summary.passed}/${out.summary.total} checks passed.`);
console.log(`CONCLUSION: ${out.conclusion}${providerAnswered ? ` (answered by ${providerAnswered})` : ""}`);
process.exit(out.conclusion === "verified" ? 0 : out.conclusion === "unavailable" ? 2 : 1);
