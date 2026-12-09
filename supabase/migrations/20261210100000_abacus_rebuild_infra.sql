-- ABACUS Mental Math Competition — question-quality rebuild, step 1 of 3.
--
-- WHY A NEW PAPER AND NOT AN EDIT
--
-- A submitted attempt does not store its own copy of the paper: `exam_attempts`
-- keeps a `question_order` of `quiz_questions.id`, and the results screen, the
-- marking screen, the state route and the PDF paper all re-read the live
-- `questions`, `question_options` and `quiz_questions` rows behind that order
-- (`src/lib/live.ts#loadQuizQuestions`, `src/lib/exam.ts#attemptRows`). Editing a
-- question in place therefore rewrites what a past candidate sees, and deleting
-- a `quiz_questions` row makes `attemptRows` throw
-- "Examination paper no longer matches the attempt." for every historical attempt
-- of that paper.
--
-- WHY THREE FILES
--
-- The database enforces two rules that fix the order of operations:
--   * `lock_exam_paper_on_attach` raises `EXAM_PAPER_IMMUTABLE` when an
--     examination is moved to a different paper after creation, so an
--     examination can never be repointed — a new one has to be created;
--   * the same trigger raises `EXAM_PAPER_CONTENT_INVALID` when a new
--     examination is attached to an empty paper, so the questions must be in
--     place before the examination exists.
--
-- The rebuild therefore runs as:
--   20261210100000 (this file)  create the 25 fresh, empty papers;
--   20261210101000              fill each paper with its reviewed questions;
--   20261210102000              create one new examination per paper and point
--                               the competition slots at paper + examination.
--
-- WHAT THIS FILE DOES
--   1. archives (never deletes) every Abacus paper that has NO attempts behind
--      it — its rows and questions stay in the database and stay readable, so an
--      old examination that is kept for the record still resolves;
--   2. creates one fresh paper per phase slot, copying the title, description,
--      settings, organization and class of the paper that slot used to hold, at
--      a deterministic id derived from the slot.
--
-- No `questions`, `question_options`, `quiz_questions`, `exams`, `exam_attempts`
-- or `exam_answers` row is touched here. Idempotent.

do $abacus_infra$
declare
  v_events constant text[] := array[
    'ABACUS MENTAL MATH COMPETITION',
    'ABACUS MENTAL MATH COMPETITION — GRADE 9'
  ];
  r       record;
  v_slots int;
  v_new   int := 0;
begin
  -- ── 1. Archive the papers that carry no history ───────────────────────────
  update public.quizzes z
     set status = 'archived', updated_at = now()
   where z.status <> 'archived'
     and z.id in (
       select pc.quiz_id
       from public.competition_phase_classes pc
       join public.competition_event_phases p on p.id = pc.phase_id
       join public.competition_events e on e.id = p.event_id
       where e.name = any (v_events)
     )
     and not exists (
       select 1
       from public.exams x
       join public.exam_attempts a on a.exam_id = x.id
       where x.quiz_id = z.id
     );

  -- ── 2. One fresh paper per slot, same title, settings, class and org ──────
  for r in
    select pc.id as slot_id, pc.quiz_id as old_paper
    from public.competition_phase_classes pc
    join public.competition_event_phases p on p.id = pc.phase_id
    join public.competition_events e on e.id = p.event_id
    where e.name = any (v_events)
    order by e.name, pc.class_id, p.sort
  loop
    insert into public.quizzes (
      id, organization_id, title, description, status, settings, created_by,
      created_at, updated_at, class_id
    )
    select md5('evalora:abacus:rebuild:paper:' || r.slot_id)::uuid,
           z.organization_id, z.title, z.description, 'published',
           z.settings, z.created_by, now(), now(), z.class_id
    from public.quizzes z
    where z.id = r.old_paper
    on conflict (id) do nothing;
    v_new := v_new + 1;
  end loop;

  select count(*) into v_slots
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  where e.name = any (v_events);

  if v_slots <> 25 then
    raise exception 'expected 25 abacus phase slots, found %', v_slots;
  end if;
  if v_new < 25 then
    raise exception 'expected at least 25 fresh papers, created %', v_new;
  end if;
end
$abacus_infra$;
