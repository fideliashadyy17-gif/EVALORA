// Contrast, focus visibility and motion — the accessibility axes the first
// Phase 1 pass asserted structurally but never measured.
//
// This is an AUDIT script: it prints what it finds so a fix can target the real
// offender. It is not in `run-tests.mjs`; `test-candidate-accessibility-browser.mjs`
// holds the assertions once the numbers are expected.
//
//   node scripts/audit-candidate-contrast.mjs
import { VIEWPORTS, launch, mount } from "./_candidate_audit_fixture.mjs";

/** WCAG 2.1 relative luminance and contrast ratio, computed in the page. */
const MEASURE = `
  (() => {
    // Resolved by painting one pixel: Tailwind 4 emits oklch(), color-mix and
    // lab(), which a regex over rgb() reads as nothing at all. Reading "no
    // background" from a real oklch background is how this audit first reported
    // the red Submit button as white-on-white at 1:1.
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    function parse(css) {
      if (!css || css === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      return { r: data[0], g: data[1], b: data[2], a: data[3] / 255 };
    }
    function lum({ r, g, b }) {
      const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    }
    // Composite a translucent colour over its visible backdrop.
    function flatten(fg, bg) {
      const a = fg.a;
      return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
    }
    // The nearest ancestor that actually PAINTS a background. A solid
    // background-COLOR wins; a gradient/image background counts as opaque too,
    // because a button painted by a gradient is not "transparent on white".
    // Without the gradient arm the audit reported the red Submit button as
    // white-on-white at 1:1 — a false positive that would have discredited the
    // whole measurement.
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
      // Only elements that actually paint text of their own.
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
      // WCAG 1.4.3: 3:1 for large text (>=24px, or >=18.66px bold), else 4.5:1.
      const large = px >= 24 || (bold && px >= 18.66);
      const needed = large ? 3 : 4.5;
      const key = el.className + "|" + el.textContent.trim().slice(0, 30) + "|" + Math.round(ratio * 10);
      if (seen.has(key)) continue;
      seen.add(key);
      if (ratio < needed - 0.05) {
        out.push({
          text: el.textContent.trim().slice(0, 48),
          cls: String(el.className ?? "").slice(0, 70),
          tag: el.tagName.toLowerCase(),
          ratio: Math.round(ratio * 100) / 100,
          needed,
          px: Math.round(px),
          color: style.color,
          bg: \`rgb(\${Math.round(bg.r)}, \${Math.round(bg.g)}, \${Math.round(bg.b)})\`,
        });
      }
    }
    return out;
  })()
`;

// A focus ring only exists for real keyboard navigation. `el.focus()` does not
// match `:focus-visible`, so the first version of this probe reported 37 controls
// as "no indicator" when all 16 actual Tab stops were ringed. The probe now
// presses Tab, which is the only thing a candidate can do.
const READ_STOP = `
  (() => {
    const a = document.activeElement;
    if (!a || a === document.body) return null;
    const style = getComputedStyle(a);
    const ring = (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || (style.boxShadow && style.boxShadow !== "none");
    return {
      label: (a.getAttribute("aria-label") || a.textContent || a.tagName).trim().slice(0, 44),
      cls: String(a.className).slice(0, 60),
      tag: a.tagName.toLowerCase(),
      ring,
      focusVisible: a.matches(":focus-visible"),
      outline: style.outlineStyle + " " + style.outlineWidth,
      scrollsX: a.scrollWidth > a.clientWidth + 1 && ["auto", "scroll"].includes(style.overflowX),
    };
  })()
`;

/** Walks the real Tab order and returns every stop with its ring state. */
async function tabWalk(page, steps = 40) {
  const stops = [];
  for (let i = 0; i < steps; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(READ_STOP);
    if (!stop) break;
    const key = `${stop.tag}|${stop.label}|${stop.cls.slice(0, 24)}`;
    if (stops.some((s) => s.key === key && !stop.scrollsX)) break;
    stops.push({ ...stop, key });
  }
  return stops;
}

/** Opens question `n` from the navigator, whatever else is on screen. */
async function jumpTo(page, n) {
  const button = page.locator(`[aria-label^='Question ${n}']`).first();
  if (await button.count()) await button.click();
  await page.waitForTimeout(450);
}

const { browser, page } = await launch();
let total = 0;
let focusStops = 0;
let focusUnringed = 0;
try {
  for (const vp of VIEWPORTS) {
    await mount(page, { width: vp.width, height: vp.height, touch: vp.touch });
    // The keyboard walk runs first, on an untouched page: once a dialog has been
    // opened and dismissed, focus is parked on its own buttons and Tab resumes
    // from there instead of from the top of the document.
    if (vp.name === "desktop-1440") {
      const stops = await tabWalk(page);
      const unringed = stops.filter((s) => !s.ring);
      const notFocusVisible = stops.filter((s) => !s.focusVisible);
      console.log(`  keyboard: ${stops.length} Tab stop(s), ${unringed.length} without a ring, ${notFocusVisible.length} not :focus-visible`);
      for (const item of unringed.slice(0, 8)) console.log(`   "${item.label}" .${item.cls.split(" ")[0]} ${item.outline}`);
      focusStops = stops.length;
      focusUnringed = unringed.length;
      const scrollers = stops.filter((s) => s.scrollsX);
      console.log(`  keyboard: ${scrollers.length} stop(s) is a horizontal scroll container`);
      // Tabbing leaves the page scrolled and a ring painted; reload for a clean
      // colour measurement.
      await mount(page, { width: vp.width, height: vp.height, touch: vp.touch });
    }
    const low = await page.evaluate(MEASURE);
    console.log(`\n${vp.name} — ${low.length} text node(s) under WCAG 1.4.3`);
    for (const item of low) {
      console.log(`   ${item.ratio}:1 (needs ${item.needed}) ${item.px}px .${item.cls.split(" ")[0]} — "${item.text}" ${item.color} on ${item.bg}`);
      total += 1;
    }
    // The first question is a single-choice card; the paper has five other
    // surfaces with their own palettes (the drag-and-drop zones, the composition
    // sheet, the tools disclosure and the submission dialog). Each is measured,
    // because a contrast bug lives in ONE component, not in the page average.
    const screens = [
      { name: "drag-and-drop", go: async () => { await jumpTo(page, 5); } },
      { name: "math sheet", go: async () => { await jumpTo(page, 6); } },
      { name: "submit dialog", go: async () => { await page.getByRole("button", { name: "Submit examination" }).click(); await page.waitForTimeout(400); } },
    ];
    for (const screen of screens) {
      await screen.go();
      if (screen.name === "submit dialog" && !(await page.getByRole("dialog").count())) continue;
      const low2 = await page.evaluate(MEASURE);
      console.log(`  ${screen.name}: ${low2.length} under 1.4.3`);
      for (const item of low2) {
        console.log(`   ${item.ratio}:1 (needs ${item.needed}) ${item.px}px .${item.cls.split(" ")[0]} — "${item.text}"`);
        total += 1;
      }
      if (screen.name === "submit dialog") await page.getByRole("button", { name: /Keep working/i }).click().catch(() => {});
    }

  }
} finally {
  await browser.close();
}
console.log(`\n${total} contrast finding(s).`);
console.log(`${focusStops - focusUnringed}/${focusStops} Tab stop(s) show a visible keyboard ring.`);
if (total > 0 || focusUnringed > 0) process.exitCode = 1;
