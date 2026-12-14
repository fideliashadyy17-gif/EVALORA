// Candidate projection — what a student is allowed to see.
//
// The interactive exam flow serves `publicQuestion`, which deliberately drops
// `is_correct` and every marking field. A database is not reachable from this
// environment, so the checks below drive the REAL projection function over the
// REAL Grade 10 competition bank and assert the properties the student workflow
// depends on:
//
//   · every question the candidate receives carries its four options;
//   · no option carries the answer key;
//   · no other key-shaped field survives serialisation;
//   · option ids are unique per question, so a saved selection is unambiguous.
//
// This is a content/contract test, not an end-to-end browser test: it cannot see
// HTTP status codes, RLS policies or the database. Those remain a documented
// integration gap (see the final report).
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const { publicQuestion } = await import("../src/lib/live.ts");

let checks = 0;
const check = (name, fn) => {
  fn();
  checks += 1;
  console.log(`✓ ${name}`);
};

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

/** The database row shape `publicQuestion` consumes, built from the built bank. */
function rowFor(item) {
  return {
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
        // Present on the row on purpose: the projection must drop it.
        is_correct: o.correct,
        position: o.label.charCodeAt(0) - 65,
      })),
    },
  };
}

check("the bank under test is the 90-item Grade 10 paper", () => {
  assert.equal(bank.length, 90);
  assert.equal(bank.filter((b) => b.figure).length, 55);
});

check("every projected question keeps its four options", () => {
  for (const item of bank) {
    const view = publicQuestion(rowFor(item), {});
    assert.equal(view.options.length, 4, `${item.phase}#${item.position} lost options`);
    assert.equal(view.type, "single_choice");
  }
});

check("no projected option carries the answer key", () => {
  for (const item of bank) {
    const view = publicQuestion(rowFor(item), {});
    for (const option of view.options) {
      assert.equal("is_correct" in option, false, `${item.phase}#${item.position} leaked is_correct`);
      assert.deepEqual(Object.keys(option).sort(), ["content_doc", "id", "label"]);
    }
  }
});

check("the serialised projection contains no key-shaped field anywhere", () => {
  const FORBIDDEN = [
    "is_correct", "correct_option", "answer_key", "answerKey", "correctAnswer",
    "correct_answer", "marking_key", "markingKey", "solution", "explanation",
  ];
  for (const item of bank) {
    const json = JSON.stringify(publicQuestion(rowFor(item), {}));
    for (const field of FORBIDDEN) {
      assert.equal(
        json.includes(`"${field}"`), false,
        `${item.phase}#${item.position} leaked ${field}`,
      );
    }
  }
});

check("option ids are unique within a question so a saved selection is unambiguous", () => {
  for (const item of bank) {
    const view = publicQuestion(rowFor(item), {});
    const ids = view.options.map((o) => o.id);
    assert.equal(new Set(ids).size, 4, `${item.phase}#${item.position} has duplicate option ids`);
  }
});

check("the candidate receives the figure with the prompt, so the question is answerable", () => {
  const withFigure = bank.filter((b) => b.figure);
  for (const item of withFigure) {
    const view = publicQuestion(rowFor(item), {});
    const blocks = view.prompt_doc?.content ?? [];
    const figureBlocks = blocks.filter((b) =>
      ["assessDiagramBlock", "graphBlock", "geometryBlock"].includes(b.type));
    assert.equal(figureBlocks.length, 1, `${item.phase}#${item.position} lost its figure`);
  }
});

check("option order is stable without randomisation, so a return visit shows the same paper", () => {
  for (const item of bank.slice(0, 20)) {
    const a = publicQuestion(rowFor(item), {});
    const b = publicQuestion(rowFor(item), {});
    assert.deepEqual(a.options.map((o) => o.id), b.options.map((o) => o.id));
  }
});

check("a seeded shuffle is reproducible, so a reconnecting candidate sees the same order", () => {
  for (const item of bank.slice(0, 20)) {
    const row = rowFor(item);
    const a = publicQuestion(row, { randomizeOptions: true, seed: "attempt-x" });
    const b = publicQuestion(row, { randomizeOptions: true, seed: "attempt-x" });
    assert.deepEqual(a.options.map((o) => o.id), b.options.map((o) => o.id));
    assert.equal(a.options.length, 4, "a shuffle never drops an option");
  }
});

check("every option id shown to the candidate still resolves back to a real option", () => {
  // A saved answer stores an option id; if the projection invented one the save
  // would fail silently. Every id must be one of the row's own.
  for (const item of bank) {
    const row = rowFor(item);
    const real = new Set(row.questions.question_options.map((o) => o.id));
    for (const option of publicQuestion(row, { randomizeOptions: true, seed: "s" }).options) {
      assert.ok(real.has(option.id), `${option.id} is not a real option id`);
    }
  }
});

console.log(`\n${checks} candidate-projection checks passed.`);
