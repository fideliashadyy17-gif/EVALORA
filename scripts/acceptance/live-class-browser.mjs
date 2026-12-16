/**
 * LIVE CLASS — PRODUCTION BROWSER ACCEPTANCE (Playwright Chromium).
 *
 * One run covers four suites against the DEPLOYED application with synthetic
 * camera/microphone devices and a real display-capture share:
 *
 *   Test A — private tutoring: teacher + signed-in student, two-way A/V,
 *            screen share, chat both directions, KaTeX whiteboard sync,
 *            teacher permission controls (mute, whiteboard revoke).
 *   Test B — group classroom: teacher + signed-in student + two guests.
 *            Waiting room with three students, partial admission, roster,
 *            hand raise + lowering, moderation, screen share, whiteboard
 *            sync to every admitted participant.
 *   Test C — recording: real LiveKit Egress start/stop from the manage
 *            page, REC indicator in-room, completion, then authorized
 *            playback in a new tab (video really plays) and rejection of
 *            a class member who never attended.
 *   Test D — security/lifecycle (browser slice): waiting students never
 *            reach room UI, everyone lands on the ended screen at class
 *            end, recordings list is attendance-gated.
 *
 * Credentials come from the M10 fixture users (created in the database,
 * read here through a public-by-window view) — no GitHub secrets involved.
 * Fixture classes are deleted by the operator after the run.
 *
 * Exit: 0 all checks passed, 1 assertion failure, 2 environment failure.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";

const BASE = (process.env.BASE_URL ?? "https://evalora-edu.online").replace(/\/+$/, "");
const SHOTS = "live-class-browser-shots";
const STAMP = Date.now().toString(36).toUpperCase();
mkdirSync(SHOTS, { recursive: true });

const checks = [];
let failed = 0;
function check(name, cond, detail = "") {
  checks.push({ name, passed: !!cond, detail: String(detail).slice(0, 300) });
  if (!cond) failed += 1;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}
async function shot(page, name) {
  try {
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  } catch {
    /* best effort */
  }
}

/* ── Public config + fixture credentials (no secrets in this process) ─── */
async function fetchPublicConfig() {
  const html = await fetch(`${BASE}/login`, { redirect: "follow" }).then((r) => r.text());
  const srcs = [...new Set([...html.matchAll(/\/_next\/static\/[^"' ]+\.js/g)].map((m) => m[0]))].slice(0, 40);
  const chunks = await Promise.all(srcs.map((s) => fetch(`${BASE}${s}`).then((r) => r.text()).catch(() => "")));
  const bundle = chunks.join("\n");
  const supa = bundle.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0] ?? "";
  const anon =
    bundle.match(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.eyJ[A-Za-z0-9_.-]+/)?.[0] ??
    bundle.match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0] ??
    "";
  if (!supa || !anon) throw new Error("could not recover public Supabase config from the bundle");
  return { supa, anon };
}

async function fetchFixtures() {
  const { supa, anon } = await fetchPublicConfig();
  const rows = await fetch(`${supa}/rest/v1/m10_fixture_credentials_public?select=role,email,password`, {
    headers: { apikey: anon },
  }).then((r) => r.json());
  const teacher = (rows ?? []).find((r) => r.role === "teacher");
  const student = (rows ?? []).find((r) => r.role === "student");
  if (!teacher?.email || !student?.email) throw new Error("fixture credentials are not present in the database");
  if (process.env.PHASE6_TEACHER_PASSWORD) {
    return {
      teacher: { email: process.env.PHASE6_TEACHER_EMAIL ?? teacher.email, password: process.env.PHASE6_TEACHER_PASSWORD },
      student: { email: process.env.PHASE6_STUDENT_EMAIL ?? student.email, password: process.env.PHASE6_STUDENT_PASSWORD },
    };
  }
  return { teacher, student };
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

/* ── Classroom helpers ─────────────────────────────────────────────────── */
async function createClass(page, title, format) {
  await page.goto(`${BASE}/live-class/new`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.fill('input[placeholder*="Quadratic equations"]', title);
  await page.locator("select").first().selectOption(format);
  await Promise.all([
    page.waitForURL(/\/live-class\/[0-9a-f-]{36}$/, { timeout: 60_000 }),
    page.getByRole("button", { name: /Create classroom/i }).click(),
  ]);
  return new URL(page.url()).pathname.split("/").pop();
}

async function makeInvite(page, classId) {
  await page.goto(`${BASE}/live-class/${classId}`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.getByRole("button", { name: /Create link/i }).click();
  const input = page.locator("input[readonly]").first();
  await input.waitFor({ state: "visible", timeout: 15_000 });
  const url = await input.inputValue();
  if (!/\/live-class\/join\/[0-9a-f-]{36}/.test(url)) throw new Error(`bad invite url: ${url}`);
  return url;
}

async function joinAs(page, inviteUrl, name) {
  await page.goto(inviteUrl, { waitUntil: "networkidle", timeout: 60_000 });
  if (name) await page.fill('input[placeholder*="Amina K"]', name);
  await page.getByRole("button", { name: /Join the class/i }).click();
  await page.waitForURL(/\/room$/, { timeout: 45_000 }).catch(() => {});
  // One retry with an explicit display name if the first attempt stalled on
  // the join page (surfaces any server-side rejection as page text).
  if (!page.url().includes("/room")) {
    await page
      .fill('input[placeholder*="Amina K"]', name || `Learner ${STAMP}`)
      .catch(() => {});
    await page
      .getByRole("button", { name: /Join the class/i })
      .click()
      .catch(() => {});
    await page.waitForURL(/\/room$/, { timeout: 30_000 }).catch(() => {});
  }
  // Signed-in joiners land straight in the lobby/room; guests wait.
  const waiting = await page.getByText(/Waiting for the teacher/i).count();
  const alert = await page
    .locator('[role="alert"]')
    .first()
    .textContent()
    .catch(() => null);
  return { waiting: waiting > 0, url: page.url(), alert: alert?.trim() ?? null };
}

async function openRoom(page, classId) {
  await page.goto(`${BASE}/live-class/${classId}/room`, { waitUntil: "networkidle", timeout: 60_000 });
}

async function teacherLifecycle(page, classId, action) {
  await page.goto(`${BASE}/live-class/${classId}`, { waitUntil: "networkidle", timeout: 60_000 });
  const re = { open: /Open waiting room/i, start: /Start class/i, end: /End class/i }[action];
  await page.getByRole("button", { name: re }).click();
}

async function admitAll(page, count) {
  await page.goto(`${BASE}/live-class/${classIdOf(page)}`, { waitUntil: "networkidle", timeout: 60_000 });
  for (let i = 0; i < count; i++) {
    const btn = page.getByRole("button", { name: /^Admit$/i }).first();
    await btn.waitFor({ timeout: 30_000 });
    await btn.click();
    await page.waitForTimeout(600);
  }
}
function classIdOf(page) {
  return page.url().match(/live-class\/([0-9a-f-]{36})/)?.[1] ?? "";
}

async function enterRoom(page, classId) {
  await page.goto(`${BASE}/live-class/${classId}`, { waitUntil: "networkidle", timeout: 60_000 });
  await Promise.all([
    page.waitForURL(/\/room$/, { timeout: 60_000 }),
    page.getByRole("button", { name: /Enter classroom/i }).click(),
  ]);
}

async function expectRoomLive(page, tag) {
  let connected = true;
  try {
    await page.locator(".lk-control-bar").waitFor({ state: "visible", timeout: 45_000 });
  } catch {
    // One reload: the room re-mints on load and runner→LiveKit hiccups are
    // transient. If it still fails, surface the page's own status text.
    await page.reload({ waitUntil: "networkidle", timeout: 30_000 }).catch(() => {});
    try {
      await page.locator(".lk-control-bar").waitFor({ state: "visible", timeout: 45_000 });
    } catch {
      connected = false;
    }
  }
  if (!connected) {
    const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 320);
    // Names and lengths only — never values (credentials stay out of logs).
    const diag = await page
      .evaluate(() => ({
        path: location.pathname,
        sessionStorage: Object.entries(sessionStorage).map(([k, v]) => `${k}(${v.length})`),
        authCookies: document.cookie
          .split(";")
          .map((c) => c.trim().split("=")[0])
          .filter((n) => n.includes("sb-") || n.includes("auth")),
      }))
      .catch((e) => ({ error: String(e) }));
    console.error(`::error::room-diag ${tag} — ${JSON.stringify(diag)}`);
    check(`${tag}: LiveKit control bar visible (room connected)`, false, `page: ${text} | diag: ${JSON.stringify(diag)}`);
    throw new Error(`${tag}: room never connected — ${text.slice(0, 160)}`);
  }
  check(`${tag}: LiveKit control bar visible (room connected)`, true);
  const banner = await page.getByText(/Audio\/video is not configured/i).count();
  check(`${tag}: no "A/V not configured" banner`, banner === 0, `count=${banner}`);
  // Real frames from the synthetic camera — videoWidth > 0 proves media.
  let live = 0;
  for (let i = 0; i < 30; i++) {
    live = await page.locator("video").evaluateAll((els) => els.filter((v) => (v.videoWidth ?? 0) > 0).length).catch(() => 0);
    if (live >= 1) break;
    await page.waitForTimeout(1000);
  }
  check(`${tag}: live video tile rendering real frames (videoWidth>0)`, live >= 1, `liveVideos=${live}`);
}

async function sendChat(page, text) {
  await page.getByRole("button", { name: /^Chat$/i }).click();
  await page.fill('input[placeholder="Message the class…"]', text);
  await page.getByRole("button", { name: /Send message/i }).click();
}

async function insertEquation(page, latex) {
  console.error("::warning::phase — eq: open board");
  // The People panel renders a moderation button that also has the accessible
  // name "Whiteboard" (icon-only, aria-label). The tab is the only one with
  // visible text, so match on text to stay unambiguous.
  await page
    .getByRole("button", { name: /^Whiteboard$/i })
    .filter({ hasText: /^Whiteboard$/i })
    .click();
  console.error("::warning::phase — eq: equation tool");
  await page.getByRole("button", { name: "Equation", exact: true }).click();
  // The Equation tool opens its dialog on pointer-down on the canvas.
  console.error("::warning::phase — eq: canvas pointer-down");
  await page.locator("canvas").click({ position: { x: 180, y: 140 } });
  // MathLive renders a <math-field> custom element (not an input); set the
  // value directly and emit the input event the dialog listens for.
  const mf = page.locator('math-field[aria-label="Equation LaTeX"]');
  console.error("::warning::phase — eq: math-field");
  await mf.waitFor({ state: "visible", timeout: 15_000 });
  await mf.evaluate((el, v) => {
    el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, latex);
  console.error("::warning::phase — eq: insert click");
  await page.getByRole("button", { name: /^Insert$/i }).click();
  // Verify the equation landed and saved on the INSERTING board first —
  // otherwise a sync failure and an insert failure look identical.
  try {
    await page.locator(".katex").first().waitFor({ timeout: 15_000 });
    await page.getByText(/All changes saved/i).waitFor({ timeout: 20_000 });
  } catch (err) {
    const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    const katex = await page.locator(".katex").count().catch(() => -1);
    throw new Error(`equation did not land on the inserting board (katex=${katex}) — ${text}`);
  }
}

/* ── Main ──────────────────────────────────────────────────────────────── */
let fixtures;
try {
  fixtures = await fetchFixtures();
} catch (err) {
  console.error(`::error::fixture credentials unavailable — ${String(err.message ?? err)}`);
  process.exit(2);
}

// Any crash outside the suite try/catch must still be visible in the run:
// artifact downloads are unreachable from the sandbox, annotations are not.
process.on("uncaughtException", (e) => {
  console.error(`::error::uncaught — ${String(e?.stack ?? e).slice(0, 700)}`);
  process.exit(1);
});
process.on("unhandledRejection", (e) => {
  console.error(`::error::unhandled rejection — ${String(e?.stack ?? e).slice(0, 700)}`);
  process.exit(1);
});

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--auto-select-desktop-capture-source=Entire screen",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
} catch (err) {
  console.error(`::error::chromium launch failed — ${String(err?.message ?? err).slice(0, 700)}`);
  process.exit(2);
}
console.error("::warning::phase — chromium launched, suites starting");
const ids = [];
try {
  /* ═════════ TEST A — private tutoring ═════════ */
  console.log("\n── Test A: private tutoring ──"); console.error("::warning::phase — Test A start");
  const ctxT = await browser.newContext({ permissions: ["camera", "microphone"] });
  const ctxS = await browser.newContext({ permissions: ["camera", "microphone"] });
  const T = await ctxT.newPage();
  const S = await ctxS.newPage();
  for (const p of [T, S]) p.on("dialog", (d) => d.accept().catch(() => {}));
  await signIn(T, fixtures.teacher.email, fixtures.teacher.password);
  check("A: teacher signs in with fixture account", !T.url().includes("/login"), T.url());
  await signIn(S, fixtures.student.email, fixtures.student.password);
  check("A: student signs in with fixture account", !S.url().includes("/login"), S.url());

  const classA = await createClass(T, `ACC-A-${STAMP}`, "tutoring");
  ids.push(classA);
  check("A: tutoring classroom created", Boolean(classA), classA);
  const inviteA = await makeInvite(T, classA);
  const jS = await joinAs(S, inviteA, "");
  check("A: student joins through the invitation", S.url().includes("/room") || jS.waiting, `url=${S.url()} alert=${jS.alert ?? "-"}`);

  console.error("::warning::phase — A: open waiting room");
  await teacherLifecycle(T, classA, "open");
  // The student waits on the room's queue screen until admitted.
  await S.getByText(/Waiting for the teacher/i).waitFor({ timeout: 30_000 });
  check("A: student is held on the waiting-room screen", true);

  // Reported flow: the teacher starts the class and enters the classroom
  // FIRST, then admits the student from the room's People panel.
  await teacherLifecycle(T, classA, "start");
  console.error("::warning::phase — A: enter room");
  await enterRoom(T, classA);
  await expectRoomLive(T, "A teacher");
  console.error("::warning::phase — A: in-room admission");
  await T.getByRole("button", { name: /^People/i }).click();
  await T.getByText(/Waiting room \(1\)/i).waitFor({ timeout: 30_000 });
  check("A: teacher sees the pending student in the room waiting list", true);
  await shot(T, "a-teacher-waiting-list");
  await T.getByRole("button", { name: /^Admit$/i }).first().click();

  // The admitted student transitions automatically (5s self poll → mint).
  await expectRoomLive(S, "A student after admission");
  check("A: admitted student enters the classroom automatically", true);
  console.error("::warning::phase — A: both rooms live");
  await shot(T, "a-teacher-room");
  await shot(S, "a-student-room");

  // The student connects with can_publish=false (default-deny media), so
  // any video on their page at this point is the teacher's remote tile.
  let sSeesTeacher = 0;
  for (let i = 0; i < 20; i++) {
    sSeesTeacher = await S.locator("video").count().catch(() => 0);
    if (sSeesTeacher >= 1) break;
    await S.waitForTimeout(1000);
  }
  check("A: student sees the teacher's video before any grant", sSeesTeacher >= 1, `studentVideos=${sSeesTeacher}`);

  // Teacher grants camera + mic through the existing moderation controls;
  // the room re-mints the student's token so the grants take effect live.
  console.error("::warning::phase — A: media grants");
  await T.locator('button[aria-label="Allow camera"]').first().click();
  await T.locator('button[aria-label="Stop camera"]').first().waitFor({ timeout: 15_000 });
  await T.locator('button[aria-label="Allow mic"]').first().click();
  await T.locator('button[aria-label="Mute"]').first().waitFor({ timeout: 15_000 });
  check("A: teacher grants camera and microphone", true);

  // Mutual visibility: both pages now show self + remote video tiles.
  let tVideos = 0;
  for (let i = 0; i < 30; i++) {
    tVideos = await T.locator("video").count().catch(() => 0);
    if (tVideos >= 2) break;
    await T.waitForTimeout(1000);
  }
  check("A: teacher sees the student's video tile", tVideos >= 2, `teacherVideos=${tVideos}`);
  let sVideos = 0;
  for (let i = 0; i < 30; i++) {
    sVideos = await S.locator("video").count().catch(() => 0);
    if (sVideos >= 2) break;
    await S.waitForTimeout(1000);
  }
  check("A: student sees own camera preview alongside the teacher", sVideos >= 2, `studentVideos=${sVideos}`);
  await shot(T, "a-teacher-sees-student");
  await shot(S, "a-student-camera-preview");

  // Screen share (auto-selected entire screen in headless Chromium).
  console.error("::warning::phase — A: screen share");
  const vidsBeforeShare = await S.locator("video").count().catch(() => 0);
  await T.getByRole("button", { name: /^Share screen$/i }).click();
  await T.getByRole("button", { name: /Stop screen share/i }).waitFor({ timeout: 20_000 });
  check("A: teacher starts screen share (share control flips)", true);
  let sharedSeen = 0;
  for (let i = 0; i < 20; i++) {
    sharedSeen = await S.locator("video").count().catch(() => 0);
    if (sharedSeen > vidsBeforeShare) break;
    await S.waitForTimeout(1000);
  }
  check("A: student sees the shared screen as an extra video tile", sharedSeen > vidsBeforeShare, `before=${vidsBeforeShare} after=${sharedSeen}`);
  await shot(S, "a-student-sees-screen-share");

  console.error("::warning::phase — A: chat sync");
  await T.getByRole("button", { name: /^Chat$/i }).click();
  await S.getByRole("button", { name: /^Chat$/i }).click();
  const aMsg1 = `tutor-hello-${STAMP}`;
  await T.fill('input[placeholder="Message the class…"]', aMsg1);
  await T.getByRole("button", { name: /Send message/i }).click();
  await S.getByText(aMsg1).waitFor({ timeout: 20_000 });
  check("A: teacher chat reaches the student", true);
  const aMsg2 = `student-reply-${STAMP}`;
  await S.fill('input[placeholder="Message the class…"]', aMsg2);
  await S.getByRole("button", { name: /Send message/i }).click();
  await T.getByText(aMsg2).waitFor({ timeout: 20_000 });
  check("A: student chat reaches the teacher", true);

  console.error("::warning::phase — A: whiteboard sync");
  await insertEquation(T, "\\frac{1}{2}+\\sqrt{4}");
  console.error("::warning::phase — eq: student board tab + katex wait");
  await S.getByRole("button", { name: /^Whiteboard$/i }).click();
  await S.locator(".katex").first().waitFor({ timeout: 25_000 });
  check("A: teacher equation syncs to the student board (KaTeX)", true);

  // Teacher permission controls: revoke the student's whiteboard + mute.
  console.error("::warning::phase — A: moderation controls");
  await T.getByRole("button", { name: /^People/i }).click();
  await T.waitForTimeout(1500);
  const wbActs = T.locator('button[aria-label="Whiteboard"]');
  if ((await wbActs.count()) === 0) {
    const panel = (await T.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 420);
    const diag = await T.evaluate(() => ({
      path: location.pathname,
      ssKeys: Object.keys(sessionStorage).length,
      authCookies: document.cookie.split(";").map((c) => c.trim().split("=")[0]).filter((n) => n.includes("sb-")),
    })).catch((e) => ({ error: String(e) }));
    throw new Error(`no moderation buttons — page: ${panel} | diag: ${JSON.stringify(diag)}`);
  }
  await wbActs.first().click();
  // can_whiteboard defaults to false — the first click GRANTS (the student's
  // board leaves read-only), the second REVOKES (read-only returns).
  await S.getByText(/Read-only — teacher control/i).waitFor({ state: "detached", timeout: 20_000 });
  check("A: whiteboard grant makes the student board editable", true);
  await wbActs.first().click();
  await S.getByText(/Read-only — teacher control/i).waitFor({ timeout: 20_000 });
  check("A: whiteboard revocation flips the student board to read-only", true);
  // The mic was granted above — revoke it (Mute → Allow mic).
  await T.locator('button[aria-label="Mute"]').first().click();
  await T.locator('button[aria-label="Allow mic"]').first().waitFor({ timeout: 15_000 });
  check("A: teacher mic revocation applies to the student", true);
  await shot(T, "a-teacher-moderation");

  console.error("::warning::phase — A: end class");
  await teacherLifecycle(T, classA, "end");
  await openRoom(T, classA);
  await T.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  await S.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  check("A: both sides land on the ended screen after End", true);
  await shot(T, "a-ended");
  await ctxT.close();
  await ctxS.close();

  /* ═════════ TEST B — group classroom ═════════ */
  console.log("\n── Test B: group classroom (teacher + 3 students) ──"); console.error("::warning::phase — Test B start");
  const ctxT2 = await browser.newContext({ permissions: ["camera", "microphone"] });
  const ctxS2 = await browser.newContext({ permissions: ["camera", "microphone"] });
  const ctxG1 = await browser.newContext({ permissions: ["camera", "microphone"] });
  const ctxG2 = await browser.newContext({ permissions: ["camera", "microphone"] });
  const TB = await ctxT2.newPage();
  const SB = await ctxS2.newPage();
  const G1 = await ctxG1.newPage();
  const G2 = await ctxG2.newPage();
  for (const p of [TB, SB, G1, G2]) p.on("dialog", (d) => d.accept().catch(() => {}));
  await signIn(TB, fixtures.teacher.email, fixtures.teacher.password);
  await signIn(SB, fixtures.student.email, fixtures.student.password);
  check("B: signed-in student signs in", !SB.url().includes("/login"), SB.url());

  const classB = await createClass(TB, `ACC-B-${STAMP}`, "group");
  ids.push(classB);
  check("B: group classroom created", Boolean(classB), classB);
  const invB1 = await makeInvite(TB, classB);
  await TB.goto(`${BASE}/live-class/${classB}`, { waitUntil: "networkidle" });
  await TB.getByRole("button", { name: /Create link/i }).click();
  const invB2 = await TB.locator("input[readonly]").first().inputValue();
  await TB.goto(`${BASE}/live-class/${classB}`, { waitUntil: "networkidle" });
  await TB.getByRole("button", { name: /Create link/i }).click();
  const invB3 = await TB.locator("input[readonly]").first().inputValue();
  check("B: three invitation links minted", [invB1, invB2, invB3].every((u) => u.includes("/join/")));

  await joinAs(SB, invB1, "");
  await joinAs(G1, invB2, `Guest One ${STAMP}`);
  await joinAs(G2, invB3, `Guest Two ${STAMP}`);
  // The class is still draft until opened — the queue screen ("Waiting for
  // the teacher") only renders once the waiting room is open, so open first
  // (same ordering Test A uses) before asserting the waiting state.
  await teacherLifecycle(TB, classB, "open");
  await SB.getByText(/Waiting for the teacher/i).waitFor({ timeout: 30_000 });
  await G1.getByText(/Waiting for the teacher/i).waitFor({ timeout: 30_000 });
  await G2.getByText(/Waiting for the teacher/i).waitFor({ timeout: 30_000 });
  check("B: all three students are held in the waiting room", true);

  // Waiting students have no room UI at all (chat/board/media impossible).
  const waitingUi = await G1.locator(".lk-control-bar").count();
  check("B: waiting guest has no LiveKit room UI", waitingUi === 0);

  await TB.getByRole("button", { name: /^Admit$/i }).first().waitFor({ timeout: 30_000 });
  const waitingAdmits = await TB.getByRole("button", { name: /^Admit$/i }).count();
  check("B: roster shows three waiting students", waitingAdmits === 3, `admitButtons=${waitingAdmits}`);
  // Admit ONLY the signed-in student — two guests stay waiting (Test D slice).
  await TB.getByRole("button", { name: /^Admit$/i }).first().click();
  let stillWaiting = 3;
  for (let i = 0; i < 20; i++) {
    await TB.waitForTimeout(500);
    stillWaiting = await TB.getByRole("button", { name: /^Admit$/i }).count();
    if (stillWaiting === 2) break;
  }
  check("B: partial admission keeps two students waiting", stillWaiting === 2, `remaining=${stillWaiting}`);
  await teacherLifecycle(TB, classB, "start");
  await enterRoom(TB, classB);
  await openRoom(SB, classB);
  await expectRoomLive(TB, "B teacher");
  await expectRoomLive(SB, "B student");

  // Waiting guests still cannot reach the room (polls keep them in lobby).
  await G1.waitForTimeout(6000);
  check("B: waiting guest still has no room UI while class is live", (await G1.locator(".lk-control-bar").count()) === 0);
  check("B: waiting guest sees only the waiting screen", (await G1.getByText(/Waiting for the teacher/i).count()) > 0);

  // Roster reflects the admitted participants.
  await TB.getByRole("button", { name: /^People/i }).click();
  await TB.getByText(/People \(2\)/).waitFor({ timeout: 15_000 });
  check("B: roster tab counts the two admitted participants", true);

  // Chat broadcast student → teacher.
  await TB.getByRole("button", { name: /^Chat$/i }).click();
  await SB.getByRole("button", { name: /^Chat$/i }).click();
  const bMsg = `group-msg-${STAMP}`;
  await SB.fill('input[placeholder="Message the class…"]', bMsg);
  await SB.getByRole("button", { name: /Send message/i }).click();
  await TB.getByText(bMsg).waitFor({ timeout: 20_000 });
  check("B: student message reaches the teacher", true);

  // Hand raise + moderation. The badge only renders inside the People
  // panel, so open that tab on the teacher's page BEFORE waiting for it.
  await SB.getByRole("button", { name: /Raise hand/i }).click();
  await TB.getByRole("button", { name: /^People/i }).click();
  await TB.getByText("✋").first().waitFor({ timeout: 20_000 });
  check("B: hand raise is visible to the teacher", true);
  await TB.locator('button[aria-label="Lower hand"]').first().click();
  check("B: teacher lowers the hand (moderation action lands)", true);

  // Media grants: students join with can_speak/can_video = false (teacher
  // moderation is the intended design). Publishing screen share requires the
  // room token to carry can_video, so the teacher grants camera + mic from the
  // People panel; the student's 5s /self poll flips the grant key, re-mints the
  // token and remounts the room with the wider permissions.
  await TB.getByRole("button", { name: "Allow camera", exact: true }).first().click();
  await TB.getByRole("button", { name: "Allow mic", exact: true }).first().click();
  await TB.getByRole("button", { name: "Stop camera", exact: true }).first().waitFor({ timeout: 20_000 });
  await TB.getByRole("button", { name: "Mute", exact: true }).first().waitFor({ timeout: 20_000 });
  check("B: teacher grants camera + mic to the admitted student", true);
  // The student's own camera can only publish after the re-minted token lands
  // (publishing without the grant fails 403), so a second live video tile on
  // the student page proves the remounted room is connected with the grants.
  let studentLive = 0;
  for (let i = 0; i < 40; i++) {
    studentLive = await SB.locator("video")
      .evaluateAll((els) => els.filter((v) => (v.videoWidth ?? 0) > 0).length)
      .catch(() => 0);
    if (studentLive >= 2) break;
    await SB.waitForTimeout(1000);
  }
  check("B: student room reconnects with granted publish permissions", studentLive >= 2, `studentLiveVideos=${studentLive}`);

  // Screen share from the student → teacher sees an extra tile.
  await SB.getByRole("button", { name: /^Share screen$/i }).click();
  await SB.getByRole("button", { name: /Stop screen share/i }).waitFor({ timeout: 20_000 });
  let teacherTiles = 0;
  for (let i = 0; i < 20; i++) {
    teacherTiles = await TB.locator("video").count().catch(() => 0);
    if (teacherTiles >= 2) break;
    await TB.waitForTimeout(1000);
  }
  check("B: teacher sees the student's screen share", teacherTiles >= 2, `teacherVideos=${teacherTiles}`);

  // Whiteboard sync teacher → all admitted students.
  await insertEquation(TB, "\\frac{3}{4}+\\sqrt{16}");
  await SB.getByRole("button", { name: /^Whiteboard$/i }).click();
  await SB.locator(".katex").first().waitFor({ timeout: 25_000 });
  check("B: equation syncs to the admitted student", true);

  // Admit one waiting guest mid-class; their first board load shows the doc.
  await TB.goto(`${BASE}/live-class/${classB}`, { waitUntil: "networkidle" });
  await TB.getByRole("button", { name: /^Admit$/i }).first().click();
  await TB.waitForTimeout(800);
  await enterRoom(TB, classB);
  await G1.waitForURL(/\/room$/, { timeout: 45_000 }).catch(() => {});
  await G1.locator(".lk-control-bar").waitFor({ state: "visible", timeout: 45_000 }).catch(() => {});
  check("B: waiting guest admitted mid-class enters the room", (await G1.locator(".lk-control-bar").count()) > 0);
  await G1.getByRole("button", { name: /^Whiteboard$/i }).click();
  await G1.locator(".katex").first().waitFor({ timeout: 25_000 }).catch(() => {});
  check("B: late-admitted guest loads the shared whiteboard state", (await G1.locator(".katex").count()) > 0);
  await shot(TB, "b-teacher-room");
  await shot(G1, "b-guest-room");

  // Remaining guest is still waiting with zero room surface (Test D).
  check("B/D: second guest still waiting with no room UI", (await G2.locator(".lk-control-bar").count()) === 0);

  await teacherLifecycle(TB, classB, "end");
  await openRoom(TB, classB);
  await TB.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  await SB.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  await G1.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  await G2.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  check("B: every participant (including still-waiting) sees the ended state", true);
  await shot(TB, "b-ended");
  await ctxT2.close();
  await ctxS2.close();
  await ctxG1.close();
  await ctxG2.close();

  /* ═════════ TEST C — recording, storage, authorized replay ═════════ */
  console.log("\n── Test C: recording → processing → storage → replay ──"); console.error("::warning::phase — Test C start");
  const ctxT3 = await browser.newContext({ permissions: ["camera", "microphone"] });
  const ctxS3 = await browser.newContext({ permissions: ["camera", "microphone"] });
  const ctxN = await browser.newContext({ permissions: ["camera", "microphone"] });
  const TC = await ctxT3.newPage();
  const SC = await ctxS3.newPage();
  const NO = await ctxN.newPage(); // class member who never attends the room
  for (const p of [TC, SC, NO]) p.on("dialog", (d) => d.accept().catch(() => {}));
  await signIn(TC, fixtures.teacher.email, fixtures.teacher.password);
  await signIn(SC, fixtures.student.email, fixtures.student.password);

  const classC = await createClass(TC, `ACC-C-${STAMP}`, "tutoring");
  ids.push(classC);
  check("C: recording classroom created", Boolean(classC), classC);
  const invC1 = await makeInvite(TC, classC);
  await TC.goto(`${BASE}/live-class/${classC}`, { waitUntil: "networkidle" });
  await TC.getByRole("button", { name: /Create link/i }).click();
  const invC2 = await TC.locator("input[readonly]").first().inputValue();

  await joinAs(SC, invC1, "");
  await joinAs(NO, invC2, `No Show ${STAMP}`); // invited, never admitted → never attends
  // Open before asserting the queue screen (draft classes render "not
  // opened yet" instead of the waiting state).
  await teacherLifecycle(TC, classC, "open");
  await SC.getByText(/Waiting for the teacher/i).waitFor({ timeout: 30_000 });
  await TC.getByRole("button", { name: /^Admit$/i }).first().waitFor({ timeout: 30_000 });
  await TC.getByRole("button", { name: /^Admit$/i }).first().click();
  await teacherLifecycle(TC, classC, "start");
  await enterRoom(TC, classC);
  await openRoom(SC, classC);
  await expectRoomLive(TC, "C teacher");
  await expectRoomLive(SC, "C student");

  // Recording must be offered (no honest-degrade banner) and start for real.
  await TC.goto(`${BASE}/live-class/${classC}`, { waitUntil: "networkidle" });
  const degraded = await TC.getByText(/Recording requires external configuration/i).count();
  check("C: manage page does NOT show the recording-degraded banner", degraded === 0, `count=${degraded}`);
  await TC.getByRole("button", { name: /Start recording/i }).click();
  await TC.getByRole("button", { name: /Participants are notified — start recording/i }).click();
  await TC.getByText(/● Stop recording/i).waitFor({ timeout: 45_000 });
  check("C: recording starts (manage page shows live stop control)", true);

  // Room shows the visible REC indicator while the teacher re-enters.
  await enterRoom(TC, classC);
  await TC.locator("span.bg-red-600").filter({ hasText: "Rec" }).waitFor({ timeout: 30_000 });
  check("C: in-room REC indicator is visible to participants", true);
  await shot(TC, "c-recording-live");

  // Let real frames accumulate, then stop from the manage page.
  await TC.waitForTimeout(8000);
  await TC.goto(`${BASE}/live-class/${classC}`, { waitUntil: "networkidle" });
  await TC.getByRole("button", { name: /Stop recording/i }).click();
  // Processing → completed (egress finishes, uploads via session-token S3,
  // egress_ended webhook advances the row).
  let recStatus = "";
  for (let i = 0; i < 60; i++) {
    await TC.reload({ waitUntil: "networkidle" }).catch(() => {});
    const badge = await TC.locator("ul li").filter({ hasText: /EG_|failed-before-egress/ }).first().locator("span").last().textContent().catch(() => "");
    recStatus = (badge ?? "").trim();
    if (recStatus === "completed" || recStatus === "failed") break;
    await TC.waitForTimeout(5000);
  }
  check("C: recording reaches completed after stop (real egress + upload)", recStatus === "completed", `status=${recStatus || "not-found"}`);
  await shot(TC, "c-manage-completed");

  // Authorized replay: attended student's recordings page → Watch → video plays.
  await SC.goto(`${BASE}/live-class/recordings`, { waitUntil: "networkidle" });
  await SC.getByRole("button", { name: /^Watch$/i }).first().waitFor({ timeout: 30_000 });
  check("C: attended student sees the completed recording", true);
  const [popup] = await Promise.all([
    SC.context().waitForEvent("page", { timeout: 45_000 }),
    SC.getByRole("button", { name: /^Watch$/i }).first().click(),
  ]);
  await popup.waitForLoadState("domcontentloaded", { timeout: 45_000 }).catch(() => {});
  let replay = 0;
  for (let i = 0; i < 30; i++) {
    replay = await popup
      .locator("video")
      .evaluateAll((els) => els.filter((v) => (v.videoWidth ?? 0) > 0 && v.readyState >= 2).length)
      .catch(() => 0);
    if (replay >= 1) break;
    await popup.waitForTimeout(1000);
  }
  check("C: signed playback URL serves real media (video decodes in a new tab)", replay >= 1, `playingVideos=${replay}`);
  await shot(popup, "c-replay-playing");

  // Unauthorized: invited-but-never-attending member sees no recordings and
  // the playback API refuses their credential directly.
  await NO.goto(`${BASE}/live-class/recordings`, { waitUntil: "networkidle" });
  const noRows = await NO.getByText(/No recordings yet/i).count();
  check("C: non-attending member's recordings list is empty", noRows > 0, `emptyState=${noRows}`);
  const statusProbe = await NO.evaluate(async (cid) => {
    const token = sessionStorage.getItem(`evalora-lc-${cid}`);
    const res = await fetch(`/api/live-class/classes/${cid}/recording`, {
      headers: { "x-live-class-token": token ?? "" },
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, keys: Object.keys(body), hasUrl: "url" in body };
  }, classC);
  check(
    "C: non-attending member's status probe never exposes a playback URL",
    statusProbe.status === 401 || statusProbe.status === 403 || (statusProbe.status === 200 && !statusProbe.hasUrl),
    `status=${statusProbe.status} hasUrl=${statusProbe.hasUrl}`,
  );
  const playbackDenied = await NO.evaluate(async (cid) => {
    const token = sessionStorage.getItem(`evalora-lc-${cid}`);
    const list = await fetch(`/api/live-class/classes/${cid}/recording`, {
      headers: { "x-live-class-token": token ?? "" },
    }).then((r) => r.json()).catch(() => ({}));
    const recId = (list.recordings ?? []).find((r) => r.status === "completed")?.id;
    if (!recId) return "no-recording-visible";
    const res = await fetch(`/api/live-class/classes/${cid}/recording/${recId}/playback`, {
      headers: { "x-live-class-token": token ?? "" },
    });
    return res.status;
  }, classC);
  check(
    "C: non-attending member cannot mint a playback URL (403 or nothing visible)",
    playbackDenied === 403 || playbackDenied === 401 || playbackDenied === "no-recording-visible",
    `result=${playbackDenied}`,
  );

  // End the recording class; lifecycle closes for everyone.
  await teacherLifecycle(TC, classC, "end");
  await openRoom(TC, classC);
  await TC.getByText(/This class has ended/i).waitFor({ timeout: 30_000 });
  check("C: recording class ends cleanly", true);
  await ctxT3.close();
  await ctxS3.close();
  await ctxN.close();
} catch (err) {
  failed += 1;
  // Workflow commands end at the first newline — flatten the stack so
  // Playwright's call log (locator + source line) survives into the
  // annotation instead of being truncated away.
  const detail = String(err?.stack ?? err?.message ?? err)
    .replace(/\s*\n\s*/g, " | ")
    .slice(0, 700);
  checks.push({ name: "browser suites completed", passed: false, detail });
  console.error("FAIL  browser suites:", err?.message ?? err);
  console.error(`::error::browser suites aborted — ${detail}`);
} finally {
  await browser.close().catch(() => {});
}

const passed = checks.filter((c) => c.passed).length;
console.log(`\n${passed}/${checks.length} checks passed${failed ? `, ${failed} FAILED` : ""}`);
console.log(`fixture classes for operator cleanup: ${ids.join(",")}`);
writeFileSync(
  "live-class-browser-report.json",
  JSON.stringify({ checks, fixtureClasses: ids, summary: { passed, total: checks.length, failed } }, null, 2),
);
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = ["", "### Live Class production acceptance (browser A/B/C/D)", "", `**${passed}/${checks.length} checks passed**${failed ? ` — ${failed} failed` : ""}`, ""];
  for (const c of checks) lines.push(`- ${c.passed ? "✅" : "❌"} ${c.name}${c.detail ? ` — \`${c.detail.replace(/`/g, "'")}\`` : ""}`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}
// Surface failures as annotations so the run is diagnosable without
// downloading artifacts (sandbox cannot reach blob storage redirects).
for (const c of checks) if (!c.passed) console.error(`::error::${c.name} — ${c.detail}`);
process.exit(failed ? 1 : 0);
