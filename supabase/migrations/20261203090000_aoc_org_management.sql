-- ─── Areas of Concentration — organization-level management ─────────────────
--
-- WHAT THIS CHANGES
--
-- The first release of Areas of Concentration was scoped to one school: the
-- service looked the organization up by hard-coded slug 'ois', the round by the
-- constants ('abacus-mental-maths', '2026–2027'), and the console lived only in
-- the global Super Admin. That made the organizer of a competition unable to
-- run their own competition, which is the wrong shape for a multi-tenant
-- platform.
--
-- This migration removes the *constraint*, not the feature. It adds only what a
-- real organization-level flow needs and leaves every existing row untouched:
--
--   1. rounds gain `slug`, `description`, `instructions` (the brief a teacher
--      reads on the portal) and a per-round `settings` contract validated by a
--      CHECK, so "which classes, which subjects, which link lifetime" is stored
--      rather than assumed;
--   2. a round may hold MANY competitions per academic year. The old
--      `unique (organization_id, competition_key, academic_year_label)` made a
--      second round in the same year impossible; a `round_key` column plus
--      `unique (organization_id, round_key)` keeps the guarantee that matters
--      (no duplicate round) without forbidding a second competition;
--   3. invitations gain `teacher_name`, which the portal already reads and which
--      the original table never had — so an addressed seat can print the
--      teacher's own name without that teacher having an account;
--   4. a unique index on (round_id, class_grade, subject) makes "generate the
--      links for this round" idempotent in the DATABASE, not just in the code:
--      re-running the generator, refreshing the page or double-submitting the
--      form cannot produce a second invitation for the same seat;
--   5. policies are added so an organization owner/admin can read and manage
--      their own rounds through their own session, while the server actions
--      keep writing through the service role after re-verifying the role.
--
-- WHAT DOES NOT CHANGE
--
-- The five tables keep their names, every existing column keeps its meaning,
-- and the 26 invitations and the 2026–2027 round are not touched. The only
-- UPDATE statements fill the two new columns on rows that predate them, from
-- values those rows already carry. There is no DELETE anywhere in this file: if
-- the data cannot satisfy the new unique index, the migration fails and says
-- which seats conflict rather than revoking a link a teacher may be holding.
--
-- Reverse with ROLLBACK_aoc_org_management.sql.

-- ─── 1. Rounds: the configurable bits ────────────────────────────────────────

-- A stable, human-readable identity per round, unique inside the organization.
-- Existing rows get a value derived from their own key and year, so nothing is
-- guessed and no two rows can collide.
alter table public.competition_submission_rounds
  add column if not exists round_key text,
  add column if not exists slug text,
  add column if not exists description text,
  add column if not exists instructions text,
  add column if not exists deadline_label text;

update public.competition_submission_rounds
   set round_key = competition_key || '-' || replace(academic_year_label, '–', '-')
 where round_key is null;

update public.competition_submission_rounds
   set slug = round_key
 where slug is null;

alter table public.competition_submission_rounds
  alter column round_key set not null;

-- `round_key` is NOT NULL on purpose: a unique index treats NULLs as distinct,
-- so a nullable key would let the same round be inserted twice. But a writer
-- that predates this column (an older script, a fixture, a future admin action)
-- should not fail for omitting it — it gets the value derived from what the row
-- already carries, exactly as the existing rows did one statement above.
create or replace function public.aoc_round_key_default() returns trigger
language plpgsql as $$
begin
  if new.round_key is null or btrim(new.round_key) = '' then
    new.round_key := new.competition_key || '-' || replace(coalesce(new.academic_year_label, ''), '–', '-');
  end if;
  if new.slug is null or btrim(new.slug) = '' then
    new.slug := new.round_key;
  end if;
  return new;
end $$;

drop trigger if exists aoc_round_key_default on public.competition_submission_rounds;
create trigger aoc_round_key_default
  before insert or update on public.competition_submission_rounds
  for each row execute function public.aoc_round_key_default();

-- One round per (organization, round_key). Replacing the old three-column unique
-- constraint is what allows a school to run two competitions in one year while
-- still refusing a duplicate of the same one.
-- The constraint was declared inline, so PostgreSQL generated its name, and a
-- generated name longer than 63 characters is truncated — which makes guessing
-- it unsafe (the truncated form depends on the server's naming pass). It is
-- therefore identified by its DEFINITION: the unique constraint over exactly
-- these three columns, whatever it happens to be called.
do $$
declare target text;
begin
  select c.conname
    into target
    from pg_constraint c
   where c.conrelid = 'public.competition_submission_rounds'::regclass
     and c.contype = 'u'
     and (
       select array_agg(a.attname order by a.attname)
         from unnest(c.conkey) as k(attnum)
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
     ) = array['academic_year_label', 'competition_key', 'organization_id']::name[];

  if target is not null then
    execute format('alter table public.competition_submission_rounds drop constraint %I', target);
  end if;
end $$;

create unique index if not exists competition_submission_rounds_org_round_key
  on public.competition_submission_rounds (organization_id, round_key);

create unique index if not exists competition_submission_rounds_org_slug
  on public.competition_submission_rounds (organization_id, slug);

-- The settings contract. Every key is optional so an existing round (whose
-- settings column is '{}') keeps validating, but a round that DOES carry them
-- cannot carry nonsense: a subject list of arbitrary strings, a link lifetime of
-- -1 days, or a grade list that is not an array would be rejected here rather
-- than producing links for classes that do not exist.
alter table public.competition_submission_rounds
  drop constraint if exists competition_submission_rounds_settings_check;

alter table public.competition_submission_rounds
  add constraint competition_submission_rounds_settings_check check (
    jsonb_typeof(settings) = 'object'
    and (
      not (settings ? 'grades')
      or (
        jsonb_typeof(settings -> 'grades') = 'array'
        and jsonb_array_length(settings -> 'grades') between 1 and 40
      )
    )
    and (
      not (settings ? 'subjects')
      or (
        jsonb_typeof(settings -> 'subjects') = 'array'
        and jsonb_array_length(settings -> 'subjects') between 1 and 2
        and (settings -> 'subjects') <@ '["english_maths", "french_maths"]'::jsonb
      )
    )
    and (
      not (settings ? 'invite_lifetime_days')
      or (
        jsonb_typeof(settings -> 'invite_lifetime_days') = 'number'
        and (settings ->> 'invite_lifetime_days')::numeric between 1 and 730
      )
    )
    and (
      not (settings ? 'allow_teacher_name_entry')
      or jsonb_typeof(settings -> 'allow_teacher_name_entry') = 'boolean'
    )
    and (
      not (settings ? 'generate_on_create')
      or jsonb_typeof(settings -> 'generate_on_create') = 'boolean'
    )
  );

-- ─── 2. Invitations: the addressed teacher, and one link per seat ────────────

alter table public.competition_submission_invites
  add column if not exists teacher_name text;

comment on column public.competition_submission_invites.teacher_name is
  'Name printed on an addressed invitation. The portal shows it locked; a teacher never types it when it is set.';

-- Idempotence of link generation lives in the database. The service also checks
-- first (so it can report "created 24, kept 2"), but a concurrent double-submit
-- must not be able to insert the same seat twice, and only a unique index can
-- promise that.
--
-- If a database somehow already holds two links for one seat, this migration
-- REFUSES rather than deleting one: an invitation is a live credential a
-- teacher may already be holding, and a migration must never silently revoke
-- one. The error names the seats so an operator can decide which link is real.
do $$
declare dupes text;
begin
  select string_agg(round_id || ' / ' || class_grade || ' / ' || subject, ', ')
    into dupes
    from (
      select round_id, class_grade, subject
        from public.competition_submission_invites
       group by round_id, class_grade, subject
      having count(*) > 1
    ) d;

  if dupes is not null then
    raise exception
      'Duplicate invitations exist and must be resolved by a human before this migration can enforce one link per seat: %',
      dupes
      using hint = 'Compare created_at on the duplicates, decide which token stays live, and revoke the others explicitly.';
  end if;
end $$;

create unique index if not exists competition_submission_invites_one_per_seat
  on public.competition_submission_invites (round_id, class_grade, subject);

create index if not exists competition_submission_invites_org_idx
  on public.competition_submission_invites (organization_id, round_id);

-- ─── 3. No new policies, and why ─────────────────────────────────────────────
--
-- Read access for an organization administrator is ALREADY covered by the
-- original migration: `csr_select` lets any member read their organization's
-- round, `csr_write` / `csi_manage` / `csub_*` let an owner or admin manage the
-- round, its links and its reviews, and `cst_all` / `csrev_select` cover topics
-- and history. All of them are written in terms of `organization_id` plus
-- `can_manage_org()`, so they are already tenant-scoped.
--
-- Adding a parallel set of policies here would widen the surface without adding
-- a capability — two overlapping permissive policies are OR-ed, so the result is
-- never stricter, only harder to reason about. The organization console instead
-- re-verifies the caller's role in each server action and scopes every write to
-- the active organization. That is the same pattern the rest of
-- /dashboard/competitions already uses.

-- ─── 4. Grants ───────────────────────────────────────────────────────────────
-- Restated for a database restored from an older dump, where this file may run
-- against tables whose grants predate the module. They mirror the original
-- migration exactly and grant nothing beyond it.
grant select, insert, update on table public.competition_submission_rounds to authenticated;
grant select, insert, update, delete on table public.competition_submission_invites to authenticated;
grant select, insert, update on table public.competition_submissions to authenticated;
grant select, insert, update, delete on table public.competition_submission_topics to authenticated;
grant select, insert on table public.competition_submission_revisions to authenticated;
