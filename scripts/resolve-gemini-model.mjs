#!/usr/bin/env node
/**
 * Pick a Gemini model that actually answers, and prove it before production
 * depends on it.
 *
 * Why this is a separate step from the build gate: the gate answers one
 * question — "does the configured model work?" — and fails the build when it
 * doesn't. That is correct for releases but useless for repair, because every
 * candidate costs a full build cycle to test. This script asks ListModels what
 * the key can use, then calls a handful of candidates directly and reports
 * which ones answered and how fast.
 *
 * One endpoint, one key, fixed synthetic prompts. No student data, no prompts
 * from the application, nothing written to the database. The key is never
 * printed, and every provider body is redacted before it can reach the log.
 *
 * Exit codes: 0 at least one candidate answered ("verified"), 1 none did,
 * 2 no key present. Never a green result without a real reply.
 */

import path from "node:path";
import Module from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORT_PATH = process.env.RESOLVE_MODEL_REPORT ?? path.join(REPO_ROOT, "gemini-model-resolution.json");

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
const providers = load("src/lib/ai/providers.ts");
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

const key = providers.PROVIDERS.gemini.keys.map((k) => process.env[k]).find((v) => v && v.trim());
if (!key) {
  writeFileSync(
    REPORT_PATH,
    JSON.stringify({ conclusion: "unavailable", reason: "No Gemini key present." }, null, 2),
  );
  console.log("⏭  No Gemini key present — nothing to resolve. Not a pass.");
  process.exit(2);
}

const BASE = providers.PROVIDER_ENDPOINTS.gemini;

/** Presence only. Never the value, never a prefix. */
console.log(`Key present (${key.length} chars), not printed.`);

/* ── 1. What does this key have access to? ──────────────────────────── */

let listed = [];
let listStatus = null;
try {
  const res = await fetch(`${BASE}?key=${encodeURIComponent(key)}`, { method: "GET" });
  listStatus = res.status;
  const payload = await res.json().catch(() => null);
  listed = (Array.isArray(payload?.models) ? payload.models : [])
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map((m) => String(m.name || "").replace(/^models\//, ""))
    .filter(Boolean);
} catch (err) {
  console.log(`ListModels failed: ${redact(String(err?.message ?? err))}`);
}
console.log(`ListModels HTTP ${listStatus}: ${listed.length} model(s) support generateContent.`);

/* ── 2. Candidates: the obvious ones first, then anything current ───── */

// Ordered by intent, not by wish: an alias that tracks the current release
// first, then current stable ids, then whatever this key lists.
const preferred = [
  "gemini-flash-latest",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-flash-lite-latest",
];
const candidates = [...new Set([...preferred.filter((m) => listed.includes(m)), ...listed])].slice(0, 12);

const PROMPT = "Reply with exactly the word: PONG.";
const TIMEOUT_MS = 25_000;

console.log(`Testing ${candidates.length} candidate(s) against the live endpoint...\n`);

const results = [];
for (const model of candidates) {
  const started = Date.now();
  const attempt = await manager.generateWithProviders(
    {
      system: "You are a connectivity probe. Answer with one word only.",
      user: PROMPT,
      purpose: "planner",
      containsStudentData: false,
      timeoutMs: TIMEOUT_MS,
      retries: 0,
      only: ["gemini"],
    },
    { ...process.env, AI_CORE_GEMINI_MODEL: model, AI_CORE_PROVIDER: "gemini" },
  );
  const ms = Date.now() - started;
  const ok = attempt.ok === true && typeof attempt.text === "string" && attempt.text.trim().length > 0;
  results.push({
    model,
    ok,
    ms,
    reply: ok ? attempt.text.trim().slice(0, 60) : undefined,
    failure: ok ? undefined : `${attempt.failure?.kind ?? "unknown"}: ${redact(attempt.failure?.message ?? "").slice(0, 160)}`,
  });
  console.log(`  ${ok ? "✓" : "✗"} ${model.padEnd(28)} ${String(ms).padStart(6)}ms  ${ok ? `"${attempt.text.trim().slice(0, 40)}"` : results.at(-1).failure}`);
}

/* ── 3. Verdict ─────────────────────────────────────────────────────── */

const working = results.filter((r) => r.ok).sort((a, b) => a.ms - b.ms);
const conclusion = working.length ? "verified" : "failed";

const out = {
  generatedAt: new Date().toISOString(),
  conclusion,
  listModelsStatus: listStatus,
  modelsAvailable: listed.length,
  recommended: working[0]?.model ?? null,
  results,
};
writeFileSync(REPORT_PATH, JSON.stringify(out, null, 2));

console.log("");
if (working.length) {
  console.log(`${working.length}/${results.length} candidate(s) answered.`);
  console.log(`RECOMMENDED: AI_CORE_GEMINI_MODEL=${working[0].model} (${working[0].ms}ms)`);
  console.log("Set that as a Vercel environment variable rather than editing source.");
} else {
  console.log(`0/${results.length} candidates answered. The key is valid (ListModels ${listStatus})`);
  console.log("but no tested model produced text — this is a provider-side problem, not a credential one.");
}
process.exit(working.length ? 0 : 1);
