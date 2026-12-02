-- Reverse of 20261202130000_aoc_token_access.sql
--
-- Safe only while no token-bound contribution exists: re-adding NOT NULL to
-- `teacher_user_id` fails if a row already holds NULL. Check first:
--
--   select count(*) from public.competition_submissions where teacher_user_id is null;
--
-- A non-zero count means real teachers have submitted through a link. In that
-- case the fix is to backfill `teacher_user_id` from the invitation, not to
-- retype the column — the data is the record.

begin;

drop index if exists public.competition_submission_invites_expiry_idx;
drop index if exists public.competition_submissions_token_seat;

alter table public.competition_submissions
  drop constraint if exists competition_submissions_attribution_check;

alter table public.competition_submission_invites
  drop column if exists last_activity_at,
  drop column if exists opened_at;

-- This fails, by design, if a token-bound row exists.
alter table public.competition_submissions
  alter column teacher_user_id set not null;

comment on column public.competition_submissions.teacher_user_id is null;

commit;
