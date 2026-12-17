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
 *     `containsStudentData: false` (Arena eligible) and once with `true`
 *     (Arena must be refused before any socket opens unless attested).
 *   • Proves the assistant's exchange shapes: a planner-style tool plan and a
 *     two-turn conversation whose second turn depends on the first.
 *   • Proves that Arena AI — the approved, sole provider — is activated by its
 *     key alone, and that no other provider id can answer.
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
// Arena AI only: it is the single AI provider EVALORA ships.
const KEYS = {
  arena: ["AI_CORE_ARENA_API_KEY", "ARENA_API_KEY"],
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

/* ── 1. A real request through the real manager ─────────────────────── */

let providerAnswered = null;
if (!out.preflight.configured.length) {
  record("provider", "a provider is configured", false, "no key in this job");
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
      // Synthetic: no student data, so the provider is eligible.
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
const arenaAttempts = privacyRun.attempts.filter((a) => a.provider === "arena").length;
const arenaEligible = providerStatus(process.env).providers.find((p) => p.id === "arena")?.configured;

if (!arenaEligible) {
  record("privacy", "the guard was exercised", true, "Arena not configured; nothing to exclude");
} else {
  // Either Arena was excluded (correct: no student-data attestation on file)
  // or an attested deployment answered — what must never happen is student
  // data sent to a provider that is not authorized to receive it.
  const attested = (process.env.AI_CORE_ARENA_STUDENT_DATA ?? "").trim() === "1";
  const sentToArena = privacyRun.attempts.some((a) => a.provider === "arena" && a.failure?.kind !== "circuit_open");
  record(
    "privacy",
    "student data was not sent to an unauthorized provider",
    attested ? true : !sentToArena,
    attested
      ? "AI_CORE_ARENA_STUDENT_DATA=1 attestation is on file; Arena is authorized in this environment"
      : sentToArena
        ? "Arena received student data without an attestation"
        : `${arenaAttempts} Arena attempts; nothing sent`,
  );
  if (privacyRun.failure?.kind === "privacy_blocked") {
    record("privacy", "the refusal says nothing left the server", /nothing was sent/i.test(privacyRun.failure.message), privacyRun.failure.message);
  }
}

/* ── 3. The approved provider, and only it ──────────────────────────── */

resetBreakers();
clearCache();
{
  const status = providerStatus(process.env);
  record(
    "provider",
    "Arena AI is the only provider in the active order",
    status.active.every((id) => id === "arena") && (status.active.length === 0 || status.active[0] === "arena"),
    `active: ${status.active.join(" → ") || "(none)"}`,
  );
  record(
    "provider",
    "the approved provider activates on its key alone, without a spending switch",
    !present.arena || status.active.includes("arena"),
    present.arena ? `allow_paid=${out.preflight.allow_paid}; arena active=${status.active.includes("arena")}` : "no key configured",
  );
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

/* ── 6. The assistant's exchange shapes, through the real manager ───── */

// A planner-shaped round trip: the assistant's tool protocol is a JSON plan
// validated against the tool registry. If the wire changed shape, this fails
// before a teacher ever sees a broken assistant.
if (out.preflight.configured.length) {
  resetBreakers();
  clearCache();
  const planRun = await generateWithProviders(
    {
      system:
        'You plan actions for EVALORA, a school assessment platform.\n' +
        'Return JSON only: {"steps":[{"tool":"<name>","args":{...},"why":"<short reason>"}]} with at most 3 steps.\n' +
        "Use ONLY tools from this list; anything else is rejected:\n" +
        "- create_quiz: Create a new quiz draft with generated questions.\n" +
        "- generate_question: Author and save questions in the question bank.\n" +
        "Do not include commentary outside the JSON object.",
      user: "Instruction: Create a draft quiz called Fractions Practice for Grade 8.",
      purpose: "planner",
      timeoutMs: 30_000,
      retries: 1,
      containsStudentData: false,
    },
    process.env,
  );
  let planOk = false;
  let planDetail = planRun.failure?.message ?? "";
  try {
    const raw = planRun.text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const start = raw.indexOf("{");
    const plan = JSON.parse(start >= 0 ? raw.slice(start, raw.lastIndexOf("}") + 1) : raw);
    const steps = Array.isArray(plan?.steps) ? plan.steps : null;
    planOk = Boolean(planRun.ok && steps && steps.length > 0 && typeof steps[0]?.tool === "string");
    planDetail = planOk ? `steps: ${steps.map((x) => x.tool).join(", ")}` : `no usable steps in ${JSON.stringify(plan).slice(0, 120)}`;
  } catch (err) {
    planDetail = `plan reply not parseable: ${String(err?.message ?? err).slice(0, 120)}`;
  }
  record("assistant", "a planner-shaped instruction returns a parseable tool plan", planOk, planDetail);

  // Schema-grounded competition planning against the DEPLOYED schema: fetch
  // what the runtime exposes for create_competition and ask the model to plan
  // the exact full request a teacher typed. PLANNING ONLY — nothing is
  // executed, so no test competition or question ever touches production.
  resetBreakers();
  clearCache();
  const baseUrl = (process.env.BASE_URL ?? "https://evalora-edu.online").replace(/\/+$/, "");
  let compSchemaOk = false;
  let compSchemaDetail = "schema fetch failed";
  let compPlanOk = false;
  let compPlanDetail = "";
  try {
    // The check runs at push time while Vercel may still be serving the
    // previous build, so wait for the deployed schema to actually carry the
    // tool input before judging it.
    let schemaBody = null;
    let compTool = null;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const schemaResp = await fetch(`${baseUrl}/api/ai/v1?schema=1`);
      schemaBody = await schemaResp.json();
      compTool = (schemaBody?.tools ?? []).find((t) => t.name === "create_competition");
      if (compTool?.input?.properties?.title) break;
      await new Promise((resolve) => setTimeout(resolve, 8000));
    }
    compSchemaOk = Boolean(
      compTool &&
      compTool.input?.properties?.title &&
      compTool.input?.properties?.grade_label &&
      compTool.input?.properties?.phases?.items?.properties?.max_questions,
    );
    compSchemaDetail = compSchemaOk
      ? `schema carries title, grade_label, phases[].max_questions (${Object.keys(compTool.input.properties).join(", ")})`
      : "create_competition schema is missing required properties";
    record("assistant", "the deployed create_competition schema advertises title, grade_label and phases[].max_questions", compSchemaOk, compSchemaDetail);
    if (compTool?.input?.properties?.title) {
      const askOnce = () => generateWithProviders(
        {
          system:
            "You plan actions for EVALORA, a school assessment platform.\n" +
            'Return JSON only: {"steps":[{"tool":"<name>","args":{...},"why":"<short reason>"}]} with at most 3 steps.\n' +
            "Use ONLY tools from this list; the JSON Schema of each tool's \"args\" is given — use exactly its property names:\n" +
            `- create_competition: ${compTool.description}\n  args ${JSON.stringify(compTool.input)}`,
          user:
            "Instruction: Create a mathematics competition named Calculus Competition, category Mathematics, " +
            "level CE2, exactly one phase named Calculus Competition and exactly 20 questions.",
          purpose: "planner",
          timeoutMs: 30_000,
          retries: 1,
          containsStudentData: false,
        },
        process.env,
      );
      let compRun = await askOnce();
      try {
        const raw = compRun.text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
        const start = raw.indexOf("{");
        const plan = JSON.parse(start >= 0 ? raw.slice(start, raw.lastIndexOf("}") + 1) : raw);
        const step = Array.isArray(plan?.steps) ? plan.steps[0] : null;
        const args = step?.args ?? {};
        compPlanOk = Boolean(
          compRun.ok &&
          step?.tool === "create_competition" &&
          args.title === "Calculus Competition" &&
          Array.isArray(args.phases) &&
          args.phases.length === 1 &&
          args.phases[0]?.title === "Calculus Competition" &&
          Number(args.phases[0]?.max_questions) === 20,
        );
        compPlanDetail = compPlanOk
          ? `planned ${step.tool} with title + 1 phase + ${args.phases[0].max_questions} questions`
          : `model reply did not carry the full request: ${JSON.stringify(plan).slice(0, 160)}`;
      } catch (err) {
        // A truncated model reply is a transient sample, not a verdict: take one
        // fresh one (cache cleared) before judging.
        resetBreakers();
        clearCache();
        compRun = await askOnce();
        try {
          const raw = compRun.text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
          const start = raw.indexOf("{");
          const plan = JSON.parse(start >= 0 ? raw.slice(start, raw.lastIndexOf("}") + 1) : raw);
          const step = Array.isArray(plan?.steps) ? plan.steps[0] : null;
          const args = step?.args ?? {};
          compPlanOk = Boolean(
            compRun.ok &&
            step?.tool === "create_competition" &&
            args.title === "Calculus Competition" &&
            Array.isArray(args.phases) &&
            args.phases.length === 1 &&
            args.phases[0]?.title === "Calculus Competition" &&
            Number(args.phases[0]?.max_questions) === 20,
          );
          compPlanDetail = compPlanOk
            ? `planned ${step.tool} with title + 1 phase + ${args.phases[0].max_questions} questions (second sample)`
            : `model reply did not carry the full request: ${JSON.stringify(plan).slice(0, 160)}`;
        } catch (err2) {
          compPlanDetail = `plan reply not parseable twice: ${String(err2?.message ?? err2).slice(0, 120)}`;
        }
      }
      record("assistant", "the model plans the full competition request with the real property names (planning only, no writes)", compPlanOk, compPlanDetail);
    } else {
      record("assistant", "the model plans the full competition request with the real property names (planning only, no writes)", false, "skipped: the deployed schema never exposed tool input (build still old?)");
    }
  } catch (err) {
    record("assistant", "the deployed create_competition schema advertises title, grade_label and phases[].max_questions", false, String(err?.message ?? err).slice(0, 160));
    record("assistant", "the model plans the full competition request with the real property names (planning only, no writes)", false, "skipped: " + String(err?.message ?? err).slice(0, 120));
  }

  // Conversation context: turn two refers to a fact established in turn one.
  // EVALORA renders prior context into the prompt, so the probe reproduces
  // that shape rather than a bare stateless ping.
  resetBreakers();
  clearCache();
  const turn1 = await generateWithProviders(
    {
      system: "You are EVALORA's assistant. Follow instructions exactly. Return JSON only.",
      user: 'Remember this code word: ZORASTES. Reply exactly {"ack":true}.',
      purpose: "planner",
      timeoutMs: 30_000,
      retries: 1,
      containsStudentData: false,
    },
    process.env,
  );
  clearCache();
  const turn2 = await generateWithProviders(
    {
      system: "You are EVALORA's assistant. Follow instructions exactly. Return JSON only.",
      user:
        "Earlier in this conversation:\n" +
        "user: Remember this code word: ZORASTES.\n" +
        `assistant: ${String(turn1.text ?? "").slice(0, 200)}\n` +
        'Now answer: what was the code word? Reply exactly {"code":"<the word>"}.',
      purpose: "planner",
      timeoutMs: 30_000,
      retries: 1,
      containsStudentData: false,
    },
    process.env,
  );
  const contextOk = turn1.ok && turn2.ok && /ZORASTES/i.test(String(turn2.text ?? ""));
  record(
    "assistant",
    "conversation context carries into a second turn",
    contextOk,
    `turn2 replied: ${String(turn2.text ?? "").slice(0, 100)}`,
  );
}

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
