-- ─── Areas of Concentration — teacher submissions for a competition ────────
--
-- WHAT THIS ADDS
--
-- The first operational component of the Oak International School Abacus
-- Mental Maths Competition 2026–2027: mathematics teachers propose the
-- chapters, topics and learning areas that should guide question preparation.
-- This migration stores those proposals; it does NOT store competition
-- questions, rounds or results (later stages, deliberately out of scope).
--
-- FOUR TABLES
--
--   competition_submission_rounds     one row per competition + academic year
--                                     (the submission window and its identity)
--   competition_submission_invites    expiring, revocable links per
--                                     (grade, subject) — the organizer decides
--                                     which teacher to hand which link to
--   competition_submissions           one contribution per
--                                     (round, grade, subject, teacher): a
--                                     teacher editing their own work updates
--                                     this row, it never inserts a second one
--   competition_submission_topics     the ordered topics inside a submission
--   competition_submission_revisions  append-only snapshot of every change,
--                                     so an approved contribution can be read
--                                     back exactly as it was approved
--
-- WHY THE SUBJECT IS A COLUMN, NOT A NOTE
--
-- English Mathematics and Mathématiques en français are separate curricula at
-- this school. They are two distinct submission requirements for the same
-- grade and must never be merged, counted as one, or overwritten by each
-- other. The unique index below makes that structural.
--
-- TENANT ISOLATION
--
-- Every row carries organization_id and every policy is written in terms of
-- `public.is_super_admin()` or `public.can_manage_org(organization_id)` for
-- organizers, and `teacher_user_id = auth.uid()` for the teacher's own work.
-- A teacher can read and write only their own contribution inside their own
-- organization; a second teacher in the same school cannot see or modify it.
--
-- SAFE TO APPLY
--
-- Additive only: new tables, no change to exams, marks, students or any
-- existing object. Re-runnable (`if not exists`, `drop policy if exists`).
-- Reverse with ROLLBACK_areas_of_concentration.sql, which drops only these
-- tables and the two functions created here.

-- ─── 1. Rounds ──────────────────────────────────────────────────────────────

create table if not exists public.competition_submission_rounds (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations(id) on delete cascade,
  competition_key     text not null default 'abacus-mental-maths',
  title               text not null,
  -- Denormalised for display: the portal shows the year exactly as the school
  -- writes it ("2026–2027"), which is not always the academic_years.name.
  academic_year_label text not null,
  academic_year_id    uuid references public.academic_years(id) on delete set null,
  opens_at            timestamptz,
  closes_at           timestamptz,
  status              text not null default 'open'
                      check (status in ('draft', 'open', 'closed', 'archived')),
  settings            jsonb not null default '{}'::jsonb,
  created_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, competition_key, academic_year_label)
);

comment on table public.competition_submission_rounds is
  'One Areas of Concentration submission window per competition and academic year. Owns the invitations, the contributions and their review.';

-- ─── 2. Invitations ─────────────────────────────────────────────────────────

create table if not exists public.competition_submission_invites (
  id             uuid primary key default gen_random_uuid(),
  round_id       uuid not null references public.competition_submission_rounds(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  -- random(), not sequential: the token travels in a URL a teacher may forward.
  token          uuid not null unique default gen_random_uuid(),
  class_grade    text not null,
  class_id       uuid references public.classes(id) on delete set null,
  subject        text not null check (subject in ('english_maths', 'french_maths')),
  teacher_email  text,
  label          text,
  expires_at     timestamptz not null default (now() + interval '150 days'),
  revoked_at     timestamptz,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.competition_submission_invites is
  'Expiring, revocable submission links, one per grade+subject. A revoked or expired token opens the portal read-only with an explicit message.';

create index if not exists competition_submission_invites_round_idx
  on public.competition_submission_invites (round_id, class_grade, subject);

-- ─── 3. Submissions ─────────────────────────────────────────────────────────

create table if not exists public.competition_submissions (
  id              uuid primary key default gen_random_uuid(),
  round_id        uuid not null references public.competition_submission_rounds(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  -- The school's own class row when one matches the grade, else null. The
  -- grade stays canonical either way, so the organizer's matrix is stable even
  -- if a class is renamed or removed.
  class_id        uuid references public.classes(id) on delete set null,
  class_grade     text not null,
  class_label     text not null,
  subject         text not null check (subject in ('english_maths', 'french_maths')),
  teacher_user_id uuid not null references public.profiles(id) on delete restrict,
  teacher_name    text not null,
  teacher_email   text,
  status          text not null default 'draft'
                  check (status in ('draft', 'submitted', 'under_review', 'changes_requested', 'approved')),
  general_comment text,
  -- Organizer's message when a correction is requested; shown to the teacher.
  review_note     text,
  submitted_at    timestamptz,
  reviewed_at     timestamptz,
  reviewed_by     uuid references public.profiles(id) on delete set null,
  approved_at     timestamptz,
  approved_by     uuid references public.profiles(id) on delete set null,
  revision        integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.competition_submissions is
  'One teacher''s Areas of Concentration for one grade and one mathematics subject. Editing reuses the row; it never creates a duplicate.';

-- One contribution per teacher per grade per subject. A second teacher may
-- submit for the same combination — that is a separate row, never an overwrite.
create unique index if not exists competition_submissions_unique_seat
  on public.competition_submissions (round_id, class_grade, subject, teacher_user_id);

create index if not exists competition_submissions_matrix_idx
  on public.competition_submissions (round_id, class_grade, subject, status);

create index if not exists competition_submissions_teacher_idx
  on public.competition_submissions (teacher_user_id, organization_id);

-- ─── 4. Topics ──────────────────────────────────────────────────────────────

create table if not exists public.competition_submission_topics (
  id              uuid primary key default gen_random_uuid(),
  submission_id   uuid not null references public.competition_submissions(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  position        integer not null default 0,
  title           text not null check (length(btrim(title)) between 1 and 300),
  description     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.competition_submission_topics is
  'The teacher''s own wording for each recommended chapter, topic or learning area. Never generated, never drawn from a fixed list, never capped.';

create index if not exists competition_submission_topics_order_idx
  on public.competition_submission_topics (submission_id, position);

-- ─── 5. Revision history ────────────────────────────────────────────────────

create table if not exists public.competition_submission_revisions (
  id              uuid primary key default gen_random_uuid(),
  submission_id   uuid not null references public.competition_submissions(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  revision        integer not null,
  status          text not null,
  -- Full snapshot: the topics as they were at that moment, so an approved
  -- contribution is readable exactly as approved even after later edits.
  snapshot        jsonb not null,
  change_kind     text not null
                  check (change_kind in ('draft_saved', 'submitted', 'changes_requested', 'approved', 'reopened', 'clarification')),
  note            text,
  changed_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);

comment on table public.competition_submission_revisions is
  'Append-only history of every change to a submission, with the full topic snapshot at each point.';

create index if not exists competition_submission_revisions_idx
  on public.competition_submission_revisions (submission_id, revision desc);

-- ─── 6. Touched-at trigger ──────────────────────────────────────────────────

create or replace function public.competition_submission_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists competition_submission_rounds_touch on public.competition_submission_rounds;
create trigger competition_submission_rounds_touch
  before update on public.competition_submission_rounds
  for each row execute function public.competition_submission_touch();

drop trigger if exists competition_submission_invites_touch on public.competition_submission_invites;
create trigger competition_submission_invites_touch
  before update on public.competition_submission_invites
  for each row execute function public.competition_submission_touch();

drop trigger if exists competition_submissions_touch on public.competition_submissions;
create trigger competition_submissions_touch
  before update on public.competition_submissions
  for each row execute function public.competition_submission_touch();

drop trigger if exists competition_submission_topics_touch on public.competition_submission_topics;
create trigger competition_submission_topics_touch
  before update on public.competition_submission_topics
  for each row execute function public.competition_submission_touch();

-- ─── 7. Row-level security ──────────────────────────────────────────────────

alter table public.competition_submission_rounds    enable row level security;
alter table public.competition_submission_invites   enable row level security;
alter table public.competition_submissions          enable row level security;
alter table public.competition_submission_topics    enable row level security;
alter table public.competition_submission_revisions enable row level security;

-- Default privileges on the public schema grant anon/authenticated broad
-- access. Take it back explicitly, then grant exactly what the policies need:
-- `anon` holds nothing at all (the portal reads a token server-side with the
-- service role), and `authenticated` holds the DML its policies then filter.
revoke all on table public.competition_submission_rounds    from anon, authenticated;
revoke all on table public.competition_submission_invites   from anon, authenticated;
revoke all on table public.competition_submissions          from anon, authenticated;
revoke all on table public.competition_submission_topics    from anon, authenticated;
revoke all on table public.competition_submission_revisions from anon, authenticated;

grant select, insert, update on table public.competition_submission_rounds    to authenticated;
grant select, insert, update, delete on table public.competition_submission_invites to authenticated;
grant select, insert, update on table public.competition_submissions          to authenticated;
grant select, insert, update, delete on table public.competition_submission_topics to authenticated;
grant select, insert on table public.competition_submission_revisions         to authenticated;

-- Rounds: an organizer manages them; any member of the organization may read
-- the round so the portal can show its title and window.
drop policy if exists csr_select on public.competition_submission_rounds;
create policy csr_select on public.competition_submission_rounds for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());

drop policy if exists csr_write on public.competition_submission_rounds;
create policy csr_write on public.competition_submission_rounds for all to authenticated
  using (public.is_super_admin() or public.can_manage_org(organization_id))
  with check (public.is_super_admin() or public.can_manage_org(organization_id));

-- Invitations: organizer-only. A teacher never reads another teacher's link,
-- and the anonymous portal reads the single token server-side with the
-- service role after validating expiry and revocation.
drop policy if exists csi_manage on public.competition_submission_invites;
create policy csi_manage on public.competition_submission_invites for all to authenticated
  using (public.is_super_admin() or public.can_manage_org(organization_id))
  with check (public.is_super_admin() or public.can_manage_org(organization_id));

-- Submissions: the teacher's own seat, or an organizer of the same tenant.
drop policy if exists csub_select on public.competition_submissions;
create policy csub_select on public.competition_submissions for select to authenticated
  using (
    teacher_user_id = auth.uid()
    or public.is_super_admin()
    or public.can_manage_org(organization_id)
  );

drop policy if exists csub_insert on public.competition_submissions;
create policy csub_insert on public.competition_submissions for insert to authenticated
  with check (
    (teacher_user_id = auth.uid() and public.is_org_member(organization_id))
    or public.is_super_admin()
    or public.can_manage_org(organization_id)
  );

drop policy if exists csub_update on public.competition_submissions;
create policy csub_update on public.competition_submissions for update to authenticated
  using (
    teacher_user_id = auth.uid()
    or public.is_super_admin()
    or public.can_manage_org(organization_id)
  )
  with check (
    teacher_user_id = auth.uid()
    or public.is_super_admin()
    or public.can_manage_org(organization_id)
  );

-- A submission is never hard-deleted from the console: it is the record of a
-- teacher's professional contribution. Organizers archive by status instead.

-- Topics: readable/editable through their submission, with the same rule.
drop policy if exists cst_all on public.competition_submission_topics;
create policy cst_all on public.competition_submission_topics for all to authenticated
  using (exists (
    select 1 from public.competition_submissions s
    where s.id = submission_id
      and (s.teacher_user_id = auth.uid() or public.is_super_admin() or public.can_manage_org(s.organization_id))
  ))
  with check (exists (
    select 1 from public.competition_submissions s
    where s.id = submission_id
      and (s.teacher_user_id = auth.uid() or public.is_super_admin() or public.can_manage_org(s.organization_id))
  ));

-- Revisions: readable by the people who may read the submission; append-only
-- for the teacher and the organizer (no update/delete policy at all).
drop policy if exists csrev_select on public.competition_submission_revisions;
create policy csrev_select on public.competition_submission_revisions for select to authenticated
  using (exists (
    select 1 from public.competition_submissions s
    where s.id = submission_id
      and (s.teacher_user_id = auth.uid() or public.is_super_admin() or public.can_manage_org(s.organization_id))
  ));

drop policy if exists csrev_insert on public.competition_submission_revisions;
create policy csrev_insert on public.competition_submission_revisions for insert to authenticated
  with check (exists (
    select 1 from public.competition_submissions s
    where s.id = submission_id
      and (s.teacher_user_id = auth.uid() or public.is_super_admin() or public.can_manage_org(s.organization_id))
  ));

-- ─── 8. Revoking default EXECUTE on the new function ───────────────────────
revoke all on function public.competition_submission_touch() from public, anon;
