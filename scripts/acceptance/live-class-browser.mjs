/**
 * LIVE CLASS — PRODUCTION BROWSER ACCEPTANCE (Playwright Chromium).
 *
 * Drives the DEPLOYED application in two independent browser contexts:
 * a signed-in teacher and a guest student who joins through a real
 * invitation link. Camera/microphone use Chromium's synthetic capture
 * device; everything else — sign-in, invitation economy, waiting-room
 * admission, LiveKit room connection, chat, the collaborative KaTeX
 * whiteboard, moderation, class end — is production.
 *
 * Asserts the room NEVER shows the "A/V not configured" banner (that
 * banner is the honest degrade state and must be absent when LiveKit is
 * genuinely operational), that LiveKit's own controls and video tiles
 * render (room connected + tracks published), and that both directions of
 * chat and whiteboard sync actually arrive in the peer's browser.
 *
 * Env: BASE_URL, PHASE6_TEACHER_EMAIL/PASSWORD, SUPABASE_URL,
 * NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (cleanup).
 * Exit: 0 pass, 1 assertion failure, 2 environment failure.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";

const BASE = (process.env.BASE_URL ?? "https://evalora-edu.online").replace(/\/+$/, "");
const TEACHER_EMAIL = process.env.PHASE6_TEACHER_EMAIL ?? "phase6.teacher@demo.evalora.example";
const TEACHER_PASSWORD = process.env.PHASE6_TEACHER_PASSWORD ?? "";
const SUPA_URL = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const SHOTS = "live-class-browser-shots";
const STAMP = Date.now().toString(36);
const CLASS_TITLE = `ACC-BR-${STAMP}`;

mkdirSync(SHOTS, { recursive: true });

const checks = [];
let failed = 0;
function check(name, cond, detail = "") {
  checks.push({ name, passed: !!cond, detail: String(detail).slice(0, 300) });
  if (!cond) failed += 1;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function shot(page, name) {
  try { await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }); } catch { /* best effort */ }
}

async function signIn(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.waitForFunction(
    () => {
      const form = document.querySelector('form:has(input[name="password"])');
      return Boolean(form && Object.keys(form).some((key) => key.startsWith("__reactProps$")));
    },
    undefined,
    { timeout: 30_000 },
  );
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await Promise.all([
    page.waitForURL((u) => !String(u).includes("/login"), { timeout: 60_000 }),
    page.click('button[type="submit"]'),
  ]);
}

async function cleanup() {
  if (!SUPA_URL || !SERVICE_KEY) return;
  const headers = { apikey: ANON_KEY || SERVICE_KEY, authorization: `Bearer ${SERVICE_KEY}`, "content-type": "application/json" };
  const list = await fetch(`${SUPA_URL}/rest/v1/live_classes?title=like.${encodeURIComponent(CLASS_TITLE)}*&select=id`, { headers }).then((r) => r.json()).catch(() => []);
  for (const row of list ?? []) {
    for (const t of ["live_class_events", "live_class_messages", "live_class_whiteboard_documents", "live_class_attendance", "live_class_recordings", "live_class_participant_credentials", "live_class_participants", "live_class_invitations"]) {
      await fetch(`${SUPA_URL}/rest/v1/${t}?class_id=eq.${row.id}`, { method: "DELETE", headers }).catch(() => {});
    }
    await fetch(`${SUPA_URL}/rest/v1/live_classes?id=eq.${row.id}`, { method: "DELETE", headers }).catch(() => {});
  }
}

const browser = await chromium.launch({
  headless: true,
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const teacherCtx = await browser.newContext({ permissions: ["camera", "microphone"] });
const guestCtx = await browser.newContext({ permissions: ["camera", "microphone"] });
const teacher = await teacherCtx.newPage();
const guest = await guestCtx.newPage();
for (const p of [teacher, guest]) {
  p.on("dialog", (d) => d.accept().catch(() => {}));
}

let classId = null;
let inviteUrl = null;

try {
  /* ── Teacher: sign in, create classroom, mint invitation ─────────────── */
  await signIn(teacher, TEACHER_EMAIL, TEACHER_PASSWORD);
  check("teacher signs in to production", !teacher.url().includes("/login"), teacher.url());

  await teacher.goto(`${BASE}/live-class/new`, { waitUntil: "networkidle", timeout: 60_000 });
  await teacher.fill('input[placeholder*="Quadratic equations"]', CLASS_TITLE);
  await shot(teacher, "01-create-form");
  await Promise.all([
    teacher.waitForURL(/\/live-class\/[0-9a-f-]{36}$/, { timeout: 60_000 }),
    teacher.getByRole("button", { name: /Create classroom/i }).click(),
  ]);
  classId = new URL(teacher.url()).pathname.split("/").pop();
  check("teacher creates the classroom through the UI", Boolean(classId), classId ?? teacher.url());

  await teacher.getByRole("button", { name: /Create link/i }).click();
  const inviteInput = teacher.locator("input[readonly]").first();
  await inviteInput.waitFor({ state: "visible", timeout: 15_000 });
  inviteUrl = await inviteInput.inputValue();
  check("invitation link rendered on the manage page", /\/live-class\/join\/[0-9a-f-]{36}/.test(inviteUrl), (inviteUrl ?? "").replace(BASE, ""));
  await shot(teacher, "02-manage-invite");

  /* ── Guest: join through the invitation → waiting room ───────────────── */
  await guest.goto(inviteUrl, { waitUntil: "networkidle", timeout: 60_000 });
  await guest.fill('input[placeholder*="Amina K"]', `Browser Guest ${STAMP}`);
  await guest.getByRole("button", { name: /Join the class/i }).click();
  await guest.getByText(/Waiting for the teacher/i).waitFor({ timeout: 30_000 });
  check("guest lands in the waiting room after a valid join", true);
  await shot(guest, "03-guest-waiting");

  /* ── Teacher: open → waiting student visible → admit → start ─────────── */
  await teacher.getByRole("button", { name: /Open waiting room/i }).click();
  await teacher.getByRole("button", { name: /Admit/i }).first().waitFor({ timeout: 30_000 });
  check("teacher sees the guest in the waiting room", true);
  await teacher.getByRole("button", { name: /^Admit$/i }).first().click();
  await teacher.getByRole("button", { name: /Start class/i }).waitFor({ timeout: 15_000 });
  check("teacher admits the guest from the waiting room", true);
  await teacher.getByRole("button", { name: /Start class/i }).click();
  await teacher.getByRole("button", { name: /Enter classroom/i }).waitFor({ timeout: 15_000 });
  check("class reaches live state", true);
  await shot(teacher, "04-manage-live");

  /* ── Both enter the room ─────────────────────────────────────────────── */
  await Promise.all([
    teacher.waitForURL(/\/room$/, { timeout: 60_000 }),
    teacher.getByRole("button", { name: /Enter classroom/i }).click(),
  ]);
  // Guest: the lobby polls and flips automatically once admitted.
  await guest.waitForURL(/\/room$/, { timeout: 60_000 });

  const banner = /Audio\/video is not configured/i;
  await teacher.getByText(banner).waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
  const teacherBanner = await teacher.getByText(banner).count();
  const guestBanner = await guest.getByText(banner).count();
  check("teacher room shows NO 'A/V not configured' banner", teacherBanner === 0, `count=${teacherBanner}`);
  check("guest room shows NO 'A/V not configured' banner", guestBanner === 0, `count=${guestBanner}`);

  // LiveKit's own control bar + at least one video tile (synthetic camera
  // publishing) prove a real room connection with media.
  await teacher.locator(".lk-control-bar").waitFor({ state: "visible", timeout: 45_000 });
  check("teacher sees the LiveKit control bar (room connected)", true);
  const teacherVideos = teacher.locator("video");
  await teacherVideos.first().waitFor({ state: "visible", timeout: 45_000 }).catch(() => {});
  const vCount = await teacherVideos.count();
  check("teacher has live video tiles rendering", vCount >= 1, `videos=${vCount}`);
  await guest.locator(".lk-control-bar").waitFor({ state: "visible", timeout: 45_000 }).catch(() => {});
  const guestControl = await guest.locator(".lk-control-bar").count();
  check("guest connects to the LiveKit room", guestControl >= 1, `controlBars=${guestControl}`);
  await shot(teacher, "05-teacher-room");
  await shot(guest, "06-guest-room");

  /* ── Chat: both directions ───────────────────────────────────────────── */
  await teacher.getByRole("button", { name: /^Chat$/i }).click();
  await guest.getByRole("button", { name: /^Chat$/i }).click();
  const tMsg = `hello from teacher ${STAMP}`;
  await teacher.fill('input[placeholder="Message the class…"]', tMsg);
  await teacher.getByRole("button", { name: /Send message/i }).click();
  await guest.getByText(tMsg, { exact: false }).waitFor({ timeout: 20_000 });
  check("teacher chat message reaches the guest browser", true);
  const gMsg = `hello from guest ${STAMP}`;
  await guest.fill('input[placeholder="Message the class…"]', gMsg);
  await guest.getByRole("button", { name: /Send message/i }).click();
  await teacher.getByText(gMsg, { exact: false }).waitFor({ timeout: 20_000 });
  check("guest chat message reaches the teacher browser", true);
  await shot(guest, "07-chat-sync");

  /* ── Whiteboard: real math + peer sync ───────────────────────────────── */
  await teacher.getByRole("button", { name: /^Whiteboard$/i }).click();
  await guest.getByRole("button", { name: /^Whiteboard$/i }).click();
  await teacher.getByRole("button", { name: "Equation", exact: true }).click();
  await teacher.locator('input[aria-label="Equation LaTeX"]').fill("\\frac{7}{8}+\\sqrt{9}");
  await teacher.getByRole("button", { name: /^Insert$/i }).click();
  await teacher.getByText(/All changes saved/i).waitFor({ timeout: 20_000 }).catch(() => {});
  await guest.locator(".katex").first().waitFor({ timeout: 25_000 });
  check("teacher's equation renders on the guest's whiteboard (sync)", true);
  const guestKatex = await guest.locator(".katex").count();
  check("guest sees KaTeX-rendered math objects", guestKatex >= 1, `katex=${guestKatex}`);
  await shot(guest, "08-whiteboard-sync");

  /* ── Teacher-controlled whiteboard permission ────────────────────────── */
  await teacher.getByRole("button", { name: /^People/i }).click();
  const wbToggle = teacher.locator('button[aria-label="Whiteboard"]').first();
  await wbToggle.waitFor({ timeout: 15_000 });
  await wbToggle.click();
  await guest.getByText(/Read-only — teacher control/i).waitFor({ timeout: 20_000 });
  check("revoking whiteboard flips the guest board to read-only", true);
  await shot(guest, "09-board-revoked");

  /* ── Hand raise ──────────────────────────────────────────────────────── */
  await guest.getByRole("button", { name: /Raise hand/i }).click();
  await teacher.getByText("✋").first().waitFor({ timeout: 20_000 });
  check("guest hand-raise is visible to the teacher", true);

  /* ── End class → both land on the ended screen ───────────────────────── */
  await teacher.getByRole("button", { name: /^End class$/i }).click();
  await teacher.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  check("teacher sees the ended-class screen after End", true);
  await guest.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  check("guest sees the ended-class screen after End", true);
  await shot(teacher, "10-teacher-ended");
  await shot(guest, "11-guest-ended");
} catch (err) {
  failed += 1;
  checks.push({ name: "browser flow completed", passed: false, detail: String(err?.message ?? err).slice(0, 300) });
  console.error("FAIL  browser flow:", err?.message ?? err);
  await shot(teacher, "failure-teacher").catch(() => {});
  await shot(guest, "failure-guest").catch(() => {});
} finally {
  try { await cleanup(); } catch (err) { console.error("cleanup error:", err?.message ?? err); }
  await browser.close().catch(() => {});
}

const passed = checks.filter((c) => c.passed).length;
console.log(`\n${passed}/${checks.length} checks passed${failed ? `, ${failed} FAILED` : ""}`);
writeFileSync("live-class-browser-report.json", JSON.stringify({ checks, summary: { passed, total: checks.length, failed } }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = ["", "### Live Class production acceptance (browser)", "", `**${passed}/${checks.length} checks passed**${failed ? ` — ${failed} failed` : ""}`, ""];
  for (const c of checks) lines.push(`- ${c.passed ? "✅" : "❌"} ${c.name}${c.detail ? ` — \`${c.detail.replace(/`/g, "'")}\`` : ""}`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}
process.exit(failed ? 1 : 0);
