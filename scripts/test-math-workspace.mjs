/**
 * Mathematical Problem Solving — the composition sheet model.
 *
 * Exercises the real modules the paper, the marker and the PDF import:
 *
 *   · the three templates and what each one actually contains;
 *   · a custom layout keeping its sections in order, resized and renamed;
 *   · the normaliser repairing damaged input instead of dropping it;
 *   · the publication rules;
 *   · the saved answer: creation, restore, unknown sections, "is there work";
 *   · server-side validation of a saved response (including the column
 *     calculation gate that refuses markup in a digit column);
 *   · the candidate-safe projection (a sheet has no key to leak, and the
 *     statement cannot smuggle one);
 *   · grading: a written problem is marked by a teacher, never by a formula.
 *
 * Run: node scripts/test-math-workspace.mjs
 */
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const outDir = "/tmp/evalora-mathworkspace-test";
const repo = process.cwd();
const config = {
  compilerOptions: {
    outDir,
    rootDir: resolve(repo, "src"),
    module: "commonjs",
    target: "es2022",
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    moduleResolution: "node",
    allowImportingTsExtensions: true,
    rewriteRelativeImportExtensions: true,
    baseUrl: repo,
    paths: { "@/*": ["src/*"] },
    typeRoots: [resolve(repo, "node_modules/@types")],
    types: ["node"],
  },
  include: [
    resolve(repo, "src/lib/mathWorkspace.ts"),
    resolve(repo, "src/lib/mathOp.ts"),
    resolve(repo, "src/lib/scoring.ts"),
    resolve(repo, "src/lib/live.ts"),
    resolve(repo, "src/lib/questionValidation.ts"),
    resolve(repo, "src/lib/responseTools.ts"),
    resolve(repo, "src/lib/candidatePaper.ts"),
  ],
};
writeFileSync("/tmp/evalora-mathworkspace-tsconfig.json", JSON.stringify(config, null, 2));
execSync(`npx tsc -p /tmp/evalora-mathworkspace-tsconfig.json`, { stdio: "inherit" });
execSync(`ln -sfn "${resolve(repo, "node_modules")}" ${outDir}/node_modules`, { stdio: "inherit" });

const require = createRequire(import.meta.url);
const mw = require(`${outDir}/lib/mathWorkspace.js`);
const { mathOpProblems, normaliseMathOp } = require(`${outDir}/lib/mathOp.js`);
const { scoreAnswer } = require(`${outDir}/lib/scoring.js`);
const { publicQuestion } = require(`${outDir}/lib/live.js`);
const { questionPublishIssues } = require(`${outDir}/lib/questionValidation.js`);
const { validateAnswerPayload } = require(`${outDir}/lib/responseTools.js`);

let passed = 0;
const ok = (name, condition) => {
  if (!condition) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};
const eq = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`FAIL: ${name}\n  expected ${b}\n  actual   ${a}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};

/* ── Templates ───────────────────────────────────────────────────────────── */

console.log("\nPrimary — Solution beside Operation");

const primary = mw.normaliseMathWorkspace(mw.templateDefinition("primary"));
eq("the Primary sheet has three sections", primary.sections.map((s) => s.id), ["data", "solution", "operation"]);
eq("the headings are the primary-school vocabulary", primary.sections.map((s) => s.label), ["Data / Données", "Solution", "Operation"]);
// The primary format is DATA as its own band, then SOLUTION beside OPERATION.
// Asserting only "the two widths add up" is what let the sheet lay all three
// sections across one row for a whole release: both halves were 50, and the data
// band silently became a third column.
ok("DATA is its own band across the sheet", primary.sections[0].row === 0 && primary.sections[0].width === 100);
ok(
  "Solution and Operation share the band beneath it",
  primary.sections[1].row === 1 && primary.sections[2].row === 1
    // Solution keeps the larger share: a written reason is wider than a column
    // of digits sitting beside it. What matters is that the two fill the band.
    && primary.sections[1].width > primary.sections[2].width
    && primary.sections[1].width + primary.sections[2].width === 100,
);
ok("the vertical rule is on", primary.divider === true);
ok("the DATA section is provided", primary.dataProvided === true);
ok("column calculations are available", primary.tools.includes("operations"));
ok("the sheet tells the candidate what to do", primary.instructions.length > 20);

console.log("\nSecondary — one continuous written solution");

const secondary = mw.normaliseMathWorkspace(mw.templateDefinition("secondary"));
eq("the Secondary sheet is a single Solution", secondary.sections.map((s) => s.label), ["Solution"]);
ok("the single section fills the width", secondary.sections[0].width === 100);
ok("there is no mandatory Operation section", !secondary.sections.some((s) => s.kind === "operation"));
ok("there is no vertical rule", secondary.divider === false);
ok("the writing area is large", secondary.sections[0].minHeight >= 320);
ok("diagrams are available", secondary.tools.includes("diagram"));

/* ── Custom ──────────────────────────────────────────────────────────────── */

console.log("\nCustom — the teacher's own layout");

const custom = mw.normaliseMathWorkspace({
  template: "custom",
  instructions: "Justify every step.",
  divider: false,
  tools: ["writing", "operations"],
  sections: [
    { id: "s1", kind: "data", label: "Données", width: 100, minHeight: 120, marks: 1 },
    { id: "s2", kind: "solution", label: "Résolution", width: 60, minHeight: 300, marks: 3 },
    { id: "s3", kind: "operation", label: "Calcul", width: 40, minHeight: 300, marks: 2 },
    { id: "s4", kind: "conclusion", label: "Conclusion", width: 100, minHeight: 110, marks: 1 },
  ],
});
eq("the custom order is preserved", custom.sections.map((s) => s.id), ["s1", "s2", "s3", "s4"]);
eq("the teacher's own headings survive", custom.sections.map((s) => s.label), ["Données", "Résolution", "Calcul", "Conclusion"]);
eq("section marks add up", mw.sectionMarksTotal(custom), 7);
ok("custom is a clean question", mw.mathWorkspaceProblems(custom).length === 0);

console.log("\nDamaged input is repaired, never dropped");

const repaired = mw.normaliseMathWorkspace({
  template: "nonsense",
  sections: [{ label: "" }, { id: "dup", kind: "solution" }, { id: "dup", kind: "operation", width: 900, minHeight: 5 }],
  tools: ["writing", "made_up_tool"],
});
ok("an unknown template falls back rather than crashing", repaired.template === "secondary");
eq("duplicate and missing ids are made unique", repaired.sections.map((s) => s.id).length, new Set(repaired.sections.map((s) => s.id)).size);
ok("an out-of-range width is clamped", repaired.sections.every((s) => s.width >= 20 && s.width <= 100));
ok("an out-of-range height is clamped", repaired.sections.every((s) => s.minHeight >= 90 && s.minHeight <= 900));
ok("an empty heading becomes a real one", repaired.sections.every((s) => s.label.trim().length > 0));
ok("an unknown tool is not carried forward", !repaired.tools.includes("made_up_tool"));
ok("writing is always available", repaired.tools.includes("writing"));

console.log("\nA payload with no section at all still gives the candidate somewhere to write");
const empties = [
  mw.normaliseMathWorkspace(null),
  mw.normaliseMathWorkspace({}),
  mw.normaliseMathWorkspace({ sections: [] }),
  mw.normaliseMathWorkspace({ template: "primary", sections: "not an array" }),
];
ok("every empty payload yields at least one section", empties.every((definition) => definition.sections.length >= 1));

/* ── Publication rules ───────────────────────────────────────────────────── */

console.log("\nPublication rules");

ok("a finished Primary sheet publishes", mw.mathWorkspaceProblems(primary).length === 0);
const duplicate = { ...primary, sections: [primary.sections[0], { ...primary.sections[1], label: primary.sections[0].label }] };
ok("two sections with the same heading are refused", mw.mathWorkspaceProblems(duplicate).some((p) => p.code === "duplicate_label"));
const tooMany = { ...primary, sections: Array.from({ length: 9 }, (_, i) => ({ ...primary.sections[0], id: `x${i}`, label: `S${i}` })) };
ok("more sections than the sheet holds is refused", mw.mathWorkspaceProblems(tooMany).some((p) => p.code === "too_many_sections"));
ok("the publish gate and the module agree", questionPublishIssues({ type: "math_workspace", prompt: "Solve.", points: 5, config: { math_workspace: primary } }).length === 0);
ok("an unpublishable sheet is refused by the gate", questionPublishIssues({ type: "math_workspace", prompt: "Solve.", points: 5, config: { math_workspace: duplicate } }).length > 0);

/* ── The answer ──────────────────────────────────────────────────────────── */

console.log("\nThe saved answer");

const blank = mw.emptyMathWorkspaceAnswer(primary);
eq("a blank answer is keyed by every section", Object.keys(blank.sections), ["data", "solution", "operation"]);
ok("a blank answer has no work", mw.mathWorkspaceAnswerHasWork(blank) === false);

const doc = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const answered = { sections: { data: doc("Données: 125 billes"), solution: doc(""), operation: doc("125 − 48 = 77") } };
ok("written sections count as work", mw.mathWorkspaceAnswerHasWork(answered) === true);
eq("two sections carry writing", mw.mathWorkspaceSectionsWritten(answered, primary), 2);

const restored = mw.normaliseMathWorkspaceAnswer(answered, primary);
eq("a restore keeps every document", Object.keys(restored.sections), ["data", "solution", "operation"]);
ok("a missing section is created empty rather than undefined", restored.sections.solution.type === "doc");

const withStray = mw.normaliseMathWorkspaceAnswer({ sections: { data: doc("x"), removed_section: doc("old work") } }, primary);
ok("a section removed after the exam keeps its work", Boolean(withStray.sections.removed_section));

console.log("\nSummary for the marked paper");
eq("the summary names every section and whether it was written",
  mw.mathWorkspaceSummary(answered, primary).map((row) => [row.label, row.written]),
  [["Data / Données", true], ["Solution", false], ["Operation", true]]);

/* ── Column calculations ─────────────────────────────────────────────────── */

console.log("\nTraditional column calculation");

const subtraction = { type: "doc", content: [{ type: "mathOp", attrs: { kind: "subtract", rows: ["125", "48"], answer: "77", carries: "  1", divisor: "", remainder: "" } }] };
eq("a valid calculation produces no problems", mathOpProblems(subtraction), []);
ok("a calculation keeps its columns", normaliseMathOp(subtraction.content[0].attrs).rows.length === 2);

const htmlSmuggling = { type: "doc", content: [{ type: "mathOp", attrs: { kind: "add", rows: ["12<script>", "3"], answer: "", carries: "", divisor: "", remainder: "" } }] };
ok("a column that is not digits is refused", mathOpProblems(htmlSmuggling).length > 0);
const hugeRows = { type: "doc", content: [{ type: "mathOp", attrs: { kind: "add", rows: ["1".repeat(99)], answer: "", carries: "", divisor: "", remainder: "" } }] };
ok("a column longer than the grid is truncated", normaliseMathOp(hugeRows.content[0].attrs).rows[0].length === 12);

/* ── Server-side validation of a submitted answer ────────────────────────── */

console.log("\nThe server validates what it stores");

const good = validateAnswerPayload("math_workspace", answered);
ok("a composition answer is accepted", good.ok === true);
ok("sections that are not documents are refused", validateAnswerPayload("math_workspace", { sections: { data: "just a string" } }).ok === false);
ok("an array of sections is refused", validateAnswerPayload("math_workspace", { sections: [] }).ok === false);
ok("markup inside a digit column is refused at the save gate", validateAnswerPayload("math_workspace", { sections: { solution: htmlSmuggling } }).ok === false);
ok("too many sections are refused", validateAnswerPayload("math_workspace", { sections: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`s${i}`, doc("x")])) }).ok === false);

/* ── Candidate-safe projection ───────────────────────────────────────────── */

console.log("\nNothing leaks to the candidate");

const row = {
  id: "sq-1",
  points: 5,
  questions: {
    id: "q-1",
    type: "math_workspace",
    prompt: "Un commerçant a 125 billes. Il en vend 48.",
    prompt_doc: null,
    points: 5,
    // A teacher-only field that must not travel.
    config: { math_workspace: primary, marking_criteria: "CANARY_MARKING_KEY_DO_NOT_SEND", answer_key: "77" },
    question_options: [],
  },
};
const pub = publicQuestion(row, { seed: "s" });
eq("the sheet travels", pub.type, "math_workspace");
ok("the section headings travel", pub.math_workspace.sections.length === 3);
const serialised = JSON.stringify(pub);
ok("the marking key does not travel", !serialised.includes("CANARY_MARKING_KEY_DO_NOT_SEND"));
ok("the answer key does not travel", !serialised.includes("answer_key"));
ok("the projection has no field for an expected answer", !("expected" in (pub.math_workspace ?? {})));

/* ── Grading ─────────────────────────────────────────────────────────────── */

console.log("\nMarking");

const graded = scoreAnswer({ type: "math_workspace", config: { math_workspace: primary }, points: 5 }, answered, 5);
ok("a written problem is never auto-scored", graded.points === 0);
ok("it is flagged for a human", graded.isCorrect === null);
eq("grading a blank sheet is still not a fabricated zero-mark answer", scoreAnswer({ type: "math_workspace", config: {}, points: 5 }, null, 5).isCorrect, null);

console.log(`\n${passed} mathematical-workspace checks passed.`);
