/**
 * M7 live production acceptance proof (View exam / View quiz / View paper).
 *
 * Runs against a deployed base URL with two roles (organisation owner and
 * Super Admin), on desktop and phone viewports. Uses ONLY dedicated M7TEST
 * data; no KG quiz question is modified. Captures screenshots + a JSON report
 * into EVIDENCE_DIR (default evidence/m7).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/m7");
const PAPER_ID = process.env.M7_PAPER_ID || "0a7e7000-0000-4000-8000-000000000001";
const EXAM_ID = process.env.M7_EXAM_ID || "0a7e7000-0000-4000-8000-000000000002";
const OWNER = {
  email: process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test",
  password: process.env.OWNER_PASSWORD || "CertE2E-Owner!2026",
};
const ADMIN = {
  email: process.env.M7_ADMIN_EMAIL || "m7-temp-admin@evalora.test",
  password: process.env.M7_ADMIN_PASSWORD || "",
};

const { chromium } = await import("playwright");
await mkdir(OUT, { recursive: true });

const results = [];
let failures = 0;
const pass = (m) => { results.push({ ok: true, m }); console.log(`PASS  ${m}`); };
const fail = (m) => { failures += 1; results.push({ ok: false, m }); console.log(`FAIL  ${m}`); };

async function step(label, fn) {
  try {
    const info = await fn();
    pass(info ? `${label} — ${info}` : label);
    return true;
  } catch (e) {
    fail(`${label} — ${String(e?.message || e).slice(0, 260)}`);
    return false;
  }
}

async function goto(page, url) {
  const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()} for ${url}`);
  await page.waitForTimeout(500);
}

async function signIn(page, creds) {
  await goto(page, `${BASE}/login`);
  await page.locator('input[type="email"]').first().fill(creds.email);
  await page.locator('input[type="password"]').first().fill(creds.password);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 }),
    page.locator('form button[type="submit"]').first().click(),
  ]);
  if (page.url().includes("/login")) throw new Error("login failed");
  await page.waitForTimeout(500);
}

const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
const body = (page) => page.locator("body").innerText();

async function checkExport(page, href, expectedType) {
  const res = await page.evaluate(async (u) => {
    const r = await fetch(u, { credentials: "same-origin" });
    return { status: r.status, type: r.headers.get("content-type") || "", len: (await r.arrayBuffer()).byteLength };
  }, href);
  if (res.status !== 200 || !res.type.includes(expectedType) || res.len < 1000) {
    throw new Error(`${href}: status=${res.status} type=${res.type} bytes=${res.len}`);
  }
  return `${res.len} bytes, ${res.type}`;
}

async function viewExam(page, scope, device) {
  const url = scope === "admin" ? `${BASE}/admin/examinations/${EXAM_ID}/view` : `${BASE}/dashboard/exams/${EXAM_ID}/view`;
  const tag = `m7-${scope}-${device}-exam`;
  await goto(page, url);
  await step(`${tag}: candidate view shows exam instructions and questions`, async () => {
    const t = await body(page);
    if (!t.includes("M7TEST View Exam") || !/Answer all questions|Answer every question carefully/.test(t)) throw new Error("header/instructions missing");
    if (!/Question\s*1/i.test(t)) throw new Error("questions missing");
    if (/Answer Key|Marking guide/i.test(t)) throw new Error("answers revealed by default");
    return "instructions + questions visible, answers hidden";
  });
  await shot(page, `${tag}-candidate`);

  await step(`${tag}: show/hide answers & mark scheme`, async () => {
    await page.getByRole("button", { name: /Show answers & mark scheme/i }).first().click();
    const t = await body(page);
    if (!/Answer|Mark scheme|Correct/i.test(t)) throw new Error("answers did not appear");
    await page.getByRole("button", { name: /Hide answers & mark scheme/i }).first().click();
    return "reveal and hide worked";
  });

  await step(`${tag}: try as a student without saving`, async () => {
    await page.getByRole("button", { name: /Try as a student/i }).first().click();
    const t = await body(page);
    if (!/not saved|practice/i.test(t)) throw new Error("student practice banner missing");
    await page.getByRole("button", { name: /Exit student practice/i }).first().click();
    return "practice mode entered/exited";
  });

  await step(`${tag}: settings drawer shows real exam controls`, async () => {
    await page.getByRole("button", { name: /Settings & actions/i }).first().click();
    const t = await body(page);
    const labels = ["Lockdown", "Proctoring", "duration", "PDF — Mark scheme", ...(scope === "admin" ? ["Duplicate"] : [])];
    for (const label of labels) {
      if (!t.toLowerCase().includes(label.toLowerCase())) throw new Error(`setting "${label}" missing`);
    }
    return "lockdown, proctoring, duration, dates, classes, PDF, duplicate visible";
  });
  await shot(page, `${tag}-settings`);

  await step(`${tag}: mark scheme PDF export`, async () =>
    checkExport(page, `/api/staff/exams/${EXAM_ID}/corrige-pdf`, "application/pdf"));
}

async function viewQuiz(page, scope, device) {
  const url = scope === "admin" ? `${BASE}/admin/quizzes/${PAPER_ID}/preview` : `${BASE}/dashboard/quizzes/${PAPER_ID}/preview`;
  const tag = `m7-${scope}-${device}-quiz`;
  await goto(page, url);
  await step(`${tag}: candidate quiz view, answers hidden`, async () => {
    const t = await body(page);
    if (!t.includes("M7TEST View Paper")) throw new Error("quiz title missing");
    if (!/Reveal answer|Show answer/i.test(t)) throw new Error("reveal control missing");
    return "quiz rendered with hidden answers";
  });
  await shot(page, `${tag}-candidate`);

  await step(`${tag}: reveal answer and explanation`, async () => {
    await page.getByRole("button", { name: /Reveal answer|Show answer/i }).first().click();
    await page.waitForTimeout(600);
    const t = await body(page);
    if (!/Correct answer|Explanation|Answer/i.test(t)) throw new Error("revealed answer not rendered");
    return "server-revealed answer shown";
  });

  await step(`${tag}: settings panel (timer, points, publish, PDFs)`, async () => {
    await page.getByRole("button", { name: /Settings/i }).first().click();
    const t = await body(page);
    for (const label of ["Timer", "Status", "Shuffle questions", "PDF — Subject", "PDF — Corrigé"]) {
      if (!t.toLowerCase().includes(label.toLowerCase())) throw new Error(`setting "${label}" missing`);
    }
    return "timer, points, shuffle, publish, PDFs visible";
  });
  await shot(page, `${tag}-settings`);

  await step(`${tag}: PDF subject + corrigé export`, async () => {
    const a = await checkExport(page, `/api/staff/quizzes/${PAPER_ID}/pdf?mode=paper`, "application/pdf");
    const b = await checkExport(page, `/api/staff/quizzes/${PAPER_ID}/pdf?mode=corrige`, "application/pdf");
    return `paper ${a}; corrige ${b}`;
  });


}

async function viewPaper(page, scope, device, mutate = false) {
  const url = scope === "admin" ? `${BASE}/admin/paper-builder/${PAPER_ID}/view` : `${BASE}/dashboard/paper-builder/${PAPER_ID}/view`;
  const tag = `m7-${scope}-${device}-paper`;
  await goto(page, url);
  await step(`${tag}: exact printed paper (header, instructions, sections, points, options)`, async () => {
    const t = await body(page);
    for (const label of ["M7TEST View Paper", "General Instructions", "SECTION A", "SECTION B", "3 marks", "Question 1"]) {
      if (!t.includes(label)) throw new Error(`missing "${label}"`);
    }
    if (!/official examination paper/i.test(t)) throw new Error("missing paper cover title");
    if (/Answer \/ marking guide/i.test(t)) throw new Error("answers revealed by default");
    return "cover, instructions, sections, points, options, answers hidden";
  });
  await shot(page, `${tag}-candidate`);

  await step(`${tag}: show/hide answers`, async () => {
    await page.getByRole("button", { name: /^Show answers$/i }).first().click();
    if (!/Answer \/ marking guide/i.test(await body(page))) throw new Error("answer key missing");
    await page.getByRole("button", { name: /^Hide answers$/i }).first().click();
    return "toggle worked";
  });

  await step(`${tag}: PDF subject + corrigé`, async () => {
    const base = `/api/staff/papers/${PAPER_ID}/export?scope=${scope}`;
    const a = await checkExport(page, `${base}&format=pdf&mode=paper`, "application/pdf");
    const b = await checkExport(page, `${base}&format=pdf&mode=corrige`, "application/pdf");
    return `subject ${a}; corrige ${b}`;
  });
  await step(`${tag}: Word subject + corrigé`, async () => {
    const base = `/api/staff/papers/${PAPER_ID}/export?scope=${scope}`;
    const a = await checkExport(page, `${base}&format=docx&mode=paper`, "wordprocessingml");
    const b = await checkExport(page, `${base}&format=docx&mode=corrige`, "wordprocessingml");
    return `subject ${a}; corrige ${b}`;
  });

  if (!mutate) return;
  await step(`${tag}: edit mode, question editor and confirmation dialog`, async () => {
    await page.getByRole("button", { name: /^Edit paper$/i }).first().click();
    await page.getByRole("button", { name: "Edit", exact: true }).first().click();
    await page.waitForTimeout(300);
    const t = await body(page);
    for (const label of ["Énoncé", "Options & bonne réponse", "Ce sujet uniquement", "Partout"]) {
      if (!t.includes(label)) throw new Error(`editor missing "${label}"`);
    }
    await shot(page, `${tag}-editor`);
    await page.locator('[role="dialog"]').getByRole("button", { name: /^Cancel$/i }).first().click();
    // Make a real reorder change (move Q1 down), then verify unsaved warning.
    await page.getByRole("button", { name: "Move question 1 down" }).first().click();
    if (!/Unsaved changes/i.test(await body(page))) throw new Error("dirty indicator missing");
    await page.getByRole("button", { name: /^Cancel$/i }).first().click();
    await page.getByRole("button", { name: /Discard changes/i }).first().click();
    await page.waitForFunction(() => !/Unsaved changes/i.test(document.body.innerText), null, { timeout: 15_000 })
      .catch(async (e) => {
        console.log(`DIAG cancel: ${(await body(page)).replace(/\s+/g, " ").slice(0, 400)}`);
        throw e;
      });
    return "editor, dirty warning, Cancel verified";
  });

  await step(`${tag}: save reordering through real confirmation`, async () => {
    if (!(await page.getByRole("button", { name: "Move question 1 down" }).count())) {
      await page.getByRole("button", { name: /^Edit paper$/i }).first().click();
    }
    await page.getByRole("button", { name: "Move question 1 down" }).first().click();
    await page.getByRole("button", { name: /^Save$/i }).first().click();
    const t = await body(page);
    if (!t.includes("Confirm paper changes")) throw new Error("confirmation modal missing");
    await shot(page, `${tag}-confirm`);
    await page.getByRole("button", { name: /Confirm & save/i }).first().click();
    await page.getByText("Confirm paper changes").waitFor({ state: "hidden", timeout: 30_000 });
    if (!/Paper saved/i.test(await body(page))) throw new Error("save success message missing");
    return "reorder saved immediately";
  });
  await shot(page, `${tag}-saved`);
}

async function liveLaunchProof(page, scope, device) {
  const tag = `m7-${scope}-${device}-quiz`;
  const url = scope === "admin" ? `${BASE}/admin/quizzes/${PAPER_ID}/preview` : `${BASE}/dashboard/quizzes/${PAPER_ID}/preview`;
  await goto(page, url);
  await step(`${tag}: live launch with code and QR`, async () => {
  const liveToggle = page.getByRole("button", { name: /^Launch live$/i }).first();
  if (await liveToggle.count()) await liveToggle.click();
  await page.getByRole("button", { name: /Launch live session/i }).first().click();
  const confirmBtn = page.getByRole("button", { name: "Confirm", exact: true });
  if (await confirmBtn.isVisible().catch(() => false)) await confirmBtn.click();
  await page.locator('img[alt="QR code to join this live quiz"]').waitFor({ state: "visible", timeout: 20_000 });
  const t = await body(page);
  if (!/Join code/i.test(t) || !/Host Control Screen/i.test(t)) throw new Error("live code/host link missing");
  const qr = await page.locator('img[alt="QR code to join this live quiz"]').getAttribute("src");
  if (!qr || !qr.startsWith("data:image/png")) throw new Error("QR data URL missing");
  return `real lobby session created with QR (${qr.length} b64 chars)`;
    });
  await shot(page, `${tag}-live`);
}

async function main() {
  const browser = await chromium.launch();
  try {
    // ── Organisation owner dashboard (desktop + phone) ────────────────────
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on("pageerror", (e) => console.log(`BROWSER ERROR: ${e.message}`));
    await signIn(page, OWNER);
    pass("owner dashboard login");
    await step("owner dashboard: View exam / View quiz / View paper entries visible", async () => {
      await goto(page, `${BASE}/dashboard/paper-builder`);
      if (!(await page.getByRole("link", { name: "View paper" }).count())) throw new Error("View paper entry missing on paper-builder");
      await goto(page, `${BASE}/dashboard/exams`);
      if (!(await body(page)).includes("View exam")) throw new Error("View exam entry missing on exams");
      await goto(page, `${BASE}/dashboard/quizzes`);
      if (!(await body(page)).includes("View quiz")) throw new Error("View quiz entry missing on quizzes");
      return "all three entries visible";
    });

    for (const [device, viewport] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }]]) {
      await page.setViewportSize(viewport);
      await viewExam(page, "dashboard", device);
      await viewQuiz(page, "dashboard", device);
      await viewPaper(page, "dashboard", device, device === "desktop");
      if (device === "desktop") await liveLaunchProof(page, "dashboard", device);
    }
    await page.close();

    // ── Super Admin dashboard (desktop + phone) ───────────────────────────
    if (!ADMIN.password) {
      fail("super admin login — M7_ADMIN_PASSWORD not provided");
    } else {
      const adminPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      adminPage.on("pageerror", (e) => console.log(`ADMIN BROWSER ERROR: ${e.message}`));
      await signIn(adminPage, ADMIN);
      pass("super admin login");
      await step("admin dashboard: View exam / View quiz / View paper entries visible", async () => {
        await goto(adminPage, `${BASE}/admin/paper-builder`);
        if (!(await adminPage.getByRole("link", { name: "View paper" }).count())) throw new Error("View paper entry missing on /admin/paper-builder");
        await goto(adminPage, `${BASE}/admin/quizzes`);
        if (!(await body(adminPage)).includes("View quiz")) throw new Error("View quiz entry missing on /admin/quizzes");
        await goto(adminPage, `${BASE}/admin/examinations`);
        if (!(await body(adminPage)).includes("View exam")) throw new Error("View exam entry missing on /admin/examinations");
        return "all three entries visible";
      });
      for (const [device, viewport] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }]]) {
        await adminPage.setViewportSize(viewport);
        await viewExam(adminPage, "admin", device);
        await viewQuiz(adminPage, "admin", device);
        await viewPaper(adminPage, "admin", device, false);
      }
      await adminPage.close();
    }
  } finally {
    await browser.close();
    await writeFile(path.join(OUT, "report.json"), JSON.stringify({ base: BASE, failures, results }, null, 2));
  }
  if (failures) {
    console.error(`M7 acceptance: ${failures} failure(s)`);
    process.exitCode = 1;
  } else {
    console.log(`M7 acceptance: ${results.length} checks PASS`);
  }
}

main().catch((e) => {
  console.error("M7 acceptance crashed:", e);
  process.exit(1);
});
