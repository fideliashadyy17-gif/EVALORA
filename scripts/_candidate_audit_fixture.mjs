// Shared fixture for the candidate-experience browser audits.
//
// NOT a test on its own: it builds one realistic examination — a mix of the
// question types a real paper carries — and exposes helpers to mount it in a
// real Chromium page. The audit scripts below it (`audit-candidate-responsive`,
// `audit-candidate-accessibility`, ...) import this so every audit measures the
// SAME paper, and a finding in one is reproducible in the other.
//
// Every /api/exam request is intercepted, so no database, no production
// examination and no real candidate is ever touched.

import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

export const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
export const AID = "00000000-0000-4000-8000-000000000001";
export const TOKEN = "00000000-0000-4000-8000-000000000002";
const QID = (n) => `00000000-0000-4000-8000-00000000000${n}`;

/** The viewports the brief names, plus the touch/hover flags each implies. */
export const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900, touch: false },
  { name: "laptop-1280", width: 1280, height: 800, touch: false },
  { name: "tablet-1024", width: 1024, height: 768, touch: true },
  { name: "tablet-768", width: 768, height: 1024, touch: true },
  { name: "phone-390", width: 390, height: 844, touch: true },
  { name: "phone-360", width: 360, height: 740, touch: true },
];

export const QUESTIONS = [
  {
    question_id: QID(3), quiz_question_id: "quiz-0", type: "single_choice",
    prompt: "Which of these is a rational number?", points: 1,
    options: [{ id: "a", label: "√2" }, { id: "b", label: "3/4" }, { id: "c", label: "π" }, { id: "d", label: "e" }],
  },
  {
    question_id: QID(4), quiz_question_id: "quiz-1", type: "multiple_select",
    prompt: "Select every prime number.", points: 2,
    options: [{ id: "a", label: "2" }, { id: "b", label: "4" }, { id: "c", label: "7" }, { id: "d", label: "9" }],
  },
  {
    question_id: QID(5), quiz_question_id: "quiz-2", type: "numeric",
    prompt: "Write 0.125 as a fraction in simplest form.", points: 1,
    options: [],
  },
  {
    question_id: QID(6), quiz_question_id: "quiz-3", type: "short_answer",
    prompt: "Explain why every integer is a rational number.", points: 2,
    options: [],
  },
  {
    question_id: QID(7), quiz_question_id: "quiz-4", type: "dragdrop",
    prompt: "Place each value in the box it belongs to.", points: 2, options: [],
    dragdrop: {
      mode: "zones",
      instructions: "Place each value in the box it belongs to.",
      items: [{ id: "i1", label: "1/2" }, { id: "i2", label: "√3" }],
      targets: [{ id: "t1", label: "Rational", capacity: 1 }, { id: "t2", label: "Irrational", capacity: 1 }],
      settings: { scoring: "per_item", partialCredit: true, reuseItems: false, distractors: false },
      guidance: "Drag each item into the correct place. On a touch screen, tap an item and then tap a place.",
    },
  },
  {
    question_id: QID(8), quiz_question_id: "quiz-5", type: "math_workspace",
    prompt: "A rectangle has length (2x+3) cm and width (x−1) cm. Show that the area is 2x²+x−3 cm².",
    points: 4, options: [],
    math_workspace: {
      template: "primary",
      instructions: "Write the data, the solution and any column calculation.",
      tools: ["writing", "operations", "table"],
      sections: [
        { id: "data", kind: "data", label: "DATA", instructions: "Write what you are given.", width: 100, height: 110, tools: ["writing"] },
        { id: "solution", kind: "solution", label: "SOLUTION", instructions: "Show your method.", width: 60, height: 240, tools: ["writing", "table"], side: "left" },
        { id: "operation", kind: "operation", label: "OPERATION", instructions: "Your calculation.", width: 40, height: 240, tools: ["operations"], side: "right" },
      ],
    },
  },
];

export async function launch({ touch = false } = {}) {
  const executablePath = await chromium.executablePath();
  process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
  const args = [...chromium.args];
  const browser = await playwright.launch({ headless: true, executablePath, args });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  return { browser, context, page };
}

/**
 * Mounts the fixture paper. `status` lets a caller audit the submitted screen
 * instead of the working one; `answers` seeds already-saved responses.
 */
export async function mount(page, { width = 1440, height = 900, touch = false, answers = {}, status = "in_progress", online = true } = {}) {
  await page.setViewportSize({ width, height });
  const server = { online, answers: { ...answers }, status, submits: 0, saves: 0, errors: [] };

  await page.addInitScript(({ id, t }) => {
    if (!localStorage.getItem(`evalora-attempt-${id}`)) localStorage.setItem(`evalora-attempt-${id}`, JSON.stringify({ token: t }));
  }, { id: AID, t: TOKEN });

  await page.route("**/api/exam/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body, init = {}) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body), ...init });
    if (url.pathname === "/api/exam/state") {
      return json({
        server_now: new Date().toISOString(),
        exam: { id: "exam", title: "Mock Examination", description: null, instructions: null, proctoring: false, require_screen_share: false, pass_mark_percent: 50 },
        candidate: { name: "Test Candidate", ref: null },
        attempt: { id: AID, status: server.status, deadline: new Date(Date.now() + 3_600_000).toISOString(), flagged: [], score: null, max_score: null, results_published: false },
        questions: QUESTIONS.map((q) => ({ ...q, media_url: null, media_type: null, saved_answer: server.answers[q.question_id] ?? null, result: null })),
      });
    }
    if (url.pathname === "/api/exam/save") {
      server.saves += 1;
      if (!server.online) return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "offline" }) });
      const payload = request.postDataJSON();
      server.answers[payload.question_id] = payload.answer;
      return json({ ok: true, saved_at: new Date().toISOString() });
    }
    if (url.pathname === "/api/exam/submit") { server.submits += 1; server.status = "submitted"; return json({ ok: true, status: "submitted" }); }
    if (url.pathname === "/api/exam/integrity") return json({ ok: true, recorded: false, count: 0, level: "none", reason: "duplicate" });
    if (url.pathname === "/api/exam/messages") return json({ server_now: new Date().toISOString(), messages: [], unread_from_teacher: 0 });
    if (url.pathname === "/api/exam/presence") return json({ ok: true });
    if (url.pathname === "/api/exam/retake") return json({ requests: [], usable_grant: null });
    if (url.pathname === "/api/exam/hint/usage") return json({ ok: true });
    if (url.pathname === "/api/exam/hints") return json({ hints: [] });
    if (url.pathname === "/api/livekit/token") return json({ token: "", serverUrl: "" }, { status: 503 });
    return json({ ok: true });
  });

  page.on("pageerror", (error) => server.errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") server.errors.push(message.text()); });

  await page.goto(`${BASE}/take-exam/${AID}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.getByText("Mock Examination").waitFor({ timeout: 120_000 });
  void touch;
  return server;
}

/** Documents that are wider than their viewport, and what is causing it. */
export async function overflow(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const docOverflow = root.scrollWidth - root.clientWidth;
    const offenders = [];
    const vw = root.clientWidth;
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const style = getComputedStyle(el);
      if (style.position === "fixed" || style.display === "none" || style.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // Only the element that actually sticks out, not its innocent ancestors.
      if (rect.right > vw + 1 || rect.left < -1) {
        const parent = el.parentElement;
        const parentRect = parent?.getBoundingClientRect();
        const parentFits = !parentRect || (parentRect.right <= vw + 1 && parentRect.left >= -1);
        if (parentFits) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            cls: String(el.className ?? "").slice(0, 120),
            text: (el.textContent ?? "").trim().slice(0, 60),
            right: Math.round(rect.right),
            left: Math.round(rect.left),
            width: Math.round(rect.width),
          });
        }
      }
    }
    return { docOverflow, viewport: vw, offenders: offenders.slice(0, 12) };
  });
}

/** Interactive controls smaller than the 44px touch target, or unlabelled. */
export async function controls(page) {
  return page.evaluate(() => {
    const out = { small: [], unlabelled: [], total: 0 };
    const seen = new Set();
    for (const el of Array.from(document.querySelectorAll("button, a[href], input, select, textarea, [role=button], [tabindex]:not([tabindex='-1'])"))) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || el.hasAttribute("disabled")) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      out.total += 1;
      const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.getAttribute("title") || "").trim();
      const key = `${el.tagName}:${label.slice(0, 40)}:${Math.round(rect.width)}x${Math.round(rect.height)}`;
      if (!label && !el.id && !el.getAttribute("aria-labelledby")) {
        if (!seen.has(key)) { seen.add(key); out.unlabelled.push({ tag: el.tagName.toLowerCase(), cls: String(el.className ?? "").slice(0, 90) }); }
      }
      // Touch guidance: 24px minimum (WCAG 2.2 AA target size), flag under it.
      if ((rect.width < 24 || rect.height < 24) && !seen.has(key)) {
        seen.add(key);
        out.small.push({ tag: el.tagName.toLowerCase(), label: label.slice(0, 40), w: Math.round(rect.width), h: Math.round(rect.height), cls: String(el.className ?? "").slice(0, 90) });
      }
    }
    return out;
  });
}

export function report(name, ok, detail) {
  const mark = ok ? "✓" : "✗";
  console.log(`  ${mark} ${name}${detail ? ` — ${detail}` : ""}`);
  return ok;
}
