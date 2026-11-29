-- Bring untracked production DDL into the migration chain.
--
-- public.org_has_feature(uuid, text) exists in production (verified via
-- pg_get_functiondef against the live project on 2026-11-29) but was never
-- captured in a migration: 20261125220000_exam_disk_io_and_rls_hotpath_hardening.sql
-- calls it when building entitled_org_ids(), so a rebuild from this repository
-- alone failed with "function public.org_has_feature(uuid, text) does not exist".
--
-- This migration records the production definition verbatim. It is a no-op on
-- databases that already have the function (CREATE OR REPLACE) and creates it
-- everywhere else.
create or replace function public.org_has_feature(p_org uuid, p_feature text)
  returns boolean
  language plpgsql
  stable
  security definer
  set search_path = public
as $$
declare
  v_limits jsonb;
  v_flags jsonb := '{}'::jsonb;
  v_status text;
begin
  if p_org is null then return false; end if;
  if auth.uid() is not null and public.is_super_admin() then return true; end if;

  select status into v_status from public.organizations where id = p_org;
  if not found or v_status <> 'active' then return false; end if;

  select coalesce(value, '{}'::jsonb) into v_flags
    from public.platform_settings where key = 'features' limit 1;
  v_flags := coalesce(v_flags, '{}'::jsonb);
  v_limits := public.org_entitlement_limits(p_org);

  case p_feature
    when 'question_bank' then
      return coalesce((v_limits ->> 'max_questions')::integer, -1) <> 0;
    when 'quiz_management' then
      return coalesce((v_limits ->> 'max_quizzes')::integer, -1) <> 0;
    when 'live_competitions' then
      return coalesce((v_flags ->> 'live_quizzes')::boolean, true)
        and coalesce((v_limits ->> 'max_quizzes')::integer, -1) <> 0
        and coalesce((v_limits ->> 'max_participants_per_session')::integer, -1) <> 0;
    when 'examinations' then
      return coalesce((v_flags ->> 'examinations')::boolean, true)
        and coalesce((v_limits ->> 'max_exams')::integer, -1) <> 0;
    when 'proctoring' then
      return coalesce((v_flags ->> 'proctoring')::boolean, true)
        and coalesce((v_limits ->> 'proctoring')::boolean, false);
    when 'reports_analytics' then
      return coalesce((v_limits ->> 'advanced_reports')::boolean, false);
    when 'institutional_administration' then
      return coalesce((v_limits ->> 'institutional')::boolean, false);
    when 'imports_exports' then
      return coalesce((v_limits ->> 'institutional')::boolean, false)
        or coalesce((v_limits ->> 'advanced_reports')::boolean, false);
    when 'central_asset_management' then
      return coalesce((v_limits ->> 'institutional')::boolean, false)
        or coalesce((v_limits ->> 'central_asset_management')::boolean, false);
    when 'multi_class_operations' then
      return coalesce((v_limits ->> 'institutional')::boolean, false)
        or coalesce((v_limits ->> 'multi_class_operations')::boolean, false);
    when 'premium_exam_experience' then
      return coalesce((v_limits ->> 'premium_exam_experience')::boolean, false)
        or coalesce((v_limits ->> 'exam_duplicate_protection')::boolean, false)
        or coalesce((v_limits ->> 'exam_language_lock')::boolean, false)
        or coalesce((v_limits ->> 'floating_calculator')::boolean, false)
        or coalesce((v_limits ->> 'interactive_math_tools')::boolean, false)
        or coalesce((v_limits ->> 'premium_math_interface')::boolean, false);
    else
      return false;
  end case;
end $$;

-- No ACL changes on purpose: on production this migration must be a pure no-op
-- (CREATE OR REPLACE keeps the existing grants); on a fresh replay the default
-- grants apply, matching a plain rebuild of the production chain.

-- proctoring_incidents dual-scope (exam-scoped OR live-session-scoped).
-- Also present in production but untracked: quiz_id / session_id / participant_id
-- columns, the assessment_scope CHECK and a nullable exam_id. Verified via
-- information_schema and pg_constraint on 2026-11-29. All statements are
-- idempotent: no-ops on production, full effect on a fresh rebuild.
alter table public.proctoring_incidents alter column exam_id drop not null;

alter table public.proctoring_incidents add column if not exists quiz_id uuid references public.quizzes(id) on delete cascade;
alter table public.proctoring_incidents add column if not exists session_id uuid references public.quiz_sessions(id) on delete cascade;
alter table public.proctoring_incidents add column if not exists participant_id uuid references public.session_participants(id) on delete cascade;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'proctoring_incidents_quiz_id_fkey' and conrelid = 'public.proctoring_incidents'::regclass) then
    alter table public.proctoring_incidents add constraint proctoring_incidents_quiz_id_fkey foreign key (quiz_id) references public.quizzes(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'proctoring_incidents_session_id_fkey' and conrelid = 'public.proctoring_incidents'::regclass) then
    alter table public.proctoring_incidents add constraint proctoring_incidents_session_id_fkey foreign key (session_id) references public.quiz_sessions(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'proctoring_incidents_participant_id_fkey' and conrelid = 'public.proctoring_incidents'::regclass) then
    alter table public.proctoring_incidents add constraint proctoring_incidents_participant_id_fkey foreign key (participant_id) references public.session_participants(id) on delete cascade;
  end if;
end $$;

alter table public.proctoring_incidents drop constraint if exists proctoring_incidents_assessment_scope;
alter table public.proctoring_incidents add constraint proctoring_incidents_assessment_scope check (
  ((exam_id is not null) and (quiz_id is null) and (session_id is null) and (participant_id is null))
  or ((exam_id is null) and (candidate_id is null) and (attempt_id is null) and (quiz_id is not null) and (session_id is not null) and (participant_id is not null))
);
