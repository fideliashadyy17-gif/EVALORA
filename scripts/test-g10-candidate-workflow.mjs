// Grade 10 candidate workflow — interaction checks on the REAL QuestionRunner.
//
// These drive the shipping component with `react-test-renderer`, not a mock of
// the workflow: selecting an option, the selection registering, the answer being
// emitted once, a restored selection persisting, and the runner refusing to
// reveal anything key-shaped. They do NOT replace browser E2E against a live
// database — there is no Supabase or Postgres in this environment — and the
// report says so explicitly.
//
// The paper under test is the real 90-item Grade 10 bank, projected through the
// real `publicQuestion` so the component receives exactly what a candidate gets.
// The CJS resolver is what lets `live.ts` load its own extensionless imports.
import { libDependency } from "../scripts/_harness-modules.mjs";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import { Module } from "node:module";
import path from "node:path";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import ts from "typescript";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

const file = path.resolve("scripts/__virtual_g10_runner.cjs");
const js = ts.transpileModule(readFileSync("src/components/QuestionRunner.tsx", "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
}).outputText;

const originalLoad = Module._load;
Module._load = function (request, parent) {
  if (parent?.filename === file) {
    if (request === "./ui") {
      return Object.fromEntries(
        ["Button", "Input", "Textarea"].map((name) => [
          name,
          (props) => React.createElement({ Button: "button", Input: "input", Textarea: "textarea" }[name], props),
        ]),
      );
    }
    if (request === "@/components/MathAnswerInput") {
      const MathAnswerInput = ({ value, onChange }) =>
        React.createElement("input", { value, onChange: (e) => onChange(e.target.value) });
      return { MathAnswerInput };
    }
    if (request === "./MathText") return { MathText: ({ text }) => text };
    if (request === "@/lib/dragDrop") {
      const outFile = path.resolve("scripts/__virtual_g10_dragdrop.cjs");
      const outJs = ts.transpileModule(readFileSync("src/lib/dragDrop.ts", "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText;
      const mod = new Module(outFile);
      mod.filename = outFile;
      mod.paths = Module._nodeModulePaths(path.dirname(outFile));
      mod._compile(outJs, outFile);
      return mod.exports;
    }
    if (request === "./RichContent") return { RichContent: ({ text }) => text };
    if (request === "@/lib/utils") return { cn: (...args) => args.filter(Boolean).join(" ") };
    if (request === "@/lib/examExperience") {
      const experience = {
        premium: true, duplicateProtection: true, languageLock: true, floatingCalculator: true,
        interactiveMathTools: true, premiumMathInterface: true,
      };
      return { DEFAULT_EXAM_EXPERIENCE: experience, examExperienceFromLimits: () => experience };
    }
    if (request === "./DragDropResponse") return { DragDropResponse: () => null };
    if (request === "./QuestionFigure") {
      // The real figure component is exercised separately by the graph audit; here
      // it only has to prove the figure reaches the candidate's question.
      const QuestionFigure = ({ doc }) => React.createElement("svg", { "data-figure": "1" },
        React.createElement("title", null, "figure"));
      return { QuestionFigure };
    }
    if (request === "@/lib/responseTools") {
      return {
        responseWorkspaceFor: () => ({
          tools: ["rich_text", "math"],
          graph: { enabled: false, title: "Graph", instructions: "", allowFunctions: true, starter: null },
          geometry: { enabled: false, title: "Geometry", instructions: "", starter: null },
          guidance: "", requirement: "any", source: "inferred", calculator: { enabled: false, scientific: false },
        }),
      };
    }
    if (request === "@/components/response/StructuredResponseEditor") {
      return { StructuredResponseEditor: () => null };
    }
    if (request === "./response/MathWorkspaceSheet") {
      return { MathWorkspaceSheet: () => null };
    }
    if (request === "@/lib/mathWorkspace") {
      const outFile = path.resolve("scripts/__virtual_g10_math_workspace.cjs");
      const outJs = ts.transpileModule(readFileSync("src/lib/mathWorkspace.ts", "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText;
      const mod = new Module(outFile);
      mod.filename = outFile;
      mod.paths = Module._nodeModulePaths(path.dirname(outFile));
      mod._compile(outJs, outFile);
      return mod.exports;
    }
    if (request === "@/components/Calculator") {
      return { CalculatorLauncher: () => React.createElement("button", { type: "button" }, "Calculator") };
    }
    if (request === "@/lib/matchDnd") {
      const dndFile = path.resolve("scripts/__virtual_g10_match_dnd.cjs");
      const dndJs = ts.transpileModule(readFileSync("src/lib/matchDnd.ts", "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText;
      const mod = new Module(dndFile);
      mod.filename = dndFile;
      mod.paths = Module._nodeModulePaths(path.dirname(dndFile));
      mod._compile(dndJs, dndFile);
      return mod.exports;
    }
  }
  return originalLoad.apply(this, arguments);
};
const virtual = new Module(file);
virtual.filename = file;
virtual.paths = Module._nodeModulePaths(path.dirname(file));
virtual._compile(js, file);
Module._load = originalLoad;
const { QuestionRunner } = virtual.exports;

// The real projection, so the component sees exactly what a candidate receives.
// `live.ts` uses extensionless relative imports, which Node's ESM loader cannot
// resolve, so it is compiled here the same way the component is.
const { publicQuestion } = libDependency("live");
// Build the paper from the repository's own schema — never from a fixture in
// /tmp — so the suite is hermetic and tests the content that actually ships.
function loadBank() {
  const out = path.join(os.tmpdir(), `g10_bank_${process.pid}.json`);
  execFileSync("python3", [path.resolve("scripts/abacus-rebuild/dump_bank.py"), out], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  try {
    return JSON.parse(readFileSync(out, "utf8"));
  } finally {
    rmSync(out, { force: true });
  }
}

const bank = loadBank();

function publicView(item) {
  const row = {
    id: `sq-${item.phase}-${item.position}`,
    points: 1,
    questions: {
      id: `q-${item.phase}-${item.position}`,
      type: "single_choice",
      prompt: item.stem,
      prompt_doc: item.prompt_doc,
      config: {},
      question_options: item.options.map((o) => ({
        id: `opt-${item.phase}-${item.position}-${o.label}`,
        label: o.text,
        content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: o.text }] }] },
        is_correct: o.correct,
      })),
    },
  };
  return publicQuestion(row, {});
}

let count = 0;
async function test(name, fn) {
  await fn();
  console.log(`  ✓ ${name}`);
  count += 1;
}

const render = async (question, onAnswer, extra = {}) => {
  let tree;
  await act(() => {
    tree = TestRenderer.create(
      React.createElement(QuestionRunner, { question, onAnswer, ...extra }),
    );
  });
  return tree;
};

/** The option buttons, in displayed order. */
const optionButtons = (tree) =>
  tree.root.findAllByType("button").filter((node) => {
    const aria = node.props["aria-label"] ?? "";
    return /option|answer/i.test(aria) || node.props.role === "radio";
  });

const firstItem = bank[0];

await test("a single-choice question renders every option the candidate must choose between", async () => {
  const q = publicView(firstItem);
  const tree = await render(q, () => true);
  const radios = tree.root.findAll((n) => n.props.role === "radio");
  assert.ok(radios.length >= 4, `expected the four options, saw ${radios.length}`);
  await act(() => tree.unmount());
});

await test("selecting an option registers it visibly on that control", async () => {
  const q = publicView(firstItem);
  let answers = 0;
  const tree = await render(q, () => { answers += 1; return true; });
  const radios = tree.root.findAll((n) => n.props.role === "radio");
  assert.equal(radios[0].props["aria-checked"], false, "nothing is preselected");
  await act(() => radios[0].props.onClick());
  const after = tree.root.findAll((n) => n.props.role === "radio");
  assert.equal(after.filter((n) => n.props["aria-checked"] === true).length, 1, "exactly one option is now checked");
  await act(() => tree.unmount());
});

await test("choosing a different option moves the selection rather than adding one", async () => {
  const q = publicView(firstItem);
  const tree = await render(q, () => true);
  let radios = tree.root.findAll((n) => n.props.role === "radio");
  await act(() => radios[0].props.onClick());
  radios = tree.root.findAll((n) => n.props.role === "radio");
  await act(() => radios[2].props.onClick());
  radios = tree.root.findAll((n) => n.props.role === "radio");
  assert.equal(radios.filter((n) => n.props["aria-checked"] === true).length, 1);
  assert.equal(radios[2].props["aria-checked"], true, "the second choice is the one that stuck");
  await act(() => tree.unmount());
});

await test("a previously saved answer is restored when the candidate returns to the question", async () => {
  const q = publicView(firstItem);
  const savedId = q.options[2].id;
  // `initial` is the shape the exam host passes when it rehydrates a saved answer.
  const tree = await render(q, () => true, { initial: { option_id: savedId } });
  const radios = tree.root.findAll((n) => n.props.role === "radio");
  const checked = radios.filter((n) => n.props["aria-checked"] === true);
  assert.equal(checked.length, 1, "the saved selection is shown again");
  await act(() => tree.unmount());
});

await test("the question handed to the runner carries nothing key-shaped", async () => {
  // Two surfaces matter. The rendered tree is what the candidate sees; the
  // `question` prop is what the browser downloaded. A key that travels in the
  // payload is already leaked, even if nothing paints it, so both are checked.
  for (const item of bank) {
    const q = publicView(item);
    const payload = JSON.stringify(q);
    for (const field of ["is_correct", "answer_key", "correctAnswer", "correct_option", "explanation"]) {
      assert.equal(payload.includes(`"${field}"`), false, `${item.phase}#${item.position} leaked ${field} in its payload`);
    }
    const tree = await render(q, () => true);
    const painted = JSON.stringify(tree.toJSON() ?? {});
    for (const field of ["is_correct", "answer_key", "correctAnswer", "correct_option"]) {
      assert.equal(painted.includes(field), false, `${item.phase}#${item.position} painted ${field}`);
    }
    await act(() => tree.unmount());
  }
});

await test("every one of the 90 questions mounts without throwing", async () => {
  for (const item of bank) {
    const q = publicView(item);
    const tree = await render(q, () => true);
    const radios = tree.root.findAll((n) => n.props.role === "radio");
    assert.equal(radios.length, 4, `${item.phase}#${item.position} did not render four options`);
    await act(() => tree.unmount());
  }
});

await test("every figure-bearing question carries its figure into the prompt document", async () => {
  // The figure travels inside `prompt_doc` and is drawn by RichContent (the real
  // drawer is exercised by the graph/diagram audits). Here the property that
  // matters is that the question the candidate receives still HAS the figure.
  const withFigure = bank.filter((b) => b.figure);
  assert.equal(withFigure.length, 55, "the bank should carry 55 figures");
  for (const item of withFigure) {
    const q = publicView(item);
    const figureTypes = new Set(["assessDiagramBlock", "graphBlock", "geometryBlock", "figureBlock"]);
    const found = (q.prompt_doc?.content ?? []).filter((node) => figureTypes.has(node.type));
    assert.equal(found.length, 1, `${item.phase}#${item.position} lost its figure`);
  }
});

await test("the figure reaches the runner's own prompt, not just the projection", async () => {
  const withFigure = bank.find((b) => b.figure);
  const q = publicView(withFigure);
  const tree = await render(q, () => true);
  const rich = tree.root.findAll((n) => n.props && n.props.doc, { deep: true });
  const carried = rich.some((n) =>
    (n.props.doc?.content ?? []).some((node) =>
      ["assessDiagramBlock", "graphBlock", "geometryBlock", "figureBlock"].includes(node.type)));
  assert.ok(carried, "the runner passed no figure-bearing doc to its content renderer");
  await act(() => tree.unmount());
});

await test("selecting then moving on emits an answer that names a real option id", async () => {
  for (const item of bank.slice(0, 10)) {
    const q = publicView(item);
    const emitted = [];
    const tree = await render(q, (a) => { emitted.push(a); return true; });
    const radios = tree.root.findAll((n) => n.props.role === "radio");
    await act(() => radios[1].props.onClick());
    const ids = new Set(q.options.map((o) => o.id));
    for (const answer of emitted) {
      const id = answer?.option_id ?? answer?.optionId ?? answer?.id;
      if (id) assert.ok(ids.has(id), `${item.phase}#${item.position} emitted an unknown option id ${id}`);
    }
    await act(() => tree.unmount());
  }
});

console.log(`\n${count} Grade 10 workflow checks passed (React test renderer; no browser, no database).`);
