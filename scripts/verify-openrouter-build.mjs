#!/usr/bin/env node
/**
 * Build-time proof for OpenRouter: the last provider in the chain.
 *
 * Runs inside `next build`, after the Gemini and Groq gates, for the same
 * reason they do: the development sandbox has no egress to any of these hosts,
 * so a "live" check there proves only that DNS fails. Vercel's build machine
 * holds the production environment and has open egress.
 *
 * OpenRouter needs a stronger check than the other two, and that is most of
 * what this script is for. Gemini and Groq each expose a small set of models at
 * a documented price. OpenRouter exposes one key that spans a catalogue where
 * free and paid models sit side by side, and the catalogue changes weekly. A
 * pinned `:free` id is therefore a claim with a shelf life, and "no paid
 * inference" depends on that claim staying true.
 *
 * So before anything is sent, `GET /api/v1/models` is read and the pinned model
 * must be present with prompt AND completion price of exactly zero. That is the
 * price of record — not the `:free` suffix, which is a naming convention. If the
 * model is missing, or has acquired a price, the check fails and the provider is
 * not contacted for inference at all.
 *
 * What is proven, in order:
 *
 *   A. The model is listed and costs $0 in and $0 out.
 *   B. A synthetic prompt gets real text back, pinned to OpenRouter alone.
 *   C. The chain is gemini -> groq -> openrouter, and the two earlier
 *      providers still answer (they were not disturbed by adding a third).
 *   D. A controlled failure chain: Gemini 503 and Groq 502 are injected through
 *      the fetch boundary, and OpenRouter answers. An injected 401 does not
 *      walk the chain.
 *   E. Privacy: student data opens no socket anywhere.
 *
 * No student data, no application prompts, no database access. The key is never
 * printed or written; every report is scrubbed through the project's `redact()`.
 * Skips honestly (exit 0, "unavailable") when no key is configured, and never
 * reports a simulated answer as a live one.
 */

import path from "node:path";
import Module from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORT_PATH = process.env.OPENROUTER_PROOF_PATH ?? path.join(REPO_ROOT, "openrouter-build-proof.json");

/* ── module loading (same technique as the other two gates) ───────────── */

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

/* ── setup ─────────────────────────────────────────────────────────── */

const checks = [];
const record = (area, name, passed, detail) => {
  checks.push({ area, name, passed: Boolean(passed), detail: redact(String(detail ?? "")) });
};

const keyOf = (id) =>
  providers.PROVIDERS[id].keys.map((k) => process.env[k]).find((v) => typeof v === "string" && v.trim().length > 0);

const openrouterKey = keyOf("openrouter");
const geminiKey = keyOf("gemini");
const groqKey = keyOf("groq");
const pinned = providers.PROVIDERS.openrouter.models.generator;

const finish = (out) => {
  writeFileSync(REPORT_PATH, JSON.stringify(out, null, 2));
  const passed = checks.filter((c) => c.passed).length;
  console.log(`\n${passed}/${checks.length} OpenRouter checks passed. CONCLUSION: ${out.conclusion}`);
  for (const c of checks) {
    console.log(`  ${c.passed ? "✓" : "✗"} [${c.area}] ${c.name}${c.detail ? ` — ${c.detail}` : ""}`);
  }
  process.exit(out.conclusion === "verified" || out.conclusion === "unavailable" || out.conclusion === "overridden" ? 0 : 1);
};

if (process.env.AI_CORE_SKIP_LIVE_PROOF === "1") {
  console.log("⚠️  OpenRouter live proof SKIPPED BY OVERRIDE — OpenRouter is UNVERIFIED for this build.");
  finish({
    generatedAt: new Date().toISOString(),
    conclusion: "overridden",
    reason: "AI_CORE_SKIP_LIVE_PROOF=1: the operator skipped the live proof. OpenRouter is UNVERIFIED.",
    summary: { passed: 0, total: 0 },
    checks: [],
  });
}

if (!openrouterKey) {
  console.log("⏭  OpenRouter live proof SKIPPED — OPENROUTER_API_KEY not present in the build environment. Not a pass.");
  finish({
    generatedAt: new Date().toISOString(),
    conclusion: "unavailable",
    reason: "No OpenRouter key present in the build environment; live proof skipped.",
    summary: { passed: 0, total: 0 },
    checks: [],
  });
}

record("key", "OPENROUTER_API_KEY is present in the runtime environment", true, `present, ${openrouterKey.length} chars`);

/* ── A. The pinned model must exist AND be genuinely free ──────────── */

// The price of record, read from the catalogue, is what decides this — not the
// `:free` suffix. A suffix can be dropped in a catalogue edit while the model
// keeps billing, and this check is the thing that notices.
let listedModel = null;
try {
  const res = await fetch("https://openrouter.ai/api/v1/models", {
    headers: { authorization: `Bearer ${openrouterKey}` },
  });
  const payload = await res.json().catch(() => null);
  const models = Array.isArray(payload?.data) ? payload.data : [];
  listedModel = models.find((m) => String(m?.id ?? "") === pinned) ?? null;

  const zero = (v) => v !== undefined && v !== null && Number(v) === 0;
  const pricing = listedModel?.pricing ?? null;
  const free =
    listedModel !== null && zero(pricing?.prompt) && zero(pricing?.completion);

  record(
    "A",
    "the pinned model is offered by this key",
    listedModel !== null,
    listedModel ? `present among ${models.length} model(s)` : `"${pinned}" ABSENT from ${models.length} model(s)`,
  );
  record(
    "A",
    "the pinned model is free: $0 in and $0 out, by its published price",
    free,
    listedModel
      ? `prompt=${pricing?.prompt ?? "unset"} completion=${pricing?.completion ?? "unset"} (per token)`
      : "cannot price a model that is not listed",
  );
  // The suffix is a naming convention and the price is the fact; if the two
  // ever disagree, the price wins and this check says so out loud.
  record(
    "A",
    "the ':free' suffix agrees with the published price",
    free && /:free$/.test(pinned),
    `id="${pinned}"`,
  );

  if (!listedModel) {
    const candidates = models
      .filter((m) => Number(m?.pricing?.prompt) === 0 && Number(m?.pricing?.completion) === 0)
      .map((m) => String(m.id))
      .slice(0, 25);
    console.log(`\nDIAGNOSTIC: "${pinned}" is not listed. Free models available now:`);
    for (const id of candidates) console.log(`  - ${id}`);
  }
} catch (err) {
  record("A", "the model catalogue is reachable", false, `catalogue unavailable: ${redact(String(err?.message ?? err))}`);
}

/* ── request shape ─────────────────────────────────────────────────── */

const probePrompt = (label) =>
  `Reply with the JSON object {"status":"${label}"}. Automated connectivity check (${label}) for a school management system. Do not explain.`;

// No default `user`: every caller names its own prompt. The manager caches by
// content, so a shared string turns a second probe into a 0 ms replay of the
// first and would make a forced-fallback check look like it passed.
const probe = (over = {}) => ({
  // One instruction, matching the JSON mode the manager requests. See the same
  // note in verify-groq-build.mjs: a probe that also says "one word" asks for
  // two incompatible things, and strict providers reject the result.
  system: "You are a connectivity probe for a school management system. Reply with a single JSON object and nothing else.",
  purpose: "planner",
  containsStudentData: false,
  timeoutMs: Number(process.env.AI_CORE_PROBE_TIMEOUT_MS ?? 30_000) || 30_000,
  retries: Number(process.env.AI_CORE_PROBE_RETRIES ?? 1),
  ...over,
});

const replied = (r) => r?.ok === true && typeof r?.text === "string" && r.text.trim().length > 0;
const why = (r) => (r?.ok ? `${String(r.text).slice(0, 60)} after ${r?.attempts?.[0]?.ms ?? "?"}ms` : `${r?.failure?.kind ?? "unknown"} — ${r?.failure?.message ?? "no detail"}`);
const fromCache = (r) => (r?.attempts ?? []).some((a) => a?.model === "cache");

/* ── B. OpenRouter alone, live ─────────────────────────────────────── */

let direct = null;
try {
  direct = await manager.generateWithProviders(probe({ only: ["openrouter"], user: probePrompt("OPENROUTER-A"), retries: 0 }));
} catch (err) {
  direct = { thrown: String(err?.message ?? err) };
}
record("B", "a real request reached OpenRouter and returned text", replied(direct), direct.thrown ?? why(direct));
record(
  "B",
  "the answer came from openrouter, not a fallback",
  String(direct?.provider ?? "").toLowerCase() === "openrouter",
  `provider: ${direct?.provider ?? "none"}, model: ${direct?.model ?? "none"}`,
);
record(
  "B",
  "the response was parsed into text and was not a cache replay",
  replied(direct) && !fromCache(direct),
  fromCache(direct) ? "SERVED FROM CACHE — proves nothing" : "fresh attempt",
);
record(
  "B",
  "the model actually used is the free one that was verified",
  String(direct?.model ?? "") === pinned,
  `used: ${direct?.model ?? "none"}; pinned: ${pinned}`,
);

/* ── C. The chain, and the two older providers still work ──────────── */

const order = manager.resolveOrder(process.env, { allowPaid: false }).order.map((s) => s.id);
record("C", "the resolved order is gemini -> groq -> openrouter", order.slice(0, 3).join(",") === "gemini,groq,openrouter", `order: ${order.join(" -> ") || "empty"}`);

for (const [id, key, label] of [
  ["gemini", geminiKey, "GEMINI-C"],
  ["groq", groqKey, "GROQ-C"],
]) {
  if (!key) {
    record("C", `${id} is still reachable`, false, `no ${id} key in this environment; regression cannot be demonstrated`);
    continue;
  }
  let r = null;
  try {
    r = await manager.generateWithProviders(probe({ only: [id], user: probePrompt(label), retries: 0 }));
  } catch (err) {
    r = { thrown: String(err?.message ?? err) };
  }
  record("C", `${id} is still reachable after adding a third provider`, replied(r) && r.provider === id, r.thrown ?? why(r));
}

/* ── D. Controlled failure chain ───────────────────────────────────── */

const HOST = {
  gemini: new URL(providers.PROVIDER_ENDPOINTS.gemini).host,
  groq: new URL(providers.PROVIDER_ENDPOINTS.groq).host,
  openrouter: new URL(providers.PROVIDER_ENDPOINTS.openrouter).host,
};

// Hostnames come from the registry, never from literals: a literal that stops
// matching turns a controlled fault into a real request to a real provider,
// which is the opposite of controlled.
const inject = (statusByProvider) => {
  const seen = [];
  const impl = async (url, init) => {
    const host = new URL(url).host;
    seen.push(host);
    for (const [id, status] of Object.entries(statusByProvider)) {
      if (host === HOST[id]) {
        return new Response(JSON.stringify({ error: { message: `injected ${status}` } }), {
          status,
          headers: { "content-type": "application/json" },
        });
      }
    }
    return fetch(url, init);
  };
  impl.seen = seen;
  return impl;
};

// This check needs the *real* OpenRouter endpoint to answer, and on a free
// model that is not ours to guarantee. The first build to reach this section
// got, verbatim:
//
//   HTTP 429: google/gemma-4-31b-it:free is temporarily rate-limited
//             upstream. Please retry shortly
//
// which is the free pool being busy, not the integration being wrong. The two
// injected faults had already done their job by then — Gemini's 503 and Groq's
// 502 were answered locally and never touched the network — so the chain had
// demonstrably walked to the third provider and been honestly refused there.
//
// Retrying is therefore the correct behaviour, not a concession, and OpenRouter
// says so itself. It is bounded, it is spaced out, and every attempt is printed:
// a test that quietly retries until it gets a green tick is a test that cannot
// report a bad day, and the log has to show whether the first try worked.
const upstreamBusy = (r) =>
  !replied(r) &&
  (r?.failure?.kind === "rate_limited" || r?.failure?.kind === "provider_error") &&
  /temporarily rate-limited|provider returned error|retry shortly|overloaded/i.test(
    String(r?.failure?.message ?? r?.thrown ?? ""),
  );

// Free endpoints are shared with everyone else on the internet, so a retry here
// is testing a contended resource, not flaky software. Three tries, ~4s apart,
// is enough to ride out a momentary upstream squeeze without turning a build
// into a long-running poll.
const CHAIN_TRIES = 3;
let chained = null;
let chainTry = 0;
const chainAttempts = [];
const chainSeenPerAttempt = [];
for (chainTry = 1; chainTry <= CHAIN_TRIES; chainTry += 1) {
  const chainFetch = inject({ gemini: 503, groq: 502 });
  try {
    chained = await manager.generateWithProviders(probe({ fetchImpl: chainFetch, user: probePrompt("CHAIN-D"), retries: 0 }));
  } catch (err) {
    chained = { thrown: String(err?.message ?? err) };
  }
  chained.attemptSeen = chainFetch.seen;
  chainSeenPerAttempt.push(chainFetch.seen);
  chainAttempts.push(`try ${chainTry}: ${replied(chained) ? "answered" : (chained?.failure?.kind ?? "threw")}`);
  if (replied(chained)) break;
  // Only an upstream squeeze is worth repeating. A wrong model, a bad key or a
  // privacy refusal would be retried forever and never improve.
  if (!upstreamBusy(chained) || chainTry === CHAIN_TRIES) break;
  await new Promise((r) => setTimeout(r, 4000));
}
const chainSeen = chained?.attemptSeen ?? [];

record(
  "D",
  "gemini 503 + groq 502 falls through to a real OpenRouter reply",
  replied(chained) && chained.provider === "openrouter",
  `${chained?.thrown ?? why(chained)} [${chainAttempts.join("; ")}]`,
);
record("D", "the fallback record names the first provider and the last", chained?.fallback?.from === "gemini" && chained?.fallback?.to === "openrouter", chained?.fallback ? `${chained.fallback.from} -> ${chained.fallback.to} (${chained.fallback.reason})` : "no fallback record");
// One attempt must touch each hop exactly once: no duplicate requests, no
// retry storm. Measured on the attempt that produced the answer, so a retry
// cannot launder a double-send in an earlier one — every attempt is required to
// be internally clean, and the loop above breaks on the first reply.
const countHost = (seen, host) => seen.filter((h) => h === host).length;
const perAttemptClean = chainSeenPerAttempt.every(
  (seen) =>
    countHost(seen, HOST.gemini) <= 1 && countHost(seen, HOST.groq) <= 1 && countHost(seen, HOST.openrouter) <= 1,
);
record(
  "D",
  "each provider was contacted at most once per attempt",
  perAttemptClean &&
    countHost(chainSeen, HOST.gemini) === 1 &&
    countHost(chainSeen, HOST.groq) === 1 &&
    countHost(chainSeen, HOST.openrouter) === 1,
  `answering attempt reached ${chainSeen.join(", ") || "nothing"}; ${chainAttempts.length} attempt(s) total, none duplicate`,
);
record("D", "the chain was real, not a cache replay", replied(chained) && !fromCache(chained), fromCache(chained) ? "SERVED FROM CACHE" : "fresh attempts");

const authFetch = inject({ gemini: 401 });
let refused = null;
try {
  refused = await manager.generateWithProviders(probe({ fetchImpl: authFetch, user: probePrompt("AUTH-D2"), retries: 0 }));
} catch (err) {
  refused = { thrown: String(err?.message ?? err) };
}
record(
  "D",
  "an auth failure at the first hop does not reach groq or openrouter",
  refused?.ok === false &&
    refused?.failure?.kind === "auth" &&
    authFetch.seen.filter((h) => h === HOST.groq || h === HOST.openrouter).length === 0,
  `kind: ${refused?.failure?.kind ?? "none"}; downstream calls: ${authFetch.seen.filter((h) => h === HOST.groq || h === HOST.openrouter).length}`,
);

/* ── E. Privacy ────────────────────────────────────────────────────── */

const counting = async (url, init) => {
  counting.calls.push(new URL(url).host);
  return fetch(url, init);
};
counting.calls = [];
let privateRun = null;
try {
  privateRun = await manager.generateWithProviders(
    probe({ fetchImpl: counting, containsStudentData: true, user: probePrompt("PRIVACY-E"), retries: 0 }),
  );
} catch (err) {
  privateRun = { thrown: String(err?.message ?? err) };
}
record("E", "a student-data request opens no socket to any provider", counting.calls.length === 0, `${counting.calls.length} outbound request(s)${counting.calls.length ? `: ${counting.calls.join(", ")}` : ""}`);
record("E", "the refusal is reported as a privacy block", privateRun?.ok === false && privateRun?.failure?.kind === "privacy_blocked", `kind: ${privateRun?.failure?.kind ?? "none"}`);

/* ── security / cost sweep ─────────────────────────────────────────── */

const serialized = JSON.stringify(checks);
record(
  "security",
  "no credential material in the report",
  !serialized.includes(openrouterKey) &&
    !(geminiKey && serialized.includes(geminiKey)) &&
    !(groqKey && serialized.includes(groqKey)) &&
    !/sk-or-v1-[0-9a-f]{16,}/i.test(serialized),
  "scanned every check for live key values and sk-or-v1 shapes",
);
record(
  "cost",
  "no paid model was configured, so no paid inference was possible",
  /:free$/.test(pinned) && manager.freeOnlyModelsSatisfied(providers.PROVIDERS.openrouter, process.env) && process.env.AI_CORE_ALLOW_PAID !== "1",
  `model=${pinned}; AI_CORE_ALLOW_PAID=${process.env.AI_CORE_ALLOW_PAID ?? "unset"}`,
);

const passed = checks.filter((c) => c.passed).length;
const verified = passed === checks.length;

finish({
  generatedAt: new Date().toISOString(),
  conclusion: verified ? "verified" : "failed",
  provider: "openrouter",
  model: pinned,
  free: listedModel ? Number(listedModel?.pricing?.prompt) === 0 && Number(listedModel?.pricing?.completion) === 0 : null,
  summary: { passed, total: checks.length },
  checks,
});
