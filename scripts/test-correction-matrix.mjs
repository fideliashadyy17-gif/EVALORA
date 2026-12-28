import "../scripts/_harness-modules.mjs";
// Full 13-type correction matrix plus the two high-risk paths from the demo:
// numeric input variants and drag-and-drop (order, multiple boxes, distractors,
// reuse). Also checks that integrity warnings never disable answering.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

function compile(src, name, stubs = {}) {
  const file = path.resolve(name);
  const m = new Module(file);
  const old = Module._load;
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  Module._load = function (id, parent) {
    if (parent?.filename === file && id in stubs) return stubs[id];
    return old.apply(this, arguments);
  };
  try {
    m._compile(ts.transpileModule(readFileSync(src, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, file);
    return m.exports;
  } finally {
    Module._load = old;
  }
}

const assessParts = compile("src/lib/assessParts.ts", "scripts/__matrix_assess_parts.cjs");
const dragDrop = compile("src/lib/dragDrop.ts", "scripts/__matrix_drag_drop.cjs");
const ibInteractive = compile("src/lib/ibInteractive.ts", "scripts/__matrix_ib.cjs");
const scoring = compile("src/lib/scoring.ts", "scripts/__matrix_scoring.cjs", {
  "./assessParts": assessParts,
  "./dragDrop": dragDrop,
  "./ibInteractive": ibInteractive,
});
const integrity = compile("src/lib/integrity.ts", "scripts/__matrix_integrity.cjs");
const monitor = compile("src/lib/integrityMonitor.ts", "scripts/__matrix_monitor.cjs", {
  "./integrity": integrity,
  "./assessmentLockdown": { attachAssessmentLockdown: () => () => {}, isApplePlatform: () => false },
});

const { scoreAnswer } = scoring;
const { parseStudentNumber } = assessParts;
const { scoreDragDrop, normaliseDragDropAnswer, placeItem } = dragDrop;
const { IntegrityMonitor, harmlessAssessmentBlur } = monitor;

let checks = 0;
async function test(name, fn) {
  await fn();
  checks += 1;
  console.log(`  ✓ ${name}`);
}

const opts = (correctIds, count = correctIds.length + 1) =>
  Array.from({ length: count }, (_, i) => ({
    id: `o${i + 1}`,
    label: `Option ${i + 1}`,
    is_correct: correctIds.includes(`o${i + 1}`),
  }));
const q = (type, config = {}, points = 4, options = []) => ({ type, points, config, options });

// ──────────────────────────── numeric ────────────────────────────
await test("numeric: parseStudentNumber handles comma decimals, spaces, signs, units and fractions", () => {
  assert.equal(parseStudentNumber("3,5"), 3.5);
  assert.equal(parseStudentNumber(" 3,5 "), 3.5);
  assert.equal(parseStudentNumber("+3"), 3);
  assert.equal(parseStudentNumber("−3,5"), -3.5);
  assert.equal(parseStudentNumber("7 cm"), 7);
  assert.equal(parseStudentNumber("1/2"), 0.5);
  assert.equal(parseStudentNumber(7), 7);
  assert.equal(parseStudentNumber("3,5 = 3.5"), null, "conflicting values are ambiguous, never guessed");
  assert.equal(parseStudentNumber(""), null);
  assert.equal(parseStudentNumber("abc"), null);
});

await test("numeric: correct / wrong / tolerance / empty answers", () => {
  const num = q("numeric", { numeric_answer: 7, tolerance: 0.01 }, 2);
  assert.deepEqual(scoreAnswer(num, [], { value: 7 }), { isCorrect: true, points: 2 });
  assert.deepEqual(scoreAnswer(num, [], { value: "7 cm" }), { isCorrect: true, points: 2 });
  assert.deepEqual(scoreAnswer(num, [], { value: "7,00" }), { isCorrect: true, points: 2 });
  assert.deepEqual(scoreAnswer(num, [], { value: 6 }), { isCorrect: false, points: 0 });
  const comma = q("numeric", { numeric_answer: "3,5", tolerance: 0.01 }, 2);
  assert.deepEqual(scoreAnswer(comma, [], { value: 3.5 }), { isCorrect: true, points: 2 });
  assert.throws(() => scoreAnswer(num, [], {}), scoring.ScoringError);
});

// ──────────────────────────── drag and drop ────────────────────────────
const ddConfig = {
  version: 1,
  mode: "categories",
  instructions: "Sort the numbers",
  items: [
    { id: "i1", label: "√2" },
    { id: "i2", label: "π" },
    { id: "i3", label: "4" },
    { id: "i4", label: "distractor" },
  ],
  targets: [
    { id: "tRat", label: "Rational", capacity: 2 },
    { id: "tIrr", label: "Irrational", capacity: 2 },
  ],
  key: { tRat: ["i3"], tIrr: ["i1", "i2"] },
  settings: { scoring: "per_item", partialCredit: true, reuseItems: false, distractors: true },
};

await test("dragdrop: exact / partial / wrong / empty / distractor and reuse", () => {
  const dd = q("dragdrop", { dragdrop: ddConfig }, 4);
  const exact = { placements: [{ target: "tRat", item: "i3" }, { target: "tIrr", item: "i1" }, { target: "tIrr", item: "i2" }] };
  assert.deepEqual(scoreAnswer(dd, [], exact), { isCorrect: true, points: 4 });
  // Mostly misplaced: 1 hit and 3 wrong items -> clamped to zero.
  const wrongBoxes = { placements: [{ target: "tRat", item: "i3" }, { target: "tRat", item: "i1" }, { target: "tRat", item: "i2" }, { target: "tIrr", item: "i4" }] };
  assert.equal(scoreAnswer(dd, [], wrongBoxes).points, 0);
  assert.deepEqual(scoreAnswer(dd, [], { placements: [] }), { isCorrect: false, points: 0 });
  const partial = { placements: [{ target: "tIrr", item: "i1" }] };
  assert.equal(scoreAnswer(dd, [], partial).points, 1.33);
  const withDistractor = { placements: [...exact.placements, { target: "tRat", item: "i4" }] };
  assert.equal(scoreAnswer(dd, [], withDistractor).points, 2.67);
});

await test("dragdrop: reuse mode and capacity rules", () => {
  const reuseCfg = structuredClone(ddConfig);
  reuseCfg.settings.reuseItems = true;
  let state = {};
  state = placeItem(state, "tRat", "i3", { capacity: 2, reuse: true }).state;
  state = placeItem(state, "tIrr", "i3", { capacity: 2, reuse: true }).state;
  assert.deepEqual(normaliseDragDropAnswer({ placements: [
    { target: "tRat", item: "i3" }, { target: "tIrr", item: "i3" },
  ] }), { tRat: ["i3"], tIrr: ["i3"] });
  const refused = placeItem(state, "tRat", "i1", { capacity: 2, reuse: true });
  assert.equal(refused.refused, null);
  const full = placeItem(refused.state, "tRat", "i2", { capacity: 2, reuse: true });
  assert.equal(full.refused, "full");
});

await test("dragdrop: order mode respects the position of every slot", () => {
  const orderCfg = {
    version: 1, mode: "order", instructions: "Order",
    items: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
    targets: [{ id: "p1", label: "First" }, { id: "p2", label: "Second" }],
    key: { p1: ["a"], p2: ["b"] },
    settings: { scoring: "per_target", partialCredit: false, reuseItems: false, distractors: false },
  };
  const dd = q("dragdrop", { dragdrop: orderCfg }, 2);
  assert.equal(scoreAnswer(dd, [], { placements: [{ target: "p1", item: "a" }, { target: "p2", item: "b" }] }).points, 2);
  assert.equal(scoreAnswer(dd, [], { placements: [{ target: "p1", item: "b" }, { target: "p2", item: "a" }] }).points, 0);
});

// ──────────────────────────── other 11 types ────────────────────────────
await test("single_choice / true_false: correct, wrong, empty", () => {
  for (const type of ["single_choice", "true_false"]) {
    const question = q(type, {}, 2, opts(["o1"], 2));
    assert.deepEqual(scoreAnswer(question, opts(["o1"], 2), { option_id: "o1" }), { isCorrect: true, points: 2 });
    assert.deepEqual(scoreAnswer(question, opts(["o1"], 2), { option_id: "o2" }), { isCorrect: false, points: 0 });
    assert.throws(() => scoreAnswer(question, opts(["o1"], 2), {}), scoring.ScoringError);
  }
});

await test("multiple_select: exact, partial, wrong, empty", () => {
  const question = q("multiple_select", {}, 3, opts(["o1", "o2"], 4));
  assert.deepEqual(scoreAnswer(question, opts(["o1", "o2"], 4), { option_ids: ["o1", "o2"] }), { isCorrect: true, points: 3 });
  assert.deepEqual(scoreAnswer(question, opts(["o1", "o2"], 4), { option_ids: ["o1"] }), { isCorrect: false, points: 1.5 });
  assert.deepEqual(scoreAnswer(question, opts(["o1", "o2"], 4), { option_ids: ["o3"] }), { isCorrect: false, points: 0 });
  assert.deepEqual(scoreAnswer(question, opts(["o1", "o2"], 4), { option_ids: [] }), { isCorrect: false, points: 0 });
});

await test("short_answer: correct, equivalent, wrong, empty", () => {
  const question = q("short_answer", {}, 2, [{ id: "o1", label: "Un = 5", is_correct: true }]);
  assert.deepEqual(scoreAnswer(question, [{ id: "o1", label: "Un = 5", is_correct: true }], { text: "Un = 5" }), { isCorrect: true, points: 2 });
  assert.deepEqual(scoreAnswer(question, [{ id: "o1", label: "Un = 5", is_correct: true }], { text: "Un = " }), { isCorrect: false, points: 0 });
  assert.deepEqual(scoreAnswer(question, [{ id: "o1", label: "Un = 5", is_correct: true }], { text: "" }), { isCorrect: false, points: 0 });
});

await test("ordering: exact, swapped, empty", () => {
  const options = [
    { id: "o1", label: "First", is_correct: true },
    { id: "o2", label: "Second", is_correct: true },
  ];
  const question = q("ordering", {}, 3);
  assert.deepEqual(scoreAnswer(question, options, { order: ["First", "Second"] }), { isCorrect: true, points: 3 });
  assert.deepEqual(scoreAnswer(question, options, { order: ["Second", "First"] }), { isCorrect: false, points: 0 });
  assert.deepEqual(scoreAnswer(question, options, { order: [] }), { isCorrect: false, points: 0 });
});

await test("matching: exact, partial, wrong, empty", () => {
  const pairs = [{ left: "A", right: "1" }, { left: "B", right: "2" }];
  const question = q("matching", { pairs }, 3);
  assert.deepEqual(scoreAnswer(question, [], { pairs }), { isCorrect: true, points: 3 });
  assert.deepEqual(scoreAnswer(question, [], { pairs: [pairs[0]] }), { isCorrect: false, points: 1.5 });
  assert.deepEqual(scoreAnswer(question, [], { pairs: [] }), { isCorrect: false, points: 0 });
});

await test("assess_parts: typed parts + structured marks scale to paper marks", () => {
  const config = {
    parts: [{ id: "b3", label: "(b)", prompt: "Value", kind: "text", points: 1, accepted: ["12"], hints: ["Check the first step", "Try the second step"] }],
    structured_marks: [{ id: "d3", tool: "data_table", points: 3, expected: { cells: [{ row: 0, column: 0, value: "5" }] } }],
  };
  const question = q("assess_parts", config, 4);
  const full = { parts: { b3: "12" }, data_table: { rows: [["5"]] } };
  assert.deepEqual(scoreAnswer(question, [], full), { isCorrect: true, points: 4 });
  assert.deepEqual(scoreAnswer(question, [], { parts: { b3: "12" } }), { isCorrect: false, points: 1 });
  assert.deepEqual(scoreAnswer(question, [], {}), { isCorrect: false, points: 0 });
});

await test("manual-only types never auto-score", () => {
  for (const type of ["math_workspace", "poll", "slide", "open_ended"]) {
    assert.deepEqual(scoreAnswer(q(type, {}, 5), [], { text: "anything" }), { isCorrect: null, points: 0 });
    assert.deepEqual(scoreAnswer(q(type, {}, 5), [], {}), { isCorrect: null, points: 0 });
  }
});

await test("IB interactive key drives auto marking with partial credit", () => {
  const ib = {
    autoMark: true,
    slots: [{ id: "s1", kind: "blank", answer: "5,5", accept: ["5.5"] }],
  };
  const question = q("single_choice", { ib }, 4, opts(["o1"], 2));
  assert.deepEqual(scoreAnswer(question, opts(["o1"], 2), { ib: { blanks: { s1: "5.5" } } }), { isCorrect: true, points: 4 });
  assert.deepEqual(scoreAnswer(question, opts(["o1"], 2), { ib: {} }), { isCorrect: false, points: 0 });
});

// ──────────────────────────── integrity / false alerts ────────────────────────────
await test("integrity: fullscreen_exit fires only after an observed real fullscreen entry", async () => {
  const listeners = new Map();
  const target = {
    addEventListener: (type, handler) => listeners.set(type, handler),
    removeEventListener: (type) => listeners.delete(type),
  };
  const doc = Object.assign({}, target, { visibilityState: "visible" });
  const events = [];
  const policy = { ...integrity.DEFAULT_INTEGRITY_POLICY, sound: false };
  const m = new IntegrityMonitor({ document: doc, window: target, now: () => Date.now() }, policy,
    async () => ({ count: 1 }), (w) => events.push(w));
  m.start();
  listeners.get("fullscreenchange")({}); // no fullscreenElement: spurious event
  await new Promise((r) => setImmediate(r));
  assert.equal(events.length, 0, "spurious fullscreenchange must not warn");
  doc.fullscreenElement = {};
  listeners.get("fullscreenchange")({});
  await new Promise((r) => setImmediate(r));
  assert.equal(events.length, 0, "entering fullscreen must not warn");
  doc.fullscreenElement = null;
  listeners.get("fullscreenchange")({});
  await new Promise((r) => setImmediate(r));
  assert.ok(events.length >= 1, "real fullscreen exit must warn");
  assert.ok(events.every((w) => w.event === "fullscreen_exit"));
  m.stop();
});

await test("integrity: blur into an embedded player or floating tool is harmless", () => {
  assert.equal(harmlessAssessmentBlur({ visibilityState: "hidden" }), true);
  assert.equal(harmlessAssessmentBlur({ visibilityState: "visible", activeElement: { tagName: "IFRAME" } }), true);
  assert.equal(harmlessAssessmentBlur({ visibilityState: "visible", activeElement: {
    tagName: "BUTTON",
    closest: (sel) => sel.includes("data-floating-window") ? {} : null,
  } }), true);
  assert.equal(harmlessAssessmentBlur({ visibilityState: "visible", activeElement: {
    tagName: "INPUT", closest: () => null,
  } }), false);
});

console.log(`\n${checks} correction matrix checks passed.`);
