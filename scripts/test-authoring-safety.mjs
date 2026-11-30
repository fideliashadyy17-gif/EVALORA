import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unsupportedRichContent } from "../src/lib/editorCompatibility.ts";
import { validateSheetDraft } from "../src/lib/formulaLibrary.ts";
import { parseFormulaSheet } from "../src/lib/examFormulas.ts";

const id = "11111111-1111-4111-8111-111111111111";
const groups = [{ title: "Mathematics", items: [
  { latex: "\\frac{1}{\\sqrt{x^2+1}}", note: "Nested expression" },
  { latex: "\\begin{pmatrix}1 & 2 \\\\ 3 & 4\\end{pmatrix}" },
] }];
const draft = validateSheetDraft(groups);
assert.equal(draft.ok, true);
assert.deepEqual(parseFormulaSheet({ version: 1, exam_id: id, enabled: true, title: "Sheet", groups: draft.groups }, id)?.groups, groups);
assert.equal(parseFormulaSheet({ version: 1, exam_id: id, enabled: false, groups }, id), null);
assert.equal(parseFormulaSheet({ version: 1, exam_id: "other", groups }, id), null);
assert.equal(validateSheetDraft([{ title: "x".repeat(81), items: [{ latex: "x" }] }]).ok, false);
assert.deepEqual(unsupportedRichContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hello", marks: [{ type: "bold" }] }] }] }), []);
assert.deepEqual(unsupportedRichContent({ type: "doc", content: [{ type: "assessDiagramBlock" }, { type: "text", text: "x", marks: [{ type: "unrecognized" }] }] }), ["assessDiagramBlock", "unrecognized"]);
const mathfield = readFileSync("src/components/editor/MathField.tsx", "utf8");
assert.ok(mathfield.includes('template.replace(/#\\d+/g, "#?")'));
const card = readFileSync("src/components/formulas/ExamFormulaSheetCard.tsx", "utf8");
// The exam formula sheet must be authored through the always-visible visual
// keyboard (MathField + symbol palette); raw LaTeX is an advanced fallback,
// never the primary path.
assert.ok(card.includes("FormulaSheetBuilder") && card.includes("FormulaSheetContents"), "exam formula sheet card mounts the visual builder and the KaTeX preview");
const builder = readFileSync("src/components/formulas/FormulaSheetBuilder.tsx", "utf8");
assert.ok(builder.includes("MathField") && builder.includes("MATH_CATEGORIES"), "visual formula keyboard renders the MathField palette");
assert.ok(readFileSync("src/app/take-exam/[attemptId]/FormulaPanel.tsx", "utf8").includes("FormulaSheetContents"));
console.log("10 authoring-safety checks passed");
