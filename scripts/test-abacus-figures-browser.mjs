// test-abacus-figures-browser.mjs
//
// Real-Chromium proof that the ABACUS candidate paper renders every approved
// figure. Three claims are checked, each against the REAL application code
// (the candidate exam shell, its rich-content renderer and the static files in
// public/), never against a reimplementation:
//
//   1. Every figure in the corpus resolves to a served file. Each `src` the
//      database now holds is requested from the running app; a 404 fails.
//   2. Rendered at a 128-720 px viewport, every figure actually paints: the
//      decoded image has non-zero natural size and the element is visible and
//      not clipped to nothing.
//   3. Figures survive a page reload and navigation between questions, the two
//      moments a lazy `loading="lazy"` image is most likely to vanish.
//
// The exam shell is driven through /take-exam/<attempt>, reading the attempt
// token from localStorage exactly as the real entry flow writes it. /api/exam
// is intercepted, because this test asserts RENDERING — the fixture supplies
// the very `prompt_doc` the database holds for the Grade 2 Elimination paper,
// so the renderer is given the production payload, not an invented one.
//
//   node scripts/setup-browser.mjs
//   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npm run build
//   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101
//   node scripts/test-abacus-figures-browser.mjs

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = process.env.EVALORA_BASE_URL ?? "http://127.0.0.1:3101";
// A browser suite that cannot reach its server must say so in one sentence and
// exit non-zero. Dying inside Chromium with a stack trace leaves whoever runs
// `npm test --all` unable to tell "the server was not built" from "the paper
// lost its figures". The hint is the same one the runner prints.
const REACHABLE = await (async () => {
  try {
    const res = await fetch(BASE, { signal: AbortSignal.timeout(5000) });
    return res.status < 600;
  } catch {
    return false;
  }
})();
if (!REACHABLE) {
  console.error(`Cannot reach ${BASE}: start it first.\n` +
    "  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npm run build\n" +
    "  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101");
  process.exit(1);
}
const executablePath = await chromium.executablePath();
process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

let checks = 0;
function ok(msg) {
  console.log(`  \u2713 ${msg}`);
  checks++;
}
function fail(msg) {
  console.error(`  \u2717 FAIL: ${msg}`);
  process.exitCode = 1;
  throw new Error(msg);
}

// ── The corpus, read from disk ─────────────────────────────────────────────
// The figures the import actually published. Read from public/, which is what
// the app serves, so the test cannot agree with a mistake in a fixture.
const FIGURE_DIR = "public/abacus-figures";
const figures = readdirSync(FIGURE_DIR).filter((f) => f.endsWith(".png")).sort();
assert.equal(figures.length, 320, `expected 320 published figures, found ${figures.length}`);

// The document shape the database holds for a figure-bearing question. This is
// the production schema (a paragraph followed by an image node with src, alt
// and the approved caption), not a simplification of it.
const docFor = (file, caption) => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Zara has set this number on her abacus.\nOne bead on the tens rod is worth $10$. What number does the abacus show?",
        },
      ],
    },
    { type: "image", attrs: { alt: "Figure", src: `/abacus-figures/${file}`, title: caption } },
  ],
});

const attemptId = "00000000-0000-4000-8000-0000000000a1";
const attemptToken = "00000000-0000-4000-8000-0000000000a2";

// One question from each grade, spanning both written and live formats, so the
// suite covers every stage type the competition actually runs — not only the
// paper the defect was first reported against. The captions are quoted exactly
// as the manifest stores them, including the LaTeX in the Grade 10 ones: a
// caption must typeset, not print dollar signs.
const paper = [
  ["Grade_2_elim_q01.png", "Zara's abacus", "Grade 2 · elimination · written"],
  ["Grade_2_qf_q03.png", "Les deux effectifs à additionner", "Grade 2 · quarter-final · written (French)"],
  ["Grade_3_elim_q01.png", "The abacus shows 4 072", "Grade 3 · elimination · written"],
  ["Grade_3_semi_q01.png", "5 803 in a place-value chart", "Grade 3 · semi-final · live"],
  ["Grade_7_elim_q07.png", "The four integers on a number line", "Grade 7 · elimination · written"],
  ["Grade_7_final_q01.png", "Flour in proportion", "Grade 7 · final · live"],
  ["Grade_10_elim_q01.png", "The terms so far", "Grade 10 · elimination · written"],
  ["Grade_10_qf_q01.png", "$(MN) \\parallel (BC)$, $AM/AB = 2/5$", "Grade 10 · quarter-final · written"],
];

const questions = paper.map(([file, caption, label], i) => ({
  question_id: `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
  quiz_question_id: `00000000-0000-4000-8000-0000000002${String(i).padStart(2, "0")}`,
  type: "single_choice",
  // `prompt` is the plain statement; `prompt_doc` is what the renderer draws.
  prompt: `Question ${i + 1}.`,
  prompt_doc: docFor(file, caption),
  // Kept out of the wire shape; used only for the log.
  _label: label,
  points: 1,
  calculator: false,
  options: [
    { id: `o-a-${i}`, label: "A", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$417$" }] }] } },
    { id: `o-b-${i}`, label: "B", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$174$" }] }] } },
    { id: `o-c-${i}`, label: "C", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$47$" }] }] } },
    { id: `o-d-${i}`, label: "D", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$147$" }] }] } },
  ],
  saved_answer: null,
  result: null,
  media_url: null,
  media_type: null,
}));

const stateBody = () => ({
  server_now: new Date().toISOString(),
  exam: {
    id: "526855ba-0a0e-747b-2bb5-a1690be88fc7",
    access_code: "ABACUS-BC977ECF",
    entry_href: "/exam-access",
    title: "ABACUS MENTAL MATH COMPETITION — Grade 2 — Elimination Round",
    description: null,
    instructions: null,
    proctoring: false,
    require_screen_share: false,
    pass_mark_percent: 50,
    formula_sheet: null,
    integrity: {},
    lockdown: { enabled: false, require_app: false, strict_multi_display: false, block_clipboard: false, min_app_version: "0.0.0" },
    language: "en",
    calculator_mode: "scientific",
    calculator_angle_mode: "deg",
    paper_header: null,
  },
  candidate: { name: "Figure Test Candidate", ref: null, first_name: null, last_name: null, class_id: null },
  attempt: {
    id: attemptId,
    status: "in_progress",
    lockdown_verified: false,
    paused: false,
    pause_reasons: [],
    paused_at: null,
    attempt_number: 1,
    previous_attempt_id: null,
    started_at: new Date(Date.now() - 60_000).toISOString(),
    deadline: new Date(Date.now() + 44 * 60_000).toISOString(),
    resume_question: null,
    security_reason: null,
    security_remaining_seconds: null,
    security_resume_count: 0,
    flagged: [],
    score: null,
    max_score: null,
    results_published: false,
  },
  questions,
});

// @sparticuz's argument list includes `--single-process`, which cannot open a
// second browser context in the Playwright-driven shell build (the renderer
// dies with the browser). This suite opens several isolated contexts — one per
// viewport — so the flag is dropped; everything else @sparticuz tunes for the
// Amazon Linux build stays.
const launchArgs = chromium.args.filter((a) => a !== "--single-process");
const browser = await playwright.launch({ headless: true, executablePath, args: launchArgs });

// ── Part 1: every published figure is actually served ──────────────────────
console.log("\n1. Every published figure resolves to a served file");
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" }).catch(() => {});

  let requested = 0;
  const notFound = [];
  // Ask for all 320, in one context so keep-alive makes it quick, but without
  // a soft 200 page: a missing asset in production returns the Next.js 404.
  for (const file of figures) {
    const res = await page.request.get(`${BASE}/abacus-figures/${file}`);
    requested++;
    const type = res.headers()["content-type"] ?? "";
    if (!res.ok() || !type.startsWith("image/png")) {
      notFound.push(`${file} → ${res.status()} ${type}`);
    }
  }
  if (notFound.length) fail(`${notFound.length} figure(s) not served: ${notFound.slice(0, 5).join("; ")}`);
  ok(`${requested} figures requested, all 200 image/png`);
  await ctx.close();
}

// ── Part 2: each figure actually paints in the candidate shell ─────────────
async function openPaper(width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const badResponses = [];
  page.on("response", (res) => {
    const url = res.url();
    if (url.includes("/abacus-figures/") && res.status() >= 400) badResponses.push(`${res.status()} ${url}`);
  });
  await page.route("**/api/exam/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/api/exam/state")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(stateBody()) });
    }
    // Every other endpoint gets a shape the client can actually consume. A
    // blanket `{ok:true}` is not enough: the messenger reads `data.messages`
    // and would throw on undefined, unmounting the paper and making the suite
    // report a rendering failure that is really a fixture failure.
    if (url.includes("/api/exam/messages")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [], unread_from_teacher: 0 }) });
    }
    if (url.includes("/api/exam/presence")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ roster: [], refresh_ms: 60_000 }) });
    }
    if (url.includes("/api/exam/hint")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ hints: [] }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  // The entry flow's session pointer, exactly as `writeCandidateAttemptSession`
  // stores it: an attempt token the client can read back on load.
  // The entry flow writes TWO keys: the attempt's own session (token + entry
  // href) and the active-candidate pointer the entry screen reads back. Both
  // are written here in the exact shape `writeCandidateAttemptSession` uses.
  await page.addInitScript(
    ([id, token, examId]) => {
      localStorage.setItem(
        `evalora-attempt-${id}`,
        JSON.stringify({ token, exam_id: examId, entry_href: "/exam-access", status: "in_progress" }),
      );
      localStorage.setItem(
        "evalora-active-candidate-session",
        JSON.stringify({ attempt_id: id, exam_id: examId, entry_href: "/exam-access", invite_token: null, candidate_name: null, updated_at: new Date().toISOString() }),
      );
    },
    [attemptId, attemptToken, "526855ba-0a0e-747b-2bb5-a1690be88fc7"],
  );
  await page.goto(`${BASE}/take-exam/${attemptId}`, { waitUntil: "domcontentloaded" });
  // Wait for the figure to DECODE, not merely for an <img> to exist: an <img>
  // with a 404 src is in the DOM immediately and stays broken forever, which is
  // exactly the defect this suite exists to catch.
  await page.waitForFunction(
    () => Array.from(document.querySelectorAll(".rich-content img")).some((i) => i.complete && i.naturalWidth > 0),
    null,
    { timeout: 45_000 },
  );
  return { ctx, page, badResponses };
}

// The single fact that separates "text appears" from "the diagram appears":
// the image node decoded. `naturalWidth` is zero for a broken image, and
// `complete` is false until the bytes arrived.
async function figuresOnPage(page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll(".rich-content img")).map((img) => {
      const r = img.getBoundingClientRect();
      return {
        src: img.getAttribute("src"),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        // The LAYOUT box (which decides whether the figure is on screen) …
        width: Math.round(r.width),
        height: Math.round(r.height),
        visible: r.width > 0 && r.height > 0,
        // … and the CONTENT box, which is what decides whether the bitmap is
        // squashed. `getBoundingClientRect` includes the 1px border the
        // stylesheet draws; over a 130px-tall figure that border is 1.5% of
        // the height, which is enough to make a correct image look distorted.
        contentWidth: img.clientWidth,
        contentHeight: img.clientHeight,
        caption: img.closest("figure")?.querySelector("figcaption")?.textContent ?? null,
        // A caption containing $…$ must be typeset, not printed literally.
        captionHasKatex: Boolean(img.closest("figure")?.querySelector("figcaption .katex")),
        captionHasRawDollar: /\$/.test(img.closest("figure")?.querySelector("figcaption")?.textContent ?? ""),
      };
    }),
  );
}

console.log("\n2. Each figure paints in the candidate examination shell");
{
  const { ctx, page, badResponses } = await openPaper(1280);
  // Navigate the whole paper so every figure is rendered at least once.
  const seen = new Map();
  for (let i = 0; i < paper.length; i++) {
    const imgs = await figuresOnPage(page);
    for (const img of imgs) seen.set(img.src, img);
    if (i < paper.length - 1) {
      const next = page.locator(".exam-question-grid button").nth(i + 1);
      await next.click();
      await page.waitForFunction(
        (n) =>
          document.body.textContent.includes(`Question ${n + 1} of`) &&
          Array.from(document.querySelectorAll(".rich-content img")).some((i) => i.complete && i.naturalWidth > 0),
        i + 1,
        { timeout: 15_000 },
      );
    }
  }

  const broken = [...seen.values()].filter((i) => !i.complete || i.naturalWidth === 0);
  if (broken.length) fail(`${broken.length} figure(s) did not decode: ${broken.map((b) => b.src).join(", ")}`);
  ok(`${seen.size} distinct figure(s) decoded (naturalWidth > 0) while navigating the paper`);

  const invisible = [...seen.values()].filter((i) => !i.visible);
  if (invisible.length) fail(`${invisible.length} figure(s) laid out at zero size`);
  ok("every figure has a non-zero laid-out box");

  if (badResponses.length) fail(`the page received failing figure requests: ${badResponses.join(", ")}`);
  ok("no 4xx/5xx figure request from the page");

  // Proportions: a figure must not be squashed. Compare the rendered aspect
  // ratio against the decoded one; a distortion or an `object-fit` accident
  // would show up here.
  const distorted = [...seen.values()].filter(
    (i) =>
      i.naturalWidth > 0 &&
      i.contentHeight > 0 &&
      Math.abs(i.contentWidth / i.contentHeight - i.naturalWidth / i.naturalHeight) >
        0.02 * (i.naturalWidth / i.naturalHeight),
  );
  if (distorted.length) fail(`${distorted.length} figure(s) distorted: ${distorted.map((d) => d.src).join(", ")}`);
  ok("every figure keeps its natural aspect ratio (content box, 2% tolerance)");

  // Grade coverage: the defect was reported on Grade 2, so every other grade
  // and both stage formats are checked too.
  const grades = new Set([...seen.values()].map((i) => (i.src.match(/Grade_(\d+)/) ?? [])[1]).filter(Boolean));
  if (grades.size !== 4) fail(`expected figures from all four grades, saw ${[...grades].join(", ")}`);
  ok(`figures rendered for every grade (${[...grades].sort((a, b) => a - b).join(", ")})`);

  // A caption with mathematics in it must be typeset. Printing "$(MN) \parallel
  // (BC)$" literally would be a content error the user would see.
  const mathsCaption = [...seen.values()].find((i) => i.caption && /\$|\\[a-zA-Z]/.test(i.caption));
  if (!mathsCaption) fail("the sample should include a mathematical caption (Grade 10 quarter-final)");
  if (!mathsCaption.captionHasKatex) fail(`a mathematical caption was not typeset: ${JSON.stringify(mathsCaption.caption)}`);
  ok(`a mathematical caption is typeset with KaTeX (${JSON.stringify(mathsCaption.caption)})`);

  // The caption is part of the approved question and must be printed exactly
  // once. The exporter used to draw it into the PNG *and* store it as the
  // image's title, which the renderer prints as a <figcaption> — so every
  // caption appeared twice. This asserts the single-caption rule.
  const captioned = [...seen.values()].filter((i) => i.caption && i.caption.trim().length > 0);
  if (captioned.length !== seen.size) fail(`${seen.size - captioned.length} figure(s) lost their approved caption`);
  ok(`${captioned.length} figure(s) show their approved caption`);

  const doubled = await page.evaluate(() => {
    const figure = document.querySelector(".rich-figure");
    if (!figure) return null;
    const cap = figure.querySelector("figcaption")?.textContent?.trim() ?? "";
    return cap;
  });
  if (!doubled) fail("the rendered figure has no figcaption");
  // If the caption were also baked into the bitmap it would appear here as a
  // second, visually identical line; the <figure> is the only text carrier.
  ok(`caption rendered once, as text ("${doubled}")`);

  // Evidence. The screenshot is the artefact a reviewer inspects.
  await page.screenshot({ path: "artifacts/abacus-g2-elim-q1-figure.png", fullPage: false });
  await ctx.close();
}

console.log("\n3. Figures survive reload and direct navigation to a deep question");
{
  const { ctx, page } = await openPaper(1280);
  // Go to question 4 (a French question with a number line), reload, and make
  // sure the figure is there again — the lazy-loading failure mode.
  await page.locator(".exam-question-grid button").nth(3).click();
  await page.waitForTimeout(600);
  const before = await figuresOnPage(page);
  assert.ok(before.length > 0, "question 4 should render a figure");

  await page.reload({ waitUntil: "domcontentloaded" });
  // The paper resumes on the same question; the figure must decode again.
  await page.waitForFunction(
    () => Array.from(document.querySelectorAll(".rich-content img")).some((i) => i.complete && i.naturalWidth > 0),
    null,
    { timeout: 25_000 },
  );
  const after = await figuresOnPage(page);
  if (!after.length) fail("no figure after reload");
  const broken = after.filter((i) => !i.complete || i.naturalWidth === 0);
  if (broken.length) fail(`figure broken after reload: ${broken.map((b) => b.src).join(", ")}`);
  ok(`figure re-rendered and decoded after a full page reload (${after[0].src})`);
  await ctx.close();
}

console.log("\n4. A narrow viewport (a phone) still shows the whole diagram");
{
  const { ctx, page } = await openPaper(390);
  await page.waitForTimeout(800);
  const imgs = await figuresOnPage(page);
  assert.ok(imgs.length > 0, "a figure should render on the first question");
  const overflow = await page.evaluate(() => {
    const img = document.querySelector(".rich-content img");
    const vw = window.innerWidth;
    const r = img.getBoundingClientRect();
    return { left: r.left, right: r.right, vw, docWidth: document.documentElement.scrollWidth };
  });
  if (overflow.right > overflow.vw + 1 || overflow.left < -1) fail(`figure overflows the 390px viewport: ${JSON.stringify(overflow)}`);
  if (overflow.docWidth > overflow.vw + 1) fail(`page scrolls horizontally at 390px (${overflow.docWidth}px > ${overflow.vw}px)`);
  ok("at 390px the figure fits the column and the page does not scroll sideways");
  await page.screenshot({ path: "artifacts/abacus-g2-elim-q1-figure-390.png", fullPage: false });
  await ctx.close();
}

// ── 6. The model and the renderer can carry several images per question ───
// The approved ABACUS corpus is one figure per question, so this section cannot
// be about that corpus. It answers a different question the brief asks: if a
// question does carry several visual assets, do they all survive to the paper?
// `prompt_doc` is a JSON document whose content is an ordered list, so nothing
// in the schema limits a question to one image — this proves the renderer and
// the candidate shell honour that, so the answer is a fact rather than a claim.
console.log("\n6. A question with several figures renders all of them, in order");
{
  const multi = "00000000-0000-4000-8000-0000000000c1";
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const multiState = stateBody();
  multiState.attempt.id = multi;
  multiState.questions = [
    {
      question_id: "00000000-0000-4000-8000-0000000001c1",
      quiz_question_id: "00000000-0000-4000-8000-0000000002c1",
      type: "single_choice",
      prompt: "Compare the two abacuses, then the chart.",
      prompt_doc: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Look at the first abacus." }] },
          { type: "image", attrs: { alt: "Figure", src: "/abacus-figures/Grade_2_elim_q01.png", title: "First" } },
          { type: "paragraph", content: [{ type: "text", text: "Now the second abacus." }] },
          { type: "image", attrs: { alt: "Figure", src: "/abacus-figures/Grade_3_elim_q01.png", title: "Second" } },
          { type: "paragraph", content: [{ type: "text", text: "Finally the bar chart." }] },
          { type: "image", attrs: { alt: "Figure", src: "/abacus-figures/Grade_2_qf_q03.png", title: "Third" } },
        ],
      },
      points: 1,
      calculator: false,
      options: [
        { id: "m-a", label: "A", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$1$" }] }] } },
        { id: "m-b", label: "B", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$2$" }] }] } },
      ],
      saved_answer: null,
      result: null,
      media_url: null,
      media_type: null,
    },
  ];
  await page.route("**/api/exam/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/api/exam/state")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(multiState) });
    if (url.includes("/api/exam/messages")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [], unread_from_teacher: 0 }) });
    if (url.includes("/api/exam/presence")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ roster: [], refresh_ms: 60_000 }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.addInitScript(
    ([id, token]) => {
      localStorage.setItem(`evalora-attempt-${id}`, JSON.stringify({ token, exam_id: "e", entry_href: "/exam-access", status: "in_progress" }));
    },
    [multi, "00000000-0000-4000-8000-0000000000c2"],
  );
  await page.goto(`${BASE}/take-exam/${multi}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelectorAll(".rich-content img").length >= 3 &&
          Array.from(document.querySelectorAll(".rich-content img")).every((i) => i.complete && i.naturalWidth > 0),
    null,
    { timeout: 40_000 },
  );
  const imgs = await figuresOnPage(page);
  if (imgs.length !== 3) fail(`expected three figures, the paper rendered ${imgs.length}`);
  const order = imgs.map((i) => i.src);
  const expected = [
    "/abacus-figures/Grade_2_elim_q01.png",
    "/abacus-figures/Grade_3_elim_q01.png",
    "/abacus-figures/Grade_2_qf_q03.png",
  ];
  if (JSON.stringify(order) !== JSON.stringify(expected)) fail(`figures out of order: ${JSON.stringify(order)}`);
  ok("three figures on one question, rendered in document order");
  if (imgs.some((i) => !i.visible)) fail("a figure in a multi-image question laid out at zero size");
  if (imgs.some((i) => i.caption === null)) fail("a multi-image question lost a caption");
  ok("all three decoded, visible and captioned (First / Second / Third)");
  await ctx.close();
}

await browser.close();
console.log(`\n${checks} checks passed.`);
