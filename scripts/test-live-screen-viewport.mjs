/**
 * Mission 6 · Test group C — Live Screen no-scroll viewport layout.
 *
 * The sandbox has no browser binary, so this suite does NOT claim a rendered
 * measurement. It provides two things that ARE automatable here:
 *   1. Source contracts: the viewport-locked shell, the flex budget
 *      (question card flexes, options strip never shrinks), adaptive clamp
 *      typography, proportional media, 3-column grid for 5+ options,
 *      fullscreen adaptation via dynamic viewport units, math pipeline kept.
 *   2. An analytic height budget computed from the class constraints for
 *      1920×1080, 1600×900, 1366×768 and 1280×720 with short/long prompts,
 *      images and 2..6 options — asserting the fixed chrome + options leave
 *      a viable question area at every size.
 * Real browser rendering must still be verified visually before release
 * (documented in the mission report as blocked in this environment).
 *
 * Run: node scripts/test-live-screen-viewport.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let passed = 0;
const ok = (name, condition) => {
  if (!condition) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};

const src = readFileSync("src/app/live/[liveId]/screen/PublicScreenClient.tsx", "utf8");

/* ── 1. Viewport-locked shell (normal + fullscreen) ───────────────────── */
ok("shell is viewport-locked with dynamic viewport units (adapts to fullscreen)", src.includes("h-screen h-dvh") || src.includes("h-dvh h-screen"));
ok("shell clips overflow (page can never scroll)", /h-screen h-dvh flex-col overflow-hidden/.test(src));
ok("main reserves no-growth space during an active question", src.includes('"overflow-hidden"') && src.includes('"overflow-y-auto"'));
ok(
  "question phases flip main to overflow-hidden, others may scroll inside",
  src.includes("const questionOnScreen") &&
    src.includes('["question", "time_expired", "answer_reveal"].includes(data.phase)') &&
    src.includes('"overflow-hidden"') &&
    src.includes('"overflow-y-auto"'),
);
ok("main participates in the flex budget (min-h-0 flex-1)", /<main[\s\S]{0,220}min-h-0 flex-1/.test(src));
ok("fullscreen button still present (existing feature preserved)", src.includes("requestFullscreen") || src.includes("enablePresentation"));

/* ── 2. QuestionPresentation flex budget ──────────────────────────────── */
const qpStart = src.indexOf("function QuestionPresentation");
const qpEnd = src.indexOf("function PublicList");
const qp = src.slice(qpStart, qpEnd);
assert.ok(qpStart > 0 && qpEnd > qpStart, "QuestionPresentation located");

ok("question area is a flex column that fills leftover height", /flex min-h-0 w-full max-w-\[1500px\] flex-1 flex-col/.test(qp));
ok("header row never shrinks (countdown always visible)", qp.includes('mb-3 flex shrink-0 items-center justify-between'));
ok("countdown ring is compact (h-20/h-24, was h-32)", qp.includes("h-20 w-20 shrink-0 sm:h-24 sm:w-24"));
ok("question card flexes to the remaining space", /flex min-h-0 flex-1 flex-col overflow-hidden rounded-\[1\.6rem\]/.test(qp));
ok("only the card interior can scroll as a last resort (options stay fixed)", qp.includes('className="min-h-0 flex-1 overflow-y-auto scroll-smooth"'));
ok("prompt uses adaptive clamp typography (projection sizes)", qp.includes("text-[clamp(1.45rem,2.6vw,3.1rem)]"));
ok("prompt keeps the display font (math stays legible)", qp.includes("font-display font-semibold leading-[1.15]"));
ok("images scale proportionally, never distorted", qp.includes("object-contain") && qp.includes("max-h-[20vh] w-auto max-w-full"));
ok("video constrained proportionally", qp.includes("max-h-[26vh] w-full rounded-2xl"));
ok("options section is shrink-0 (never squeezed off-screen)", /grid shrink-0 gap-2\.5/.test(qp));
ok("5+ options switch to a 3-column grid (fewer rows)", qp.includes('manyOptions ? "md:grid-cols-3" : "md:grid-cols-2"'));
ok("option tiles have no fixed min-height (they adapt)", !qp.includes("min-h-28") && qp.includes("flex min-h-0 items-center gap-3"));
ok("option text uses adaptive clamp typography", qp.includes("text-[clamp(1.05rem,1.5vw,1.5rem)]"));
ok("expired banner is compact and shrink-0", qp.includes("mt-2 shrink-0 rounded-xl bg-red-500/20"));
ok("explanation is height-capped and shrink-0", qp.includes("mt-3 max-h-[10vh] shrink-0 overflow-y-auto"));
ok("live-ranking strip is compact and shrink-0", qp.includes("mt-2.5 shrink-0 rounded-[1.1rem]"));
ok("math/content pipeline preserved (RichContent for prompt and options)", (qp.match(/<RichContent/g) ?? []).length >= 2);
ok("participation counter chip present in the compact header", qp.includes("ANSWERS RECEIVED:"));
ok("close-of-question summary present and shrink-0", qp.includes("Question Participation") && /mt-2 shrink-0 rounded-xl border/.test(qp));
ok("summary never reveals correctness", !/Question Participation[\s\S]{0,400}correct/i.test(qp));

/* ── 3. Analytic height budget (class-derived estimates, NOT a browser) ── */
// All values are read off the Tailwind classes in the sources above.
const CHROME = {
  appHeader: 76, // py-4 header row with logo (h-10) + badges
  mainPad: 32, // main py-4 (16 top + 16 bottom)
  bottomPad: 16, // pb-4 when the host control bar is closed
  qHeader: 92, // timer h-20 (80) + mb-3 (12)
  expiredBanner: 44, // only during time_expired
  cardPad: 48, // card p-4 sm:p-6 (24×2)
  optionRow: 78, // option tile ~68 + gap-2.5 (10)
  strip: 60, // ranking strip with avatar 22 + paddings
  explanation: 78, // only during answer_reveal (class caps it at 10vh ≈ 72px @720)
  participationSummary: 28, // "Question Participation" line on close (time_expired + reveal)
};
function optionRows(count) {
  // md:grid-cols-2 for ≤4, md:grid-cols-3 above — below md it stacks, but the
  // supported projection sizes are ≥1280px wide, always in md/lg/xl range.
  const cols = count > 4 ? 3 : 2;
  return Math.ceil(count / cols);
}
function budget({ w, h, options, phase, promptLines }) {
  const fixed =
    CHROME.appHeader +
    CHROME.mainPad +
    CHROME.bottomPad +
    CHROME.qHeader +
    CHROME.cardPad +
    optionRows(options) * CHROME.optionRow +
    (phase === "time_expired" ? CHROME.expiredBanner : 0) +
    (phase === "answer_reveal" ? CHROME.explanation : 0) +
    (["time_expired", "answer_reveal"].includes(phase) ? CHROME.participationSummary : 0) +
    CHROME.strip;
  const cardArea = h - fixed;
  // Prompt at clamp minimum (1.45rem ≈ 23.2px) with leading-[1.15] ≈ 27px/line.
  const promptHeight = promptLines * 27;
  return { cardArea, promptHeight, fits: cardArea >= promptHeight && cardArea >= 120 };
}
const sizes = [
  { w: 1920, h: 1080 },
  { w: 1600, h: 900 },
  { w: 1366, h: 768 },
  { w: 1280, h: 720 },
];
for (const size of sizes) {
  for (const options of [2, 4, 5, 6]) {
    for (const phase of ["question", "time_expired", "answer_reveal"]) {
      const b = budget({ ...size, options, phase, promptLines: 4 });
      ok(
        `budget ${size.w}×${size.h} · ${options} options · ${phase}: question area viable (fixed ${Math.round(size.h - b.cardArea)}px, card ${b.cardArea}px ≥ prompt ${b.promptHeight}px)`,
        b.fits,
      );
    }
  }
}
// Extreme: a long 8-line prompt at the smallest supported size still fits the
// card during the active question (clamp floor 23.2px × leading 1.15 ≈ 27px
// per line). During answer_reveal the extra explanation strip is present, so
// the assertion there is that a viable card area remains (>=120px) with the
// card-interior safety valve for pathological prompts — options stay visible
// in every case because they are shrink-0.
for (const size of sizes) {
  const worstQ = budget({ ...size, options: 6, phase: "question", promptLines: 8 });
  ok(`worst case ${size.w}×${size.h} · 6 options · 8-line prompt fits (${worstQ.cardArea}px ≥ ${worstQ.promptHeight}px)`, worstQ.fits);
  const worstR = budget({ ...size, options: 6, phase: "answer_reveal", promptLines: 8 });
  ok(`reveal ${size.w}×${size.h} · 6 options · 8-line prompt keeps a viable card (${worstR.cardArea}px ≥ 120px, options fixed)`, worstR.cardArea >= 120);
}

/* ── 4. What this suite does NOT claim ────────────────────────────────── */
console.log(
  "\nNOTE: these are source-contract + analytic checks. Actual browser rendering " +
    "at the four resolutions (normal + fullscreen) must be verified visually — " +
    "this environment has no browser binary, so no rendered measurement is claimed.",
);

console.log(`\n${passed} passed`);
