-- Close unauthenticated cross-tenant PII disclosure through postgres-owned views.
--
-- Confirmed in production on 2026-12-12 with a rolled-back anonymous probe:
--   SET ROLE anon; SELECT count(*) FROM public.assignment_coverage;
-- returned 4 active-teacher rows carrying 4 e-mail addresses across 2
-- organizations. The view was owned by postgres WITHOUT security_invoker=true,
-- so PostgreSQL evaluated organization_members, profiles and
-- teaching_assignments with the view owner's rights and bypassed their RLS,
-- while the default public-schema grants exposed SELECT to anon.
--
-- Adding security_invoker to the old definition alone would break the staff
-- screens: prof_select on profiles intentionally exposes only auth.uid()'s own
-- row, so every colleague would disappear from the join. The view therefore
-- keeps only tenant-scoped assignment aggregates (no PII columns); display
-- names are resolved server-side from those org-scoped teacher ids through
-- src/lib/memberProfiles.ts, exactly like the other staff screens.

begin;

drop view public.assignment_coverage;

create view public.assignment_coverage
with (security_invoker = true) as
select
  m.organization_id,
  m.user_id as teacher_id,
  count(ta.id) filter (where ta.role = 'subject_teacher') as subject_assignments,
  count(ta.id) filter (where ta.role = 'class_teacher') as homeroom_assignments,
  count(distinct ta.class_id) as distinct_classes,
  count(distinct ta.subject_id) as distinct_subjects,
  count(ta.id) = 0 as unrestricted
from public.organization_members m
left join public.teaching_assignments ta
  on ta.teacher_id = m.user_id and ta.organization_id = m.organization_id
where m.status = 'active' and m.role = 'teacher'
group by m.organization_id, m.user_id;

comment on view public.assignment_coverage is
  'Per-teacher assignment totals evaluated with the caller RLS (security_invoker=true). Carries no profile PII; names and e-mails are resolved server-side from these org-scoped teacher ids.';

-- Defence in depth: this aggregate of exam_presence must always obey the
-- caller's staff/tenant RLS even if a future grant drifts. Its existing
-- service_role-only access posture is preserved below.
alter view public.exam_presence_summary set (security_invoker = true);

-- Reporting views are read-only projections. Remove the broad default
-- public-schema DML/TRUNCATE/TRIGGER grants and every anonymous grant.
-- attendance_totals already had security_invoker=true; its grants are aligned.
revoke all on public.assignment_coverage from public, anon, authenticated, service_role;
grant select on public.assignment_coverage to authenticated, service_role;

revoke all on public.attendance_totals from public, anon, authenticated, service_role;
grant select on public.attendance_totals to authenticated, service_role;

revoke all on public.exam_presence_summary from public, anon, authenticated, service_role;
grant select on public.exam_presence_summary to service_role;

commit;
