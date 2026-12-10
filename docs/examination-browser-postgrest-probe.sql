-- Proving the examination browser's PostgREST predicates from inside Postgres.
--
-- WHY THIS FILE EXISTS
-- --------------------
-- The category tabs are driven by PostgREST filters, not raw SQL. A predicate
-- can be perfectly valid SQL and still be rejected by PostgREST — a stray arrow
-- inside `or=(...)`, a nested logical group, or an embedded relation named
-- differently than assumed all come back as 400. Neither `tsc` nor the build can
-- see that, and the coding sandbox has no network route to the API.
--
-- `pg_net` does, though: it lives inside the database and can call the REST
-- endpoint. That makes this the one place the predicates can be proven end to
-- end, and it needs no application secrets beyond the project's own API keys.
--
-- HOW TO RUN
-- ----------
-- Execute each block in the SQL editor, in order. Each `net.http_get` returns a
-- request id; read the response from `net._http_response`. A category predicate
-- that PostgREST accepts returns 200. An embedded relation that does not exist
-- returns 400 with `42703`, which is the control below — if the control did not
-- fail, a 200 on the others would prove nothing.
--
-- WHAT WAS OBSERVED (2026-12-10, project nqxqisjtbfsratgztmch)
-- ------------------------------------------------------------
--   all / archived / competitions / assessments / regular   -> 200
--   title-or-access-code search                             -> 200
--   the full embedded select used by both pages             -> 200
--   control: a deliberately wrong embed column              -> 400 (42703)
--
-- Row bodies come back empty for the anon key because RLS hides every row from
-- an anonymous caller; that is the policy doing its job, not a failure. The point
-- of these probes is that PostgREST *accepts* the query shape. The row counts
-- themselves are asserted separately, in SQL, where RLS is not in the way.

-- 1. Every category predicate is accepted --------------------------------

select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object('select', 'id', 'limit', '1'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as all_category;

select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object('select', 'id', 'limit', '1', 'deleted_at', 'not.is.null'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as archived_category;

select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object(
    'select', 'id', 'limit', '1',
    'deleted_at', 'is.null',
    'event_id', 'not.is.null'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as competitions_category;

select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object(
    'select', 'id', 'limit', '1',
    'deleted_at', 'is.null',
    'settings->>assessment_kind', 'in.(formative,mock)'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as assessments_category;

-- "Regular" is the only category needing a null-safe negation: most rows have no
-- assessment_kind at all, and `NOT IN` would silently drop them.
select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object(
    'select', 'id', 'limit', '1',
    'deleted_at', 'is.null',
    'event_id', 'is.null',
    'or', '(settings->>assessment_kind.is.null,settings->>assessment_kind.not.in.(formative,mock))'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as regular_category;

-- 2. Search over title OR access code ------------------------------------

select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object(
    'select', 'id', 'limit', '1',
    'or', '(title.ilike.%math%,access_code.ilike.%math%)'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as title_or_code_search;

-- 3. The full embedded select both pages issue ---------------------------

-- Copied verbatim from EXAM_LIST_COLUMNS. If a relation name drifts, this is what
-- catches it: PostgREST validates embeds before it applies RLS.
select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object(
    'select', 'id, title, status, access_code, duration_minutes, starts_at, ends_at, created_at, deleted_at, event_id, subject_id, class_id, settings, quizzes(title), subjects(name), classes(name), exam_candidates(count), exam_attempts(id, status), competition_events(name, academic_years(name), competition_event_phases(phase_key, title, sort))',
    'order', 'created_at.desc,id.desc',
    'limit', '20',
    'offset', '0'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as embedded_list;

-- 4. Control: a wrong embed must fail ------------------------------------

-- Expect 400 / 42703. Without this, a 200 above would be meaningless.
select net.http_get(
  url := 'https://nqxqisjtbfsratgztmch.supabase.co/rest/v1/exams',
  params := jsonb_build_object('select', 'id, competition_events(nonexistent_column)', 'limit', '1'),
  headers := jsonb_build_object('apikey', '<service_role_key>', 'Accept', 'application/json'),
  timeout_milliseconds := 8000) as control_bad_embed;

-- 5. Read the responses --------------------------------------------------

select id, status_code, left(coalesce(content, ''), 200) as body, coalesce(error_msg, '') as err
from net._http_response
order by id desc
limit 12;

-- ===========================================================================
-- PART 2 — Phase attribution, category partition, and date boundaries
-- ===========================================================================
-- Appended 2026-12-11. Everything below was run against project
-- nqxqisjtbfsratgztmch and the results are quoted in the comments.
--
-- These are SQL proofs rather than PostgREST probes because each of them asks
-- a question about the DATA (which phase does this paper belong to, do the four
-- buckets sum, does a local day include its final second) rather than about
-- whether PostgREST accepts a query shape. RLS is not in the way here.

-- A. How wrong was the old event-level attribution? ------------------------
-- Result: competition_exams 40, attributed 39, unstaged 1,
--         would_be_wrong_under_old_logic 21 (52.5%)
--
--   with truth as (
--     select e.id, e.event_id, p.phase_key as new_phase
--     from exams e
--     left join competition_phase_classes ppc on ppc.exam_id = e.id
--     left join competition_event_phases p on p.id = ppc.phase_id
--     where e.deleted_at is null and e.event_id is not null
--   ),
--   first_phase as (
--     select distinct on (event_id) event_id, phase_key as old_phase
--     from competition_event_phases order by event_id, sort
--   )
--   select count(*) as competition_exams,
--          count(*) filter (where t.new_phase is not null) as attributed,
--          count(*) filter (where t.new_phase is distinct from f.old_phase) as would_be_wrong
--   from truth t join first_phase f using (event_id);

-- B. Post-fix integrity: one phase per paper, exact partition. -------------
-- Result: competition_bucket 40, attributed_via_own_link 39, unstaged 1,
--         exams_linked_twice 0.
--
--   select
--     (select count(*) from exams where deleted_at is null and event_id is not null) as competition_bucket,
--     (select count(*) from exams e join competition_phase_classes ppc on ppc.exam_id = e.id
--        where e.deleted_at is null and e.event_id is not null) as attributed,
--     (select count(*) from exams e where e.deleted_at is null and e.event_id is not null
--        and not exists (select 1 from competition_phase_classes ppc where ppc.exam_id = e.id)) as unstaged,
--     (select count(*) from (select exam_id from competition_phase_classes
--        where exam_id is not null group by exam_id having count(*) > 1) d) as exams_linked_twice;

-- C. The four categories partition the scope. ------------------------------
-- Result: archived 0, competitions 40, assessments 10, regular 29,
--         sum 79 = total 79, partition_exact true.
--
--   with b as (
--     select
--       count(*) filter (where deleted_at is not null) as archived,
--       count(*) filter (where deleted_at is null and event_id is not null) as competitions,
--       count(*) filter (where deleted_at is null and event_id is null
--                          and settings->>'assessment_kind' in ('formative','mock')) as assessments,
--       count(*) filter (where deleted_at is null and event_id is null
--                          and (settings->>'assessment_kind' is null
--                               or settings->>'assessment_kind' not in ('formative','mock'))) as regular,
--       count(*) as total
--     from exams
--   )
--   select archived, competitions, assessments, regular,
--          archived + competitions + assessments + regular as sum_of_buckets,
--          total, (archived + competitions + assessments + regular = total) as partition_exact
--   from b;

-- D. Edge cases: NULL, empty string, wrong type, overlap. ------------------
-- Classified 14 synthetic rows (no INSERT, no DDL, production untouched):
--
--   empty-string / numeric / uppercase / array / scalar-settings / null
--     → regular            (a value that is not 'formative' or 'mock' is not an assessment)
--   competition + assessment_kind
--     → competitions       (the event link wins — this was the overlap defect)
--   archived + anything
--     → archived           (archive is checked first)
--
--   with rows(id, deleted_at, event_id, settings) as (values …)
--   select id, case
--       when deleted_at is not null then 'archived'
--       when event_id is not null then 'competitions'
--       when settings->>'assessment_kind' in ('formative','mock') then 'assessments'
--       else 'regular' end as bucket
--   from rows;

-- E. Date boundaries land on local midnight. -------------------------------
-- Result: 23:59:59.999 local on the 8th excluded; 00:00:00 local on the 9th
-- included; 23:59:59.999 local on the 9th included; 00:00:00 local on the 10th
-- excluded. The end date is fully included, not truncated to its first instant.
--
--   with probe(t, label) as (values
--     ('2026-12-08T22:59:59.999Z'::timestamptz, 'last instant of the 8th, local'),
--     ('2026-12-08T23:00:00.000Z'::timestamptz, 'first instant of the 9th, local'),
--     ('2026-12-09T22:59:59.999Z'::timestamptz, 'last instant of the 9th, local'),
--     ('2026-12-09T23:00:00.000Z'::timestamptz, 'first instant of the 10th, local')
--   )
--   select label, t at time zone 'Africa/Porto-Novo' as local_wall_clock,
--     (t >= '2026-12-08T23:00:00Z'::timestamptz and t < '2026-12-09T23:00:00Z'::timestamptz)
--       as matches_the_9th
--   from probe;
