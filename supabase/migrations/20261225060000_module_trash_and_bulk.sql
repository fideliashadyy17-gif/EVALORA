-- Additive migration: 30-day trash + fast bulk/permanent deletion for
-- Examination, Paper Builder and Quiz (both organization and Super Admin).
-- No data is deleted by this migration; no existing table or policy is dropped.

alter table public.quizzes
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid,
  add column if not exists deletion_reason text;

alter table public.exams
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid,
  add column if not exists deletion_reason text;

create index if not exists quizzes_deleted_at_idx on public.quizzes (deleted_at) where deleted_at is not null;
create index if not exists exams_deleted_at_idx on public.exams (deleted_at) where deleted_at is not null;

-- One trash per item, with its results count preserved for the confirmation UI.
create table if not exists public.module_trash_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  item_type text not null check (item_type in ('exam', 'quiz', 'paper')),
  item_id uuid not null,
  title text not null default '',
  previous_status text,
  results_count integer not null default 0,
  references_count integer not null default 0,
  deleted_at timestamptz not null default now(),
  deleted_by uuid,
  purge_after timestamptz not null default (now() + interval '30 days'),
  unique (item_type, item_id)
);

create index if not exists module_trash_items_org_idx on public.module_trash_items (organization_id, deleted_at desc);
create index if not exists module_trash_items_purge_idx on public.module_trash_items (purge_after);

alter table public.module_trash_items enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'module_trash_items' and policyname = 'module_trash_select_staff') then
    create policy "module_trash_select_staff" on public.module_trash_items
      for select to authenticated
      using (is_super_admin() or organization_id in (select staff_org_ids()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'exams' and policyname = 'hide_trashed_exams') then
    create policy "hide_trashed_exams" on public.exams
      as restrictive for select to authenticated
      using (deleted_at is null);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quizzes' and policyname = 'hide_trashed_quizzes') then
    create policy "hide_trashed_quizzes" on public.quizzes
      as restrictive for select to authenticated
      using (deleted_at is null);
  end if;
end $$;

-- A trashed examination/quiz is invisible to students immediately, while its
-- attempts, submissions and grades remain intact for 30 days and can be
-- restored. The service role bypasses RLS only inside authorized server code.

-- Root cause of the slow "delete that deletes nothing": the old action issued
-- five sequential authenticated-context DELETEs and left ~35 dependent tables
-- behind (there are no ON DELETE CASCADE foreign keys on exams/quizzes). Those
-- set-based functions remove every dependent row in ONE server round trip.
create or replace function public.evalora_purge_exam_records(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer := 0;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;

  delete from ai_marking_proposals where exam_id = any(p_ids);
  delete from assessment_contributions where exam_id = any(p_ids);
  delete from competition_phase_classes where exam_id = any(p_ids);
  delete from exam_attempts where exam_id = any(p_ids);
  delete from exam_candidates where exam_id = any(p_ids);
  delete from exam_connection_events where exam_id = any(p_ids);
  delete from exam_grade_adjustment_entries where exam_id = any(p_ids);
  delete from exam_hint_usage where exam_id = any(p_ids);
  delete from exam_lockdown_challenges where exam_id = any(p_ids);
  delete from exam_messages where exam_id = any(p_ids);
  delete from exam_pause_events where exam_id = any(p_ids);
  delete from exam_presence where exam_id = any(p_ids);
  delete from exam_result_events where exam_id = any(p_ids);
  delete from exam_retake_requests where exam_id = any(p_ids);
  delete from exam_rubric_links where exam_id = any(p_ids);
  delete from exam_score_adjustment_items where exam_id = any(p_ids);
  delete from exam_score_adjustments where exam_id = any(p_ids);
  delete from exam_security_actions where exam_id = any(p_ids);
  delete from exam_security_incidents where exam_id = any(p_ids);
  delete from grade_change_log where exam_id = any(p_ids);
  delete from grade_consolidation_profiles where exam_id = any(p_ids);
  delete from grade_consolidation_results where exam_id = any(p_ids);
  delete from grading_assignments where exam_id = any(p_ids);
  delete from grading_moderation where exam_id = any(p_ids);
  delete from myp_result_history where exam_id = any(p_ids);
  delete from proctoring_incident_reviews where exam_id = any(p_ids);
  delete from proctoring_incidents where exam_id = any(p_ids);
  delete from proctoring_recordings where exam_id = any(p_ids);
  delete from proctoring_room_events where exam_id = any(p_ids);
  delete from proctoring_rooms where exam_id = any(p_ids);
  delete from question_hints where exam_id = any(p_ids);
  delete from regrade_myp_version_c where exam_id = any(p_ids);

  delete from exams where id = any(p_ids);
  get diagnostics removed = row_count;
  delete from module_trash_items where item_type = 'exam' and item_id = any(p_ids);
  return removed;
end $$;

create or replace function public.evalora_purge_quiz_records(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer := 0;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;

  delete from competition_phase_classes where quiz_id = any(p_ids);
  delete from proctoring_incident_reviews where quiz_id = any(p_ids);
  delete from proctoring_incidents where quiz_id = any(p_ids);
  delete from quiz_sessions where quiz_id = any(p_ids);
  delete from quiz_questions where quiz_id = any(p_ids);
  -- An examination that still points at one of these papers is never purged:
  -- server-side validation checks references before calling this function.
  delete from quizzes where id = any(p_ids);
  get diagnostics removed = row_count;
  delete from module_trash_items where item_type in ('quiz', 'paper') and item_id = any(p_ids);
  return removed;
end $$;

revoke all on function public.evalora_purge_exam_records(uuid[]) from public, authenticated, anon;
revoke all on function public.evalora_purge_quiz_records(uuid[]) from public, authenticated, anon;
grant execute on function public.evalora_purge_exam_records(uuid[]) to service_role;
grant execute on function public.evalora_purge_quiz_records(uuid[]) to service_role;
