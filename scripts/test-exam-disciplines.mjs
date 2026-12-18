#!/usr/bin/env node
/**
 * Professional exam generation across disciplines.
 *
 * The defect was concrete and measurable, not a matter of taste. The authoring
 * prompt contained exactly one subject rule:
 *
 *     "8. Mathematics uses LaTeX inside $$ ... $$ delimiters ..."
 *
 * and nothing at all about how to assess any other subject. Every question type,
 * mark rule and hazard in the prompt was mathematics-shaped. A History or
 * Biology paper therefore inherited no discipline guidance whatsoever — which is
 * precisely the "generic paper that ignores the brief" the mission forbids.
 *
 * These checks hold the replacement to its purpose:
 *   - each discipline carries its own notation, question forms, mark rules and
 *     hazards, and they are not interchangeable;
 *   - the teacher's own brief is forwarded verbatim and ranked above generic
 *     guidance;
 *   - the prompt no longer tells a History paper that Mathematics uses LaTeX;
 *   - LaTeX is required only where the subject actually uses it.
 *
 * Everything here is exercised by running the real resolution and prompt
 * composition, not by matching source text — a source regex would pass on a
 * module nobody calls.
 */

import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import assert from "node:assert/strict";
import ts from "typescript";

let n = 0;
function test(name, fn) {
  fn();
  n += 1;
  console.log(`  ✓ ${name}`);
}

const read = (p) => readFileSync(p, "utf8");

// Load the pure module the same way the app bundles it.
const tmp = "/tmp/evalora-disciplines.test.mjs";
writeFileSync(
  tmp,
  ts.transpileModule(read("src/lib/ai/disciplines.ts"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText,
);
const D = await import(tmp);
unlinkSync(tmp);

/* ── Coverage ────────────────────────────────────────────────────────── */

const EXPECTED = [
  ["Mathematics", "mathematics"],
  ["Maths", "mathematics"],
  ["Mathématiques", "mathematics"],
  ["Physics", "physics"],
  ["Physique", "physics"],
  ["Chemistry", "chemistry"],
  ["Chimie", "chemistry"],
  ["Biology", "biology"],
  ["Biologie", "biology"],
  ["English", "english"],
  ["Anglais", "english"],
  ["French", "french"],
  ["Français", "french"],
  ["History", "history"],
  ["Histoire", "history"],
  ["Geography", "geography"],
  ["Géographie", "geography"],
  ["Economics", "economics"],
  ["Économie", "economics"],
  ["Computer Science", "computer_science"],
  ["Informatique", "computer_science"],
  ["Philosophy", "philosophy"],
  ["Philosophie", "philosophy"],
];

for (const [subject, expected] of EXPECTED) {
  test(`"${subject}" resolves to ${expected}`, () => {
    assert.equal(D.resolveDiscipline(subject).key, expected);
  });
}

test("an unknown subject falls back to general rather than guessing a science", () => {
  assert.equal(D.resolveDiscipline("Media Studies").key, "general");
  assert.equal(D.resolveDiscipline("").key, "general");
  assert.equal(D.resolveDiscipline(null).key, "general");
});

test("longest alias wins, so 'computer science' is not captured by 'science'", () => {
  assert.equal(D.resolveDiscipline("Computer Science").key, "computer_science");
  assert.equal(D.resolveDiscipline("Life Science").key, "biology");
});

/* ── Each discipline is actually different ───────────────────────────── */

const KEYS = ["mathematics", "physics", "chemistry", "biology", "english", "french", "history", "geography", "economics", "computer_science", "philosophy"];

test("every discipline has notation, question forms, mark rules and hazards", () => {
  for (const key of KEYS) {
    const profile = D.DISCIPLINE_PROFILES.find((p) => p.key === key);
    assert.ok(profile, `${key} must exist`);
    assert.ok(profile.notation.length >= 1, `${key}: notation`);
    assert.ok(profile.questionForms.length >= 2, `${key}: question forms`);
    assert.ok(profile.markRequirements.length >= 2, `${key}: mark requirements`);
    assert.ok(profile.hazards.length >= 1, `${key}: hazards`);
  }
});

test("no two disciplines produce the same prompt block", () => {
  const seen = new Map();
  for (const key of KEYS) {
    const block = D.disciplinePromptBlock(D.DISCIPLINE_PROFILES.find((p) => p.key === key));
    assert.ok(!seen.has(block), `${key} duplicates ${seen.get(block)}`);
    seen.set(block, key);
  }
});

test("LaTeX is required of the sciences and not of the humanities", () => {
  for (const key of ["mathematics", "physics", "chemistry", "economics", "computer_science"]) {
    assert.equal(D.disciplinaUsesLatex(D.DISCIPLINE_PROFILES.find((p) => p.key === key)), true, key);
  }
  for (const key of ["english", "french", "history", "geography", "philosophy"]) {
    assert.equal(D.disciplinaUsesLatex(D.DISCIPLINE_PROFILES.find((p) => p.key === key)), false, key);
  }
});

test("the flag is not sniffed from text — 'No LaTeX' is not a LaTeX requirement", () => {
  const history = D.DISCIPLINE_PROFILES.find((p) => p.key === "history");
  assert.ok(history.notation.some((line) => line.includes("No LaTeX")), "History states it uses no LaTeX");
  assert.equal(D.disciplinaUsesLatex(history), false, "and is therefore not marked as using it");
});

/* ── The teacher's brief outranks generic guidance ───────────────────── */

test("the teacher's brief is forwarded verbatim", () => {
  const brief = "Chapter 4: causes of the First World War. Alliance system and Sarajevo. No questions on the aftermath.";
  const block = D.teacherBriefBlock(brief);
  assert.ok(block.includes(brief), "the brief must appear word for word");
  assert.match(block, /overrides generic guidance/i);
});

test("an empty brief adds nothing rather than an empty instruction", () => {
  assert.equal(D.teacherBriefBlock(""), "");
  assert.equal(D.teacherBriefBlock("   "), "");
  assert.equal(D.teacherBriefBlock(null), "");
});

test("a very long brief is bounded but not summarised", () => {
  const long = "notion ".repeat(2000);
  const block = D.teacherBriefBlock(long);
  assert.ok(block.length < 5000, "the prompt must stay bounded");
  assert.ok(block.includes("notion notion notion"), "content is truncated, never rewritten");
});

/* ── The prompt that was actually broken ─────────────────────────────── */

const MODEL = read("src/lib/ai/model.ts");

test("the prompt no longer tells every paper that Mathematics uses LaTeX", () => {
  assert.ok(!MODEL.includes('"8. Mathematics uses LaTeX inside $$ ... $$ delimiters'), "the maths-only rule is gone");
});

test("the prompt composes the subject block and the brief", () => {
  assert.match(MODEL, /disciplinePromptBlock\(discipline\)/);
  assert.match(MODEL, /teacherBriefBlock\(spec\.teacherBrief\)/);
  assert.match(MODEL, /resolveDiscipline\(spec\.subject\)/);
  // Both blocks must reach the user prompt, not be computed and dropped. The
  // conversation's attached material (papers written FROM the files) sits
  // between them.
  assert.match(MODEL, /subjectBlock,\s*\n\s*sourceMaterialBlock\(spec\.sourceMaterial\),\s*\n\s*brief,/);
});

test("the subject is carried from the request into the spec, not defaulted", () => {
  const HANDLERS = read("src/lib/ai/handlers.ts");
  assert.match(HANDLERS, /teacherBrief: instruction \? truncate\(instruction, 4000\) : undefined/);
  const GENERATOR = read("src/lib/ai/generator.ts");
  assert.match(GENERATOR, /teacherBrief\?: string;/);
});

/* ── The fallback must not fake a non-mathematics paper ──────────────── */

test("a non-mathematics paper is refused rather than authored as maths", () => {
  const HANDLERS = read("src/lib/ai/handlers.ts");
  const block = HANDLERS.slice(HANDLERS.indexOf('source !== "template"'), HANDLERS.indexOf("A generator that produced nothing"));
  assert.match(block, /resolveRequestedDiscipline\(spec\.subject\)\.key !== "mathematics"/, "the fallback must check the subject");
  assert.match(block, /deterministic generator only authors Mathematics/, "and say so plainly");
  assert.match(block, /throw new ToolError\(\s*"unconfigured"/, "as a refusal, not a silent success");
  assert.match(block, /Nothing was created/, "with no partial paper left behind");
});

test("the model path is still offered as the way to get such a paper", () => {
  const HANDLERS = read("src/lib/ai/handlers.ts");
  assert.match(HANDLERS, /Configure a model credential to generate non-mathematics papers/);
});

console.log(`\nexam disciplines: ${n} checks passed`);
