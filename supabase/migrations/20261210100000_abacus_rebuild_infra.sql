-- ABACUS Mental Math Competition — question-quality rebuild, infrastructure.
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
-- The safe pattern is therefore: leave every published paper and every question
-- on it byte-for-byte, and give the phase a brand-new paper for future
-- sessions. No `questions`, `question_options`, `quiz_questions`, `exam_attempts`
-- or `exam_answers` row is updated or deleted by this file.
--
-- WHAT THIS FILE DOES
--   1. archives (never deletes) every Abacus paper that has NO attempts behind
--      it — its rows and questions stay in the database and stay readable;
--   2. creates one fresh, empty paper per phase slot with the same title,
--      settings, organization and class;
--   3. points the existing examination at the fresh paper — the examination row
--      keeps its id, duration, settings, invite, access link and status, so
--      admission rules and links are unchanged;
--   4. the single exception: the Grade 2 Elimination paper HAS historical
--      attempts (3 in progress, 2 submitted). Its examination is left exactly as
--      it is, and a NEW examination is created next to it for future candidates.
--      The 5 historical attempts therefore keep reading the original paper;
--   5. repoints the 25 `competition_phase_classes` slots at the new papers.
--
-- The Abacus events, phases, titles, durations, scoring and qualification rules
-- are untouched. Idempotent: deterministic ids plus `do nothing` guards.

do $abacus_infra$
declare
  v_events constant text[] := array[
    'ABACUS MENTAL MATH COMPETITION',
    'ABACUS MENTAL MATH COMPETITION — GRADE 9'
  ];
  r        record;
  v_paper  uuid;
  v_exam   uuid;
  v_slots  int;
  v_new    int := 0;
  v_moved  int := 0;
begin
  -- ── 1. Archive the papers that carry no history ───────────────────────────
  -- A paper with an attempt is never touched. `quizzes.status` gates admission
  -- through the examination, not through the attempt reader, so archiving the
  -- rest cannot break anything that is already in flight.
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

  -- ── 2–5. One fresh paper (and, where history exists, a fresh examination) ──
  for r in
    select pc.id as slot_id, pc.class_id, pc.quiz_id as old_paper, pc.exam_id as old_exam,
           p.phase_key, e.name as event_name
    from public.competition_phase_classes pc
    join public.competition_event_phases p on p.id = pc.phase_id
    join public.competition_events e on e.id = p.event_id
    where e.name = any (v_events)
    order by e.name, pc.class_id, p.sort
  loop
    v_paper := md5('evalora:abacus:rebuild:paper:' || r.slot_id)::uuid;

    insert into public.quizzes (
      id, organization_id, title, description, status, settings, created_by,
      created_at, updated_at, class_id
    )
    select v_paper, z.organization_id, z.title, z.description, 'published',
           z.settings, z.created_by, now(), now(), z.class_id
    from public.quizzes z
    where z.id = r.old_paper
    on conflict (id) do nothing;
    v_new := v_new + 1;

    if exists (
      select 1 from public.exam_attempts a where a.exam_id = r.old_exam
    ) then
      -- History exists: build a second examination beside the first one and
      -- leave the original untouched, attempts and all.
      v_exam := md5('evalora:abacus:rebuild:exam:' || r.slot_id)::uuid;
      insert into public.exams (
        id, organization_id, quiz_id, title, description, instructions,
        duration_minutes, starts_at, ends_at, status, settings, created_by,
        created_at, class_id, event_id, result_publication_mode
      )
      select v_exam, x.organization_id, v_paper, x.title, x.description,
             x.instructions, x.duration_minutes, x.starts_at, x.ends_at,
             x.status, x.settings, x.created_by, now(), x.class_id, x.event_id,
             x.result_publication_mode
      from public.exams x
      where x.id = r.old_exam
      on conflict (id) do nothing;

      update public.competition_phase_classes
         set exam_id = v_exam, quiz_id = v_paper
       where id = r.slot_id;
      v_moved := v_moved + 1;
    else
      -- No history: the examination keeps its identity and simply reads the
      -- new paper from now on.
      update public.exams set quiz_id = v_paper where id = r.old_exam;
      update public.competition_phase_classes
         set quiz_id = v_paper
       where id = r.slot_id;
    end if;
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

  raise notice 'abacus rebuild: % slots, % fresh papers, % new examinations (historical)',
    v_slots, v_new, v_moved;
end
$abacus_infra$;
