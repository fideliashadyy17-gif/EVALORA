# Candidate exam repair — autosave, video supervision, tab-leave warning

Date: 2026-12-06
Branch: `arena/328f1b9d-evalora` (base `af582ce`, PR #215 merge)
Merged to `main`: `137dfc6` (identifier fix, PR #216) and the follow-up test/deploy commits.

Every claim below is tied to an artefact: a production HTTP response, a database
row, or a test that ran for real. Where a real test could not be performed, the
item is marked **BLOCKED** rather than claimed.

---

## 1. Status board

| Item | Status |
| --- | --- |
| A. Answer autosave never confirms (all exams on the shared engine) | **FIXED AND VERIFIED** — production save returns `200 {ok:true}`, rows land in `exam_answers`, survive reload |
| A. Autosave on regular examinations (v4 identifiers) | **FIXED AND VERIFIED** (unit level + unchanged code path); browser-level autosave on a live regular paper **BLOCKED** (no candidate browser in this environment) |
| A. Full candidate-browser run in Firefox / EVALORA Secure Browser | **BLOCKED** — no camera, browser, or candidate session available to this environment |
| B. Candidate cannot obtain a video-supervision grant | **FIXED AND VERIFIED** — production `POST /api/livekit/token` returns `200` with a signed JWT carrying `roomJoin`, `roomCreate`, `canPublish`, `canPublishSources: [camera, microphone, screen_share]`; room created and supervision events recorded |
| B. Live moving video received and displayed by a supervisor | **BLOCKED** — requires two real browsers with camera devices; nothing in this environment can prove pixels |
| C. "You left the assessment tab" warning | **INVESTIGATED, NOT CHANGED** — detection and recording are correct; the duplicate/escalation behaviour is described in §5 and left for an explicit product decision because changing it touches exam security |
| Recovered figures served from production | **VERIFIED** — 349 of 349 inventory paths return HTTP 200 from `https://ois.evalora-edu.online` |
| Synthetic probe data | **DELETED** — zero rows remain |

---

## 2. Root cause of A and B (one defect, two symptoms)

Both symptoms came from the request-validation layer rejecting identifiers that
the database legitimately stores.

The routes validated every identifier with `z.string().uuid()`. Zod 4 implements
that as RFC 9562, and the stored identifiers in older examinations are not
RFC-variant UUIDs:

* `f45bd42e-4785-c3f1-fc9d-011718483bff` — version nibble `c`, variant nibble `f`
* `ef44042a-8c5c-eb33-346f-ff911ec806f9` — version nibble `e`, variant `f`
* `526855ba-0a0e-747b-2bb5-a1690be88fc7` — version nibble `7`, variant `2`

Postgres accepts these values in a `uuid` column (it only requires 32 hex digits
in 8-4-4-4-12 form), so they were created, stored, and served back to the
candidate — but the moment the candidate's browser sent one back in a request
body, the route rejected the whole body with `400 {"error":"Invalid request."}`.

That single rejection produced both reported symptoms:

* **Autosave**: `/api/exam/save` answered `400` to every single save. The browser
  retried, queued, and reported "0 of 20 answers confirmed by the server" — the
  queue was behaving correctly, the server was refusing the request.
* **Video**: `/api/livekit/token` answered `400` for the same reason, so no
  candidate ever received a signalling grant and `TakeExamClient` showed
  "Could not connect to video supervision. Retry or contact your invigilator."

Production reproduction before the fix (legacy-shaped competition paper):

```
POST /api/exam/save   -> 400 {"error":"Invalid request."}
POST /api/livekit/token -> 400 {"error":"Invalid request."}
```

After the fix, on the same deployed path:

```
POST /api/exam/save   -> 200 {"ok":true,"saved_at":...}
POST /api/livekit/token -> 200 {"token":"eyJhbGciOiJIUzI1NiJ9..."}
```

### Ruled out during the investigation

LiveKit credentials and Cloud RoomService auth (health probe OK), the
`save_exam_answer_fast` RPC, duplicate `quiz_questions`, paused/expired
attempts, `question_order` mismatch, RLS and `service_role` grants, answer
triggers, and the `proctoring` feature flag / organisation entitlement. None of
them were the cause.

---

## 3. The fix

New shared rule, `src/lib/ids.ts`:

```ts
export const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuidSchema = z.string().trim().regex(UUID_SHAPE, "Invalid identifier.");
```

The shape check is *syntactic only*. It does not decide authorisation and it does
not query anything. Every identifier still has to resolve to the attempt, the
token, the question and the candidate exactly as before, so the security posture
is unchanged: malformed input is still rejected, and a well-formed identifier
that does not belong to the caller is still rejected by the existing ownership,
status, deadline and RLS checks.

`z.string().uuid()` was replaced by `uuidSchema` in the 19 route and action files
that validate candidate or operator identifiers (41 call sites): `exam/save`,
`exam/submit`, `exam/retake`, `exam/integrity`, `exam/presence`,
`exam/link-access`, `exam/device-check`, `exam/messages`, `exam/messages/read`,
`exam/security/interruption`, `live/answer`, `live/participants/extra-time`,
`livekit/token`, the monitor routes, and the admin/dashboard question actions.

A regression test (`scripts/test-exam-identifier-validation.mjs`) pins both
directions: the seven real stored identifiers are accepted, eleven malformed or
truncated strings are rejected, and no `.uuid()` call sites remain in `src`.

---

## 4. Evidence

### 4.1 Production, after deployment (`https://ois.evalora-edu.online`)

Deployments of this work (Vercel, team `starboyboy2017-cells-projects`):

| commit | deployment | state |
| --- | --- | --- |
| `137dfc6` — merge of #216, carries the fix | `EBHCayyD7Lk6HCqHKfr3xjvARUf2` | success |
| `e803e74` — tip of `main` at the time of writing, tests/workflows/docs only | `CusDqsTaqfnY8eoVjqzjCjGx9eVv` | success |

`git diff 137dfc6..main -- src supabase public` is empty, so the application code
serving production is exactly the code the probes below were run against. Later
commits on `main` touch tests, workflows and documentation only.

Run from a GitHub runner against the deployed build, using a synthetic attempt
on a legacy-shaped paper (the exact shape that failed for candidates):

```
GET  /api/exam/state            -> 200
POST /api/exam/save  (option A) -> 200 {"ok":true,"saved_at":"2026-12-06T07:10:29..."}
POST /api/exam/save  (option C) -> 200 {"ok":true,...}          # same question, changed answer
POST /api/exam/save  (question 2) -> 200 {"ok":true,...}
GET  /api/exam/state            -> restored for Q1: {"option_id":"023d52e6-...bb385"}   # the changed answer
                                   restored for Q2: {"option_id":"6ea01d8d-...b4004d"}
POST /api/livekit/token         -> 200 (signed grant, see §4.2)
POST /api/exam/submit           -> 200 {"ok":true,"status":"submitted"}
```

### 4.2 Video grant contents

The grant returned for the candidate decodes to a token whose video grant is:

```json
{"roomJoin":true,"roomCreate":true,"room":"exam-f45bd42e-4785-c3f1-fc9d-011718483bff",
 "canPublish":true,"canPublishSources":["camera","microphone","screen_share"], ...}
```

`ensureProctoringRoom` created room `exam-f45bd42e-...bff` and
`recordRoomEvents` wrote two supervision events for it, so the server side of
supervision is live. What is *not* proven is the supervisor's screen showing
moving video — see the BLOCKED item in §1.

The same endpoint correctly answers `403 {"error":"Proctoring is not enabled for
this examination."}` for a paper with proctoring switched off, which confirms the
fix did not simply open a gate.

### 4.3 Database, after the probe

```
attempt e7e7e7e7-...a406   status submitted
  exam_answers rows: 2        # three save calls, one of them a change -> no duplicate
  ef44042a-...806f9 => {"option_id":"023d52e6-...bb385"}   # the replacement answer
  177048d0-...0557  => {"option_id":"6ea01d8d-...b4004d"}
  last_write 2026-12-06 07:10:31
```

The row count is the proof that the queue reconciles to one row per question and
that a changed answer updates in place instead of appending.

### 4.4 Post-deployment smoke (final `main`)

```
PASS  health -> 200
PASS  save without a session is refused -> 400
PASS  save rejects a malformed identifier -> 400
PASS  media grant without a session is refused -> 404 {"error":"Examination not found."}
PASS  state without a session is refused -> 400 {"error":"Missing credentials."}
```

### 4.5 Figures

Every path in `docs/ASSET_RECOVERY_INVENTORY.csv` (349 rows: 320 `abacus-figures`
plus 29 `exam-figures`) was requested from the production domain:

```
inventory paths: 349
figures served 200: 349 ; non-200: 0
```

---

## 5. Problem C — the tab-leave warning

Findings from `proctoring_incidents` on real attempts:

| attempt | focus_lost | focus_back | page_leave (high) | tab_hidden | tab_visible |
| --- | --- | --- | --- | --- | --- |
| `1b3b7875-…` | 9 | 9 | **9** | – | – |
| `66537ff9-…` | 6 | 6 | 1 | 4 | 3 |
| `8285c455-…` | 9 | 9 | 2 | 2 | – |
| `c987a600-…` | 3 | 2 | 1 | 1 | – |
| `db5e133a-…` | 5 | 5 | 2 | 2 | – |

* Detection works. `focus_lost`/`focus_back` pair up correctly and the server
  deduplicates identical events within 2 s (cap 300 per attempt).
* The warning is recorded more often than the candidate leaves. One excursion can
  produce both `tab_hidden` and `page_leave`, and `page_leave` is written at
  `high` severity every time, so an ordinary candidate who glances away nine times
  generates nine high-severity incidents.
* It does not interfere with autosave or video at the transport level: the save
  queue is flushed from the same `beforeunload`/`visibilitychange` handlers and
  the LiveKit session survives backgrounding. The autosave failures reported by
  candidates had a different cause (§2) and were independent of this warning.
* Repeats are *handled* (stored, deduplicated, capped) but not *summarised*: there
  is no collapsing of one excursion into one incident, and no de-escalation for
  short, single-occurrence blur.

Deliberately **not changed**. Any of the obvious fixes — suppressing
`page_leave` when `tab_hidden` fired, lowering severity, or collapsing repeats —
changes what an invigilator is shown about a candidate, which is an exam-security
decision, not a bug fix. Recommendation for the product owner: collapse
`tab_hidden` + `page_leave` within one excursion into a single medium-severity
incident and keep the high-severity escalation for repeat or long-duration
absences.

---

## 6. Files changed

* `src/lib/ids.ts` (new) — the shared identifier shape.
* 19 route/action files — `z.string().uuid()` → `uuidSchema` (see §3 list).
* `scripts/test-exam-identifier-validation.mjs` (new) — stored identifiers
  accepted, malformed rejected, no `.uuid()` left in `src`.
* `scripts/test-exam-save-handler.mjs`, `test-livekit-token-security.mjs`,
  `test-pause-route.mjs`, `test-question-duplicate-admin.mjs`,
  `test-lockdown-student-entry.mjs` — these suites transpile a route and stub its
  imports by hand, so they now load the shipped `@/lib/ids` module instead of
  falling through to Node's resolver.
* `.github/workflows/production-autosave-probe.yml` — the production probe used
  for §4.1 (dispatch-driven; takes the synthetic attempt's identifiers as inputs
  so no fixture is hardcoded).
* `.github/workflows/production-exam-smoke.yml` — read-only smoke checks against
  the production domain.

---

## 7. Automated test status

`npm test`: **257 suites passed, 4 failed, 17 browser suites skipped, 6671
individual checks passed.**

The five suites broken by the identifier change are green again after the harness
fix. The four that still fail (`test-formatting-rollout`, `test-i18n`,
`test-notification-templates`, `test-report-templates`) were re-run on a clean
worktree at base `af582ce` and fail there identically, so they are pre-existing
and unrelated to this work. They are recorded here rather than silenced.

The 17 skipped browser suites need three local servers and Chromium; `.github/
workflows/exam-browser.yml` runs the same eight Chromium suites against an
intercepted API in CI and is unaffected by this change.

---

## 8. Remaining limitations

1. No candidate browser, camera, or Secure Browser instance was available, so the
   *client-side* halves of A and B are unproven end-to-end: Firefox and EVALORA
   Secure Browser camera publish, supervisor subscribe/display, motion, and
   reconnect remain **BLOCKED** and need a two-machine manual run.
2. The 349 figure paths return 200 and all 49 figures restored by PR #215 exist on
   disk, but the inventory covers only 29 `exam-figures` paths while the database
   references 236. The extra paths are not missing — they exist on disk and are
   served — but their provenance has not been individually audited.
3. The tab-leave incident model (§5) awaits a product decision.
