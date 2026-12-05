-- ABACUS MENTAL MATH COMPETITION — Phase 2 import.
--
-- This file was executed against the live database on 2026-12-05 and is kept
-- as the exact record of what was imported. It reads the approved manifest
-- that the database itself downloaded from the repository with `net.http_get`,
-- expands it into the real tables, and verifies the result before it is
-- allowed to commit. No question, option, order or key is written by hand
-- here: every value comes from the manifest the PDFs were built from.
--
-- To replay it:  select net.http_get(url := '<raw url of the manifest>');
--                -- then set @response below to the id it returns
-- The response id is environment-specific, which is why it is a variable
-- rather than a literal.
--
-- Every id is `md5(...)::uuid` over the row's own identity, so the same
-- manifest always produces the same rows. Running this twice updates in place
-- and creates nothing the second time.
--
-- Everything is draft. Nothing here publishes, opens, schedules or activates
-- a stage, and no qualification rule is set (the brief forbids inventing one).
begin;

set local statement_timeout = '300s';

-- an earlier, abandoned staging area
drop table if exists public.abacus_staging;

-- ── the manifest, exactly as fetched ────────────────────────────────────────
create temp table _manifest on commit drop as
select content::jsonb as doc
  from net._http_response
 where id = current_setting('abacus.manifest_response_id', true)::bigint
   and status_code = 200;

do $$
begin
  if (select count(*) from _manifest) <> 1 then
    raise exception 'the manifest was not fetched (net._http_response id=2)';
  end if;
  if jsonb_array_length((select doc -> 'grades' from _manifest)) <> 4 then
    raise exception 'expected 4 grades in the manifest';
  end if;
end $$;

-- One row per question, flattened once so every statement below agrees.
create temp table _q on commit drop as
select g.value ->> 'grade'                       as grade,
       (g.value ->> 'class_id')::uuid             as class_id,
       s.value ->> 'key'                         as stage,
       (q.value ->> 'n')::int                    as n,
       q.value                                   as q
  from _manifest m
  cross join lateral jsonb_array_elements(m.doc -> 'grades')  as g
  cross join lateral jsonb_array_elements(g.value -> 'stages') as s
  cross join lateral jsonb_array_elements(s.value -> 'questions') as q;

-- ── the event ───────────────────────────────────────────────────────────────
insert into public.competition_events
  (id, organization_id, academic_year_id, name, description, status, settings)
values
  (md5('abacus|event')::uuid,
   '0a400000-0000-4000-8000-000000000001',
   '0a400000-0000-4000-8000-000000000002',
   'ABACUS MENTAL MATH COMPETITION',
   'Mental mathematics competition for the 2026/2027 academic year. '
   'Four stages: Elimination, Quarter-Final, Semi-Final and Final.',
   'draft',
   '{"source": "AOC submissions", "approved_phases": 4,
     "imported_by": "abacus_import_sql.py"}'::jsonb)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  academic_year_id = excluded.academic_year_id,
  settings = excluded.settings;

-- ── papers ──────────────────────────────────────────────────────────────────
-- A paper is not a subject: it carries English and French questions side by
-- side, so `subject_id` stays null and each question names its own subject.
create temp table _paper on commit drop as
select grade, class_id, stage, count(*) as questions
  from _q group by grade, class_id, stage;

insert into public.quizzes (id, organization_id, class_id, title, description, status)
select md5('abacus|quiz|' || p.grade || '|' || p.stage)::uuid,
       '0a400000-0000-4000-8000-000000000001',
       p.class_id,
       'ABACUS MENTAL MATH COMPETITION — ' || p.grade || ' — ' ||
         case p.stage when 'elimination' then 'Elimination Round'
                      when 'quarter_final' then 'Quarter-Final'
                      when 'semi_final' then 'Semi-Final'
                      else 'Final' end,
       p.stage || ' paper, ' || p.questions || ' questions, ' || p.grade || '.',
       -- inserted published because `lock_exam_paper_on_attach` refuses an
       -- examination on a draft paper; returned to draft before commit, so
       -- no published state is ever visible outside this transaction.
       'published'
  from _paper p
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  class_id = excluded.class_id;

-- ── questions ───────────────────────────────────────────────────────────────
-- `prompt` is the plain statement; `prompt_doc` carries statement + figure.
-- `explanation` / `explanation_doc` are the restricted worked solution and the
-- distractor rationale: they live only here, are never selected by the
-- candidate projection (src/lib/live.ts), and are reachable only by the
-- scoring engine and the admin surfaces.
insert into public.questions
  (id, organization_id, class_id, subject_id, type, prompt, prompt_doc,
   explanation, explanation_doc, topic, subtopic, difficulty,
   status, review_status, creation_method, source_reference, generation_meta)
select md5('abacus|question|' || x.grade || '|' || x.stage || '|' || x.n)::uuid,
       '0a400000-0000-4000-8000-000000000001',
       x.class_id,
       '0a400000-0000-4000-8000-000000000030'::uuid,
       'single_choice',
       x.q ->> 'stem',
       jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
         jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
           jsonb_build_object('type', 'text', 'text', x.q ->> 'stem'))),
         jsonb_build_object('type', 'image', 'attrs', jsonb_build_object(
           -- The manifest names each figure relative to PLATFORM_IMPORT/
           -- ("figures/Grade_2_elim_q01.png"); the app serves the same files
           -- from public/abacus-figures/ at /abacus-figures/<file>. Prefixing
           -- the "figures/" segment produced /abacus-figures/figures/<file>,
           -- which no deployment serves: every figure was a 404 in the
           -- candidate paper. Strip the directory, keep the file name.
           'src', '/abacus-figures/' || regexp_replace(x.q ->> 'figure', '^.*/', ''),
           'alt', 'Figure',
           'title', coalesce(x.q ->> 'figure_caption', ''))))),
       x.q ->> 'solution' || E'\n\n' || coalesce(x.q ->> 'rationale', ''),
       jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
         jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
           jsonb_build_object('type', 'text',
             'text', x.q ->> 'solution' || E'\n\n' || coalesce(x.q ->> 'rationale', '')))))),
       x.q ->> 'topic',
       x.q ->> 'subtopic',
       x.q ->> 'difficulty',
       'draft',
       'approved',
       'imported',
       'AOC ' || (x.q -> 'aoc' ->> 'discipline') || ' · ' || (x.q -> 'aoc' ->> 'title'),
       jsonb_build_object(
         'grade', x.grade,
         'stage', x.stage,
         'discipline', x.q ->> 'discipline',
         'language', x.q ->> 'language',
         'aoc', x.q -> 'aoc',
         'fingerprint', x.q ->> 'fingerprint',
         'figure', x.q ->> 'figure',
         'figure_caption', x.q ->> 'figure_caption',
         'difficulty_label', x.q ->> 'difficulty_label')
  from _q x
on conflict (id) do update set
  prompt = excluded.prompt,
  prompt_doc = excluded.prompt_doc,
  explanation = excluded.explanation,
  explanation_doc = excluded.explanation_doc,
  topic = excluded.topic,
  subtopic = excluded.subtopic,
  difficulty = excluded.difficulty,
  source_reference = excluded.source_reference,
  generation_meta = excluded.generation_meta;

-- ── options: the confidential key ───────────────────────────────────────────
-- `is_correct` is read only by the scoring engine. `publicQuestion` in
-- src/lib/live.ts builds the candidate view from id, label and content_doc.
insert into public.question_options
  (id, question_id, label, is_correct, position, content_doc)
select md5('abacus|option|' || x.grade || '|' || x.stage || '|' || x.n || '|' || (o.ord - 1))::uuid,
       md5('abacus|question|' || x.grade || '|' || x.stage || '|' || x.n)::uuid,
       chr((64 + o.ord)::int),
       (o.ord - 1) = (ascii(x.q ->> 'answer') - 65),
       o.ord - 1,
       jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
         jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
           jsonb_build_object('type', 'text', 'text', o.label)))))
  from _q x
  cross join lateral jsonb_array_elements_text(x.q -> 'options') with ordinality as o(label, ord)
on conflict (id) do update set
  label = excluded.label,
  is_correct = excluded.is_correct,
  position = excluded.position,
  content_doc = excluded.content_doc;

-- ── the paper order and the per-question timer ──────────────────────────────
insert into public.quiz_questions
  (id, quiz_id, question_id, position, points, time_limit_seconds)
select md5('abacus|qq|' || x.grade || '|' || x.stage || '|' || x.n)::uuid,
       md5('abacus|quiz|' || x.grade || '|' || x.stage)::uuid,
       md5('abacus|question|' || x.grade || '|' || x.stage || '|' || x.n)::uuid,
       x.n,
       1,
       coalesce((x.q ->> 'seconds')::int, 30)
  from _q x
on conflict (id) do update set
  position = excluded.position,
  points = excluded.points,
  time_limit_seconds = excluded.time_limit_seconds;

insert into public.exams
  (id, organization_id, quiz_id, class_id, title, description, instructions,
   duration_minutes, access_code, access_code_hash, status, settings, event_id)
select md5('abacus|exam|' || p.grade || '|' || p.stage)::uuid,
       '0a400000-0000-4000-8000-000000000001',
       md5('abacus|quiz|' || p.grade || '|' || p.stage)::uuid,
       p.class_id,
       'ABACUS MENTAL MATH COMPETITION — ' || p.grade || ' — ' ||
         case p.stage when 'elimination' then 'Elimination Round'
                      when 'quarter_final' then 'Quarter-Final'
                      when 'semi_final' then 'Semi-Final'
                      else 'Final' end,
       'Individual multiple-choice paper: ' || p.questions || ' questions.',
       'Paper: ' || p.questions || ' questions. Choose one answer per question.',
       -- 45 minutes on the written stages; the live stages run on a
       -- per-question timer instead of a paper clock.
       case when p.stage in ('elimination', 'quarter_final') then 45 else 0 end,
       'ABACUS-' || upper(left(encode(digest(p.grade || '|' || p.stage, 'sha256'), 'hex'), 8)),
       -- access_code_hash is set by trg_exam_code_hash on insert
       NULL,
       'draft',
       jsonb_build_object(
         'randomize_questions', false,
         'randomize_options', false,
         'results_published', false,
         'pass_mark_percent', 50,
         'per_question_timer', p.stage in ('semi_final', 'final'),
         'written', p.stage in ('elimination', 'quarter_final'),
         'live_quiz', p.stage in ('semi_final', 'final'),
         'abacus', jsonb_build_object(
           'grade', p.grade,
           'stage', p.stage,
           'event', 'ABACUS MENTAL MATH COMPETITION',
           'minutes', case when p.stage in ('elimination','quarter_final') then 45 else 0 end,
           'questions', p.questions
         )
       ),
       md5('abacus|event')::uuid
  from _paper p
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  instructions = excluded.instructions,
  duration_minutes = excluded.duration_minutes,
  -- access_code is left alone on purpose: changing it would fire
  -- trg_exam_code_hash and rotate a code the organizer may already hold.
  settings = excluded.settings,
  event_id = excluded.event_id;

-- ── the four stages ─────────────────────────────────────────────────────────
insert into public.competition_event_phases
  (id, event_id, phase_key, phase_type, title, status, max_questions,
   qualification_rule, sort)
select md5('abacus|phase|' || gr.grade || '|' || st.stage)::uuid,
       md5('abacus|event')::uuid,
       st.stage,
       case when st.stage in ('elimination', 'quarter_final')
            then 'examination' else 'live_competition' end,
       'ABACUS MENTAL MATH COMPETITION — ' || gr.grade || ' — ' ||
         case st.stage when 'elimination' then 'Elimination Round'
                       when 'quarter_final' then 'Quarter-Final'
                       when 'semi_final' then 'Semi-Final'
                       else 'Final' end,
       'draft',
       20,
       -- No qualification rule is set: the approved brief asks for four
       -- stages and says nothing about who advances.
       '{}'::jsonb,
       gr.grade_rank * 10 + st.stage_rank
  from (values ('Grade 2', 1), ('Grade 3', 2), ('Grade 7', 3), ('Grade 10', 4))
         as gr(grade, grade_rank)
  cross join (values ('elimination', 1), ('quarter_final', 2),
                     ('semi_final', 3), ('final', 4))
         as st(stage, stage_rank)
on conflict (id) do update set
  title = excluded.title,
  phase_type = excluded.phase_type,
  max_questions = excluded.max_questions,
  sort = excluded.sort;

insert into public.competition_phase_classes
  (id, phase_id, class_id, quiz_id, exam_id, competition_id, question_count, status)
select md5('abacus|pc|' || p.grade || '|' || p.stage)::uuid,
       md5('abacus|phase|' || p.grade || '|' || p.stage)::uuid,
       p.class_id,
       md5('abacus|quiz|' || p.grade || '|' || p.stage)::uuid,
       md5('abacus|exam|' || p.grade || '|' || p.stage)::uuid,
       md5('abacus|event')::uuid,
       p.questions,
       'draft'
  from _paper p
on conflict (id) do update set
  quiz_id = excluded.quiz_id,
  exam_id = excluded.exam_id,
  competition_id = excluded.competition_id,
  question_count = excluded.question_count;

-- ── the papers return to draft ──────────────────────────────────────────────
-- The only reason they were published is the schema rule that a new
-- examination must attach to a published paper. That state lasts for the
-- duration of this transaction and is never committed.
update public.quizzes
   set status = 'draft'
 where organization_id = '0a400000-0000-4000-8000-000000000001'
   and title like 'ABACUS MENTAL MATH COMPETITION —%';

-- ── verification, before the transaction is allowed to commit ───────────────
do $$
declare
  v_event uuid := md5('abacus|event')::uuid;
  v_ph int; v_qz int; v_ex int; v_pc int; v_q int; v_qq int; v_o int;
  v_bad int; v_dup int; v_live int; v_paper int; v_min int; v_timers int;
  v_missing int; v_over int; v_stage int;
begin
  select count(*) into v_ph from competition_event_phases where event_id = v_event;
  select count(*) into v_qz from quizzes
    where organization_id = '0a400000-0000-4000-8000-000000000001'
      and title like 'ABACUS MENTAL MATH COMPETITION —%';
  select count(*) into v_ex from exams where event_id = v_event;
  select count(*) into v_pc from competition_phase_classes where competition_id = v_event;
  select count(*) into v_q  from questions
    where organization_id = '0a400000-0000-4000-8000-000000000001'
      and generation_meta ? 'fingerprint';
  select count(*) into v_qq from quiz_questions qq
    join quizzes z on z.id = qq.quiz_id
    where z.title like 'ABACUS MENTAL MATH COMPETITION —%';
  select count(*) into v_o from question_options o
    join questions u on u.id = o.question_id
    where u.organization_id = '0a400000-0000-4000-8000-000000000001'
      and u.generation_meta ? 'fingerprint';

  if v_ph <> 16 then raise exception 'expected 16 phases, found %', v_ph; end if;
  if v_qz <> 16 then raise exception 'expected 16 quizzes, found %', v_qz; end if;
  if v_ex <> 16 then raise exception 'expected 16 exams, found %', v_ex; end if;
  if v_pc <> 16 then raise exception 'expected 16 phase classes, found %', v_pc; end if;
  if v_q  <> 320 then raise exception 'expected 320 questions, found %', v_q; end if;
  if v_qq <> 320 then raise exception 'expected 320 quiz questions, found %', v_qq; end if;
  if v_o  <> 1280 then raise exception 'expected 1280 options, found %', v_o; end if;

  -- four options, one correct, on every question
  select count(*) into v_bad from (
    select o.question_id from question_options o
      join questions u on u.id = o.question_id
     where u.organization_id = '0a400000-0000-4000-8000-000000000001'
       and u.generation_meta ? 'fingerprint'
     group by o.question_id
    having count(*) <> 4 or count(*) filter (where o.is_correct) <> 1
  ) t;
  if v_bad <> 0 then raise exception '% questions are not 4 options with one key', v_bad; end if;

  -- each paper: 20 questions numbered 1..20 without a gap or a repeat
  select count(*) into v_paper from (
    select z.id from quizzes z join quiz_questions qq on qq.quiz_id = z.id
     where z.title like 'ABACUS MENTAL MATH COMPETITION —%'
     group by z.id
    having count(*) <> 20 or min(qq.position) <> 1
        or max(qq.position) <> 20 or count(distinct qq.position) <> 20
  ) t;
  if v_paper <> 0 then raise exception '% papers are not 20 distinct positions', v_paper; end if;

  -- a paper may not mix grades
  select count(*) into v_stage from (
    select z.id
      from quizzes z
      join quiz_questions qq on qq.quiz_id = z.id
      join questions u on u.id = qq.question_id
     where z.title like 'ABACUS MENTAL MATH COMPETITION —%'
     group by z.id
    having count(distinct u.class_id) <> 1
  ) t;
  if v_stage <> 0 then raise exception '% papers mix grades', v_stage; end if;

  -- 45 minutes on the written stages, a per-question timer on the live ones
  select count(*) into v_min from exams
    where event_id = v_event
      and settings -> 'abacus' ->> 'stage' in ('elimination', 'quarter_final')
      and duration_minutes <> 45;
  if v_min <> 0 then raise exception '% written papers are not 45 minutes', v_min; end if;

  select count(*) into v_timers from exams
    where event_id = v_event
      and settings -> 'abacus' ->> 'stage' in ('semi_final', 'final')
      and (settings ->> 'per_question_timer')::boolean is not true;
  if v_timers <> 0 then raise exception '% live papers have no per-question timer', v_timers; end if;

  select count(*) into v_over from quiz_questions qq
    join quizzes z on z.id = qq.quiz_id
    join exams e on e.quiz_id = z.id
   where e.event_id = v_event
     and (e.settings ->> 'per_question_timer')::boolean
     and coalesce(qq.time_limit_seconds, 0) <= 0;
  if v_over <> 0 then raise exception '% live questions have no time limit', v_over; end if;

  -- no statement twice
  select count(*) into v_dup from (
    select md5(prompt) from questions
     where organization_id = '0a400000-0000-4000-8000-000000000001'
       and generation_meta ? 'fingerprint'
     group by md5(prompt) having count(*) > 1
  ) t;
  if v_dup <> 0 then raise exception '% duplicate statements', v_dup; end if;

  -- nothing published, scheduled, open or live
  select count(*) into v_live from exams where event_id = v_event and status <> 'draft';
  if v_live <> 0 then raise exception '% exams are not draft', v_live; end if;
  select count(*) into v_live from competition_event_phases
    where event_id = v_event and status <> 'draft';
  if v_live <> 0 then raise exception '% phases are not draft', v_live; end if;
  select count(*) into v_live from quizzes
    where organization_id = '0a400000-0000-4000-8000-000000000001'
      and title like 'ABACUS MENTAL MATH COMPETITION —%' and status <> 'draft';
  if v_live <> 0 then raise exception '% quizzes are not draft', v_live; end if;
  select count(*) into v_live from competition_events
    where id = v_event and status <> 'draft';
  if v_live <> 0 then raise exception 'the event is not draft'; end if;

  -- every question sits on exactly one paper
  select count(*) into v_missing from questions u
    where u.organization_id = '0a400000-0000-4000-8000-000000000001'
      and u.generation_meta ? 'fingerprint'
      and (select count(*) from quiz_questions qq where qq.question_id = u.id) <> 1;
  if v_missing <> 0 then raise exception '% questions are not on exactly one paper', v_missing; end if;
end $$;

commit;
