#!/usr/bin/env node
/**
 * Live demonstration of the SHIPPING assistant UI against the real pipeline.
 *
 * A real Chromium drives /dev/ai-assistant?live=1: the shipping AssistantClient
 * whose two server actions are forwarded to the demo turn server
 * (`node scripts/e2e-assistant-documents.mjs --serve`): the production decoder,
 * planner, engine and provider manager, so in CI every reply comes from the
 * genuine Arena model. The database is PGlite built from the real migrations.
 *
 * What it does, as a teacher would:
 *   1. attaches the real PDF fixture and asks about it          → screenshot
 *   2. reloads the page: the thread and its file card come back → screenshot
 *   3. attaches a photo of a written problem and asks to solve  → screenshot
 *   4. "Run for real": creates an examination FROM the PDF      → screenshot
 *   5. asks to publish it: the approval card appears            → screenshot
 *   6. clicks "Approve and run for real": the approved step runs → screenshot
 *   7. reads the database through the turn server (independent check)
 *
 * Writes demo-ui/*.png and demo-ui/demo-ui.json (replies, the api.arena.ai
 * requests behind each turn, the database state, the checks). The exit code is
 * 0 only when every check passed; screenshots are written either way.
 *
 * Env: BASE (default http://127.0.0.1:3101), TURN (default http://127.0.0.1:4010),
 *      DEMO_DRY_RUN=1 labels the output as a plumbing dry run (fake model).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const TURN = process.env.TURN ?? "http://127.0.0.1:4010";
const OUT = path.join(root, "demo-ui");
const FIX = path.join(root, "scripts/fixtures/documents");
const PDF = path.join(FIX, "fiche-volcans-quorvenna.pdf");
const PHOTO = path.join(FIX, "photo-probleme-kestrin.png");
const DRY = process.env.DEMO_DRY_RUN === "1";
mkdirSync(OUT, { recursive: true });

const checks = [];
const check = (name, passed, detail = "") => {
  checks.push({ name, passed: Boolean(passed), detail });
  console.log(`  ${passed ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const shots = [];
const steps = [];

const executablePath = await chromium.executablePath();
// SwiftShader GPU raster drops tiles in scrolled panes (blank bands in
// screenshots); software raster paints every tile.
const browser = await playwright.launch({ headless: true, executablePath, args: [...chromium.args, "--disable-gpu-rasterization"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

const shot = async (name, caption) => {
  const file = `${name}.png`;
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, file) });
  shots.push({ file, caption });
  console.log(`  📸 ${file} — ${caption}`);
};
const composer = () => page.locator("textarea").first();
const sendButton = () => page.locator('button:text-is("Send")').first();
const bodyText = () => page.evaluate(() => document.body.innerText);
// Put a piece of the thread at the top of the visible conversation.
const bringIntoView = async (text, block = "start") => {
  const target = page.getByText(text, { exact: false }).first();
  if ((await target.count()) === 0) return false;
  await target.evaluate((el, b) => el.scrollIntoView({ block: b }), block);
  await page.waitForTimeout(300);
  return true;
};
const attach = async (file, image = false) => {
  const selector = image ? 'input[type="file"][accept*="image"]' : 'input[type="file"]:not([accept*="image"])';
  await page.setInputFiles(selector, file);
  await page.getByText(path.basename(file), { exact: false }).first().waitFor({ timeout: 15000 });
};
// Send, then wait for the turn to come back ("Working…" → "Send").
const sendAndWait = async (label, timeoutMs) => {
  const started = Date.now();
  await sendButton().click();
  await page.locator('button:text-is("Working…")').first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  await page.locator('button:text-is("Send")').first().waitFor({ state: "visible", timeout: timeoutMs });
  const ms = Date.now() - started;
  steps.push({ label, ms });
  console.log(`  … ${label}: ${Math.round(ms / 1000)} s`);
  return ms;
};

const Q_PDF = "Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?";
const Q_PHOTO = "Lis le problème écrit sur cette photo et résous-le.";
const Q_EXAM =
  "Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade 6 en Geography, durée 30 minutes, à partir de ce document.";
const Q_PUBLISH = "Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).";

let failure = null;
try {
  console.log(`Live assistant UI demo${DRY ? " (DRY RUN: fake model, plumbing only)" : ""} — ${BASE}`);
  await page.goto(`${BASE}/dev/ai-assistant?live=1`, { waitUntil: "networkidle", timeout: 180000 }).catch(() => {});
  await page.waitForSelector("textarea", { timeout: 60000 });
  check("the live workspace opens empty (no seeded thread)", !(await bodyText()).includes("Examen de mathématiques et compétition"));
  await shot("01-org-assistant-welcome", "Organization workspace: the AI Assistant, empty conversation");

  // 1. A real PDF, read server-side, answered by the model.
  await attach(PDF);
  await composer().fill(Q_PDF);
  await shot("02-org-pdf-attached", "The real PDF attached in the composer, question typed");
  await sendAndWait("PDF analysis", 240000);
  const afterPdf = await bodyText();
  check("the question and its PDF card are in the conversation", afterPdf.includes(Q_PDF.slice(0, 40)) && afterPdf.includes("fiche-volcans-quorvenna.pdf"));
  check("the reply names the file's facts (Tessalin, 2 417, Marwick)", /Tessalin/i.test(afterPdf) && /2[\s\u202f\u00a0]?417/.test(afterPdf) && /Marwick/i.test(afterPdf));
  await bringIntoView(Q_PDF.slice(0, 40));
  await shot("03-org-pdf-analysis-reply", "PDF analysed: the file card in the conversation and the model's answer");

  // 2. Reload: the thread and its attachment card are restored.
  await page.reload({ waitUntil: "networkidle", timeout: 180000 }).catch(() => {});
  await page.waitForSelector("textarea", { timeout: 60000 });
  await page.waitForTimeout(800);
  const afterReload = await bodyText();
  check("after a reload the conversation is restored", afterReload.includes(Q_PDF.slice(0, 40)));
  check("after a reload the PDF card is restored", afterReload.includes("fiche-volcans-quorvenna.pdf"));
  check("after a reload the answer is restored", /Tessalin/i.test(afterReload));
  await bringIntoView(Q_PDF.slice(0, 40));
  await shot("04-org-after-reload", "After a page reload: the same thread, the PDF card and the answer are restored");

  // 3. A photo of a written problem: pixels go to the model.
  await attach(PHOTO, true);
  await composer().fill(Q_PHOTO);
  await sendAndWait("photo analysis", 240000);
  const afterPhoto = await bodyText();
  check("the photo card is in the conversation", afterPhoto.includes("photo-probleme-kestrin.png"));
  check("the reply reads the photo (Kestrin) and solves it (10 h 55)", /Kestrin/i.test(afterPhoto) && /10[\s\u00a0]?(h|:)[\s\u00a0]?55/i.test(afterPhoto));
  await bringIntoView(Q_PHOTO);
  await shot("05-org-photo-solved", "A photo of a written problem: thumbnail card, the model reads and solves it");

  // 4. A real operation: an examination written FROM the PDF. A new
  // conversation, so the PDF is the only material: within one thread the
  // assistant also keeps earlier files (the photo) available to the examiner.
  await page.locator('button:text-is("New conversation")').first().click();
  await page.waitForTimeout(500);
  check("a new conversation starts empty (the earlier one is kept in history)", !(await bodyText()).includes(Q_PHOTO.slice(0, 30)));
  await page.locator('button:text-is("Run for real")').first().click();
  await attach(PDF);
  await composer().fill(Q_EXAM);
  await sendAndWait("examination from the PDF", 330000);
  const afterExam = await bodyText();
  check("the examination was created as a draft", /Examen Quorvenna/.test(afterExam) && /draft|brouillon/i.test(afterExam));
  check("the examiner was given the PDF only", afterExam.includes("fiche-volcans-quorvenna.pdf") && !afterExam.includes("photo-probleme-kestrin"));
  await bringIntoView(Q_EXAM.slice(0, 40));
  await shot("06-org-exam-created-from-pdf", "Run for real: an examination created FROM the PDF, saved as a draft");

  // 5. Publishing is sensitive: it waits for a human approval.
  await composer().fill(Q_PUBLISH);
  await sendAndWait("publish request", 240000);
  const approve = page.locator('button:text-is("Approve and run for real")').last();
  const approvalShown = (await approve.count()) > 0;
  check("publishing asks for a human approval (nothing changed yet)", approvalShown);
  await bringIntoView(Q_PUBLISH.slice(0, 40));
  await shot("07-org-publish-needs-approval", "Publishing is sensitive: the approval card appears, nothing has changed yet");

  // 6. The approver approves in the chat: exactly that step runs.
  if (approvalShown) {
    const started = Date.now();
    await approve.click();
    await page.locator('button:text-is("Working…")').first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
    await page.locator('button:text-is("Send")').first().waitFor({ state: "visible", timeout: 240000 });
    steps.push({ label: "approve and run", ms: Date.now() - started });
    await page.waitForTimeout(800);
    const afterApprove = await bodyText();
    check("after approval the examination is open", /is now open|est maintenant ouvert/i.test(afterApprove));
    await bringIntoView("is now open", "center");
    await shot("08-org-approved-and-executed", "Approved in the chat: the approved step ran; the examination is now open");
  }

  // Phone width, same thread.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await bringIntoView("fiche-volcans-quorvenna.pdf", "center");
  await shot("09-org-phone-390", "The same conversation at phone width (390 px)");
} catch (error) {
  failure = String(error?.stack ?? error);
  console.error(failure);
  await page.screenshot({ path: path.join(OUT, "zz-failure.png") }).catch(() => {});
}

// 7. Independent check: what the database holds now.
let state = null;
try {
  state = await (await fetch(`${TURN}/state`)).json();
  const exam = state.database.exams.find((e) => e.title === "Examen Quorvenna");
  check("database: « Examen Quorvenna » exists", Boolean(exam), exam ? `status=${exam.status}` : "");
  check("database: the examination is open", exam?.status === "open");
  const approval = state.database.approvals.find((a) => a.tool === "publish_examination");
  const publishes = state.database.executions.filter((e) => e.tool === "publish_examination" && e.status === "succeeded");
  check("database: exactly one publish executed", publishes.length === 1, `succeeded publish executions: ${publishes.length}`);
  // ai_approvals.consumed_at / consumed_execution_id are set by the claim
  // function under a row lock: this approval authorised THAT execution, once.
  check(
    "database: the approval is approved and consumed by that publish execution",
    approval?.status === "approved" && Boolean(approval?.consumed_at) && publishes.length === 1 && approval?.consumed_execution_id === publishes[0].id,
    approval ? `status=${approval.status} consumed_at=${approval.consumed_at ?? "—"}` : "no publish approval",
  );

  // The paper as SAVED in the database must come from the PDF's facts.
  const PDF_FACTS = ["tessalin", "bravik", "ulmen", "grivaltine", "marwick", "kelvadore", "orsal", "1794", "2417", "1908", "1266", "quorvenna"];
  const norm = (t) => String(t).normalize("NFD").replace(/\p{M}/gu, "").replace(/(\d)[\s\u00a0\u202f](?=\d)/g, "$1").toLowerCase();
  const created = state.log.find((l) => l.kind === "turn" && l.executed?.some((e) => e.tool === "create_examination" && e.ok));
  const questions = created?.papers?.flatMap((paper) => paper.questions) ?? [];
  const perQuestion = questions.map((q) => PDF_FACTS.filter((f) => norm(`${q.prompt} ${q.options} ${q.explanation}`).includes(f)));
  const grounded = perQuestion.filter((f) => f.length).length;
  check(
    "database: the saved questions use the PDF's facts",
    questions.length >= 2 && grounded * 2 >= questions.length,
    `${grounded}/${questions.length} question(s) grounded; facts: ${[...new Set(perQuestion.flat())].join(", ") || "none"}`,
  );
  check("the questions were written by the examiner model ([authoring] call)", Boolean(created?.requests?.some((r) => r.includes("[authoring]"))));

  // Every outbound request the pipeline made (any host — the turn server wraps
  // fetch itself) went to api.arena.ai. The turns that need the model each
  // called it. Resuming an approved step re-runs the held step exactly and
  // needs no new model call.
  const all = state.log.flatMap((l) => l.requests ?? []);
  check("every outbound request went to api.arena.ai", all.length > 0 && all.every((r) => r.startsWith("api.arena.ai ")), `${all.length} request(s)`);
  const needModel = [/^Analyse ce document/, /^Lis le problème/, /^Crée un examen/].map((re) => state.log.find((l) => l.kind === "turn" && re.test(l.instruction ?? "")));
  check(
    "the PDF, photo and examination turns were each answered by the Arena model",
    needModel.every((l) => l && l.strategy === "model" && l.requests.length > 0),
    needModel.map((l) => (l ? `${l.strategy}/${l.requests.length} call(s)` : "missing")).join(" · "),
  );
} catch (error) {
  check("the turn server state could be read", false, String(error?.message ?? error));
}

await browser.close();
const passed = checks.every((c) => c.passed) && !failure;
writeFileSync(
  path.join(OUT, "demo-ui.json"),
  JSON.stringify({ dryRun: DRY, base: BASE, passed, failure, checks, steps, shots, turns: state?.log ?? [], database: state?.database ?? null }, null, 2),
);
writeFileSync(path.join(OUT, "SUMMARY.md"), summaryMarkdown());
console.log(`\nLive assistant UI demo: ${checks.filter((c) => c.passed).length}/${checks.length} checks passed${DRY ? " (DRY RUN — fake model)" : ""}.`);
process.exit(passed ? 0 : 1);

/** The evidence as Markdown: posted on the pull request by the workflow. */
function summaryMarkdown() {
  const env = process.env;
  const run = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : "local run";
  const cut = (t, n) => {
    const one = String(t ?? "").replace(/\s+/g, " ").trim();
    return one.length > n ? `${one.slice(0, n - 1)}…` : one;
  };
  const cell = (t) => String(t ?? "").replace(/\|/g, "\\|");
  const lines = [
    `### Assistant UI live demo — ${passed ? "✅ all checks passed" : "❌ failed"}${DRY ? " (DRY RUN — fake model, plumbing only)" : ""}`,
    "",
    DRY
      ? "**Not evidence of Arena AI**: a fake model answered."
      : "**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**",
    "",
    `Commit \`${env.DEMO_COMMIT ?? "unknown"}\` · run ${run}${failure ? ` · failure: ${cell(cut(failure, 200))}` : ""}`,
    "",
    "| | Check | Detail |",
    "|---|---|---|",
    ...checks.map((c) => `| ${c.passed ? "✓" : "✗"} | ${cell(c.name)} | ${cell(cut(c.detail, 140))} |`),
    "",
    "#### Turns (as the turn server recorded them)",
    "",
    ...(state?.log ?? []).flatMap((l) =>
      l.kind === "turn"
        ? [
            `- **${cell(cut(l.instruction, 110))}** — ${l.mode}${l.attachments?.length ? `, files: ${l.attachments.join(", ")}` : ""} · ${l.strategy} · ${Math.round((l.ms ?? 0) / 1000)} s`,
            `  - requests: ${(l.requests ?? []).length ? l.requests.map((r) => `\`${r}\``).join(" · ") : "none (held step resumed exactly as approved)"}`,
            `  - reply: ${cell(cut(l.error ? `ERROR ${l.error}` : l.reply, 420))}`,
            ...(l.papers ?? []).flatMap((paper) => paper.questions.map((q, i) => `  - saved Q${i + 1}: ${cell(cut(q.prompt, 160))}`)),
          ]
        : [`- **approval** ${l.approvalId ?? ""} — ${cell(cut(JSON.stringify(l.decision ?? {}), 200))}`],
    ),
    "",
    "#### Database after the demo (read independently)",
    "",
    `- exams: ${(state?.database?.exams ?? []).map((e) => `${e.title} → **${e.status}**`).join("; ") || "none"}`,
    `- approvals: ${(state?.database?.approvals ?? []).map((a) => `${a.tool} ${a.status}, consumed_at ${a.consumed_at ?? "—"}`).join("; ") || "none"}`,
    `- executions: ${(state?.database?.executions ?? []).map((e) => `${e.tool}:${e.status}`).join(", ") || "none"}`,
    "",
    `Screenshots: ${shots.map((s) => `\`${s.file}\``).join(", ")} — committed to \`artifacts/ai-assistant-live/\` on the PR branch and in the \`assistant-ui-live-demo\` artifact.`,
  ];
  return `${lines.join("\n")}\n`;
}
