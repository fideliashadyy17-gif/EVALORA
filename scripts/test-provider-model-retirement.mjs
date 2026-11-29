#!/usr/bin/env node
/**
 * A retired provider model must not present itself as an outage.
 *
 * Found in production, not in review: the live build gate sent a real request
 * and Google answered 404 — "This model models/gemini-2.5-flash is no longer
 * available to new users. Please update your code to use models/gemini-3.8-flash".
 * The key was valid, the network was fine, the integration was correct; the
 * model id in our registry had been retired underneath us.
 *
 * That is the failure mode these checks pin down:
 *
 *   • the registry no longer pins the retired id;
 *   • a 404 that names a replacement produces an error message that says so,
 *     instead of a bare status code that reads like an outage;
 *   • a 404 that names nothing does not invent a suggestion;
 *   • the extraction cannot be fed a key and echo it back.
 */

import { createRequire } from "node:module";
import Module from "node:module";
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

/* ── 1. The registry must not pin a model we already know is retired ── */

const gemini = providers.PROVIDERS.gemini;
const pinned = Object.values(gemini.models);
check(
  "gemini registry does not pin the retired gemini-2.5-flash",
  !pinned.includes("gemini-2.5-flash"),
  `pinned: ${pinned.join(", ")}`,
);
check(
  "gemini registry advertises the model Google currently serves",
  pinned.includes("gemini-3.8-flash"),
  `pinned: ${pinned.join(", ")}`,
);
check(
  "gemini is still the free tier with training caveats recorded",
  gemini.free === true && gemini.trainsOnFreeTier === true,
  "free tier + training disclosure intact (privacy rule still applies)",
);

/* ── 2. A retirement 404 must name its own remedy ───────────────────── */

const retiredBody = JSON.stringify({
  error: {
    code: 404,
    message:
      "This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.8-flash for the latest features.",
  },
});

check(
  "extracts the replacement model from a retirement message",
  providers.suggestedModelFrom(retiredBody) === "gemini-3.8-flash",
  String(providers.suggestedModelFrom(retiredBody)),
);
check(
  "a 404 that names nothing yields no suggestion",
  providers.suggestedModelFrom('{"error":{"code":404,"message":"Not Found"}}') === null,
  "no invented model id",
);
check("an empty body yields no suggestion", providers.suggestedModelFrom("") === null, "safe on empty");

/* ── 3. End to end: the manager's error must carry the remedy ───────── */

// Simulate the retirement of whatever the registry currently pins, naming a
// hypothetical successor. Written this way so the check keeps testing the
// mechanism after the registry is bumped, rather than encoding today's ids.
const currentModel = gemini.models.planner;
const successor = "gemini-9.9-flash";
const retirementBody = JSON.stringify({
  error: {
    code: 404,
    message: `This model models/${currentModel} is no longer available to new users. Please update your code to use models/${successor} for the latest features.`,
  },
});

const answer = await manager.generateWithProviders(
  {
    system: "probe",
    user: "ping",
    purpose: "planner",
    containsStudentData: false,
    retries: 0,
    fetchImpl: async () =>
      new Response(retirementBody, { status: 404, headers: { "content-type": "application/json" } }),
  },
  { AI_CORE_GEMINI_API_KEY: "test-key-not-real", AI_CORE_PROVIDER: "gemini" },
);

check("the manager reports failure, not success", answer.ok === false, `ok: ${answer.ok}`);
check(
  "the failure is classified as model_missing",
  answer.failure?.kind === "model_missing",
  `kind: ${answer.failure?.kind}`,
);
check(
  "the error names the retired model and its replacement",
  (answer.failure?.message ?? "").includes(currentModel) &&
    (answer.failure?.message ?? "").includes(successor) &&
    /retired/i.test(answer.failure?.message ?? ""),
  `names ${currentModel} -> ${successor}`,
);

// And the converse: a body suggesting the model we already use must not emit a
// pointless "retired, use the thing you are already using" hint.
const selfBody = JSON.stringify({
  error: { code: 404, message: `Please update your code to use models/${currentModel} for the latest features.` },
});
const selfAnswer = await manager.generateWithProviders(
  {
    system: "probe",
    user: "ping",
    purpose: "planner",
    containsStudentData: false,
    retries: 0,
    fetchImpl: async () => new Response(selfBody, { status: 404 }),
  },
  { AI_CORE_GEMINI_API_KEY: "test-key-not-real", AI_CORE_PROVIDER: "gemini" },
);
check(
  "a suggestion identical to the pinned model adds no misleading hint",
  !/retired/i.test(selfAnswer.failure?.message ?? ""),
  "no self-referential advice",
);

/* ── 4. The hint must never leak a credential ───────────────────────── */

const leakyBody = JSON.stringify({
  error: {
    code: 404,
    message: "use models/gemini-3.8-flash?key=AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ012345",
  },
});
const leakAnswer = await manager.generateWithProviders(
  {
    system: "probe",
    user: "ping",
    purpose: "planner",
    containsStudentData: false,
    retries: 0,
    fetchImpl: async () => new Response(leakyBody, { status: 404 }),
  },
  { AI_CORE_GEMINI_API_KEY: "test-key-not-real", AI_CORE_PROVIDER: "gemini" },
);
check(
  "a key-shaped string in the 404 body is redacted from the error",
  !/AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ012345/.test(leakAnswer.failure?.message ?? ""),
  "redaction still applies to the hint path",
);

/* ── 5. A model can be repointed without editing source ─────────────── */

// The registry will be wrong again: model ids churn faster than code ships.
// AI_CORE_<PROVIDER>_MODEL must be able to answer a retirement from the
// dashboard, so this is pinned rather than assumed.
check(
  "the manager exposes a model override for deployments",
  typeof manager.modelOverride === "function",
  "modelOverride(env, id)",
);
check(
  "AI_CORE_GEMINI_MODEL overrides the registry model",
  manager.modelOverride({ AI_CORE_GEMINI_MODEL: "gemini-flash-latest" }, "gemini") === "gemini-flash-latest",
  "override honoured",
);
check(
  "without the variable the registry model is used",
  manager.modelOverride({}, "gemini") === null,
  "no override, no surprise",
);
check(
  "a blank override is ignored rather than blanking the model",
  manager.modelOverride({ AI_CORE_GEMINI_MODEL: "   " }, "gemini") === null,
  "whitespace treated as unset",
);

// And prove the override reaches the request, not just the helper.
let requestedUrl = "";
await manager.generateWithProviders(
  {
    system: "probe",
    user: "ping",
    purpose: "planner",
    containsStudentData: false,
    retries: 0,
    fetchImpl: async (url) => {
      requestedUrl = String(url);
      return new Response(JSON.stringify({ candidates: [] }), { status: 200 });
    },
  },
  { AI_CORE_GEMINI_API_KEY: "test-key-not-real", AI_CORE_PROVIDER: "gemini", AI_CORE_GEMINI_MODEL: "gemini-flash-latest" },
);
check(
  "the override model appears in the real request URL",
  requestedUrl.includes("gemini-flash-latest"),
  requestedUrl.split("?")[0].slice(-60),
);

console.log(`\n${passed} checks passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
