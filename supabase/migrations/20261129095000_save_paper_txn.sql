-- save_paper_txn — atomic paper (quiz) save.
--
-- Why: saving a paper used to be six separate round-trips from the app —
-- quiz upsert, membership read, membership upsert, membership delete,
-- assessment updates, section updates. Any failure in between left a paper
-- half-written (settings saved but questions stale, membership applied but
-- assessment rejected) with no rollback, and the client had to guess which
-- parts had landed. This function performs every write of one paper save in
-- a single transaction, so the paper is always either fully saved or not at
-- all — and it never deletes attempts, answers, scores or results.
--
-- Authorization: the function re-asks the platform's own permission resolver
-- (quizzes.create / quizzes.edit) under the ACTING HUMAN's identity and
-- refuses to run under any other. `auth.uid()` must equal p_actor_id (the
-- browser path and the external-agent path both authenticate as the owner,
-- never as a service). Validation that is cheaper and clearer in TypeScript
-- (zod payload shape, assessment snapshot validation against the live
-- reference library, plan-limit pre-checks, friendly messages) stays in
-- src/lib/services/paperAuthoring.ts; this function is the authoritative
-- tenant, identity, uniqueness and existence check, and the single atomic
-- write path.
--
-- Attempt-safety: every quiz_questions write fires the existing
-- guard_assessment_source_mutation trigger. On a paper that an attempt or a
-- live session already uses, changed content is rejected with 55000 and the
-- whole call rolls back — including the quiz settings update. Saving
-- settings alone never touches content, so it stays possible on locked
-- papers.
--
-- Behaviour notes:
--   * Idempotent: identical inputs produce identical writes.
--   * Upsert on (quiz_id, question_id); positions are rewritten from
--     p_desired_question_ids order.
--   * Members not in p_desired_question_ids are removed (paper removal, not
--     question deletion).
--   * assessment_updates entries: {"question_id": uuid, "assessment": jsonb|null};
--     JSON null clears the mapping (SQL NULL column).
--   * section_updates entries: {"question_id": uuid, "section": text|null};
--     empty/whitespace clears the assignment (NULL).

create or replace function public.save_paper_txn(
  p_organization_id uuid,
  p_actor_id uuid,
  p_quiz_id uuid,
  p_quiz jsonb,
  p_membership_unchanged boolean,
  p_desired_question_ids uuid[],
  p_assessment_updates jsonb,
  p_section_updates jsonb
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_permission text;
  v_count integer;
  v_element jsonb;
  v_question_id uuid;
begin
  -- Identity: the function never runs on behalf of anyone but the caller.
  if auth.uid() is distinct from p_actor_id and not public.is_super_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Permission: identical question the app asks, re-asked authoritatively.
  v_permission := case when p_quiz_id is null then 'quizzes.create' else 'quizzes.edit' end;
  if not public.access_has_permission(p_actor_id, p_organization_id, v_permission) then
    raise exception 'forbidden' using errcode = '42501', detail = 'paper_permission';
  end if;

  if p_quiz_id is not null then
    update public.quizzes
       set title       = left(coalesce(p_quiz ->> 'title', ''), 160),
           description = nullif(p_quiz ->> 'description', ''),
           status      = p_quiz ->> 'status',
           settings    = case when p_quiz ? 'settings' then p_quiz -> 'settings' else settings end,
           updated_at  = now()
     where id = p_quiz_id
       and organization_id = p_organization_id
    returning id into v_id;
    if not found then
      raise exception 'paper_not_found' using errcode = 'P0002';
    end if;
  else
    insert into public.quizzes (organization_id, title, description, status, settings, created_by, updated_at)
    values (
      p_organization_id,
      left(coalesce(p_quiz ->> 'title', ''), 160),
      nullif(p_quiz ->> 'description', ''),
      p_quiz ->> 'status',
      coalesce(p_quiz -> 'settings', '{}'::jsonb),
      p_actor_id,
      now()
    )
    returning id into v_id;
  end if;

  if not coalesce(p_membership_unchanged, false) then
    p_desired_question_ids := coalesce(p_desired_question_ids, '{}'::uuid[]);
    if (select count(distinct qid) from unnest(p_desired_question_ids) as qid)
       <> coalesce(cardinality(p_desired_question_ids), 0) then
      raise exception 'duplicate_question' using errcode = 'P0001';
    end if;
    if cardinality(p_desired_question_ids) > 0 then
      select count(*) into v_count
        from public.questions
       where organization_id = p_organization_id
         and id = any(p_desired_question_ids);
      if v_count <> cardinality(p_desired_question_ids) then
        raise exception 'questions_unavailable' using errcode = 'P0002';
      end if;

      insert into public.quiz_questions (quiz_id, question_id, position)
        select v_id, qid, ord - 1
          from unnest(p_desired_question_ids) with ordinality as x(qid, ord)
      on conflict (quiz_id, question_id) do update
        set position = excluded.position;
    end if;

    delete from public.quiz_questions
     where quiz_id = v_id
       and not (question_id = any(p_desired_question_ids));
  end if;

  for v_element in
    select * from jsonb_array_elements(coalesce(p_assessment_updates, '[]'::jsonb))
  loop
    if not (v_element ? 'question_id') or not (v_element ? 'assessment') then
      raise exception 'invalid_assessment_update' using errcode = 'P0001';
    end if;
    v_question_id := (v_element ->> 'question_id')::uuid;
    update public.quiz_questions
       set assessment = case when v_element -> 'assessment' = 'null'::jsonb
                             then null
                             else v_element -> 'assessment' end
     where quiz_id = v_id
       and question_id = v_question_id;
    if not found then
      raise exception 'paper_row_missing' using errcode = 'P0002', detail = 'assessment';
    end if;
  end loop;

  for v_element in
    select * from jsonb_array_elements(coalesce(p_section_updates, '[]'::jsonb))
  loop
    if not (v_element ? 'question_id') then
      raise exception 'invalid_section_update' using errcode = 'P0001';
    end if;
    v_question_id := (v_element ->> 'question_id')::uuid;
    update public.quiz_questions
       set section = nullif(left(nullif(trim(coalesce(v_element ->> 'section', '')), ''), 32), '')
     where quiz_id = v_id
       and question_id = v_question_id;
    if not found then
      raise exception 'paper_row_missing' using errcode = 'P0002', detail = 'section';
    end if;
  end loop;

  return v_id;
end;
$$;

revoke all on function public.save_paper_txn(uuid, uuid, uuid, jsonb, boolean, uuid[], jsonb, jsonb) from public, anon;
grant execute on function public.save_paper_txn(uuid, uuid, uuid, jsonb, boolean, uuid[], jsonb, jsonb) to authenticated;
