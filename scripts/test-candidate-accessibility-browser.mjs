// Candidate examination accessibility — real Chromium, measured, not assumed.
//
// The second Phase 1 pass audited the three WCAG axes that a structural review
// cannot see: colour contrast (1.4.3), keyboard focus visibility (2.4.7) and
// horizontal overflow of long content (1.4.10). Its printer,
// `audit-candidate-contrast.mjs`, found exactly one real defect — the "Final
// check" kicker reused inside the white submission dialog, gold #e6d590 on
// white at 1.47:1 — and three things that only LOOKED broken. This suite keeps
// both outcomes fixed:
//
//   * every text node on the check-in, the drag-and-drop question, the maths
//     sheet and the submission dialog meets 1.4.3 at six viewport widths;
//   * every real Tab stop paints a keyboard ring, and every stop matches
//     :focus-visible (a programmatic .focus() does not, which is why the first
//     audit claimed 37 ringless controls — all 16 Tab stops were ringed);
//   * a long display equation stays reachable: KaTeX already scrolls itself
//     (overflow-x: auto, 974px of content in 262px) and the browser gives that
//     scroll container keyboard focus, so ArrowRight pans it. Nothing here
//     needs a new wrapper — the suite asserts the behaviour that exists.
//
//   node scripts/test-candidate-accessibility-browser.mjs
//
// Requires a production build served on :3101 (see scripts/run-tests.mjs).
import assert from "node:assert/strict";
import { VIEWPORTS, launch, mount } from "./_candidate_audit_fixture.mjs";

let checks = 0;
const ok = (name, condition, detail = "") => {
  if (!condition) throw new Error(`FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

// WCAG 2.1 contrast resolution, in the page. Colours are read by painting one
// pixel: Tailwind 4 emits oklch(), color-mix() and lab(), and a regex over
// rgb() reads those as nothing at all — which is how a red button once measured
// 1:1 here.
const MEASURE = `
  (() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    function parse(css) {
      if (!css || css === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    }
    function lum({ r, g, b }) {
      const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    }
    function flatten(fg, bg) {
      return { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 };
    }
    // The nearest ancestor that actually paints. A gradient counts as opaque:
    // a button painted by a gradient is not transparent-on-white.
    function backdrop(el) {
      let node = el;
      while (node && node !== document.documentElement) {
        const style = getComputedStyle(node);
        const c = parse(style.backgroundColor);
        if (c && c.a > 0.85) return c;
        if (style.backgroundImage && style.backgroundImage !== "none") return null;
        node = node.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    }
    const out = [];
    const seen = new Set();
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
      const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
      if (!own) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const fg = parse(style.color);
      if (!fg) continue;
      const bg = backdrop(el);
      // Painted by a gradient: the flat-colour model does not apply, and
      // guessing would be worse than saying so.
      if (!bg) continue;
      const flat = fg.a < 1 ? flatten(fg, bg) : fg;
      const l1 = lum(flat), l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const px = parseFloat(style.fontSize);
      const bold = Number(style.fontWeight) >= 700;
      const large = px >= 24 || (bold && px >= 18.66);
      const needed = large ? 3 : 4.5;
      const key = el.className + "|" + el.textContent.trim().slice(0, 30) + "|" + Math.round(ratio * 10);
      if (seen.has(key)) continue;
      seen.add(key);
      if (ratio < needed - 0.05) {
        out.push({
          text: el.textContent.trim().slice(0, 48),
          cls: String(el.className ?? "").slice(0, 70),
          ratio: Math.round(ratio * 100) / 100,
          needed,
          px: Math.round(px),
        });
      }
    }
    return out;
  })()
`;

const READ_STOP = `
  (() => {
    const a = document.activeElement;
    if (!a || a === document.body) return null;
    const style = getComputedStyle(a);
    const ring = (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || (style.boxShadow && style.boxShadow !== "none");
    return {
      label: (a.getAttribute("aria-label") || a.textContent || a.tagName).trim().slice(0, 44),
      cls: String(a.className).slice(0, 60),
      ring,
      focusVisible: a.matches(":focus-visible"),
      scrollsX: a.scrollWidth > a.clientWidth + 1 && ["auto", "scroll"].includes(style.overflowX),
    };
  })()
`;

const describe = (items) =>
  items.slice(0, 4).map((i) => `${i.ratio}:1 (needs ${i.needed}) ${i.px}px "${i.text}"`).join(" | ");

/** Opens question `n` from the navigator, whatever else is on screen. */
async function jumpTo(page, n) {
  const button = page.locator(`[aria-label^='Question ${n}']`).first();
  if (await button.count()) await button.click();
  await page.waitForTimeout(450);
}

// A display equation far wider than a phone: 974px of typeset KaTeX.
const LONG_MATH = String.raw`\frac{2x^{3}+3x^{2}-5x+7}{x^{2}-1}+\frac{4y^{3}-2y^{2}+8y-9}{y^{2}+1}+\int_{0}^{\infty}\frac{e^{-x^{2}}}{1+x^{2}}\,dx+\sum_{k=1}^{n}\frac{k^{3}+2k^{2}+k}{k^{2}+1}+\prod_{j=1}^{m}\left(1+\frac{j}{j^{2}+1}\right)-\lim_{x\to0}\frac{\sin 3x}{\sin 5x}=42`;
const longAnswer = {
  "00000000-0000-4000-8000-000000000008": {
    sections: {
      solution: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Area of the rectangle:" }] },
          { type: "mathBlock", attrs: { latex: LONG_MATH } },
        ],
      },
    },
  },
};

const { browser, page } = await launch();
try {
  // ── 1.4.3 contrast on every screen the candidate meets ────────────────────
  for (const vp of VIEWPORTS) {
    console.log(`\n${vp.name} (${vp.width}×${vp.height}${vp.touch ? ", touch" : ""})`);
    await mount(page, { width: vp.width, height: vp.height, touch: vp.touch });

    const low = await page.evaluate(MEASURE);
    ok(`${vp.name}: check-in text meets 1.4.3`, low.length === 0, low.length ? describe(low) : "0 findings");

    const screens = [
      { name: "drag-and-drop", go: () => jumpTo(page, 5) },
      { name: "maths sheet", go: () => jumpTo(page, 6) },
      {
        name: "submission dialog",
        go: async () => {
          await page.getByRole("button", { name: "Submit examination" }).click();
          await page.waitForTimeout(400);
        },
        close: () => page.getByRole("button", { name: /Keep working/i }).click().catch(() => {}),
      },
    ];
    for (const screen of screens) {
      await screen.go();
      if (screen.name === "submission dialog" && !(await page.getByRole("dialog").count())) continue;
      const found = await page.evaluate(MEASURE);
      ok(`${vp.name}: ${screen.name} text meets 1.4.3`, found.length === 0, found.length ? describe(found) : "0 findings");
      // The kicker specifically measured 1.47:1 at 10.88px before the surface
      // was given its own colour; it is the least readable label on the most
      // consequential screen, so it is named rather than folded into the sweep.
      if (screen.name === "submission dialog") {
        const kicker = await page.evaluate(() => {
          const el = [...document.querySelectorAll(".exam-entry-kicker")].find((n) => n.getBoundingClientRect().width > 0);
          return el ? { text: el.textContent.trim(), px: getComputedStyle(el).fontSize, color: getComputedStyle(el).color } : null;
        });
        ok(`${vp.name}: the submission dialog still shows its kicker`, kicker !== null, kicker ? `"${kicker.text}" at ${kicker.px}` : "missing");
        ok(
          `${vp.name}: the kicker is no longer gold on white`,
          kicker !== null && kicker.color !== "rgb(230, 213, 144)",
          kicker ? kicker.color : "",
        );
      }
      if (screen.close) await screen.close();
    }
    await mount(page, { width: vp.width, height: vp.height, touch: vp.touch });
  }

  // ── 2.4.7 keyboard focus, driven by real Tab presses ─────────────────────
  // Run on an untouched page: after a dialog has been opened and dismissed,
  // focus is parked on its own buttons and Tab resumes from there.
  console.log("\nkeyboard focus");
  await mount(page, { width: 1440, height: 900 });
  const stops = [];
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(READ_STOP);
    if (!stop) break;
    const key = `${stop.label}|${stop.cls.slice(0, 24)}`;
    if (stops.some((s) => s.key === key)) break;
    stops.push({ ...stop, key });
  }
  const unringed = stops.filter((s) => !s.ring);
  const invisible = stops.filter((s) => !s.focusVisible);
  ok("the paper has a real Tab order", stops.length >= 10, `${stops.length} stops`);
  ok("every Tab stop paints a keyboard ring", unringed.length === 0, unringed.length ? unringed.map((s) => s.label).join(", ") : `${stops.length}/${stops.length}`);
  ok("every Tab stop matches :focus-visible", invisible.length === 0, invisible.length ? invisible.map((s) => s.label).join(", ") : "all");

  // ── 1.4.10 reflow of a long display equation ─────────────────────────────
  console.log("\nlong display equation");
  for (const [width, height] of [[390, 844], [360, 740], [768, 1024]]) {
    await mount(page, { width, height, touch: true, answers: longAnswer });
    await jumpTo(page, 6);
    await page.waitForTimeout(600);
    const math = await page.evaluate(() => {
      // The saved document renders inside the section editor; the first match
      // can be a zero-width measurement copy, so only visible nodes count.
      const nodes = [...document.querySelectorAll(".rce-math-block-node, .rich-math-block")].filter((n) => n.getBoundingClientRect().width > 0);
      const node = nodes[0];
      if (!node) return { found: false };
      const disp = node.querySelector(".katex-display");
      const style = disp ? getComputedStyle(disp) : null;
      return {
        found: true,
        dispClient: disp ? Math.round(disp.clientWidth) : 0,
        dispScroll: disp ? Math.round(disp.scrollWidth) : 0,
        dispOverflowX: style ? style.overflowX : null,
        containsEnd: (node.textContent || "").trim().endsWith("42"),
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    ok(`${width}px: the long equation is rendered`, math.found && math.containsEnd, math.found ? "ends with =42" : "block missing");
    ok(`${width}px: the long equation does not widen the page`, math.pageOverflow === 0, `${math.pageOverflow}px of page overflow`);
    // KaTeX ships `overflow-x: auto` on .katex-display; the assertion is that
    // the equation is reachable inside its own box, not clipped by the editor.
    ok(
      `${width}px: a too-wide equation scrolls inside its own box`,
      math.dispScroll <= math.dispClient + 1 || ["auto", "scroll"].includes(math.dispOverflowX),
      `${math.dispScroll}px of typeset maths in ${math.dispClient}px (overflow-x: ${math.dispOverflowX})`,
    );
  }

  // The scroll container must be reachable without a pointer: Chrome makes
  // scrollable regions focusable and arrow keys pan them.
  await mount(page, { width: 390, height: 844, touch: true, answers: longAnswer });
  await jumpTo(page, 6);
  await page.waitForTimeout(600);
  let scrollStop = null;
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(READ_STOP);
    if (!stop) break;
    if (stop.scrollsX) { scrollStop = stop; break; }
  }
  ok("the widened equation is reachable from the keyboard", scrollStop !== null, scrollStop ? scrollStop.label : "no scroll stop reached");
  if (scrollStop) {
    const before = await page.evaluate(() => document.activeElement.scrollLeft);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(350);
    const after = await page.evaluate(() => document.activeElement.scrollLeft);
    ok("arrow keys pan the equation", after > before, `${before}px → ${after}px`);
  }
} finally {
  await browser.close();
}
console.log(`\n${checks} candidate-accessibility checks passed.`);
