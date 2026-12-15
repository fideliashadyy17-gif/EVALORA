# EVALORA Live Quiz — Premium Competition Experience (Mission 3)

**PR #299 → merge `0e41006` · production deploy: Vercel status `success` (GitHub check on the merge commit)**

## 1. What was inspected first (before any change)

- **Live Screen** `src/app/live/[liveId]/screen/PublicScreenClient.tsx` — realtime subscription, `syncOnce` guard pattern, phase handlers, existing cue wiring (`start→intro` only, `answer_open→question`, `answer_reveal→reveal`, `finish→podium`), ranking-delta computation.
- **Student UI** `src/app/play/[code]/PlayClient.tsx` — found an audio-engine mounted on student devices (violation of the strict silence requirement).
- **Audio stack** — `src/lib/liveMusic.ts` (Web Audio procedural engine: buses master/music/sfx, `defaultMusicBus`, `prefersReducedMotion`, mute-all, 11 original cues, preload), `src/lib/liveAudio.ts` (roles screen/host/participant, ownership computation, server-authoritative settings push), `src/lib/audioPreferences.ts` (role-keyed localStorage), `src/components/AudioControls.tsx` (host console panel), `src/lib/useLiveAudio.ts`.
- **Scoring write path** `src/app/api/live/answer/route.ts` — synchronized mode had only base+speed; `self_paced` had `points × speedFactor` (untouched).
- **Ranking read path** `src/lib/liveRanking.ts` + `loadRankingView` — leaderboard reads sums of stored `points` (+breakdown display) → no read-path change needed.
- **Control/state routes** `liveControl.ts` (leadIn 3000), `src/lib/liveRealtime.ts`, join flow.

## 2. What was implemented

### Scoring engine (server-authoritative, one path everywhere)
New `src/lib/competitionScoring.ts` — pure, dependency-free:

| component | rule |
|---|---|
| base | correct **1000** · incorrect/unanswered **0** |
| speed | vs the configured question window (`question_started_at`→`deadline`, never a new timer): ≤20 s **+500**, ≤40 **+400**, ≤60 **+300**, ≤80 **+200**, ≤100 **+100**, ≤120 **+0**; other durations use the same ladder |
| order | by server `received_at` among correct submissions: **+300 / +200 / +100**; never for incorrect |
| streak | consecutive-correct count from the participant's live answers: 3→+300, 4→+500, 5→+800, 6→+1000, 7+→+1200 each (totals 300/800/1600/2600/3800/5000); incorrect **or** unanswered/expired resets to 0; bonuses only on correct |
| total | base + speed + order + streak |

Wired into the **synchronized** branch of `src/app/api/live/answer/route.ts` with the *same* streak counter the engine evaluates (race-safe single-row update, `receivedAt` taken server-side after the write). `self_paced` mode untouched; no historical rows rewritten; leaderboard reads sums as before → one scoring path, no second system.

### Audio architecture (strict Live Screen only)
- **Students silent by construction**: `defaultOwnsMusic()` → `false`; participant `computeOwnership()` → `false` (room music sharing can never reach a device); `effectiveGain(..., role)` zeroes **music and SFX** for participants in every call site; `PlayClient.tsx` no longer mounts any audio machinery (imports, hooks, `AudioControls`, mute chip removed).
- **Original sound library** (all synthesized in Web Audio — no samples, no downloads): 17 cues incl. the 6 new **intro** (rising fanfare), **timeout** (low warning, distinct from incorrect), **overtake**, **first-place**, **streak**, **completion**; existing lobby/intro/countdown/GO/question/suspense/correct/incorrect/reveal/leaderboard-update/podium/winner retained. Preloaded on first Live Screen touch (AudioContext unlock); `prefers-reduced-motion` respected; music/SFX/master buses + mute-all unchanged.

### Launch sequence & cues
- `LaunchSequence` on the Live Screen: full-screen EVALORA branding, beats **3→2→1→GO** anchored to the **server** question deadline (`startsIn = question_started_at − server now`), never a client timer — cannot skip/duplicate/expose the first question.
- Quiz Master lead-in **3 s → 12 s** (animation window; deadline math unchanged).
- Cue wiring: START → intro fanfare + GO stab · question open → question cue then suspense · reveal → stop suspense + reveal cue · correct/incorrect/timeout → distinct SFX · finish → completion · ranking delta → overtake on climbing, first-place on new leader (first board celebrated too) · podium → champion fanfare.

### Host controls
Existing panel (master/music/SFX sliders, music/SFX toggles, mute all, remembered preferences) — mechanics unchanged, now role-aware; disabling audio never touches state/scoring (engine is independent of `enabled`).

## 3. Tests executed (real, with results)

| suite | result |
|---|---|
| **`scripts/test-premium-live-scoring.mjs` (NEW)** | **88 checks PASS** — all 15 required exact-point scenarios: correct @10/30/50/70/90/110 s → **1900/1800/1700/1600/1500/1400**; wrong @2 s → **0** (breaks streak); wrong after long time → 0 + reset; no answer → expiry 0 + reset; 1st/2nd/3rd correct → 2100/2000/1900; 3-streak → 2400; wrong breaks → fresh 1400; expired breaks → 1600; 7+ streak → 3800; leaderboard after scoring 2100>1500>0; final podium from stored totals; worked example **2100**; duplicate/race prevention; audiovisual architecture assertions; compiled-cue checks for all new SFX + loudness budget |
| `test-live-audio` | 172 PASS (updated participant-silence assertions) |
| `test-abacus-live-timing` / `…-early-grades` | 284 / 375 PASS (lead-in assertion updated to 12 s) |
| `test-live-answer-scoring-integrity` · `test-live-competition-control` (106) · `test-live-competition-ui` (30) · `test-live-control-route` (25) · `test-live-three-interfaces` (52) · `test-live-participant-extra-time` (38) · `test-scoring-integrity` (10) · `test-live-verification-report` (8) · `test-live-screen-links` | all PASS |
| `npx tsc --noEmit` · `npm run build` | EXIT 0 / EXIT 0 |

**Production**: merge `0e41006` → GitHub check **`Vercel: success`** (deployment `4KacMmHUskL94ZVKBtowAKF3kWXn`).

## 4. Verified vs assumptions

**Verified**: every point above (tests are executed checks, not design claims); host-only ownership paths; single scoring path; deploy success via Vercel's own GitHub status.

**Not verified (environment limit)**: live production classroom E2E over `evalora.vercel.app` + Supabase — this sandbox's egress began enforcing an allowlist (github/npm/pypi only) mid-mission; TLS to `*.vercel.app` and `supabase.co` is now rejected, so the live multi-session run could not be executed from here. The offline suites exercise the real compiled modules and the exact route logic (mock DB), but a browser-run of launch/podium visuals and audible cue timing remains to be confirmed in the deployed app.

**Assumptions / behavior choices** (flagged for review):
- Lead-in 12 s is a UX change to the START window (question duration/deadline unchanged).
- First leaderboard snapshot celebrates the first place too (`is_new_leader` when previous board empty) — added so the first reveal has its first-place cue.
- Streaks are computed from the participant's own live answers in order; a streak broken by expiry is counted only when an answer exists to reveal (expiry without any answer scores 0 and, if later questions follow, breaks the streak at that index).
- `Supabase Preview` GitHub check shows `failure` (pre-existing environment check, unrelated to this change; production DB untouched — **no migration in this mission**).

## 5. Files modified

`src/lib/competitionScoring.ts` (new) · `src/app/api/live/answer/route.ts` · `src/app/live/[liveId]/screen/PublicScreenClient.tsx` · `src/app/play/[code]/PlayClient.tsx` · `src/lib/liveMusic.ts` · `src/lib/liveAudio.ts` · `src/lib/audioPreferences.ts` · `src/lib/liveControl.ts` · `src/lib/liveRanking.ts` · `scripts/test-premium-live-scoring.mjs` (new) · `scripts/test-live-audio.mjs` · `scripts/test-abacus-live-timing*.mjs`.

**Not touched**: exams, proctoring, Secure Browser, Abacus content, self-paced scoring, join flow, question configuration, historical results, database schema/data.
