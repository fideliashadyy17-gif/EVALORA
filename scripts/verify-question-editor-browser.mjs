// Real-browser regression for the two Question Editor defects a teacher reported.
//
//   EVALORA_DEV_HARNESS=1 APP_URL=http://127.0.0.1:3102 \
//     node scripts/verify-question-editor-browser.mjs
//
// Both defects are pinned here, driven the way a teacher drives them, against a
// production build (`next build` + `next start`) in real Chromium. Nothing is
// asserted from source text alone — every check reads a measured box or a real
// keystroke result.
//
//   A. HORIZONTAL OVERFLOW. The Question Editor used to be 1323px wide at a
//      390px viewport, so the teacher had to scroll the PAGE sideways to reach
//      the end of their own sentence. The harness mounts the shipping
//      `QuestionForm` inside the shipping `DashboardChrome` (264px sidebar grid,
//      `xl:` two-column form), because a bare component cannot reproduce a
//      layout defect that is caused by the layout.
//
//   B. SYMBOL INSERTION POSITION. A slot is an <input>, so it cannot hold a
//      nested structure; the caret has to live in the model. Clicking a palette
//      key with the caret between two characters must insert there, not append
//      to the end of the formula, and must never touch the surrounding prose.
//
// The harness pages answer 404 unless EVALORA_DEV_HARNESS=1, and they are
// gated again on deployment, so this proves the real components without
// exposing a verification surface in production.

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const APP = process.env.APP_URL ?? "http://127.0.0.1:3102";
const SHOT_DIR = "artifacts/question-editor-audit";
mkdirSync(SHOT_DIR, { recursive: true });

const executablePath = await chromium.executablePath();
process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

let checks = 0;
const report = [];
const ok = (condition, message, detail) => {
  assert.ok(condition, `FAIL: ${message}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
  report.push(message);
  console.log(`  ✓ ${message}`);
};

const VIEWPORTS = [
  { width: 1440, height: 1000, label: "desktop-wide" },
  { width: 1280, height: 900, label: "laptop" },
  { width: 1024, height: 900, label: "small-laptop" },
  { width: 390, height: 844, label: "phone" },
];

/**
 * Everything about horizontal fit, measured from the real layout.
 *
 * `pageOverflow` is the number a teacher experiences: how far the page scrolls
 * sideways. `offenders` names elements whose right edge is past the viewport,
 * so a failure says WHAT overflowed instead of only that something did.
 */
const measure = (page) =>
  page.evaluate(() => {
    const doc = document.documentElement;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { width: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right) };
    };
    const offenders = [];
    document.querySelectorAll("main *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > doc.clientWidth + 1) {
        offenders.push({
          tag: el.tagName,
          className: String(el.className).slice(0, 60),
          right: Math.round(r.right),
        });
      }
    });
    const tiptap = document.querySelector(".rce-editor .tiptap");
    return {
      clientWidth: doc.clientWidth,
      scrollWidth: doc.scrollWidth,
      pageOverflow: doc.scrollWidth - doc.clientWidth,
      shell: box(document.querySelector(".rce-shell")),
      editor: box(document.querySelector(".rce-editor")),
      surface: box(tiptap),
      offenders: offenders.slice(0, 8),
    };
  });

/** Type a realistic multi-paragraph mathematics question. */
async function typeQuestion(page) {
  await page.click(".rce-editor .tiptap");
  const paragraphs = [
    "A particle moves along a straight line. Its velocity, in metres per second, is given by v(t) = 3t squared minus 12t plus 9 for t greater than or equal to zero.",
    "Find the displacement between t = 0 and t = 4 seconds, and hence determine the total distance travelled during the same interval.",
    "State whether the particle comes to rest, and if so at what time.",
  ];
  for (let i = 0; i < paragraphs.length; i += 1) {
    if (i > 0) await page.keyboard.press("Enter");
    await page.keyboard.type(paragraphs[i]);
  }
  // An unbroken run is the worst case for wrapping: a pasted coefficient or a
  // URL has no spaces to break on.
  await page.keyboard.press("Enter");
  await page.keyboard.type("Coefficient of the leading term: 1234567890123456789012345678901234567890.");
}

/** Open the Insert menu and add a ProseMirror table with many columns. */
async function insertWideTable(page) {
  await page.click(".rce-editor .tiptap");
  await page.keyboard.press("Enter");
  await page.locator('.rce-shell button[aria-label="Insert"]').first().click();
  await page.locator('.rce-shell button:has-text("Table")').first().click();
  await page.waitForTimeout(400);
  // The "Col +" control is in the table bubble menu, which only exists while
  // the caret is inside a cell.
  await page.locator(".rce-editor .tiptap table td").first().click();
  await page.waitForTimeout(400);
  for (let i = 0; i < 7; i += 1) {
    const addCol = page.locator('.rce-shell button:has-text("Col +")').first();
    // eslint-disable-next-line no-await-in-loop
    if (!(await addCol.isVisible().catch(() => false))) break;
    // eslint-disable-next-line no-await-in-loop
    await addCol.click();
    // eslint-disable-next-line no-await-in-loop
    await page.waitForTimeout(120);
  }
}

/**
 * One browser for the whole run, a fresh CONTEXT per viewport.
 *
 * The @sparticuz build runs `--single-process`, so `context.close()` takes the
 * whole browser down with it (the next `newPage` then fails with "Target page,
 * context or browser has been closed"). Contexts are therefore created and
 * left to be collected, and the browser is closed once in `finally`. Launch is
 * also retried: this build segfaults at startup occasionally, and that is a
 * property of the headless sandbox, not of the application under test.
 */
const browser = await (async () => {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await playwright.launch({ headless: true, executablePath, args: chromium.args });
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error("unreachable");
})();

async function withPage(width, height, fn) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  return fn(page);
}

try {
  /* ══════════════════════════════════════════════════════════════════════
   * A. The writing area fits the viewport at every width
   * ══════════════════════════════════════════════════════════════════════ */
  for (const vp of VIEWPORTS) {
    await withPage(vp.width, vp.height, async (page) => {
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(String(error)));

    await page.goto(`${APP}/dev/question-form`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".rce-editor .tiptap", { timeout: 30_000 });

    const empty = await measure(page);
    ok(
      empty.pageOverflow <= 0,
      `${vp.label}: the empty Question Editor does not overflow the page (${empty.pageOverflow}px)`,
      JSON.stringify(empty.offenders),
    );

    await typeQuestion(page);
    const typed = await measure(page);
    ok(
      typed.pageOverflow <= 0,
      `${vp.label}: a long three-paragraph question does not overflow the page (${typed.pageOverflow}px)`,
      JSON.stringify(typed.offenders),
    );
    ok(
      typed.surface.width <= vp.width && typed.surface.right <= vp.width + 1,
      `${vp.label}: the writing surface (${typed.surface.width}px) fits inside the ${vp.width}px viewport`,
    );
    // The surface must still be a real writing area, not a collapsed sliver.
    ok(typed.surface.width >= 240, `${vp.label}: the writing surface is still comfortable (${typed.surface.width}px wide)`);
    // Text wraps: three paragraphs plus a long token must produce more than
    // three rendered lines at every width, i.e. nothing is laid out on one
    // unwrapped line that would need a sideways scroll.
    const height = await page.evaluate(() => Math.round(document.querySelector(".rce-editor .tiptap").getBoundingClientRect().height));
    ok(height > 120, `${vp.label}: the surface grows with the document instead of clipping it (${height}px tall)`);

    await page.screenshot({ path: `${SHOT_DIR}/fit-${vp.label}-${vp.width}.png`, fullPage: true });
    ok(pageErrors.length === 0, `${vp.label}: no runtime errors while typing (${pageErrors.slice(0, 2).join(" | ")})`);
    });
  }

  /* A wide table scrolls INSIDE the writing area, not the page. */
  for (const vp of [VIEWPORTS[1], VIEWPORTS[3]]) {
    await withPage(vp.width, vp.height, async (page) => {
    await page.goto(`${APP}/dev/question-form`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".rce-editor .tiptap", { timeout: 30_000 });
    await insertWideTable(page);

    const table = await page.evaluate(() => {
      const el = document.querySelector(".rce-editor .tiptap table");
      if (!el) return null;
      const wrapper = el.closest(".tableWrapper");
      return {
        width: Math.round(el.getBoundingClientRect().width),
        right: Math.round(el.getBoundingClientRect().right),
        wrapperScrollable: wrapper ? wrapper.scrollWidth > wrapper.clientWidth : false,
        columns: el.querySelectorAll("tr:first-child th, tr:first-child td").length,
      };
    });
    const after = await measure(page);
    ok(table !== null, `${vp.label}: the table was inserted (${table ? table.columns : 0} columns)`);
    ok(
      after.pageOverflow <= 0,
      `${vp.label}: a ${table.columns}-column table does not make the PAGE scroll (${after.pageOverflow}px)`,
      JSON.stringify(after.offenders),
    );
    ok(
      table.wrapperScrollable || table.width <= after.surface.width + 1,
      `${vp.label}: the wide table is contained — it either fits or scrolls inside its own wrapper`,
    );
    await page.screenshot({ path: `${SHOT_DIR}/table-contained-${vp.width}.png`, fullPage: true });
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
   * B. A palette key inserts at the caret, in the right editor
   * ══════════════════════════════════════════════════════════════════════ */
  await withPage(1440, 1000, async (page) => {
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(String(error)));
    await page.goto(`${APP}/dev/question-form`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".rce-editor .tiptap", { timeout: 30_000 });

    // --- The prose must never be touched by a palette click -----------------
    await page.click(".rce-editor .tiptap");
    const prose = "Evaluate the expression below and state your answer to two decimal places.";
    await page.keyboard.type(prose);

    await page.locator('.rce-shell button[title="Insert a mathematical equation at the cursor"]').first().click();
    await page.waitForSelector('.rce-shell [data-testid="math-canvas"]');

    // --- Insert a bracket pair, type into its slot --------------------------
    await page.locator('.rce-shell [data-math-key="paren"]').first().click();
    await page.waitForTimeout(150);
    const slot = page.locator('.rce-shell [data-math-slot]').first();
    await slot.fill("abcd");
    await page.waitForTimeout(120);

    const latexOf = () =>
      page.evaluate(() => document.querySelector('.rce-shell [data-testid="math-preview"] .rich-math-block')?.getAttribute("data-latex") ?? "");
    const valueOf = () =>
      page.evaluate(() => document.querySelector('.rce-shell [data-math-slot]')?.value ?? "");
    const proseOf = () => page.evaluate(() => document.querySelector(".rce-editor .tiptap")?.innerText?.replace(/\s+/g, " ").trim() ?? "");

    ok((await latexOf()) === "\\left(abcd\\right)", `the bracket pair serialises before any insertion (${await latexOf()})`);

    // --- Put the caret strictly BETWEEN b and c, then click x² -------------
    await slot.evaluate((el) => {
      el.focus();
      el.setSelectionRange(2, 2);
      el.dispatchEvent(new Event("select", { bubbles: true }));
    });
    await page.waitForTimeout(120);
    await page.locator('.rce-shell [data-math-key="power"]').first().click();
    await page.waitForTimeout(200);

    ok(
      (await valueOf()) === "abx^{\\square}cd",
      `x² is inserted AT the caret between b and c, not appended (${await valueOf()})`,
    );
    ok(
      (await latexOf()).includes("abx^{\\square}cd"),
      `the stored LaTeX contains the structure where the author was typing (${await latexOf()})`,
    );
    ok((await proseOf()).startsWith(prose), "the surrounding question text is untouched by the palette click");
    ok((await proseOf()).length < prose.length + 40, "no formula was written into the question prose");

    // --- Focus and caret survive the insertion -----------------------------
    const afterInsert = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        tag: el?.tagName,
        isSlot: el?.hasAttribute?.("data-math-slot") ?? false,
        caret: typeof el?.selectionStart === "number" ? el.selectionStart : null,
      };
    });
    ok(afterInsert.isSlot, "the caret is still inside the slot the author was typing in");
    ok(afterInsert.caret === 2 + "x^{\\square}".length, `the caret sits after the inserted structure (${afterInsert.caret})`);

    // --- A selection is replaced, not appended -----------------------------
    await slot.evaluate((el) => {
      el.focus();
      el.setSelectionRange(0, 2);
    });
    await page.waitForTimeout(100);
    const replacementKey = await page.evaluate(() => {
      const key = document.querySelector('.rce-shell [data-math-key]');
      return key ? { id: key.getAttribute("data-math-key"), label: key.getAttribute("aria-label") } : null;
    });
    await page.locator(`.rce-shell [data-math-key="${replacementKey.id}"]`).first().click();
    await page.waitForTimeout(250);
    const replacedValue = await valueOf();
    ok(
      replacedValue.length > 0 && !replacedValue.startsWith("ab"),
      `clicking "${replacementKey.label}" over a selection replaces it rather than appending (${replacedValue})`,
    );
    // Exactly the selected characters go: `ab` is replaced, the rest of the
    // expression (`x^{□}cd`) is preserved in place.
    ok(replacedValue.endsWith("x^{\\square}cd"), `the unselected part of the expression is preserved (${replacedValue})`);
    ok(!replacedValue.includes("abx"), "the replaced characters are gone, not duplicated");

    await page.screenshot({ path: `${SHOT_DIR}/insertion-at-caret.png`, fullPage: true });

    // --- The unfinished insertion is refused, and says why -----------------
    // Two controls read "Insert" (the toolbar menu and the equation panel's
    // commit). The panel's is the one with a `title`, and it is the one that
    // must refuse an unfinished formula.
    const blocked = await page.evaluate(() => {
      const button = [...document.querySelectorAll(".rce-shell button")].filter((b) => {
        const text = b.textContent?.trim() ?? "";
        const title = b.getAttribute("title");
        // The toolbar's trigger is titled exactly "Insert"; the panel's commit
        // control is titled with whatever is blocking it.
        return /^(Insert|Apply)$/.test(text) && title && title !== "Insert";
      })[0];
      return { disabled: button?.disabled ?? null, title: button?.getAttribute("title") ?? null };
    });
    ok(blocked.disabled === true, "an equation with an empty embedded structure cannot be inserted");
    ok(/empty part/i.test(blocked.title ?? ""), `the reason is stated on the control (${blocked.title})`);

    // --- Finish it, insert it, and confirm the document is coherent --------
    await slot.fill("2");
    await page.waitForTimeout(150);
    const insertButton = page.locator('.rce-shell button[title="Insert this equation"]').first();
    await insertButton.click();
    await page.waitForTimeout(300);

    const docState = await page.evaluate(() => {
      const tiptap = document.querySelector(".rce-editor .tiptap");
      const mathNodes = tiptap?.querySelectorAll("[data-latex]") ?? [];
      return {
        mathNodeCount: mathNodes.length,
        latexes: [...mathNodes].map((n) => n.getAttribute("data-latex")),
        text: tiptap?.innerText?.replace(/\s+/g, " ").trim() ?? "",
      };
    });
    ok(docState.mathNodeCount === 1, `exactly one equation node was committed (${docState.mathNodeCount})`);
    ok(docState.latexes[0] === "\\left(2\\right)", `the committed node stores the finished formula (${docState.latexes[0]})`);
    ok(docState.text.includes("Evaluate the expression below"), "the question prose survives committing the equation");

    await page.screenshot({ path: `${SHOT_DIR}/equation-committed.png`, fullPage: true });

    /* --- Multiple editors on one page: the palette targets the ACTIVE one -- */
    await page.locator('.rce-shell button[title="Insert a mathematical equation at the cursor"]').nth(1).click();
    await page.waitForTimeout(300);
    const secondPalette = page.locator('.rce-shell [data-testid="math-canvas"]').nth(1);
    ok(await secondPalette.isVisible(), "a second editor instance exposes its own canvas");

    const slotCounts = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.rce-shell [data-testid="math-canvas"]')].map(
          (c) => c.querySelectorAll("[data-math-slot]").length,
        ),
      );
    const beforeSecond = await slotCounts();
    await page.locator('.rce-shell [data-math-key="frac"]').nth(1).click();
    await page.waitForTimeout(300);
    const afterSecond = await slotCounts();
    // The click must add two slots to the SECOND editor and none to the first.
    // Before the fix a palette key resolved an arbitrary target, which is how a
    // teacher's symbol ended up in a different box.
    ok(
      afterSecond[1] - beforeSecond[1] === 2,
      `the fraction added its two slots to the second editor (${beforeSecond[1]} → ${afterSecond[1]})`,
    );
    ok(
      afterSecond[0] === beforeSecond[0],
      `the first editor's canvas is untouched by the second editor (${beforeSecond[0]} → ${afterSecond[0]})`,
    );

    ok(pageErrors.length === 0, `no runtime errors during insertion (${pageErrors.slice(0, 2).join(" | ")})`);
  });

  /* ══════════════════════════════════════════════════════════════════════
   * D. No palette key draws a KaTeX error in the editor
   *
   * The visual editor draws a structure's fixed glyphs as separate KaTeX
   * fragments, so a fragment that is only valid as part of the whole formula —
   * `\left(` with no `\right)`, or the `}{` between a fraction's slots — used
   * to appear as red parse-error text next to a perfectly good slot. That is a
   * cosmetic defect with a real cost: it tells a mathematics teacher the tool is
   * broken while they are midway through writing a question.
   * ══════════════════════════════════════════════════════════════════════ */
  await withPage(1440, 1200, async (page) => {
    await page.goto(`${APP}/dev/math-authoring`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="math-input-editor"]', { timeout: 30_000 });

    // Sweep category by category: a key only exists in the DOM while its own
    // category is the selected one, so enumeration and clicking have to happen
    // with that tab active.
    const sweep = await page.evaluate(async () => {
      const tick = () => new Promise((resolve) => setTimeout(resolve, 40));
      const clearAll = () => {
        for (const remove of [...document.querySelectorAll('.math-input [aria-label^="Remove "]')]) remove.click();
      };
      const groups = [...document.querySelectorAll('.math-input [role="tablist"][aria-label="Formula groups"] button[role="tab"]')];
      let checked = 0;
      const failures = [];
      for (const group of groups) {
        group.click();
        await tick();
        const cats = [...document.querySelectorAll('.math-input [role="tablist"][aria-label="Formula categories"] button[role="tab"]')];
        for (const cat of cats) {
          cat.click();
          await tick();
          const ids = [...document.querySelectorAll(".math-input [data-math-key]")].map((k) => k.getAttribute("data-math-key"));
          for (const id of ids) {
            const button = document.querySelector(`.math-input [data-math-key="${id}"]`);
            if (!button) continue;
            button.click();
            await tick();
            const canvas = document.querySelector('[data-testid="math-canvas"]');
            const errors = canvas ? [...canvas.querySelectorAll(".katex-error")] : [];
            checked += 1;
            if (errors.length) failures.push({ key: id, text: errors.map((e) => e.textContent?.slice(0, 30)).join(" | ") });
            clearAll();
            await tick();
          }
        }
      }
      return { checked, failures };
    });

    ok(sweep.checked >= 150, `every key on the real keypad was exercised (${sweep.checked})`);
    ok(
      sweep.failures.length === 0,
      "no palette key renders a KaTeX error inside the editor",
      sweep.failures.slice(0, 6).map((f) => `${f.key}: ${f.text}`).join(" ; "),
    );
    await page.screenshot({ path: `${SHOT_DIR}/no-katex-errors.png`, fullPage: true });
  });

  /* ══════════════════════════════════════════════════════════════════════
   * C. Save, reopen, and edit
   * ══════════════════════════════════════════════════════════════════════ */
  await withPage(1440, 1000, async (page) => {
    await page.goto(`${APP}/dev/question-editor`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".rce-editor .tiptap", { timeout: 30_000 });

    await page.click(".rce-editor .tiptap");
    await page.keyboard.type("Solve for x, showing your method.");
    await page.locator('.rce-shell button:has-text("Equation")').first().click();
    await page.waitForSelector('.rce-shell [data-testid="math-canvas"]');
    await page.locator('.rce-shell [data-math-key="frac"]').first().click();
    await page.waitForTimeout(150);
    const slots = page.locator('.rce-shell [data-math-slot]');
    await slots.nth(0).fill("x+1");
    await slots.nth(1).fill("2");
    await page.waitForTimeout(150);
    await page.locator('.rce-shell button:has-text("Insert")').last().click();
    await page.waitForTimeout(300);

    const saved = await page.evaluate(() =>
      [...document.querySelectorAll(".rce-editor .tiptap [data-latex]")].map((n) => n.getAttribute("data-latex")),
    );
    ok(saved.length === 1 && saved[0] === "\\frac{x+1}{2}", `the saved question stores \\frac{x+1}{2} — got ${JSON.stringify(saved)}`);

    // Reopen the committed equation through its edit affordance.
    await page.locator(".rce-editor .tiptap [data-latex]").first().click();
    await page.waitForTimeout(200);
    const editButton = page.locator('.rce-shell button:has-text("✎ Edit")').first();
    if (await editButton.isVisible().catch(() => false)) await editButton.click();
    else await page.locator(".rce-editor .tiptap [data-latex]").first().dblclick();
    await page.waitForTimeout(300);

    const reopened = await page.evaluate(() => ({
      slots: [...document.querySelectorAll('.rce-shell [data-math-slot]')].map((s) => s.value),
      latex: document.querySelector('.rce-shell [data-testid="math-preview"] .rich-math-block')?.getAttribute("data-latex"),
    }));
    ok(reopened.slots.length === 2, `the saved fraction reopens with 2 editable slots (${reopened.slots.length})`);
    ok(reopened.slots[0] === "x+1", `the numerator reopens with its value (${reopened.slots[0]})`);
    ok(reopened.latex === "\\frac{x+1}{2}", `the reopened formula is byte-identical to what was stored (${reopened.latex})`);

    await page.screenshot({ path: `${SHOT_DIR}/reopened-fraction.png`, fullPage: true });
  });

  writeFileSync(`${SHOT_DIR}/report.json`, JSON.stringify({ checks, passed: report }, null, 2));
  console.log(`\n${checks} question-editor browser checks passed.`);
} finally {
  await browser.close();
}
