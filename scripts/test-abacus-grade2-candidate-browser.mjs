// Real-Chromium regression for the Grade 2 Abacus competition candidate flow.
//
// This is deliberately a candidate-safe fixture: it drives the production
// paper UI, intercepts every candidate API call and never reads production
// questions, answer keys or explanations. Each stage proves selection, a
// failed save that blocks Next, retry/reconnect, back navigation, replacement
// selection, page-refresh restoration and inclusion in final submission.

import assert from "node:assert/strict";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const executablePath = await chromium.executablePath();
process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });
// Sparticuz Chromium runs with --single-process. Reuse one context for the
// four independent candidate pages; each has a distinct attempt and token.
const context = await browser.newContext();

const stages = ["Elimination", "Quarter-Final", "Semi-Final", "Final"];

function uuid(n) {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

async function runStage(stage, ordinal) {
  const attemptId = uuid(100 + ordinal);
  const token = uuid(200 + ordinal);
  const questionIds = [uuid(300 + ordinal * 10), uuid(301 + ordinal * 10)];
  const optionIds = [uuid(400 + ordinal * 10), uuid(401 + ordinal * 10), uuid(402 + ordinal * 10), uuid(403 + ordinal * 10)];
  const title = `ABACUS MENTAL MATH COMPETITION · Grade 2 · ${stage}`;
  const server = { online: false, answers: {}, saves: 0, submits: 0, status: "in_progress" };

  const responseState = () => ({
    server_now: new Date().toISOString(),
    exam: { id: uuid(500 + ordinal), title, description: null, instructions: null, proctoring: false, require_screen_share: false, pass_mark_percent: 50 },
    candidate: { name: "Grade 2 fixture candidate", ref: null },
    attempt: { id: attemptId, status: server.status, deadline: new Date(Date.now() + 3_600_000).toISOString(), flagged: [], score: null, max_score: null, results_published: false },
    questions: questionIds.map((questionId, index) => ({
      question_id: questionId,
      quiz_question_id: uuid(600 + ordinal * 10 + index),
      type: "single_choice",
      prompt: `Mental-math question ${index + 1}`,
      points: 1,
      media_url: null,
      media_type: null,
      options: [
        { id: optionIds[index * 2], label: "Choice A" },
        { id: optionIds[index * 2 + 1], label: "Choice B" },
      ],
      saved_answer: server.answers[questionId] ?? null,
      result: null,
    })),
  });

  const page = await context.newPage();
  await page.addInitScript(({ id, candidateToken }) => {
    localStorage.setItem(`evalora-attempt-${id}`, JSON.stringify({ token: candidateToken }));
  }, { id: attemptId, candidateToken: token });

  await page.route("**/api/exam/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/exam/state") {
      assert.equal(request.headers().authorization, `Bearer ${token}`, `${stage}: state requests retain the candidate credential`);
      return route.fulfill({ status: 200, json: responseState() });
    }
    if (url.pathname === "/api/exam/save") {
      server.saves += 1;
      if (!server.online) return route.fulfill({ status: 503, json: { error: "temporary connection loss" } });
      const payload = request.postDataJSON();
      server.answers[payload.question_id] = payload.answer;
      return route.fulfill({ status: 200, json: { ok: true } });
    }
    if (url.pathname === "/api/exam/submit") {
      server.submits += 1;
      server.status = "submitted";
      return route.fulfill({ status: 200, json: { ok: true } });
    }
    if (["/api/exam/integrity", "/api/exam/presence", "/api/exam/hint/usage"].includes(url.pathname)) return route.fulfill({ status: 200, json: { ok: true, recorded: false, count: 0, level: "none", reason: "fixture" } });
    if (url.pathname === "/api/exam/messages") return route.fulfill({ status: 200, json: { server_now: new Date().toISOString(), messages: [], unread_from_teacher: 0 } });
    if (url.pathname === "/api/exam/retake") return route.fulfill({ status: 200, json: { requests: [], usable_grant: null } });
    throw Error(`${stage}: unexpected candidate request ${url.pathname}`);
  });

  try {
    await page.goto(`http://127.0.0.1:3101/take-exam/${attemptId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.getByText(title).waitFor({ timeout: 60_000 });
    await page.getByText("0 of 2 answers confirmed by the server.").waitFor({ timeout: 30_000 });

    // Select the first answer while the connection is unavailable. The answer
    // stays in the durable queue but Next must not leave Question 1.
    await page.getByRole("radio").nth(0).click();
    await page.getByText(/1 answer\(s\) awaiting confirmation/).waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Question 1 of 2").waitFor({ timeout: 15_000 });
    await page.getByRole("alert").filter({ hasText: /could not be saved yet|could not be confirmed/ }).first().waitFor({ timeout: 20_000 });
    assert.equal(await page.getByRole("radio").nth(0).getAttribute("aria-checked"), "true", `${stage}: failed save retains the selected answer`);

    // Reconnection and retry acknowledge the selection, then permit Next.
    server.online = true;
    await page.getByRole("button", { name: "Retry saving" }).first().click();
    await page.getByText("1 of 2 answers confirmed by the server.").waitFor({ timeout: 30_000 });
    assert.deepEqual(server.answers[questionIds[0]], { option_id: optionIds[0] }, `${stage}: retry persists the original selection`);
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Question 2 of 2").waitFor({ timeout: 15_000 });

    // Save a second answer, go back, and replace the first selection. There is
    // one row per question: an update must overwrite, never add a duplicate.
    await page.getByRole("radio").nth(0).click();
    await page.getByText("2 of 2 answers confirmed by the server.").waitFor({ timeout: 30_000 });
    assert.deepEqual(server.answers[questionIds[1]], { option_id: optionIds[2] }, `${stage}: second selection persists`);
    await page.getByRole("button", { name: "Previous" }).click();
    await page.getByText("Question 1 of 2").waitFor({ timeout: 15_000 });
    assert.equal(await page.getByRole("radio").nth(0).getAttribute("aria-checked"), "true", `${stage}: back navigation restores the first selection`);
    await page.getByRole("radio").nth(1).click();
    await page.waitForTimeout(150);
    assert.deepEqual(server.answers[questionIds[0]], { option_id: optionIds[1] }, `${stage}: replacement selection updates the saved answer`);

    // A state reload must recreate both choices from server answers.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.getByText(title).waitFor({ timeout: 60_000 });
    await page.getByText("2 of 2 answers confirmed by the server.").waitFor({ timeout: 30_000 });
    assert.equal(await page.getByRole("radio").nth(1).getAttribute("aria-checked"), "true", `${stage}: refresh restores the replacement selection`);
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Question 2 of 2").waitFor({ timeout: 15_000 });
    assert.equal(await page.getByRole("radio").nth(0).getAttribute("aria-checked"), "true", `${stage}: refresh restores the second selection`);

    // The final review counts only server-confirmed answers and submits both.
    await page.getByRole("button", { name: "Submit examination" }).click();
    await page.getByRole("dialog").getByText("Submit your examination?").waitFor({ timeout: 20_000 });
    assert.match(await page.getByRole("dialog").innerText(), /You have saved 2 of 2 answers\./, `${stage}: final review includes both confirmed answers`);
    await page.getByRole("button", { name: "Yes, submit now" }).click();
    await page.getByText("Thank you for completing your examination!").waitFor({ timeout: 30_000 });
    assert.equal(server.submits, 1, `${stage}: exactly one final submission is sent`);
    assert.equal(Object.keys(server.answers).length, 2, `${stage}: final submission includes exactly the two persisted answers`);
    console.log(`✓ Grade 2 ${stage}: selection, retry, next/back, update, reload, and submission inclusion`);
  } finally {
    await page.close();
  }
}

try {
  for (let index = 0; index < stages.length; index += 1) await runStage(stages[index], index + 1);
  console.log("PASS: Grade 2 Abacus candidate UI flow passed for Elimination, Quarter-Final, Semi-Final, and Final against a candidate-safe mocked API.");
} finally {
  await context.close();
  await browser.close();
}
