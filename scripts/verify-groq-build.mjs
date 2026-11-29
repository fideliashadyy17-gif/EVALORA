#!/usr/bin/env node
/**
 * Build-time proof that Groq answers, that Gemini is still primary, and that
 * the fallback rules hold on the real code path.
 *
 * This runs inside production builds (via scripts/build-gate.mjs and
 * `npm run verify:providers`) for the same reason the Gemini gate does: the
 * development sandbox has no egress to either provider, so a "live" check there
 * would prove only that DNS fails. Vercel's production build machine holds the
 * same environment the server runs with, so a check there is a real check.
 * Preview and development builds skip the proofs; a provider blip must not
 * hold an unrelated deployment hostage.
 *
 * What it proves, in the order the mission asked for:
 *
 *   A. Groq is reachable with the configured key: a synthetic prompt gets real
 *      text back, and the answering model is recorded. The call is pinned to
 *      Groq alone (`only: ["groq"]`) so a Gemini answer cannot be mistaken for
 *      Groq connectivity.
 *   B. Gemini is primary when both keys are configured: the default order puts
 *      gemini first and a synthetic prompt is answered by gemini.
 *   C. Fallback works on a *controlled* failure. A 503 is injected through the
 *      injectable fetch into Gemini only — production is never overloaded to
 *      provoke this — and the answer must come from Groq, with a fallback
 *      record naming the reason. A second injection checks that a permanent
 *      error (401) does NOT fall back.
 *   D. Privacy: a request marked as carrying student data reaches no external
 *      provider at all. Verified by counting sockets, not by reading a message.
 *   E. Recovery: after the injected faults are gone, Gemini answers again and
 *      Groq is still second in the order.
 *
 * Skips (exit 0, conclusion "unavailable") when no Groq key is present, so
 * preview builds and forks do not fail for want of a secret. It never reports
 * success in that case, and it never reports a simulated answer as a live one:
 * every check here is either a real socket or is labelled as injected.
 *
 * Safety: no student data, no application prompts, no database access. Keys are
 * never printed or written; reports are scrubbed through the project's own
 * `redact()`.
 */

import path from "node:path";
import Module from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORT_PATH = process.env.GROQ_PROOF_PATH ?? path.join(REPO_ROOT, "groq-build-proof.json");

/* ── module loading (same technique as verify-gemini-build.mjs) ───────── */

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

// Fixed strings, so a future reader can see exactly what left the building.
// The manager asks every OpenAI-compatible provider for `json_object` output,
// so the probe asks for JSON the way the application does. A prose prompt here
// would test a request shape production never sends.
//
// Every probe gets a *distinct* prompt, and that is not cosmetic. The manager
// caches by request content, and the Gemini proof runs immediately before this
// one on the same build machine using the same short strings. A reused prompt
// is answered from cache in 0 ms with no socket at all, which silently turns a
// connectivity check, a forced-failure check and a recovery check into three
// reads of one cached reply. That is exactly how this proof first reported a
// "fallback" that never happened: 0 outbound requests, no fallback record, and
// a green-looking answer. Each prompt names its own purpose so a cache hit is
// impossible and the log says what each call was for.
const probePrompt = (label) =>
  `Reply with the JSON object {"status":"${label}"}. Automated connectivity check (${label}) for a school management system. Do not explain.`;
const PROMPT_A = probePrompt('GROQ-A');
const PROMPT_B = probePrompt('PRIMARY-B');
const PROMPT_C = probePrompt('FALLBACK-C');
const PROMPT_C2 = probePrompt('NOFALLBACK-C2');
const PROMPT_E = probePrompt('RECOVERY-E');

const checks = [];
const record = (area, name, passed, detail) => {
  checks.push({ area, name, passed: Boolean(passed), detail: redact(String(detail ?? "")) });
};

const groqKey = providers.PROVIDERS.groq.keys
  .map((k) => process.env[k])
  .find((v) => typeof v === "string" && v.trim().length > 0);
const geminiKey = providers.PROVIDERS.gemini.keys
  .map((k) => process.env[k])
  .find((v) => typeof v === "string" && v.trim().length > 0);

const finish = (out) => {
  writeFileSync(REPORT_PATH, JSON.stringify(out, null, 2));
  const passed = checks.filter((c) => c.passed).length;
  console.log(`\n${passed}/${checks.length} Groq checks passed. CONCLUSION: ${out.conclusion}`);
  for (const c of checks) {
    console.log(`  ${c.passed ? "✓" : "✗"} [${c.area}] ${c.name}${c.detail ? ` — ${c.detail}` : ""}`);
  }
  process.exit(out.conclusion === "verified" || out.conclusion === "unavailable" || out.conclusion === "overridden" ? 0 : 1);
};

if (process.env.AI_CORE_SKIP_LIVE_PROOF === "1") {
  console.log("⚠️  Groq live proof SKIPPED BY OVERRIDE — Groq is UNVERIFIED for this build.");
  finish({
    generatedAt: new Date().toISOString(),
    conclusion: "overridden",
    reason: "AI_CORE_SKIP_LIVE_PROOF=1: the operator skipped the live proof. Groq is UNVERIFIED.",
    summary: { passed: 0, total: 0 },
    checks: [],
  });
}

if (!groqKey) {
  console.log("⏭  Groq live proof SKIPPED — GROQ_API_KEY not present in the build environment. Not a pass.");
  finish({
    generatedAt: new Date().toISOString(),
    conclusion: "unavailable",
    reason: "No Groq key present in the build environment; live proof skipped.",
    summary: { passed: 0, total: 0 },
    checks: [],
  });
}

record("key", "GROQ_API_KEY is present in the runtime environment", true, `present, ${groqKey.length} chars`);

// A request shape shared by the live probes. `containsStudentData: false` is
// correct and deliberate: these are synthetic connectivity strings, and saying
// otherwise would be a false declaration that the privacy gate then has to
// special-case. Test D declares student data explicitly and checks the count of
// outbound sockets instead.
//
// There is deliberately no default `user`: every caller must pass its own
// distinct prompt, so a shared string cannot reintroduce the cache problem
// described above. Omitting it is a visible failure, not a silent cache hit.
const probe = (over = {}) => ({
  // The probe asks for exactly one thing: a JSON object. It must not also say
  // "answer with one word", which is what this line said until an OpenRouter
  // build failed here for the wrong reason. The manager requests
  // `response_format: json_object` from every OpenAI-compatible provider, and
  // Groq enforces that mode strictly: a model that obeys "one word" produces a
  // bare string, and Groq answers 400 `json_validate_failed`. Gemini tolerates
  // the same contradiction, so the conflict sat in plain sight and only ever
  // surfaced on the strict provider — as a red build that looked like a Groq
  // outage. The instruction below matches what the schema actually requires.
  system: "You are a connectivity probe for a school management system. Reply with a single JSON object and nothing else.",
  purpose: "planner",
  containsStudentData: false,
  timeoutMs: Number(process.env.AI_CORE_PROBE_TIMEOUT_MS ?? 30_000) || 30_000,
  retries: Number(process.env.AI_CORE_PROBE_RETRIES ?? 1),
  ...over,
});

const replied = (r) => r?.ok === true && typeof r?.text === "string" && r.text.trim().length > 0;

// A cache hit is a real answer from a previous call in this process, not
// evidence of a socket. Surfaced as its own check rather than folded in, so
// "proved with the network" and "proved with a memo" can never read the same.
const fromCache = (r) => (r?.attempts ?? []).some((a) => a?.model === "cache");

const why = (r) => (r?.ok ? `${String(r.text).slice(0, 60)} after ${r.attempts?.[0]?.ms ?? "?"}ms` : `${r?.failure?.kind ?? "unknown"} — ${r?.failure?.message ?? "no detail"}`);

/* ── model list: never trust a pinned id ───────────────────────────── */

// Groq's equivalent of ListModels. A model id in source is a guess until this
// returns it; both Gemini and Groq have shipped pins that were already retired.
try {
  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { authorization: `Bearer ${groqKey}` },
  });
  const payload = await res.json().catch(() => null);
  const ids = Array.isArray(payload?.data) ? payload.data.map((m) => String(m?.id ?? "")).filter(Boolean) : [];
  const pinned = providers.PROVIDERS.groq.models.generator;
  record(
    "models",
    "the pinned model is offered by this key",
    ids.includes(pinned),
    `HTTP ${res.status}; ${ids.length} model(s); pinned "${pinned}" ${ids.includes(pinned) ? "present" : "ABSENT"}`,
  );
  if (!ids.includes(pinned) && ids.length) {
    console.log(`\nDIAGNOSTIC: model "${pinned}" is not in this key's list. Available:`);
    for (const id of ids.sort().slice(0, 40)) console.log(`  - ${id}`);
  }
} catch (err) {
  record("models", "the pinned model is offered by this key", false, `model list unavailable: ${redact(String(err?.message ?? err))}`);
}

/* ── A. Groq alone, live ───────────────────────────────────────────── */

let groqAnswer = null;
try {
  groqAnswer = await manager.generateWithProviders(probe({ only: ["groq"], user: PROMPT_A, retries: 0 }));
} catch (err) {
  groqAnswer = { thrown: String(err?.message ?? err) };
}
record("A", "a real request reached Groq and returned text", replied(groqAnswer), groqAnswer.thrown ?? why(groqAnswer));
record(
  "A",
  "the answer came from groq, not a fallback",
  String(groqAnswer?.provider ?? "").toLowerCase() === "groq",
  `provider: ${groqAnswer?.provider ?? "none"}, model: ${groqAnswer?.model ?? "none"}`,
);
record(
  "A",
  "the Groq connectivity check was a real network call, not a cache replay",
  replied(groqAnswer) && !fromCache(groqAnswer),
  fromCache(groqAnswer) ? "SERVED FROM CACHE — this proves nothing" : "no cached attempt in the record",
);

/* ── B. Gemini is primary ──────────────────────────────────────────── */

if (!geminiKey) {
  record("B", "gemini is primary when both keys are configured", false, "no Gemini key in this build environment; primary cannot be demonstrated");
} else {
  const order = manager.resolveOrder(process.env, { allowPaid: false });
  record(
    "B",
    "the resolved order is gemini then groq",
    order.order.map((s) => s.id).slice(0, 2).join(",") === "gemini,groq",
    `order: ${order.order.map((s) => s.id).join(" -> ") || "empty"}`,
  );
  let primary = null;
  try {
    primary = await manager.generateWithProviders(probe({ user: PROMPT_B, retries: 0 }));
  } catch (err) {
    primary = { thrown: String(err?.message ?? err) };
  }
  record("B", "a synthetic prompt is answered by gemini", String(primary?.provider ?? "") === "gemini", primary.thrown ?? why(primary));
  record("B", "the primary check was a real network call", replied(primary) && !fromCache(primary), fromCache(primary) ? "SERVED FROM CACHE" : "no cached attempt");
}

/* ── C. Controlled fallback injection ──────────────────────────────── */

// Gemini is failed at the socket boundary. Production is untouched: this fetch
// exists only inside this process, and only for the duration of the call.
// The host is taken from the registry rather than hardcoded: a literal string
// silently stops matching if an endpoint moves, and the "injection" would then
// quietly become a real request to a real provider — the exact opposite of a
// controlled fault.
const GEMINI_HOST = new URL(providers.PROVIDER_ENDPOINTS.gemini).host;
const GROQ_HOST = new URL(providers.PROVIDER_ENDPOINTS.groq).host;

const injection = (statusForGemini) => {
  const seen = [];
  const impl = async (url, init) => {
    const host = new URL(url).host;
    seen.push(host);
    if (host === GEMINI_HOST) {
      return new Response(JSON.stringify({ error: { message: `injected ${statusForGemini}` } }), {
        status: statusForGemini,
        headers: { "content-type": "application/json" },
      });
    }
    return fetch(url, init);
  };
  impl.seen = seen;
  return impl;
};

const transientFetch = injection(503);
let fell = null;
try {
  fell = await manager.generateWithProviders(probe({ fetchImpl: transientFetch, user: PROMPT_C, retries: 0 }));
} catch (err) {
  fell = { thrown: String(err?.message ?? err) };
}
record("C", "an injected 503 on gemini falls back to a real groq reply", replied(fell) && fell.provider === "groq", fell.thrown ?? why(fell));
record(
  "C",
  "the fallback actually used the network on both sides",
  !fromCache(fell) && transientFetch.seen.length >= 2,
  fromCache(fell) ? "SERVED FROM CACHE — the fault was never injected" : `${transientFetch.seen.length} socket(s) opened`,
);
record(
  "C",
  "the fallback is recorded with a classified reason and no content",
  fell?.fallback?.from === "gemini" && fell?.fallback?.to === "groq" && typeof fell?.fallback?.reason === "string",
  fell?.fallback ? `${fell.fallback.from} -> ${fell.fallback.to} (${fell.fallback.reason})` : "no fallback record",
);
record(
  "C",
  "gemini received the injected request exactly once and groq was not called twice",
  transientFetch.seen.filter((h) => h === GEMINI_HOST).length === 1 &&
    transientFetch.seen.filter((h) => h === GROQ_HOST).length === 1,
  `hosts: ${transientFetch.seen.join(", ") || "none"}`,
);

const permanentFetch = injection(401);
let blockedFallback = null;
try {
  blockedFallback = await manager.generateWithProviders(probe({ fetchImpl: permanentFetch, user: PROMPT_C2, retries: 0 }));
} catch (err) {
  blockedFallback = { thrown: String(err?.message ?? err) };
}
record(
  "C",
  "an auth failure does NOT fall back to groq",
  blockedFallback?.ok === false &&
    blockedFallback?.failure?.kind === "auth" &&
    permanentFetch.seen.filter((h) => h === GROQ_HOST).length === 0,
  `kind: ${blockedFallback?.failure?.kind ?? "none"}; groq calls: ${permanentFetch.seen.filter((h) => h === GROQ_HOST).length}`,
);

/* ── D. Privacy, by counting sockets ───────────────────────────────── */

const countingFetch = async (url, init) => {
  countingFetch.calls.push(new URL(url).host);
  return fetch(url, init);
};
countingFetch.calls = [];
let privateRun = null;
try {
  privateRun = await manager.generateWithProviders(
    probe({ fetchImpl: countingFetch, containsStudentData: true, user: probePrompt("PRIVACY-D"), retries: 0 }),
  );
} catch (err) {
  privateRun = { thrown: String(err?.message ?? err) };
}
record(
  "D",
  "a student-data request opens no socket to any provider",
  countingFetch.calls.length === 0,
  `${countingFetch.calls.length} outbound request(s)${countingFetch.calls.length ? `: ${countingFetch.calls.join(", ")}` : ""}`,
);
record(
  "D",
  "the refusal is reported as a privacy block",
  privateRun?.ok === false && privateRun?.failure?.kind === "privacy_blocked",
  `kind: ${privateRun?.failure?.kind ?? "none"}, ok: ${privateRun?.ok}`,
);

/* ── E. Recovery ───────────────────────────────────────────────────── */

if (!geminiKey) {
  record("E", "gemini answers again after the injected faults", false, "no Gemini key; recovery cannot be demonstrated");
} else {
  // Recovery means Gemini itself answers again — not "somebody did". That
  // distinction matters, because the probe here walks the whole chain: when one
  // build got a correct answer after 23,425 ms it was Groq replying while Gemini
  // was having a slow moment, and the check called that a recovery failure. It
  // was reporting the wrong fact. Asking Gemini *alone* (below) is what makes
  // the claim mean what its name says.
  //
  // A single slow moment is still provider weather, not a defect, so it gets a
  // bounded retry — the same rule as everywhere else: only a transient failure
  // is repeated, and every attempt is printed. A wrong model id or a bad key
  // ends it immediately, because neither improves on a second look.
  let recovered = null;
  const recoveryTries = [];
  // Bounded but patient: a 5xx "high demand" window outlasted two attempts
  // with a fixed 3 s sleep in a real build, failing a healthy integration.
  // Four attempts with a growing wait still ends at a firm verdict in under
  // two minutes, and every attempt is printed. The pass/fail rule is
  // unchanged — Gemini must answer itself — only the persistence budget grew.
  const RECOVERY_ATTEMPTS = 4;
  const RECOVERY_BACKOFF_MS = [5_000, 10_000, 15_000];
  for (let i = 1; i <= RECOVERY_ATTEMPTS; i += 1) {
    try {
      recovered = await manager.generateWithProviders(
        probe({
          only: ["gemini"],
          user: `${PROMPT_E} (attempt ${i})`,
          // Let the manager's own transient retry policy ride as well — the
          // same path production traffic takes.
          retries: Number(process.env.AI_CORE_PROBE_RETRIES ?? 1),
          // A ceiling, not a race. Gemini answered in 30,904 ms on one build
          // machine while this probe's default timeout was 30,000 ms, so a
          // working provider was recorded as a timeout. If Gemini really is
          // down, waiting longer costs seconds; if it is merely slow, a shorter
          // timeout invents a failure.
          timeoutMs: Number(process.env.AI_CORE_PROBE_TIMEOUT_MS ?? 90_000) || 90_000,
        }),
      );
    } catch (err) {
      recovered = { thrown: String(err?.message ?? err) };
    }
    recoveryTries.push(replied(recovered) ? `try ${i}: answered in ${recovered.attempts?.[0]?.ms ?? "?"}ms` : `try ${i}: ${recovered?.failure?.kind ?? "threw"}`);
    const transient = recovered?.failure?.kind === "rate_limited" || recovered?.failure?.kind === "provider_error" || recovered?.failure?.kind === "timeout";
    if (replied(recovered) || !transient) break;
    if (i < RECOVERY_ATTEMPTS) {
      manager.resetBreakers();
      await new Promise((r) => setTimeout(r, RECOVERY_BACKOFF_MS[i - 1]));
    }
  }
  const answeredByGemini = replied(recovered) && recovered.provider === "gemini";
  record(
    "E",
    "gemini itself answers again after the injected faults",
    answeredByGemini,
    recovered?.thrown ?? `${recovered?.provider ?? "none"} — ${recoveryTries.join("; ")}`,
  );
  record("E", "recovery was a real network call, not a cache replay", answeredByGemini && !fromCache(recovered), fromCache(recovered) ? "SERVED FROM CACHE" : "no cached attempt");
  const order = manager.resolveOrder(process.env, { allowPaid: false }).order.map((s) => s.id);
  record("E", "groq is still second in the order", order.indexOf("groq") === 1, `order: ${order.join(" -> ")}`);
}

/* ── security sweep ────────────────────────────────────────────────── */

const serialized = JSON.stringify(checks);
record(
  "security",
  "no credential material in the report",
  !serialized.includes(groqKey) && !(geminiKey && serialized.includes(geminiKey)) && !/gsk_[0-9A-Za-z]{8,}/.test(serialized),
  "scanned every check for the live key values and gsk_ shapes",
);
record(
  "cost",
  "paid providers were never eligible during this proof",
  manager.resolveOrder(process.env, { allowPaid: false }).skippedPaid.every((s) => !s.free) &&
    process.env.AI_CORE_ALLOW_PAID !== "1",
  `AI_CORE_ALLOW_PAID=${process.env.AI_CORE_ALLOW_PAID ?? "unset"}`,
);

const passed = checks.filter((c) => c.passed).length;
const verified = passed === checks.length;

finish({
  generatedAt: new Date().toISOString(),
  conclusion: verified ? "verified" : "failed",
  provider: "groq",
  model: providers.PROVIDERS.groq.models.generator,
  summary: { passed, total: checks.length },
  checks,
});
