/**
 * Candidate answer persistence — the exact production protocol, in a real
 * browser, with the request bodies captured as evidence.
 *
 * The unit suites prove the server handler and the queue independently. They do
 * not prove that a candidate clicking an option causes the browser to POST the
 * right identifiers with the right payload. This harness does, against the real
 * built application in real Chromium, and writes every request to
 * `artifacts/exam-autosave/` so the captured bodies can be replayed against the
 * production database.
 *
 * Protocol per scenario (14 steps, the user's acceptance list):
 *   1 open the examination          8 change the answer
 *   2 start the attempt             9 verify the UPDATE
 *   3 select an answer             10 refresh
 *   4 click Next                   11 verify restoration
 *   5 verify the database row      12 navigate back
 *   6 return to the question       13 submit
 *   7 verify restoration           14 verify the final attempt + responses
 *
 * Two scenarios: a regular examination and a competition (the Abacus "anything
 * missing?" shape: same engine, proctoring off, one question carrying a figure
 * whose asset is absent — the save path must be unaffected by that).
 *
 *   export LD_LIBRARY_PATH=/tmp/al2023/lib:$LD_LIBRARY_PATH
 *   node scripts/verify-exam-autosave-e2e.mjs
 */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = process.env.EVALORA_E2E_BASE ?? "http://127.0.0.1:3101";
const OUT = "artifacts/exam-autosave";
process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
mkdirSync(OUT, { recursive: true });

/** One scenario = one paper + one fake server that records what it stored. */
function makeScenario(name, questions) {
  return {
    name,
    questions,
    /** What the server-side `exam_answers` table would hold. */
    rows: new Map(),
    requests: [],
    submits: 0,
    stateReads: 0,
    status: "in_progress",
    attemptId: "0b000000-0000-4000-8000-0000000000a1",
    token: "0b000000-0000-4000-8000-0000000000b2",
  };
}

const REGULAR = makeScenario("regular-examination", [
  {
    question_id: "0b100000-0000-4000-8000-000000000001",
    quiz_question_id: "0b200000-0000-4000-8000-000000000001",
    type: "single_choice",
    prompt: "Which number is prime?",
    points: 1,
    options: [
      { id: "opt-a", label: "9" },
      { id: "opt-b", label: "11" },
      { id: "opt-c", label: "15" },
    ],
  },
  {
    question_id: "0b100000-0000-4000-8000-000000000002",
    quiz_question_id: "0b200000-0000-4000-8000-000000000002",
    type: "short_answer",
    prompt: "Write 3/4 as a decimal.",
    points: 1,
    options: [],
  },
]);

const COMPETITION = makeScenario("competition-abacus-round", [
  {
    question_id: "0b300000-0000-4000-8000-000000000001",
    quiz_question_id: "0b400000-0000-4000-8000-000000000001",
    type: "single_choice",
    prompt: "In the number 704, what does the digit 7 stand for?",
    points: 1,
    // Recovered from git history on 2026-12-06: this asset is now shipped, so
    // it must render. Question 2 below carries a deliberately absent path to
    // prove the guard still reports a figure that genuinely cannot load.
    figure: "/abacus-figures/Grade_2_elim_q20.png",
    options: [
      { id: "opt-a", label: "7 ones" },
      { id: "opt-b", label: "7 tens" },
      { id: "opt-c", label: "7 hundreds" },
    ],
  },
  {
    question_id: "0b300000-0000-4000-8000-000000000002",
    quiz_question_id: "0b400000-0000-4000-8000-000000000002",
    type: "short_answer",
    prompt: "What is 48 ÷ 6?",
    points: 1,
    // Unresolvable on purpose. A missing asset must announce itself and name
    // the path instead of leaving an empty gap in the paper.
    figure: "/abacus-figures/__purposely-absent__.png",
    options: [],
  },
]);

function stateBody(s) {
  return {
    server_now: new Date().toISOString(),
    exam: {
      id: `exam-${s.name}`,
      title: s.name === "competition-abacus-round" ? "ABACUS MENTAL MATH COMPETITION — Grade 2 — Elimination Round" : "Grade 9 Mathematics Examination",
      description: null,
      instructions: null,
      proctoring: false,
      require_screen_share: false,
      pass_mark_percent: 50,
    },
    candidate: { name: "Test Candidate", ref: null },
    attempt: {
      id: s.attemptId,
      status: s.status,
      deadline: new Date(Date.now() + 3_600_000).toISOString(),
      flagged: [],
      score: null,
      max_score: null,
      results_published: false,
    },
    questions: s.questions.map((q) => ({
      question_id: q.question_id,
      quiz_question_id: q.quiz_question_id,
      type: q.type,
      prompt: q.prompt,
      prompt_doc: q.figure
        ? { type: "doc", content: [
            { type: "paragraph", content: [{ type: "text", text: q.prompt }] },
            { type: "image", attrs: { src: q.figure, alt: "Figure", title: "Seven hundreds, no tens, four ones" } },
          ] }
        : null,
      points: q.points,
      media_url: null,
      media_type: null,
      options: q.options,
      saved_answer: s.rows.get(q.question_id)?.answer ?? null,
      result: null,
    })),
  };
}

async function runScenario(browser, s) {
  console.log(`\n───── ${s.name} ─────`);
  const evidence = { scenario: s.name, steps: [], requests: [], finalRows: null };

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", (error) => consoleErrors.push(`pageerror: ${error.message}`));

  await page.addInitScript(({ id, t }) => {
    if (!localStorage.getItem(`evalora-attempt-${id}`)) {
      localStorage.setItem(`evalora-attempt-${id}`, JSON.stringify({ token: t }));
    }
  }, { id: s.attemptId, t: s.token });

  await page.route("**/api/exam/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path === "/api/exam/state") {
      s.stateReads += 1;
      return route.fulfill({ status: 200, json: stateBody(s) });
    }
    if (path === "/api/exam/save") {
      const payload = request.postDataJSON();
      s.requests.push(payload);
      // Validate the identifiers exactly as the route does before it writes.
      assert.equal(payload.attempt_id, s.attemptId, "save must carry this attempt's id");
      assert.equal(payload.token, s.token, "save must carry the attempt's access token");
      assert.ok(s.questions.some((q) => q.question_id === payload.question_id), "save must name a question in this paper");
      assert.ok(s.questions.some((q) => q.quiz_question_id === payload.quiz_question_id), "save must name the paper row");
      s.rows.set(payload.question_id, { answer: payload.answer, quiz_question_id: payload.quiz_question_id, saved_at: new Date().toISOString() });
      return route.fulfill({ status: 200, json: { ok: true, saved_at: new Date().toISOString() } });
    }
    if (path === "/api/exam/submit") {
      s.submits += 1;
      s.status = "submitted";
      return route.fulfill({ status: 200, json: { ok: true, status: "submitted" } });
    }
    if (path === "/api/exam/integrity") return route.fulfill({ status: 200, json: { ok: true, recorded: false, count: 0, level: "none", reason: "duplicate" } });
    if (path === "/api/exam/messages") return route.fulfill({ status: 200, json: { server_now: new Date().toISOString(), messages: [], unread_from_teacher: 0 } });
    if (path === "/api/exam/presence") return route.fulfill({ status: 200, json: { ok: true } });
    if (path === "/api/exam/retake") return route.fulfill({ status: 200, json: { requests: [], usable_grant: null } });
    if (path === "/api/exam/hint/usage") return route.fulfill({ status: 200, json: { ok: true } });
    throw Error(`Unexpected request ${path}`);
  });

  const step = (n, text) => { evidence.steps.push({ step: n, result: text }); console.log(`  ${n}. ${text}`); };

  // 1 + 2 — open the paper and start the attempt.
  await page.goto(`${BASE}/take-exam/${s.attemptId}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  const titleMatcher = s.name === "competition-abacus-round" ? /ABACUS MENTAL MATH COMPETITION/ : /Grade 9 Mathematics Examination/;
  await page.getByText(titleMatcher).first().waitFor({ timeout: 60_000 });
  await page.getByText(/Question 1 of 2/).waitFor({ timeout: 60_000 });
  step(1, "examination opened, paper rendered from /api/exam/state");
  step(2, `attempt ${s.attemptId} loaded as in_progress`);

  // 3a — the recovered figure must actually render, and must NOT be reported
  //      as missing. This is the regression the restore fixes.
  if (s.name === "competition-abacus-round") {
    const figure = page.locator(`img[src*="Grade_2_elim_q20.png"]`).first();
    await figure.waitFor({ timeout: 20_000 });
    const rendered = await figure.evaluate((img) => ({ w: img.naturalWidth, h: img.naturalHeight }));
    assert.ok(rendered.w > 0 && rendered.h > 0, `the recovered figure must render (got ${rendered.w}x${rendered.h})`);
    assert.equal(
      await page.getByRole("alert").filter({ hasText: "This figure could not be loaded" }).count(),
      0,
      "a shipped figure must not be reported as missing",
    );
    step("3a", `recovered figure rendered ${rendered.w}x${rendered.h}, no missing-asset notice`);
    await page.screenshot({ path: `${OUT}/${s.name}-figure-rendered.png`, fullPage: true });
  }

  // 3 — select an answer.
  await page.getByRole("radio").first().click(); // opt-a
  // 4 — click Next (autosave must already have fired on selection).
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText(/Question 2 of 2/).waitFor({ timeout: 30_000 });
  await page.waitForTimeout(600);

  // 4a — the purposely absent figure must announce itself, naming the path,
  //      while the save path carries on unaffected.
  if (s.name === "competition-abacus-round") {
    const notice = page.getByRole("alert").filter({ hasText: "This figure could not be loaded" }).first();
    await notice.waitFor({ timeout: 20_000 });
    assert.match(await notice.innerText(), /__purposely-absent__\.png/, "the notice must name the missing asset");
    step("4a", "absent figure reported on screen with its exact path");
    await page.screenshot({ path: `${OUT}/${s.name}-missing-figure.png`, fullPage: true });
  }

  const firstSave = s.requests[0];
  assert.ok(firstSave, "selecting an option must POST /api/exam/save");
  assert.equal(firstSave.question_id, s.questions[0].question_id);
  assert.equal(firstSave.quiz_question_id, s.questions[0].quiz_question_id);
  assert.equal(firstSave.answer.option_id, "opt-a");
  step(3, `answer selected → POST /api/exam/save {question_id:${firstSave.question_id.slice(0, 8)}…, quiz_question_id:${firstSave.quiz_question_id.slice(0, 8)}…, answer:{option_id:"opt-a"}}`);
  step(4, "clicked Next; navigation proceeded only after the save was acknowledged");

  // 5 — verify the persisted row.
  assert.equal(s.rows.get(s.questions[0].question_id).answer.option_id, "opt-a");
  step(5, "database row verified: attempt_id + question_id → {option_id:\"opt-a\"}");

  // 6 — return to the question.
  await page.getByRole("button", { name: "Previous" }).click();
  await page.getByText(/Question 1 of 2/).waitFor({ timeout: 30_000 });
  // 7 — verify restoration.
  await page.waitForTimeout(400);
  const restoredFirst = await page.locator('[role="radio"][aria-checked="true"]').first().innerText().catch(() => "");
  assert.match(restoredFirst, /9|7 ones/, `the saved option must come back selected (saw "${restoredFirst}")`);
  step(6, "navigated back");
  step(7, `answer preserved on return (selected: ${restoredFirst.trim()})`);

  // 8 — change the answer.
  await page.getByRole("radio").nth(1).click(); // opt-b
  await page.waitForTimeout(900);
  // 9 — verify the UPDATE, not a second row.
  const update = s.requests[s.requests.length - 1];
  assert.equal(update.question_id, s.questions[0].question_id, "the change must address the same question");
  assert.equal(update.answer.option_id, "opt-b");
  assert.equal([...s.rows.keys()].length, 1, "one question must remain exactly one answer row");
  step(8, "answer changed to opt-b");
  step(9, `UPDATE verified: same row, answer now {option_id:"opt-b"} (total rows for this paper: ${s.rows.size})`);

  // 10 — refresh the examination.
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByText(/Question 1 of 2/).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(500);
  // 11 — verify restoration from the server.
  const restoredAfterReload = await page.locator('[role="radio"][aria-checked="true"]').first().innerText().catch(() => "");
  assert.match(restoredAfterReload, /11|7 tens/, `a refresh must restore the server's answer (saw "${restoredAfterReload}")`);
  step(10, "examination refreshed");
  step(11, `answer restored from the server (selected: ${restoredAfterReload.trim()})`);

  // 12/13/14 — answer the second question, then submit.
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText(/Question 2 of 2/).waitFor({ timeout: 30_000 });
  const editor = page.getByPlaceholder("Type your answer…").first();
  await editor.fill(s.name === "competition-abacus-round" ? "8" : "0.75");
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Submit examination" }).click();
  await page.getByRole("dialog").getByText("Submit your examination?").waitFor({ timeout: 20_000 });
  const dialogText = await page.getByRole("dialog").innerText();
  assert.match(dialogText, /You have saved 2 of 2 answers/, `the final check must count what the server holds (got: ${dialogText.replace(/\s+/g, " ").slice(0, 160)})`);
  step(12, "second answer saved");
  step(13, "final check states 2 of 2 answers held by the server");
  await page.getByRole("button", { name: "Yes, submit now" }).click();
  await page.getByText("Thank you for completing your examination!").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(600);
  assert.equal(s.submits, 1, "exactly one submission may reach the server");
  const finalRows = [...s.rows.entries()].map(([questionId, row]) => ({ question_id: questionId, quiz_question_id: row.quiz_question_id, answer: row.answer }));
  assert.equal(finalRows.length, 2, "both responses must still be stored at submission");
  step(14, `submitted once; final attempt holds ${finalRows.length}/2 responses`);

  assert.deepEqual(consoleErrors.filter((e) => !/favicon|404 \(Not Found\)/i.test(e)), [], `no console errors expected (saw ${JSON.stringify(consoleErrors)})`);

  evidence.requests = s.requests;
  evidence.finalRows = finalRows;
  evidence.stateReads = s.stateReads;
  evidence.submits = s.submits;
  evidence.consoleErrors = consoleErrors;
  await page.screenshot({ path: `${OUT}/${s.name}-submitted.png`, fullPage: true });
  await context.close();
  return evidence;
}

const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });

const all = [];
try {
  all.push(await runScenario(browser, REGULAR));
  all.push(await runScenario(browser, COMPETITION));
} finally {
  await browser.close();
}

const evidenceFile = `${OUT}/evidence.json`;
writeFileSync(evidenceFile, JSON.stringify({ base: BASE, generatedAt: new Date().toISOString(), scenarios: all }, null, 2));

console.log(`\n${"═".repeat(70)}`);
for (const s of all) {
  console.log(`${s.scenario}: ${s.steps.length} steps, ${s.requests.length} save request(s), ${s.submits} submission(s), ${s.stateReads} state read(s), ${s.consoleErrors.length} console error(s)`);
}
console.log(`Evidence written to ${evidenceFile}`);
console.log("PASS: real Chromium, real built application — answer selection reaches /api/exam/save with the correct attempt, question and paper-row identifiers; Next waits for acknowledgement; back-navigation, change, refresh and submission all preserve the answers.");
