// Candidate → supervisor live video & revocation acceptance, driven through the
// DEPLOYED production application in independent Chromium browser sessions.
//
// What is real here: the production deployment, real staff sessions created
// through the application's own sign-in form, real candidate admissions through
// /api/exam/access, a real early submission through /api/exam/submit, the
// production-issued LiveKit grants, the LiveKit room and its subscriptions, and
// separate browser contexts that cannot see each other's cookies or storage.
//
// What is NOT real here: the camera. A CI runner has no physical camera, so
// Chromium's synthetic capture device is used. It produces genuinely changing
// frames encoded by the browser and published as real WebRTC tracks, which is
// what the supervisor receives and what this script decodes on a canvas — but
// this script never claims the physical-camera criterion, nor the Windows
// Secure Browser binary on real hardware.
//
// Fixture: by default the harness PROVISIONS its own synthetic fixture inside
// the DEMO tenant (paper, question, proctored examination, two candidates and
// two real attempts, plus a lockdown-gated examination and temporary staff
// accounts for two institutions) and DELETES all of it in `finally`, even on
// failure. No real examination, candidate, attempt, answer or result is touched.
// Legacy mode (explicit EXAM/ATTEMPT/TOKEN + SUP_EMAIL/SUP_PASS) is preserved.
//
// Usage:
//   BASE=https://evalora-edu.online SUPA_URL=... SUPA_SERVICE_KEY=... \
//     node scripts/acceptance/live-proctoring.mjs
//
// Prints one RESULT line per check and exits non-zero if any check failed.

import { chromium } from "playwright";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  buildFixtureSpec,
  formatRendezvousComment,
  publicManifest,
  sealSpec,
} from "./live-proctoring-fixture.mjs";

const require = createRequire(import.meta.url);

const BASE = (process.env.BASE ?? "https://evalora-edu.online").replace(/\/+$/, "");
const OUT_DIR = process.env.OUT_DIR ?? "artifacts/live-proctoring";
const SUPA = (process.env.SUPA_URL ?? "").replace(/\/+$/, "");
const SUPA_KEY = process.env.SUPA_SERVICE_KEY ?? "";
const ORG_PRIMARY = process.env.ORG_PRIMARY ?? "de000000-0000-4000-8000-000000000001"; // EVALORA DEMO ACADEMY (is_demo=true)
const ORG_SECOND = process.env.ORG_SECOND ?? "0a400000-0000-4000-8000-000000000001"; // second institution (membership only)
const HEADLESS = process.env.HEADLESS !== "0";
const ONLY_SETUP = /^(1|true)$/i.test(process.env.ONLY_SETUP ?? "");
const ONLY_AUTH = /^(1|true)$/i.test(process.env.ONLY_AUTH ?? "");
const RUN_TAG = process.env.RUN_TAG ?? `proctor-${Date.now().toString(36)}`;

// Legacy explicit-fixture mode (kept for compatibility with archived runs).
let EXAM = process.env.EXAM ?? "";
let ATTEMPT = process.env.ATTEMPT ?? "";
let TOKEN = process.env.TOKEN ?? "";
const LEGACY = Boolean(EXAM && ATTEMPT && TOKEN);
const AUTO_FIXTURE = !LEGACY && process.env.AUTO_FIXTURE !== "0";
// Sealed rendezvous: used when CI has no service-role secret. The runner seals
// the whole synthetic fixture to a single-run operator PUBLIC key (never a
// credential), publishes only ciphertext, and waits on the real admission route.
const SEAL_PUBLIC_KEY = (process.env.SEAL_PUBLIC_KEY ?? "").trim();
const RENDEZVOUS = AUTO_FIXTURE && Boolean(SEAL_PUBLIC_KEY);
const RENDEZVOUS_WAIT_MS = Number(process.env.RENDEZVOUS_WAIT_MS ?? 1_200_000);
const RENDEZVOUS_COMMENT_URL =
  process.env.RENDEZVOUS_COMMENT_URL ??
  (process.env.GITHUB_REPOSITORY && process.env.GITHUB_SHA
    ? `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/commits/${process.env.GITHUB_SHA}/comments`
    : "");

if (!LEGACY && !AUTO_FIXTURE) {
  console.error("Provide EXAM/ATTEMPT/TOKEN, or leave them empty for auto-provisioning (AUTO_FIXTURE=1).");
  process.exit(2);
}
if (AUTO_FIXTURE && !RENDEZVOUS && (!SUPA || !SUPA_KEY)) {
  console.error("Auto-provisioning requires SUPA_URL and SUPA_SERVICE_KEY, or SEAL_PUBLIC_KEY for sealed-rendezvous mode.");
  process.exit(2);
}
if (RENDEZVOUS && (!RENDEZVOUS_COMMENT_URL || !process.env.GH_TOKEN)) {
  console.error("Sealed rendezvous requires GH_TOKEN and a commit-comments URL (GITHUB_REPOSITORY + GITHUB_SHA).");
  process.exit(2);
}
if (!AUTO_FIXTURE && !process.env.SUP_EMAIL && (!SUPA || !SUPA_KEY)) {
  console.error("Either SUP_EMAIL/SUP_PASS, or SUPA_URL/SUPA_SERVICE_KEY to create staff accounts, is required.");
  process.exit(2);
}

const results = [];
let failures = 0;

function line(name, status, detail = "") {
  const text = `RESULT ${status.padEnd(4)} ${name}${detail ? ` :: ${detail}` : ""}`;
  console.log(text);
  results.push({ name, status, detail });
  if (status === "FAIL") failures += 1;
}

async function check(name, fn) {
  try {
    const detail = await fn();
    line(name, "PASS", typeof detail === "string" ? detail : "");
    return true;
  } catch (error) {
    line(name, "FAIL", String(error?.message ?? error).slice(0, 600));
    return false;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function grantOf(jwt) {
  try {
    const payload = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(payload, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(predicate, timeoutMs, intervalMs = 1000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await predicate();
    if (last) return last;
    await sleep(intervalMs);
  }
  return null;
}

async function shot(page, name) {
  try {
    mkdirSync(OUT_DIR, { recursive: true });
    await page.screenshot({ path: `${OUT_DIR}/${name}.png`, fullPage: false });
  } catch (error) {
    console.log(`screenshot ${name} failed: ${String(error).slice(0, 160)}`);
  }
}

/** Samples the first playing <video> in the page. */
async function sample(page) {
  return page.evaluate(() => {
    const videos = [...document.querySelectorAll("video")];
    const video = videos.find((v) => v.videoWidth > 0 && v.readyState >= 2);
    if (!video) return null;
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 48;
    canvas.getContext("2d").drawImage(video, 0, 0, 64, 48);
    return {
      png: canvas.toDataURL("image/png"),
      width: video.videoWidth,
      height: video.videoHeight,
      paused: video.paused,
      tracks: video.srcObject ? video.srcObject.getTracks().map((t) => `${t.kind}:${t.readyState}`) : [],
    };
  });
}

function signature(sampleResult) {
  const data = sampleResult?.png ?? "";
  let hash = 0;
  for (let i = 0; i < data.length; i += 7) hash = (hash * 31 + data.charCodeAt(i)) % 1_000_000_007;
  return hash;
}

/**
 * Decodes EVERY playing <video> tile and associates it with the candidate name
 * printed on its own tile (walking up to the nearest ancestor that names exactly
 * one synthetic candidate). Proves per-candidate visibility, not just "a video".
 */
async function sampleCandidateTiles(page) {
  return page.evaluate(() => {
    const out = [];
    for (const video of [...document.querySelectorAll("video")]) {
      if (!(video.videoWidth > 0 && video.readyState >= 2) || video.paused) continue;
      let label = null;
      let node = video;
      for (let depth = 0; node && depth < 8; depth += 1, node = node.parentElement) {
        const text = (node.innerText ?? "").replace(/\s+/g, " ");
        const hasOne = /ARENA LIVE PROCTOR CANDIDATE ONE/i.test(text);
        const hasTwo = /ARENA LIVE PROCTOR CANDIDATE TWO/i.test(text);
        if (hasOne !== hasTwo) {
          label = hasOne ? "ONE" : "TWO";
          break;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 48;
      canvas.getContext("2d").drawImage(video, 0, 0, 64, 48);
      out.push({ label, width: video.videoWidth, height: video.videoHeight, png: canvas.toDataURL("image/png") });
    }
    return out;
  });
}

async function supervisorBadge(page) {
  return page.evaluate(() => {
    const text = document.body.innerText;
    const connected = /Video room connected/.test(text);
    const candidates = /(\d+) candidate\(s\) connected/.exec(text);
    const feeds = /(\d+) video feed\(s\)/.exec(text);
    return {
      connected,
      reconnecting: /Reconnecting/.test(text),
      disconnected: /Disconnected/.test(text) || /cannot be verified while the room is not connected/.test(text),
      candidates: candidates ? Number(candidates[1]) : null,
      feeds: feeds ? Number(feeds[1]) : null,
      raw: text.slice(0, 600),
    };
  });
}

async function signIn(page, email, password, tag = "supervisor") {
  // Capture the exact GoTrue verdict (never the request body / credentials).
  let authDiag = null;
  const onAuthResponse = (response) => {
    if (!response.url().includes("/auth/v1/token")) return;
    void response.text().then((text) => {
      let parsed = null;
      try { parsed = JSON.parse(text); } catch {}
      authDiag = {
        status: response.status(),
        error: parsed?.error ?? null,
        error_code: parsed?.error_code ?? null,
        msg: typeof parsed?.msg === "string" ? parsed.msg.slice(0, 160) : null,
        // Error responses never carry tokens; capture GoTrue's raw 4xx/5xx text.
        ...(response.status() >= 400 ? { raw: text.replace(/\s+/g, " ").slice(0, 200) } : {}),
      };
    }).catch(() => {});
  };
  page.on("response", onAuthResponse);
  try {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
    await page.waitForFunction(
      () => {
        const form = document.querySelector('form:has(input[name="password"])');
        return Boolean(form && Object.keys(form).some((key) => key.startsWith("__reactProps$")));
      },
      null,
      { timeout: 30_000 },
    );
    const form = page.locator('form:has(input[name="password"])').first();
    await form.locator('input[name="email"]').fill(email);
    await form.locator('input[name="password"]').fill(password);
    await form.locator('button[type="submit"]').first().click();
    await sleep(1500);
    if (/password=/.test(page.url())) throw new Error("the sign-in form submitted natively (GET) — a password must never reach a URL");
    const landed = await waitFor(async () => {
      if (/\/login/.test(page.url())) return null;
      await page.waitForLoadState("domcontentloaded").catch(() => {});
      return { url: page.url() };
    }, 60_000);
    if (!landed) {
      const detail = await page.evaluate(() => {
        const alerts = [...document.querySelectorAll('[role="alert"], [aria-live], form p, form div')]
          .map((n) => (n.innerText ?? "").trim())
          .filter((t) => t && t.length < 240 && /invalid|confirm|rate|unavailable|error|suspend|attempt|password|verify/i.test(t));
        return { url: location.href, forms: document.querySelectorAll("form").length, alert: alerts[0] ?? null };
      }).catch(() => ({ url: "?", forms: -1, alert: null }));
      console.log(`AUTH-DIAG ${tag} ${JSON.stringify({ ...detail, gotrue: authDiag })}`);
      throw new Error(`${tag} sign-in did not complete at ${detail.url} :: alert=${detail.alert ?? "none"} :: gotrue=${JSON.stringify(authDiag)}`);
    }
    if (authDiag && authDiag.status >= 400) {
      console.log(`AUTH-DIAG ${tag} landed despite auth response ${JSON.stringify(authDiag)}`);
    }
    return { url: landed.url };
  } finally {
    page.off("response", onAuthResponse);
  }
}

// ── Supabase service-role helpers (fixture only, DEMO tenant) ───────────────

const createdUserIds = [];
const fixture = {
  quizId: null,
  questionId: null,
  examId: null,
  lockdownExamId: null,
  candidateIds: [],
  attemptIds: [],
  candidateJwt: {}, // label -> { jwt, serverUrl }
  examCode: null,
};

async function adminCall(method, path, body, { quiet = false } = {}) {
  const response = await fetch(`${SUPA}${path}`, {
    method,
    headers: {
      apikey: SUPA_KEY,
      Authorization: `Bearer ${SUPA_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  if (!quiet || response.status >= 300) {
    console.log(`ADMIN ${method} ${path.split("?")[0]} -> ${response.status} ${text.slice(0, 200)}`);
  }
  return { status: response.status, body: text, json };
}

async function createStaff(member) {
  const { email, password, role } = member;
  const user = await adminCall("POST", "/auth/v1/admin/users", {
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: member.full_name },
  });
  const id = user.json?.id;
  assert(id, `could not create ${role} account: ${user.body.slice(0, 300)}`);
  createdUserIds.push(id);
  const membership = await adminCall("POST", "/rest/v1/organization_members", {
    organization_id: member.organization_id,
    user_id: id,
    role,
    status: "active",
  });
  assert(membership.status < 300, `could not add ${role} membership: ${membership.body.slice(0, 300)}`);
  await adminCall("PATCH", `/rest/v1/profiles?id=eq.${id}`, { status: "active" }, { quiet: true });
  return { ...member, id };
}

function applySpecToFixture(spec) {
  fixture.quizId = spec.quiz.id;
  fixture.questionId = spec.question.id;
  fixture.examId = spec.exam.id;
  fixture.lockdownExamId = spec.lockdown_exam.id;
  fixture.examCode = spec.exam.access_code;
  fixture.candidateIds = [spec.lockdown_candidate.id, ...spec.candidates.map((c) => c.id)];
  fixture.lockdownCodes = {
    exam_code: spec.lockdown_exam.access_code,
    candidate_code: spec.lockdown_candidate.access_code,
  };
  EXAM = spec.exam.id;
}

async function admitCandidate(examCode, candidate, { probe = false } = {}) {
  const admission = await appPost("/api/exam/access", { exam_code: examCode, candidate_code: candidate.access_code });
  if (probe && admission.status !== 200) return admission;
  assert(admission.status === 200 && admission.json?.attempt_id && admission.json?.access_token,
    `real admission for ${candidate.label} failed: ${admission.status} ${admission.text.slice(0, 300)}`);
  const granted = { candidateId: candidate.id, attempt: admission.json.attempt_id, token: admission.json.access_token };
  fixture[candidate.label] = granted;
  if (!fixture.attemptIds.includes(granted.attempt)) fixture.attemptIds.push(granted.attempt);
  console.log(`admitted candidate ${candidate.label}: attempt ${granted.attempt}`);
  return admission;
}

async function appPost(path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: response.status, json, text };
}

async function provisionFixture() {
  // Single source of truth shared with sealed-rendezvous mode.
  const spec = buildFixtureSpec({ runTag: RUN_TAG, orgPrimary: ORG_PRIMARY, orgSecond: ORG_SECOND });
  fixture.staff = spec.staff;

  // Hard safety guard: synthetic content may NEVER be written into a real school.
  const orgCheck = await adminCall("GET", `/rest/v1/organizations?id=eq.${ORG_PRIMARY}&select=id,is_demo`, null, { quiet: true });
  assert(orgCheck.json?.[0]?.is_demo === true, `refusing to provision: ORG_PRIMARY ${ORG_PRIMARY} is not an is_demo organization`);

  const quiz = await adminCall("POST", "/rest/v1/quizzes", spec.quiz);
  assert(quiz.status < 300, `quiz insert failed: ${quiz.body.slice(0, 300)}`);

  const question = await adminCall("POST", "/rest/v1/questions", spec.question);
  assert(question.status < 300, `question insert failed: ${question.body.slice(0, 300)}`);

  const opts = await adminCall("POST", "/rest/v1/question_options", spec.options);
  assert(opts.status < 300, `options insert failed: ${opts.body.slice(0, 300)}`);

  const link = await adminCall("POST", "/rest/v1/quiz_questions", spec.quiz_question);
  assert(link.status < 300, `quiz_questions insert failed: ${link.body.slice(0, 300)}`);

  const exam = await adminCall("POST", "/rest/v1/exams", spec.exam);
  assert(exam.status < 300, `exam insert failed: ${exam.body.slice(0, 300)}`);

  // Separate lockdown-gated synthetic exam to prove Secure Browser enforcement.
  const lockdownExam = await adminCall("POST", "/rest/v1/exams", spec.lockdown_exam);
  assert(lockdownExam.status < 300, `lockdown exam insert failed: ${lockdownExam.body.slice(0, 300)}`);
  const lockCand = await adminCall("POST", "/rest/v1/exam_candidates", spec.lockdown_candidate);
  assert(lockCand.status < 300, `lockdown candidate insert failed: ${lockCand.body.slice(0, 300)}`);

  applySpecToFixture(spec);

  // Two real candidates admitted through the REAL admission route.
  for (const candidate of spec.candidates) {
    const cand = await adminCall("POST", "/rest/v1/exam_candidates", candidate);
    assert(cand.status < 300, `candidate ${candidate.label} insert failed: ${cand.body.slice(0, 300)}`);
    await admitCandidate(fixture.examCode, candidate);
  }
  ATTEMPT = fixture.ONE.attempt;
  TOKEN = fixture.ONE.token;
}

async function publishRendezvousRequest(body) {
  let lastError = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(RENDEZVOUS_COMMENT_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GH_TOKEN}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ body }),
      });
      if (response.status === 201) return;
      lastError = `HTTP ${response.status} ${(await response.text()).slice(0, 200)}`;
    } catch (error) {
      lastError = String(error?.message ?? error);
    }
    await sleep(3000 * attempt);
  }
  throw new Error(`could not publish the sealed rendezvous request: ${lastError}`);
}

async function provisionViaRendezvous() {
  const spec = buildFixtureSpec({ runTag: RUN_TAG, orgPrimary: ORG_PRIMARY, orgSecond: ORG_SECOND });
  fixture.staff = spec.staff;
  applySpecToFixture(spec);
  console.log(`RENDEZVOUS-FIXTURE ${JSON.stringify(publicManifest(spec))}`);

  const sealed = sealSpec(SEAL_PUBLIC_KEY, spec);
  await publishRendezvousRequest(
    formatRendezvousComment({ spec, sealed, runId: process.env.GITHUB_RUN_ID ?? "local", commit: process.env.GITHUB_SHA ?? "local" }),
  );
  console.log(`RENDEZVOUS-REQUEST published (ciphertext only); waiting up to ${Math.round(RENDEZVOUS_WAIT_MS / 60000)} min for operator provisioning`);

  // Poll gently: a missing exam records ONE auth failure against a 60/15 min
  // per-code budget. 30 s => at most 40 probes in 20 min, and a 429 stops the
  // run immediately instead of ever pressuring the distributed limiter.
  const deadline = Date.now() + RENDEZVOUS_WAIT_MS;
  const [one, two] = spec.candidates;
  let probes = 0;
  while (Date.now() < deadline) {
    probes += 1;
    const reply = await admitCandidate(fixture.examCode, one, { probe: true }).catch((error) => ({ status: 0, text: String(error) }));
    if (reply.status === 200) {
      // A 200 probe already recorded ONE; a repeat call would only re-prove resume.
      if (!fixture.ONE) await admitCandidate(fixture.examCode, one);
      await admitCandidate(fixture.examCode, two);
      ATTEMPT = fixture.ONE.attempt;
      TOKEN = fixture.ONE.token;
      console.log(`RENDEZVOUS-READY after ${probes} probe(s); fixture is live`);
      return;
    }
    if (reply.status === 429) {
      throw new Error("admission probing was rate-limited (429) — refusing to pressure the limiter; increase the polling interval");
    }
    if (![0, 404, 500, 502, 503, 504].includes(reply.status)) {
      throw new Error(`unexpected admission response while waiting for provisioning: ${reply.status} ${String(reply.text).slice(0, 240)}`);
    }
    await sleep(30_000);
  }
  throw new Error(`fixture was not provisioned within ${Math.round(RENDEZVOUS_WAIT_MS / 60000)} min (${probes} probes)`);
}

async function teardownFixture() {
  // Delete child rows first; only rows created by THIS run (exact ids).
  for (const id of fixture.attemptIds) {
    await adminCall("DELETE", `/rest/v1/exam_answers?attempt_id=eq.${id}`, null, { quiet: true });
  }
  if (fixture.attemptIds.length) {
    await adminCall("DELETE", `/rest/v1/exam_attempts?id=in.(${fixture.attemptIds.join(",")})`, null, { quiet: true });
  }
  for (const examId of [fixture.examId, fixture.lockdownExamId].filter(Boolean)) {
    // Synthetic observation rows first (SET NULL link guards stay intact).
    await adminCall("DELETE", `/rest/v1/proctoring_incidents?exam_id=eq.${examId}`, null, { quiet: true });
    await adminCall("DELETE", `/rest/v1/proctoring_recordings?exam_id=eq.${examId}`, null, { quiet: true });
    await adminCall("DELETE", `/rest/v1/proctoring_room_events?exam_id=eq.${examId}`, null, { quiet: true });
    await adminCall("DELETE", `/rest/v1/proctoring_rooms?exam_id=eq.${examId}`, null, { quiet: true });
    // NOTE: append-only audit_logs / submission evidence is intentionally kept
    // (V6 immutability). Every such row is tagged with RUN_TAG / "synthetic".
  }
  if (fixture.candidateIds.length) {
    await adminCall("DELETE", `/rest/v1/exam_candidates?id=in.(${fixture.candidateIds.join(",")})`, null, { quiet: true });
  }
  for (const examId of [fixture.lockdownExamId, fixture.examId].filter(Boolean)) {
    await adminCall("DELETE", `/rest/v1/exams?id=eq.${examId}`, null, { quiet: true });
  }
  if (fixture.quizId) await adminCall("DELETE", `/rest/v1/quiz_questions?quiz_id=eq.${fixture.quizId}`, null, { quiet: true });
  if (fixture.questionId) {
    await adminCall("DELETE", `/rest/v1/question_options?question_id=eq.${fixture.questionId}`, null, { quiet: true });
    await adminCall("DELETE", `/rest/v1/questions?id=eq.${fixture.questionId}`, null, { quiet: true });
  }
  if (fixture.quizId) await adminCall("DELETE", `/rest/v1/quizzes?id=eq.${fixture.quizId}`, null, { quiet: true });
  for (const id of createdUserIds) {
    await adminCall("DELETE", `/rest/v1/organization_members?user_id=eq.${id}`, null, { quiet: true });
    await adminCall("DELETE", `/auth/v1/admin/users/${id}`, null, { quiet: true });
  }
  // Verify zero residue on the exam/paper chain and staff accounts.
  let residual = 0;
  for (const examId of [fixture.examId, fixture.lockdownExamId].filter(Boolean)) {
    const r = await adminCall("GET", `/rest/v1/exams?id=eq.${examId}&select=id`, null, { quiet: true });
    residual += Array.isArray(r.json) ? r.json.length : 0;
  }
  if (fixture.quizId) {
    const r = await adminCall("GET", `/rest/v1/quizzes?id=eq.${fixture.quizId}&select=id`, null, { quiet: true });
    residual += Array.isArray(r.json) ? r.json.length : 0;
  }
  for (const id of fixture.attemptIds) {
    const r = await adminCall("GET", `/rest/v1/exam_attempts?id=eq.${id}&select=id`, null, { quiet: true });
    residual += Array.isArray(r.json) ? r.json.length : 0;
  }
  for (const id of createdUserIds) {
    const r = await adminCall("GET", `/rest/v1/organization_members?user_id=eq.${id}&select=user_id`, null, { quiet: true });
    residual += Array.isArray(r.json) ? r.json.length : 0;
  }
  return residual;
}

/** Loads the real livekit-client UMD bundle in a secure page and tries a join. */
let umdPath = null;
try {
  // livekit-client's `exports` map only exposes "."; its main entry IS the
  // UMD build (dist/livekit-client.umd.js). Resolving the deep path directly
  // throws ERR_PACKAGE_PATH_NOT_EXPORTED even though the file exists.
  umdPath = require.resolve("livekit-client");
} catch {
  umdPath = null;
}

async function tryLiveKitJoin(page, serverUrl, jwt) {
  // Serve the bundle SAME-ORIGIN through a fulfilled route (CSP 'self'), not as
  // an inline <script>: the probe therefore works even under a strict CSP.
  if (!page.__lkRouted) {
    const source = readFileSync(umdPath, "utf8");
    await page.route("**/__lk-probe.js", (route) =>
      route.fulfill({ status: 200, contentType: "application/javascript", body: source }),
    );
    page.__lkRouted = true;
  }
  await page.goto(`${BASE}/api/health`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  // Re-inject on EVERY call: page.goto() above creates a brand-new document,
  // so a `__lkInjected` flag cached on the Page object outlives the JS realm
  // and left `window.LivekitClient` undefined on the second probe (run
  // 49063720296 positive control). The route itself DOES survive navigation.
  if (!(await page.evaluate(() => typeof window.LivekitClient?.Room === "function"))) {
    await page.addScriptTag({ url: "/__lk-probe.js" });
  }
  await page.waitForFunction(() => typeof window.LivekitClient?.Room === "function", null, { timeout: 15_000 });
  return page.evaluate(async ({ url, token }) => {
    const room = new window.LivekitClient.Room();
    let outcome = "pending";
    const timer = setTimeout(() => { if (outcome === "pending") outcome = "timeout"; }, 20_000);
    try {
      await room.connect(url, token, { autoSubscribe: false });
      outcome = "connected";
      const participants = room.remoteParticipants.size;
      await room.disconnect();
      clearTimeout(timer);
      return { outcome, participants };
    } catch (error) {
      clearTimeout(timer);
      try { await room.disconnect(); } catch {}
      return { outcome: "refused", error: String(error?.message ?? error).slice(0, 240) };
    }
  }, { url: serverUrl, token: jwt });
}

// ── main ────────────────────────────────────────────────────────────────────

console.log(`target ${BASE} · run ${RUN_TAG} · mode ${RENDEZVOUS ? "sealed-rendezvous fixture" : AUTO_FIXTURE ? "auto-provisioned fixture" : "legacy fixture"}`);
console.log(`candidate browser chromium · supervisor browser chromium · headless ${HEADLESS}`);

const browser = await chromium.launch({
  headless: HEADLESS,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
    "--no-sandbox",
  ],
});

function newCandidateContext() {
  return browser.newContext({ permissions: ["camera", "microphone"], baseURL: BASE, ignoreHTTPSErrors: true });
}

const candidate1 = await newCandidateContext();
await candidate1.grantPermissions(["camera", "microphone"], { origin: BASE });
const candidate2 = await newCandidateContext();
await candidate2.grantPermissions(["camera", "microphone"], { origin: BASE });
const supervisor = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
const adminCtx = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
const anon = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
const other = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
const probe = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });

const candidatePage = await candidate1.newPage();
const candidate2Page = await candidate2.newPage();
const supervisorPage = await supervisor.newPage();
const adminPage = await adminCtx.newPage();
const anonPage = await anon.newPage();
const otherPage = await other.newPage();
const probePage = await probe.newPage();

for (const [tag, page] of [
  ["candidate1", candidatePage],
  ["candidate2", candidate2Page],
  ["supervisor", supervisorPage],
  ["admin", adminPage],
  ["other", otherPage],
  ["anon", anonPage],
]) {
  page.on("pageerror", (error) => console.log(`${tag} PAGEERROR ${String(error).slice(0, 200)}`));
  page.on("response", (response) => {
    if (response.status() < 400) return;
    void response
      .text()
      .then((text) => console.log(`${tag} HTTP ${response.status()} ${response.url().replace(BASE, "")} :: ${text.replace(/\s+/g, " ").slice(0, 240)}`))
      .catch(() => {});
  });
}

function observeGrants(page, label) {
  page.on("response", (response) => {
    if (!response.url().includes("/api/livekit/token")) return;
    void response.text().then((text) => {
      let body = null;
      try { body = JSON.parse(text); } catch {}
      if (body?.token && body?.serverUrl) {
        fixture.candidateJwt[label] = { jwt: body.token, serverUrl: body.serverUrl };
      }
    });
  });
}
observeGrants(candidatePage, "ONE");
observeGrants(candidate2Page, "TWO");

async function openCandidatePaper(page, attempt, token, label) {
  await page.goto(`${BASE}/api/health`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.evaluate(
    ([key, value]) => window.localStorage.setItem(key, value),
    [`evalora-attempt-${attempt}`, JSON.stringify({ token, exam_id: EXAM, entry_href: "/exam-access" })],
  );
  await page.goto(`${BASE}/take-exam/${attempt}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const playing = await waitFor(async () => {
    const s = await sample(page);
    return s && s.width > 0 ? s : null;
  }, 90_000);
  if (!playing) {
    const diagnosis = await page.evaluate(() => ({
      url: location.href,
      text: document.body.innerText.replace(/\s+/g, " ").slice(0, 400),
    })).catch(() => ({ url: "?", text: "?" }));
    assert(false, `no playing video on ${label} paper :: ${diagnosis.url} :: ${diagnosis.text}`);
  }
  assert(playing.tracks.some((t) => t === "video:live"), `${label} camera track not live`);
  const first = await sample(page);
  await sleep(2000);
  const second = await sample(page);
  assert(signature(first) !== signature(second), `${label} frames frozen over 2s`);
  return playing;
}

let supPrimary, supSecond, adminPrimary;

try {
  // ── 0. Provisioning ───────────────────────────────────────────────────────
  if (RENDEZVOUS) {
    const ready = await check("sealed fixture is provisioned and both candidates are admitted through /api/exam/access", async () => {
      await provisionViaRendezvous();
      return `exam ${EXAM}, attempts ${fixture.attemptIds.length}, lockdown exam ${fixture.lockdownExamId}`;
    });
    if (!ready) throw new Error("sealed rendezvous provisioning did not complete; aborting before any video step");
    [supPrimary, supSecond, adminPrimary] = fixture.staff;
  } else if (AUTO_FIXTURE) {
    await check("synthetic fixture provisions and both candidates are admitted through /api/exam/access", async () => {
      await provisionFixture();
      return `exam ${EXAM}, attempts ${fixture.attemptIds.length}, lockdown exam ${fixture.lockdownExamId}`;
    });
    if (!fixture.ONE || !fixture.TWO) throw new Error("fixture provisioning did not complete; aborting before any video step");
    supPrimary = await createStaff(fixture.staff[0]);
    supSecond = await createStaff(fixture.staff[1]);
    adminPrimary = await createStaff(fixture.staff[2]);
    console.log("temporary staff accounts created (supervisor, cross-tenant supervisor, org admin)");
  } else {
    supPrimary = { email: process.env.SUP_EMAIL, password: process.env.SUP_PASS };
    supSecond = { email: process.env.SUP2_EMAIL, password: process.env.SUP2_PASS };
    if (SUPA && SUPA_KEY && (!supPrimary.email || !supPrimary.password)) {
      const legacySpec = buildFixtureSpec({ runTag: RUN_TAG, orgPrimary: ORG_PRIMARY, orgSecond: ORG_SECOND });
      supPrimary = await createStaff(legacySpec.staff[0]);
      supSecond = await createStaff(legacySpec.staff[1]);
    }
  }

  if (ONLY_SETUP) {
    line("provisioning-only probe", "PASS", "fixture and staff created; tearing down");
    throw new Error("ONLY_SETUP");
  }

  if (ONLY_AUTH) {
    await check("auth probe: primary supervisor sign-in", async () => (await signIn(supervisorPage, supPrimary.email, supPrimary.password)).url);
    if (supSecond?.email) {
      await check("auth probe: second-institution supervisor sign-in", async () => (await signIn(otherPage, supSecond.email, supSecond.password, "second institution")).url);
    }
    if (adminPrimary?.email) {
      await check("auth probe: org admin sign-in", async () => (await signIn(adminPage, adminPrimary.email, adminPrimary.password, "org admin")).url);
    }
    throw new Error("ONLY_AUTH");
  }

  // ── A. Both candidates publish real moving video ──────────────────────────
  const candidate1Up = await check("candidate ONE camera is captured, published and moving", async () => {
    const playing = await openCandidatePaper(candidatePage, fixture.ONE?.attempt ?? ATTEMPT, fixture.ONE?.token ?? TOKEN, "ONE");
    await shot(candidatePage, "candidate-one-publishing");
    return `${playing.width}x${playing.height}, live track, frames change over 2s`;
  });

  await check("candidate ONE grant is scoped, publish-only (cannot subscribe to peers)", async () => {
    const grant = await waitFor(async () => fixture.candidateJwt.ONE, 20_000);
    assert(grant, "no LiveKit token observed for candidate ONE");
    const claims = grantOf(grant.jwt);
    const video = claims?.video ?? {};
    assert(video.room === `exam-${EXAM}`, `room ${video.room}`);
    assert(video.canPublish === true, "candidate cannot publish");
    assert(video.canSubscribe === false, "candidate MUST NOT subscribe to other candidates");
    assert(video.canPublishData === false, "candidate MUST NOT publish data channels");
    assert(typeof claims?.nbf === "number", "candidate JWT carries nbf (required for revokeTokenTs)");
    return `room ${video.room}, canPublish true, canSubscribe false, canPublishData false, nbf ${claims.nbf}`;
  });

  if (candidate1Up) {
    await check("candidate TWO joins simultaneously and publishes moving video", async () => {
      const playing = await openCandidatePaper(candidate2Page, fixture.TWO.attempt, fixture.TWO.token, "TWO");
      await waitFor(async () => fixture.candidateJwt.TWO, 20_000);
      await shot(candidate2Page, "candidate-two-publishing");
      return `${playing.width}x${playing.height}, second independent context`;
    });
  }

  // ── B. Supervisor: real sign-in, subscribe-only grant, multi-candidate UI ──
  const signedIn = await check("supervisor signs in through the real login form", async () => {
    const r = await signIn(supervisorPage, supPrimary.email, supPrimary.password);
    return `landed at ${r.url}`;
  });

  if (signedIn) {
    await check("supervisor grant is subscribe-only for this examination", async () => {
      const reply = await supervisorPage.evaluate(async (exam) => {
        const response = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ exam_id: exam, role: "supervisor" }),
        });
        return { status: response.status, body: await response.text() };
      }, EXAM);
      assert(reply.status === 200, `token answered ${reply.status} ${reply.body.slice(0, 200)}`);
      const claims = grantOf(JSON.parse(reply.body).token);
      assert(claims?.video?.room === `exam-${EXAM}`, "wrong room");
      assert(claims?.video?.canPublish === false, "supervisor must not publish");
      assert(claims?.video?.canSubscribe === true, "supervisor must subscribe");
      return `canPublish false, canSubscribe true, room ${claims.video.room}`;
    });

    await check("supervision UI connects to the LiveKit room", async () => {
      await supervisorPage.goto(`${BASE}/dashboard/exams/${EXAM}/proctor`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      const state = await waitFor(async () => {
        const badge = await supervisorBadge(supervisorPage);
        return badge.connected ? badge : null;
      }, 90_000);
      assert(state, `room never connected: ${(await supervisorBadge(supervisorPage)).raw}`);
      return "badge reads 'Video room connected'";
    });

    await check("TWO simultaneous candidates are visible in the supervisor UI", async () => {
      const state = await waitFor(async () => {
        const badge = await supervisorBadge(supervisorPage);
        return badge.candidates === 2 && badge.feeds >= 2 ? badge : null;
      }, 90_000);
      assert(state, `expected 2 candidates / ≥2 feeds: ${JSON.stringify(await supervisorBadge(supervisorPage))}`);
      const names = await supervisorPage.evaluate(() => ({
        one: /ARENA LIVE PROCTOR CANDIDATE ONE/i.test(document.body.innerText),
        two: /ARENA LIVE PROCTOR CANDIDATE TWO/i.test(document.body.innerText),
      }));
      assert(names.one && names.two, `both candidate names must appear: ${JSON.stringify(names)}`);
      return `${state.candidates} candidates connected, ${state.feeds} video feeds, both names on tiles`;
    });

    await check("each candidate's own tile decodes moving, distinct video", async () => {
      const first = await waitFor(async () => {
        const tiles = await sampleCandidateTiles(supervisorPage);
        return tiles.filter((t) => t.label === "ONE").length >= 1 && tiles.filter((t) => t.label === "TWO").length >= 1 ? tiles : null;
      }, 60_000);
      assert(first, "supervisor did not render a decoding video on BOTH named candidate tiles");
      await sleep(2500);
      const second = await sampleCandidateTiles(supervisorPage);
      const oneA = first.find((t) => t.label === "ONE");
      const twoA = first.find((t) => t.label === "TWO");
      const oneB = second.find((t) => t.label === "ONE");
      const twoB = second.find((t) => t.label === "TWO");
      assert(oneB && twoB, "both tiles must still be playing 2.5s later");
      assert(signature(oneA) !== signature(oneB), "candidate ONE tile is a frozen/static frame");
      assert(signature(twoA) !== signature(twoB), "candidate TWO tile is a frozen/static frame");
      assert(signature(oneA) !== signature(twoA), "both tiles show the identical picture — feeds are not distinct");
      await shot(supervisorPage, "supervisor-two-candidates");
      return `ONE ${oneA.width}x${oneA.height} moving, TWO ${twoA.width}x${twoA.height} moving, distinct signatures`;
    });

    // ── B2. Org admin permissions ────────────────────────────────────────────
    if (adminPrimary) {
      await check("an organization admin also receives a subscribe-only supervision grant", async () => {
        await signIn(adminPage, adminPrimary.email, adminPrimary.password, "org admin");
        const reply = await adminPage.evaluate(async (exam) => {
          const response = await fetch("/api/livekit/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ exam_id: exam, role: "supervisor" }),
          });
          return { status: response.status, body: await response.text() };
        }, EXAM);
        assert(reply.status === 200, `org admin answered ${reply.status} ${reply.body.slice(0, 200)}`);
        const claims = grantOf(JSON.parse(reply.body).token);
        assert(claims?.video?.canPublish === false && claims?.video?.canSubscribe === true, "admin grant must be subscribe-only");
        return `org admin subscribe-only grant for exam-${EXAM.slice(0, 8)}…`;
      });
    }

    // ── C. Early submission → active LiveKit revocation, peer unaffected ─────
    const submitted = await check("candidate ONE submits early through /api/exam/submit", async () => {
      const reply = await appPost("/api/exam/submit", {
        attempt_id: fixture.ONE.attempt,
        token: fixture.ONE.token,
        idempotency_key: `proctor-submit-${RUN_TAG}`,
      });
      assert(reply.status === 200 && (reply.json?.status === "submitted" || reply.json?.already_submitted),
        `submit answered ${reply.status} ${reply.text.slice(0, 300)}`);
      return `HTTP 200, status ${reply.json.status}, submitted_at ${reply.json.submitted_at}`;
    });

    if (submitted) {
      await check("after early submission, candidate ONE disappears while candidate TWO stays live", async () => {
        const state = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          if (badge.candidates !== 1) return null;
          const tiles = await sampleCandidateTiles(supervisorPage);
          if (!tiles.some((t) => t.label === "TWO")) return null;
          return { badge, tiles };
        }, 60_000);
        assert(state, `supervisor did not converge to 1 remaining candidate (TWO): ${JSON.stringify(await supervisorBadge(supervisorPage))}`);
        const a = await sampleCandidateTiles(supervisorPage);
        await sleep(2000);
        const b = await sampleCandidateTiles(supervisorPage);
        const twoA = a.find((t) => t.label === "TWO");
        const twoB = b.find((t) => t.label === "TWO");
        assert(twoA && twoB && signature(twoA) !== signature(twoB), "candidate TWO must KEEP streaming (room must NOT be torn down)");
        assert(!b.some((t) => t.label === "ONE"), "candidate ONE tile must be gone");
        await shot(supervisorPage, "supervisor-after-early-submit");
        return `${state.badge.candidates} candidate left (TWO still moving), ONE revoked without disturbing the room`;
      });

      await check("submitted attempt cannot obtain a new LiveKit token (403)", async () => {
        const reply = await appPost("/api/livekit/token", {
          exam_id: EXAM,
          role: "candidate",
          attempt_id: fixture.ONE.attempt,
          token: fixture.ONE.token,
        });
        assert(reply.status === 403, `expected 403, got ${reply.status} ${reply.text.slice(0, 200)}`);
        return `403 ${reply.json?.error ?? ""}`;
      });

      if (umdPath && existsSync(umdPath)) {
        await check("candidate ONE's ALREADY-ISSUED JWT can no longer join the room (revokeTokenTs)", async () => {
          const grant = fixture.candidateJwt.ONE;
          assert(grant, "no previously issued candidate ONE JWT captured");
          const outcome = await tryLiveKitJoin(probePage, grant.serverUrl, grant.jwt);
          assert(outcome.outcome === "refused",
            `the pre-submission JWT still joined the room (${JSON.stringify(outcome)}) — token invalidation is NOT effective`);
          return `old JWT refused after early submission :: ${outcome.error}`;
        });
      } else {
        line("candidate ONE's ALREADY-ISSUED JWT can no longer join the room (revokeTokenTs)", "SKIP", "livekit-client UMD bundle not resolvable");
      }
    }

    // ── D. Reconnection & participant lifecycle of candidate TWO ────────────
    // NOTE: Playwright's context.setOffline(true) only emulates HTTP offline in
    // CDP — it does NOT sever established WebRTC ICE/SRTP sockets (run
    // 49059289658 proved the media kept flowing). Claiming a media blackout
    // from setOffline would be false evidence. This suite therefore exercises
    // three REAL lifecycle events instead:
    //   D1 full page reload (LiveKit resume/rejoin under the SAME identity),
    //   D2 graceful unmount/navigation away (livekit-client sends Leave),
    //   D3 abrupt browser-context kill (no unload: server must reclaim the
    //      participant once its reconnect retention window expires).
    if (candidate1Up) {
      await check("candidate TWO reloads and reconnects with NO duplicate participant", async () => {
        await candidate2Page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
        const resumed = await waitFor(async () => {
          const s = await sample(candidate2Page);
          return s && s.width > 0 ? s : null;
        }, 90_000);
        assert(resumed, "candidate TWO camera did not resume after a full page reload");
        const recovered = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          if (!badge.connected || badge.candidates !== 1 || badge.feeds !== 1) return null;
          const a = (await sampleCandidateTiles(supervisorPage)).find((t) => t.label === "TWO");
          if (!a) return null;
          await sleep(2000);
          const b = (await sampleCandidateTiles(supervisorPage)).find((t) => t.label === "TWO");
          return b && signature(a) !== signature(b) ? { badge, a } : null;
        }, 150_000);
        await shot(supervisorPage, "supervisor-recovered");
        assert(recovered, `no single moving TWO tile within 150s of reload: ${JSON.stringify(await supervisorBadge(supervisorPage))}`);
        return `identity candidate-${fixture.TWO.candidateId.slice(0, 8)}… resumed: exactly 1 candidate, 1 moving feed (old participant replaced, not duplicated)`;
      });

      await check("graceful departure (leaving the paper) removes candidate TWO from the supervisor UI", async () => {
        await candidate2Page.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        const started = Date.now();
        const cleared = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          return badge.connected && badge.candidates === 0 && badge.feeds === 0 ? badge : null;
        }, 90_000);
        assert(cleared, `supervisor still lists TWO after a graceful Leave: ${JSON.stringify(await supervisorBadge(supervisorPage))}`);
        return `0 candidates, 0 feeds ${Math.round((Date.now() - started) / 1000)}s after unmount/Leave`;
      });

      await check("abrupt browser crash is reclaimed once LiveKit's reconnect window expires", async () => {
        // Rejoin first so there IS a live participant to lose abruptly.
        await openCandidatePaper(candidate2Page, fixture.TWO.attempt, fixture.TWO.token, "TWO");
        const rejoined = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          return badge.connected && badge.candidates === 1 && badge.feeds === 1 ? badge : null;
        }, 90_000);
        assert(rejoined, "candidate TWO could not rejoin for the abrupt-loss probe");
        const killedAt = Date.now();
        await candidate2.close(); // no pagehide/beforeunload guarantee
        const cleared = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          return badge.connected && badge.candidates === 0 && badge.feeds === 0 ? badge : null;
        }, 240_000, 3000);
        assert(cleared, `240s after an abrupt kill the supervisor still lists the dead participant: ${JSON.stringify(await supervisorBadge(supervisorPage))}`);
        await shot(supervisorPage, "supervisor-after-crash-reclaim");
        return `dead participant reclaimed ${Math.round((Date.now() - killedAt) / 1000)}s after abrupt kill (LiveKit reconnect retention window)`;
      });

      // Positive control for the JWT probe above: candidate TWO never submitted,
      // so its still-valid JWT MUST join once its own context has left. This
      // proves the ONE refusal above is due to revocation, not a broken probe.
      if (umdPath && existsSync(umdPath) && fixture.candidateJwt.TWO) {
        await check("positive control: candidate TWO's still-valid JWT does join (probe is valid)", async () => {
          const grant = fixture.candidateJwt.TWO;
          const outcome = await tryLiveKitJoin(probePage, grant.serverUrl, grant.jwt);
          assert(outcome.outcome === "connected",
            `a still-valid JWT failed to join (${JSON.stringify(outcome)}) — the ONE revocation result above would be inconclusive`);
          return `valid JWT joined successfully (${outcome.participants} remote participant(s)), then disconnected`;
        });
      }
    }

    // ── E. Authorization boundaries ──────────────────────────────────────────
    await check("an unauthenticated caller cannot obtain a supervisor grant", async () => {
      await anonPage.goto(`${BASE}/api/health`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      const reply = await anonPage.evaluate(async (exam) => {
        const response = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ exam_id: exam, role: "supervisor" }),
        });
        return { status: response.status, body: (await response.text()).slice(0, 200) };
      }, EXAM);
      assert(reply.status === 401 || reply.status === 403, `anonymous answered ${reply.status}`);
      return `${reply.status} ${reply.body}`;
    });

    await check("candidate credentials cannot obtain a supervisor grant", async () => {
      const reply = await appPost("/api/livekit/token", {
        exam_id: EXAM,
        role: "supervisor",
        attempt_id: fixture.TWO?.attempt ?? ATTEMPT,
        token: fixture.TWO?.token ?? TOKEN,
      });
      assert(reply.status === 401 || reply.status === 403, `candidate credentials answered ${reply.status} ${reply.text.slice(0, 200)}`);
      return `${reply.status} ${reply.json?.error ?? ""}`;
    });

    if (supSecond?.email) {
      await check("a signed-in supervisor of ANOTHER institution is refused (403)", async () => {
        await signIn(otherPage, supSecond.email, supSecond.password, "second institution");
        const reply = await otherPage.evaluate(async (exam) => {
          const response = await fetch("/api/livekit/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ exam_id: exam, role: "supervisor" }),
          });
          return { status: response.status, body: (await response.text()).slice(0, 200) };
        }, EXAM);
        assert(reply.status === 403, `cross-institution answered ${reply.status} ${reply.body}`);
        return `403 ${reply.body}`;
      });
    }

    await check("the supervisor UI is closed to anonymous visitors", async () => {
      const response = await anonPage.goto(`${BASE}/dashboard/exams/${EXAM}/proctor`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      const url = anonPage.url();
      const status = response?.status() ?? 0;
      const hasBadge = /Video room connected/.test(await anonPage.evaluate(() => document.body.innerText).catch(() => ""));
      assert(!hasBadge && (url.includes("/login") || status === 401 || status === 403 || status === 404 || status === 307 || status === 302),
        `anonymous reached the proctoring console: ${status} ${url}`);
      return `anonymous redirected/refused (${status} → ${url.replace(BASE, "")})`;
    });
  }

  // ── F. Secure Browser admission gate (server-enforced, production) ────────
  if (AUTO_FIXTURE && fixture.lockdownCodes) {
    await check("Secure Browser: an ordinary browser is refused when require_app is on", async () => {
      const reply = await appPost("/api/exam/access", fixture.lockdownCodes);
      assert(reply.status === 403 || reply.status === 428 || reply.status === 401,
        `lockdown-gated exam admitted a plain browser: ${reply.status} ${reply.text.slice(0, 250)}`);
      assert(!reply.json?.attempt_id, "no attempt may be created without a valid Secure Browser attestation");
      return `plain browser refused (${reply.status}) :: ${(reply.json?.error ?? "").slice(0, 160)}`;
    });
  }
} catch (error) {
  const message = String(error?.message ?? "");
  const sentinel = (ONLY_SETUP && message === "ONLY_SETUP") || (ONLY_AUTH && message === "ONLY_AUTH");
  if (!sentinel) line("unexpected harness failure", "FAIL", String(error?.stack ?? error).slice(0, 600));
} finally {
  await browser.close().catch(() => {});
  if (RENDEZVOUS) {
    // The runner holds no privileged key by design: the operator applies the
    // spec's FK-safe teardown-sql + residue-sql and publishes that SQL proof.
    console.log(`RENDEZVOUS-COMPLETE run_tag=${RUN_TAG} exam=${EXAM} quiz=${fixture.quizId}`);
    line(
      "fixture teardown leaves zero synthetic residue",
      "SKIP",
      "sealed-rendezvous mode: operator applies teardown-sql + residue-sql (exact synthetic ids) and publishes the zero-residue proof",
    );
  } else if (AUTO_FIXTURE && SUPA && SUPA_KEY) {
    try {
      const residual = await teardownFixture();
      line("fixture teardown leaves zero synthetic residue", residual === 0 ? "PASS" : "FAIL", `${residual} residual row(s)`);
    } catch (error) {
      line("fixture teardown", "FAIL", String(error).slice(0, 300));
    }
  } else if (createdUserIds.length && SUPA && SUPA_KEY) {
    for (const id of createdUserIds) {
      await adminCall("DELETE", `/rest/v1/organization_members?user_id=eq.${id}`, null, { quiet: true });
      await adminCall("DELETE", `/auth/v1/admin/users/${id}`, null, { quiet: true });
    }
  }
}

console.log("");
console.log(`SUMMARY ${results.filter((r) => r.status === "PASS").length} PASS, ${results.filter((r) => r.status === "FAIL").length} FAIL, ${results.filter((r) => r.status === "SKIP").length} SKIP`);
process.exit(failures > 0 ? 1 : 0);
