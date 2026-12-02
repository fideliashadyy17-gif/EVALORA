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

/** Sign in through the product's own form. No token minting, no cookie writing. */
async function signIn(page, who) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const email = page.locator('input[type="email"]').first();
  await email.waitFor({ state: "visible", timeout: 60_000 });
  await email.fill(who.email);
  await page.locator('input[type="password"]').first().fill(who.password);
  await page.locator('form button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.startsWith("/login"), null, { timeout: 90_000 }).catch(async () => {
    const text = await page.locator("form").first().innerText().catch(() => "");
    throw new Error(`sign-in rejected for ${who.email} — ${text.replace(/\s+/g, " ").slice(0, 140)}`);
  });
  await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => {});
  return page.url().replace(BASE, "");
}

async function signOut(page) {
  await page.context().clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => {});
}

async function main() {
  const teacher = creds("teacher");
  const student = creds("student");
  const superAdmin = creds("super_admin");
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
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 200)));

  const run = `${TAG}_${stamp()}`;
  REPORT.artifacts.runTag = run;

  try {
    // ── 1 ──────────────────────────────────────────────────────────────────
    step("teacher signs in");
    record("auth", "teacher signed in through the product form", true, await signIn(page, teacher));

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
    const filterBox = page.getByPlaceholder("Filter questions…");
    await filterBox.fill("prime number");
    await page.waitForTimeout(800);
    const filtered = page.locator("button").filter({ hasText: /click to add/i });
    const filteredCount = await filtered.count();
    record("authoring", "the builder can narrow the bank to a never-used question", filteredCount > 0, `${filteredCount} match(es) for 'prime number'`);
    if (filteredCount === 0) throw new Error("no never-used published question is offered by the builder filter");
    const card = filtered.first();
    await card.scrollIntoViewIfNeeded().catch(() => {});
    await card.click({ force: true }).catch(() => {});
    await page.waitForTimeout(700);
    if ((await selectedCount()) === 0) {
      await card.click({ force: true }).catch(() => {});
      await page.waitForTimeout(900);
    }
    const inQuiz = await selectedCount();
    record("authoring", "the paper carries the chosen bank questions", inQuiz > 0, `${inQuiz} question(s) in the quiz`);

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
    const stayedOnBuilder = await page
      .waitForURL(/\/dashboard\/quizzes(\?|$)/, { timeout: 120_000 })
      .then(() => false)
      .catch(() => true);
    if (stayedOnBuilder) {
      const alert = await page
        .evaluate(() => {
          const el = document.querySelector('[role="alert"], .bg-red-50, p.text-red-800');
          return el ? el.textContent.trim().slice(0, 300) : "";
        })
        .catch(() => "");
      const fallback = (await innerText(page)).slice(0, 300);
      record("authoring", "the product accepted the paper save", false, alert || fallback);
      throw new Error(`the product rejected the paper save: ${alert || fallback}`);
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

    // ── 4b. ELIGIBLE CLASS, SET BY THE SUPER ADMIN ─────────────────────────
    // A shared-link examination admits candidates only into an eligible class; a
    // paper without one can never be entered ("No eligible class is configured").
    // The platform console is the surface that owns that setting, so it is set
    // there, by the super admin, through the product's own form.
    let classConfigured = false;
    let classCouldBeLinked = true;
    if (superAdmin) {
      step("super admin makes the examination reachable by a class");
      await signOut(page);
      await signIn(page, superAdmin);
      await page.goto(`${BASE}/admin/examinations/invitations?exam=${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
      const form = page.locator(`form:has(input[name="exam_id"][value="${examId}"]):has(select[name="eligible_class_ids"])`).first();
      const classSelect = form.locator('select[name="eligible_class_ids"]');
      if (await classSelect.count()) {
        const options = await classSelect.locator("option").allInnerTexts();
        const value = await classSelect.locator("option").first().getAttribute("value");
        if (value) {
          await classSelect.selectOption([value]);
          await form.locator('select[name="shared_link_enabled"]').selectOption("1").catch(() => {});
          await form.getByRole("button", { name: /save/i }).first().click();
          await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
          // The action is a server action; its commit can land a moment after the
          // click. Poll the product's own form until the choice is persisted.
          for (let attempt = 0; attempt < 8 && !classConfigured; attempt += 1) {
            await page.goto(`${BASE}/admin/examinations/invitations?exam=${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
            const after = await page
              .locator(`form:has(select[name="eligible_class_ids"]) select[name="eligible_class_ids"]`)
              .first()
              .evaluate((el) => [...el.selectedOptions].map((o) => o.value))
              .catch(() => []);
            classConfigured = after.includes(value);
            if (!classConfigured) await page.waitForTimeout(2500);
          }
          record("access", "an eligible class is set for the examination", classConfigured, `${options.length} class(es) offered`);
        } else {
          record("access", "an eligible class is set for the examination", false, "the console offers no class");
        }
      } else {
        record("access", "an eligible class is set for the examination", false, "no eligible-class control on the invitations page");
      }
    } else {
      record("access", "an eligible class is set for the examination", false, "no super admin credential supplied");
      classCouldBeLinked = false;
    }

    // The examination row itself carries `class_id`, but nothing in the product
    // links a created examination to a class: creation writes `class_id: null`,
    // the Super Admin console only *restricts* access to already-linked classes
    // (`eligible_class_ids` filters; it never links), and only a competition
    // event or a seeded fixture can write `exams.class_id`. A paper created in
    // the product therefore reports "No eligible class is configured" and no
    // candidate can ever be admitted. This is recorded as a product defect and
    // the run stops here rather than inventing a link by writing production
    // data with a service role the product itself never uses.
    if (!classConfigured && classCouldBeLinked) {
      record(
        "admission",
        "a newly created examination can be entered by a candidate",
        false,
        "BLOCKED — product defect: exams.class_id has no authoring surface, " +
          "so a created paper has no linkable class and admission refuses every candidate " +
          "(join page: 'No eligible class is configured')",
      );
      REPORT.blocker = "exams_class_id_not_linkable_from_the_product";
      throw new Error(
        "stop: the examination cannot be linked to a class through any product surface, so steps 6-13 cannot be executed",
      );
    }

    // ── 5. LEARNER SIGNS IN ────────────────────────────────────────────────
    step("learner signs in");
    await signOut(page);
    const studentLanded = await signIn(page, student);
    record("auth", "learner signed in through the product form", true, studentLanded);
    record("auth", "learner lands in a learner surface", /^\/(student|dashboard)/.test(studentLanded), studentLanded);

    // ── 6-7. LEARNER REACHES THE EXAMINATION AND IS ADMITTED ───────────────
    let attemptId = null;
    if (!entry.invite_token) {
      record("access", "the examination offers a candidate entry point", false, "no invite token found in the workspace");
    } else {
      step("learner reaches the examination and is admitted");
      await page.goto(`${BASE}/exam/join/${entry.invite_token}`, { waitUntil: "networkidle", timeout: 90_000 });
      const joinText = await innerText(page);
      record("access", "learner sees the examination invitation", joinText.includes(examTitle), examTitle);
      REPORT.artifacts.joinPage = page.url().replace(BASE, "");

      await page.locator('input[placeholder="First name *"]').fill("Phase6").catch(() => {});
      await page.locator('input[placeholder="Last name *"]').fill("Learner").catch(() => {});
      const classSelect = page.locator("form select").first();
      if (await classSelect.count()) {
        const classValue = await classSelect
          .evaluate((el) => [...el.options].find((o) => o.value)?.value ?? "")
          .catch(() => "");
        if (classValue) await classSelect.selectOption(classValue).catch(() => {});
      }
      const codeField = page.locator('input[name*="code" i], input[placeholder*="code" i]').first();
      const codeValue = entry.access_code ?? "";
      if ((await codeField.count()) && codeValue) await codeField.fill(codeValue);
      REPORT.artifacts.codeUsed = codeValue ? `${codeValue.slice(0, 4)}…` : "(none found)";

      const consent = page.locator('input[type="checkbox"]').first();
      if (await consent.count()) await consent.check({ force: true }).catch(() => {});
      const start = page.getByRole("button", { name: /start|begin|enter|continue|access|join/i }).first();
      if (await start.count()) {
        await start.click();
        await page.waitForURL(/\/take-exam\/[0-9a-f-]{36}/, { timeout: 150_000 }).catch(() => {});
      }
      const afterAdmission = page.url();
      const m = afterAdmission.match(/\/take-exam\/([0-9a-f-]{36})/);
      attemptId = m ? m[1] : null;
      REPORT.artifacts.attemptId = attemptId;
      const body = await innerText(page);
      record("admission", "learner receives a timed attempt", Boolean(attemptId), attemptId ?? body.slice(0, 220));
    }

    // ── 8-9. SIT, PERSIST, SUBMIT ──────────────────────────────────────────
    if (attemptId) {
      step("learner answers a question and the answer is persisted");
      await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
      await page.waitForTimeout(4000);
      const paperText = await innerText(page);
      record("sitting", "the examination paper renders for the candidate", paperText.length > 200, `${paperText.length} chars`);

      const option = page.locator('input[type="radio"], input[type="checkbox"]').first();
      let answered = false;
      if (await option.count()) {
        await option.check({ force: true }).catch(() => {});
        answered = await option.isChecked().catch(() => false);
      }
      if (!answered) {
        const box = page.locator("textarea").first();
        if (await box.count()) {
          await box.fill(`${run} answer`);
          answered = (await box.inputValue().catch(() => "")).includes(run);
        }
      }
      record("sitting", "an answer was entered through the paper's own controls", answered);

      // The product records the attempt token in its own localStorage entry; the
      // server state route is read with exactly that token, the same way the
      // candidate's own client reads it.
      await page.waitForTimeout(8000); // autosave is debounced
      const persisted = await page.evaluate(async (id) => {
        const raw = localStorage.getItem(`evalora-attempt-${id}`);
        if (!raw) return { error: "no attempt session recorded by the product" };
        const token = JSON.parse(raw).token;
        const res = await fetch(`/api/exam/state?attempt_id=${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => null);
        const answers = data?.answers ?? data?.state?.answers ?? null;
        return { status: res.status, hasAnswers: Boolean(answers && Object.keys(answers).length), sample: JSON.stringify(answers ?? null).slice(0, 200) };
      }, attemptId).catch((error) => ({ error: String(error).slice(0, 160) }));
      record(
        "persistence",
        "the saved answer is read back from the server",
        Boolean(persisted.hasAnswers),
        persisted.error ?? `HTTP ${persisted.status} · ${persisted.sample}`,
      );

      step("learner submits the attempt");
      const submit = page.getByRole("button", { name: /submit|hand in|finish|end exam/i }).first();
      let submitted = false;
      if (await submit.count()) {
        await submit.click().catch(() => {});
        const confirm = page.getByRole("button", { name: /^(submit|confirm|hand in|yes)/i }).first();
        if (await confirm.count()) await confirm.click().catch(() => {});
        await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
        const text = await innerText(page);
        submitted = /submitted|handed in|received|thank/i.test(text) || !page.url().includes("/take-exam/");
        record("submission", "the paper was submitted", submitted, page.url().replace(BASE, "").slice(0, 120));
      }
      if (!submitted) record("submission", "the paper was submitted", false, "no submit control, or no confirmation appeared");
    }

    // ── 10-12. REVIEW, MARK, PUBLISH ───────────────────────────────────────
    step("teacher reviews the copy, marks it, and publishes results");
    await signOut(page);
    await signIn(page, teacher);
    await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
    const reviewText = await innerText(page);
    REPORT.artifacts.reviewLength = reviewText.length;
    record("review", "the submitted copy is visible to the teacher", Boolean(attemptId) && /attempt|submitted|candidate/i.test(reviewText), attemptId ?? "no attempt");
    record("review", "the teacher sees candidate activity on this paper", /Phase6 Learner|candidate/i.test(reviewText), "");

    const scoreVisible = /\b\d+(\.\d+)?\s*\/\s*\d+\b/.test(reviewText) || /score|marked|graded/i.test(reviewText);
    record("grading", "the attempt carries a mark", scoreVisible, scoreVisible ? "a score is shown in the workspace" : "no score shown");

    const validate = page.getByRole("button", { name: /^Validate results$/ });
    if (await validate.count()) {
      await validate.first().click();
      await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
    }
    await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
    record("publication", "results are validated", /validated/i.test(await innerText(page)));

    const publish = page.getByRole("button", { name: /^Publish all results$|^Publish results$/ }).first();
    if (await publish.count()) {
      await publish.click({ force: true }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => {});
    }
    await page.goto(`${BASE}/dashboard/exams/${examId}`, { waitUntil: "networkidle", timeout: 120_000 });
    record("publication", "results are published to candidates", /Results are published|visible to candidates|Results Published/i.test(await innerText(page)));

    // ── 13. LEARNER SEES THE RELEASED RESULT ───────────────────────────────
    step("learner reaches the released result");
    await signOut(page);
    await signIn(page, student);
    await page.goto(`${BASE}/student`, { waitUntil: "networkidle", timeout: 120_000 });
    const hub = await innerText(page);
    record("learner-view", "the learner workspace lists the examination", hub.includes(examTitle), hub.slice(0, 200));
    if (attemptId) {
      await page.goto(`${BASE}/student/results/${attemptId}`, { waitUntil: "networkidle", timeout: 120_000 });
      const resultText = await innerText(page);
      record("learner-view", "the learner reaches the published result", resultText.length > 150, resultText.slice(0, 200));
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
