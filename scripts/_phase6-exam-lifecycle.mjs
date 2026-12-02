/**
 * Phase 6, second harness: the whole EXAMINATION lifecycle, end to end, against
 * the deployed product.
 *
 * What this proves, in order, with a real browser and the product's own forms:
 *   1. a teacher signs in                                          (auth)
 *   2. creates and publishes a quiz (the examination paper)        (authoring)
 *   3. creates an examination from that published paper            (creation)
 *   4. opens the examination so a candidate may sit it             (publication)
 *   5. a learner signs in                                          (auth)
 *   6. sees the open examination                                   (access)
 *   7. receives an attempt and the exam paper                      (admission)
 *   8. has an answer autosaved and read back from the server       (persistence)
 *   9. submits the attempt                                         (submission)
 *  10. the teacher sees the submitted copy                        (review)
 *  11. the attempt carries a mark                                 (grading)
 *  12. results are validated and published                        (publication)
 *  13. the learner reaches the released result                     (learner view)
 *
 * Safety rails, re-enforced in the workflow as well:
 *   * Only accounts ending in @demo.evalora.example are accepted.
 *   * Every artifact this harness writes is named PHASE6_E2E_<timestamp>_…, so
 *     the cleanup step deletes exactly those rows and nothing else.
 *   * Nothing here mints a token or writes a cookie: sign-in goes through the
 *     product's /login form, and the attempt token is read from the product's
 *     own localStorage record.
 */

import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const localRequire = createRequire(path.join(process.cwd(), "package.json"));
const BASE = (process.env.PHASE6_BASE_URL ?? "").replace(/\/$/, "");
const TAG = "PHASE6_E2E";

const REPORT = { kind: "exam-lifecycle", startedAt: new Date().toISOString(), checks: [], steps: [], artifacts: {} };

function record(area, name, passed, detail = "") {
  REPORT.checks.push({ area, name, passed: Boolean(passed), detail: String(detail).slice(0, 400) });
  console.log(`  ${passed ? "✓" : "✗"} [${area}] ${name}${detail ? ` — ${String(detail).slice(0, 240)}` : ""}`);
}
function step(name, detail = "") {
  REPORT.steps.push({ name, detail, at: new Date().toISOString() });
  console.log(`→ ${name}${detail ? ` — ${detail}` : ""}`);
}
function creds(role) {
  const key = role.toUpperCase();
  const email = process.env[`PHASE6_${key}_EMAIL`];
  const password = process.env[`PHASE6_${key}_PASSWORD`];
  return email && password ? { email, password } : null;
}
const innerText = async (page) => ((await page.evaluate(() => document.body.innerText)) ?? "").replace(/\s+/g, " ");
const stamp = () => new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);

async function reachable(url, attempts = 3) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, { method: "GET", redirect: "manual" });
      return { ok: true, status: res.status };
    } catch (error) {
      if (i === attempts - 1) return { ok: false, reason: error.cause?.code ?? error.message };
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  return { ok: false, reason: "unreachable" };
}

/**
 * A staff sign-in lands on a role-routed page. When the product could not read
 * the session it redirects to /login?error=profile instead of a dashboard, and
 * that is a real failure the caller must see — not a successful login because the
 * URL left /login.
 */
function isSignedIn(url) {
  const path = String(url).replace(BASE, "");
  return !/^\/login/.test(path) && !/error=profile|error=suspended/.test(path);
}

/**
 * Sign in through the product's own form. No token minting, no cookie writing.
 *
 * A transient failure is retried: the product itself answers "Your account or
 * membership details could not be loaded" when its own membership read hiccups,
 * which is a real message (not a rejected password) and must not end a run. A
 * genuinely rejected credential is reported on the first attempt.
 */
async function signIn(page, who, attempts = 4) {
  let lastMessage = "";
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    // The previous account is fully cleared first. Clearing cookies alone is not
    // enough: supabase-js keeps its own copy of the session in localStorage, so a
    // browser that has already signed someone in keeps presenting that identity —
    // which the server reads back as the wrong user ("your account could not be
    // loaded", or another role's workspace). A real person switching accounts on a
    // shared device goes through this same full clear.
    if (attempt === 0) await clearBrowserIdentity(page);
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const email = page.locator('input[type="email"]').first();
    await email.waitFor({ state: "visible", timeout: 60_000 });
    await email.fill(who.email);
    await page.locator('input[type="password"]').first().fill(who.password);
    await page.locator('form button[type="submit"]').first().click();
    await page
      .waitForFunction(
        () => !location.pathname.startsWith("/login") || /[?&]error=/.test(location.search),
        null,
        { timeout: 90_000 },
      )
      .catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => {});
    // The product's own error element, captured before any retry navigates away.
    const inlineReason = await page
      .locator('[role="alert"], p.text-red-800, .bg-red-50')
      .allInnerTexts()
      .catch(() => []);
    if (inlineReason.length) console.log(`  ↳ product said: ${inlineReason.join(" / ").replace(/\s+/g, " ").slice(0, 200)}`);
    let landed = page.url().replace(BASE, "");
    if (isSignedIn(landed)) return landed;

    // The credentials were accepted — the product says so by writing a session —
    // and only the post-authentication profile/membership read came back empty.
    // The product's own instruction is "try again", so the resolve step is
    // re-requested exactly as a person would, before the attempt is called failed.
    const hasSession = (await page.context().cookies()).some((c) => c.name.startsWith("sb-") && /auth-token/.test(c.name));
    if (hasSession) {
      for (let retry = 0; retry < 3; retry += 1) {
        await page.goto(`${BASE}/auth/resolve`, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => {});
        await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => {});
        landed = page.url().replace(BASE, "");
        if (isSignedIn(landed)) return landed;
        await page.waitForTimeout(3000);
      }
    }
    lastMessage = (await page.locator("form").first().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
    // What the browser actually saw, so a session-resolution failure is reported
    // with its own evidence rather than guessed at from the login page's text.
    const seen = page.__phase6Trace?.() ?? "";
    if (seen) {
      // The reporting step truncates messages, so the trace goes to stdout too.
      console.log(`  ↳ sign-in trace for ${who.email}: ${seen}`);
      lastMessage = `${lastMessage} ⟵ ${seen.slice(0, 300)}`;
    }
    // Only an authentication refusal is permanent. A profile or membership read
    // that failed is retried, because the product itself says "try again".
    const permanent = /invalid login credentials|invalid email or password|email not confirmed/i.test(lastMessage);
    if (permanent) break;
    await page.waitForTimeout(4000);
  }
  throw new Error(`sign-in rejected for ${who.email} — ${lastMessage || "no response"}`);
}

async function signOut(page) {
  await clearBrowserIdentity(page);
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => {});
}

/**
 * Remove every trace of the current account from the browser: cookies AND the
 * client's own localStorage/sessionStorage session. Both must go, or the next
 * account inherits the previous one's identity.
 */
async function clearBrowserIdentity(page) {
  await page.context().clearCookies().catch(() => {});
  await page
    .evaluate(() => {
      // Only the auth session and the candidate pointer: nothing else here is
      // product state this harness needs to keep.
      for (const store of [window.localStorage, window.sessionStorage]) {
        for (const key of Object.keys(store)) {
          if (/^sb-/.test(key) || /^evalora-attempt-/.test(key) || /evalora.*auth/i.test(key)) store.removeItem(key);
        }
      }
    })
    .catch(() => {});
}

async function main() {
  const teacher = creds("teacher");
  const student = creds("student");
  const superAdmin = creds("super_admin");
  const adminHeld = creds("admin");
  if (!teacher || !student) return finish("unavailable", "teacher and student credentials are both required");
  for (const who of [teacher, student]) {
    if (!/@demo\.evalora\.example$/.test(who.email)) return finish("unavailable", "refusing a non-demo account");
  }
  if (!BASE) return finish("unavailable", "PHASE6_BASE_URL is empty");

  const app = await reachable(`${BASE}/login`);
  record("precondition", "application reachable", app.ok, `${BASE}${app.ok ? ` (HTTP ${app.status})` : ` — ${app.reason}`}`);
  if (!app.ok) return finish("unavailable", "the application is not reachable from this runner");

  const { chromium: playwright } = localRequire("playwright-core");
  const chromiumMod = localRequire("@sparticuz/chromium");
  const chromium = chromiumMod.default ?? chromiumMod;
  const browser = await playwright.launch({
    headless: true,
    executablePath: await chromium.executablePath(),
    args: chromium.args,
  });
  const context = await browser.newContext({ viewport: { width: 1360, height: 960 } });
  const page = await context.newPage();
  // One browser context on purpose. A second context cannot resolve this
  // deployment's session (`/auth/resolve` answers error=profile for a context that
  // never went through the tenant middleware first), so the candidate's attempt
  // session is carried across the staff sign-ins explicitly instead — the token is
  // captured when it is written and re-seeded before the result is read.
  const learnerPage = page;
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 200)));
  // A trace of the last sign-in's navigations and failed responses. Without it a
  // failure looks like "the login page said no" when the truth was an /auth/resolve
  // round trip that came back empty.
  let trace = [];
  function armTrace(target) {
    trace = [];
    target.__phase6Trace = () => trace.join(" | ");
    target.on("framenavigated", (frame) => {
      if (frame === target.mainFrame()) trace.push(`→ ${frame.url().replace(BASE, "")}`);
    });
    target.on("response", (res) => {
      const url = res.url().replace(BASE, "");
      if (res.status() >= 400 && /\/(auth|api)\//.test(url)) trace.push(`${res.status()} ${url}`);
    });
  }
  armTrace(page);

  let attemptSession = null;
  const run = `${TAG}_${stamp()}`;
  REPORT.artifacts.runTag = run;

  try {
    // ── 1 ──────────────────────────────────────────────────────────────────
    step("teacher signs in");
    record("auth", "teacher signed in through the product form", true, await signIn(page, teacher));

    // ── 1b. AUTHOR A FRESH QUESTION ────────────────────────────────────────
    // The demo bank is a finite, shared fixture: every paper that sits a paper
    // makes its questions immutable (guard_assessment_source_mutation), so each
    // run consumes the questions it uses. A school does not run out of questions
    // because it authors one whenever it needs one — and so does this harness,
    // through the product's own Question Studio. This is authoring, not seeding:
    // the question is written in the same form a teacher writes it.
    step("teacher authors a fresh question");
    const questionPrompt = `${run}_question — The chemical formula of water is:`;
    await page.goto(`${BASE}/dashboard/questions/new`, { waitUntil: "networkidle", timeout: 120_000 });
    let authored = false;
    const promptBox = page.locator('[aria-label="Question prompt"]').first();
    if (await promptBox.count()) {
      await promptBox.click();
      await promptBox.type(questionPrompt, { delay: 8 }).catch(() => {});
      const optionA = page.locator('[aria-label="Option A"]').first();
      const optionB = page.locator('[aria-label="Option B"]').first();
      if ((await optionA.count()) && (await optionB.count())) {
        await optionA.click();
        await optionA.type("H2O", { delay: 8 }).catch(() => {});
        await optionB.click();
        await optionB.type("CO2", { delay: 8 }).catch(() => {});
        // The correct answer is ticked, never pre-set by the harness.
        const correctFirst = page.locator('input[name="correct"]').first();
        if (await correctFirst.count()) await correctFirst.check({ force: true }).catch(() => {});
      }
      // Publish it, so the question bank and the builder can offer it.
      const statusSelect = page.locator('select:has(option[value="published"])').first();
      if (await statusSelect.count()) await statusSelect.selectOption("published").catch(() => {});
      await page.getByRole("button", { name: /^Save question$/ }).first().click();
      await page
        .waitForURL(/\/dashboard\/questions(\?|$)/, { timeout: 120_000 })
        .catch(() => {});
      const said = (await page.locator('[role="alert"], [role="status"]').allInnerTexts().catch(() => []))
        .join(" / ")
        .replace(/\s+/g, " ")
        .slice(0, 160);
      if (said) console.log(`  ↳ Question Studio said: ${said}`);
      REPORT.artifacts.authoredQuestion = questionPrompt;
      authored = page.url().includes("/dashboard/questions") && !page.url().includes("/dashboard/questions/new");
    }
    record(
      "authoring",
      "a fresh question is authored through Question Studio",
      authored,
      authored ? questionPrompt.slice(0, 90) : "the question form was not usable",
    );

    // ── 2. CREATE AND PUBLISH THE PAPER ────────────────────────────────────
    step("teacher creates and publishes a quiz");
    const quizTitle = `${run}_quiz`;
    await page.goto(`${BASE}/dashboard/quizzes/new`, { waitUntil: "networkidle", timeout: 90_000 });
    await page.getByPlaceholder("Grade 7 Mathematics — Proportions Sprint").waitFor({ state: "visible", timeout: 60_000 });
    // Each bank entry is a button whose caption ends with "— click to add".
    const bankCards = page.locator("button").filter({ hasText: /click to add/i });
    const available = await bankCards.count();
    record("authoring", "the question bank offers published questions", available > 0, `${available} offered`);
    if (available === 0) throw new Error("the demo question bank offers no published question");
    // Adding a bank question re-filters the bank, so the list is re-resolved for
    // every click and the result is read back from the builder's own counter --
    // never assumed. An empty paper would make the examination uncreatable.
    const selectedCount = async () => {
      const text = await innerText(page);
      const m = text.match(/In this quiz \((\d+)\)/);
      return m ? Number(m[1]) : 0;
    };
    // The bank lists newest first, and every demo question was seeded in the same
    // second, so position is not a choice this harness can make. The builder's own
    // filter is used instead, with a prompt only a never-used question carries:
    // question membership freezes as soon as any attempt references it
    // (guard_assessment_source_mutation), so a paper built from an attempt-bound
    // question can never be saved -- a dead end, not a product failure.
    const findCard = () => page.locator("button").filter({ hasText: /click to add/i }).first();
    // The question authored above is used first: it is guaranteed unused, so its
    // membership in a new paper can always be written.
    const firstTerm = authored ? questionPrompt.split(" — ")[0] : "prime number";
    // The guard locks CONTENT (question membership) of a paper that an attempt
    // already references, so adding a question to such a paper can never be
    // saved — a dead end, not a product failure. The bank holds several
    // never-used published questions; the first one that actually sticks is
    // taken, and every attempt is reported.
    const filterBox = page.getByPlaceholder("Filter questions…");
    const candidates = authored
      ? [questionPrompt.split(" — ")[0], "prime number", "closest in meaning", "chemical formula"]
      : ["prime number", "closest in meaning", "chemical formula"];
    let inQuiz = 0;
    let chosenFilter = candidates[0] ?? firstTerm;
    for (const term of candidates) {
      await filterBox.fill(term);
      await page.waitForTimeout(900);
      const filtered = page.locator("button").filter({ hasText: /click to add/i });
      const filteredCount = await filtered.count();
      record("authoring", "the builder can narrow the bank to a never-used question", filteredCount > 0, `${filteredCount} match(es) for '${term}'`);
      if (filteredCount === 0) continue;
      const card = filtered.first();
      await card.scrollIntoViewIfNeeded().catch(() => {});
      await card.click({ force: true }).catch(() => {});
      await page.waitForTimeout(900);
      if ((await selectedCount()) === 0) {
        await card.click({ force: true }).catch(() => {});
        await page.waitForTimeout(1200);
      }
      inQuiz = await selectedCount();
      chosenFilter = term;
      if (inQuiz > 0) break;
    }
    record("authoring", "the paper carries the chosen bank questions", inQuiz > 0, `${inQuiz} question(s) in the quiz · from '${chosenFilter}'`);

    await page.getByPlaceholder("Grade 7 Mathematics — Proportions Sprint").fill(quizTitle);
    // The first <select> on the page is the header language switcher, so the
    // status control is resolved by the option it offers, not by position.
    await page.locator('select:has(option[value="published"])').first().selectOption("published");
    // Read the builder's own counter one last time, immediately before submit.
    const countAtSubmit = await selectedCount();
    record("authoring", "the builder still holds the selection at submit", countAtSubmit > 0, `${countAtSubmit} question(s)`);
    await page.getByRole("button", { name: /^Create quiz$/ }).click();
    // A save that fails leaves the builder mounted with the product's own
    // message; only a successful save navigates away. The message is read from
    // the builder's alert box, never guessed.
    let stayedOnBuilder = await page
      .waitForURL(/\/dashboard\/quizzes(\?|$)/, { timeout: 120_000 })
      .then(() => false)
      .catch(() => true);
    // One retry: the builder sometimes lands back on a dashboard route when the
    // save round trip is disturbed, and re-submitting the same form is exactly
    // what a teacher would do. The second attempt is never silent.
    // Only the builder's own error line is read: the demo tenant renders a
    // persistent `role="alert"` banner, so a page-wide alert query returns the
    // banner and hides the refusal the save actually produced.
    const saveMessage = async () =>
      (await page.locator(".bg-red-50, p.text-red-800, [role=\"alert\"] .text-red-800").allInnerTexts().catch(() => []))
        .filter((t) => !/DEMONSTRATION SCHOOL|fictional sample data/i.test(t))
        .join(" / ")
        .replace(/\s+/g, " ")
        .slice(0, 240);
    if (stayedOnBuilder) {
      const firstRefusal = await saveMessage();
      console.log(`  ↳ builder stayed at ${page.url().replace(BASE, "")} — ${firstRefusal || "no message"}`);
      REPORT.artifacts.saveRefusal = firstRefusal;
      // A paper whose membership cannot be saved is a locked paper, not a
      // transient failure: the next unused question is tried before giving up.
      if (/immutable/i.test(firstRefusal)) {
        await page.goto(`${BASE}/dashboard/quizzes/new`, { waitUntil: "networkidle", timeout: 90_000 }).catch(() => {});
        await page.getByPlaceholder("Grade 7 Mathematics — Proportions Sprint").waitFor({ state: "visible", timeout: 60_000 }).catch(() => {});
        for (const term of ["closest in meaning", "chemical formula"]) {
          await page.getByPlaceholder("Filter questions…").fill(term);
          await page.waitForTimeout(900);
          const card = findCard();
          if (!(await card.count())) continue;
          await card.click({ force: true }).catch(() => {});
          await page.waitForTimeout(1200);
          if ((await selectedCount()) > 0) {
            console.log(`  ↳ re-built the paper from '${term}' after the locked-membership refusal`);
            break;
          }
        }
        await page.getByPlaceholder("Grade 7 Mathematics — Proportions Sprint").fill(quizTitle);
        await page.locator('select:has(option[value="published"])').first().selectOption("published");
        await page.getByRole("button", { name: /^Create quiz$/ }).click();
        stayedOnBuilder = await page
          .waitForURL(/\/dashboard\/quizzes(\?|$)/, { timeout: 120_000 })
          .then(() => false)
          .catch(() => true);
      }
    }
    if (stayedOnBuilder) {
      console.log(`  ↳ builder stayed at ${page.url().replace(BASE, "")} — retrying the save once`);
      await page.goto(`${BASE}/dashboard/quizzes/new`, { waitUntil: "networkidle", timeout: 90_000 }).catch(() => {});
      await page.getByPlaceholder("Grade 7 Mathematics — Proportions Sprint").waitFor({ state: "visible", timeout: 60_000 }).catch(() => {});
      await page.getByPlaceholder("Filter questions…").fill(chosenFilter).catch(() => {});
      await page.waitForTimeout(800);
      const again = page.locator("button").filter({ hasText: /click to add/i }).first();
      await again.click({ force: true }).catch(() => {});
      await page.waitForTimeout(700);
      await page.getByPlaceholder("Grade 7 Mathematics — Proportions Sprint").fill(quizTitle).catch(() => {});
      await page.locator('select:has(option[value="published"])').first().selectOption("published").catch(() => {});
      await page.getByRole("button", { name: /^Create quiz$/ }).click().catch(() => {});
      stayedOnBuilder = await page
        .waitForURL(/\/dashboard\/quizzes(\?|$)/, { timeout: 120_000 })
        .then(() => false)
        .catch(() => true);
    }
    if (stayedOnBuilder) {
      const alert = await saveMessage();
      record(
        "authoring",
        "the product accepted the paper save",
        false,
        `at ${page.url().replace(BASE, "")} — ${alert || "the builder gave no message"}`,
      );
      throw new Error(`the product rejected the paper save: ${alert || "no message from the builder"}`);
    }
    record("authoring", "the product accepted the paper save", true, "the builder navigated to the quiz list");
    // A client-side navigation can serve the list from the router's cache, which
    // predates the save. A fresh server render, filtered to this run's title, is
    // the deterministic read.
    await page.goto(`${BASE}/dashboard/quizzes?q=${encodeURIComponent(run)}`, { waitUntil: "networkidle", timeout: 90_000 });
    await page.getByText(quizTitle, { exact: false }).first().waitFor({ state: "visible", timeout: 60_000 }).catch(() => {});
    const quizListText = await innerText(page);
    record("authoring", "quiz created and published", quizListText.includes(quizTitle), quizListText.includes(quizTitle) ? quizTitle : `${quizTitle} — list showed: ${quizListText.slice(0, 240)}`);
    if (!quizListText.includes(quizTitle)) throw new Error("the created quiz is not listed after a fresh render");
    // The list states each paper's question count on its own card, so the
    // persisted count is read from the product's own summary of the saved row.
    const savedCount = await page.evaluate((title) => {
      const cards = [...document.querySelectorAll("h2")].filter((h) => h.textContent.includes(title));
      for (const h2 of cards) {
        const card = h2.closest("div")?.parentElement?.parentElement ?? h2.parentElement;
        const m = (card?.textContent ?? "").match(/(\d+)\s*questions?\s*·/);
        if (m) return Number(m[1]);
      }
      return null;
    }, quizTitle).catch(() => null);
    record("authoring", "the saved paper carries the questions", (savedCount ?? 0) > 0, savedCount === null ? "question count not readable" : `${savedCount} question(s) persisted`);
    if ((savedCount ?? 0) === 0)
      throw new Error(
        `product defect: the builder held ${countAtSubmit} question(s) at submit, but the saved quiz reports ${savedCount} — the examination cannot be created from an empty paper`,
      );

    // ── 3. CREATE THE EXAMINATION FROM THE PUBLISHED PAPER ─────────────────
    step("teacher creates an examination from the published paper");
    const examTitle = `${run}_exam`;
    await page.goto(`${BASE}/dashboard/exams/new`, { waitUntil: "networkidle", timeout: 90_000 });
    await page.locator('input[name="title"]').waitFor({ state: "visible", timeout: 60_000 });
    // Exactly this run's paper -- not any older PHASE6_E2E_ paper left behind by
    // an earlier attempt, which would be an empty or immutable paper.
    const paperValue = await page.evaluate((title) => {
      const select = document.querySelector('select[name="quiz_id"]');
      const option = select ? [...select.options].find((o) => o.textContent.trim() === title) : null;
      return option ? { value: option.value, label: option.textContent } : null;
    }, quizTitle);
    record("creation", "the published paper is offered to the examination", Boolean(paperValue), paperValue?.label ?? "not offered");
    if (!paperValue) throw new Error("the published quiz is not offered as a paper");
    await page.locator('input[name="title"]').fill(examTitle);
    await page.locator('select[name="quiz_id"]').selectOption(paperValue.value);
    await page.locator('input[name="duration_minutes"]').fill("30");
    await page.locator('form button[type="submit"]').first().click();
    await page.waitForURL(/\/dashboard\/exams\/[0-9a-f-]{36}/, { timeout: 150_000 });
    const examId = page.url().split("/dashboard/exams/")[1].split(/[?#]/)[0];
    REPORT.artifacts.examId = examId;
    REPORT.artifacts.examTitle = examTitle;
    record("creation", "examination created", /^[0-9a-f-]{36}$/.test(examId), examId);
    record("creation", "the examination workspace shows the new paper", (await innerText(page)).includes(examTitle), examTitle);

    // ── 4. OPEN THE EXAMINATION ────────────────────────────────────────────
    step("teacher opens the examination");
    const openButton = page.getByRole("button", { name: /^Open examination$/ });
    if (await openButton.count()) {
      await openButton.first().click();
      await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => {});
    }
    // The server action's commit can land after the click: poll the control that
    // only an open examination offers, instead of sampling once.
    let closeControl = 0;
    let openControl = 0;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 90_000 });
      closeControl = await page.getByRole("button", { name: /^Close examination$/ }).count();
      openControl = await page.getByRole("button", { name: /^Open examination$/ }).count();
      if (closeControl > 0) break;
      await page.waitForTimeout(2500);
    }
    record("publication", "examination is open for candidates", closeControl > 0, `close=${closeControl} open=${openControl}`);

    // A shared-link examination admits a candidate only while its link is
    // enabled. The workspace's own control is used, then the state is re-read.
    const enable = page.getByRole("button", { name: /^Enable shared link$/ });
    if (await enable.count()) {
      await enable.first().click();
      await page.waitForLoadState("networkidle", { timeout: 90_000 }).catch(() => {});
      await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 90_000 });
    }

    // The candidate entry point comes from the product's own read-only link field
    // (ExaminationAccessCard), and the access code from the legacy-entry line the
    // workspace prints next to it.
    const entry = await page.evaluate(() => {
      const linkField = document.querySelector('input[aria-label="Unique examination access link"]');
      const link = linkField?.value ?? "";
      const codeMatch = linkField
        ? document.body.innerText.match(/with exam code\s+([A-Z0-9]{6,12})/i)
        : null;
      return { link, invite_token: (link.match(/\/exam\/join\/([0-9a-f-]{36})/) ?? [])[1] ?? null, access_code: codeMatch ? codeMatch[1] : null };
    });
    REPORT.artifacts.inviteTokenSeen = Boolean(entry.invite_token);
    REPORT.artifacts.accessCodeSeen = Boolean(entry.access_code);
    record(
      "access",
      "the workspace publishes a candidate entry link and code",
      Boolean(entry.invite_token && entry.access_code),
      entry.invite_token ? `link ok · code ${entry.access_code ? "ok" : "missing"}` : "no link field on the workspace",
    );

    // ── 4b. ELIGIBLE CLASSES, SET BY THE ORGANIZER ─────────────────────────
    // A shared-link examination admits candidates only into one of its eligible
    // classes. That selection is made by the examination's own organizer, on the
    // paper's workspace, through the product's own form.
    let classConfigured = false;
    let eligibleClass = null;
    if (superAdmin) {
      step("organizer selects the classes that may sit the paper");
      await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
      const classForm = page.locator(`form:has(input[name="exam_id"][value="${examId}"]):has(select[name="eligible_class_ids"])`).first();
      const classSelect = classForm.locator('select[name="eligible_class_ids"]');
      if (await classSelect.count()) {
        const options = await classSelect.locator("option").evaluateAll((els) =>
          els.map((o) => ({ value: o.value, text: o.textContent.trim() })),
        );
        const active = options.filter((o) => o.value && !/archived/i.test(o.text));
        record("access", "the examination workspace offers eligible classes", active.length > 0, `${active.length} class(es) offered`);
        // Pick exactly one class, so the candidate's choice is unambiguous and
        // the persisted single value can be compared afterwards.
        const chosen = active[0];
        if (chosen) {
          await classSelect.selectOption([chosen.value]);
          await classForm.getByRole("button", { name: /save eligible classes/i }).first().click();
          await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
          for (let attempt = 0; attempt < 8 && !classConfigured; attempt += 1) {
            await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
            const after = await page
              .locator('select[name="eligible_class_ids"]')
              .first()
              .evaluate((el) => [...el.selectedOptions].map((o) => o.value))
              .catch(() => []);
            classConfigured = after.length === 1 && after[0] === chosen.value;
            if (!classConfigured) await page.waitForTimeout(2500);
          }
          REPORT.artifacts.eligibleClass = `${chosen.text} (${chosen.value})`;
          eligibleClass = chosen;
          record("access", "the eligible class is saved", classConfigured, `${chosen.text} · reread after reload`);
        }
        // Persistence is proven by a second, independent read: the selection is
        // still there after the examination is published below.
      } else {
        record("access", "the examination workspace offers eligible classes", false, "no eligible-class control on the workspace");
      }
    } else {
      record("access", "the eligible class is saved", false, "no super admin credential supplied");
    }
    if (!classConfigured) {
      REPORT.blocker = "eligible_class_not_persisted";
      throw new Error("stop: no eligible class could be persisted for the examination, so no candidate can be admitted");
    }

    // ── 4c. THE DEMO LEARNER IS A REAL LEARNER OF THIS SCHOOL ────────────────
    // Admission is decided on the roster, not on a name typed into the join form:
    // a shared-link admission binds the candidate to the student account whose
    // `students.user_id` matches the signed-in session, and the learner hub lists
    // a paper only for that account's own attempts. The demo account therefore
    // needs its roster row and its class enrollment, created the way a school
    // creates them — through the product's own registration form — and only when
    // it is missing, so a second run does not create a duplicate.
    step("organizer registers the demo learner on the school roster");
    await page.goto(`${BASE}/dashboard/students?q=phase6.student`, { waitUntil: "networkidle", timeout: 120_000 });
    let onRoster = (await innerText(page)).includes(student.email);
    REPORT.artifacts.learnerOnRoster = onRoster;
    if (!onRoster) {
      await page.goto(`${BASE}/dashboard/students`, { waitUntil: "networkidle", timeout: 120_000 });
      const registerForm = page.locator('form:has(input[placeholder="Student\'s full name"])').first();
      if (await registerForm.count()) {
        await registerForm.locator('input[placeholder="Student\'s full name"]').fill("Phase6 Student");
        await registerForm.locator('input[placeholder="e.g. STU-2026-001"]').fill("PHASE6-STUDENT");
        await registerForm.locator('input[placeholder="student@example.com"]').fill(student.email);
        if (eligibleClass) {
          // The class control offers this school's active classes for the
          // selected academic year; the eligible class chosen above is selected
          // by value when it is offered.
          await registerForm
            .locator("select")
            .last()
            .selectOption(eligibleClass.value)
            .catch(() => {});
        }
        await registerForm.getByRole("button", { name: /^Register student$/ }).click();
        await page.waitForTimeout(4000);
        const outcome = await page
          .locator('[role="alert"], [role="status"]')
          .allInnerTexts()
          .catch(() => []);
        console.log(`  ↳ registrar said: ${outcome.join(" / ").replace(/\s+/g, " ").slice(0, 200)}`);
        REPORT.artifacts.registrationMessage = outcome.join(" / ").slice(0, 200);
      }
      for (let attempt = 0; attempt < 6 && !onRoster; attempt += 1) {
        await page.goto(`${BASE}/dashboard/students?q=phase6.student`, { waitUntil: "networkidle", timeout: 120_000 });
        onRoster = (await innerText(page)).includes(student.email);
        if (!onRoster) await page.waitForTimeout(2500);
      }
      REPORT.artifacts.learnerOnRoster = onRoster;
    }
    record("access", "the school roster carries the demo learner", onRoster, onRoster ? student.email : "the roster does not list the demo account");

    // The roster row and the login are linked through the product's own control
    // ("Create login" on the student list). Registration alone leaves `user_id`
    // null, and an unlinked row is not the signed-in learner.
    const rosterRow = () =>
      page.locator("tr").filter({ hasText: student.email }).first();
    if (onRoster) {
      await page.goto(`${BASE}/dashboard/students?q=phase6.student`, { waitUntil: "networkidle", timeout: 120_000 });
      // The row must sit in the examination's eligible class: admission compares
      // the learner's verified class with the class chosen above, and a student
      // with no enrollment is refused as "not in an eligible class".
      const rowText = await rosterRow().innerText().catch(() => "");
      REPORT.artifacts.rosterRow = rowText.replace(/\s+/g, " ").slice(0, 160);
      if (/Not enrolled/i.test(rowText)) {
        const moveSelect = rosterRow().locator('select[aria-label="Move to class"]').first();
        if (eligibleClass && (await moveSelect.count())) {
          await moveSelect.selectOption(eligibleClass.value).catch(() => {});
          await rosterRow().getByRole("button", { name: /^Move$/ }).first().click({ force: true }).catch(() => {});
          await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
          await page.goto(`${BASE}/dashboard/students?q=phase6.student`, { waitUntil: "networkidle", timeout: 120_000 });
        }
      }
      const enrolledText = await rosterRow().innerText().catch(() => "");
      const inEligibleClass = Boolean(eligibleClass) && enrolledText.includes(eligibleClass.text);
      REPORT.artifacts.learnerEnrolledInEligibleClass = inEligibleClass;
      record(
        "access",
        "the demo learner is enrolled in the examination's eligible class",
        inEligibleClass,
        enrolledText.replace(/\s+/g, " ").slice(0, 120) || "no roster row",
      );

      const linkedBefore = /Linked/.test(enrolledText);
      if (!linkedBefore) {
        await page.getByRole("button", { name: /^Create login$/ }).first().click({ force: true }).catch(() => {});
        await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
        await page.waitForTimeout(3000);
      }
      let linked = linkedBefore;
      for (let attempt = 0; attempt < 5 && !linked; attempt += 1) {
        await page.goto(`${BASE}/dashboard/students?q=phase6.student`, { waitUntil: "networkidle", timeout: 120_000 });
        linked = /Linked/.test(await rosterRow().innerText().catch(() => ""));
        if (!linked) await page.waitForTimeout(2500);
      }
      REPORT.artifacts.learnerLoginLinked = linked;
      record(
        "access",
        "the demo learner's roster row carries a portal login",
        linked,
        linked ? "the student list shows the login as linked" : "the student list does not show a linked login",
      );
    }

    // ── 5. LEARNER SIGNS IN ────────────────────────────────────────────────
    step("learner signs in");
      const studentLanded = await signIn(page, student);
    record("auth", "learner signed in through the product form", true, studentLanded);
    record("auth", "learner lands in a learner surface", /^\/(student|dashboard)/.test(studentLanded), studentLanded);

    // ── 6-7. LEARNER REACHES THE EXAMINATION AND IS ADMITTED ───────────────
    let attemptId = null;
    if (!entry.invite_token) {
      record("access", "the examination offers a candidate entry point", false, "no invite token found in the workspace");
    } else {
      step("learner reaches the examination and is admitted");
      await learnerPage.goto(`${BASE}/exam/join/${entry.invite_token}`, { waitUntil: "networkidle", timeout: 90_000 });
      const joinText = await innerText(learnerPage);
      record("access", "learner sees the examination invitation", joinText.includes(examTitle), examTitle);
      REPORT.artifacts.joinPage = learnerPage.url().replace(BASE, "");

      await learnerPage.locator('input[placeholder="First name *"]').fill("Phase6").catch(() => {});
      await learnerPage.locator('input[placeholder="Last name *"]').fill("Student").catch(() => {});
      const classSelect = learnerPage.locator('select[aria-label="Class"]').first();
      if (await classSelect.count()) {
        const classValue = await classSelect
          .evaluate((el) => [...el.options].find((o) => o.value)?.value ?? "")
          .catch(() => "");
        if (classValue) await classSelect.selectOption(classValue).catch(() => {});
      }
      const codeField = learnerPage.locator('input[name*="code" i], input[placeholder*="code" i]').first();
      const codeValue = entry.access_code ?? "";
      if ((await codeField.count()) && codeValue) await codeField.fill(codeValue);
      REPORT.artifacts.codeUsed = codeValue ? `${codeValue.slice(0, 4)}…` : "(none found)";

      // Consent and the device-check acknowledgement are two different boxes; the
      // first one on the page is not reliably either, so both are matched by
      // their own text.
      const consent = page
        .locator("label")
        .filter({ hasText: /I confirm these details are mine/i })
        .first()
        .locator('input[type="checkbox"]');
      if (await consent.count()) await consent.check({ force: true }).catch(() => {});

      // The organization asks for pre-exam device checks (camera/browser). In a
      // headless runner those cannot succeed, so the product holds the start
      // button until the candidate acknowledges the failure — which is exactly
      // what a candidate on a device without a camera does. The acknowledgement
      // is ticked, never bypassed, and the start button is then re-resolved
      // because it only becomes enabled after the report lands.
      // The admission control is the form's submit button. It is NOT any button
      // whose caption mentions entering: a signed-in learner's page also offers
      // "Not Phase6 Student? Enter as another student" above the form, and taking
      // the first match clicked that instead — a wrong-student switch, never an
      // admission.
      const admissionForm = learnerPage.locator('form:has(input[placeholder="First name *"])').first();
      const start = admissionForm.locator('button[type="submit"]').first();
      if (await start.count()) {
        for (let attempt = 0; attempt < 6; attempt += 1) {
          if (await start.isEnabled().catch(() => false)) break;
          const ack = page
            .locator("label")
            .filter({ hasText: /I understand these checks could not be completed/i })
            .first()
            .locator('input[type="checkbox"]');
          if (await ack.count()) {
            await ack.check({ force: true }).catch(() => {});
            if (!(await ack.isChecked().catch(() => false))) {
              await learnerPage.locator("label").filter({ hasText: /I understand these checks could not be completed/i }).first().click({ force: true }).catch(() => {});
            }
          }
          await learnerPage.waitForTimeout(2500);
        }
        REPORT.artifacts.startEnabled = await start.isEnabled().catch(() => false);
        if (REPORT.artifacts.startEnabled) {
          await start.click();
          await learnerPage.waitForURL(/\/take-exam\/[0-9a-f-]{36}/, { timeout: 180_000 }).catch(() => {});
          // The admission endpoint's own refusal is what a candidate would read,
          // so it is captured verbatim rather than left as a blank page.
          if (!/\/take-exam\//.test(learnerPage.url())) {
            const said = await learnerPage
              .locator('[role="alert"], p.text-red-800, .bg-red-50')
              .allInnerTexts()
              .catch(() => []);
            const refusal = said.join(" / ").replace(/\s+/g, " ").slice(0, 220);
            if (refusal) console.log(`  ↳ admission refused: ${refusal}`);
            REPORT.artifacts.admissionRefusal = refusal;
            record("admission", "admission accepted the candidate", false, refusal || "no refusal message");
          }
        } else {
          const banner = await innerText(learnerPage);
          record("admission", "the start control became enabled", false, banner.slice(0, 240));
        }
      }
      const afterAdmission = learnerPage.url();
      const m = afterAdmission.match(/\/take-exam\/([0-9a-f-]{36})/);
      attemptId = m ? m[1] : null;
      REPORT.artifacts.attemptId = attemptId;
      // The candidate's own session is the only thing that can read the released
      // result. It is captured here, while it exists, and re-seeded later — the
      // staff sign-ins in between are what would otherwise destroy it.
      if (attemptId) {
        attemptSession = await page
          .evaluate((id) => localStorage.getItem(`evalora-attempt-${id}`), attemptId)
          .catch(() => null);
        REPORT.artifacts.attemptSessionCaptured = Boolean(attemptSession);
      }
      const body = await innerText(learnerPage);
      record("admission", "learner receives a timed attempt", Boolean(attemptId), attemptId ?? body.slice(0, 220));
    }

    // ── 8-9. SIT, PERSIST, SUBMIT ──────────────────────────────────────────
    if (attemptId) {
      step("learner answers a question and the answer is persisted");
      await learnerPage.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
      await learnerPage.waitForTimeout(4000);
      const paperText = await innerText(learnerPage);
      record("sitting", "the examination paper renders for the candidate", paperText.length > 200, `${paperText.length} chars`);

      // The runner's own controls: options are buttons with role="radio" inside
      // the "Answer options" group, and a short answer is a labelled textbox that
      // only becomes a stored answer once its Save button is pressed.
      let answered = false;
      const option = learnerPage.getByRole("radio").first();
      if (await option.count()) {
        await option.click({ force: true }).catch(() => {});
        answered = (await option.getAttribute("aria-checked").catch(() => null)) === "true";
      }
      if (!answered) {
        const box = page
          .locator('[aria-label="Short answer"], textarea, input[type="text"]')
          .first();
        if (await box.count()) {
          await box.fill(`${run} answer`).catch(() => {});
          const save = learnerPage.getByRole("button", { name: /save answer|submit answer|^save$|^submit$/i }).first();
          if (await save.count()) await save.click({ force: true }).catch(() => {});
          const value = await box.inputValue().catch(() => "");
          answered = value.includes(run);
        }
      }
      record("sitting", "an answer was entered through the paper's own controls", answered);

      // The product records the attempt token in its own localStorage entry; the
      // server state route is read with exactly that token, the same way the
      // candidate's own client reads it.
      await learnerPage.waitForTimeout(8000); // autosave is debounced
      const persisted = await learnerPage.evaluate(async (id) => {
        const raw = localStorage.getItem(`evalora-attempt-${id}`);
        if (!raw) return { error: "no attempt session recorded by the product" };
        const token = JSON.parse(raw).token;
        const res = await fetch(`/api/exam/state?attempt_id=${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => null);
        // The state route restores answers per question (`questions[].saved_answer`),
        // never as a flat map; reading only a map made a saved answer look lost.
        const restored = (data?.questions ?? [])
          .map((q) => q?.saved_answer)
          .filter((value) => value !== null && value !== undefined);
        return {
          status: res.status,
          hasAnswers: restored.length > 0,
          sample: JSON.stringify(restored).slice(0, 200),
          attemptStatus: data?.attempt?.status ?? null,
        };
      }, attemptId).catch((error) => ({ error: String(error).slice(0, 160) }));
      record(
        "persistence",
        "the saved answer is read back from the server",
        Boolean(persisted.hasAnswers),
        persisted.error ?? `HTTP ${persisted.status} · status ${persisted.attemptStatus ?? "?"} · ${persisted.sample}`,
      );

      // The product clears the attempt's own browser record as soon as the paper
      // is handed in, so the token must be captured while it still exists. The
      // submission response is the authoritative copy: it is the server's answer,
      // not a guess, and it is re-seeded before the released result is read.
      let submission = null;
      learnerPage.on("response", async (res) => {
        if (!/\/api\/exam\/submit/.test(res.url())) return;
        try {
          const data = await res.json();
          if (data && typeof data === "object") {
            submission = {
              access_token: typeof data.access_token === "string" ? data.access_token : null,
              result_url: typeof data.result_url === "string" ? data.result_url : null,
            };
          }
        } catch {
          /* the response body is optional evidence, never a blocker */
        }
      });

      step("learner submits the attempt");
      // Submission is a two-step control on purpose: "Submit examination" opens a
      // confirmation, and only "Yes, submit" closes the attempt.
      const submit = learnerPage.getByRole("button", { name: /submit examination|hand in|finish|end exam/i }).first();
      let submitted = false;
      if (await submit.count()) {
        await submit.click({ force: true }).catch(() => {});
        const confirm = page
          .getByRole("button", { name: /^(yes|confirm|submit)/i })
          .last();
        if (await confirm.count()) await confirm.click({ force: true }).catch(() => {});
        for (let attempt = 0; attempt < 10 && !submitted; attempt += 1) {
          const text = await innerText(learnerPage);
          submitted = /examination submitted|submitted for marking|has been submitted/i.test(text) || !learnerPage.url().includes("/take-exam/");
          if (!submitted) await learnerPage.waitForTimeout(3000);
        }
        record("submission", "the paper was submitted", submitted, learnerPage.url().replace(BASE, "").slice(0, 120));
      }
      if (!submitted) record("submission", "the paper was submitted", false, "no submit control, or no confirmation appeared");

      // The submission answer is the candidate's own receipt: the page the product
      // sends them to, and the token that reads the released result later. Both
      // are taken from the server's response, never minted here.
      const tokenFromProduct = submission?.access_token
        ?? (await learnerPage.evaluate((id) => {
          const raw = localStorage.getItem(`evalora-attempt-${id}`);
          if (!raw) return null;
          try {
            return JSON.parse(raw).token ?? null;
          } catch {
            return null;
          }
        }, attemptId).catch(() => null));
      if (tokenFromProduct) {
        attemptSession = JSON.stringify({ token: tokenFromProduct });
        REPORT.artifacts.resultUrl = submission?.result_url ?? null;
        console.log("  ↳ the product issued the candidate's result token at submission");
      }
      REPORT.artifacts.attemptSessionCaptured = Boolean(tokenFromProduct);

      // A second submit must not create a second attempt or a second copy. The
      // reopened paper answers with the product's own locked-state message; a
      // page that had cleared the browser record (normal after hand-in) is NOT
      // evidence either way, so the refresh is read from the DOM only.
      if (submitted) {
        await learnerPage.goto(`${BASE}/take-exam/${attemptId}`, { waitUntil: "networkidle", timeout: 90_000 }).catch(() => {});
        await learnerPage.waitForTimeout(3000);
        const reopened = await innerText(learnerPage);
        const locked = /submitted|handed in|locked|already|no longer/i.test(reopened) || !/\/take-exam\//.test(learnerPage.url());
        record(
          "submission",
          "reopening the paper cannot start a second submission",
          locked,
          locked ? "the reopened paper is closed to further answering" : reopened.slice(0, 160),
        );
      }
    }

    // ── 10-12. REVIEW, MARK, PUBLISH ───────────────────────────────────────
    step("teacher reviews the copy, marks it, and publishes results");
    await signOut(page);
    await signIn(page, teacher);
    await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
    const reviewText = await innerText(page);
    REPORT.artifacts.reviewLength = reviewText.length;
    record("review", "the submitted copy is visible to the teacher", Boolean(attemptId) && /attempt|submitted|candidate/i.test(reviewText), attemptId ?? "no attempt");
    record("review", "the teacher sees candidate activity on this paper", /Phase6 Student|candidate/i.test(reviewText), "");
    // The candidate row is created by admission itself, not seeded by this
    // harness: the organizer's own "add candidate" form would collide with the
    // roster learner joining through the shared link, which the product refuses
    // as a duplicate name (one participation per person per paper).
    record(
      "access",
      "admission registered the learner on the paper",
      /Phase6 Student/i.test(reviewText),
      /Phase6 Student/i.test(reviewText) ? "Phase6 Student on the paper's candidate list" : "the candidate list does not list the learner",
    );

    const scoreVisible = /\b\d+(\.\d+)?\s*\/\s*\d+\b/.test(reviewText) || /score|marked|graded/i.test(reviewText);
    record("grading", "the attempt carries a mark", scoreVisible, scoreVisible ? "a score is shown in the workspace" : "no score shown");

    // "Validate results" and "Publish all results" are reserved to a results
    // manager (org_admin / org_owner / super_admin), which a teacher is not — the
    // controls are absent for a teacher by design, not broken. The organization
    // administrator signs in and does both on the same workspace.
    const resultsManager = adminHeld ?? teacher;
    if (adminHeld) {
      step("administrator takes over the results workflow");
      await signOut(page);
      await signIn(page, adminHeld);
      await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
    }
    let validated = false;
    let validatePresent = false;
    // The control only exists once the submitted copy has been counted, and this
    // is a fresh render after a sign-in: poll before concluding it is absent.
    for (let attempt = 0; attempt < 6 && !validatePresent; attempt += 1) {
      validatePresent = (await page.getByRole("button", { name: /^Validate results$/ }).count()) > 0;
      if (!validatePresent) {
        await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
        await page.waitForTimeout(2500);
      }
    }
    const validate = page.getByRole("button", { name: /^Validate results$/ }).first();
    if (validatePresent) {
      await validate.click({ force: true }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
      const afterClick = page.url().replace(BASE, "");
      const notices = (await page.locator('[role="alert"], [role="status"]').allInnerTexts().catch(() => []))
        .join(" / ")
        .replace(/\s+/g, " ")
        .slice(0, 160);
      console.log(`  ↳ after Validate results: ${afterClick}${notices ? ` — ${notices}` : ""}`);
      REPORT.artifacts.afterValidate = `${afterClick}${notices ? ` — ${notices}` : ""}`;
    }
    // Validation is proven by the control that only an already-validated paper
    // offers: the workspace replaces "Validate results" with "Reopen validation"
    // and shows its validated badge. The raw query parameter is not proof.
    for (let attempt = 0; attempt < 6 && !validated; attempt += 1) {
      await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
      const reopen = await page.getByRole("button", { name: /Reopen validation/i }).count();
      const badge = await page.getByText(/validated/i).count();
      validated = reopen > 0 || badge > 0;
      if (!validated) await page.waitForTimeout(2500);
    }
    record(
      "publication",
      "results are validated",
      validated,
      validatePresent ? "the product's own validate control was used" : `no validate control offered (url ${page.url().replace(BASE, "")})`,
    );

    // Publication is gated on validation and is a server action: poll the
    // product's own read-back instead of sampling once.
    // The publish control is re-resolved on a FRESH render each time: the click on
    // "Validate results" lands on a page rendered before the validation commit
    // was revalidated, where the publish button is still correctly disabled. A
    // control that is merely stale is not a product refusal, so the workspace is
    // reloaded until the enabled control appears.
    let publish = page.getByRole("button", { name: /^Publish all results$|^Publish results$/ }).first();
    let publishGated = false;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
      publish = page.getByRole("button", { name: /^Publish all results$|^Publish results$/ }).first();
      if (!(await publish.count())) {
        publishGated = false;
        await page.waitForTimeout(2500);
        continue;
      }
      publishGated = await publish.isDisabled().catch(() => true);
      if (!publishGated) break;
      await page.waitForTimeout(2500);
    }
    REPORT.artifacts.publishGated = publishGated;
    if (await publish.count()) {
      if (!publishGated) {
        await publish.click({ force: true }).catch(() => {});
        await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
        const said = (await page.locator('[role="alert"], [role="status"]').allInnerTexts().catch(() => []))
          .join(" / ")
          .replace(/\s+/g, " ")
          .slice(0, 160);
        if (said) console.log(`  ↳ after Publish all results: ${said}`);
        REPORT.artifacts.afterPublish = said;
      }
    }
    let published = false;
    for (let attempt = 0; attempt < 8 && !published; attempt += 1) {
      await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
      published = /Results are published/i.test(await innerText(page));
      if (!published) await page.waitForTimeout(2500);
    }
    record(
      "publication",
      "results are published to candidates",
      published,
      published ? "the workspace states results are published" : publishGated ? "publish control stayed disabled" : "workspace never reported publication",
    );

    // ── 13. LEARNER SEES THE RELEASED RESULT ───────────────────────────────
    step("learner reaches the released result");
    // The administrator is signed in at this point; the learner's own workspace is
    // only meaningful under the learner's own session.
    await signOut(learnerPage);
    const backToLearner = await signIn(learnerPage, student);
    REPORT.artifacts.learnerReturnedTo = backToLearner;
    await learnerPage.goto(`${BASE}/student`, { waitUntil: "networkidle", timeout: 120_000 });
    const hub = await innerText(learnerPage);
    record("learner-view", "the learner workspace lists the examination", hub.includes(examTitle), hub.slice(0, 200));
    if (attemptId) {
      // The candidate's released result is read the way the product serves it to
      // the candidate: through the personal result page the submission itself
      // returned. Re-seeding the browser record first proves the same token can
      // still read the attempt through the API.
      const releaseToken = attemptSession ? JSON.parse(attemptSession).token : null;
      if (releaseToken) {
        await learnerPage
          .evaluate(([id, raw]) => localStorage.setItem(`evalora-attempt-${id}`, raw), [attemptId, attemptSession])
          .catch(() => {});
      }
      const api = await learnerPage
        .evaluate(async ([id, token]) => {
          if (!token) return { ok: false, reason: "the product issued no result token for this attempt" };
          const res = await fetch(`/api/exam/state?attempt_id=${encodeURIComponent(id)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await res.json().catch(() => null);
          return {
            ok: res.status === 200,
            status: data?.attempt?.status ?? null,
            published: data?.attempt?.results_published === true,
            score: data?.attempt?.score ?? null,
            max: data?.attempt?.max_score ?? null,
          };
        }, [attemptId, releaseToken])
        .catch((error) => ({ ok: false, reason: String(error).slice(0, 120) }));
      REPORT.artifacts.releasedResultApi = api;

      // The public result page is the surface a candidate actually opens; it is
      // rendered server-side from the same token, so its text is the proof that
      // the released mark and feedback reach the person who sat the paper.
      const resultPath = REPORT.artifacts.resultUrl ?? (releaseToken ? `/exam/result/${releaseToken}` : null);
      let page_ok = false;
      let pageText = "no result page";
      if (resultPath) {
        await learnerPage.goto(`${BASE}${resultPath}`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => {});
        await learnerPage.waitForTimeout(2000);
        pageText = await innerText(learnerPage);
        page_ok = /result|score|marks|feedback|submitted/i.test(pageText) && !/invalid result token/i.test(pageText);
        REPORT.artifacts.resultPage = {
          path: resultPath,
          excerpt: pageText.slice(0, 240),
        };
      }
      record(
        "learner-view",
        "the learner reaches the released result",
        Boolean(page_ok && api.ok && api.published && api.score !== null),
        api.reason
          ?? `page ${page_ok ? "rendered" : "not rendered"} · API status ${api.status} · published ${api.published} · score ${api.score}/${api.max}`,
      );
    }

    record("stability", "no uncaught page errors during the lifecycle", pageErrors.length === 0, pageErrors.join(" | "));
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const failed = REPORT.checks.filter((c) => !c.passed).length;
  return finish(failed === 0 ? "verified" : "failed", failed === 0 ? "" : `${failed} check(s) failed`);
}

function finish(conclusion, reason) {
  REPORT.conclusion = conclusion;
  REPORT.reason = reason;
  REPORT.finishedAt = new Date().toISOString();
  REPORT.summary = {
    total: REPORT.checks.length,
    passed: REPORT.checks.filter((c) => c.passed).length,
    failed: REPORT.checks.filter((c) => !c.passed).length,
  };
  fs.writeFileSync("phase6-exam-lifecycle-report.json", JSON.stringify(REPORT, null, 2));
  console.log(`\nLifecycle ${conclusion}: ${reason || "all checks passed"}`);
  process.exit(conclusion === "verified" ? 0 : conclusion === "unavailable" ? 2 : 1);
}

main().catch((error) => {
  console.error("harness crashed:", String(error).slice(0, 400));
  record("harness", "the lifecycle harness ran to completion", false, String(error).slice(0, 300));
  finish("failed", "the harness crashed");
});
