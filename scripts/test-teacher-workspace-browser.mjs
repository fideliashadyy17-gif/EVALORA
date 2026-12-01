// ══════════════════════════════════════════════════════════════════════
// Teacher workspace — real Chromium, six viewports.
//
// Phase 1B's first change is the dashboard's "what needs you" queue. This suite
// measures the SHIPPING components (mounted by /dev/teacher-workspace with the
// same props the dashboard passes) for the things that actually break:
//
//   * horizontal page overflow at 1440/1280/1024/768/390/360;
//   * rows that are not links, or links that do not go to /dashboard/exams/<id>;
//   * text below WCAG 1.4.3 on the new surface;
//   * a keyboard order that cannot reach the queue;
//   * the empty state saying nothing useful;
//   * duplicate rows for one paper (a regression the unit suite also pins).
//
//   node scripts/test-teacher-workspace-browser.mjs
//
// Requires a production build on :3101 built with EVALORA_DEV_HARNESS=1.
import assert from "node:assert/strict";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/teacher-workspace";

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-360", width: 360, height: 740 },
];

let checks = 0;
const ok = (name, condition, detail = "") => {
  if (!condition) throw new Error(`FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });
// `@sparticuz/chromium` runs a single-process shell: a second `newPage()` kills
// the browser. One page is resized per viewport and reloaded between states.
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

/** Contrast of every text node, resolved by painting one pixel (oklch-safe). */
const CONTRAST = `(() => {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const parse = (css) => {
    if (!css || css === "transparent") return { r:0,g:0,b:0,a:0 };
    ctx.clearRect(0,0,1,1); ctx.fillStyle = "#000"; ctx.fillStyle = css; ctx.fillRect(0,0,1,1);
    const d = ctx.getImageData(0,0,1,1).data; return { r:d[0],g:d[1],b:d[2],a:d[3]/255 };
  };
  const lum = ({r,g,b}) => { const f=(v)=>{const s=v/255; return s<=0.03928?s/12.92:Math.pow((s+0.055)/1.055,2.4);}; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b); };
  const backdrop = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const st = getComputedStyle(n); const c = parse(st.backgroundColor);
      if (c && c.a > 0.85) return c;
      if (st.backgroundImage && st.backgroundImage !== "none") return null;
      n = n.parentElement;
    }
    return { r:255,g:255,b:255,a:1 };
  };
  const out = [];
  for (const el of document.querySelectorAll("[data-harness='teacher-workspace'] *, [data-harness='teacher-workspace-empty'] *")) {
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) continue;
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    const fg = parse(st.color); const bg = backdrop(el);
    if (!fg || !bg) continue;
    const l1 = lum(fg), l2 = lum(bg);
    const ratio = (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
    const px = parseFloat(st.fontSize); const bold = Number(st.fontWeight) >= 700;
    const needed = (px >= 24 || (bold && px >= 18.66)) ? 3 : 4.5;
    if (ratio < needed - 0.05) out.push({ text: el.textContent.trim().slice(0,40), ratio: Math.round(ratio*100)/100, needed, px: Math.round(px) });
  }
  return out;
})()`;

try {
  for (const vp of VIEWPORTS) {
    console.log(`\n${vp.name} (${vp.width}×${vp.height})`);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(`${BASE}/dev/teacher-workspace`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-harness='teacher-workspace']", { timeout: 30000 });

    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    ok(`${vp.name}: no horizontal page overflow`, overflowPx === 0, `${overflowPx}px`);

    // Every queue row must be a real anchor to a real exam route.
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll("[data-workspace-item]")].map((a) => ({
        tag: a.tagName,
        href: a.getAttribute("href"),
        kind: a.getAttribute("data-workspace-item"),
        text: a.textContent.trim().slice(0, 60),
        height: Math.round(a.getBoundingClientRect().height),
      })),
    );
    ok(`${vp.name}: the queue renders its rows`, rows.length === 3, `${rows.length} rows`);
    ok(`${vp.name}: every row is a link`, rows.every((r) => r.tag === "A"), rows.map((r) => r.tag).join(","));
    ok(
      `${vp.name}: every row links to a real examination route`,
      rows.every((r) => /^\/dashboard\/exams\/[0-9a-f-]{36}$/.test(r.href ?? "")),
      rows.map((r) => r.href).join(" "),
    );
    ok(`${vp.name}: no duplicate row for one paper`, new Set(rows.map((r) => `${r.href}:${r.kind}`)).size === rows.length);
    // A tappable row on a phone: 44px is Apple's minimum, 24px WCAG 2.2's.
    ok(`${vp.name}: rows are tappable`, rows.every((r) => r.height >= 44), `min ${Math.min(...rows.map((r) => r.height))}px`);

    const low = await page.evaluate(CONTRAST);
    ok(
      `${vp.name}: new surface meets WCAG 1.4.3`,
      low.length === 0,
      low.length ? low.map((l) => `${l.ratio}:1 ${l.px}px "${l.text}"`).join(" | ") : "0 findings",
    );

    await page.screenshot({ path: `${SHOTS}/workspace-${vp.name}.png`, fullPage: true });
  }

  // ── Keyboard reachability ───────────────────────────────────────────────
  console.log("\nkeyboard");
  {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/dev/teacher-workspace`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-harness='teacher-workspace']");
    const stops = [];
    for (let i = 0; i < 24; i += 1) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body) return null;
        const st = getComputedStyle(a);
        return {
          label: (a.getAttribute("aria-label") || a.textContent || a.tagName).trim().slice(0, 44),
          ring: (st.outlineStyle !== "none" && parseFloat(st.outlineWidth) > 0) || (st.boxShadow && st.boxShadow !== "none"),
          isRow: a.hasAttribute("data-workspace-item"),
          href: a.getAttribute("href"),
        };
      });
      if (!stop) break;
      stops.push(stop);
    }
    ok("the queue is reachable from the keyboard", stops.some((s) => s.isRow), `${stops.length} stops`);
    ok("every stop in the workspace paints a ring", stops.every((s) => s.ring), stops.filter((s) => !s.ring).map((s) => s.label).join(", "));
    const rowStops = stops.filter((s) => s.isRow);
    ok(
      "keyboard reaches each queue row individually",
      rowStops.length >= 3,
      rowStops.map((s) => s.href).join(" "),
    );
  }

  // ── The empty state ─────────────────────────────────────────────────────
  console.log("\nempty state");
  {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/dev/teacher-workspace?state=empty`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-harness='teacher-workspace-empty']");
    const text = await page.locator("[data-harness='teacher-workspace-empty']").innerText();
    ok("the empty state says nothing is waiting", /Nothing is waiting|Nothing needs you/.test(text), text.split("\n").filter(Boolean)[1] ?? "");
    // With nothing at all, the honest message is "nothing is waiting" plus what
    // will happen next. A draft left lying around IS a next step, and the unit
    // suite pins that wording; here there are no drafts, so the panel must not
    // invent a suggestion it does not have.
    ok("the empty state says what happens next", /next task appears here|draft/i.test(text), text.split("\n").filter(Boolean).at(-2) ?? "");
    // A queue with no rows must not also print the summary sentence above it.
    const sentences = await page.locator("[data-testid='workspace-queue-sentence']").count();
    ok("the empty state does not double up on prose", sentences === 0, `${sentences} summary line(s)`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    ok("the empty state does not overflow a phone", overflow === 0, `${overflow}px`);
    await page.screenshot({ path: `${SHOTS}/workspace-empty-390.png`, fullPage: true });
  }
} finally {
  await browser.close();
}
console.log(`\n${checks} teacher-workspace browser checks passed.`);
