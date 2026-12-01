-- ─── Close regrade_myp_version_c ────────────────────────────────────────────
--
-- A one-off support table, left behind after the regrade it was written for. It
-- has no row-level security, no policy, and — verified in production — the
-- default `anon` grants: SELECT, INSERT, UPDATE, DELETE (and TRUNCATE).
--
-- Nothing in the application reads it: `grep -r regrade_myp_version_c src/`
-- returns no results. It is not a tenant-scoped record and it has no policies to
-- preserve, so the correct posture is the strictest one: no access at all except
-- the service role, which bypasses RLS.
--
-- WHAT THIS DELIBERATELY DOES NOT DO
--
-- It does not drop the table. Nothing in this release removes data that an
-- operator did not ask to remove, and a dropped table cannot be inspected later
-- if it turns out the regrade record matters. Enabling RLS with no policy makes
-- every non-service-role access return zero rows while leaving the data in place.
--
-- Reversible: `alter table ... disable row level security` and a re-grant, if a
-- future incident needs the record.

alter table if exists public.regrade_myp_version_c enable row level security;

-- No policy is created, on purpose: with RLS enabled and no policy, `anon` and
-- `authenticated` are denied by default. The service role still reads it.
drop policy if exists regrade_myp_version_c_read on public.regrade_myp_version_c;

revoke all on table public.regrade_myp_version_c from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.regrade_myp_version_c from authenticated;
