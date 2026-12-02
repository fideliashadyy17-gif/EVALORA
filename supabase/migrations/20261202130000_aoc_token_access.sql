-- Areas of Concentration — token-based teacher access (no EVALORA account)
--
-- The first cut of this module required the teacher to be signed into the
-- school's EVALORA organisation before anything could be saved. That is the
-- wrong access model for this portal: the Committee hands a teacher a link, and
-- the teacher must be able to propose their chapters without creating an
-- account. This migration makes the invitation the trusted credential.
--
-- Nothing is dropped and no column is retyped:
--   · `teacher_email` already exists and becomes the place the teacher's own
--     institutional address is recorded (null = no address recorded yet);
--   · `teacher_user_id` becomes nullable, because a token-bound contribution
--     has no EVALORA user behind it;
--   · two audit columns are added to the invitation so the organizer can see
--     whether — and when — a teacher opened and last saved their seat.
--
-- The privacy boundary widens by exactly one row per token: an anonymous caller
-- still holds no privilege on any table, every write goes through the server
-- with the admin client after a server-side token check, and the signed-in
-- policies are left as they were.

begin;

-- ── 1. The seat can be held by a token instead of a user ───────────────────
alter table public.competition_submissions
  alter column teacher_user_id drop not null;

comment on column public.competition_submissions.teacher_user_id is
  'The signed-in teacher who owns this seat, when there is one. NULL for a contribution made through a teacher invitation link, where the invitation is the credential and `teacher_name`/`teacher_email` come from it.';

-- ── 2. Invitation audit: opened / last saved ──────────────────────────────
alter table public.competition_submission_invites
  add column if not exists opened_at       timestamptz,
  add column if not exists last_activity_at timestamptz;

comment on column public.competition_submission_invites.opened_at is
  'First time the teacher opened this link. Set on read, never overwritten.';
comment on column public.competition_submission_invites.last_activity_at is
  'Last time this link saved a draft or a submission.';

-- ── 3. A token-bound seat must still be attributable ──────────────────────
-- Either a real user holds the seat, or the invitation named the teacher. A
-- row with neither would be an anonymous contribution inside a named school's
-- competition, which the Committee could not act on.
alter table public.competition_submissions
  drop constraint if exists competition_submissions_attribution_check;
alter table public.competition_submissions
  add constraint competition_submissions_attribution_check
  check (teacher_user_id is not null or length(btrim(teacher_name)) >= 2);

-- ── 4. Lookup path for the invitation-link flow ───────────────────────────
-- The portal resolves a submission by its seat; the unique index already
-- covers (round_id, class_grade, subject, teacher_user_id), but that index
-- cannot be used when teacher_user_id is NULL because NULL never equals NULL.
-- A partial index on the token-bound rows keeps that lookup cheap and unique.
create unique index if not exists competition_submissions_token_seat
  on public.competition_submissions (round_id, class_grade, subject)
  where teacher_user_id is null;

create index if not exists competition_submission_invites_expiry_idx
  on public.competition_submission_invites (expires_at)
  where revoked_at is null;

commit;

-- ── Rollback ──────────────────────────────────────────────────────────────
-- Reverse this file with supabase/migrations/ROLLBACK_aoc_token_access.sql
