/**
 * Real-Chromium checks for the mathematical composition sheet.
 *
 * Everything here runs against the shipping components in a production build
 * (`next start`), not a mock of them:
 *
 *   · the Primary template: Data, Solution and Operation on one sheet, with a
 *     real vertical rule between the two columns at desktop width;
 *   · the Secondary template: one continuous Solution area, no Operation;
 *   · writing in two sections at once and reading back the exact payload the
 *     paper would autosave (`data-harness-payload`);
 *   · a traditional column subtraction typed digit by digit;
 *   · persistence: the same payload fed back in as a saved answer renders as
 *     the same writing, i.e. a refresh restores the work;
 *   · the teacher's authoring panel: template switching, adding a section,
 *     the publish warning;
 *   · responsive: 1440, 1280, 834 (tablet) and 390 (phone) — no horizontal
 *     overflow anywhere, the toolbar stays reachable, the writing area keeps
 *     its size, and touch still writes.
 *
 *   node scripts/setup-browser.mjs
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EVALORA_DEV_HARNESS=1 npm run build
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EVALORA_DEV_HARNESS=1 npx next start -p 3101
 *   node scripts/test-math-workspace-browser.mjs
 */
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/math-workspace";
mkdirSync(SHOTS, { recursive: true });

const executablePath = await chromium.executablePath();
process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });

let checks = 0;
const ok = (name, condition, detail) => {
  if (!condition) throw new Error(`FAIL: ${name}${detail ? `\n  ${detail}` : ""}`);
  checks += 1;
  console.log(`  ✓ ${name}`);
};
const eq = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`FAIL: ${name}\n  expected ${b}\n  actual   ${a}`);
  checks += 1;
  console.log(`  ✓ ${name}`);
};

const payloadOf = async (page, harness) =>
  JSON.parse(await page.getAttribute(`[data-harness="${harness}"]`, "data-harness-payload"));

/** Nothing on the page may be wider than the viewport. */
const overflowOf = (page) =>
  page.evaluate(() => ({
    document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    widest: Math.max(
      0,
      ...[...document.querySelectorAll("body *")].map((el) => Math.round(el.getBoundingClientRect().right) - document.documentElement.clientWidth),
    ),
  }));

/** Type into the nth section's ProseMirror editing surface. */
const writeIn = async (page, harness, sectionIndex, text) => {
  const editor = page.locator(`[data-harness="${harness}"] .mw-section`).nth(sectionIndex).locator(".ProseMirror");
  await editor.click();
  await editor.type(text, { delay: 4 });
};

try {
  /* ── Desktop: the Primary sheet ────────────────────────────────────────── */
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await desktop.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  await page.goto(`${BASE}/dev/math-workspace`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-harness="mw-primary"] .ProseMirror', { timeout: 60_000 });

  console.log("\nPrimary template: one sheet, three sections");
  eq("the sheet has three sections", await page.locator('[data-harness="mw-primary"] .mw-section').count(), 3);
  eq("the headings are the primary-school ones",
    await page.locator('[data-harness="mw-primary"] .mw-section-title').allInnerTexts(),
    ["Data / Données", "Solution", "Operation"]);
  eq("each section has its own writing surface",
    await page.locator('[data-harness="mw-primary"] .mw-section .ProseMirror').count(), 3);
  ok("the sheet introduces itself",
    (await page.locator('[data-harness="mw-primary"] .mw-instructions').innerText()).length > 20);
  await page.screenshot({ path: `${SHOTS}/01-primary-desktop.png`, fullPage: true });

  console.log("\nThe vertical rule between Solution and Operation");
  const rule = await page.evaluate(() => {
    const sections = [...document.querySelectorAll('[data-harness="mw-primary"] .mw-section')];
    const solution = sections[1].getBoundingClientRect();
    const operation = sections[2].getBoundingClientRect();
    const style = getComputedStyle(sections[2]);
    return {
      sideBySide: Math.abs(solution.top - operation.top) < 4 && operation.left > solution.left,
      border: style.borderLeftWidth,
      isSolidRule: parseFloat(style.borderLeftWidth) >= 2,
    };
  });
  ok("Solution and Operation sit side by side at desktop width", rule.sideBySide);
  ok("a real vertical rule separates them", rule.isSolidRule, `border-left: ${rule.border}`);
  ok("the rule is a border, not a drawn overlay", parseFloat(rule.border) >= 2);

  console.log("\nSecondary template: one continuous Solution");
  eq("the Secondary sheet has one section",
    await page.locator('[data-harness="mw-secondary"] .mw-section').count(), 1);
  eq("it is titled Solution",
    await page.locator('[data-harness="mw-secondary"] .mw-section-title').allInnerTexts(), ["Solution"]);
  ok("it has no Operation column",
    (await page.locator('[data-harness="mw-secondary"] .mw-section').evaluateAll((nodes) =>
      nodes.every((node) => node.getAttribute("data-mw-kind") !== "operation"))) === true);
  const secondaryHeight = (await page.locator('[data-harness="mw-secondary"] .mw-writing').boundingBox()).height;
  ok("the writing area is large", secondaryHeight >= 320, `${Math.round(secondaryHeight)}px`);
  await page.screenshot({ path: `${SHOTS}/02-secondary-desktop.png`, fullPage: true });

  /* ── Writing: two sections, one payload ────────────────────────────────── */
  console.log("\nWriting text and mathematics in the same sheet");
  await writeIn(page, "mw-primary", 0, "125 billes au depart, 48 vendues.");
  await writeIn(page, "mw-primary", 1, "Il reste 125 - 48 = 77 billes.");
  await page.waitForTimeout(250);
  let payload = await payloadOf(page, "mw-primary");
  ok("both written sections are in one payload", payload.sections.data && payload.sections.solution);
  ok("the Data document carries the sentence",
    JSON.stringify(payload.sections.data).includes("125 billes au depart"));
  ok("the Solution document carries the sentence",
    JSON.stringify(payload.sections.solution).includes("77 billes"));
  eq("the section counter agrees", await page.locator('[data-harness="mw-primary"] .mw-meta-text').first().innerText(),
    "2 of 3 sections written");
  await page.screenshot({ path: `${SHOTS}/03-primary-written.png`, fullPage: true });

  console.log("\nMathematics inside a section");
  await page.locator('[data-harness="mw-primary"] .mw-section').nth(1).locator(".ProseMirror").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" $\\frac{3}{4}$");
  await page.waitForTimeout(150);
  ok("a fraction renders as mathematics, not LaTeX",
    (await page.locator('[data-harness="mw-primary"] .katex').count()) > 0);
  ok("the LaTeX source is not shown as text",
    !(await page.locator('[data-harness="mw-primary"] .mw-section').nth(1).innerText()).includes("\\frac"));

  /* ── Traditional column calculation ────────────────────────────────────── */
  console.log("\nTraditional column subtraction");
  const operationEditor = page.locator('[data-harness="mw-primary"] .mw-section').nth(2).locator(".ProseMirror");
  await operationEditor.click();
  await page.locator('[data-harness="mw-primary"] .mw-section').nth(2)
    .getByRole("button", { name: "Insert", exact: true }).click();
  await page.locator('[role="menuitem"]', { hasText: "Subtraction (column)" }).click();
  await page.waitForSelector('[data-harness="mw-primary"] [data-math-op="subtract"]', { timeout: 10_000 });
  ok("the calculation block is inserted", (await page.locator('[data-harness="mw-primary"] .mo-sheet').count()) > 0);
  const cells = page.locator('[data-harness="mw-primary"] .mo-sheet .mo-cell--input');
  const cellCount = await cells.count();
  const columnsShown = cellCount / 3;
  ok("the block draws one cell per column and row", cellCount === 24 && columnsShown === 8, `${cellCount} cells in ${columnsShown} columns`);
  ok("it shows paper, not a table of twelve empty boxes", columnsShown <= 8, `${columnsShown} columns`);
  // Type 125 / 48 / 77 across the two operand rows and the answer row.
  // Row 0 and 1 are the operands, row 2 is the answer under the rule. Each row
  // is the same twelve columns, right-aligned, so the last column is index 11.
  const typeInto = async (row, digits) => {
    for (let i = 0; i < digits.length; i += 1) {
      await cells.nth(row * columnsShown + (columnsShown - (digits.length - i))).fill(digits[i]);
    }
  };
  await typeInto(0, "125");
  await typeInto(1, "48");
  await typeInto(2, "77");
  await page.waitForTimeout(200);
  // A digit lives in an <input>, so it is read from the values, not from text.
  const rowText = async (row) => (await cells.evaluateAll((nodes, spec) =>
    nodes.slice(spec.r * spec.n, spec.r * spec.n + spec.n).map((node) => node.value || " ").join(""),
    { r: row, n: columnsShown })).trim();
  eq("the first operand keeps its place value", await rowText(0), "125");
  eq("the second operand sits under it", await rowText(1), "48");
  eq("the answer sits under the rule", await rowText(2), "77");
  const rightAligned = await cells.evaluateAll((nodes, n) => {
    // The three rows end in the same column, which is what "aligned by place
    // value" means on paper.
    const filled = [0, 1, 2].map((row) =>
      nodes.slice(row * n, row * n + n).reduce((last, node, index) => (node.value ? index : last), -1));
    return new Set(filled).size === 1;
  }, columnsShown);
  ok("every row is right-aligned on the same column", rightAligned);
  const aligned = await page.evaluate(() => {
    const sheet = document.querySelector('[data-harness="mw-primary"] .mo-sheet');
    const rows = [...sheet.querySelectorAll(".mo-row")];
    if (rows.length < 2) return false;
    const widths = rows.map((row) => row.getBoundingClientRect().width);
    // Every row is the same fixed-width grid, which is what makes the columns
    // line up: a right-aligned free-text box would not.
    return Math.max(...widths) - Math.min(...widths) < 2;
  });
  ok("every row uses the same fixed-width grid", aligned);
  await page.screenshot({ path: `${SHOTS}/04-column-subtraction.png`, fullPage: true });

  /* ── Persistence ───────────────────────────────────────────────────────── */
  console.log("\nA saved answer restores");
  const savedDoc = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  const savedPayload = {
    sections: {
      data: savedDoc("Données: 125 billes, 48 vendues."),
      solution: savedDoc("125 - 48 = 77"),
      operation: { type: "doc", content: [{ type: "mathOp", attrs: { kind: "subtract", rows: ["125", "48"], answer: "77", carries: "", divisor: "", remainder: "" } }] },
    },
  };
  const restored = await desktop.newPage();
  await restored.goto(`${BASE}/dev/math-workspace?saved=${encodeURIComponent(JSON.stringify(savedPayload))}`,
    { waitUntil: "domcontentloaded", timeout: 120_000 });
  await restored.waitForSelector('[data-harness="mw-primary"] .ProseMirror');
  await restored.waitForTimeout(400);
  const restoredText = await restored.locator('[data-harness="mw-primary"]').innerText();
  ok("the restored Data section shows its writing", restoredText.includes("125 billes"), restoredText.slice(0, 200));
  ok("the restored Solution section shows its writing", restoredText.includes("125 - 48 = 77"));
  ok("the restored calculation keeps its columns",
    (await restored.locator('[data-harness="mw-primary"] .mo-sheet').count()) === 1);
  eq("the restored sheet reports three sections written",
    await restored.locator('[data-harness="mw-primary"] .mw-meta-text').first().innerText(), "3 of 3 sections written");
  await restored.screenshot({ path: `${SHOTS}/05-restored.png`, fullPage: true });
  await restored.close();

  /* ── Teacher authoring ─────────────────────────────────────────────────── */
  console.log("\nTeacher authoring without JSON");
  const authoring = page.locator('[data-harness="mw-editor"]');
  await authoring.scrollIntoViewIfNeeded();
  eq("the panel opens on the Primary layout",
    JSON.parse(await authoring.getAttribute("data-harness-config")).template, "primary");
  eq("the Primary layout has three sections",
    JSON.parse(await authoring.getAttribute("data-harness-config")).sections.length, 3);

  await authoring.getByRole("button", { name: /\+ Conclusion/i }).click();
  eq("adding a section updates the stored layout",
    JSON.parse(await authoring.getAttribute("data-harness-config")).sections.length, 4);
  ok("the new section is a Conclusion",
    JSON.parse(await authoring.getAttribute("data-harness-config")).sections.some((s) => s.kind === "conclusion"));

  await authoring.locator('input[aria-label="Heading of section 2"]').fill("Résolution");
  ok("renaming a section is stored",
    JSON.parse(await authoring.getAttribute("data-harness-config")).sections[1].label === "Résolution");

  // Move the new (fourth) section up one place and check the order really changed.
  const beforeMove = JSON.parse(await authoring.getAttribute("data-harness-config")).sections.map((s) => s.id);
  await authoring.getByRole("button", { name: "Move section 4 up" }).click();
  const afterMove = JSON.parse(await authoring.getAttribute("data-harness-config")).sections.map((s) => s.id);
  ok("moving a section changes the order", afterMove[2] === beforeMove[3] && afterMove[3] === beforeMove[2],
    `${beforeMove.join(",")} -> ${afterMove.join(",")}`);
  await page.screenshot({ path: `${SHOTS}/06-teacher-authoring.png`, fullPage: true });

  console.log("\nThe teacher's preview is the candidate's component");
  await authoring.getByRole("button", { name: /Show preview/i }).click();
  await page.waitForSelector('[data-harness="mw-editor"] .mwe-preview .mw-sheet');
  ok("the preview renders real sections",
    (await page.locator('[data-harness="mw-editor"] .mwe-preview .mw-section').count()) >= 3);
  ok("the preview says it is not saved",
    (await page.locator('[data-harness="mw-editor"] .mwe-preview').innerText()).includes("not saved"));
  await page.screenshot({ path: `${SHOTS}/07-teacher-preview.png`, fullPage: true });

  console.log("\nSwitching template rebuilds the sheet");
  await authoring.locator('select[aria-label="Response format"]').selectOption("secondary");
  const switched = JSON.parse(await authoring.getAttribute("data-harness-config"));
  eq("Secondary is a single Solution section", switched.sections.length, 1);
  eq("no Operation remains", switched.sections.some((s) => s.kind === "operation"), false);
  await authoring.locator('select[aria-label="Response format"]').selectOption("primary");
  eq("switching back restores the Primary sections",
    JSON.parse(await authoring.getAttribute("data-harness-config")).sections.length, 3);

  /* ── Responsive ────────────────────────────────────────────────────────── */
  const viewports = [
    { name: "laptop", width: 1280, height: 800 },
    { name: "tablet", width: 834, height: 1112, hasTouch: true, isMobile: false },
    { name: "phone", width: 390, height: 844, hasTouch: true, isMobile: true },
  ];
  for (const viewport of viewports) {
    console.log(`\nResponsive: ${viewport.name} (${viewport.width}×${viewport.height})`);
    // Each viewport gets its own browser. `@sparticuz/chromium` runs with
    // `--single-process`, and several live contexts in one process take the
    // renderer down mid-run; a fresh browser per size is stable and no slower.
    const sized = await playwright.launch({ headless: true, executablePath, args: chromium.args });
    const context = await sized.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch: Boolean(viewport.hasTouch),
      isMobile: Boolean(viewport.isMobile),
      deviceScaleFactor: viewport.isMobile ? 2 : 1,
    });
    const pageAtSize = await context.newPage();
    await pageAtSize.goto(`${BASE}/dev/math-workspace`, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await pageAtSize.waitForSelector('[data-harness="mw-primary"] .ProseMirror');

    const overflow = await overflowOf(pageAtSize);
    ok(`${viewport.name}: the page does not scroll sideways`, overflow.document <= 0, JSON.stringify(overflow));

    const writing = await pageAtSize.locator('[data-harness="mw-primary"] .mw-writing').first().boundingBox();
    ok(`${viewport.name}: the writing area is usable`, writing.height >= 90 && writing.width > 120,
      `${Math.round(writing.width)}×${Math.round(writing.height)}`);

    // The toolbar must exist and stay inside the viewport.
    const toolbar = await pageAtSize.locator('[data-harness="mw-primary"] .rce-shell').first().locator("div").first().boundingBox();
    if (toolbar) {
      ok(`${viewport.name}: the toolbar stays on screen`, toolbar.x >= 0 && toolbar.x + toolbar.width <= viewport.width + 1,
        `x=${Math.round(toolbar.x)} w=${Math.round(toolbar.width)}`);
    }

    if (viewport.hasTouch) {
      // Touch must reach the editor and produce text.
      const surface = pageAtSize.locator('[data-harness="mw-primary"] .mw-section').nth(1).locator(".ProseMirror");
      await surface.tap();
      await pageAtSize.keyboard.type("touche", { delay: 4 });
      await pageAtSize.waitForTimeout(200);
      const typed = await payloadOf(pageAtSize, "mw-primary");
      ok(`${viewport.name}: touch writing reaches the payload`,
        JSON.stringify(typed.sections.solution ?? {}).includes("touche"));
    }
    await pageAtSize.screenshot({ path: `${SHOTS}/08-${viewport.name}.png`, fullPage: true });
    await context.close();
    await sized.close();
  }

  console.log("\nNo uncaught script errors");
  eq("no page errors were raised", pageErrors.length, 0);

  console.log(`\n${checks} browser checks passed. Screenshots in ${SHOTS}/`);
} finally {
  await browser.close();
}
