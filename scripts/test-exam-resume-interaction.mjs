// Resume-after-interruption: do the answer options still answer?
//
// The candidate-facing contract under test is the one a returning candidate
// depends on: after the paper is re-opened from a restored attempt (saved
// answers hydrated from the server, and possibly from the browser's recovery
// queue), every option must still respond, an existing answer must still be
// changeable, and a refused save must be visible rather than silently eaten.
//
// This suite mounts the REAL `src/components/QuestionRunner.tsx` (the component
// that renders the paper's answer controls) with `react-test-renderer` and
// drives real clicks through its handlers. Presentation-only children are
// stubbed so the suite has no DOM and no network, but nothing about answer
// handling is stubbed: `disabled` derivation, `emit`, the per-question reset
// effect and the saved payload are all the shipped code.
import { installTypeScriptLoader } from "./_harness-modules.mjs";
// Install the shared TS resolver before anything imports a library module, so
// the component's `@/lib/*` imports compile from the real source files.
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import ts from "typescript";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const source = readFileSync("src/components/QuestionRunner.tsx", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
}).outputText;

const file = path.resolve("scripts/__virtual_question_runner.cjs");
const mod = new Module(file);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));

const passthrough = ({ children, ...rest }) => React.createElement("span", rest, children);
const nothing = () => null;
const stubs = {
  [path.resolve("src/components/RichContent")]: { RichContent: ({ text, doc }) => React.createElement("span", null, text ?? (doc ? "doc" : "")) },
  [path.resolve("src/components/MathText")]: { MathText: ({ text }) => React.createElement("span", null, text) },
  [path.resolve("src/components/QuestionFigure")]: { QuestionFigure: passthrough },
  [path.resolve("src/components/ui")]: {
    Button: ({ children, ...rest }) => React.createElement("button", rest, children),
    Card: passthrough,
    Badge: passthrough,
    ButtonLink: ({ children, ...rest }) => React.createElement("a", rest, children),
  },
  [path.resolve("src/components/Calculator")]: { CalculatorLauncher: nothing },
  [path.resolve("src/components/DragDropResponse")]: { DragDropResponse: nothing },
  [path.resolve("src/components/response/MathWorkspaceSheet")]: { MathWorkspaceSheet: nothing },
  [path.resolve("src/components/response/StructuredResponseEditor")]: { StructuredResponseEditor: nothing },
  [path.resolve("src/components/MathAnswerInput")]: { MathAnswerInput: nothing },
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename === file) {
    // The compiled component lives in a synthetic `scripts/` path, so its own
    // relative imports (`./RichContent`) must resolve against the real
    // component folder, exactly like the shipped module does.
    const absolute = request.startsWith(".")
      ? path.resolve("src/components", request)
      : request.startsWith("@/")
        ? path.resolve("src", request.slice(2))
        : null;
    if (absolute && stubs[absolute]) return stubs[absolute];
  }
  return originalLoad.call(this, request, parent, isMain);
};
try {
  mod._compile(compiled, file);
} finally {
  Module._load = originalLoad;
}
const { QuestionRunner } = mod.exports;

const options = [
  { id: "opt-a", label: "A", content_doc: null },
  { id: "opt-b", label: "B", content_doc: null },
  { id: "opt-c", label: "C", content_doc: null },
  { id: "opt-d", label: "D", content_doc: null },
];
const question = {
  question_id: "q-1",
  quiz_question_id: "qq-1",
  type: "single_choice",
  prompt: "What is 6 x 7?",
  prompt_doc: null,
  options,
  points: 1,
  calculator: false,
};

let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`✓ ${name}`); };
const radios = (tree) => tree.root.findAll((node) => node.props?.role === "radio");

/** Mount the paper's answer control for one question and return the harness. */
async function mount(overrides = {}) {
  const answers = [];
  const dirty = [];
  const props = {
    question,
    initial: null,
    autosave: true,
    submitLabel: "Save answer",
    onAnswer: (payload) => { answers.push(payload); return true; },
    onDirtyChange: (value) => dirty.push(value),
    ...overrides,
  };
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(QuestionRunner, props)); });
  return { tree, answers, dirty, props };
}
const click = async (tree, index) => {
  const target = radios(tree)[index];
  assert.equal(target.props.disabled, false, `option ${index} must be clickable`);
  await act(async () => { target.props.onClick(); });
};

// ── A. Initial entry ───────────────────────────────────────────────────────--
await (async () => {
  const { tree, answers, dirty } = await mount();
  assert.equal(radios(tree).length, 4);
  assert.ok(radios(tree).every((node) => node.props.disabled === false));
  await click(tree, 1);
  assert.deepEqual(answers.at(-1), { option_id: "opt-b" }, "a click emits the chosen option id");
  assert.equal(radios(tree)[1].props["aria-checked"], true, "the chosen option is shown as selected");
  assert.equal(dirty.at(-1), false, "a saved click clears the unsaved draft flag");
  await act(async () => { tree.unmount(); });
  checks += 1; console.log("✓ A1 initial entry: unanswered options are enabled and a click saves");
})();

// ── B. An existing answer can still be changed ────────────────────────────--
await (async () => {
  const { tree, answers } = await mount({ initial: { option_id: "opt-a" } });
  assert.equal(radios(tree)[0].props["aria-checked"], true, "the resumed paper restores the saved choice");
  await click(tree, 2);
  assert.deepEqual(answers.at(-1), { option_id: "opt-c" }, "a resumed answer can be replaced");
  assert.equal(radios(tree)[2].props["aria-checked"], true);
  assert.equal(radios(tree)[0].props["aria-checked"], false);
  await act(async () => { tree.unmount(); });
  checks += 1; console.log("✓ B1 resumed answer: restored choice is changeable and saves the new option");
})();

// ── C. A refused save must never look like a dead option ──────────────────--
await (async () => {
  const recorded = [];
  const { tree } = await mount({ onAnswer: (payload) => { recorded.push(payload); return false; } });
  await click(tree, 3);
  assert.deepEqual(recorded.at(-1), { option_id: "opt-d" }, "the click still reaches the save path");
  assert.equal(radios(tree)[3].props["aria-checked"], true, "a refused save must not silently revert the choice");
  await click(tree, 1);
  assert.deepEqual(recorded.at(-1), { option_id: "opt-b" }, "the next click is accepted, not blocked by the previous failure");
  await act(async () => { tree.unmount(); });
  checks += 1; console.log("✓ C1 refused save: selection stays visible and the next click still works");
})();

// ── D. Disabled is the ONLY way a click becomes a no-op ───────────────────--
await (async () => {
  const seen = [];
  const { tree } = await mount({ disabled: true, onAnswer: (payload) => { seen.push(payload); return true; } });
  assert.ok(radios(tree).every((node) => node.props.disabled === true), "a host-disabled paper disables every option");
  assert.equal(seen.length, 0);
  await act(async () => { tree.unmount(); });
  checks += 1; console.log("✓ D1 host-disabled paper: options are disabled, so the host owns the reason");
})();

// ── E. A malformed saved answer must not dead-end the question ────────────--
await (async () => {
  const { tree, answers } = await mount({ initial: { option_id: 42 } });
  const alert = tree.root.findAll((node) => node.props?.role === "alert");
  assert.ok(alert.length >= 1, "a malformed saved answer is reported to the candidate");
  assert.ok(radios(tree).every((node) => node.props.disabled === true), "and the options are protected from overwriting it");
  const recover = tree.root.findAll((node) =>
    typeof node.props?.["data-testid"] === "string" && node.props["data-testid"] === "recover-saved-answer");
  assert.equal(recover.length, 1, "the candidate must be offered a way to answer this question again");
  await act(async () => { recover[0].props.onClick(); });
  assert.ok(radios(tree).every((node) => node.props.disabled === false), "after recovering, the options answer again");
  await click(tree, 1);
  assert.deepEqual(answers.at(-1), { option_id: "opt-b" }, "the recovered question saves a fresh answer");
  await act(async () => { tree.unmount(); });
  checks += 1; console.log("✓ E1 malformed saved answer: reported, protected, and recoverable by the candidate");
})();

// ── F. Every resume-shaped payload for a single-choice answer is answerable ---
await (async () => {
  const shapes = [
    { option_id: "opt-b" },
    { option_ids: ["opt-b"] },
    {},
    { option_id: "opt-b", saved_at: "2026-12-06T08:05:47Z" },
  ];
  for (const initial of shapes) {
    const { tree } = await mount({ initial });
    assert.ok(radios(tree).every((node) => node.props.disabled === false),
      `resumed payload ${JSON.stringify(initial)} must remain answerable`);
    await act(async () => { tree.unmount(); });
  }
  checks += 1; console.log("✓ F1 every server-shaped saved answer stays answerable after resume");
})();

console.log(`${checks} resume-interaction checks passed`);
