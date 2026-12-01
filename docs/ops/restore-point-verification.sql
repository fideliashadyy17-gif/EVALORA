-- ─── Restore-point verification ────────────────────────────────────────────
--
-- A backup is a claim until it has been read back. This script is the read-back:
-- it is READ-ONLY, safe to run against production at any time, and it answers the
-- three questions an operator actually asks during an incident.
--
--   1. What would a restore have to contain right now? Row counts for every
--      academic table, so a restore can be proven complete rather than hoped to
--      be.
--   2. Do the integrity guarantees still hold? Orphan checks across the
--      relationships this platform relies on. A restore that loses a student but
--      keeps their marks is worse than one that fails loudly.
--   3. Which migrations produced this schema? So a restored database can be put
--      back on the exact code that wrote it.
--
-- NOTHING HERE WRITES. No DDL, no DML, no locks beyond an ACCESS SHARE read. It
-- is deliberately a script rather than a test that runs in CI: it must be safe to
-- paste into a production incident, and it needs no fixture.
--
-- How to use it:
--   • before any risky migration — record the counts, keep the output;
--   • after a restore — run it again and compare. Same counts, zero orphans,
--     same migration head, and the restore is verified.
--
-- The one destructive thing a reader might expect — "restore the database" — is
-- intentionally absent. Point-in-time restore is a Supabase project operation on
-- a NEW project, then this script compares the two. Never restore over the
-- running production database to test it.

-- ── 1. Row counts a restore must reproduce ─────────────────────────────────
with tables(name) as (
  values
    ('organizations'), ('profiles'), ('organization_members'),
    ('students'), ('student_enrollments'), ('classes'), ('subjects'),
    ('teaching_assignments'), ('campuses'),
    ('exams'), ('exam_candidates'), ('exam_attempts'), ('exam_answers'),
    ('questions'), ('question_options'), ('quiz_questions'),
    ('assessment_contributions'), ('assessment_contribution_scores'),
    ('assessment_handins'),
    ('attendance_sessions'), ('attendance_records')
)
select
  t.name as table_name,
  (xpath('/row/c/text()', query_to_xml(
    format('select count(*) as c from public.%I', t.name), false, true, ''
  )))[1]::text::bigint as row_count
from tables t
order by t.name;

-- ── 2. Integrity: zero rows expected in every block ────────────────────────
-- Each of these is a way a restore, a partial import or a bad migration would
-- show up. Every count must be 0.
select 'enrolments pointing at a missing student' as check, count(*) as violations
  from public.student_enrollments e
  left join public.students s on s.id = e.student_id
 where s.id is null
union all
select 'enrolments pointing at a missing class', count(*)
  from public.student_enrollments e
  left join public.classes c on c.id = e.class_id
 where c.id is null
union all
select 'classes on a campus of another organization', count(*)
  from public.classes c
  join public.campuses k on k.id = c.campus_id
 where k.organization_id <> c.organization_id
union all
select 'students on a campus of another organization', count(*)
  from public.students s
  join public.campuses k on k.id = s.campus_id
 where k.organization_id <> s.organization_id
union all
select 'scores on a missing assessment', count(*)
  from public.assessment_contribution_scores sc
  left join public.assessment_contributions a on a.id = sc.contribution_id
 where a.id is null
union all
select 'hand-ins on a missing assessment', count(*)
  from public.assessment_handins h
  left join public.assessment_contributions a on a.id = h.contribution_id
 where a.id is null
union all
select 'hand-ins for a student outside the assessment organization', count(*)
  from public.assessment_handins h
  join public.assessment_contributions a on a.id = h.contribution_id
  join public.students s on s.id = h.student_id
 where s.organization_id <> a.organization_id
union all
select 'attendance records on a missing session', count(*)
  from public.attendance_records r
  left join public.attendance_sessions s on s.id = r.session_id
 where s.id is null
union all
select 'attendance records for a student outside the session organization', count(*)
  from public.attendance_records r
  join public.attendance_sessions s on s.id = r.session_id
  join public.students st on st.id = r.student_id
 where st.organization_id <> s.organization_id
union all
select 'attempts on a missing examination', count(*)
  from public.exam_attempts t
  left join public.exams e on e.id = t.exam_id
 where e.id is null
union all
select 'answers on a missing attempt', count(*)
  from public.exam_answers a
  left join public.exam_attempts t on t.id = a.attempt_id
 where t.id is null
union all
select 'duplicate active primary campus in one organization', count(*)
  from (
    select organization_id
      from public.campuses
     where is_primary and status = 'active'
     group by organization_id
    having count(*) > 1
  ) dup
order by check;

-- ── 3. Schema head, so a restored database matches the code that wrote it ──
select
  count(*) as migrations_applied,
  max(version) as latest_version
from supabase_migrations.schema_migrations;

-- ── 4. Tenant coverage: an organization with no members cannot be used ─────
-- Not a violation — a fact worth seeing before a restore is declared good.
select o.id, o.name, count(m.id) as active_members
  from public.organizations o
  left join public.organization_members m
    on m.organization_id = o.id and m.status = 'active'
 group by o.id, o.name
having count(m.id) = 0
 order by o.name;
