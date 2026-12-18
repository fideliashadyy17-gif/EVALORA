# AI Assistant — microphone: owner physical-test script (P4)

_Status: written 2026-12-17 (Étape 1 mission). The mic has **never** been
exercised against a physical microphone in this environment — headless CI has
none. Everything below the "what CI proves" line is a script for a human owner
to run on real devices; the report must not claim it passed until someone did._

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
  | no constructor (Safari iOS) | "Speech input is not available in this browser (Safari on iPhone and iPad does not provide it)…" |
  | `not-allowed` / `service-not-allowed` | "Microphone access was blocked. Allow the microphone for this site…" |
  | `no-speech` | "No speech was detected…" |
  | `audio-capture` | "No microphone was found…" |
  | `network` | "The browser's speech service reported a network problem…" |
  | start throws | state reset + the cause named (suite M13) |
- The mic never fabricates a transcript: with no speech, the draft stays as it
  was and a note explains why.

## 2. What CI actually proves (simulated only)

`scripts/test-assistant-composer-ui.mjs` — 23 checks, including the speech
paths with a **mocked** recognition constructor:

- start → `Listening…` state → final transcript lands in the composer;
- interim results append without clobbering typed text;
- stop keeps the transcript; cancel restores the pre-session text;
- a start failure resets the state and names the cause (M13);
- an unsupported browser is told clearly, Safari/iOS named (M14);
- permission denial, no-speech, audio-capture, network and aborted each show
  their own message.

**Allowed report wording:** "speech paths verified with a simulated
recognition engine (23/23)."
**Forbidden:** "the microphone works", "dictation tested on device" — no
physical microphone was present.

## 3. Owner physical-test script

Run once per release that touches `AssistantWorkspace.tsx` voice code. Tick
every row; attach screenshots of any failure.

### Devices × browsers

| # | Device | Browser | Expected |
|---|---|---|---|
| D1 | Android phone | Chrome (latest) | full happy path below |
| D2 | iPhone / iPad | Safari | mic button shows the "not available on Safari iOS" note; composer text untouched |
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

## 4. Report template (fill after running §3)

```
Microphone physical test: <date> — <device/browser list>
Result: PASS / FAIL (rows failed: …)
Evidence: <screenshot paths>
Simulated suite: test-assistant-composer-ui.mjs 23/23 (mocked recognition).
Physical microphone: TESTED on the devices above / NOT TESTED.
```
