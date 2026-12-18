# AI Assistant — microphone: owner physical-test script (P4)

_Status: written 2026-12-17 (Étape 1 mission), revised 2026-12-18 (round 2).
The mic has **never** been exercised against a physical microphone in this
environment — headless CI has none. Everything below the "what CI proves" line
is a script for a human owner to run on real devices; the report must not claim
it passed until someone did. **Physical microphone: NOT TESTED** (see §5)._

## 1. What the implementation does

`src/components/assistant/AssistantWorkspace.tsx` drives the Web Speech API
(`webkitSpeechRecognition` / `SpeechRecognition`, feature-detected by
`speechRecognitionCtor()`):

- **Start** — one press on the mic button: `continuous + interimResults`,
  language from `pickSpeechLanguage()` (follows the thread's FR/EN), interim
  text is appended to whatever was already in the composer (dictation grows
  the draft, it never replaces it).
- **Stop** — second press calls `recognition.stop()`; an `onend` safety net
  always clears the `Listening…` state even if the browser never fires.
- **Cancel** — the × control stops and restores exactly the text that was in
  the composer before the session began (`preSpeechText`).
- **Honest failure messages** (each one names the cause and the fix):
  | Cause | Message |
  |---|---|
  | no constructor (in-app browsers, home-screen shortcuts, Firefox) | "Speech input is not available in this browser. On iPhone or iPad, open this page in Safari (iOS 14.5 or later)…" |
  | `not-allowed` (microphone permission denied) | "Microphone access was blocked. Allow the microphone for this site…" |
  | `service-not-allowed` (speech service refused — on Apple devices: Siri or Dictation off) | "The browser's speech recognition service is turned off or not allowed here. On iPhone, iPad or Mac, turn on Siri and Dictation in Settings…" |
  | `no-speech` | "No speech was detected…" |
  | `audio-capture` | "No microphone was found…" |
  | `network` | "The browser's speech service reported a network problem…" |
  | start throws | state reset + the cause named (suite M13) |
- The mic never fabricates a transcript: with no speech, the draft stays as it
  was and a note explains why.

## 2. What CI actually proves (simulated only)

`scripts/test-assistant-composer-ui.mjs` — 24 checks, including the speech
paths with a **mocked** recognition constructor:

- start → `Listening…` state → final transcript lands in the composer;
- interim results append without clobbering typed text;
- stop keeps the transcript; cancel restores the pre-session text;
- a start failure resets the state and names the cause (M13);
- an unsupported browser is told where speech input works — Safari on iPhone
  (iOS 14.5+) — and never told that Safari lacks it (M14);
- a refused speech service names Siri and Dictation, not the microphone
  permission (M15);
- permission denial, no-speech, audio-capture, network and aborted each show
  their own message.

**Allowed report wording:** "speech paths verified with a simulated
recognition engine (24/24)."
**Forbidden:** "the microphone works", "dictation tested on device" — no
physical microphone was present.

## 3. Owner physical-test script

Run once per release that touches `AssistantWorkspace.tsx` voice code. Tick
every row; attach screenshots of any failure.

### Devices × browsers

| # | Device | Browser | Expected |
|---|---|---|---|
| D1 | Android phone | Chrome (latest) | full happy path below |
| D2 | iPhone / iPad | Safari (iOS 14.5+) | full happy path below — Safari ships `webkitSpeechRecognition` since iOS 14.5. With Siri or Dictation off: the Siri/Dictation note (never "microphone blocked"). Opened inside another app's browser: the "open this page in Safari" note. Composer text untouched in every case |
| D3 | Windows or macOS | Chrome or Edge | full happy path below |
| D4 | Any | Firefox (latest) | either works or shows the honest unsupported/no-constructor note — never a silent dead button |

### Happy path (D1, D3 — and D2/D4 if their browser supports it)

1. Open `/dashboard/ai`, start a new conversation.
2. Press the mic → OS permission prompt appears (first run only).
   - **Deny** → "Microphone access was blocked…" note; press again after
     allowing in site settings → recording starts.
3. Press mic → `Listening…` pill pulses. Say one sentence.
   - Interim text appears as you speak; final text settles in the composer.
4. Press mic (stop) → `Listening…` ends; transcript kept; Send is enabled.
5. Press mic again, speak, then press **×** (cancel) → composer restored to
   the pre-session text exactly.
6. With the thread in French (create a FR conversation), repeat step 3 — the
   recognition language should follow the thread.
7. Background the app mid-listening (switch tabs / home), return →
   `Listening…` must not be stuck; mic press starts a fresh session.
8. Speak nothing for >5 s while listening → either the browser's own
   no-speech note or a clean auto-stop with the "No speech was detected"
   note — never a frozen pill.
9. Turn off Wi-Fi/data mid-listening, speak → network note or clean retry;
   no fabricated words.

### Regression watch-outs (past bug classes)

- typed text must never be replaced by the transcript (append-only);
- double-press must not leave two recognition sessions running;
- cancel must restore the EXACT prior text (trailing space included);
- after any error the button must be pressable again immediately.

## 4. Round 2 — the test requested for acceptance (iPhone Safari + desktop Chrome)

**Required rows:** D2 (iPhone, Safari) and D3 (desktop Chrome). D1 and D4 are
optional.

**Where:** the Preview of PR #357 (branch `arena/af439d9d-evalora`):
`https://evalora-git-arena-af439d9d-fbd76f-starboyboy2017-cells-projects.vercel.app/dashboard/ai`

- The Preview is behind **Vercel Authentication**: in that same browser, first
  sign in to Vercel with the account that owns the `evalora` project, or open a
  share link created from the deployment's page in Vercel. Then sign in to
  EVALORA with a teacher or admin account.
- Note the build you tested: while signed in, open `/api/health` on the Preview
  and copy `build.commit`.

**iPhone before you start:** Settings → Siri (Siri on) and Settings → General →
Keyboard → Enable Dictation (on). Labels vary slightly between iOS versions. Then
run the happy path once with them on, and step 2 once with Dictation off to see
the Siri/Dictation note.

**Known iOS behaviours to watch:**
- Two prompts can appear (microphone, then speech recognition).
- Repeated phrases in continuous mode on some iOS versions.
- The session can end by itself after a pause.
- Switching apps or locking the phone stops capture (step 7).

Report any repeated or lost words verbatim.

## 5. Results (to be filled in by the person who ran it)

| Row | Device / OS version | Browser / version | Preview `build.commit` | Steps passed | Steps failed (what was seen) | Tester, date |
|---|---|---|---|---|---|---|
| D2 | — | Safari | — | NOT TESTED | — | — |
| D3 | — | Chrome | — | NOT TESTED | — | — |

## 6. Report template (fill after running §3)

```
Microphone physical test: <date> — <device/browser list>
Result: PASS / FAIL (rows failed: …)
Evidence: <screenshot paths>
Simulated suite: test-assistant-composer-ui.mjs 24/24 (mocked recognition).
Physical microphone: TESTED on the devices above / NOT TESTED.
```
