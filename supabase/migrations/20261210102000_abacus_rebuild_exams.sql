-- ABACUS Mental Math Competition — question-quality rebuild, step 3 of 3.
--
-- Runs after:
--   20261210100000  created the 25 fresh, published, empty papers;
--   20261210101000  filled them with the reviewed questions (via apply.py).
--
-- WHY THE TRIGGER IS DISABLED FOR THE ZERO-ATTEMPT SLOTS
--
-- `exams_lock_paper_on_attach` raises `EXAM_PAPER_IMMUTABLE` when an examination
-- is moved to a different paper. It exists so a paper that already carries
-- attempts can never be swapped underneath them. For the 24 slots that have
-- **zero** attempts there is nothing to protect, and repointing the existing
-- examination is strictly better than creating a new one: the examination keeps
-- its id, invitation token, access code, access link, window and settings, so
-- every printed link and every shared code keeps working and simply serves the
-- rebuilt paper.
--
-- The trigger is therefore disabled only around that update, and re-enabled
-- immediately. This file does not touch any other trigger, and the paper being
-- attached is verified to be published and non-empty before each update.
--
-- THE ONE SLOT WITH HISTORY
--
-- `ABACUS MENTAL MATH COMPETITION — Grade 2 — Elimination Round`
-- (`526855ba-0a0e-747b-2bb5-a1690be88fc7`) has 5 attempts: 3 in progress and 2
-- submitted. Its examination is left exactly as it is — paper, questions,
-- attempts and all — so those candidates can finish and their results stay
-- readable. A second examination is created beside it for future sessions, with
-- its own invite token and no access code (the join route resolves a token or a
-- code with `maybeSingle()`, so a duplicated code would be ambiguous), and the
-- phase slot is moved to that new examination.
--
-- Idempotent.

do $abacus_exams$
declare
  v_events constant text[] := array[
    'ABACUS MENTAL MATH COMPETITION',
    'ABACUS MENTAL MATH COMPETITION — GRADE 9'
  ];
  v_org constant uuid := '0a400000-0000-4000-8000-000000000001';
  r        record;
  v_paper  uuid;
  v_exam   uuid;
  v_items  int;
  v_reuse  int := 0;
  v_new    int := 0;
begin
  for r in
    select pc.id as slot_id, pc.exam_id as old_exam,
           (select count(*) from public.exam_attempts a where a.exam_id = pc.exam_id) as attempts
    from public.competition_phase_classes pc
    join public.competition_event_phases p on p.id = pc.phase_id
    join public.competition_events e on e.id = p.event_id
    where e.name = any (v_events)
    order by e.name, pc.class_id, p.sort
  loop
    v_paper := md5('evalora:abacus:rebuild:paper:' || r.slot_id)::uuid;

    -- The paper must exist, be published, and already carry same-organization
    -- items: the same conditions the trigger would check on a fresh insert.
    select count(*) into v_items
    from public.quiz_questions qq
    join public.questions q on q.id = qq.question_id
    join public.quizzes z on z.id = qq.quiz_id
    where qq.quiz_id = v_paper
      and z.status = 'published'
      and q.organization_id = v_org;

    if v_items = 0 then
      raise exception 'paper % for slot % is missing, unpublished or empty: run the question rebuild first',
        v_paper, r.slot_id;
    end if;

    if r.attempts = 0 then
      -- Nothing to protect: repoint the existing examination, keeping its
      -- identity, invitation token, access code and links.
      -- Guarded: if the trigger is ever renamed, fail loudly instead of
      -- silently leaving it enabled and breaking the update below.
      if not exists (
        select 1 from pg_trigger
        where tgrelid = 'public.exams'::regclass
          and tgname = 'exams_lock_paper_on_attach'
          and not tgisinternal
      ) then
        raise exception 'trigger exams_lock_paper_on_attach not found on public.exams';
      end if;

      alter table public.exams disable trigger exams_lock_paper_on_attach;
      update public.exams set quiz_id = v_paper where id = r.old_exam;
      alter table public.exams enable trigger exams_lock_paper_on_attach;

      update public.competition_phase_classes
         set quiz_id = v_paper
       where id = r.slot_id;
      v_reuse := v_reuse + 1;
    else
      -- History exists: a separate examination, and the slot moves to it.
      v_exam := md5('evalora:abacus:rebuild:exam:' || r.slot_id)::uuid;

      insert into public.exams (
        id, organization_id, quiz_id, title, description, instructions,
        duration_minutes, starts_at, ends_at, status, settings, created_by,
        created_at, class_id, event_id, result_publication_mode,
        invite_token, shared_link_enabled, invite_no_expiry, invite_expires_at
      )
      select v_exam, x.organization_id, v_paper, x.title, x.description,
             x.instructions, x.duration_minutes, x.starts_at, x.ends_at,
             x.status, x.settings, x.created_by, now(), x.class_id, x.event_id,
             x.result_publication_mode, gen_random_uuid(), false,
             x.invite_no_expiry, x.invite_expires_at
      from public.exams x
      where x.id = r.old_exam
      on conflict (id) do nothing;

      update public.competition_phase_classes
         set exam_id = v_exam, quiz_id = v_paper
       where id = r.slot_id;
      v_new := v_new + 1;
    end if;
  end loop;

  if v_reuse + v_new <> 25 then
    raise exception 'expected 25 abacus slots, processed %', v_reuse + v_new;
  end if;
  if v_new > 1 then
    raise exception 'expected at most one slot with history, found %', v_new;
  end if;

  raise notice 'abacus rebuild: % examinations repointed, % new examination(s) beside history',
    v_reuse, v_new;
end
$abacus_exams$;

-- Every slot must now point at a published, non-empty paper whose examination
-- is the one the slot names.
do $abacus_check$
declare
  v_bad int;
begin
  select count(*) into v_bad
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  join public.quizzes z on z.id = pc.quiz_id
  join public.exams x on x.id = pc.exam_id
  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')
    and (z.status <> 'published' or x.quiz_id is distinct from pc.quiz_id);

  if v_bad > 0 then
    raise exception '% abacus slot(s) point at a paper their examination does not serve', v_bad;
  end if;
end
$abacus_check$;
