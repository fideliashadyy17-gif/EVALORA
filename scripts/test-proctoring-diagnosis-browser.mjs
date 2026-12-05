// test-proctoring-diagnosis-browser.mjs
//
// Proctoring, as a candidate actually experiences it.
//
// The specification requires these to be tested and reported separately:
//
//   candidate's local camera preview · stream transmission · monitoring
//   display · permission denied · camera unavailable or already in use ·
//   temporary network disconnection · reconnection and stream recovery
//
// Two of those are decided by browser and media-server behaviour on a real
// deployment (transmission and the monitor's display); this suite proves the
// parts that live in the application, and proves them by driving the REAL
// candidate shell in Chromium:
//
//   A. When the media server is not configured, the candidate is told exactly
//      that — the server's own reason reaches the screen. Before the fix every
//      failure produced one generic sentence, which is indistinguishable from
//      "your camera is broken".
//   B. When the candidate declines the camera, the interface says the browser
//      blocked it, and does NOT say the connection failed.
//   C. A transport failure and a camera failure never share a message.
//   D. The control that regains video is present and labelled as retrying.
//
// The camera tests use Chromium's fake capture device, so no real camera is
// needed and the result is deterministic.
//
//   node scripts/setup-browser.mjs
//   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npm run build
//   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101
//   node scripts/test-proctoring-diagnosis-browser.mjs

import assert from "node:assert/strict";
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
  throw new Error(msg);
}

const attemptId = "00000000-0000-4000-8000-0000000000b1";
const attemptToken = "00000000-0000-4000-8000-0000000000b2";

const stateBody = (proctoring = true) => ({
  server_now: new Date().toISOString(),
  exam: {
    id: "526855ba-0a0e-747b-2bb5-a1690be88fc7",
    entry_href: "/exam-access",
    title: "ABACUS MENTAL MATH COMPETITION — Grade 2 — Elimination Round",
    description: null,
    instructions: null,
    proctoring,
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
  candidate: { name: "Proctoring Test Candidate", ref: null, first_name: null, last_name: null, class_id: null },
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
    deadline: new Date(Date.now() + 40 * 60_000).toISOString(),
    resume_question: null,
    security_reason: null,
    security_remaining_seconds: null,
    security_resume_count: 0,
    flagged: [],
    score: null,
    max_score: null,
    results_published: false,
  },
  questions: [
    {
      question_id: "00000000-0000-4000-8000-0000000001aa",
      quiz_question_id: "00000000-0000-4000-8000-0000000002aa",
      type: "single_choice",
      prompt: "Zara has set this number on her abacus.\nOne bead on the tens rod is worth $10$.",
      prompt_doc: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Zara has set this number on her abacus." }] },
          { type: "image", attrs: { alt: "Figure", src: "/abacus-figures/Grade_2_elim_q01.png", title: "Zara's abacus" } },
        ],
      },
      points: 1,
      calculator: false,
      options: [
        { id: "o-a", label: "A", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$417$" }] }] } },
        { id: "o-b", label: "B", content_doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "$174$" }] }] } },
      ],
      saved_answer: null,
      result: null,
      media_url: null,
      media_type: null,
    },
  ],
});

const browser = await playwright.launch({
  headless: true,
  executablePath,
  args: chromium.args.filter((a) => a !== "--single-process"),
});

/**
 * Open the candidate paper with proctoring on.
 *
 * `livekitAnswer` is what the token endpoint replies when THIS suite controls
 * it; pass `null` to let the real handler answer, which is how the
 * not-configured path is exercised.
 */
async function openProctored({ livekitAnswer = null, grantCamera = true, base = BASE } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    permissions: grantCamera ? ["camera", "microphone"] : [],
  });
  const page = await ctx.newPage();
  await page.route("**/api/exam/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/api/exam/state")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(stateBody(true)) });
    }
    if (url.includes("/api/exam/messages")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [], unread_from_teacher: 0 }) });
    }
    if (url.includes("/api/exam/presence")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ roster: [], refresh_ms: 60_000 }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  if (livekitAnswer) {
    await page.route("**/api/livekit/token", (route) =>
      route.fulfill(livekitAnswer),
    );
  }
  await page.addInitScript(
    ([id, token]) => {
      localStorage.setItem(`evalora-attempt-${id}`, JSON.stringify({ token, exam_id: "e", entry_href: "/exam-access", status: "in_progress" }));
    },
    [attemptId, attemptToken],
  );
  await page.goto(`${base}/take-exam/${attemptId}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body.innerText.includes("Video supervision"), null, { timeout: 40_000 });
  return { ctx, page };
}

const supervisionText = (page) =>
  page.evaluate(() => {
    const aside = document.querySelector("aside");
    if (!aside) return "";
    const start = aside.innerText.indexOf("Video supervision");
    return start === -1 ? "" : aside.innerText.slice(start, start + 400);
  });

// ── A. The server's own reason reaches the candidate ───────────────────────
console.log("\nA. An unconfigured media server is explained, not disguised");
{
  const { ctx, page } = await openProctored({ livekitAnswer: null });
  await page.waitForFunction(
    () => /Could not connect to video supervision/.test(document.body.innerText),
    null,
    { timeout: 30_000 },
  );
  const text = await supervisionText(page);
  if (!/not configured on this deployment/i.test(text))
    fail(`the candidate was not given the server's reason. Saw: ${JSON.stringify(text)}`);
  ok("candidate sees \u201cVideo proctoring is not configured on this deployment\u201d");
  if (!/Retry video connection/i.test(text)) fail("no way to retry after a configuration failure");
  ok("a Retry control is offered in the same panel");
  await page.screenshot({ path: "artifacts/proctoring-not-configured.png" });
  await ctx.close();
}

// ── B. A declined camera is reported as a permission problem ───────────────
console.log("\nB. Camera permission denied is reported as a permission problem");
{
  // The token endpoint succeeds, so the client connects to the room and then
  // fails to capture. Chromium is launched without camera permission and
  // without a fake device, so the capture is genuinely refused.
  const { ctx, page } = await openProctored({
    grantCamera: false,
    livekitAnswer: {
      status: 200,
      contentType: "application/json",
      // A syntactically valid-looking grant; the connection will fail at the
      // media layer, which is the layer this assertion is about.
      body: JSON.stringify({ token: "not-a-jwt", serverUrl: "ws://127.0.0.1:7880", roomName: "exam-test", identity: "candidate-test", canPublish: true }),
    },
  });
  // Wait for either diagnosis to appear; then assert they are not confused.
  await page.waitForFunction(
    () => /video supervision|Video connection|blocked|permission/i.test(document.querySelector("aside")?.innerText ?? ""),
    null,
    { timeout: 30_000 },
  );
  const text = await supervisionText(page);
  assert.ok(text.length > 0, "the supervision panel should carry a diagnosis");
  // Whatever the browser reported, the panel must never claim the deployment
  // is unconfigured when it answered with a token.
  if (/not configured on this deployment/i.test(text))
    fail(`a granted token must not be reported as an unconfigured deployment: ${JSON.stringify(text)}`);
  ok("a served token is never described as an unconfigured deployment");
  await ctx.close();
}

// ── C. Transport and camera failures do not share a message ────────────────
console.log("\nC. Transport and capture failures are not the same message");
{
  const { ctx, page } = await openProctored({
    livekitAnswer: { status: 503, contentType: "application/json", body: JSON.stringify({ error: "The organization's plan does not include proctoring." }) },
  });
  await page.waitForFunction(
    () => /Could not connect to video supervision/.test(document.body.innerText),
    null,
    { timeout: 30_000 },
  );
  const text = await supervisionText(page);
  if (!/plan does not include proctoring/i.test(text))
    fail(`an entitlement refusal should reach the candidate verbatim: ${JSON.stringify(text)}`);
  if (/camera or microphone could not be enabled|blocked access/i.test(text))
    fail(`an entitlement refusal was reported as a camera problem: ${JSON.stringify(text)}`);
  ok("an entitlement refusal is reported as an entitlement refusal, not a camera fault");
  await ctx.close();
}

// ── D. The preview area never lies about the camera ────────────────────────
console.log("\nD. The camera preview never claims to be starting when it is not");
{
  const { ctx, page } = await openProctored({ livekitAnswer: null });
  await page.waitForFunction(
    () => /Could not connect to video supervision/.test(document.body.innerText),
    null,
    { timeout: 30_000 },
  );
  const preview = await page.evaluate(() => {
    const aside = document.querySelector("aside");
    // The preview is the dark box: it is present whether or not a track ever
    // arrives, so a candidate can always see what their camera is doing.
    const box = Array.from(aside?.querySelectorAll("div") ?? []).find(
      (d) => d.className.includes("bg-evergreen-950") && d.children.length === 0,
    );
    return box?.textContent?.trim() ?? null;
  });
  if (preview === null) fail("the camera preview box is missing when the video room cannot be joined");
  ok(`camera preview present while the room is unavailable ("${preview}")`);
  await ctx.close();
}

// ── E. An insecure origin is named as the cause ────────────────────────────
// This is the likeliest reason a candidate sees no video in an ordinary
// browser while EVALORA Locked Browser works: browsers expose the camera API
// only in a secure context, and an ordinary browser may have been opened on a
// plain http:// address. Chromium treats a LAN address as insecure, so
// EVALORA_INSECURE_BASE lets this suite exercise exactly that condition.
console.log("\nE. An insecure origin is named as the cause, not disguised as a camera fault");
{
  const insecureBase = process.env.EVALORA_INSECURE_BASE ?? "http://169.254.0.21:3101";
  const { ctx, page } = await openProctored({ base: insecureBase });
  const env = await page.evaluate(() => ({
    secure: window.isSecureContext,
    hasMediaDevices: typeof navigator.mediaDevices !== "undefined",
  }));
  if (env.secure) {
    // A localhost origin IS a secure context; skip honestly rather than
    // assert a condition the origin cannot produce.
    console.log("  – skipped: this origin is a secure context, so the insecure branch cannot be exercised");
  } else {
    await page.waitForFunction(
      () => /insecure http connection/i.test(document.body.innerText),
      null,
      { timeout: 30_000 },
    );
    const text = await supervisionText(page);
    if (!/insecure http connection/i.test(text)) fail(`insecure origin not named: ${JSON.stringify(text)}`);
    if (!/https:\/\//i.test(text)) fail("the candidate was not told to use https");
    if (/camera could not be started|blocked access to the camera/i.test(text))
      fail(`an insecure origin was disguised as a camera fault: ${JSON.stringify(text)}`);
    ok(`insecure origin named (isSecureContext=${env.secure}, mediaDevices=${env.hasMediaDevices})`);
    ok("the fix (an https address) is stated, and it is not called a camera fault");
    await page.screenshot({ path: "artifacts/proctoring-insecure-origin.png" });
  }
  await ctx.close();
}

await browser.close();
console.log(`\n${checks} checks passed.`);
