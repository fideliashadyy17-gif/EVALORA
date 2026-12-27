/**
 * M9 live production acceptance proof (scientific + graphing exam calculator).
 * Uses ONLY dedicated M9TEST data; no existing examination or question is
 * modified or deleted. Desktop and phone candidate sittings are exercised.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/m9");
const TAG = process.env.M9_TAG || "M9TEST";
const LEGACY_EXAM_ID = process.env.M9_LEGACY_EXAM_ID || "c6d286fc-53bc-45f9-80c4-8524b12ec091";
const OWNER = {
  email: process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test",
  password: process.env.OWNER_PASSWORD || "CertE2E-Owner!2026",
};
const ADMIN = {
  email: process.env.M9_ADMIN_EMAIL || "m9-temp-admin@evalora.test",
  password: process.env.M9_ADMIN_PASSWORD || "M9Test-Admin!2026",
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
    fail(`${label} — ${String(e?.message || e).slice(0, 300)}`);
    return false;
  }
}
async function goto(page, url) {
  const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()} for ${url}`);
  await page.waitForTimeout(400);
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
  await page.waitForTimeout(400);
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
const body = (page) => page.locator("body").innerText();

async function createOrgExam(page, kind, label) {
  await goto(page, `${BASE}/dashboard/exams/new`);
  await step(`m9-owner-desktop-${label}: new exam defaults to no calculator`, async () => {
    const value = await page.locator('select[name="calculator_kind"]').inputValue();
    if (value !== "none") throw new Error(`expected none, got ${value}`);
    return "default none";
  });
  await page.locator('input[name="title"]').fill(`${TAG} ${label} ${Date.now()}`);
  const quizOptions = page.locator('select[name="quiz_id"] option');
  const quizValue = await quizOptions.nth(1).getAttribute("value").catch(() => null);
  if (!quizValue) throw new Error("no published quiz available in Oak");
  await page.locator('select[name="quiz_id"]').selectOption(quizValue);
  await page.locator('select[name="calculator_kind"]').selectOption(kind);
  await Promise.all([
    page.waitForURL(/\/dashboard\/exams\/[0-9a-f-]{36}/, { timeout: 60_000 }),
    page.getByRole("button", { name: "Create examination" }).click(),
  ]);
  const id = page.url().match(/\/dashboard\/exams\/([0-9a-f-]{36})/)?.[1];
  if (!id) throw new Error("exam id not found after create");
  return id;
}

async function openExamAndGetLink(page, examId) {
  await goto(page, `${BASE}/dashboard/exams/${examId}`);
  const openBtn = page.getByRole("button", { name: "Open examination" });
  if (await openBtn.count()) {
    await Promise.all([
      page.waitForLoadState("domcontentloaded"),
      openBtn.first().click(),
    ]);
    await page.waitForTimeout(600);
  }
  await goto(page, `${BASE}/dashboard/exams/${examId}`);
  const link = await page.locator('input[aria-label="Unique examination access link"]').inputValue();
  const code = await page.locator('input[aria-label="Examination access code"]').inputValue();
  if (!link.includes("/exam/join/")) throw new Error(`bad access link: ${link}`);
  return { link, code };
}

function linkPath(link) {
  return new URL(String(link), BASE).pathname;
}
async function candidateStart(browser, access, firstName, phone = false) {
  const context = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: phone,
    isMobile: phone,
  });
  const page = await context.newPage();
  await goto(page, `${BASE}${linkPath(access.link || access)}`);
  await page.locator('input[placeholder="First name *"]').fill(firstName);
  await page.locator('input[placeholder="Last name *"]').fill("M9Candidate");
  await page.locator('input[placeholder="e.g. X8K2P4Q7"]').fill(access.code || "");
  const classSelect = page.locator('select').filter({ has: page.locator('option[value=""]') }).first();
  const classVal = await classSelect.locator('option:not([value=""])').first().getAttribute("value").catch(() => null);
  if (classVal) await classSelect.selectOption(classVal);
  await page.locator('input[type="checkbox"]').first().check();
  // The organization may require camera/microphone checks. In headless CI they
  // either pass with fake media or surface an acknowledgement checkbox.
  const ack = page.getByText("I understand these checks could not be completed", { exact: false })
    .locator("xpath=..").locator('input[type="checkbox"]');
  try { await ack.waitFor({ timeout: 12_000 }); await ack.check(); } catch { /* checks cleared */ }
  const begin = page.getByRole("button", { name: /Verify and Begin|Confirm the device check to continue/ }).first();
  await begin.waitFor({ state: "visible", timeout: 15_000 });
  try {
    await Promise.all([
      page.waitForURL(/\/take-exam\/[0-9a-f-]{36}/, { timeout: 45_000, waitUntil: "domcontentloaded" }),
      begin.click(),
    ]);
  } catch (err) {
    await shot(page, `m9-candidate-start-failure-${firstName}`);
    const text = await body(page);
    throw new Error(`${String(err?.message || err).slice(0, 160)} | URL=${page.url()} | BODY=${text.replace(/\s+/g, " ").slice(0, 500)}`);
  }
  await page.waitForTimeout(700);
  return { context, page, attemptId: page.url().match(/\/take-exam\/([0-9a-f-]{36})/)?.[1] };
}

async function runGraphingCandidate(page, tag, phone = false) {
  if (phone) {
    const tools = page.locator('button[aria-controls="exam-tool-band"]');
    if (await tools.count() && await tools.first().isVisible()) {
      await tools.first().click();
      await page.locator("#exam-tool-band").waitFor({ state: "visible", timeout: 10_000 });
    }
  }
  const launcher = page.locator('[data-testid="calculator-launcher"]');
  await step(`m9-${tag}: graphing calculator button visible`, async () => {
    try { await launcher.first().waitFor({ state: "visible", timeout: 20_000 }); }
    catch {
      await shot(page, `m9-${tag}-launcher-missing`);
      throw new Error(`graphing launcher missing | URL=${page.url()} | BODY=${(await body(page)).replace(/\s+/g, " ").slice(0, 700)}`);
    }
    const label = await launcher.first().innerText();
    if (!label.includes("Graphing calculator")) throw new Error(`wrong launcher label: ${label}`);
    return `visible (${label.replace(/\s+/g, " ")})`;
  });
  await launcher.first().click();
  const panel = page.locator('[data-testid="calculator-panel"]');
  await step(`m9-${tag}: non-modal panel fits viewport`, async () => {
    await panel.waitFor({ timeout: 10_000 });
    const box = await panel.boundingBox();
    const vp = page.viewportSize();
    if (!box || box.width > vp.width + 2 || box.height > vp.height + 2) throw new Error(`panel outside viewport: ${JSON.stringify(box)}`);
    if ((await panel.getAttribute("aria-modal")) !== "false") throw new Error("panel is modal");
    return `${Math.round(box.width)}x${Math.round(box.height)} in ${vp.width}x${vp.height}`;
  });
  const graphing = page.locator('[data-testid="graphing-calculator"]');
  await step(`m9-${tag}: scientific + graphing UI present`, async () => {
    await graphing.waitFor({ timeout: 10_000 });
    const text = await body(page);
    if (!text.includes("Graph x in radians")) throw new Error("graphing legend missing");
    if (!(await page.getByRole("button", { name: "Toggle degrees and radians" }).count())) throw new Error("DEG/RAD toggle missing");
    if (!(await page.getByRole("button", { name: "Combinations" }).count())) throw new Error("nCr key missing");
    return "DEG/RAD, nCr, graphing tools";
  });
  await step(`m9-${tag}: plot multiple functions`, async () => {
    const add = page.getByRole("button", { name: "Add function" });
    const first = page.getByRole("textbox", { name: "Function 1 of x" });
    if (!(await first.count())) await add.click();
    await first.fill("x^2 - 4");
    await add.click();
    await page.getByRole("textbox", { name: "Function 2 of x" }).fill("x + 2");
    await page.waitForTimeout(400);
    const paths = await page.locator('[data-testid="graphing-plot"] path').count();
    if (paths < 2) throw new Error(`expected >=2 curve paths, got ${paths}`);
    return `${paths} curve segments`;
  });
  // Select f1 explicitly so zeros, derivative and integral are checked on x^2 - 4.
  await step(`m9-${tag}: select f1`, async () => {
    await page.getByRole("button", { name: "f1", exact: true }).click();
    return "f1 selected";
  });
  await step(`m9-${tag}: zeros`, async () => {
    await page.getByRole("tab", { name: "Zeros" }).click();
    const t = await page.locator('[data-testid="graphing-zeros"]').innerText();
    if (!t.includes("-2") || !t.includes("2")) throw new Error(`zeros wrong: ${t}`);
    return t.replace(/\s+/g, " ");
  });
  await step(`m9-${tag}: intersections`, async () => {
    await page.getByRole("tab", { name: "Intersections" }).click();
    const t = await page.locator('[data-testid="graphing-intersections"]').innerText();
    if (!t.includes("(-2, 0)") || !t.includes("(3, 5)")) throw new Error(`intersections wrong: ${t}`);
    return t.replace(/\s+/g, " ");
  });
  await step(`m9-${tag}: numerical derivative`, async () => {
    await page.getByRole("tab", { name: "Derivative" }).click();
    await page.getByRole("textbox", { name: "Derivative at x" }).fill("3");
    const t = await page.locator('[data-testid="graphing-derivative"]').innerText();
    if (!t.includes("6")) throw new Error(`derivative wrong: ${t}`);
    return t;
  });
  await step(`m9-${tag}: numerical definite integral`, async () => {
    await page.getByRole("tab", { name: "Integral" }).click();
    await page.getByRole("textbox", { name: "Integral lower bound" }).fill("0");
    await page.getByRole("textbox", { name: "Integral upper bound" }).fill("3");
    const t = await page.locator('[data-testid="graphing-integral"]').innerText();
    if (!t.includes("-3")) throw new Error(`integral wrong (x^2-4 on [0,3] = -3): ${t}`);
    return t;
  });
  await step(`m9-${tag}: table of values`, async () => {
    await page.getByRole("tab", { name: "Table" }).click();
    const rows = await page.locator('[data-testid="graphing-table"] tbody tr').count();
    if (rows < 5) throw new Error(`table missing rows: ${rows}`);
    return `${rows} rows`;
  });
  await step(`m9-${tag}: window zoom/pan/reset`, async () => {
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Apply window" }).click();
    await page.getByRole("button", { name: "Reset window" }).click();
    const xMin = await page.getByRole("textbox", { name: "xMin" }).inputValue();
    if (xMin !== "-10") throw new Error(`reset failed: xMin=${xMin}`);
    return "window restored to -10";
  });
  if (!phone) {
    await step(`m9-${tag}: draggable and reducible without covering the question`, async () => {
      const before = await panel.boundingBox();
      const handle = page.locator('[data-testid="calculator-drag-handle"]');
      const hb = await handle.boundingBox();
      await page.mouse.move(hb.x + 40, hb.y + 10);
      await page.mouse.down();
      await page.mouse.move(hb.x - 180, hb.y + 30, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(200);
      const after = await panel.boundingBox();
      if (!before || !after || Math.abs(after.x - before.x) < 50) throw new Error("panel did not move");
      await page.getByRole("button", { name: "Minimize the calculator" }).click();
      if (await panel.count()) throw new Error("panel not minimized");
      await page.getByRole("button", { name: "Restore the calculator" }).click();
      await panel.waitFor({ timeout: 10_000 });
      const expr = await page.getByRole("textbox", { name: "Function 1 of x" }).inputValue();
      if (expr !== "x^2 - 4") throw new Error(`function lost after minimize: ${expr}`);
      return "moved, minimized and restored with functions intact";
    });
  }
  await shot(page, `m9-${tag}-graphing`);
}

const browser = await chromium.launch({
  headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
try {
  const ownerCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const owner = await ownerCtx.newPage();
  await signIn(owner, OWNER);

  await step("m9-owner-desktop: legacy exam with calculator:true keeps Scientific", async () => {
    await goto(owner, `${BASE}/dashboard/exams/${LEGACY_EXAM_ID}`);
    const t = await body(owner);
    if (!t.includes("Scientific calculator")) throw new Error("legacy setting changed");
    if (t.includes("Graphing calculator (calculus)")) throw new Error("legacy exam gained graphing");
    return "legacy scientific preserved";
  });
  await shot(owner, "m9-owner-desktop-legacy");

  // ── Graphing exam created by the organization ──────────────────────────
  let graphExamId = null;
  await step("m9-owner-desktop: create graphing exam", async () => {
    graphExamId = await createOrgExam(owner, "graphing", "Graphing");
    return graphExamId;
  });
  let graphLink = null;
  if (graphExamId) {
    await step("m9-owner-desktop: View exam shows graphing calculator", async () => {
      await goto(owner, `${BASE}/dashboard/exams/${graphExamId}/view`);
      const t = await body(owner);
      if (!t.includes("Graphing calculator (calculus)")) throw new Error("badge missing in View exam");
      if (!(await owner.locator('[data-testid="calculator-launcher"]').count())) throw new Error("launcher missing in View exam");
      return "badge + launcher";
    });
    await shot(owner, "m9-owner-desktop-view-exam");
    await step("m9-owner-desktop: open graphing exam and read share link", async () => {
      graphLink = await openExamAndGetLink(owner, graphExamId);
      return graphLink.link;
    });

    if (graphLink) {
      const desktop = await candidateStart(browser, graphLink, "M9GraphDesktop");
      await runGraphingCandidate(desktop.page, "owner-desktop-graphing-candidate", false);
      await step("m9-owner-desktop-graphing-candidate: calculator clears when attempt ends", async () => {
        const key = `evalora-calculator-${desktop.attemptId}`;
        // Submit the attempt through the exam's own finish flow.
        const finishBtn = desktop.page.getByRole("button", { name: "Submit examination" }).first();
        await finishBtn.waitFor({ state: "visible", timeout: 20_000 });
        await finishBtn.click();
        const confirm = desktop.page.getByRole("button", { name: "Yes, submit now" }).first();
        await confirm.waitFor({ state: "visible", timeout: 20_000 });
        await confirm.click();
        await desktop.page.waitForTimeout(1200);
        const raw = await desktop.page.evaluate((k) => sessionStorage.getItem(k), key);
        if (raw) throw new Error(`calculator state still stored: ${raw.slice(0, 80)}`);
        return "sessionStorage cleared";
      });
      await desktop.context.close();

      const phone = await candidateStart(browser, graphLink, "M9GraphPhone", true);
      await runGraphingCandidate(phone.page, "owner-phone-graphing-candidate", true);
      await phone.context.close();
    }
  }

  // ── Basic / Scientific / None tiers ────────────────────────────────────
  let basicLink = null;
  await step("m9-owner-desktop: create basic exam", async () => {
    const id = await createOrgExam(owner, "basic", "Basic");
    basicLink = await openExamAndGetLink(owner, id);
    return id;
  });
  if (basicLink) {
    const c = await candidateStart(browser, basicLink, "M9Basic");
    await step("m9-owner-desktop-basic-candidate: only basic calculator offered", async () => {
      const launcher = c.page.locator('[data-testid="calculator-launcher"]').first();
      await launcher.waitFor({ timeout: 10_000 });
      const label = await launcher.innerText();
      if (!label.includes("Calculator")) throw new Error(`unexpected launcher: ${label}`);
      await launcher.click();
      if (await c.page.getByRole("button", { name: "Toggle degrees and radians" }).count()) throw new Error("scientific keys leaked into basic mode");
      return "basic keys only";
    });
    await shot(c.page, "m9-owner-desktop-basic-candidate");
    await c.context.close();
  }

  let noneLink = null;
  await step("m9-owner-desktop: create no-calculator exam", async () => {
    const id = await createOrgExam(owner, "none", "None");
    noneLink = await openExamAndGetLink(owner, id);
    return id;
  });
  if (noneLink) {
    const c = await candidateStart(browser, noneLink, "M9None");
    await step("m9-owner-desktop-none-candidate: no calculator launcher", async () => {
      await c.page.getByText("TIME REMAINING").first().waitFor({ timeout: 20_000 });
      await c.page.waitForTimeout(600);
      if (await c.page.locator('[data-testid="calculator-launcher"]').count()) throw new Error("calculator leaked into none exam");
      return "no calculator";
    });
    await shot(c.page, "m9-owner-desktop-none-candidate");
    await c.context.close();
  }

  let scientificId = null;
  await step("m9-owner-desktop: create scientific exam", async () => {
    scientificId = await createOrgExam(owner, "scientific", "Scientific");
    await goto(owner, `${BASE}/dashboard/exams/${scientificId}/view`);
    const t = await body(owner);
    if (!t.includes("Scientific calculator")) throw new Error("scientific badge missing");
    return scientificId;
  });

  // ── Super Admin creation + View exam + candidate ───────────────────────
  const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const admin = await adminCtx.newPage();
  await signIn(admin, ADMIN);
  let adminExamId = null;
  await step("m9-super-admin-desktop: create graphing exam defaults to none", async () => {
    await goto(admin, `${BASE}/admin/examinations/new`);
    const orgSelect = admin.locator('select[name="org"]');
    try { await orgSelect.waitFor({ timeout: 20_000 }); }
    catch {
      await shot(admin, "m9-super-admin-new-failure");
      throw new Error(`org select missing | URL=${admin.url()} | BODY=${(await body(admin)).replace(/\s+/g, " ").slice(0, 700)}`);
    }
    // Choose an organization with published papers (Oak International School).
    const oakOption = orgSelect.locator("option", { hasText: "Oak International School" }).first();
    const orgVal = await oakOption.getAttribute("value").catch(() => null);
    if (!orgVal) throw new Error("Oak International School not available in organization selector");
    await orgSelect.selectOption(orgVal);
    await Promise.all([
      admin.waitForURL(/org=/, { timeout: 30_000 }),
      admin.getByRole("button", { name: "Use organization" }).click(),
    ]);
    await goto(admin, `${BASE}/admin/examinations/new?org=${orgVal}`);
    const kindSelect = admin.locator('select[name="calculator_kind"]');
    try { await kindSelect.waitFor({ timeout: 20_000 }); }
    catch {
      await shot(admin, "m9-super-admin-form-failure");
      const selects = await admin.locator("select").evaluateAll((els) => els.map((e) => e.getAttribute("name")));
      throw new Error(`calculator_kind missing | selects=${JSON.stringify(selects)} | URL=${admin.url()} | BODY=${(await body(admin)).replace(/\s+/g, " ").slice(0, 2200)}`);
    }
    const value = await kindSelect.inputValue();
    if (value !== "none") throw new Error(`expected none, got ${value}`);
    await admin.locator('input[name="title"]').fill(`${TAG} Admin Graphing ${Date.now()}`);
    const quizVal = await admin.locator('select[name="quiz_id"] option').nth(1).getAttribute("value").catch(() => null);
    if (!quizVal) throw new Error("no published quiz available for admin creation");
    await admin.locator('select[name="quiz_id"]').selectOption(quizVal);
    await kindSelect.selectOption("graphing");
    await admin.locator('select[name="status"]').selectOption("open");
    await Promise.all([
      admin.waitForURL(/invitations\?exam=[0-9a-f-]{36}/, { timeout: 60_000 }),
      admin.getByRole("button", { name: /Create examination/i }).click(),
    ]);
    adminExamId = admin.url().match(/exam=([0-9a-f-]{36})/)?.[1];
    if (!adminExamId) throw new Error("admin exam id missing");
    return adminExamId;
  });
  if (adminExamId) {
    await step("m9-super-admin-desktop: View exam offers graphing calculator", async () => {
      await goto(admin, `${BASE}/admin/examinations/${adminExamId}/view`);
      const t = await body(admin);
      if (!t.includes("Graphing calculator (calculus)")) throw new Error("admin View exam badge missing");
      if (!(await admin.locator('[data-testid="calculator-launcher"]').count())) throw new Error("admin View exam launcher missing");
      return "badge + launcher";
    });
    await shot(admin, "m9-super-admin-desktop-view-exam");
    await goto(admin, `${BASE}/admin/examinations/invitations?exam=${adminExamId}`);
    const adminLink = await admin.locator('input[aria-label="Unique examination access link"]').inputValue().catch(() => "");
    const adminCode = await admin.locator('input[aria-label="Examination access code"]').inputValue().catch(() => "");
    if (adminLink.includes("/exam/join/")) {
      const c = await candidateStart(browser, { link: adminLink, code: adminCode }, "M9AdminGraph");
      await step("m9-super-admin-candidate: graphing calculator available", async () => {
        const g = c.page.locator('[data-testid="calculator-launcher"]');
        await g.first().waitFor({ state: "visible", timeout: 20_000 });
        if (!(await g.first().innerText()).includes("Graphing calculator")) throw new Error("launcher is not graphing");
        return "visible";
      });
      await shot(c.page, "m9-super-admin-candidate-graphing");
      await c.context.close();
    }
  }
  await adminCtx.close();
  await ownerCtx.close();
} finally {
  await browser.close();
}

console.log(`\nM9 acceptance: ${results.filter((r) => r.ok).length} PASS / ${failures} FAIL.`);
if (failures) process.exit(1);
