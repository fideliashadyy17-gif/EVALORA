-- ─── Close the teaching_assignments exposure ───────────────────────────────
--
-- WHAT WAS WRONG
--
-- `20261128160000_teaching_assignments.sql` created this table without defining
-- its row-level security — no `enable row level security`, no policy — and it
-- inherited the default privileges granted to `anon` and `authenticated` on the
-- public schema. Verified in production before writing this file:
--
--   relrowsecurity = false, policies = 0
--   grants: anon → SELECT, INSERT, UPDATE, DELETE, TRUNCATE
--
-- The consequence is not a UI defect. Anyone holding the publishable (anon) key,
-- which ships in the browser bundle, could read every organization's teaching
-- assignments — who teaches which class in which school — and could insert,
-- rewrite or delete them. Every other academic table on this platform is
-- tenant-scoped by RLS; this one was not.
--
-- WHY THIS IS SAFE TO APPLY
--
-- All application reads and writes of this table go through a cookie-bound
-- session or the service role:
--
--   · `saveTeachingAssignments` (src/lib/teachingAssignments.ts) writes with the
--     session client, after verifying every class and subject belongs to the
--     organization and that the caller may manage members;
--   · `/dashboard/teachers/assignments` reads with the session client for
--     `organization_id = org.id`;
--   · the class workspace, the leadership page and every resolver read it with
--     the SERVICE ROLE, which bypasses RLS.
--
-- The policies below are therefore written for the session client: members of
-- the organization may read it, and only an actor holding
-- `organizations.manage_members` — the permission the assignments page already
-- requires — may write it. No service-role path is affected, so nothing that
-- works today stops working.
--
-- ADDITIVE ONLY: one `enable row level security`, four policies, and a
-- revocation of the TRUNCATE/REFERENCES/TRIGGER privileges that no application
-- role needs. No table, column or row is dropped or rewritten.

alter table public.teaching_assignments enable row level security;

-- ─── Read: members of the organization ───────────────────────────────────
-- A teaching assignment is rota information: every member of a school may know
-- who teaches what. It is never readable across organizations.
drop policy if exists teaching_assignments_select on public.teaching_assignments;
create policy teaching_assignments_select on public.teaching_assignments
  for select using (public.is_org_member(organization_id));

-- ─── Write: the permission the assignments page already enforces ─────────
-- Deliberately not "any teacher": the page's edit control is gated on
-- `organizations.manage_members`, and the policy now agrees with the UI instead
-- of leaving the table writable by anyone with the public key.
drop policy if exists teaching_assignments_insert on public.teaching_assignments;
create policy teaching_assignments_insert on public.teaching_assignments
  for insert with check (public.access_has_permission(auth.uid(), organization_id, 'organizations.manage_members'));

drop policy if exists teaching_assignments_update on public.teaching_assignments;
create policy teaching_assignments_update on public.teaching_assignments
  for update
  using (public.access_has_permission(auth.uid(), organization_id, 'organizations.manage_members'))
  with check (public.access_has_permission(auth.uid(), organization_id, 'organizations.manage_members'));

drop policy if exists teaching_assignments_delete on public.teaching_assignments;
create policy teaching_assignments_delete on public.teaching_assignments
  for delete using (public.access_has_permission(auth.uid(), organization_id, 'organizations.manage_members'));

-- ─── Privileges no client needs ──────────────────────────────────────────
-- RLS governs rows; these privileges govern the table itself. TRUNCATE is not
-- subject to RLS at all, so leaving it granted would defeat the policies above.
-- `anon` loses every privilege: this table is never read without a session.
revoke all on table public.teaching_assignments from anon;
revoke truncate, references, trigger on table public.teaching_assignments
  from authenticated;
grant select, insert, update, delete on table public.teaching_assignments to authenticated;
