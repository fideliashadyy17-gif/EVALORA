#!/usr/bin/env node
/**
 * Build-time live proof that the configured Arena AI key actually answers.
 *
 * This check is informational: a failure prints a loud warning and writes an
 * honest report (`conclusion: "failed"`), but NEVER blocks a deployment. Arena
 * credits, model availability and network blips must not prevent shipping an
 * unrelated fix. The blocking real-AI gate lives in CI, in
 * `.github/workflows/live-provider-check.yml` and `live-ai-verification.yml`.
 *
 * Why this runs during `next build` rather than in the sandbox:
 *
 *   The development sandbox used to configure EVALORA has no route to
 *   api.arena.ai at all — TLS is reset before any request leaves. A "live"
 *   check run there would fail for network reasons and prove nothing about the
 *   key. Vercel's build machine has open egress and holds the same production
 *   environment the server runs with, so a check there is a real check: same
 *   key, same manager, same privacy filter, real socket.
 *
 * What is proven, in order:
 *
 *   1. The key is present in the *build* environment (i.e. the server runtime
 *      environment), not merely stored in a dashboard.
 *   2. A synthetic prompt gets a real answer back from Arena AI through the
 *      project's own provider manager — no hand-rolled fetch.
 *   3. The reply arrives in the JSON protocol the assistant's tool planning
 *      depends on, and a planner-shaped prompt yields a parseable plan.
 *   4. Conversation context survives a second turn that references the first.
 *   5. The privacy guard refuses that same provider when the request is marked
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
const REPORT_PATH = process.env.ARENA_PROOF_PATH ?? path.join(REPO_ROOT, "arena-build-proof.json");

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
const aiMarking = load("src/lib/ai-marking.ts");
Module._load = function (request) {
  if (request === "./providers") return providers;
  if (request === "./agents/roles") return roles;
  if (request === "./providerManager") return manager;
  if (request === "../ai-marking") return aiMarking;
  if (request === "server-only" || request === "next/cache" || request === "next/headers") return {};
  return original.apply(this, arguments);
};
const manager = load("src/lib/ai/providerManager.ts");
const providerCore = load("src/lib/ai/provider.ts");
Module._load = original;

const redact = typeof manager.redact === "function" ? manager.redact : (s) => String(s);

/* ── the check ─────────────────────────────────────────────────────── */

// Fixed strings so a future reader can see exactly what left the building.
const SYNTHETIC_PROMPT =
  'Reply with exactly this JSON object and nothing else: {"pong":true}. This is an automated connectivity check for a school management system.';

// An explicit, auditable escape hatch. Without it, a transient provider outage
// on release day would block every deployment, including security fixes. With
// it, an operator can still ship — but the report says the AI was NOT proven,
// so nobody can mistake an override for evidence.
const OVERRIDDEN = process.env.AI_CORE_SKIP_LIVE_PROOF === "1";

const configuredKey = providers.PROVIDERS.arena.keys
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
  console.log("⚠️  Arena AI live proof SKIPPED BY OVERRIDE — AI is UNVERIFIED for this build.");
  console.log("    Unset AI_CORE_SKIP_LIVE_PROOF to restore the gate.");
  process.exit(0);
}

if (!configuredKey) {
  const out = {
    generatedAt: new Date().toISOString(),
    conclusion: "unavailable",
    reason: "No Arena AI key present in the build environment; live proof skipped.",
    summary: { passed: 0, total: 0 },
    checks: [],
  };
  writeFileSync(REPORT_PATH, JSON.stringify(out, null, 2));
  console.log("⏭  Arena AI live proof SKIPPED — no key in the build environment. Not a pass.");
  process.exit(0);
}

record("key", "key is present in the runtime environment", true, `present, ${configuredKey.length} chars`);

const ask = (over = {}) =>
  manager.generateWithProviders({
    purpose: "planner",
    containsStudentData: false,
    timeoutMs: Number(process.env.AI_CORE_PROBE_TIMEOUT_MS ?? 30_000) || 30_000,
    // Same retry policy as production. The manager treats 503 "high demand"
    // and 429 as transient; a probe that disabled retries would fail on a
    // blip that real traffic rides out, and report a working integration as
    // broken. Measuring the degraded path is not the same as measuring the
    // path users take.
    retries: Number(process.env.AI_CORE_PROBE_RETRIES ?? 2),
    ...over,
    system: over.system ?? "You are a connectivity probe for a school management system. Return JSON only.",
    user: over.user ?? SYNTHETIC_PROMPT,
  });

let answer = null;
let failure = null;
const startedProbe = Date.now();
try {
  answer = await ask();
} catch (err) {
  failure = err;
}

// A single transient blip must not block a release that has nothing to do with
// AI. The probe is retried once on a transient failure; a rejected key or a
// wrong provider model still fails immediately, because retrying those would
// only delay a real diagnosis.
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
      answer = await ask();
    } catch (err) {
      failure = err;
    }
  }
}

const elapsedMs = Date.now() - startedProbe;

record(
  "connectivity",
  "a real request reached Arena AI and returned text",
  answer?.ok === true && typeof answer?.text === "string" && answer.text.trim().length > 0,
  failure
    ? `threw: ${failure?.message ?? failure}`
    : answer?.ok
      ? `reply after ${elapsedMs}ms: ${String(answer.text).slice(0, 120)}`
      : `failed: ${answer?.failure?.kind ?? "unknown"} — ${answer?.failure?.message ?? ""}`,
);

record(
  "connectivity",
  "the answer came from arena, not anything else",
  String(answer?.provider ?? "").toLowerCase() === "arena",
  `provider: ${answer?.provider ?? "none"}, model: ${answer?.model ?? "none"}`,
);

// The JSON protocol every EVALORA model exchange relies on: the planner, the
// exam generator, the marking suggester and the hint drafter all ask for a JSON
// object and parse it with `extractJsonObject`. If the wire changed shape, this
// is where it shows up — before a teacher ever sees a broken assistant.
let protocolOk = false;
let protocolDetail = "";
try {
  const parsed = providerCore.extractJsonObject(answer?.text ?? "");
  protocolOk = parsed !== null && typeof parsed === "object";
  protocolDetail = `parsed ${JSON.stringify(parsed).slice(0, 80)}`;
} catch (err) {
  protocolDetail = `not parseable: ${err?.message ?? err}`;
}
record("protocol", "the reply parses as a JSON object (extractJsonObject)", protocolOk, protocolDetail);

// A planner-shaped exchange: the same system prompt shape `planInstruction`
// uses, with a real tool catalogue entry, and an instruction that must produce
// a plan. This is the assistant's message round trip through Arena AI.
let planOk = false;
let planDetail = "";
try {
  const planReply = await ask({
    system:
      'You plan actions for EVALORA, a school assessment platform.\n' +
      'Return JSON only: {"steps":[{"tool":"<name>","args":{...},"why":"<short reason>"}]} with at most 3 steps.\n' +
      "Use ONLY tools from this list; anything else is rejected:\n" +
      "- create_quiz: Create a new quiz draft with generated questions.\n" +
      "- generate_question: Author and save questions in the question bank.\n" +
      "Do not include commentary outside the JSON object.",
    user: "Instruction: Create a draft quiz called Fractions Practice for Grade 8.",
  });
  const plan = providerCore.extractJsonObject(planReply.text ?? "");
  const steps = Array.isArray(plan?.steps) ? plan.steps : null;
  planOk = Boolean(steps && steps.length > 0 && typeof steps[0]?.tool === "string");
  planDetail = planOk
    ? `steps: ${steps.map((s) => s.tool).join(", ")}`
    : `no usable steps in ${JSON.stringify(plan).slice(0, 120)}`;
} catch (err) {
  planDetail = `plan round trip failed: ${err?.message ?? err}`;
}
record("assistant", "a planner-shaped instruction returns a parseable tool plan", planOk, planDetail);

// Conversation context: turn two refers to a fact established in turn one.
// EVALORA renders prior context into the prompt (organization, page and
// transcript context), so the probe reproduces that shape rather than a bare
// stateless ping.
let contextOk = false;
let contextDetail = "";
try {
  const turn1 = await ask({
    system: "You are EVALORA's assistant. Follow instructions exactly. Return JSON only.",
    user: 'Remember this code word: ZORASTES. Reply exactly {"ack":true}.',
  });
  const turn2 = await ask({
    system: "You are EVALORA's assistant. Follow instructions exactly. Return JSON only.",
    user:
      "Earlier in this conversation:\n" +
      "user: Remember this code word: ZORASTES.\n" +
      `assistant: ${String(turn1.text ?? "").slice(0, 200)}\n` +
      'Now answer: what was the code word? Reply exactly {"code":"<the word>"}.',
  });
  contextOk = /ZORASTES/i.test(String(turn2.text ?? ""));
  contextDetail = `second turn replied: ${String(turn2.text ?? "").slice(0, 100)}`;
} catch (err) {
  contextDetail = `context round trip failed: ${err?.message ?? err}`;
}
record("assistant", "conversation context carries into a second turn", contextOk, contextDetail);

record(
  "security",
  "the failure/attempt record contains no credential material",
  !/AIza|sk-[0-9A-Za-z_-]{8,}|Bearer\s+[A-Za-z0-9._-]{20,}/.test(JSON.stringify(answer ?? {}) + String(failure?.message ?? "")),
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

// Model names and counts only — never the key, never a prompt. GET /v1/models
// answers "which models can this key call", which is the next question when a
// model id is wrong, and it proves authentication independently of the probe.
try {
  const res = await fetch("https://api.arena.ai/v1/models", {
    method: "GET",
    headers: { authorization: `Bearer ${configuredKey}` },
  });
  const payload = await res.json().catch(() => null);
  const models = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
  const ids = models.map((m) => String(m?.id ?? m?.name ?? "")).filter(Boolean);
  console.log(`\nDIAGNOSTIC: GET /v1/models HTTP ${res.status}; ${ids.length} model(s) available to this key:`);
  for (const name of ids.slice(0, 40)) console.log(`  - ${name}`);
  if (!ids.length) console.log(`  (none — body: ${redact(JSON.stringify(payload)).slice(0, 300)})`);
} catch (err) {
  console.log(`\nDIAGNOSTIC: GET /v1/models unavailable — ${redact(String(err?.message ?? err))}`);
}

const passed = checks.filter((c) => c.passed).length;
const verified = passed === checks.length;

const out = {
  generatedAt: new Date().toISOString(),
  conclusion: verified ? "verified" : "failed",
  provider: "arena",
  model: answer?.model ?? providers.PROVIDERS.arena.models.generator,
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

// Warn loudly rather than block the deployment: the report says "failed", so
// nobody can mistake a warning for evidence that AI works, while a billing or
// provider outage cannot stop a release. The real-AI gate is enforced in CI.
if (!verified) {
  const kind = answer?.failure?.kind ?? "";
  console.warn(
    "\n⚠️  Arena AI live proof FAILED — warning only; the build and deployment continue. " +
      "AI is UNVERIFIED for this build (CI live-AI checks still gate releases).",
  );
  if (kind === "timeout") {
    console.warn(`Arena AI accepted the model but did not answer within ${process.env.AI_CORE_PROBE_TIMEOUT_MS ?? 30000}ms.`);
    console.warn("That is a real round-trip exceeding the budget, not a rejected key.");
  } else if (kind === "auth") {
    console.warn("The key was REJECTED by Arena AI. It is wrong, revoked, or lacks access to this model.");
  } else if (kind === "payment_required") {
    console.warn("The workspace is out of credits. Add funds at https://platform.arena.ai/dashboard.");
  } else if (["provider_error", "rate_limited", "quota_exhausted"].includes(kind)) {
    console.warn(`The failure was '${kind}', which may be transient.`);
  }
}
