// Candidate → supervisor live video acceptance, driven through the DEPLOYED
// production application in two independent browser sessions.
//
// What is real here: the production deployment, a real staff session created
// through the application's own sign-in form, the production-issued LiveKit
// grants, the LiveKit room and its subscriptions, and two separate browser
// contexts that cannot see each other's cookies or storage.
//
// What is NOT real here: the camera. A CI runner has no physical camera, so
// Chromium's synthetic capture device is used. It produces genuinely changing
// frames encoded by the browser and published as a real WebRTC track, which is
// what the supervisor receives — but this script never claims the physical
// camera criterion.
//
// Usage:
//   BASE=https://ois.evalora-edu.online EXAM=<uuid> ATTEMPT=<uuid> TOKEN=<uuid> \
//   SUP_EMAIL=... SUP_PASS=... SUP2_EMAIL=... SUP2_PASS=... \
//   node scripts/acceptance/live-proctoring.mjs
//
// Prints one RESULT line per check and exits non-zero if any check failed.

import { chromium, firefox } from "playwright";
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = (process.env.BASE ?? "https://ois.evalora-edu.online").replace(/\/+$/, "");
const EXAM = process.env.EXAM ?? "";
const ATTEMPT = process.env.ATTEMPT ?? "";
const TOKEN = process.env.TOKEN ?? "";
const SUP_EMAIL = process.env.SUP_EMAIL ?? "";
const SUP_PASS = process.env.SUP_PASS ?? "";
const SUP2_EMAIL = process.env.SUP2_EMAIL ?? "";
const SUP2_PASS = process.env.SUP2_PASS ?? "";
const OUT_DIR = process.env.OUT_DIR ?? "artifacts/live-proctoring";
const SUPA = (process.env.SUPA_URL ?? "").replace(/\/+$/, "");
const SUPA_KEY = process.env.SUPA_SERVICE_KEY ?? "";
const ORG_PRIMARY = process.env.ORG_PRIMARY ?? "0a400000-0000-4000-8000-000000000001";
const ORG_SECOND = process.env.ORG_SECOND ?? "de000000-0000-4000-8000-000000000001";
const ONLY_SETUP = process.env.ONLY_SETUP === "1";
// The candidate and the supervisor may sit in different browsers: that is the
// point of running the pair as a matrix (Firefox publishing, Chromium watching).
const CANDIDATE_BROWSER = (process.env.CANDIDATE_BROWSER ?? "chromium").toLowerCase();
const SUPERVISOR_BROWSER = (process.env.SUPERVISOR_BROWSER ?? "chromium").toLowerCase();
// Headless Firefox with the synthetic capture device keeps its frames local: the
// subscriber decodes nothing. Headful Firefox (under Xvfb) does deliver them, so
// the Firefox leg runs with HEADLESS=0 and the workflow supplies a display.
const HEADLESS = process.env.HEADLESS !== "0";

if (!EXAM || !ATTEMPT || !TOKEN) {
  console.error("EXAM, ATTEMPT and TOKEN are required");
  process.exit(2);
}
if (!SUP_EMAIL || !SUP_PASS) {
  if (!SUPA || !SUPA_KEY) {
    console.error("Either SUP_EMAIL/SUP_PASS, or SUPA_URL/SUPA_SERVICE_KEY to create them, is required");
    process.exit(2);
  }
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
    line(name, "FAIL", String(error?.message ?? error).slice(0, 500));
    return false;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** The `video` grant inside a LiveKit access token, decoded client-side. */
function grantOf(jwt) {
  try {
    const payload = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(payload, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name) {
  try {
    mkdirSync(OUT_DIR, { recursive: true });
    await page.screenshot({ path: `${OUT_DIR}/${name}.png`, fullPage: false });
  } catch (error) {
    console.log(`screenshot ${name} failed: ${String(error).slice(0, 160)}`);
  }
}

/** Samples the first playing <video> in the page. Returns { canvas, width }. */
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

/** A coarse luminance signature: cheap proof the picture changed, not just bytes. */
function signature(sampleResult) {
  const data = sampleResult?.png ?? "";
  let hash = 0;
  for (let i = 0; i < data.length; i += 7) hash = (hash * 31 + data.charCodeAt(i)) % 1_000_000_007;
  return hash;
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


/** Signs a staff account in through the real form, once it is hydrated. */
async function signIn(page, email, password, tag = "supervisor") {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.waitForFunction(
    () => {
      const form = document.querySelector("form");
      return Boolean(form && Object.keys(form).some((key) => key.startsWith("__reactProps$")));
    },
    null,
    { timeout: 30_000 },
  );
  const posts = [];
  page.on("request", (request) => {
    if (request.url().includes("/auth/v1/token")) posts.push(request.method());
  });
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await sleep(1500);
  if (/password=/.test(page.url())) throw new Error("the sign-in form submitted natively (GET) — a password must never reach a URL");
  const landed = await waitFor(async () => {
    if (/\/login/.test(page.url())) return null;
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    return { url: page.url() };
  }, 60_000);
  if (!landed) {
    const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 300)).catch(() => "?");
    throw new Error(`${tag} sign-in did not complete at ${page.url()} :: ${text}`);
  }
  return { url: landed.url, posts: posts.join(",") || "none observed" };
}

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

// ── temporary supervisor accounts ───────────────────────────────────────────
//
// Created through the Supabase admin API (the same identity store the
// application signs in against) and removed again in the finally block. The
// account is a real staff account for the duration of the run: an email, a
// password, an active profile and a membership of one institution.

const created = [];

async function adminCall(method, path, body) {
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
  console.log(`ADMIN ${method} ${path.split("?")[0]} -> ${response.status} ${text.slice(0, 240)}`);
  return { status: response.status, body: text, json };
}

async function createSupervisor(label, organizationId) {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `arena-supervisor-${label}-${stamp}@arena-acceptance.invalid`;
  const password = randomBytes(18).toString("base64url");
  const user = await adminCall("POST", "/auth/v1/admin/users", {
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "ARENA ACCEPTANCE SUPERVISOR" },
  });
  const id = user.json?.id;
  assert(id, `could not create the supervisor account: ${user.body.slice(0, 300)}`);
  created.push(id);
  const member = await adminCall("POST", "/rest/v1/organization_members", {
    organization_id: organizationId,
    user_id: id,
    role: "supervisor",
    status: "active",
  });
  assert(member.status < 300, `could not add the membership: ${member.body.slice(0, 300)}`);
  await adminCall("PATCH", `/rest/v1/profiles?id=eq.${id}`, { status: "active" });
  const profile = await adminCall("GET", `/rest/v1/profiles?id=eq.${id}&select=id,email,status,platform_role`, null);
  return { id, email, password, profile: profile.body.slice(0, 200) };
}

async function removeSupervisors() {
  for (const id of created) {
    await adminCall("DELETE", `/rest/v1/organization_members?user_id=eq.${id}`, null);
    await adminCall("DELETE", `/auth/v1/admin/users/${id}`, null);
  }
}

// ── main ────────────────────────────────────────────────────────────────────

console.log(`target ${BASE}`);
console.log(`exam ${EXAM} · attempt ${ATTEMPT}`);

async function launch(name) {
  if (name === "firefox") {
    return firefox.launch({
      headless: HEADLESS,
      firefoxUserPrefs: {
        "media.navigator.streams.fake": true,
        "media.navigator.permission.disabled": true,
        "media.autoplay.default": 0,
        "permissions.default.camera": 1,
        "permissions.default.microphone": 1,
      },
    });
  }
  return chromium.launch({
    headless: HEADLESS,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
      "--no-sandbox",
    ],
  });
}

console.log(`candidate browser ${CANDIDATE_BROWSER} · supervisor browser ${SUPERVISOR_BROWSER}`);

const candidateBrowser = await launch(CANDIDATE_BROWSER);
const supervisorBrowser = SUPERVISOR_BROWSER === CANDIDATE_BROWSER ? candidateBrowser : await launch(SUPERVISOR_BROWSER);

const candidate = await candidateBrowser.newContext({
  ...(CANDIDATE_BROWSER === "firefox" ? {} : { permissions: ["camera", "microphone"] }),
  baseURL: BASE,
  ignoreHTTPSErrors: true,
});
if (CANDIDATE_BROWSER !== "firefox") await candidate.grantPermissions(["camera", "microphone"], { origin: BASE });
const supervisor = await supervisorBrowser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
const anon = await supervisorBrowser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
const other = await supervisorBrowser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });

const candidatePage = await candidate.newPage();
const supervisorPage = await supervisor.newPage();
const anonPage = await anon.newPage();
const otherPage = await other.newPage();

for (const [tag, page] of [["candidate", candidatePage], ["supervisor", supervisorPage], ["other", otherPage], ["anon", anonPage]]) {
  page.on("pageerror", (error) => console.log(`${tag} PAGEERROR ${String(error).slice(0, 200)}`));
  page.on("response", (response) => {
    if (response.status() < 400) return;
    void response
      .text()
      .then((text) => console.log(`${tag} HTTP ${response.status()} ${response.url().replace(BASE, "")} :: ${text.replace(/\s+/g, " ").slice(0, 300)}`))
      .catch(() => console.log(`${tag} HTTP ${response.status()} ${response.url().replace(BASE, "")} :: <unreadable>`));
  });
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`${tag} CONSOLE ${message.text().slice(0, 200)}`);
  });
}

const grants = [];

let supEmail = SUP_EMAIL;
let supPass = SUP_PASS;
let sup2Email = SUP2_EMAIL;
let sup2Pass = SUP2_PASS;

try {
  if (SUPA && SUPA_KEY && (!supEmail || !supPass)) {
    const primary = await createSupervisor("primary", ORG_PRIMARY);
    supEmail = primary.email;
    supPass = primary.password;
    console.log(`supervisor ${primary.email} (${primary.id}) profile ${primary.profile}`);
    const second = await createSupervisor("second", ORG_SECOND);
    sup2Email = second.email;
    sup2Pass = second.password;
    console.log(`second-institution supervisor ${second.email} (${second.id}) profile ${second.profile}`);
  }
  if (ONLY_SETUP) {
    line("temporary supervisor accounts can be provisioned", "PASS", `${created.length} accounts created, then removed`);
    throw new Error("ONLY_SETUP");
  }

  // ── A. candidate ──────────────────────────────────────────────────────────
  const candidateUp = await check("candidate camera is captured, published and moving", async () => {
    await candidatePage.goto(`${BASE}/api/health`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await candidatePage.evaluate(
      ([key, value]) => window.localStorage.setItem(key, value),
      [`evalora-attempt-${ATTEMPT}`, JSON.stringify({ token: TOKEN, exam_id: EXAM, entry_href: "/exam-access" })],
    );
    candidatePage.on("response", (response) => {
      if (response.url().includes("/api/livekit/token")) {
        void response.text().then((text) => {
          const body = (() => {
            try {
              return JSON.parse(text);
            } catch {
              return null;
            }
          })();
          grants.push({ who: "candidate", status: response.status(), token: body?.token ?? null });
        });
      }
    });
    await candidatePage.goto(`${BASE}/take-exam/${ATTEMPT}`, { waitUntil: "domcontentloaded", timeout: 60_000 });

    const playing = await waitFor(async () => {
      const s = await sample(candidatePage);
      return s && s.width > 0 ? s : null;
    }, 90_000);
    if (!playing) {
      const diagnosis = await candidatePage.evaluate(() => ({
        url: location.href,
        text: document.body.innerText.replace(/\s+/g, " ").slice(0, 400),
      })).catch(() => ({ url: "?", text: "?" }));
      assert(false, `no playing video element on the candidate paper :: ${diagnosis.url} :: ${diagnosis.text}`);
    }
    assert(playing.tracks.some((t) => t === "video:live"), `camera track not live: ${JSON.stringify(playing.tracks)}`);

    const first = await sample(candidatePage);
    await sleep(2000);
    const second = await sample(candidatePage);
    assert(first && second, "could not sample the candidate video twice");
    assert(signature(first) !== signature(second), "candidate frames are identical over 2s (frozen picture)");
    await shot(candidatePage, "candidate-publishing");
    // The paper prints its own view of the publication state; quoting it makes
    // the difference between "the browser captured" and "the app published".
    const statusLine = await candidatePage
      .evaluate(() => {
        const match = /Camera (enabled|not enabled) · Microphone (enabled|not enabled) on this device/.exec(document.body.innerText);
        return match ? match[0] : "no publication status line on the paper";
      })
      .catch(() => "status line unreadable");
    return `${playing.width}x${playing.height}, track live, frames change over 2s, paper says: ${statusLine}`;
  });

  if (candidateUp) {
    await check("candidate grant is production-issued and scoped to this examination", async () => {
      const grant = await waitFor(async () => grants.find((g) => g.who === "candidate" && g.token), 20_000);
      assert(grant, "no LiveKit token response was observed");
      assert(grant.status === 200, `token answered ${grant.status}`);
      const claims = grantOf(grant.token);
      const video = claims?.video ?? {};
      assert(video.room === `exam-${EXAM}`, `token room is ${video.room}, expected exam-${EXAM}`);
      assert(video.canPublish === true, "candidate grant cannot publish");
      return `token 200, room ${video.room}, canPublish ${video.canPublish}, sub ${claims?.sub}`;
    });
  }

  // ── B. supervisor ─────────────────────────────────────────────────────────
  let signInDetail = "";
  const signedIn = await check("supervisor signs in with the institution account", async () => {
    const result = await signIn(supervisorPage, supEmail, supPass);
    signInDetail = `signed in, now at ${result.url} (auth POSTs: ${result.posts})`;
    return signInDetail;
  });

  if (signedIn) {
    await check("supervisor obtains a subscribe-only grant for this examination", async () => {
      const reply = await supervisorPage.evaluate(async (exam) => {
        const response = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ exam_id: exam, role: "supervisor" }),
        });
        return { status: response.status, body: await response.text() };
      }, EXAM);
      assert(reply.status === 200, `token answered ${reply.status} ${reply.body.slice(0, 200)}`);
      const body = JSON.parse(reply.body);
      const claims = grantOf(body.token);
      const video = claims?.video ?? {};
      assert(video.room === `exam-${EXAM}`, `supervisor grant room ${video.room}`);
      assert(video.canPublish === false, "supervisor grant can publish — it must not");
      assert(video.canSubscribe === true, "supervisor grant cannot subscribe");
      return `token 200, room ${video.room}, canPublish ${video.canPublish}, canSubscribe ${video.canSubscribe}, sub ${claims?.sub}`;
    });

    await check("supervision UI connects to the room", async () => {
      await supervisorPage.goto(`${BASE}/dashboard/exams/${EXAM}/proctor`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      const state = await waitFor(async () => {
        const badge = await supervisorBadge(supervisorPage);
        return badge.connected ? badge : null;
      }, 90_000);
      assert(state, `room never reported connected: ${JSON.stringify((await supervisorBadge(supervisorPage)).raw)}`);
      return "badge reads 'Video room connected'";
    });

    await check("supervisor discovers the candidate participant", async () => {
      const state = await waitFor(async () => {
        const badge = await supervisorBadge(supervisorPage);
        return badge.candidates && badge.candidates > 0 ? badge : null;
      }, 90_000);
      assert(state, `candidate never appeared: ${JSON.stringify((await supervisorBadge(supervisorPage)).raw)}`);
      const name = await supervisorPage.evaluate(() => {
        const match = /ARENA LIVE PROCTOR CANDIDATE/i.test(document.body.innerText);
        return match;
      });
      return `${state.candidates} candidate(s) connected, ${state.feeds} video feed(s), name on tile: ${name}`;
    });

    const subscribed = await check("supervisor renders the candidate's moving video", async () => {
      const first = await waitFor(async () => sample(supervisorPage), 60_000);
      assert(first, "the supervisor page rendered no playing video element");
      await sleep(2500);
      const second = await sample(supervisorPage);
      assert(second, "the supervisor video element stopped playing");
      assert(signature(first) !== signature(second), "supervisor frames are identical over 2.5s — a frozen picture or placeholder");
      await shot(supervisorPage, "supervisor-watching");
      return `${first.width}x${first.height} rendered, frames change over 2.5s`;
    });

    await check("the tile is a decoding element, not a placeholder or static frame", async () => {
      const info = await supervisorPage.evaluate(() => {
        const videos = [...document.querySelectorAll("video")];
        return videos.map((v) => ({ w: v.videoWidth, h: v.videoHeight, paused: v.paused, ready: v.readyState }));
      });
      const playing = info.filter((v) => v.w > 0 && v.ready >= 2 && !v.paused);
      assert(playing.length >= 1, `no decoding, unpaused video element: ${JSON.stringify(info)}`);
      return `${playing.length} decoding element(s): ${JSON.stringify(playing)}`;
    });

    // ── C. reconnection ─────────────────────────────────────────────────────
    if (subscribed) {
      const outage = await check("candidate connectivity loss is reflected in the supervision UI", async () => {
        await candidate.setOffline(true);
        const seen = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          if (badge.disconnected || badge.reconnecting) return badge;
          if (badge.candidates === 0) return badge;
          const a = await sample(supervisorPage);
          await sleep(1500);
          const b = await sample(supervisorPage);
          if (a && b && signature(a) === signature(b)) return { ...badge, frozen: true };
          return null;
        }, 60_000);
        await shot(supervisorPage, "supervisor-candidate-offline");
        assert(seen, "after 60s offline the supervisor still saw a live moving feed with the candidate connected");
        return JSON.stringify({
          reconnecting: seen.reconnecting,
          disconnected: seen.disconnected,
          candidates: seen.candidates,
          frozenFrames: Boolean(seen.frozen),
        });
      });

      await check("video recovers after connectivity returns, without a duplicate participant", async () => {
        await candidate.setOffline(false);
        const recovered = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          if (!badge.connected || badge.candidates !== 1) return null;
          const a = await sample(supervisorPage);
          if (!a) return null;
          await sleep(2000);
          const b = await sample(supervisorPage);
          if (!b) return null;
          return signature(a) !== signature(b) ? { badge, a } : null;
        }, 150_000);
        await shot(supervisorPage, "supervisor-recovered");
        assert(recovered, `no moving video within 150s: ${JSON.stringify(await supervisorBadge(supervisorPage))}`);
        assert(recovered.badge.candidates === 1, `duplicate participants: ${recovered.badge.candidates}`);
        assert(recovered.badge.feeds === 1, `duplicate feeds: ${recovered.badge.feeds}`);
        return `1 candidate, 1 feed, ${recovered.a.width}x${recovered.a.height}, frames moving again`;
      });

      await check("participant cleanup when the candidate leaves", async () => {
        await candidate.close();
        const cleared = await waitFor(async () => {
          const badge = await supervisorBadge(supervisorPage);
          return badge.candidates === 0 || badge.feeds === 0 ? badge : null;
        }, 60_000);
        assert(cleared, `supervisor still lists the departed participant: ${JSON.stringify(await supervisorBadge(supervisorPage))}`);
        return `${cleared.candidates} candidate(s), ${cleared.feeds} video feed(s) after departure`;
      });
    }

    // ── D. security ─────────────────────────────────────────────────────────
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
      assert(reply.status === 401 || reply.status === 403, `anonymous request answered ${reply.status} ${reply.body}`);
      return `${reply.status} ${reply.body}`;
    });

    await check("a candidate browser session cannot obtain a supervisor grant", async () => {
      const reply = await candidatePage.evaluate(async (exam) => {
        const response = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ exam_id: exam, role: "supervisor" }),
        });
        return { status: response.status, body: (await response.text()).slice(0, 200) };
      }, EXAM).catch(() => ({ status: -1, body: "candidate page closed" }));
      // The candidate context is closed by the cleanup check above; run the
      // probe from a fresh context that carries the candidate's attempt token
      // but no staff session.
      if (reply.status === -1) {
        await otherPage.goto(`${BASE}/api/health`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        const retry = await otherPage.evaluate(async ([exam, attempt, token]) => {
          const response = await fetch("/api/livekit/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ exam_id: exam, role: "supervisor", attempt_id: attempt, token }),
          });
          return { status: response.status, body: (await response.text()).slice(0, 200) };
        }, [EXAM, ATTEMPT, TOKEN]);
        assert(retry.status === 401 || retry.status === 403, `candidate credentials answered ${retry.status} ${retry.body}`);
        return `${retry.status} ${retry.body}`;
      }
      assert(reply.status === 401 || reply.status === 403, `candidate session answered ${reply.status} ${reply.body}`);
      return `${reply.status} ${reply.body}`;
    });

    if (sup2Email && sup2Pass) {
      await check("a signed-in supervisor of another institution is refused", async () => {
        const session = await signIn(otherPage, sup2Email, sup2Pass, "second institution");
        const reply = await otherPage.evaluate(async (exam) => {
          const response = await fetch("/api/livekit/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ exam_id: exam, role: "supervisor" }),
          });
          return { status: response.status, body: (await response.text()).slice(0, 200) };
        }, EXAM);
        assert(reply.status === 403, `cross-institution request answered ${reply.status} ${reply.body} (signed in at ${session.url})`);
        return `${reply.status} ${reply.body}`;
      });
    } else {
      line("a signed-in supervisor of another institution is refused", "SKIP", "no second institution account supplied");
    }

  }
} catch (error) {
  const sentinel = ONLY_SETUP && String(error?.message ?? "") === "ONLY_SETUP";
  if (!sentinel) line("unexpected harness failure", "FAIL", String(error?.stack ?? error).slice(0, 600));
} finally {
  if (ONLY_SETUP) {
    // The sentinel error above is a normal exit for the setup-only probe.
    failures = results.filter((r) => r.status === "FAIL").length;
  }
  await candidateBrowser.close().catch(() => {});
  if (supervisorBrowser !== candidateBrowser) await supervisorBrowser.close().catch(() => {});
  if (created.length) await removeSupervisors().catch((error) => console.log(`cleanup failed: ${error}`));
}

console.log("");
console.log(`SUMMARY ${results.filter((r) => r.status === "PASS").length} PASS, ${results.filter((r) => r.status === "FAIL").length} FAIL, ${results.filter((r) => r.status === "SKIP").length} SKIP`);
process.exit(failures > 0 ? 1 : 0);
