// ══════════════════════════════════════════════════════════════════════
// Dedicated grading surface — real Chromium, six viewports.
//
// This suite measures the SHIPPING component (`GradingScriptView`), mounted by
// /dev/grading-script with the same props the route passes. It does not
// exercise authentication or the server action; it measures the things that
// actually break a marker's screen:
//
//   * horizontal overflow at 1440/1280/1024/768/390/360;
//   * a mark field the marker cannot reach or cannot type into;
//   * the wrong answer counted as owed (assess_parts is auto-scored);
//   * "next script" pointing nowhere, or back at the script just marked;
//   * the last script rendering an empty page instead of a finished message;
//   * contrast below WCAG 1.4.3 and a keyboard order that skips the fields.
//
//   node scripts/test-grading-script-browser.mjs
//
// Requires a production build on :3101 built with EVALORA_DEV_HARNESS=1.
import assert from "node:assert/strict";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/grading";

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
// `@sparticuz/chromium` is single-process: a second newPage() kills the browser.
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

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
  for (const el of document.querySelectorAll("[data-harness='grading-script'] *, [data-harness='grading-script-complete'] *")) {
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
    await page.goto(`${BASE}/dev/grading-script`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-harness='grading-script']", { timeout: 30000 });

    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    ok(`${vp.name}: no horizontal page overflow`, overflowPx === 0, `${overflowPx}px`);

    // Three answers on this script: one already marked, one auto-scored from its
    // typed parts, one still owed a first mark. Presenting the auto-scored one as
    // owed would send the marker to work the machine already did.
    const fields = await page.evaluate(() =>
      [...document.querySelectorAll("[data-harness='grading-script'] form input[name='points']")].map((el) => ({
        name: el.getAttribute("name"),
        max: el.getAttribute("max"),
        // 44 px is Apple's minimum target; WCAG 2.2 asks for 24.
        height: Math.round(el.getBoundingClientRect().height),
        width: Math.round(el.getBoundingClientRect().width),
        visible: el.getBoundingClientRect().width > 0,
      })),
    );
    ok(`${vp.name}: every answer on the script has a mark field`, fields.length === 3, `${fields.length} fields`);
    ok(`${vp.name}: mark fields are usable on this width`, fields.every((f) => f.height >= 24 && f.width >= 48), JSON.stringify(fields));

    const markers = await page.evaluate(() => {
      const text = document.querySelector("[data-harness='grading-script']").innerText;
      return {
        owed: /1 answer on this script needs a first mark/.test(text),
        summary: /3 answers across 3 scripts still need a first mark/.test(text),
        markedBadge: /Marked 5 \/ 6/.test(text),
        provisional: /Auto-scored 3 \/ 4/.test(text),
      };
    });
    ok(`${vp.name}: the owed count is exact`, markers.owed, String(markers.owed));
    ok(`${vp.name}: the queue summary is exact`, markers.summary, String(markers.summary));
    ok(`${vp.name}: a marked answer shows its mark`, markers.markedBadge);
    // assess_parts is auto-scored; presenting it as "needs a first mark" would
    // send a marker to work the machine already did.
    ok(`${vp.name}: an auto-scored answer is labelled as such, not as a human mark`, markers.provisional);

    const next = await page.evaluate(() => {
      const link = [...document.querySelectorAll("[data-harness='grading-script'] a")].find((a) =>
        /Next script/.test(a.textContent ?? ""),
      );
      return link ? { href: link.getAttribute("href"), height: Math.round(link.getBoundingClientRect().height) } : null;
    });
    ok(
      `${vp.name}: "next script" goes to the third script`,
      next?.href === "/dashboard/exams/exam-1/grade/attempt-3",
      next?.href ?? "missing",
    );
    ok(`${vp.name}: "next script" is a real tap target`, (next?.height ?? 0) >= 44, `${next?.height}px`);

    const save = await page.evaluate(() => {
      const button = [...document.querySelectorAll("[data-harness='grading-script'] button")].find((b) =>
        /Save mark/.test(b.textContent ?? ""),
      );
      return button ? Math.round(button.getBoundingClientRect().height) : 0;
    });
    ok(`${vp.name}: "save mark" is a real tap target`, save >= 44, `${save}px`);

    const back = await page.evaluate(() =>
      [...document.querySelectorAll("[data-harness='grading-script'] a")].some((a) =>
        /Back to the examination/.test(a.textContent ?? ""),
      ),
    );
    ok(`${vp.name}: the marker can get back to the examination`, back);

    const low = await page.evaluate(CONTRAST);
    ok(
      `${vp.name}: grading surface meets WCAG 1.4.3`,
      low.length === 0,
      low.length ? low.map((l) => `${l.ratio}:1 ${l.px}px "${l.text}"`).join(" | ") : "0 findings",
    );

    await page.screenshot({ path: `${SHOTS}/grading-${vp.name}.png`, fullPage: true });
  }

  // ── Keyboard: the mark field and the continue link are reachable ─────────
  console.log("\nkeyboard");
  {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/dev/grading-script`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-harness='grading-script']");
    const stops = [];
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body) return null;
        const st = getComputedStyle(a);
        return {
          tag: a.tagName,
          label: (a.getAttribute("aria-label") || a.textContent || a.getAttribute("name") || "").trim().slice(0, 44),
          ring: (st.outlineStyle !== "none" && parseFloat(st.outlineWidth) > 0) || (st.boxShadow && st.boxShadow !== "none"),
          type: a.getAttribute("name") ?? a.tagName,
        };
      });
      if (!stop) break;
      stops.push(stop);
    }
    ok("the mark field is in the keyboard order", stops.some((s) => s.type === "points"), `${stops.length} stops`);
    ok("the feedback field is in the keyboard order", stops.some((s) => s.type === "note"));
    ok("save is reachable from the keyboard", stops.some((s) => s.tag === "BUTTON"), stops.map((s) => s.label).join(" | "));
    ok("every stop paints a focus ring", stops.every((s) => s.ring), stops.filter((s) => !s.ring).map((s) => s.label).join(", "));
    // Typing must actually reach the field, not a read-only proxy.
    const typed = await page.evaluate(() => {
      const el = document.querySelector("[data-harness='grading-script'] input[name='points']");
      return el ? { readOnly: el.readOnly, disabled: el.disabled, step: el.getAttribute("step") } : null;
    });
    ok("the mark field accepts a half-point mark", typed?.step === "0.5", JSON.stringify(typed));
    ok("the mark field is editable", typed && !typed.readOnly && !typed.disabled);
  }

  // ── The last script says so, and does not render a dead "next" ──────────
  console.log("\nfinished queue");
  {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/dev/grading-script?state=done`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-harness='grading-script-complete']");
    const text = await page.locator("[data-harness='grading-script-complete']").innerText();
    ok("a fully marked queue says so", /Every script in this queue has been marked/.test(text), text.split("\n").filter(Boolean).slice(-3).join(" / "));
    const nextLink = await page.locator("[data-harness='grading-script-complete'] a", { hasText: "Next script" }).count();
    ok("it offers no dead next-script link", nextLink === 0, `${nextLink} link(s)`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    ok("the finished state does not overflow a phone", overflow === 0, `${overflow}px`);
    const low = await page.evaluate(CONTRAST);
    ok("the finished state meets WCAG 1.4.3", low.length === 0, low.map((l) => `${l.ratio}:1 "${l.text}"`).join(" | ") || "0 findings");
    await page.screenshot({ path: `${SHOTS}/grading-complete-390.png`, fullPage: true });
  }
} finally {
  await browser.close();
}
console.log(`\n${checks} grading-script browser checks passed.`);
