-- ABACUS Mental Math Competition — question-quality rebuild, step 3 of 3.
--
-- Runs after:
--   20261210100000  created the 25 fresh, empty papers;
--   20261210101000  filled them with the reviewed questions.
--
-- `lock_exam_paper_on_attach` refuses to move an existing examination to a
-- different paper (`EXAM_PAPER_IMMUTABLE`), so the phase slots are given NEW
-- examinations rather than repointed ones. The old examinations are left exactly
-- as they are, with their invitations, access codes and attempts, so anything
-- already in flight keeps working and its history stays readable.
--
-- Each new examination copies the title, instructions, duration, window,
-- status, settings and publication mode of the examination it replaces, and
-- gets its own `invite_token`. It deliberately gets no `access_code`: the join
-- route resolves a token or a code with `maybeSingle()`, so a duplicated code
-- would make the lookup ambiguous. `access_link` is a generated column.
--
-- Idempotent: deterministic ids, `on conflict do nothing`, and the slot update is
-- a no-op once it already points at the new examination.

do $abacus_exams$
declare
  v_events constant text[] := array[
    'ABACUS MENTAL MATH COMPETITION',
    'ABACUS MENTAL MATH COMPETITION — GRADE 9'
  ];
  r       record;
  v_paper uuid;
  v_exam  uuid;
  v_new   int := 0;
  v_empty int;
begin
  for r in
    select pc.id as slot_id, pc.exam_id as old_exam
    from public.competition_phase_classes pc
    join public.competition_event_phases p on p.id = pc.phase_id
    join public.competition_events e on e.id = p.event_id
    where e.name = any (v_events)
    order by e.name, pc.class_id, p.sort
  loop
    v_paper := md5('evalora:abacus:rebuild:paper:' || r.slot_id)::uuid;
    v_exam  := md5('evalora:abacus:rebuild:exam:' || r.slot_id)::uuid;

    -- Guard: a new examination needs a published paper that already holds
    -- same-organization items, otherwise the trigger on `exams` rejects it.
    select count(*) into v_empty
    from public.quiz_questions qq
    join public.questions q on q.id = qq.question_id
    where qq.quiz_id = v_paper
      and q.organization_id = '0a400000-0000-4000-8000-000000000001';
    if v_empty = 0 then
      raise exception 'paper % for slot % has no items: run the question rebuild first',
        v_paper, r.slot_id;
    end if;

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
    v_new := v_new + 1;

    update public.competition_phase_classes
       set exam_id = v_exam, quiz_id = v_paper
     where id = r.slot_id;
  end loop;

  if v_new <> 25 then
    raise exception 'expected 25 abacus slots, processed %', v_new;
  end if;
end
$abacus_exams$;

-- The slots must now all point at a published paper that carries items.
do $abacus_check$
declare
  v_bad int;
begin
  select count(*) into v_bad
  from public.competition_phase_classes pc
  join public.competition_event_phases p on p.id = pc.phase_id
  join public.competition_events e on e.id = p.event_id
  left join public.quizzes z on z.id = pc.quiz_id
  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')
    and (z.id is null or z.status <> 'published');

  if v_bad > 0 then
    raise exception '% abacus slot(s) do not point at a published paper', v_bad;
  end if;
end
$abacus_check$;
