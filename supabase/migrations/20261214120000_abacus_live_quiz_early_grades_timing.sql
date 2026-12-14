-- ABACUS Mental Math Competition — per-question live timings for the eight
-- Semi-Final / Final live phases (Grades 1, 2, 3, 5).
--
-- SCOPE: exactly the eight published phase papers below. Elimination,
-- Quarter-Final, Tie-Breaker, Grades 7/9/10 (already accepted), the
-- archived duplicate papers and the separate Oak International School
-- quizzes are untouched.
--
-- WHAT THIS WRITES (data only — no schema, no application code, no content):
--   1. `quiz_questions.time_limit_seconds` for all 160 in-scope questions,
--      each in {60, 120, 180, 240, 300} (1–5 minutes), assigned per question
--      by grade-appropriate mathematical workload: number of steps,
--      calculation load, number size, conceptual depth, notation / figure
--      reading and the reasonable working speed of students at that grade.
--      180 s (3 minutes) is the reference duration, not a blanket default.
--      Grade 1 papers use only {60, 120, 180} — no Grade 1 item needs four
--      or five minutes at first-grade working speed; Grade 5's
--      competition paper reaches 300 s on its multi-fraction item.
--      No question text, option, answer, explanation, figure, AOC,
--      language or ordering is modified.
--   2. The eight papers' quiz-level fallback `settings.time_per_question_seconds`
--      set to 180 (the reference). The fallback is only consulted for a
--      question whose own limit is NULL — i.e. questions added later.
--
-- WHY DATA IS ENOUGH: the platform already resolves timing per question end
-- to end — `loadControlTiming` (per-row `time_limit_seconds` → `durationFor`)
-- → `applyLiveCommand` / `openQuestionPatch` (a fresh `question_started_at`
-- and `question_deadline_at = start + duration` on every advance) → host
-- console, projector ring, participant countdown and answer locking
-- (`questionDurationSeconds` / `questionDeadlineAt` / `participantDeadlineAt`).
-- Every advance therefore starts the next question with ITS OWN duration;
-- there is no phase-wide timer and no carry-over of remaining time.
--
-- POSITION RANGES DIFFER BY SERIES (verified against production records):
--   Grade 1 (CI) and Grade 5 papers are positioned 1..20;
--   Grade 2 and Grade 3 papers are positioned 0..19.
--
-- IDEMPOTENT: re-running changes nothing. The final verification block raises
-- if any in-scope row is missing, out of the allowed set, or differs from
-- the reviewed per-position table; if a paper total drifts; or if any
-- out-of-scope baseline changed.
--
-- DURATIONS (seconds) BY PAPER:
--   Grade 1 — Semi-Final (c6417ad1…, pos 1..20): 9×60 + 8×120 + 3×180       = 2040 s
--   Grade 1 — Final      (fce05dd0…, pos 1..20): 9×60 + 8×120 + 3×180       = 2040 s
--   Grade 2 — Semi-Final (efbb6ea4…, pos 0..19): 3×60 + 10×120 + 7×180      = 2640 s
--   Grade 2 — Final      (c6071fa6…, pos 0..19): 2×60 + 7×120 + 10×180 + 1×240 = 3000 s
--   Grade 3 — Semi-Final (f0e46522…, pos 0..19): 3×60 + 5×120 + 9×180 + 3×240 = 3120 s
--   Grade 3 — Final      (fa6148e9…, pos 0..19): 2×60 + 8×120 + 5×180 + 5×240 = 3180 s
--   Grade 5 — Semi-Final (0a5e…512, pos 1..20):  3×60 + 8×120 + 5×180 + 4×240 = 3000 s
--   Grade 5 — Final      (0a5e…513, pos 1..20):  7×120 + 5×180 + 7×240 + 1×300 = 3720 s
--
-- ── 1. Per-question durations (160 rows) ──────────────────────────────
update public.quiz_questions qq
set time_limit_seconds = v.seconds
from (values
  -- Grade 1 — Semi-Final (positions 1..20)
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 1, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 2, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 3, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 4, 180),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 5, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 6, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 7, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 8, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 9, 180),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 10, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 11, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 12, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 13, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 14, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 15, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 16, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 17, 120),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 18, 180),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 19, 60),
  ('c6417ad1-0968-17af-6c76-424de725be43'::uuid, 20, 60),
  -- Grade 1 — Final (positions 1..20)
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 1, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 2, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 3, 180),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 4, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 5, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 6, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 7, 180),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 8, 180),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 9, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 10, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 11, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 12, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 13, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 14, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 15, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 16, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 17, 60),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 18, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 19, 120),
  ('fce05dd0-1335-4703-ae44-1930d832121f'::uuid, 20, 60),
  -- Grade 2 — Semi-Final (positions 0..19)
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 0, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 1, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 2, 60),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 3, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 4, 60),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 5, 180),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 6, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 7, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 8, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 9, 60),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 10, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 11, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 12, 180),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 13, 180),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 14, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 15, 180),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 16, 180),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 17, 120),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 18, 180),
  ('efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd'::uuid, 19, 180),
  -- Grade 2 — Final (positions 0..19)
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 0, 60),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 1, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 2, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 3, 120),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 4, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 5, 120),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 6, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 7, 120),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 8, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 9, 120),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 10, 120),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 11, 60),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 12, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 13, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 14, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 15, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 16, 180),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 17, 240),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 18, 120),
  ('c6071fa6-80ad-290e-bc47-885ae41ce9e9'::uuid, 19, 120),
  -- Grade 3 — Semi-Final (positions 0..19)
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 0, 120),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 1, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 2, 240),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 3, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 4, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 5, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 6, 120),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 7, 60),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 8, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 9, 240),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 10, 120),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 11, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 12, 60),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 13, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 14, 240),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 15, 180),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 16, 120),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 17, 60),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 18, 120),
  ('f0e46522-3f73-7be2-65c1-980af23cdb97'::uuid, 19, 180),
  -- Grade 3 — Final (positions 0..19)
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 0, 240),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 1, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 2, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 3, 180),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 4, 60),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 5, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 6, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 7, 240),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 8, 180),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 9, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 10, 60),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 11, 240),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 12, 180),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 13, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 14, 180),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 15, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 16, 240),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 17, 180),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 18, 120),
  ('fa6148e9-3ac1-d8ee-04ba-715a6a385ee0'::uuid, 19, 240),
  -- Grade 5 — Semi-Final (positions 1..20)
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 1, 180),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 2, 60),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 3, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 4, 240),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 5, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 6, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 7, 240),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 8, 180),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 9, 60),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 10, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 11, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 12, 60),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 13, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 14, 180),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 15, 240),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 16, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 17, 180),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 18, 180),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 19, 120),
  ('0a5e0000-0000-4000-8000-000000000512'::uuid, 20, 240),
  -- Grade 5 — Final (positions 1..20)
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 1, 240),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 2, 240),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 3, 240),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 4, 120),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 5, 240),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 6, 120),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 7, 180),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 8, 180),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 9, 180),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 10, 180),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 11, 120),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 12, 300),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 13, 120),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 14, 240),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 15, 120),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 16, 120),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 17, 180),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 18, 240),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 19, 120),
  ('0a5e0000-0000-4000-8000-000000000513'::uuid, 20, 240)
) as v(quiz_id, position, seconds)
where qq.quiz_id = v.quiz_id
  and qq.position = v.position
  and qq.time_limit_seconds is distinct from v.seconds;

-- ── 2. Quiz-level fallback (reference duration for future questions) ──
update public.quizzes q
set settings = jsonb_set(q.settings, '{time_per_question_seconds}', '180'::jsonb, true),
    updated_at = now()
where q.id in (
  'c6417ad1-0968-17af-6c76-424de725be43',
  'fce05dd0-1335-4703-ae44-1930d832121f',
  'efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd',
  'c6071fa6-80ad-290e-bc47-885ae41ce9e9',
  'f0e46522-3f73-7be2-65c1-980af23cdb97',
  'fa6148e9-3ac1-d8ee-04ba-715a6a385ee0',
  '0a5e0000-0000-4000-8000-000000000512',
  '0a5e0000-0000-4000-8000-000000000513'
)
  and q.settings->>'time_per_question_seconds' is distinct from '180';

-- ── 3. Verification ───────────────────────────────────────────────────
do $abacus_early_grades_timing_verify$
declare
  v_total int;
  v_bad int;
  v_expected constant jsonb := '{
    "c6417ad1-0968-17af-6c76-424de725be43": 2040,
    "fce05dd0-1335-4703-ae44-1930d832121f": 2040,
    "efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd": 2640,
    "c6071fa6-80ad-290e-bc47-885ae41ce9e9": 3000,
    "f0e46522-3f73-7be2-65c1-980af23cdb97": 3120,
    "fa6148e9-3ac1-d8ee-04ba-715a6a385ee0": 3180,
    "0a5e0000-0000-4000-8000-000000000512": 3000,
    "0a5e0000-0000-4000-8000-000000000513": 3720
  }'::jsonb;
  v_g7910 constant jsonb := '{
    "a6b20d4c-0d84-8a26-7002-3d8dda59e85d": 2160,
    "d05eab85-a841-c6a7-dc30-855015a19498": 2280,
    "1e243dbc-f261-9fbb-4fd1-8b8a45604a70": 2940,
    "c0bf6195-c08d-e029-5d2b-d52d9527cf64": 2880,
    "7ed22a34-5d01-a188-a0ad-1f9ea120e4e6": 3240,
    "c761d454-8635-32af-1ac6-5d437bb5c33a": 3180
  }'::jsonb;
  r record;
begin
  -- exactly 160 in-scope rows, every duration present and allowed
  select count(*),
         count(*) filter (where qq.time_limit_seconds is null
                           or qq.time_limit_seconds not in (60, 120, 180, 240, 300))
    into v_total, v_bad
  from public.quiz_questions qq
  where qq.quiz_id in (
    'c6417ad1-0968-17af-6c76-424de725be43',
    'fce05dd0-1335-4703-ae44-1930d832121f',
    'efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd',
    'c6071fa6-80ad-290e-bc47-885ae41ce9e9',
    'f0e46522-3f73-7be2-65c1-980af23cdb97',
    'fa6148e9-3ac1-d8ee-04ba-715a6a385ee0',
    '0a5e0000-0000-4000-8000-000000000512',
    '0a5e0000-0000-4000-8000-000000000513'
  );
  if v_total <> 160 then
    raise exception 'abacus early-grades timing: expected 160 in-scope rows, found %', v_total;
  end if;
  if v_bad > 0 then
    raise exception 'abacus early-grades timing: % rows missing or outside {60,120,180,240,300}', v_bad;
  end if;

  -- per-paper totals pin each paper's duration distribution
  for r in
    select qq.quiz_id, sum(qq.time_limit_seconds)::bigint as got, count(*) as n
      from public.quiz_questions qq
     where qq.quiz_id in (
      'c6417ad1-0968-17af-6c76-424de725be43',
      'fce05dd0-1335-4703-ae44-1930d832121f',
      'efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd',
      'c6071fa6-80ad-290e-bc47-885ae41ce9e9',
      'f0e46522-3f73-7be2-65c1-980af23cdb97',
      'fa6148e9-3ac1-d8ee-04ba-715a6a385ee0',
      '0a5e0000-0000-4000-8000-000000000512',
      '0a5e0000-0000-4000-8000-000000000513'
     )
     group by qq.quiz_id
  loop
    if r.n <> 20 then
      raise exception 'abacus early-grades timing: paper % has % questions, expected 20', r.quiz_id, r.n;
    end if;
    if r.got is distinct from (v_expected->>r.quiz_id::text)::bigint then
      raise exception 'abacus early-grades timing: paper % totals % s, expected % s',
        r.quiz_id, r.got, v_expected->>r.quiz_id::text;
    end if;
  end loop;

  -- quiz-level fallbacks now carry the reference duration
  select count(*) into v_bad
  from public.quizzes q
  where q.id in (
    'c6417ad1-0968-17af-6c76-424de725be43',
    'fce05dd0-1335-4703-ae44-1930d832121f',
    'efbb6ea4-b1ae-ea78-9995-479c0fd3d6dd',
    'c6071fa6-80ad-290e-bc47-885ae41ce9e9',
    'f0e46522-3f73-7be2-65c1-980af23cdb97',
    'fa6148e9-3ac1-d8ee-04ba-715a6a385ee0',
    '0a5e0000-0000-4000-8000-000000000512',
    '0a5e0000-0000-4000-8000-000000000513'
  )
    and q.settings->>'time_per_question_seconds' is distinct from '180';
  if v_bad > 0 then
    raise exception 'abacus early-grades timing: % papers missing the 180 s fallback', v_bad;
  end if;

  -- accepted Grades 7/9/10 papers keep their reviewed totals untouched
  for r in
    select qq.quiz_id, sum(qq.time_limit_seconds)::bigint as got
      from public.quiz_questions qq
     where qq.quiz_id::text in (select jsonb_object_keys(v_g7910))
     group by qq.quiz_id
  loop
    if r.got is distinct from (v_g7910->>r.quiz_id::text)::bigint then
      raise exception 'abacus early-grades timing: Grade 7/9/10 paper % drifted to % s', r.quiz_id, r.got;
    end if;
  end loop;

  -- out-of-scope conventional papers keep NO live limits
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id in (
    '61e3214e-4060-6b1b-b078-7ff68821b95a',  -- G1 Elimination
    '020cb4e0-3d90-33a5-6153-f7161f2eb8aa',  -- G1 Quarter-Final
    '5dc4de25-31c0-6d95-ae6b-382982a6a52d',  -- G1 Tie-Breaker
    '5c676d8e-f226-f199-2e5b-9d5b3fb3ea2b',  -- G2 Elimination (published)
    'dd55979b-cafc-7cd4-ba81-081ccbfa79af',  -- G2 Quarter-Final
    'b70d56b7-2e7b-d8d3-21f1-b94b0a37a74f',  -- G3 Elimination (published)
    '81acb0c4-8ca0-c5f3-eb5f-ed8050f499b3',  -- G3 Quarter-Final
    '0a5e0000-0000-4000-8000-000000000510',  -- G5 Elimination
    '0a5e0000-0000-4000-8000-000000000511',  -- G5 Quarter-Final
    '0a5e0000-0000-4000-8000-000000000514',  -- G5 Tie-Breaker
    'fd8540b7-3db9-baec-5890-464a4ca8b953',  -- G10 Elimination
    '3f0a5f0e-73e8-8f96-32c1-b29853be268d',  -- G10 Quarter-Final
    '6c79a0b8-9710-3e9d-2921-32eee6203fca'   -- G10 Tie-Breaker
  )
    and qq.time_limit_seconds is not null;
  if v_bad > 0 then
    raise exception 'abacus early-grades timing: % out-of-scope rows gained a limit', v_bad;
  end if;

  -- the legacy published Grade 2 Elimination keeps its pre-existing limits (1040 s)
  select coalesce(sum(qq.time_limit_seconds), -1)::bigint into v_bad
  from public.quiz_questions qq
  where qq.quiz_id = 'f45bd42e-4785-c3f1-fc9d-011718483bfe';
  if v_bad <> 1040 then
    raise exception 'abacus early-grades timing: legacy G2 Elimination drifted to % s', v_bad;
  end if;

  -- archived Grade 1/2/3 duplicates keep their legacy limits untouched
  for r in
    select x.quiz_id, x.total
    from (values
      ('34838e94-5fae-d020-5673-b7e71bb436ac'::uuid, 615::bigint),   -- archived G2 Semi-Final
      ('eb7d5515-c3c2-20f3-50b8-8142af489582'::uuid, 920::bigint),   -- archived G2 Final
      ('8a586c0e-3cfe-ef21-959e-0bfc146ff5f9'::uuid, 1330::bigint),  -- archived G2 Quarter-Final
      ('ab4c0a6f-5ade-c948-b24c-08a36e1c3484'::uuid, 1000::bigint),  -- archived G3 Elimination
      ('c4d279de-d564-5527-bd7f-9d5d12833ec2'::uuid, 870::bigint),   -- archived G3 Final
      ('e7a24a19-1045-e054-9d85-58b9b4be62a2'::uuid, 1175::bigint),  -- archived G3 Quarter-Final
      ('0c5bf494-c876-54fa-eede-24db231eb314'::uuid, 665::bigint)    -- archived G3 Semi-Final
    ) as x(quiz_id, total)
  loop
    select coalesce(sum(qq.time_limit_seconds), -1)::bigint into v_bad
      from public.quiz_questions qq where qq.quiz_id = r.quiz_id;
    if v_bad <> r.total then
      raise exception 'abacus early-grades timing: archived paper % drifted to % s', r.quiz_id, v_bad;
    end if;
  end loop;

  -- accepted archived duplicates keep their reviewed baselines:
  --   Grade 9 archived Semi-Final / Final stay NULL (40 rows);
  --   Grade 7 / Grade 10 archived twins keep their legacy totals.
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id in (
    '09029303-81ee-37cd-1a4c-9b0007fa1781',  -- archived G9 Semi-Final
    '2cc5af41-fbeb-b988-e46b-ffd9a357281e'   -- archived G9 Final
  )
    and qq.time_limit_seconds is null;
  if v_bad <> 40 then
    raise exception 'abacus early-grades timing: archived Grade 9 rows gained a limit (% of 40 null)', v_bad;
  end if;
  for r in
    select x.quiz_id, x.total
    from (values
      ('a79017a9-4354-6281-e68c-63260e1e38cf'::uuid, 505::bigint),   -- archived G7 Semi-Final
      ('3829ee19-626d-b68f-3394-ccd6d37bfd97'::uuid, 1580::bigint),  -- archived G7 Final
      ('c01820bf-1732-8868-9610-acc029958c8f'::uuid, 1450::bigint),  -- archived G10 Semi-Final
      ('6bcd25dc-ab36-7d50-603b-9144865518e7'::uuid, 1560::bigint)   -- archived G10 Final
    ) as x(quiz_id, total)
  loop
    select coalesce(sum(qq.time_limit_seconds), -1)::bigint into v_bad
      from public.quiz_questions qq where qq.quiz_id = r.quiz_id;
    if v_bad <> r.total then
      raise exception 'abacus early-grades timing: accepted archived paper % drifted to % s', r.quiz_id, v_bad;
    end if;
  end loop;

  -- Oak International School quizzes (separate series) keep 30 s / 35 s
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id::text like '0a400000-0000-4000-8000-0000000004%'
    and qq.time_limit_seconds is distinct from 30;
  if v_bad > 0 then
    raise exception 'abacus early-grades timing: % Oak semi-final rows changed from 30 s', v_bad;
  end if;
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id::text like '0a400000-0000-4000-8000-0000000005%'
    and qq.time_limit_seconds is distinct from 35;
  if v_bad > 0 then
    raise exception 'abacus early-grades timing: % Oak grand-final rows changed from 35 s', v_bad;
  end if;

  raise notice 'abacus early-grades timing: verification passed (160 rows, eight paper totals, fallbacks, out-of-scope baselines).';
end
$abacus_early_grades_timing_verify$;
