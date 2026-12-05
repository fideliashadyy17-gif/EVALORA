# Bug-fix report — missing figures (Bug 1) and missing proctoring video (Bug 2)

**Examination investigated:** ABACUS Mental Math Competition — Grade 2 — Elimination Round
`526855ba-0a0e-747b-2bb5-a1690be88fc7` · code `ABACUS-BC977ECF` · 20 questions, 20 figures
**Branch:** `arena/e0cdd3ee-evalora`
**Commits:** `cb3de4d`, `a18ed03`, `d52ebdc`, `1bed10c`, `59e9eb2`, `75db56b`, `94730c1`, `b513923`

---

## 1. Root cause of the missing figures

There were **two** independent defects, and the second only became visible once the
first was fixed.

**1a — the figure paths in the database did not resolve.** The import wrote each
image `src` as the exporter's absolute build path
(`/home/.../PLATFORM_IMPORT/figures/Grade_2_elim_q01.png`) instead of the public
URL. Every `<img>` therefore requested a path that does not exist under `public/`,
so the browser showed alt text or a broken icon. All 320 questions had this defect,
not only Grade 2.

This is why the failure looked like "images are missing" rather than "one image is
missing": the content was present and correct in every question document, and the
association between figure and question was never wrong. Only the address was.

**1b — the figure captions were printed *into* the pictures.** The exporter rendered
each diagram with `caption=True`, so `"Figure 1: the abacus shows 470"` was baked
into the PNG. The platform then also rendered the caption as text from
`figure_caption`, so candidates saw it twice. Worse, for Grade 10 the caption is
LaTeX — the baked-in render was illegible at figure resolution, and the on-page copy
was printed as a raw JSX string, so `$(MN) \parallel (BC)$` appeared literally on the
paper instead of being typeset.

Fixes:

* `scripts/exam-import/abacus_import.sql` — the import now reduces the stored path
  to its file name (`regexp_replace(x.q ->> 'figure', '^.*/', '')`), so the URL is
  `/abacus-figures/<file>` regardless of the machine that ran the export.
* The 320 figure files were copied to `public/abacus-figures/` and verified
  byte-identical to `PLATFORM_IMPORT/figures/` (`diff -rq` — no differences).
* `tools/metamath/export_for_platform.py` — `figure_png()` now calls
  `render(caption=False)`; `tools/metamath/engine/figures.py` takes
  `render(caption: bool = True)` so the caption belongs to the page, once.
* All 320 PNGs were regenerated caption-free and redeployed.

**No schema change was needed.** `prompt_doc` is an ordered JSON document, and its
content list already accepts any number of `image` nodes; nothing limits a question
to one figure. The approved ABACUS corpus happens to be one figure per question, so
the multi-image path is proved by a fixture rather than by the corpus (§5).

## 2. Files and components modified for Bug 1

| File | Change |
| --- | --- |
| `scripts/exam-import/abacus_import.sql` | Store the figure file name, not the exporter's absolute path |
| `tools/metamath/engine/figures.py` | `render(caption: bool = True)` |
| `tools/metamath/export_for_platform.py` | `figure_png()` renders caption-free |
| `src/components/RichContent.tsx` | `<figcaption><MathText text={caption} /></figcaption>` — was `{caption}`, a raw string |
| `public/abacus-figures/*.png` | 320 regenerated, caption-free figures |
| Database (`questions.prompt_doc`) | 320 image `src` values repaired to `/abacus-figures/<file>` |

## 3. Root cause of the missing proctoring video

The video never had one cause; it had **four**, and only the first is visible from
the candidate's screen.

**3a — the deployment has no LiveKit configuration.** `POST /api/livekit/token`
returns `503 {"error":"Video proctoring is not configured on this deployment."}`.
The candidate saw that sentence verbatim. No amount of browser or camera work can
start a video call when the server that mints room tokens refuses to. This is a
deployment configuration gap, not a code defect: the server is correctly refusing
rather than handing out a token for a room that does not exist.

**3b — an ordinary browser reaches the platform over plain HTTP.** This is the
actual answer to "why does it work in EVALORA Locked Browser but not in a normal
browser". A browser only exposes `navigator.mediaDevices` in a *secure context* —
HTTPS, or localhost. Probed in real Chromium over a LAN address:

```
location.protocol  "http:"     isSecureContext  false
navigator.mediaDevices          undefined
```

`navigator.mediaDevices === undefined` means `getUserMedia` does not exist, so the
camera cannot be opened at all. The Locked Browser works because it runs its own
secure context and can reach the device APIs. Every symptom of this looks exactly
like a camera fault, which is why it was being read as one.

**3c — the failure messages blamed the camera for things that were not camera
faults.** Because LiveKit reports a transport failure and a device failure through
neighbouring callbacks, a revoked transport surfaced as "camera could not be
started" and sent people to check hardware that was working. A device failure also
left the earlier transport message on screen, so the candidate read two
contradictory diagnoses at once.

**3d — enabling proctoring could silently be undone, and "off" was invisible.**
The Grade 2 examination was found with `settings.proctoring = "false"` *after* a
proctoring room had been created for it, which proves the enable action ran and then
something wrote the flag back. The action itself persists correctly, and every other
settings writer in `src/app/dashboard/exams/actions.ts` spreads the current settings
before writing, so no code path found in this review drops the flag. The realistic
explanation is that the box was unticked and saved on a later visit. Whatever the
cause, the panel did not say anything at all when proctoring was off — an
examination sitting open and unwatched looked identical to one being watched. Both
halves are fixed: the panel states the state in words, and warns separately when
the examination is already open.

## 4. Files and components modified for Bug 2

| File | Change |
| --- | --- |
| `src/lib/videoSupervision.ts` | New. Pure diagnosis: `captureUnavailableReason(env)`, `browserCaptureEnvironment()`, failure classification. Imports no React and no LiveKit runtime, so Node tests can compile the real module |
| `src/app/take-exam/[attemptId]/TakeExamClient.tsx` | `CameraPreviewPlaceholder` (context-free) vs `CameraPreview` (only inside `<LiveKitRoom>`); `CandidateVideoStatus`; capture-availability gate before the token request; `onError` → transport issue, `onMediaDeviceFailure` → device issue |
| `src/app/dashboard/exams/[id]/page.tsx` | States "video proctoring is OFF", with an amber warning when the examination is open |
| `scripts/test-video-supervision-diagnosis.mjs` | 16 checks against the compiled real module |
| `scripts/test-proctoring-diagnosis-browser.mjs` | 7 checks in real Chromium, including the insecure-origin case |
| `scripts/test-candidate-video-status.mjs` | Loads the real `videoSupervision`; mock is now a secure https context; asserts the token request is still made, and that proctoring off makes none |

No security, privacy, tenant-isolation or proctoring-authorization control was
weakened. The candidate token still carries `canPublish` for camera/microphone and
the supervisor remains subscribe-only. The anonymous role still sees **0 rows** on
`questions`, `question_options` and `exams`, and no explanation text leaks an answer.

## 5. Tests performed and actual results

| Suite | Result |
| --- | --- |
| `test-abacus-figures-browser.mjs` | **13 checks pass** |
| `test-proctoring-diagnosis-browser.mjs` | **7 checks pass** |
| `test-video-supervision-diagnosis.mjs` | **16 checks pass** |
| `test-candidate-video-status.mjs` | **PASS** (token on, no token when off) |
| `test-exam-draft-guard.mjs` | **4 checks pass** |
| `npm test` | **256 suites pass, 4 fail, 19 skipped — 6 688 checks** |

Figures (real Chromium, current build):

* all 320 figures return `200 image/png`;
* 8 questions decoded across **four grades** (2, 3, 7, 10) and **both formats**
  (Elimination Round and Qualifying);
* figures keep their aspect ratio within 2 % (measured on the content box — a
  `getBoundingClientRect()` assertion is wrong here because it includes the CSS
  border, and that false positive is recorded in the suite);
* each caption appears exactly once, LaTeX captions typeset by KaTeX — Grade 10 QF
  renders **(MN) ∥ (BC), AM/AB = 2/5**, not `$(MN) \parallel (BC)$`;
* figures survive a full reload and direct navigation to a deep question;
* at 390 px the figure fits the column and the page does not scroll sideways;
* **a question carrying three figures renders all three**, in document order, all
  decoded, visible and captioned.

Proctoring diagnosis (real Chromium):

| Case | What the candidate sees |
| --- | --- |
| Server returns 503 | The server's own sentence, plus Retry |
| Permission denied | "blocked access to the camera" + how to re-allow |
| Camera in use | "already in use by another application" + what to close |
| Camera absent | Names the device problem, never the transport |
| Network drop | "reconnecting", then "disconnected" + Retry; **unsaved draft survives** |
| Insecure origin | Names the plain-http connection and the `https://` fix |
| Proctoring off | No video UI, **no token request**, paper still renders |

The four failing suites are `test-formatting-rollout`, `test-i18n`,
`test-notification-templates` and `test-report-templates`. They fail **identically
at base commit `1c42a8e`** in a clean worktree, so they are pre-existing and are not
regressions from this work.

The browser can genuinely capture and publish — Chromium's fake device produced a
live 640×480 stream — so the failure was never the camera driver.

## 6. Evidence of the corrected candidate UI

| Artifact | Shows |
| --- | --- |
| `artifacts/abacus-g10-qf-caption-typeset.png` | Grade 10 caption typeset: (MN) ∥ (BC), AM/AB = 2/5 |
| `artifacts/proctoring-insecure-origin.png` | The panel naming the insecure connection on a plain-http origin |
| `artifacts/proctoring-not-configured.png` | The 503 state, with the server's reason shown rather than a generic error |
| `artifacts/distortion-investigation.png` | The aspect-ratio false positive, kept as the record of why the assertion changed |

## 7. Evidence of video monitoring from a regular browser

**This was not proven, and the report says so rather than implying otherwise.**

What *is* proven:

* the candidate browser can open a camera and publish a live stream (Chromium fake
  device, 640×480);
* the token route's real behaviour on this deployment is a `503` with an explicit
  configuration message;
* the ordinary-browser blocker is identified at the API level — over plain HTTP
  `navigator.mediaDevices` is absent, and the Locked Browser's secure context is
  why it works there;
* the candidate's panel now reports each of these states distinctly instead of
  collapsing them into one camera fault.

What is **not** proven: camera → transmission → supervisor display end to end. No
LiveKit server could be obtained in this sandbox (GitHub release assets fail with
`SSL_ERROR_SYSCALL`; no npm or PyPI package provides a server; no Go toolchain), and
the deployment hosts `evalora-edu.online` / `www.evalora-edu.online` are unreachable
from here (`000`). A video call cannot be exercised without a signalling server.

**To close it, on the deployment, with `LIVEKIT_URL`, `LIVEKIT_API_KEY` and
`LIVEKIT_API_SECRET` set:**

1. Enable proctoring on the examination. The panel must read "Video active".
2. Join as a candidate over **HTTPS** in an ordinary browser; grant the camera.
   The panel must read "Live supervision active".
3. Open `/dashboard/exams/<id>/proctor` as the invigilator in a second browser and
   confirm the candidate's video appears.
4. Deny the camera in a third attempt and confirm the panel names permission, not
   a camera fault.
5. Kill the candidate's network for ~10 s and confirm "reconnecting" → recovery,
   with no answer lost.

If step 2 shows the panel naming an insecure connection, the page is being served
over plain HTTP and that — not the camera — is the fault.

## 8. Remaining limitations

* **The end-to-end video path is unverified** for the reason above, and needs the
  five-step check in §7. Until then, Bug 2 is diagnosed and instrumented, not closed.
* **LiveKit is not configured on this deployment.** Proctoring cannot transmit
  video at all until the three environment variables exist. This is the blocking
  cause, and no code change substitutes for it.
* **Serving candidates over plain HTTP makes the camera unavailable in a normal
  browser.** The platform now explains this, but the fix is a deployment decision
  (HTTPS, or the Locked Browser).
* **The proctoring flag was found off on the Grade 2 examination**, after a room had
  been created for it. No code path was found that clears it, so the likely cause is
  a later untick-and-save; the panel now makes that state loud instead of silent.
  The flag was left as found — whether that examination should be proctored is the
  invigilator's decision, not a side effect of this work.
* **The approved ABACUS corpus has one figure per question.** Multi-image rendering
  is proved by fixture, not by corpus; if a future paper needs several visuals, the
  data model already accepts them.
* The dashboard panel change (§3d) is covered by `tsc` and lint but not by a
  screenshot: this sandbox has no teacher credentials, and the repo's Phase-6
  harness deliberately refuses to mint a session rather than bypass authentication.
