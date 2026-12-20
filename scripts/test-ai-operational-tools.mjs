/**
 * Targeted verification for the operational-tool extension (one short run):
 *
 *  1. Registry  — the five new tools exist, with the declared permissions,
 *                 risk classes and approval behaviour.
 *  2. Review    — the confirmed-error checker flags seeded defects and stays
 *                 silent on a clean question.
 *  3. Transcription — the capability fails closed (no key / no attestation)
 *                 BEFORE any network socket, with typed, user-safe errors.
 *
 * Pure modules are compiled with the project's own tsc settings (same
 * technique as test-ai-core-registry.mjs); transcription.ts is transpiled
 * per-file because it carries the `server-only` boundary, which the Module
 * hook below neutralises exactly like verify-arena-build.mjs does.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import Module from "node:module";
import ts from "typescript";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/* ── 1. Compile the pure modules ───────────────────────────────────────── */
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-operational-"));
try {
  execFileSync(
    "npx",
    [
      "tsc",
      "src/lib/ai/types.ts",
      "src/lib/ai/risk.ts",
      "src/lib/ai/tools.ts",
      "src/lib/ai/questionReview.ts",
      "--outDir",
      outDir,
      "--rootDir",
      "src",
      "--module",
      "commonjs",
      "--target",
      "es2022",
      "--esModuleInterop",
      "--skipLibCheck",
      "--moduleResolution",
      "node",
      "--lib",
      "es2022,dom",
      "--resolveJsonModule",
      "--jsx",
      "preserve",
      "--downlevelIteration",
    ],
    { stdio: "pipe", cwd: root, env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" } },
  );
  const load = async (rel) => import(pathToFileURL(path.join(outDir, rel)).href);
  const { TOOLS, getTool } = await load("lib/ai/tools.js");
  const { riskOf, approvalRequired, SENSITIVE_TOOLS, READ_ONLY_TOOLS } = await load("lib/ai/risk.js");
  const { reviewQuestion } = await load("lib/ai/questionReview.js");

  let n = 0;
  const test = async (name, fn) => {
    await fn();
    n++;
    console.log("  \u2713 " + name);
  };

  const NEW_TOOLS = ["review_questions", "update_question", "update_competition", "set_competition_status", "transcribe_audio"];

  await test("registry: all five new tools resolve with descriptions and model hints", () => {
    for (const name of NEW_TOOLS) {
      const tool = getTool(name);
      assert.ok(tool, `${name} missing from the registry`);
      assert.ok(tool.description.length > 30, `${name} needs a real description`);
      assert.ok(tool.modelHint && tool.modelHint.length > 10, `${name} needs a model hint`);
      assert.match(tool.risk.permission, /^[a-z_]+\.[a-z_]+$/, `${name} permission not namespaced`);
    }
    assert.equal(new Set(TOOLS.map((t) => t.name)).size, TOOLS.length, "tool names must be unique");
  });

  await test("risk: read-only pair, ordinary writes, approval-gated status", () => {
    assert.ok(READ_ONLY_TOOLS.has("review_questions"));
    assert.ok(READ_ONLY_TOOLS.has("transcribe_audio"));
    assert.equal(riskOf("review_questions"), "ordinary");
    assert.equal(riskOf("transcribe_audio"), "ordinary");
    assert.equal(riskOf("update_question"), "ordinary");
    assert.equal(riskOf("update_competition"), "ordinary");

    assert.ok(SENSITIVE_TOOLS.has("set_competition_status"));
    assert.equal(riskOf("set_competition_status"), "sensitive");
    assert.equal(getTool("set_competition_status").risk.writes, true);
    assert.equal(getTool("set_competition_status").risk.mayRequireApproval, true);

    const demand = { requireApprovalForSensitive: true, actorKind: "agent", execute: true };
    assert.equal(approvalRequired({ ...demand, tool: "set_competition_status" }), true, "status changes must demand approval");
    assert.equal(approvalRequired({ ...demand, tool: "update_question" }), false, "ordinary edits must not demand approval");
    assert.equal(approvalRequired({ ...demand, tool: "update_competition" }), false);
  });

  await test("permissions: question edit uses questions.edit, competition edits use competitions.edit", () => {
    assert.equal(getTool("update_question").risk.permission, "questions.edit");
    assert.equal(getTool("review_questions").risk.permission, "questions.view");
    assert.equal(getTool("update_competition").risk.permission, "competitions.edit");
    assert.equal(getTool("set_competition_status").risk.permission, "competitions.edit");
    assert.equal(getTool("transcribe_audio").risk.permission, "dashboard.view");
    for (const name of ["update_question", "update_competition", "set_competition_status"]) {
      assert.match(getTool(name).risk.permission, /\.(create|edit|delete|publish|validate|manage)$/, `${name} writes under a non-write verb`);
    }
  });

  await test("review: seeded defects are confirmed, a clean question is silent", () => {
    const base = { id: "q", type: "single_choice", prompt: "What is 2 + 2?", points: 1 };
    const clean = reviewQuestion(base, [
      { label: "3", is_correct: false },
      { label: "4", is_correct: true },
    ]);
    assert.deepEqual(clean, [], "a valid choice question must produce no issues");

    const noKey = reviewQuestion(base, [
      { label: "3", is_correct: false },
      { label: "4", is_correct: false },
    ]);
    assert.ok(noKey.some((i) => i.code === "no_correct_option"), "missing answer key must be confirmed");

    const doubleKey = reviewQuestion(base, [
      { label: "3", is_correct: true },
      { label: "4", is_correct: true },
    ]);
    assert.ok(doubleKey.some((i) => i.code === "multiple_correct_single"), "two keys on single_choice must be confirmed");

    const dupes = reviewQuestion(base, [
      { label: "4", is_correct: true },
      { label: " 4 ", is_correct: false },
    ]);
    assert.ok(dupes.some((i) => i.code === "duplicate_option_labels"), "duplicate options must be confirmed");

    const numeric = reviewQuestion({ id: "q", type: "numeric", prompt: "7 × 8?", points: 2, config: {} }, []);
    assert.ok(numeric.some((i) => i.code === "numeric_missing_key"), "numeric without key must be confirmed");

    const parts = reviewQuestion({ id: "q", type: "assess_parts", prompt: "Show your work.", points: 4, config: { parts: [] } }, []);
    assert.ok(parts.some((i) => i.code === "parts_missing"), "assess_parts without parts must be confirmed");

    const empty = reviewQuestion({ id: "q", type: "short_answer", prompt: "   ", points: 1 }, []);
    assert.ok(empty.some((i) => i.code === "empty_prompt"), "empty prompt must be confirmed");
  });

  /* ── Transcription: fail closed before any socket ─────────────────────── */
  const originalLoad = Module._load;
  Module._load = function (request) {
    if (request === "server-only" || request === "next/cache" || request === "next/headers") return {};
    return originalLoad.apply(this, arguments);
  };
  const transcribePath = path.join(root, "src/lib/ai/transcription.ts");
  const compiled = ts.transpileModule(readFileSync(transcribePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const m = new Module(transcribePath);
  m.filename = transcribePath;
  m.paths = Module._nodeModulePaths(path.dirname(transcribePath));
  m._compile(compiled, transcribePath);
  Module._load = originalLoad;
  const { transcribeAudio, TranscriptionError, MAX_TRANSCRIPTION_BASE64 } = m.exports;

  const AUDIO = Buffer.from("not-really-audio").toString("base64");

  await test("transcription: refuses with no API key — nothing is sent", async () => {
    delete process.env.AI_TRANSCRIPTION_API_KEY;
    delete process.env.AI_TRANSCRIPTION_STUDENT_DATA;
    await assert.rejects(
      () => transcribeAudio({ dataBase64: AUDIO, mime: "audio/mpeg" }),
      (err) => err instanceof TranscriptionError && err.code === "not_configured" && err.message.includes("AI_TRANSCRIPTION_API_KEY"),
    );
  });

  await test("transcription: key present but student-data attestation missing — still refuses", async () => {
    process.env.AI_TRANSCRIPTION_API_KEY = "test-key-never-used";
    delete process.env.AI_TRANSCRIPTION_STUDENT_DATA;
    await assert.rejects(
      () => transcribeAudio({ dataBase64: AUDIO, mime: "audio/mpeg" }),
      (err) => err instanceof TranscriptionError && err.code === "attestation_required" && err.message.includes("AI_TRANSCRIPTION_STUDENT_DATA"),
    );
    delete process.env.AI_TRANSCRIPTION_API_KEY;
  });

  await test("transcription: unsupported mime and oversize payloads are refused before the provider", async () => {
    process.env.AI_TRANSCRIPTION_API_KEY = "test-key-never-used";
    process.env.AI_TRANSCRIPTION_STUDENT_DATA = "1";
    await assert.rejects(
      () => transcribeAudio({ dataBase64: AUDIO, mime: "text/plain" }),
      (err) => err instanceof TranscriptionError && err.code === "unsupported",
    );
    await assert.rejects(
      () => transcribeAudio({ dataBase64: "A".repeat(MAX_TRANSCRIPTION_BASE64 + 1), mime: "audio/mpeg" }),
      (err) => err instanceof TranscriptionError && err.code === "too_large",
    );
    delete process.env.AI_TRANSCRIPTION_API_KEY;
    delete process.env.AI_TRANSCRIPTION_STUDENT_DATA;
  });

  console.log(`\nOPERATIONAL TOOLS VERIFICATION PASSED (${n} checks)`);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
