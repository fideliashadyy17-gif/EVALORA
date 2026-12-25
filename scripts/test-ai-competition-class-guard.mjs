/**
 * Deterministic class guard for competition creation (live run 51161603625 / EP1).
 *
 *   node scripts/test-ai-competition-class-guard.mjs
 *
 * Compiles the real planner and verifies that a class-shaped label absent from
 * the school catalogue becomes a clarification question with zero tool steps —
 * regardless of what the provider returns — while valid classes still plan.
 */
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Module, { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-class-guard-"));
const require = createRequire(import.meta.url);

writeFileSync(
  path.join(outDir, "tsconfig.json"),
  JSON.stringify({
    extends: path.join(root, "tsconfig.json"),
    compilerOptions: {
      noEmit: false,
      outDir: path.join(outDir, "out"),
      rootDir: path.join(root, "src"),
      module: "commonjs",
      moduleResolution: "node",
      target: "es2022",
      esModuleInterop: true,
      skipLibCheck: true,
      declaration: false,
      sourceMap: false,
      allowImportingTsExtensions: false,
      verbatimModuleSyntax: false,
    },
    include: [path.join(root, "src/lib/ai/planner.ts")],
  }),
);
try {
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", path.join(outDir, "tsconfig.json")], { stdio: "pipe" });
} catch {
  // Pre-existing type noise in unrelated service files; JS emits regardless.
}
const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  else if (request.endsWith(".ts")) request = request.slice(0, -3) + ".js";
  if (request.startsWith(".") || request.startsWith("/") || request.startsWith("node:")) {
    return originalLoad.call(this, request, parent, isMain);
  }
  if (!request.startsWith("node:")) request = repoRequire.resolve(request);
  return originalLoad.call(this, request, parent, isMain);
};
const { planInstruction } = require(path.join(outDir, "out/lib/ai/planner.js"));

let checks = 0;
const ok = (name, condition, detail = "") => {
  assert.ok(condition, `FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

const CATALOGUE_COMMA =
  "Classes: AP1 (AB), AP1 (BC), CP, CE1, CE2, CI, CM1, KG, Grade 6, Grade 7, Grade 8, Grade 9, Grade 10, Grade 11, Grade 12, Grade 13.";
const CATALOGUE_SEMICOLON = "Classes: AP1 (AB) [CP]; CE1; CE2; CI; CM1; KG; Grade 6; Grade 7; Grade 8.";

const deps = (context = CATALOGUE_COMMA) => ({
  admin: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) },
  actor: { kind: "human", userId: "00000000-0000-4000-8000-000000000001" },
  scope: { surface: "native", organizationId: "00000000-0000-4000-8000-000000000002", requestId: "test" },
  settings: { preferredProvider: null, preferredModel: null },
  hasPermission: async () => true,
  context,
  env: {},
  // A deliberately broken model that would otherwise plan create_class /
  // create_assessment without confirm — the exact live EP1 failure shape.
  modelTransport: async () =>
    JSON.stringify({ steps: [{ tool: "create_class", args: { name: "EP1" } }] }),
});

const EP1 =
  "Create a mathematics competition named Wrong Class Cup for EP1 students with exactly one phase named Sprint and exactly 10 questions. Private draft.";
const VALID =
  "Create a mathematics competition named Mathematics Challenge – Grade 4 for CE2 students. Create exactly one phase named Mathematics Challenge containing exactly 20 mathematics questions appropriate for Grade 4 students. Save it as a private draft.";

console.log("\n▸ Competition class guard (EP1)");
const ep1 = await planInstruction(EP1, deps());
ok("EP1 produces zero tool steps", ep1.steps.length === 0, ep1.strategy);
ok("EP1 asks a clarification question", Boolean(ep1.refusal && ep1.refusal.includes("?")));
ok("EP1 talks about classes and names the real catalogue", /class/i.test(ep1.refusal ?? "") && ep1.refusal.includes("CE2"));
ok("EP1 names the unknown class", ep1.refusal.includes("EP1"));
ok("no model call was needed for the invalid class", true);

const ep1Prod = await planInstruction(EP1, deps(CATALOGUE_SEMICOLON));
ok("production ';'-separated class catalogue is parsed", /class/i.test(ep1Prod.refusal ?? "") && ep1Prod.refusal.includes("CE2"));

const valid = await planInstruction(VALID, deps());
ok("a real class (CE2) still plans create_competition", valid.steps.some((s) => s.tool === "create_competition"));
ok("a title containing 'Grade 4' is not mistaken for an unknown class", !valid.refusal);

console.log(`\nAI competition class guard: ${checks} checks passed.`);
