# Production acceptance — live proctoring closure

Run date: **2026-12-06, 10:05:23–10:13:39 UTC** (three runs of the two-session suite;
earlier exploratory runs the same morning).
Environment: the deployed application at `https://evalora-edu.online` and
`https://ois.evalora-edu.online`, driven from GitHub Actions runners (the coding
sandbox has no network path to production), LiveKit Cloud project
`evalora-6jsvpp9k.livekit.cloud`, Chromium and Firefox 1.49.1 Playwright builds.

This report closes what the 2026-12-06 acceptance left open (`docs/PRODUCTION_ACCEPTANCE_2026-12-06.md`)
and it **does not** declare EVALORA globally accepted: two items remain blocked on
hardware (a physical camera, a Windows host) and one browser combination failed.

---

## 1. Verdict

| Item | Verdict | Basis |
| --- | --- | --- |
| Regular exam autosave | **PASS** | Unchanged; re-verified in the 08:25–08:32 run (Firefox 8/8, Chromium 8/8) and production re-verified after that merge (§8) |
| Competition autosave (legacy identifiers) | **PASS** | Same run, Firefox 8/8, Chromium 8/8 |
| Firefox autosave | **PASS** | 27/27 checks in Firefox |
| Chrome autosave | **PASS** | 27/27 checks in Chromium |
| EVALORA Secure Browser autosave | **BLOCKED** | No Windows host and no signed desktop build (§7) |
| Candidate camera publication | **PASS with a synthetic device** | Browser captures, publishes to the production room, and the paper reports `Camera enabled · Microphone enabled`; **the physical-camera criterion is BLOCKED** (§6) |
| Supervisor video subscription | **PASS** (Chromium supervisor) | Real staff session, production grant, room joined, candidate discovered, 1 video feed (§3, §4) |
| Actual moving video display for a supervisor | **PASS** (Chromium candidate → Chromium supervisor) / **FAIL** (Firefox candidate) | Frames sampled 2.5 s apart differ; the tile is a decoding, unpaused element at 1280×720 (§3, §5) |
| Video reconnection | **PASS** | Candidate connection cut, supervisor picture froze, connection restored, moving picture returned, still exactly 1 participant and 1 feed (§3) |
| Production domain verification | **PASS** | §8 |
| Question figures | **PASS** | Unchanged from the 08:25 run: 556/556 paths on both domains, figures rendered inside a regular and a competition paper |
| Firefox candidate → any supervisor | **FAIL** | The participant is in the room, the paper says the camera is enabled, and no subscriber ever receives a video track (§5) |
| Physical camera / second device | **BLOCKED** | No camera and no second physical device in this environment (§6) |

Nothing in this table is inferred from a mocked API, a generated token, a
webhook, a room object, or a CI status. Where a claim rests on a synthetic device
it says so.

---

## 2. What the two-session suite actually does

`scripts/acceptance/live-proctoring.mjs`, started by
`.github/workflows/live-proctoring-acceptance.yml`:

1. **Two independent browser contexts** with separate cookie jars and storage — a
   candidate and a supervisor, neither able to see the other's session.
2. The **candidate** opens the real paper at `/take-exam/<attempt>` (the same
   route a candidate uses), obtains its grant from the deployed
   `/api/livekit/token`, and publishes camera and microphone through the real
   `LiveKitRoom`.
3. The **supervisor** signs in through the real `/login` form with a staff account
   created for this run, then opens `/dashboard/exams/<exam>/proctor` — the real
   supervision screen — and the screen itself requests its grant and joins the
   room.
4. Every claim is measured in the browser: the LiveKit grant is decoded from the
   JWT the server issued, and the video is sampled by drawing the live `<video>`
   element into a canvas twice and comparing the two images. A frozen picture, a
   placeholder, or an unconnected tile cannot pass.
5. The run cuts the **candidate's** network, watches what the supervisor sees,
   restores it, and re-samples.
6. It then probes the authorization boundaries from four different sessions and
   closes the candidate to see the participant leave.

What is real: the deployment, the staff sign-in, the grants, the LiveKit Cloud
room, the publication, the subscription, the RTP, the reconnection.
What is not: **the camera**. A runner has no camera, so Chromium's synthetic
capture device (and Firefox's) supplies the frames. That is stated in every place
it matters and it is why the physical-camera line stays BLOCKED.

---

## 3. Chromium candidate → Chromium supervisor: 14 of 14

Run 47636550481, leg `chromium/chromium`, 10:05:25–10:07:53 UTC, commit
`e8ed7d8`, deployment `5Gu8zo1k1ZMXUAMydDYLysPbLp2M` (main `01ee2a6`).

```
PASS candidate camera is captured, published and moving :: 1280x720, track live, frames change over 2s,
     paper says: Camera enabled · Microphone enabled on this device
PASS candidate grant is production-issued and scoped to this examination :: token 200,
     room exam-a11cea01-0000-4000-8000-000000000001, canPublish true, sub candidate-a11ceac1-…c1
PASS supervisor signs in with the institution account :: signed in, now at /dashboard (auth POSTs: POST)
PASS supervisor obtains a subscribe-only grant for this examination :: token 200,
     room exam-a11cea01-…, canPublish false, canSubscribe true, sub supervisor-a11ce9e1-…e1
PASS supervision UI connects to the room :: badge reads 'Video room connected'
PASS supervisor discovers the candidate participant :: 1 candidate(s) connected, 1 video feed(s), name on tile: true
PASS supervisor renders the candidate's moving video :: 320x180 rendered, frames change over 2.5s
PASS the tile is a decoding element, not a placeholder or static frame ::
     1 decoding element(s): [{"w":1280,"h":720,"paused":false,"ready":4}]
PASS candidate connectivity loss is reflected in the supervision UI ::
     {"reconnecting":false,"disconnected":false,"candidates":1,"frozenFrames":true}
PASS video recovers after connectivity returns, without a duplicate participant ::
     1 candidate, 1 feed, 1280x720, frames moving again
PASS participant cleanup when the candidate leaves :: 0 candidate(s), 0 video feed(s) after departure
PASS an unauthenticated caller cannot obtain a supervisor grant :: 401 {"error":"Sign in required."}
PASS a candidate browser session cannot obtain a supervisor grant :: 401 {"error":"Sign in required."}
PASS a signed-in supervisor of another institution is refused :: 403 {"error":"Not authorized to supervise this examination."}
SUMMARY 14 PASS, 0 FAIL, 0 SKIP
```

Two details deserve to be read rather than skimmed:

* **The reconnection result is honest about the UI.** The supervisor's picture
  froze within about five seconds of the candidate going offline, but the screen
  still said *"Video room connected"* and still listed *1 candidate(s) connected*.
  LiveKit had not yet dropped the participant, and the supervision screen has no
  "this feed has stopped moving" state. Recovery then proved the subscription
  survived: the same tile produced different frames again, without a second
  participant or a second feed. I did not change the screen for this: a frozen
  tile with a stale badge is a real observation, it is not a reproducible defect
  proven to be wrong, and this phase does not rewrite working components.
* **The grant really is subscribe-only.** `canPublish: false` and
  `canSubscribe: true` were read from the JWT the production server issued, not
  assumed from the UI.

---

## 4. Security boundaries, as observed

| Probe | Result |
| --- | --- |
| No session, `role: "supervisor"` | `401 {"error":"Sign in required."}` |
| Candidate browser session, `role: "supervisor"` | `401 {"error":"Sign in required."}` |
| Staff account of another institution (signed in, valid session) | `403 {"error":"Not authorized to supervise this examination."}` |
| Supervisor grant contents | `room = exam-<exam id>`, `canPublish: false`, `canSubscribe: true` |
| Candidate grant contents | `room = exam-<exam id>`, `canPublish: true` |
| Candidate leaves | `0 candidate(s), 0 video feed(s)` within 60 s |

The cross-institution probe used a second, real, signed-in staff account in
another organization, so the 403 is an authorization answer about an authenticated
person, not about an anonymous request.

---

## 5. The Firefox finding (FAIL, not explained away)

Two legs publish from Firefox:

| Leg | Result |
| --- | --- |
| Firefox candidate → Chromium supervisor | 9 PASS, **2 FAIL**: *supervisor renders the candidate's moving video* — no playing element; *tile is a decoding element* — none |
| Firefox candidate → Firefox supervisor | 9 PASS, **2 FAIL**: same two |

What the run does prove in Firefox:

* The browser captures and the paper publishes: `1280x720, track live, frames
  change over 2s`, and the paper itself prints *"Camera enabled · Microphone
  enabled on this device"* — the application's own view is that the camera is on.
* The room connection works: the supervisor sees `1 candidate(s) connected` and
  the tile carries the candidate's name.
* What is missing is the media: `0 video feed(s)` on the supervisor side, in both
  subscribers, so no `useTracks` camera track ever descends to them.

What that means, stated without overreach: the publication does not reach the
subscriber when Firefox is the publisher, in this environment. Two explanations
remain possible and **the evidence does not choose between them**:

1. the synthetic Firefox capture device yields frames to the local preview but not
   to the encoder, so nothing is sent (an environment artefact); or
2. the application publishes differently in Firefox (a product defect).

I made **no code change**: the second explanation is unproven, and the first is at
least as likely on a headless CI runner. The way to settle it is one physical
camera on a Firefox machine, following §6 — if the supervisor still sees
`0 video feed(s)` there, it is a defect and belongs to the application, with this
report as the reproduction.

Until then, Firefox stays **FAIL** for candidate video, and no extrapolation is
made from the Chromium result.

---

## 6. Blocked on hardware, and exactly what it needs

**Physical camera (candidate side).** No camera exists in this environment. What is
proven is that the deployed application turns a real, browser-encoded WebRTC track
into video a supervisor can watch. What is not proven is that a physical camera
produces the same result — including in Firefox, where it is the outstanding
question of §5.

To close it, one person with a laptop and a webcam:

1. Sign in as the candidate (an access code or invitation link for a synthetic
   examination), allow the camera, and confirm the paper says *"Camera enabled"*.
2. On a second machine, sign in as a supervisor, open the examination's
   Proctoring room, and confirm the candidate's tile shows a **moving** picture —
   wave, then stop; the tile must follow.
3. Ask the candidate to switch off Wi-Fi for ~20 s. Note what the supervision
   screen shows. Switch it back on and confirm the picture returns and the grid
   still shows exactly one participant.
4. Repeat step 2 in Firefox.

**EVALORA Secure Browser.** Requires a physical Windows host, a real installed
desktop build, and — if the build is signed — a signature whose certificate chain
can be shown. There is no Windows host here and no desktop build; `desktop/` in this
repository contains source, not a signed installer. I have not represented any
build as signed, and nothing about Secure Browser is claimed as tested.

**Two physical devices.** The two sessions in this report are two browser contexts
on one runner: they prove the protocol, the authorization and the media path, but
they are one machine.

---

## 7. Test data — created, used, removed

Fixture (created for this phase and **removed at its end** — the ids are kept here
for traceability), all inside the **demo tenant** (`EVALORA DEMO ACADEMY`, no real student
data), named `ARENA LIVE PROCTORING … (synthetic 2026-12-06)`:

| Row | Id |
| --- | --- |
| paper (`quizzes`) | `a11ceaf0-…f0` |
| question + 4 options | `a11cead1-…d1` |
| examination | `a11cea01-…01` (proctoring on, open) |
| candidate | `a11ceac1-…c1` |
| attempt | `a11ceaa1-…a1` (token `a11ceab1-…b1`) |
| staff accounts | `arena-supervisor@arena-acceptance.invalid` (demo), `arena-supervisor-second@arena-acceptance.invalid` (EVALORA Platform) |

The two staff accounts exist only for this phase and are deleted with it; their
password was derived at run time (SHA-256 of a fixed passphrase seeded the bcrypt
hash), never stored as a repository secret, and the accounts hold no membership in
any school that has real candidates.

No real examination, candidate, attempt, answer, mark or incident was modified or
deleted. No migration, no severity change, no incident merge, no registration or
payment change, no exam publication.

---

## 8. Production, verified after every deployment

| What | Value |
| --- | --- |
| `main` | `01ee2a6c70cf5dbf5a31bebc4220c7868b43a8c1` |
| Deployment | `5Gu8zo1k1ZMXUAMydDYLysPbLp2M` (Vercel state `success`) |
| `https://evalora-edu.online` | health `200 {"ok":true,…}` |
| `https://ois.evalora-edu.online` | health `200 {"ok":true,…}` |
| Both domains | same JS chunk `/_next/static/chunks/0314a5f654f2ee80.js` |
| Smoke (reject paths) | health 200 · unauthenticated save 400 · malformed identifier 400 · media grant 404 · state 400 — all PASS |
| Application code vs `main` | unchanged in this phase: `git diff main..HEAD -- src supabase public` is empty |
| After the tooling merge | `main` `4fdeb71a`, deployment `9NFwk2y6kWG1KSpmNUy2ep7g8v2T` (`success`), both domains healthy at 10:18 UTC, same chunk, smoke PASS |

The only commits this phase adds are the suite, its workflow and documentation; each
produces a deployment whose asset fingerprint is identical (`0314a5f654f2ee80.js` on
both domains), which is the evidence that the application build did not move.

The application exposes no runtime version endpoint, so "which commit is live"
rests on the Vercel status published for that commit plus the asset fingerprint
above — not on the process reporting its own SHA. That limitation is unchanged from
the earlier report and is not papered over here.

---

## 9. Tooling shipped by this phase

| File | Purpose |
| --- | --- |
| `scripts/acceptance/live-proctoring.mjs` | The two-session suite: candidate publication, supervisor subscription, motion proof, reconnection, four authorization probes, participant cleanup |
| `.github/workflows/live-proctoring-acceptance.yml` | Runs it as three browser pairs (one at a time — the legs share one attempt), publishes the evidence as a commit comment, keeps screenshots as an artifact |
| `.github/workflows/acceptance-browser.yml` | Push trigger removed: its synthetic attempts were purged, so it is dispatch-only now |

The suite is designed to be pointed at a real camera without changes: drop
`CANDIDATE_BROWSER=firefox` / `chromium` and the fake-device launch arguments and
the same thirteen checks run against a physical device.

---

## 10. What is still open

1. **Physical camera, both browsers** — BLOCKED (§6).
2. **EVALORA Secure Browser** — BLOCKED (§6).
3. **Firefox candidate publication** — FAIL here, unresolved cause (§5).

Production acceptance is therefore **not** complete, and this report does not say
it is.
