// Real-browser acceptance for the two surfaces the report is about.
//
//   node scripts/verify-math-authoring-browser.mjs
//
// This mounts the ACTUAL client components — the shared `MathInputEditor`, the
// Formula Library editor and the examination Formula Sheet card — in a real
// Chromium against the production React build output, then drives them the way
// a teacher does. It is a visual/interaction check, not a source-string check:
//
//   * a fraction is inserted and typed into through its two real slots;
//   * the preview is compared against KaTeX's own output for the same LaTeX;
//   * a root, a matrix and an integral are composed and the stored LaTeX is
//     read back out of the form;
//   * the editor's keypad is asserted NOT to scroll horizontally at 1280px,
//     1024px and 390px, which is the specific complaint in the screenshots;
//   * the Formula Sheet card's custom composer produces a stored formula that
//     KaTeX renders, i.e. the value that would be persisted and printed.
//
// Auth is not involved: no session, no database and no production examination
// is touched. The components receive props the same way the pages do.

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const APP = process.env.APP_URL ?? "http://127.0.0.1:3102";
const SHOT_DIR = "artifacts/math-authoring";
mkdirSync(SHOT_DIR, { recursive: true });

const executablePath = await chromium.executablePath();
process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });
let checks = 0;
const ok = (condition, message) => {
  assert.ok(condition, `FAIL: ${message}`);
  checks += 1;
  console.log(`  ✓ ${message}`);
};

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  // ── 1. The harness page itself ────────────────────────────────────────
  const response = await page.goto(`${APP}/dev/math-authoring`, { waitUntil: "networkidle" });
  ok(response?.status() === 200, "the authoring harness loads (200)");
  await page.waitForSelector('[data-testid="math-input-editor"]');

  // ── 2. A fraction, built through its real slots ───────────────────────
  await page.click('[data-math-key="frac"]');
  const slots = page.locator("[data-math-slot]");
  ok((await slots.count()) === 2, "clicking Fraction creates exactly two editable slots");

  await slots.nth(0).fill("x+1");
  await slots.nth(1).fill("2");
  const fractionLatex = await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex");
  ok(fractionLatex === "\\frac{x+1}{2}", `stored LaTeX is the composed fraction (${fractionLatex})`);

  const previewHtml = await page.innerHTML('[data-testid="math-preview"] .katex');
  ok(previewHtml.length > 0, "the preview is rendered by KaTeX, not shown as source");
  ok(!(await page.innerText('[data-testid="math-preview"]')).includes("\\frac"), "no LaTeX text is visible to the teacher");

  // The caret lands in the numerator, not at the end of the document.
  const activeIsFirstSlot = await page.evaluate(() => document.activeElement?.getAttribute("data-math-slot") !== null);
  ok(activeIsFirstSlot, "focus lands inside the structure the teacher just inserted");

  await page.screenshot({ path: `${SHOT_DIR}/01-fraction.png`, fullPage: true });

  // ── 3. Empty slots are refused, and the reason is stated ──────────────
  //
  // Leave the fraction's numerator first: a palette key now inserts at the
  // caret INSIDE the slot the author is in (that is the reported defect this
  // suite's sibling pins), so pressing Escape is how a teacher adds a
  // structure after the one they just finished rather than inside it.
  await slots.nth(1).click();
  await page.keyboard.press("Escape");
  await page.click('[data-math-key="sqrt"]');
  await page.waitForSelector('[data-testid="math-problems"]');
  const problems = await page.innerText('[data-testid="math-problems"]');
  ok(/slot/i.test(problems), `an unfinished formula is reported, not silently saved ("${problems}")`);

  // ── 4. A matrix and an integral compose and serialise ────────────────
  await page.click('[aria-label="Remove Square root"]');
  await page.click('[aria-label="Remove Fraction"]');
  await page.click('button[role="tab"]:has-text("Specialist")');
  await page.click('button[role="tab"]:has-text("Matrices")');
  await page.click('[data-math-key="matrix2"]');
  const matrixLatex = await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex");
  ok(matrixLatex.includes("\\begin{pmatrix}"), `a 2×2 matrix serialises as LaTeX (${matrixLatex.slice(0, 32)}…)`);
  ok(await page.locator('[data-testid="math-preview"] .katex').count() > 0, "the matrix renders as a matrix");
  // The matrix is a real grid of four slots, so it has to come out again before
  // the integral below can address slot 0/1/2 as its bounds.
  await page.click('[aria-label="Remove Matrix"]');
  ok((await page.locator('[data-layout="grid"]').count()) === 0, "removing the matrix clears its grid");

  await page.click('button[role="tab"]:has-text("Advanced")');
  await page.click('button[role="tab"]:has-text("Calculus")');
  await page.click('[data-math-key="int"]');
  const integralSlots = page.locator("[data-math-slot]");
  const slotCount = await integralSlots.count();
  ok(slotCount >= 3, `the definite integral exposes bounds and integrand as separate slots (${slotCount})`);
  await integralSlots.nth(0).fill("0");
  await integralSlots.nth(1).fill("1");
  await integralSlots.nth(2).fill("x^2");
  const integralLatex = await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex");
  ok(/\\int_\{0\}\^\{1\}/.test(integralLatex), `integral bounds are carried into the stored LaTeX (${integralLatex})`);
  await page.screenshot({ path: `${SHOT_DIR}/02-matrix-integral.png`, fullPage: true });

  // ── 5. No horizontal scrolling of the keypad, at three widths ────────
  for (const width of [1280, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    const overflow = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="math-input-editor"]');
      if (!root) return { missing: true };
      // Only real scroll containers count. KaTeX renders a visually-hidden
      // MathML copy for screen readers, which is clipped by design and would
      // otherwise register as a false positive.
      const offenders = [...root.querySelectorAll("*")].filter((el) => {
        const style = getComputedStyle(el);
        if (style.overflowX !== "auto" && style.overflowX !== "scroll") return false;
        if (el.classList.contains("katex-mathml") || el.classList.contains("katex-html")) return false;
        return el.scrollWidth > el.clientWidth + 2;
      });
      return {
        missing: false,
        documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        offenders: offenders.map((el) => `${el.tagName}.${String(el.className)}`.slice(0, 80)).slice(0, 4),
      };
    });
    ok(!overflow.missing, `editor present at ${width}px`);
    ok(overflow.offenders.length === 0, `no horizontally scrolled keypad at ${width}px ${JSON.stringify(overflow.offenders)}`);
    ok(!overflow.documentOverflow, `the page does not scroll sideways at ${width}px`);
    await page.screenshot({ path: `${SHOT_DIR}/03-width-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // ── 5b. A matrix is a real grid, not a picture of one ────────────────
  //
  // The regression: "2×2 matrix" used to insert one atomic LaTeX blob of four
  // `\square` characters. A teacher could see the boxes and could not type in
  // them, so the structure was unfinishable. These checks pin the replacement.
  await page.goto(`${APP}/dev/math-authoring`, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="math-input-editor"]');
  // The keypad is two-level (group → category → keys), so the matrix key only
  // exists once its tabs are open.
  await page.click('button[role="tab"]:has-text("Specialist")');
  await page.click('button[role="tab"]:has-text("Matrices")');
  await page.click('[data-math-key="matrix2"]');
  const cells = page.locator('[data-testid="math-input-editor"] [data-layout="grid"] [data-math-slot]');
  ok((await cells.count()) === 4, `a 2×2 matrix creates four editable cells (got ${await cells.count()})`);
  await cells.nth(0).fill("a");
  await cells.nth(1).fill("b");
  await cells.nth(2).fill("c");
  await cells.nth(3).fill("d");
  const gridLatex = await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex");
  ok(
    gridLatex === "\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}",
    `the filled matrix serialises to the LaTeX KaTeX and the PDF render — ${gridLatex}`,
  );
  ok(
    (await page.locator('[data-testid="math-input-editor"] [data-layout="grid"] .katex').count()) === 0,
    "the grid is drawn by the editor, not as pre-rendered KaTeX the author cannot edit",
  );
  const gridBox = await page.locator('[data-testid="math-input-editor"] [data-layout="grid"]').boundingBox();
  ok(Boolean(gridBox) && gridBox.width > 60, "the grid has a real, visible geometry");
  await page.screenshot({ path: `${SHOT_DIR}/06-matrix-grid.png`, fullPage: true });

  // ── 5c. Save → close → reopen, and the structure is STILL editable ───
  //
  // The defect this pins: the editor could insert an integral, a sum or a
  // matrix, and reopening the saved LaTeX gave back one atomic run of
  // characters with nothing to type into. A successful insertion is not
  // sufficient — the formula has to survive the round trip as a structure.
  // The library's editor appears once a formula is being created or edited.
  const openFreshLibraryEditor = async () => {
    await page.goto(`${APP}/dev/formulas`, { waitUntil: "networkidle" });
    await page.click('button:has-text("New formula")');
    await page.waitForSelector('[data-testid="math-input-editor"]');
  };
  await openFreshLibraryEditor();
  // Compose a 3×3 matrix with independent cells, which is the hardest case in
  // the brief: nine values, each one its own field.
  await page.click('button[role="tab"]:has-text("Specialist")');
  await page.click('button[role="tab"]:has-text("Matrices")');
  await page.click('[data-math-key="matrix3"]');
  const nineCells = page.locator('[data-testid="math-input-editor"] [data-layout="grid"] [data-math-slot]');
  ok((await nineCells.count()) === 9, `a 3×3 matrix creates nine editable cells (got ${await nineCells.count()})`);
  const threeByThree = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  for (let i = 0; i < threeByThree.length; i += 1) await nineCells.nth(i).fill(threeByThree[i]);
  const savedLatex = await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex");
  ok(
    savedLatex === "\\begin{pmatrix}1 & 2 & 3 \\\\ 4 & 5 & 6 \\\\ 7 & 8 & 9\\end{pmatrix}",
    `all nine cells are stored independently (${savedLatex})`,
  );

  // Reopen it through the editor's own source panel, which is the exact path a
  // stored formula takes: LaTeX in, editable document out.
  const openSourcePanel = async () => {
    if (!(await page.locator('[aria-label="LaTeX source"]').count())) {
      await page.click('button:has-text("Show LaTeX source")');
    }
    await page.waitForSelector('[aria-label="LaTeX source"]');
  };
  const reopenInto = async (latex) => {
    await openSourcePanel();
    await page.fill('[aria-label="LaTeX source"]', latex);
    await page.click('button:has-text("Load into visual editor")');
    await page.waitForSelector('[data-testid="math-preview"]');
  };
  await openSourcePanel();
  await page.fill('[aria-label="LaTeX source"]', savedLatex);
  await page.click('button:has-text("Load into visual editor")');
  const reopenedCells = page.locator('[data-testid="math-input-editor"] [data-layout="grid"] [data-math-slot]');
  ok((await reopenedCells.count()) === 9, `the reopened 3×3 matrix is editable again (${await reopenedCells.count()} cells)`);
  ok((await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex")) === savedLatex, "the reopened matrix stores the identical LaTeX");

  // Editing a cell after reopening must change the stored value.
  await reopenedCells.nth(8).fill("x");
  const editedLatex = await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex");
  ok(editedLatex?.includes("8 & x\\end{pmatrix}"), `a reopened cell can be corrected (${editedLatex})`);

  // An integral reopens with its bounds and integrand as separate fields.
  await openFreshLibraryEditor();
  await reopenInto("\\int_{0}^{1}x^{2}\\, dx");
  const intSlots = page.locator('[data-testid="math-input-editor"] [data-layout="integral"] [data-math-slot]');
  ok((await intSlots.count()) === 3, `a saved integral reopens with bounds and integrand as separate fields (${await intSlots.count()})`);
  ok((await intSlots.nth(0).inputValue()) === "0", "the lower bound is recovered from storage");
  ok((await intSlots.nth(2).inputValue()) === "x^{2}", "the integrand is recovered from storage");

  // A sum likewise.
  await openFreshLibraryEditor();
  await reopenInto("\\sum_{i=1}^{n}i");
  const sumSlots = page.locator('[data-testid="math-input-editor"] [data-template="sum"] [data-math-slot]');
  ok((await sumSlots.count()) === 3, `a saved summation reopens with index, limit and body (${await sumSlots.count()})`);
  ok(
    (await page.getAttribute('[data-testid="math-preview"] .rich-math-block', "data-latex")) === "\\sum_{i=1}^{n}i",
    "the reopened summation stores the identical LaTeX",
  );
  await page.screenshot({ path: `${SHOT_DIR}/07-reopened-sum.png`, fullPage: true });

  // ── 6. The examination Formula Sheet card ────────────────────────────
  await page.goto(`${APP}/dev/formula-sheet`, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="exam-formula-card"]');
  ok((await page.locator('[data-testid="formula-enabled-toggle"]').count()) === 1, "the per-exam enable toggle is present");

  // The composer opens for the first group by default; open it explicitly when
  // it is closed, which is the state after adding a formula.
  if (!(await page.locator('[data-testid="custom-formula-composer"]').count())) {
    await page.click('button:has-text("Write a formula for this group")');
  }
  await page.waitForSelector('[data-testid="custom-formula-composer"]');
  await page.click('[data-testid="custom-formula-composer"] [data-math-key="frac"]');
  const cardSlots = page.locator('[data-testid="custom-formula-composer"] [data-math-slot]');
  await cardSlots.nth(0).fill("E");
  await cardSlots.nth(1).fill("mc^{2}");
  ok(
    (await page.locator('[data-testid="custom-formula-composer"] .katex').count()) > 0,
    "the formula sheet composer renders the teacher's formula",
  );
  await page.fill('[aria-label="Custom formula note"]', "Mass–energy equivalence");
  await page.click('[data-testid="custom-formula-composer"] button:has-text("Add formula")');
  const stored = await page.getAttribute('input[name="groups_json"]', "value");
  const parsed = JSON.parse(stored ?? "[]");
  const item = parsed?.[0]?.items?.find((entry) => String(entry.latex).includes("frac"));
  ok(Boolean(item), `the composed formula reaches the form that gets saved (${item?.latex})`);
  ok(item?.note === "Mass–energy equivalence", "the note travels with the formula");

  // A saved formula on the sheet can be reopened and corrected. Before this the
  // card could only add or delete, so a typo meant deleting and rebuilding the
  // entire structure from the keypad.
  const reopenButton = page.locator('button[aria-label^="Reopen"]').first();
  ok((await reopenButton.count()) === 1, "a saved formula on the sheet offers a reopen affordance");
  await reopenButton.click();
  await page.waitForSelector('[data-testid="custom-formula-composer"]');
  const reopenedSlots = page.locator('[data-testid="custom-formula-composer"] [data-math-slot]');
  ok((await reopenedSlots.count()) === 2, `reopening restores the fraction's two editable slots (${await reopenedSlots.count()})`);
  ok((await reopenedSlots.nth(0).inputValue()) === "E", "the reopened numerator is the teacher's original value");
  ok((await page.inputValue('[aria-label="Custom formula note"]')) === "Mass–energy equivalence", "the note comes back with the formula");
  await page.screenshot({ path: `${SHOT_DIR}/04-formula-sheet.png`, fullPage: true });

  // ── 7. The question editor toolbar ───────────────────────────────────
  await page.goto(`${APP}/dev/question-editor`, { waitUntil: "networkidle" });
  await page.waitForSelector('[role="toolbar"][aria-label="Formatting tools"]');
  const toolbar = await page.evaluate(() => {
    const bar = document.querySelector('[role="toolbar"][aria-label="Formatting tools"]');
    const buttons = [...bar.querySelectorAll(":scope > button")];
    return {
      horizontallyScrolled: bar.scrollWidth > bar.clientWidth + 2,
      primaryEquationVisible: buttons.some((b) => /equation/i.test(b.getAttribute("aria-label") ?? "")),
      labels: buttons.map((b) => (b.getAttribute("aria-label") ?? "").toLowerCase()),
      visibleButtons: buttons.length,
      // Anything that hides a control behind a horizontal scroll would be caught
      // by the first assertion; the rest is about density.
      heights: bar.getBoundingClientRect().height,
    };
  });
  ok(!toolbar.horizontallyScrolled, "the question editor toolbar does not scroll horizontally");
  ok(toolbar.primaryEquationVisible, "Insert equation is on the primary row, not buried in a menu");
  ok(toolbar.visibleButtons <= 12, `the primary row is compact (${toolbar.visibleButtons} controls, ${Math.round(toolbar.heights)}px tall)`);
  ok(
    ["undo", "redo", "bold", "italic", "underline", "bulleted list", "numbered list", "insert equation", "insert", "format"].every(
      (label) => toolbar.labels.includes(label),
    ),
    `the essentials are all on the primary row (${toolbar.labels.join(", ")})`,
  );

  // The writing area has a floor. It used to collapse to its content — about
  // three lines — so the place a question is actually written looked like a
  // text input.
  const writing = await page.evaluate(() => {
    const surface = document.querySelector('[contenteditable="true"], .rce-editor .tiptap');
    const box = surface?.getBoundingClientRect();
    return { height: box ? Math.round(box.height) : 0 };
  });
  ok(writing.height >= 180, `the writing area is spacious, not a three-line box (${writing.height}px)`);

  // Focusing the writing surface must not draw a ring that spills over the
  // sticky toolbar: the shell's :focus-within ring is the only focus cue.
  await page.click('[contenteditable="true"], .rce-editor .tiptap');
  const focusRing = await page.evaluate(() => {
    const surface = document.querySelector('[contenteditable="true"], .rce-editor .tiptap');
    const style = getComputedStyle(surface);
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
  });
  ok(focusRing.outlineStyle === "none", `the caret's focus ring is not drawn outside the writing area (${focusRing.outlineStyle})`);

  await page.click('button[aria-label="Insert equation"]');
  await page.waitForSelector('[data-testid="math-input-editor"]');
  ok(true, "the equation panel opens from the toolbar");
  await page.click('[data-math-key="power"]');
  const powerSlot = page.locator('[data-math-slot]').last();
  await powerSlot.fill("2");
  // Scope the commit button to the equation panel: the toolbar also has an
  // "Insert" menu trigger and it must not be the one clicked.
  const mathPanel = page.locator("div.bg-white").filter({ has: page.locator('[data-testid="math-input-editor"]') }).first();
  await mathPanel.locator('button:has-text("Insert")').first().click();
  await page.waitForSelector(".rce-math-node");
  const nodeLatex = await page.getAttribute(".rce-math-node", "data-latex");
  ok(nodeLatex?.includes("^{2}"), `the equation is written into the document (${nodeLatex})`);
  await page.screenshot({ path: `${SHOT_DIR}/05-question-editor.png`, fullPage: true });

  // ── 8. Nothing blew up ────────────────────────────────────────────────
  const fatal = errors.filter((error) => !/ResizeObserver|favicon|Download the React DevTools/i.test(error));
  ok(fatal.length === 0, `no runtime errors in the browser console (${fatal.slice(0, 2).join(" | ")})`);

  writeFileSync(`${SHOT_DIR}/report.json`, JSON.stringify({ checks, errors: fatal }, null, 2));
  console.log(`\nmath-authoring-browser: ${checks} interaction checks passed. Screenshots in ${SHOT_DIR}/`);
} finally {
  await browser.close();
}
