-- ABACUS Mental Math Competition — per-question live timings for the six
-- Semi-Final / Final live phases (Grades 7, 9, 10).
--
-- SCOPE: exactly the six published phase papers of the ABACUS event
-- (competition phases of type `live_competition`). Elimination,
-- Quarter-Final, Tie-Breaker, every other grade, the archived duplicate
-- papers and the separate Oak International School quizzes are untouched.
--
-- WHAT THIS WRITES (data only — no schema, no application code, no content):
--   1. `quiz_questions.time_limit_seconds` for all 120 in-scope questions,
--      each in {60, 120, 180, 240, 300} (1–5 minutes), assigned per question
--      by mathematical workload: number of steps, calculation load,
--      conceptual depth, notation / figure reading. 180 s (3 minutes) is the
--      reference duration. No question text, option, answer, explanation,
--      figure, AOC, language or ordering is modified.
--   2. The six papers' quiz-level fallback `settings.time_per_question_seconds`
--      set to 180 (the reference). The fallback is only consulted for a
--      question whose own limit is NULL — i.e. questions added later.
--   3. The two Grade 9 phase exams' metadata flags `live_quiz` and
--      `per_question_timer` set to true, matching the Grade 7 / Grade 10
--      phase exams. These flags are informational (no runtime reader today).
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
-- IDEMPOTENT: re-running changes nothing. The final verification block raises
-- if any in-scope row is missing or out of the allowed set, if a paper total
-- drifts, or if an out-of-scope paper's baseline changed.
--
-- DURATIONS (seconds) BY PAPER — positions 0..19:
--   Grade 7 — Semi-Final  (a6b20d4c…): 8×60 + 8×120 + 4×180               = 2160 s
--   Grade 7 — Final       (d05eab85…): 6×60 + 10×120 + 4×180              = 2280 s
--   Grade 9 — Semi-Final  (1e243dbc…): 4×60 + 5×120 + 9×180 + 2×240       = 2940 s
--   Grade 9 — Final       (c0bf6195…): 2×60 + 8×120 + 10×180              = 2880 s
--   Grade 10 — Semi-Final (7ed22a34…): 8×120 + 10×180 + 2×240             = 3240 s
--   Grade 10 — Final      (c761d454…): 3×60 + 5×120 + 9×180 + 2×240 + 1×300 = 3180 s
--
-- ── 1. Per-question durations (120 rows) ──────────────────────────────
update public.quiz_questions qq
set time_limit_seconds = v.seconds
from (values
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 0, 120),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 1, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 2, 180),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 3, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 4, 180),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 5, 180),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 6, 120),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 7, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 8, 180),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 9, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 10, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 11, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 12, 120),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 13, 120),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 14, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 15, 120),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 16, 120),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 17, 60),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 18, 120),
  ('a6b20d4c-0d84-8a26-7002-3d8dda59e85d'::uuid, 19, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 0, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 1, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 2, 180),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 3, 60),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 4, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 5, 60),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 6, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 7, 180),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 8, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 9, 60),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 10, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 11, 180),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 12, 60),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 13, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 14, 60),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 15, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 16, 120),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 17, 180),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 18, 60),
  ('d05eab85-a841-c6a7-dc30-855015a19498'::uuid, 19, 120),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 0, 120),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 1, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 2, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 3, 120),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 4, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 5, 120),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 6, 60),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 7, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 8, 120),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 9, 120),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 10, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 11, 60),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 12, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 13, 240),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 14, 60),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 15, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 16, 180),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 17, 240),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 18, 60),
  ('1e243dbc-f261-9fbb-4fd1-8b8a45604a70'::uuid, 19, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 0, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 1, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 2, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 3, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 4, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 5, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 6, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 7, 60),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 8, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 9, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 10, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 11, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 12, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 13, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 14, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 15, 60),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 16, 180),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 17, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 18, 120),
  ('c0bf6195-c08d-e029-5d2b-d52d9527cf64'::uuid, 19, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 0, 120),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 1, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 2, 120),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 3, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 4, 120),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 5, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 6, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 7, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 8, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 9, 120),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 10, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 11, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 12, 120),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 13, 240),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 14, 240),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 15, 120),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 16, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 17, 180),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 18, 120),
  ('7ed22a34-5d01-a188-a0ad-1f9ea120e4e6'::uuid, 19, 120),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 0, 240),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 1, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 2, 120),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 3, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 4, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 5, 120),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 6, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 7, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 8, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 9, 120),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 10, 300),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 11, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 12, 180),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 13, 120),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 14, 60),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 15, 120),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 16, 60),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 17, 240),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 18, 60),
  ('c761d454-8635-32af-1ac6-5d437bb5c33a'::uuid, 19, 180)
) as v(quiz_id, position, seconds)
where qq.quiz_id = v.quiz_id
  and qq.position = v.position
  and qq.time_limit_seconds is distinct from v.seconds;

-- ── 2. Quiz-level fallback (reference duration for future questions) ──
update public.quizzes q
set settings = jsonb_set(q.settings, '{time_per_question_seconds}', '180'::jsonb, true),
    updated_at = now()
where q.id in (
  'a6b20d4c-0d84-8a26-7002-3d8dda59e85d',
  'd05eab85-a841-c6a7-dc30-855015a19498',
  '1e243dbc-f261-9fbb-4fd1-8b8a45604a70',
  'c0bf6195-c08d-e029-5d2b-d52d9527cf64',
  '7ed22a34-5d01-a188-a0ad-1f9ea120e4e6',
  'c761d454-8635-32af-1ac6-5d437bb5c33a'
)
  and q.settings->>'time_per_question_seconds' is distinct from '180';

-- ── 3. Grade 9 phase exams: align live-quiz metadata with Grades 7/10 ─
update public.exams e
set settings = e.settings
  || jsonb_build_object('live_quiz', 'true'::jsonb, 'per_question_timer', 'true'::jsonb),
    updated_at = now()
where e.id in ('3e6ccaf3-b41a-fad2-625c-8499353fcccf', '801bb5e8-cc3f-0c6b-085b-41f725e15a4c')
  and (e.settings->>'live_quiz' is distinct from 'true'
    or e.settings->>'per_question_timer' is distinct from 'true');

-- ── 4. Verification ───────────────────────────────────────────────────
do $abacus_live_timing_verify$
declare
  v_total int;
  v_bad int;
  v_expected constant jsonb := '{
    "a6b20d4c-0d84-8a26-7002-3d8dda59e85d": 2160,
    "d05eab85-a841-c6a7-dc30-855015a19498": 2280,
    "1e243dbc-f261-9fbb-4fd1-8b8a45604a70": 2940,
    "c0bf6195-c08d-e029-5d2b-d52d9527cf64": 2880,
    "7ed22a34-5d01-a188-a0ad-1f9ea120e4e6": 3240,
    "c761d454-8635-32af-1ac6-5d437bb5c33a": 3180
  }'::jsonb;
  r record;
begin
  -- exactly 120 in-scope rows, every duration present and allowed
  select count(*),
         count(*) filter (where qq.time_limit_seconds is null
                           or qq.time_limit_seconds not in (60, 120, 180, 240, 300))
    into v_total, v_bad
  from public.quiz_questions qq
  where qq.quiz_id in (
  'a6b20d4c-0d84-8a26-7002-3d8dda59e85d',
  'd05eab85-a841-c6a7-dc30-855015a19498',
  '1e243dbc-f261-9fbb-4fd1-8b8a45604a70',
  'c0bf6195-c08d-e029-5d2b-d52d9527cf64',
  '7ed22a34-5d01-a188-a0ad-1f9ea120e4e6',
  'c761d454-8635-32af-1ac6-5d437bb5c33a'
  );
  if v_total <> 120 then
    raise exception 'abacus live timing: expected 120 in-scope rows, found %', v_total;
  end if;
  if v_bad > 0 then
    raise exception 'abacus live timing: % rows missing or outside {60,120,180,240,300}', v_bad;
  end if;

  -- per-paper totals pin each paper's duration distribution
  for r in
    select qq.quiz_id, sum(qq.time_limit_seconds)::bigint as got, count(*) as n
      from public.quiz_questions qq
     where qq.quiz_id in (
  'a6b20d4c-0d84-8a26-7002-3d8dda59e85d',
  'd05eab85-a841-c6a7-dc30-855015a19498',
  '1e243dbc-f261-9fbb-4fd1-8b8a45604a70',
  'c0bf6195-c08d-e029-5d2b-d52d9527cf64',
  '7ed22a34-5d01-a188-a0ad-1f9ea120e4e6',
  'c761d454-8635-32af-1ac6-5d437bb5c33a'
     )
     group by qq.quiz_id
  loop
    if r.n <> 20 then
      raise exception 'abacus live timing: paper % has % questions, expected 20', r.quiz_id, r.n;
    end if;
    if r.got is distinct from (v_expected->>r.quiz_id)::bigint then
      raise exception 'abacus live timing: paper % totals % s, expected % s',
        r.quiz_id, r.got, v_expected->>r.quiz_id;
    end if;
  end loop;

  -- quiz-level fallbacks now carry the reference duration
  select count(*) into v_bad
  from public.quizzes q
  where q.id in (
  'a6b20d4c-0d84-8a26-7002-3d8dda59e85d',
  'd05eab85-a841-c6a7-dc30-855015a19498',
  '1e243dbc-f261-9fbb-4fd1-8b8a45604a70',
  'c0bf6195-c08d-e029-5d2b-d52d9527cf64',
  '7ed22a34-5d01-a188-a0ad-1f9ea120e4e6',
  'c761d454-8635-32af-1ac6-5d437bb5c33a'
  )
    and q.settings->>'time_per_question_seconds' is distinct from '180';
  if v_bad > 0 then
    raise exception 'abacus live timing: % papers missing the 180 s fallback', v_bad;
  end if;

  -- Grade 9 phase exams aligned with Grades 7/10
  select count(*) into v_bad
  from public.exams e
  where e.id in ('3e6ccaf3-b41a-fad2-625c-8499353fcccf', '801bb5e8-cc3f-0c6b-085b-41f725e15a4c')
    and (e.settings->>'live_quiz' is distinct from 'true'
      or e.settings->>'per_question_timer' is distinct from 'true');
  if v_bad > 0 then
    raise exception 'abacus live timing: % Grade 9 exams not aligned', v_bad;
  end if;

  -- out-of-scope baselines: conventional Grade 10 papers keep NO live limits
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id in (
    'fd8540b7-3db9-baec-5890-464a4ca8b953',  -- G10 Elimination
    '3f0a5f0e-73e8-8f96-32c1-b29853be268d',  -- G10 Quarter-Final
    '6c79a0b8-9710-3e9d-2921-32eee6203fca',  -- G10 Tie-Breaker
    '09029303-81ee-37cd-1a4c-9b0007fa1781',  -- archived G9 Semi-Final
    '2cc5af41-fbeb-b988-e46b-ffd9a357281e'   -- archived G9 Final
  )
    and qq.time_limit_seconds is not null;
  if v_bad > 0 then
    raise exception 'abacus live timing: % out-of-scope rows gained a limit', v_bad;
  end if;

  -- archived Grade 7 / Grade 10 duplicates keep their legacy limits untouched
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id in (
    'a79017a9-4354-6281-e68c-63260e1e38cf',  -- archived G7 Semi-Final
    '3829ee19-626d-b68f-3394-ccd6d37bfd97',  -- archived G7 Final
    'c01820bf-1732-8868-9610-acc029958c8f',  -- archived G10 Semi-Final
    '6bcd25dc-ab36-7d50-603b-9144865518e7'   -- archived G10 Final
  )
    and qq.time_limit_seconds is null;
  if v_bad > 0 then
    raise exception 'abacus live timing: % archived legacy rows lost their limits', v_bad;
  end if;

  -- Oak International School quizzes (separate series) keep 30 s / 35 s
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id::text like '0a400000-0000-4000-8000-0000000004%'
    and qq.time_limit_seconds is distinct from 30;
  if v_bad > 0 then
    raise exception 'abacus live timing: % Oak semi-final rows changed from 30 s', v_bad;
  end if;
  select count(*) into v_bad
  from public.quiz_questions qq
  where qq.quiz_id::text like '0a400000-0000-4000-8000-0000000005%'
    and qq.time_limit_seconds is distinct from 35;
  if v_bad > 0 then
    raise exception 'abacus live timing: % Oak grand-final rows changed from 35 s', v_bad;
  end if;

  raise notice 'abacus live timing: verification passed (120 rows, six paper totals, fallbacks, exam flags, out-of-scope baselines).';
end
$abacus_live_timing_verify$;
