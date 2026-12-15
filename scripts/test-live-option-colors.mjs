#!/usr/bin/env node
/**
 * MISSION 8 — P1 answer-option color sync.
 *
 * One shared palette (src/lib/liveOptionColors.ts) must drive BOTH the Quiz
 * Master's Live Screen and every student question interface, keyed only by
 * option POSITION (never by correctness). Exams must stay untouched.
 *
 * Covers: palette module contract, source wiring on all four consumers, and
 * a real React render of QuestionRunner (live vs exam) asserting the exact
 * Live Screen colors appear by position and never leak into exams.
 */
import { createRequire } from "node:module";
import Module from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
let passed = 0;
const failures = [];
const ok = (cond, msg) => {
  if (cond) passed += 1;
  else failures.push(msg);
};

/* ── 1. Shared palette module contract ─────────────────────────────── */
const paletteSrc = readFileSync(path.join(root, "src/lib/liveOptionColors.ts"), "utf8");
const EXPECTED_ORDER = ["bg-red-500", "bg-sky-600", "bg-amber-500", "bg-emerald-600", "bg-violet-600", "bg-pink-600"];
const orderInFile = EXPECTED_ORDER.map((c) => paletteSrc.indexOf(c));
ok(orderInFile.every((i) => i > 0), "palette module must contain the six Live Screen colors");
ok(orderInFile.every((i, idx) => idx === 0 || i > orderInFile[idx - 1]), "palette colors must appear in the original Live Screen order (red→sky→amber→emerald→violet→pink)");
ok(paletteSrc.includes('"text-white"'), "palette module must expose the shared white tile text class");
ok(paletteSrc.includes('"bg-white text-evergreen-950"'), "palette module must expose the shared white letter badge class");
ok(paletteSrc.includes("% palette.length"), "palette lookup must wrap by index (any option count)");
ok(!/correct/i.test(paletteSrc.replace(/\/\*[\s\S]*?\*\//g, "")), "palette module must not reference correctness — color is position-only");

/* ── 2. Source wiring: single source of truth on every consumer ────── */
const hostSrc = readFileSync(path.join(root, "src/app/live/[liveId]/screen/PublicScreenClient.tsx"), "utf8");
ok(hostSrc.includes('from "@/lib/liveOptionColors"'), "host Live Screen must import the shared palette module");
ok(hostSrc.includes("liveOptionColorClass("), "host Live Screen must resolve colors through the shared function");
for (const color of EXPECTED_ORDER) {
  ok(!hostSrc.includes(`"${color}"`) && !hostSrc.includes(`\`${color}`), `host must no longer hard-code the palette locally (${color})`);
}

const runnerSrc = readFileSync(path.join(root, "src/components/QuestionRunner.tsx"), "utf8");
ok(runnerSrc.includes("liveColors"), "QuestionRunner must expose the liveColors prop");
const sharedUses = runnerSrc.split("liveOptionColorClass(").length - 1;
ok(sharedUses >= 2, `QuestionRunner must use the shared palette for both option tile types (found ${sharedUses})`);
ok(runnerSrc.includes("LIVE_OPTION_TEXT_CLASS"), "QuestionRunner live tiles must use the shared text class");
ok(runnerSrc.includes("LIVE_OPTION_BADGE_CLASS"), "QuestionRunner live badges must use the shared badge class");

const playSrc = readFileSync(path.join(root, "src/app/play/[code]/PlayClient.tsx"), "utf8");
const runnerCall = playSrc.slice(playSrc.indexOf("<QuestionRunner"), playSrc.indexOf("<QuestionRunner") + 900);
ok(runnerCall.includes("liveColors"), "student Play client must enable liveColors on QuestionRunner");

const examSrc = readFileSync(path.join(root, "src/app/take-exam/[attemptId]/TakeExamClient.tsx"), "utf8");
ok(!examSrc.includes("liveColors"), "exam client must NOT enable liveColors (exams keep their own neutral styling)");
ok(!examSrc.includes("liveOptionColors"), "exam client must not import the live palette module");

/* ── 3. Runtime render: real React output, live vs exam ────────────── */
const ts = await import(path.join(root, "node_modules/typescript/lib/typescript.js"));
const compileTs = (mod, filename) => {
  const src = readFileSync(filename, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      allowJs: true,
    },
    fileName: filename,
  });
  return mod._compile(out.outputText, filename);
};
const origJsLoader = Module._extensions[".js"];
Module._extensions[".js"] = function (mod, filename) {
  if (filename.startsWith(path.join(root, "src"))) return compileTs(mod, filename);
  return origJsLoader(mod, filename);
};
Module._extensions[".tsx"] = compileTs;
Module._extensions[".ts"] = compileTs;
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith("@/")) {
    try {
      return origResolve.call(this, path.join(root, "src", request.slice(2)), parent, ...rest);
    } catch {
      /* fall through */
    }
  }
  return origResolve.call(this, request, parent, ...rest);
};

const require2 = createRequire(path.join(root, "package.json"));
const React = require2("react");
const { renderToStaticMarkup } = require2("react-dom/server");
const { QuestionRunner } = require2(path.join(root, "src/components/QuestionRunner.tsx"));

const fixture = (type) => ({
  quiz_question_id: "q-live-1",
  question_id: "q-live-1",
  type,
  prompt: "Which option do you pick?",
  points: 1,
  media_url: null,
  media_type: null,
  options: [
    { id: "o1", label: "Alpha" },
    { id: "o2", label: "Beta" },
    { id: "o3", label: "Gamma" },
    { id: "o4", label: "Delta" },
  ],
  reveal: {
    correct_option_ids: ["o3"],
    accepted_answers: [],
    numeric_answer: null,
    tolerance: null,
    correct_order: [],
    matching_pairs: [],
    summary: [],
  },
});

const renderLive = (type) =>
  renderToStaticMarkup(React.createElement(QuestionRunner, { question: fixture(type), onAnswer() {}, liveColors: true }));
const renderExam = (type) =>
  renderToStaticMarkup(React.createElement(QuestionRunner, { question: fixture(type), onAnswer() {} }));

for (const type of ["single_choice", "multiple_select"]) {
  const live = renderLive(type);
  ok(live.includes("bg-red-500"), `[${type}] live render must show option 1 in bg-red-500`);
  ok(live.includes("bg-sky-600"), `[${type}] live render must show option 2 in bg-sky-600`);
  ok(live.includes("bg-amber-500"), `[${type}] live render must show option 3 in bg-amber-500`);
  ok(live.includes("bg-emerald-600"), `[${type}] live render must show option 4 in bg-emerald-600`);
  ok(live.includes("text-white"), `[${type}] live tile text must be white`);
  ok(live.includes("bg-white text-evergreen-950"), `[${type}] live badge must be the shared white badge`);
  ok(live.includes("hover:brightness-110"), `[${type}] unselected live tiles keep the hover affordance`);
  // position mapping: first occurrence of each class must follow option order
  const at = (c) => live.indexOf(c);
  ok(at("bg-red-500") < at("bg-sky-600") && at("bg-sky-600") < at("bg-amber-500") && at("bg-amber-500") < at("bg-emerald-600"),
    `[${type}] colors must map to options strictly by position (red→sky→amber→emerald)`);

  const exam = renderExam(type);
  for (const color of EXPECTED_ORDER) {
    ok(!exam.includes(color), `[${type}] exam render must NOT contain live palette color ${color}`);
  }
  ok(exam.includes("bg-gold-400") || exam.includes("evergreen"), `[${type}] exam render keeps its own neutral styling`);
}

/* ── report ────────────────────────────────────────────────────────── */
const total = passed + failures.length;
for (const f of failures) console.error("✗ " + f);
console.log(`\nlive-option-colors: ${passed}/${total} checks passed${failures.length ? ` (${failures.length} FAILED)` : ""}`);
process.exit(failures.length ? 1 : 0);
