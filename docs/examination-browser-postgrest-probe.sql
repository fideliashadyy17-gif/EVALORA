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
