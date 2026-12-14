# ABACUS Live Quiz Timing — Grades 1, 2, 3, 5 (Semi-Final + Final) — Final Report

**Status: COMPLETE.** All eight in-scope phases are operational host-controlled Live Quizzes in
production with per-question timers, verified end-to-end against the live site
(`https://evalora-edu.online`) with a dedicated test host, isolated test sessions, and full cleanup.

- Migration: `supabase/migrations/20261214120000_abacus_live_quiz_early_grades_timing.sql` (data only)
- Test suite: `scripts/test-abacus-live-timing-early-grades.mjs` — **375 checks PASS** (Mission 1
  suite `test-abacus-live-timing.mjs` still **284 PASS** as regression)
- Production apply: 160-row update + 180 s fallback applied; verify DO **PASSED**; migration ledger
  `20261214120000` written
- PRs: **#296 merged `19e3e22c303627b6a590a0bd995b8b6d0c919530`** (implementation),
  **#297 merged `a992a2e96c6d68e2cde88bcebbe49f5a1ea6fa32`** (verify-block fix)
- Deployment: **Vercel status `success` on both `19e3e22` and `a992a2e`** (checked via commit status)

---

## 1. The eight phases (identifiers)

| # | Grade | Phase | Quiz ID | Phase ID | Competition | Positions | Questions |
|---|-------|-------|---------|----------|-------------|-----------|-----------|
| 1 | G1 | Semi-Final | `c6417ad1-0968-17af-6c76-424de725be43` | `78dddf79-530f-a18e-3a5f-5e4584dadd7b` | — | 1..20 | 20 |
| 2 | G1 | Final | `fce05dd0-1335-4703-ae44-1930d832121f` | `9e7e2c81-bcc8-ed6f-a662-bbce5f282661` | — | 1..20 | 20 |
| 3 | G2 | Semi-Final | `efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd` | `630ed3f3-0f02-d1ae-d1e4-19203a4d2bdd` | `c80fd720-4427-6e4f-41d1-87803c89e5a5` | 0..19 | 20 |
| 4 | G2 | Final | `c6071fa6-80ad-290e-bc47-885ae41ce9e9` | `f5cdbd28-5de7-b414-9a25-9f293109b3bf` | `c80fd720-4427-6e4f-41d1-87803c89e5a5` | 0..19 | 20 |
| 5 | G3 | Semi-Final | `f0e46522-3f73-7be2-65c1-980af23cdb97` | `630ed3f3-0f02-d1ae-d1e4-19203a4d2bdd` | `303e86c3-e8d1-5045-14f6-0fa72d32e530` | 0..19 | 20 |
| 6 | G3 | Final | `fa6148e9-3ac1-d8ee-04ba-715a6a385ee0` | `f5cdbd28-5de7-b414-9a25-9f293109b3bf` | `303e86c3-e8d1-5045-14f6-0fa72d32e530` | 0..19 | 20 |
| 7 | G5 | Semi-Final | `0a5e0000-0000-4000-8000-000000000512` | — (standalone) | — | 1..20 | 20 |
| 8 | G5 | Final | `0a5e0000-0000-4000-8000-000000000513` | — (standalone) | — | 1..20 | 20 |

All eight are published, org `0a400000-0000-4000-8000-000000000001`, event
`6b59f9bf-ef15-9b74-b197-3d90364534fe`, all questions `single_choice`. Durations set only in
`quiz_questions.time_limit_seconds` ∈ {60,120,180,240,300}; quiz-level fallback
`settings.time_per_question_seconds = 180` (consulted only for future questions with NULL limit).

---

## 2. Individual duration per question, with justification

Legend: seconds. Justification = mathematical workload at that grade's working speed
(number of steps, size of numbers, reading/notation load, conceptual depth).
180 s is the reference, not a default; G1 never exceeds 180 s; the sole 300 s item is G5-Final p12.

### G1 Semi-Final (`c6417ad1`, pos 1–20) — 9×60 + 8×120 + 3×180 = **2040 s**

| Pos | s | Stem (abbreviated) | Why |
|----|---|--------------------|-----|
| 1 | 60 | ten more than 26 | single +10 step |
| 2 | 60 | 8 = 5 et combien | one-partition recall |
| 3 | 60 | 8+8=16 → 8+9 | near-double insight, one step |
| 4 | 180 | 2+3+4 (FR) | three-addend chain, careful reading at G1 speed |
| 5 | 120 | 13 on bus, 5 get off | one-step word problem + reading |
| 6 | 120 | juste avant 10 / après 8 | number-line neighbours, FR phrasing |
| 7 | 120 | closest to 30 | comparison of several candidates |
| 8 | 120 | compare 4+3 vs 6+1 | two sums to evaluate |
| 9 | 180 | pattern counters, next group | diagram reading + induction |
| 10 | 60 | après 10 in famille des 10 | table recall |
| 11 | 60 | 10 less than 47 | single −10 step |
| 12 | 60 | double of five | immediate fact |
| 13 | 120 | halfway between 20 and 30 | midpoint concept |
| 14 | 120 | add to 3 to make 10 | missing-addend, one step |
| 15 | 60 | shape of straight lines only | visual recognition |
| 16 | 120 | order smallest→largest | sort several items |
| 17 | 120 | count tens from 60, after 80 | skip-counting with tracking |
| 18 | 180 |4+3−2 billes (FR) | two-step story, FR reading |
| 19 | 60 | circle/square pattern next | immediate continuation |
| 20 | 60 | word « neuf » → number | vocabulary recall |

### G1 Final (`fce05dd0`, pos 1–20) — 9×60 + 8×120 + 3×180 = **2040 s**

| Pos | s | Stem | Why |
|----|---|------|-----|
| 1 | 120 | which number has the most tens | compare digit values across items |
| 2 | 60 | famille du 6 | fact-family recall |
| 3 | 180 |18 pencils −5 −4 | two-step story + reading |
| 4 | 120 | Awa7→10 images | missing-addend story |
| 5 | 60 | digit of ones in 47 | place-value recall |
| 6 | 120 | compare 3+4 vs 5+1 | two sums |
| 7 | 180 | jump 18→31 on line | difference concept + number line |
| 8 | 180 |5+4−3 mangues (FR) | two-step story, FR |
| 9 | 60 | which is odd | immediate parity fact |
| 10 | 60 | countdown after 7 | sequence recall |
| 11 | 120 | two squares joined → shape | spatial visualisation |
| 12 | 60 | word « onze » | vocabulary |
| 13 | 120 | 5+4 vs 6+4 | compare sums |
| 14 | 60 | juste après 8 | sequence recall |
| 15 | 120 | counters1,2,4 double next | pattern induction |
| 16 | 60 |5+4 oranges | one-step story |
| 17 | 60 | between 70 and 80 | interval recognition |
| 18 | 120 |8 jetons in two equal groups | sharing/equal-group concept |
| 19 | 120 | 15−6 vs 15−9 | two differences |
| 20 | 60 |6+3 >10? | one comparison |

### G2 Semi-Final (`efbb6ea4`, pos 0–19) — 3×60 + 10×120 + 7×180 = **2640 s**

| Pos | s | Stem | Why |
|----|---|------|-----|
| 0 | 120 | which calculation is correct | evaluate several candidates |
| 1 | 120 |402−178 |3-digit column subtraction |
| 2 | 60 |10 less than173 | single step |
| 3 | 120 |63+48 élèves (FR) | 2-digit addition story |
| 4 | 60 | value of0 in407 | place-value recall |
| 5 | 180 | even numbers10..30 | systematic enumeration |
| 6 | 120 | add to268 to reach300 | missing-addend |
| 7 | 120 |68→150 timbres (FR) | difference story, FR |
| 8 | 120 | rounds to350 (ten) | rounding rule application |
| 9 | 60 | between489 and512 | interval reading |
| 10 | 120 |2,4,8,16 next | doubling pattern |
| 11 | 120 | −38 gives47 | inverse operation |
| 12 | 180 | permutations of2,5,8 | systematic listing (6 items) |
| 13 | 180 |148+96+57 books (FR) | three-addend chain, FR |
| 14 | 120 | halfway340–400 | midpoint with computation |
| 15 | 180 |300−128−97 pain (FR) | two-step subtraction story |
| 16 | 180 |47+38+26 | three-addend mental chain |
| 17 | 120 | between250&260, ones=4 | constraint satisfaction |
| 18 | 180 |500−176−149 tank (FR) | two-step subtraction story |
| 19 | 180 |240−30+4 marbles | multi-step place-value story |

### G2 Final (`c6071fa6`, pos 0–19) — 2×60 + 7×120 + 10×180 + 1×240 = **3000 s**

| Pos | s | Stem | Why |
|----|---|------|-----|
| 0 | 60 | digit7 in1704 | place-value recall |
| 1 | 180 |450−128−97 cahiers (FR) | two-step story, FR |
| 2 | 180 |500−168−197 | two subtractions |
| 3 | 120 | order908,890,980,809 (FR) | sort4 three-digit numbers |
| 4 | 180 | multiple of10 when+6, tens=7 | two-constraint reasoning |
| 5 | 120 |275+168 stylos (FR) | 3-digit addition story |
| 6 | 180 | compare600−247 vs500−138 | two3-digit subtractions |
| 7 | 120 | add to638 to make1000 | complement to round number |
| 8 | 180 | pattern5,10,20,40 next | doubling with extension |
| 9 | 120 |98+99+97 | compensation strategies,3 addends |
| 10 | 120 | abacus rods tens+units | model reading + composition |
| 11 | 60 |6 hundreds,0 tens,9 units | place-value composition recall |
| 12 | 180 |800−265+140 library | two-step story |
| 13 | 180 | third of list214,241,… | ordering with attention |
| 14 | 180 |425+275, pay1000, change | two-step money story |
| 15 | 180 |1000−475−225 (FR) | two-step money story, FR |
| 16 | 180 | distances A–B–C same direction | signed-distance reasoning |
| 17 | 240 | share360, +40 more (FR) | sum-difference modelling |
| 18 | 120 | count on50 from250, 4th | sequence tracking |
| 19 | 120 | odd+odd always… | parity generalisation |

### G3 Semi-Final (`f0e46522`, pos 0–19) — 3×60 + 5×120 + 9×180 + 3×240 = **3120 s**

| Pos | s | Stem | Why |
|----|---|------|-----|
| 0 | 120 | between640–650 with7 ones | constraint scan |
| 1 | 180 |2km350m +1km800m (FR) | unit conversion + addition |
| 2 | 240 |425−168−37+240 eggs | four-step story |
| 3 | 180 |3m60cm ÷4 (FR) | conversion + division |
| 4 | 180 |2 hundreds,24 tens,7 ones | regrouping composition |
| 5 | 180 | double +40 =180 (FR) | inverse two-step equation |
| 6 | 120 | increasing order list | sort several items |
| 7 | 60 | tens in1250 | place-value recall |
| 8 | 180 | missing digit47?+265=741 | column reasoning with unknown |
| 9 | 240 | sum900, difference100 (FR) | sum-difference system |
| 10 | 120 | compare398+245 vs400+245 | relational insight |
| 11 | 180 | square perimeter1m20 | perimeter ÷4 with units |
| 12 | 60 | digit6 in5607 | place-value recall |
| 13 | 180 |4×25−68 cahiers (FR) | two-step story, FR |
| 14 | 240 |2×175+3×125 F | multi-item costing |
| 15 | 180 | which equality is true | evaluate several equations |
| 16 | 120 | greatest of2099,2909,2990,2190 | compare4 numbers |
| 17 | 60 | next of275,300,325,350 | arithmetic sequence |
| 18 | 120 |1000−468 |3-digit subtraction |
| 19 | 180 | greatest product3×40,4×30,5×25 | three products |

### G3 Final (`fa6148e9`, pos 0–19) — 2×60 + 8×120 + 5×180 + 5×240 = **3180 s**

| Pos | s | Stem | Why |
|----|---|------|-----|
| 0 | 240 | (x+168)×2=900 | two-step inverse equation |
| 1 | 120 | compare800−275 vs800−268 | relational comparison |
| 2 | 120 | digits sum15, starts6 ends3 | constrained digit reasoning |
| 3 | 180 |3×28−12 present (FR) | two-step story, FR |
| 4 | 60 |999+1001 | compensation fact |
| 5 | 120 | order1099,1909,1990,1090 (FR) | sort4 numbers |
| 6 | 120 | scale1cm:2m,7cm → m | scale multiplication |
| 7 | 240 | share500, +80 more (FR) | sum-difference modelling |
| 8 | 180 | digit values of3 in3363 | place-value difference |
| 9 | 120 | greatest:1050m,1km050,1500 | unit harmonisation |
| 10 | 60 | words: nine hundred ninety | reading recall |
| 11 | 240 | between750–760, tens digit… | multi-constraint scan |
| 12 | 180 | exchange1 hundred for ten tens | place-value conservation |
| 13 | 120 |398+407 | compensation addition |
| 14 | 180 | expression equal to1205 | evaluate several expressions |
| 15 | 120 | largest from4,0,7,2 (FR) | permutation with0 constraint |
| 16 | 240 |240−95, pack in5s | two-step with division |
| 17 | 180 |297+298+299 | compensation chain |
| 18 | 120 |398+407 | compensation addition |
| 19 | 240 | compare1m15cm,98cm,1020mm | unit conversion + comparison |

### G5 Semi-Final (`0a5e…512`, pos 1–20) — 3×60 + 8×120 + 5×180 + 4×240 = **3000 s**

| Pos | s | Stem | Why |
|----|---|------|-----|
| 1 | 180 | number with exactly3 factors | prime-square concept |
| 2 | 60 |11/8 vs1 (FR) | improper-fraction comparison |
| 3 | 120 |3/8+1/4 | unlike denominators |
| 4 | 240 |20h45+1h35, journal25min (FR) | multi-stage time chain |
| 5 | 120 |1.5L ÷0.25 glasses | decimal division story |
| 6 | 120 |25×16 | decomposition strategy |
| 7 | 240 | spent1/4, left450 F | fraction reverse reasoning |
| 8 | 180 | perimeter, double L and l (FR) | algebraic perimeter effect |
| 9 | 60 | square root of169 | fact recall |
| 10 | 120 |2/5 of n =60 (FR) | fraction inverse |
| 11 | 120 |80→60 F, % decrease | percentage with change |
| 12 | 60 |9h50+12min (FR) | time addition |
| 13 | 120 |1000−468 |3-digit subtraction |
| 14 | 180 | perpendicular to d1,d2 (FR) | geometry theorem recall |
| 15 | 240 |3/4 full, −60L →1/2 full | fraction-quantity modelling |
| 16 | 120 |3150 pens ÷18 boxes (FR) | division with remainders |
| 17 | 180 |2,5,11,23 next | non-trivial recurrence |
| 18 | 180 |3/4 −1/3 of tank (FR) | fraction of fraction |
| 19 | 120 | order smallest→largest list | sort with fractions/decimals |
| 20 | 240 | open13h30–18h15, closed15min (FR) | multi-step time arithmetic |

### G5 Final (`0a5e…513`, pos 1–20) — 7×120 + 5×180 + 7×240 + 1×300 = **3720 s**

| Pos | s | Stem | Why |
|----|---|------|-----|
| 1 | 240 | HCF6, LCM36, sum… | number-pair system |
| 2 | 240 | perimeter60, L−l=6 (FR) | system of two relations |
| 3 | 240 | +25% gives500 F | reverse percentage |
| 4 | 120 | fraction between1/2 and3/4 | density of fractions |
| 5 | 240 |24×35 seats ×500 F | multi-factor costing |
| 6 | 120 |6h05−3h20 (FR) | time subtraction with borrowing |
| 7 | 180 |7/9 vs8/11 | cross-multiplication |
| 8 | 180 |25×48 soaps, sold900 (FR) | two-step with products |
| 9 | 180 | three consecutive sum72 | algebraic setup |
| 10 | 180 | two8m squares joined (FR) | shared-side perimeter |
| 11 | 120 | multiple of4 and9 | LCM concept |
| 12 | **300** |480m²,3/4 maize,2/3 of part… (FR) | chained fractions of an area (sole5-minute item) |
| 13 | 120 | closest to5 | several estimates |
| 14 | 240 |1h25+55min+2h10 (FR) | multi-stage time addition |
| 15 | 120 |30% of80 vs40% of60 | two percentages |
| 16 | 120 | ÷35=137, find dividend (FR) | inverse multiplication |
| 17 | 180 |2/3 of3/4 of96 | chained fractions |
| 18 | 240 | two rectangles, same perimeter48 (FR) | system with perimeter constraint |
| 19 | 120 | remainder3 mod7 | modular constraint scan |
| 20 | 240 | clock strikes pattern (FR) | pattern + summation |

**Per-phase totals (verified in production):** G1SF 2040, G1F 2040, G2SF 2640, G2F 3000,
G3SF 3120, G3F 3180, G5SF 3000, G5F 3720 — **grand total 23 780 s** (fallback 180 s on all eight).

---

## 3. End-to-end evidence (live production, isolated data)

Method: pg_net HTTP from the production database against `https://evalora-edu.online`
(fire in one call, poll in the next — required because pg_net's worker cannot see uncommitted
rows). Dedicated test host `e2e-early-grades-host@evalora.example`
(user `0a5e0000-0000-4000-8000-00000000e2e1`, RBAC role granting `competitions.edit`), eight test
sessions (join codes `E2E5A1`–`E2E5A8`), one participant per session. Credentials never printed;
response tokens stored only in scratch tables (dropped at cleanup).

Session IDs used: G1SF `71d430a0-7fb8-4884-88c0-7aac8b1fad27`, G1F `e04e993f-b368-4220-b4f6-0e2c70ea2030`,
G2SF `9144b432-d4f2-455b-8c7d-b393029cb4d8`, G2F `120d3223-f75f-4321-934c-38216a1258b2`,
G3SF `d6448048-cf0f-40b5-80a5-8abd2558e440`, G3F `0eb0010f-b327-4aa3-81ef-72a4a657ef6c`,
G5SF `26219025-9879-4fd6-94c6-23216f60ab8b`, G5F `ccbe6c9c-0f9e-467e-bcdc-94983419adb7`.

Key request IDs (pg_net `_http_response.id`): ROPC token **142**, control auth probes **143–145/154**,
wave-1 start+join **155–170**, G1F start retry **171**, state wave **172–179/180–187**,
reset/answer wave **220–236**, late-answer waves **237–246**, walk rounds **~247–406**,
finish **407–414**, negatives **415–416**.

| Requirement | Evidence |
|-------------|----------|
| Host start opens Q1 with its configured countdown | `start` ×8 →200; `question_started_at`/`question_deadline_at` deltas exactly 60/120/120/180/120/240/180/120 s for Q1 of G1SF/G2SF/G3SF/G5SF/G1F/G3F/G5SF/G5F (G1F window 120 s) |
| Projected host screen shows correct countdown | control GET/state payloads carry the same `question_started_at`+`question_deadline_at`; projector ring derives from them (`questionDurationSeconds`) |
| Participant screens synchronised | `/api/live/state` ×8 →200 with `progress.index`, `session.question_*` timestamps and `time_per_question_seconds` matching config (60/120/180/240 observed) |
| Each question gets its own duration | window-capture trigger on `quiz_sessions`: **170 windows opened, 170 matched the configured per-position duration, 0 mismatches** across all eight phases (Q1..Q19 each opened with its own limit during the walk; Q0 windows logged at start and every re-open) |
| Next question resets timer | every `next` produced a fresh `question_started_at = now`, `deadline = start + durationFor(index)`; no carry-over (window log shows full durations on every open) |
| Return to previous question does not carry over expired/partial timer | `prev` re-opened Q0 with the **full** configured duration (window log: second Q0 window per phase = 60/120/120/180/120/240/180/120 s, start=prev time) — zero residue from the expired first window |
| Pre-expiry answers accepted | answer wave → **8×200** `{ok:true, submitted:true}` (one idempotent `duplicate:true`) |
| Post-expiry answers rejected | after deadlines (+2 s grace) → **8×409** "Answers are closed for this question" (6 in first wave, the two 240 s papers re-fired after their later deadlines) |
| Session ends and locks at final question | sequential `next` walk to `current_question_index = 19` (final question opened with its own duration), then final `next` → **8×** `status='ended'`, `phase='completed'`, `answer_locked=true`, `ended_at` set |
| Host-controlled progression, no auto-advance | every transition was an explicit `start`/`next`/`prev`/`finish` command; sessions sat in `time_expired` indefinitely until the host commanded the next step |
| Finish | `finish` ×8 →200; `presentation_stage='finished'` on all eight |
| Scoring/validation/ranking unchanged | each test answer scored by the existing pipeline: 8 rows in `participant_answers`, all `is_correct=true`, `points_awarded` 0.55–0.97 (timed score component active); ranking/leaderboard stages behaved as before |
| Negative controls | control without cookie →200 `{authorized:false, signed_out:true}`; state without credentials →400 "Missing participant credentials" |

E2E also surfaced (and confirmed) the platform's CAS optimistic guards: out-of-order duplicate
commands return409 ("already on the first question", etc.) without corrupting state — the walk
self-synchronised across all eight sessions.

## 4. Content preservation

- The migration updates **only** `quiz_questions.time_limit_seconds` (160 rows) and the eight
  quizzes' fallback `settings.time_per_question_seconds`. No question wording, options, correct
  answers, explanations, diagrams, AOC references, language assignments, ordering or counts were
  modified (SQL diff is a single guarded UPDATE; suite asserts content hashes/fields unchanged).
- Live E2E responses echoed production content unchanged (e.g. G1SF Q1 prompt with its
  `assessDiagramBlock` shape-pattern figure, bilingual EN/FR stems, AOC-linked items).
- `scripts/test-abacus-live-timing-early-grades.mjs`: **375/375 PASS**; Mission 1 regression
  suite: **284/284 PASS**; `tsc --noEmit` clean; production `npm run build` green before merge.

## 5. Out-of-scope confirmation

- **Elimination / Quarter-Final / Tie-Breaker published papers: `time_limit_seconds` remains NULL**
  (asserted by the migration's verify DO and the suite).
- **Grades 7/9/10 (already accepted): totals unchanged** — `a6b20d4c`=2160, `d05eab85`=2280,
  `1e243dbc`=2940, `c0bf6195`=2880, `7ed22a34`=3240, `c761d454`=3180; Oak International
  `0a400000-…4xxx`=30 s / `…5xxx`=35 s per question. No G7/G9/G10 or Oak rows touched.
- No schema, RPC, RLS or application-code changes in this mission (data-only migration).

## 6. Delivery ledger

| Item | Value |
|------|-------|
| Branch | `arena/07693dd3-evalora` |
| Implementation commit | `efe7b38` → PR **#296** → squash-merged **`19e3e22c303627b6a590a0bd995b8b6d0c919530`** |
| Verify-fix commit | `825f318`/`09e2779` → PR **#297** → squash-merged **`a992a2e96c6d68e2cde88bcebbe49f5a1ea6fa32`** |
| Production DB | 160-row update applied; verify DO **PASSED**; ledger row `20261214120000`; totals per §2 |
| Deployment | **Vercel `success` on `19e3e22` and `a992a2e`** (gh commit status) |
| E2E | host auth (ROPC + ssr cookie), start/sync/timer-reset/pre-409/late-409/walk/end-lock/finish all verified live (§3) |
| Test data cleanup | all test sessions, participants, answers, scratch/meta/rid/window-log tables, trigger, membership and role rows deleted; host auth user locked (`banned_until='infinity'`, password randomised); profile row kept (append-only audit); verification query returned all zeros. Real student attempts untouched. |
| Secrets | no tokens/cookies/passwords appear in this report, the migration, or any log output |

## 7. Methodology notes (for future E2E)

1. **pg_net fire-and-poll:** never wait for a response inside the same transaction as the fire —
   the worker cannot see uncommitted queue rows. Fire in one `execute_query`, poll in the next.
2. **pg_net argument order:** `net.http_get(uri, params, headers)` (headers = 3rd),
   `net.http_post(uri, body, params, headers)` (headers = 4th). Headers passed in the params slot
   silently become query-string parameters.
3. **Requests inside one call execute concurrently** (curl_multi) — dependent steps must be split
   across calls with a poll between; independent sessions may be batched.
4. Host auth: GoTrue password grant (`email_change` must be non-NULL on manually created users),
   session JSON → `sb-<project-ref>-auth-token` cookie (`base64-` + base64url payload, strip
   newlines then `=` before `+`/`/` mapping).
5. Occasional "Error in the HTTP2 framing layer" responses are transient — the command may or may
   not have executed; always confirm effect from DB state and re-fire if needed (commands are
   idempotent/CAS-guarded).
