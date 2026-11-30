// The mathematics document model and the palette, without a browser.
//
//   node scripts/test-math-input-model.mjs
//
// Why this exists next to verify-math-authoring-browser.mjs rather than instead
// of it: the browser check proves the SURFACES work end to end (chips create
// slots, typing lands in them, the committed node reaches the form, nothing
// scrolls). It cannot economically prove that all ~200 palette keys emit valid
// LaTeX, or that a stored formula round-trips. That is what this suite does, and
// it drives the real modules rather than copies of them.
//
// The contract it protects:
//
//   1. Every palette key produces a well-formed document, and its LaTeX is
//      balanced — an unbalanced brace in a stored formula is a KaTeX error on
//      the candidate's paper and in the printed PDF.
//   2. Every palette key states its slots, so a host can refuse to save a
//      visibly unfinished formula instead of printing a "□".
//   3. `toLatex` never emits an editing placeholder (MathLive's `#0`, `#?`),
//      and the strict form refuses an empty slot rather than inventing one.
//   4. `toPlainText` is what the scoring engine sees: it must be readable, never
//      LaTeX.
//   5. A stored LaTeX string survives `latexToNodes` → `toLatex` unchanged for
//      the structures the parser understands, which is what "save, reopen, and
//      the formula is still the same formula" means.
//   6. Every category the palette advertises belongs to exactly one group, and
//      every group names categories that exist — otherwise a teacher sees a tab
//      that opens onto nothing.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import Module from "node:module";
import ts from "typescript";

const ROOT = process.cwd();

// The palette and the model are plain TypeScript with no React and no
// server-only imports, so they load through a tiny transpile hook. Import
// specifiers keep their `.ts` extension (this is how the app writes them), which
// `Module._load` resolves.
const original = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === "server-only" || request === "next/cache" || request === "next/headers") return {};
  return original.apply(this, arguments);
};

function load(file) {
  const resolved = path.resolve(ROOT, file);
  const m = new Module(resolved);
  m.filename = resolved;
  m.paths = Module._nodeModulePaths(path.dirname(resolved));
  m._compile(
    ts.transpileModule(readFileSync(resolved, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    resolved,
  );
  return m.exports;
}

const model = load("src/lib/mathInput.ts");
const palette = load("src/lib/mathPalette.ts");
const reopen = load("src/lib/mathReopen.ts");

const {
  toLatex,
  toPlainText,
  collectSlots,
  emptySlotCount,
  setSlotValue,
  setSlotCaret,
  insertAtCaret,
  insertNodesAtCaret,
  findSlot,
  hasUnfinishedText,
  removeNodeAt,
  mathInputProblems,
  literal,
  slot,
  template,
  resetMathInputIds,
} = model;

// Re-opening a saved formula lives in `mathReopen.ts` (it reads the palette, so
// keeping it in the model would make the two files import each other).
const { latexToNodes } = reopen;

let checks = 0;
const pass = (name) => {
  checks += 1;
  console.log(`  ✓ ${name}`);
};
const fail = (name, detail) => {
  throw new Error(`${name}${detail ? ` — ${detail}` : ""}`);
};
const ok = (condition, name, detail) => (condition ? pass(name) : fail(name, detail));

/* ── 1. Braces balance in everything the palette can emit ─────────────── */

/** Braces and brackets outside `\{`/`\}` escapes. */
function braceBalance(latex) {
  let depth = 0;
  for (let i = 0; i < latex.length; i += 1) {
    const ch = latex[i];
    if (ch === "\\") {
      i += 1; // skip the escaped character
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth < 0) return -1;
    }
  }
  return depth;
}

const allEntries = palette.ALL_PALETTE_ENTRIES;
ok(allEntries.length >= 150, `the palette exposes a real key set (${allEntries.length} keys)`);

const seenIds = new Set();
for (const entry of allEntries) {
  ok(typeof entry.id === "string" && entry.id.length > 0, `every key has an id (${entry.id})`);
  ok(!seenIds.has(entry.id), `keys are unique (${entry.id})`);
  seenIds.add(entry.id);
  ok(typeof entry.title === "string" && entry.title.length > 0, `${entry.id} has an accessible name`);
  ok(typeof entry.face === "string" && entry.face.length > 0, `${entry.id} renders a face`);
  ok(braceBalance(entry.face) === 0, `${entry.id} key face has balanced braces`, entry.face);

  resetMathInputIds();
  const nodes = entry.build();
  ok(Array.isArray(nodes) && nodes.length > 0, `${entry.id} inserts something`);

  const latex = toLatex(nodes);
  ok(braceBalance(latex) === 0, `${entry.id} emits balanced LaTeX`, latex);
  ok(!/#[\d?]/.test(latex), `${entry.id} emits no editing placeholder`, latex);
  ok(!/\$/.test(latex), `${entry.id} emits no stray math delimiter`, latex);

  // An empty structure is legitimate (the author has not typed yet), but the
  // model must SAY it is empty so the host can refuse to save it. A key that
  // reports zero slots yet renders a "□" would be the silent case.
  const slots = collectSlots(nodes);
  const renderedSquares = (latex.match(/\\square|\\Box|\\text\{\?\}/g) ?? []).length;
  ok(
    renderedSquares === emptySlotCount(nodes),
    `${entry.id} marks exactly its empty slots`,
    `squares=${renderedSquares} empty=${emptySlotCount(nodes)}`,
  );
  ok(
    slots.length === 0 || mathInputProblems(nodes).length > 0 || emptySlotCount(nodes) === 0,
    `${entry.id} reports its unfinished state`,
  );

  // Plain text is what scoring sees. LaTeX must never survive into it.
  const plain = toPlainText(nodes);
  ok(!plain.includes("\\"), `${entry.id} plain text contains no LaTeX command`, plain);
}
pass("every palette key emits balanced, placeholder-free LaTeX with declared slots");

/* ── 2. Every palette category is reachable from a group ──────────────── */

const groupCategories = new Set(palette.MATH_PALETTE_GROUPS.flatMap((group) => group.categories));
for (const category of palette.MATH_PALETTE) {
  ok(
    groupCategories.has(category.id),
    `category "${category.label}" is reachable from a group tab`,
    `not listed in ${palette.MATH_PALETTE_GROUPS.map((g) => g.id).join(", ")}`,
  );
  ok(category.entries.length > 0, `category "${category.label}" has keys`);
  ok(typeof category.hint === "string" && category.hint.length > 0, `category "${category.label}" explains itself`);
}
for (const group of palette.MATH_PALETTE_GROUPS) {
  for (const id of group.categories) {
    ok(
      palette.MATH_PALETTE.some((category) => category.id === id),
      `group "${group.label}" names category ${id} that exists`,
    );
  }
}
pass("every palette category is reachable, every group names a real category");

/* ── 3. Lookup helpers behave ─────────────────────────────────────────── */

ok(palette.paletteCategory("calculus")?.id === "calculus", "paletteCategory finds a category");
ok(palette.paletteCategory("nope") === undefined, "paletteCategory returns undefined for an unknown id");
ok(palette.paletteEntry("frac")?.id === "frac", "paletteEntry finds a key across categories");
ok(palette.paletteEntry("nope") === undefined, "paletteEntry returns undefined for an unknown id");
pass("palette lookups are total");

/* ── 4. The model itself ──────────────────────────────────────────────── */

resetMathInputIds();
{
  const emptyFraction = [
    template("frac", "Fraction", [literal("\\frac{"), slot(), literal("}{"), slot(), literal("}")]),
  ];
  ok(collectSlots(emptyFraction).length === 2, "a fraction declares two slots");
  ok(emptySlotCount(emptyFraction) === 2, "both fraction slots start empty");
  ok(toLatex(emptyFraction) === "\\frac{\\square}{\\square}", "an unfinished fraction renders as fill-me-in boxes");
  ok(toLatex(emptyFraction, { strict: true }) === "", "the strict form refuses to serialise empty slots");
  ok(
    mathInputProblems(emptyFraction).some((p) => /slots? (are|is) still empty/i.test(p)),
    "an unfinished formula explains what is missing",
  );

  // SlotRef carries the id at the top level (`ref.id`), not under `.slot`.
  const ids = collectSlots(emptyFraction).map((ref) => ref.id);
  const filled = setSlotValue(setSlotValue(emptyFraction, ids[0], "x + 1"), ids[1], "2");
  ok(toLatex(filled) === "\\frac{x + 1}{2}", "typing into the slots produces the fraction a teacher wrote");
  ok(emptySlotCount(filled) === 0, "a filled fraction has no empty slots");
  ok(mathInputProblems(filled).length === 0, "a filled fraction is savable");
  ok(toPlainText(filled) === "(x + 1)/(2)", "the plain projection is (a)/(b), which scoring folds", toPlainText(filled));

  ok(removeNodeAt(filled, 0).length === 0, "removing the only node empties the document");
  ok(toLatex([]) === "", "an empty document serialises to nothing, not to a placeholder");
  ok(mathInputProblems([]).some((p) => /formula is empty/i.test(p)), "an empty document explains itself");

  const long = "x".repeat(40);
  const longNode = [slot("expression", long)];
  ok(
    mathInputProblems(longNode, { maxLatex: 20 }).some((p) => /20 characters or fewer/.test(p)),
    "the LaTeX length ceiling is enforced with a readable explanation",
  );
  ok(
    mathInputProblems([literal("#0")]).some((p) => /editing placeholder/i.test(p)),
    "a leaked editing placeholder is caught, not printed",
  );
}
pass("the document model enforces its own contract");

/* ── 5. Round-trip: what is saved is what is re-opened ────────────────── */

const ROUND_TRIP = [
  // Structures the parser claims to understand. Each must come back as the same
  // LaTeX — a normalisation change here would rewrite a teacher's saved formula.
  "\\frac{x}{2}",
  "\\sqrt{x+1}",
  "x^{2}",
  "x_{1}",
  "\\int_{0}^{1} x^{2} dx",
  "\\sum_{i=1}^{n} i",
  "\\lim_{x \\to 0} \\frac{1}{x}",
  "\\sin\\theta + \\cos\\theta",
  "\\left(x+1\\right)^{2}",
  "2x \\le 10",
];
for (const latex of ROUND_TRIP) {
  resetMathInputIds();
  const nodes = latexToNodes(latex);
  ok(nodes.length > 0, `"${latex}" parses into nodes`);
  const again = toLatex(nodes);
  ok(again === latex, `"${latex}" round-trips unchanged`, `got "${again}"`);
  ok(toLatex(latexToNodes(again)) === again, `"${latex}" is stable on the second pass`);
  ok(!toPlainText(nodes).includes("\\"), `"${latex}" projects to readable plain text`);
}
pass("stored LaTeX round-trips through the parser unchanged");

/* ── 5b. Everything the keypad can insert re-opens EDITABLE ───────────── */

// The defect this section exists for: reopening a saved formula used to
// recognise only `\frac` and `\sqrt`. An integral, a sum, a power or a matrix
// came back as one atomic run of characters — the formula looked right and
// could not be corrected. "A successful insertion is not sufficient."
{
  let editableKeys = 0;
  const regressions = [];
  for (const entry of palette.ALL_PALETTE_ENTRIES) {
    const built = entry.build();
    const emptySlots = collectSlots(built);
    if (emptySlots.length === 0) continue; // a symbol key has nothing to fill
    // Fill every slot so this is a formula a teacher could actually save.
    const filled = emptySlots.reduce((acc, ref) => setSlotValue(acc, ref.id, "2"), built);
    const saved = toLatex(filled, { strict: true });
    if (!saved) continue;
    const reopened = latexToNodes(saved);
    const slotsAfter = collectSlots(reopened).length;
    editableKeys += 1;
    // `\frac{1}{2}` saved from the Reciprocal key is byte-identical to a plain
    // fraction, and the fraction reading is the better one: it lets the teacher
    // edit BOTH parts instead of pinning the numerator to `1`. Ambiguity is
    // resolved in the author's favour rather than pinned to the key that
    // happened to insert it.
    const ambiguousReciprocal = entry.id === "recip" && saved.startsWith("\\frac{1}{") && slotsAfter === 2;
    if (slotsAfter !== emptySlots.length && !ambiguousReciprocal) {
      regressions.push(`${entry.id}: ${emptySlots.length} slots saved, ${slotsAfter} after reopening (${saved})`);
    }
    if (toLatex(reopened) !== saved) {
      regressions.push(`${entry.id}: reopening changed the LaTeX (${saved} → ${toLatex(reopened)})`);
    }
  }
  ok(regressions.length === 0, `all ${editableKeys} fillable keys re-open with every slot editable`, regressions.slice(0, 6).join("; "));
  pass("every palette key survives save → reopen as an editable structure");
}

// Named structures the brief calls out, checked one by one so a failure says
// which one broke rather than "the loop failed".
const REOPEN_CASES = [
  ["\\frac{x+1}{2}", 2, "fraction"],
  ["\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}", 4, "2×2 matrix"],
  ["\\begin{pmatrix}a & b & c \\\\ d & e & f \\\\ g & h & i\\end{pmatrix}", 9, "3×3 matrix"],
  ["\\sqrt{x+1}", 1, "root"],
  ["x^{2}", 1, "power"],
  ["a_{1}", 1, "subscript"],
  ["\\int_{0}^{1}x^2\\, dx", 3, "definite integral"],
  ["\\sum_{i=1}^{n}i", 3, "summation"],
  // The Limit key is one structure with ONE body slot, so a limit re-opens
  // with exactly that: the fraction stays inside the body as text. Nesting a
  // structure inside a slot is not part of the palette's grammar, and inventing
  // it here would change the value that gets saved.
  ["\\lim_{x\\to 0}\\frac{1}{x}", 1, "limit wrapping a fraction"],
  // Written in the editor's own canonical spacing, which is what the database
  // holds after a save from this editor.
  ["\\begin{cases}x& \\text{if } x>0 \\\\ -x& \\text{otherwise}\\end{cases}", 2, "piecewise brace"],
  ["\\frac{d}{dx}\\left(x^{2}\\right)", 2, "derivative with a power inside"],
];
for (const [latex, expected, label] of REOPEN_CASES) {
  const nodes = latexToNodes(latex);
  const slots = collectSlots(nodes);
  ok(slots.length === expected, `a saved ${label} re-opens with ${expected} editable slots (got ${slots.length})`, `source: ${latex}`);
  ok(toLatex(nodes) === latex, `the saved ${label} still serialises to exactly what was stored`, `got ${toLatex(nodes)}`);
}
pass("fractions, matrices, roots, powers, integrals, sums and piecewise braces all re-open editable");

// Editing after reopening has to change the stored value: recovering boxes that
// are not wired to the document would pass a slot count and fail the teacher.
{
  const reopened = latexToNodes("\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}");
  const cells = collectSlots(reopened);
  const edited = setSlotValue(reopened, cells[3].id, "42");
  ok(
    toLatex(edited) === "\\begin{pmatrix}a & b \\\\ c & 42\\end{pmatrix}",
    "editing a cell of a reopened matrix changes the stored LaTeX",
    toLatex(edited),
  );
  const frac = latexToNodes("\\frac{x+1}{2}");
  const editedFrac = setSlotValue(frac, collectSlots(frac)[1].id, "3");
  ok(toLatex(editedFrac) === "\\frac{x+1}{3}", "editing a reopened denominator restores the formula the editor shows", toLatex(editedFrac));
}
pass("a reopened structure is still wired to the document, not a picture of one");

// What the parser cannot represent must be preserved, never rewritten.
for (const latex of ["\\alpha\\beta+\\gamma", "\\text{if }x>0", "2x \\le 10", "\\unknowncommand{x}"]) {
  ok(toLatex(latexToNodes(latex)) === latex, `unrecognised source is preserved verbatim (${latex})`, toLatex(latexToNodes(latex)));
}
pass("anything the grammar does not cover is preserved character for character");

/* ── 6. The surfaces share the one component ──────────────────────────── */

const surfaces = [
  ["src/components/editor/RichContentEditor.tsx", "the Question Editor"],
  ["src/components/formulas/FormulaLibraryClient.tsx", "the Formula Library"],
  ["src/components/formulas/ExamFormulaSheetCard.tsx", "the examination Formula Sheet"],
];
for (const [file, label] of surfaces) {
  const source = readFileSync(path.resolve(ROOT, file), "utf8");
  ok(
    source.includes("MathInputEditor"),
    `${label} mounts the shared visual math editor`,
    "no MathInputEditor reference",
  );
  // The complaint was that a teacher had to type LaTeX. A raw textarea asking
  // for LaTeX is the regression this pins.
  ok(
    !/placeholder=["'][^"']*\\\\frac/.test(source),
    `${label} does not ask the teacher to type LaTeX`,
    "a LaTeX-shaped placeholder is present",
  );
}

const richEditor = readFileSync(path.resolve(ROOT, "src/components/editor/RichContentEditor.tsx"), "utf8");
// The question editor's document model stores mathematics as a real node with a
// `latex` attribute (`mathBlock` for display, `mathInline` for inline), which is
// what persists and what the candidate renderer reads. That node — not a hidden
// form field — is the contract here.
ok(
  /insertContent\(\{\s*type:\s*display\s*\?\s*"mathBlock"\s*:\s*"mathInline"/.test(richEditor),
  "the question editor commits mathematics as a real mathBlock/mathInline node",
);
ok(
  /attrs:\s*\{\s*latex\s*\}/.test(richEditor),
  "the committed node carries the LaTeX attribute that persists",
);
const librarySource = readFileSync(path.resolve(ROOT, "src/components/formulas/FormulaLibraryClient.tsx"), "utf8");
ok(
  /name="latex"/.test(librarySource),
  "the Formula Library still posts the same latex field the server action reads",
);
const sheetSource = readFileSync(path.resolve(ROOT, "src/components/formulas/ExamFormulaSheetCard.tsx"), "utf8");
ok(
  /name="groups_json"/.test(sheetSource),
  "the examination formula sheet still posts groups_json",
);
pass("all three authoring surfaces share one editor and keep their persistence contract");

/* ── Symbol insertion targets the caret (defect: "the symbol went elsewhere") ──
 *
 * Reported: type an expression, put the caret between two characters, click a
 * palette key — the structure appeared at the end of the formula instead of
 * where the author was typing. A slot is an <input>, so it cannot hold a nested
 * structure, and nothing recorded where inside the slot the caret was.
 * `insertAtCaret` is the fix; these checks pin it.
 */

const parenDoc = () => [template("paren", "Brackets", [literal("\\left("), slot("expression"), literal("\\right)")])];
const valueOf = (doc, id) => findSlot(doc, id).value;

{
  resetMathInputIds();
  const doc = parenDoc();
  const id = collectSlots(doc)[0].id;

  const filled = setSlotValue(doc, id, "abcd");
  const atTwo = setSlotCaret(filled, id, 2);
  ok(findSlot(atTwo, id).caret === 2, "a slot records the caret index it was given");

  const after = insertAtCaret(atTwo, id, "x^{\\square}");
  ok(valueOf(after, id) === "abx^{\\square}cd", "a structure is inserted AT the caret, not appended", valueOf(after, id));
  ok(findSlot(after, id).caret === 2 + "x^{\\square}".length, "the caret ends immediately after what was inserted");
  ok(toLatex(after).includes("abx^{\\square}cd"), "the insertion survives serialisation");

  ok(findSlot(setSlotCaret(filled, id, 999), id).caret === 4, "an out-of-range caret is clamped to the end of the slot");
  ok(findSlot(setSlotCaret(filled, id, -5), id).caret === 0, "a negative caret is clamped to the start of the slot");

  const replaced = insertAtCaret(atTwo, id, "Z", { selection: { start: 1, end: 3 } });
  ok(valueOf(replaced, id) === "aZd", "a recorded selection is replaced in place", valueOf(replaced, id));

  const fresh = parenDoc();
  const freshId = collectSlots(fresh)[0].id;
  ok(valueOf(insertAtCaret(fresh, freshId, "7"), freshId) === "7", "a slot with no recorded caret appends");

  const untouched = insertAtCaret(atTwo, "does-not-exist", "Q");
  ok(JSON.stringify(untouched) === JSON.stringify(atTwo), "insertion into an unknown slot changes nothing");

  const p2 = parenDoc();
  const pid = collectSlots(p2)[0].id;
  const fracEntry = palette.ALL_PALETTE_ENTRIES.find((e) => e.id === "frac");
  const withFrac = insertNodesAtCaret(p2, pid, fracEntry.build());
  ok(
    valueOf(withFrac, pid) === "\\frac{\\square}{\\square}",
    "a palette structure is embedded in the expression as its LaTeX",
    valueOf(withFrac, pid),
  );
  ok(collectSlots(withFrac).length === 1, "embedding does not duplicate the host slot");

  ok(hasUnfinishedText(withFrac), "an unfinished embedded structure is detected");
  ok(
    mathInputProblems(withFrac).some((p) => /empty part/i.test(p)),
    "an unfinished embedded structure is reported as a problem",
    JSON.stringify(mathInputProblems(withFrac)),
  );

  const finishedDoc = [template("paren", "Brackets", [literal("\\left("), slot("expression", "2x+1"), literal("\\right)")])];
  ok(!hasUnfinishedText(finishedDoc), "a formula with no empty embedded part is not flagged");
  ok(!mathInputProblems(finishedDoc).some((p) => /empty part/i.test(p)), "a finished formula raises no unfinished-part problem");
  pass("symbol insertion targets the caret inside the active slot, with a clamped, collision-free model");
}

console.log(`\n${checks} math-input model checks passed.`);
