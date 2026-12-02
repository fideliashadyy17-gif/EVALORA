-- Reverse of 20261203090000_aoc_org_management.sql.
--
-- Drops exactly what that migration added and restores the original constraint.
-- It does NOT drop the five Areas of Concentration tables, their rows, or any
-- invitation: those belong to 20261202120000_areas_of_concentration.sql and its
-- own rollback.
--
-- The two UPDATE statements in the forward migration are not reversed: they
-- filled `round_key` and `slug` from values the row already had, and the
-- columns are dropped below, so there is nothing left to restore.
--
-- Apply only when no organization console depends on the new columns.

begin;

-- No policies to drop: the forward migration deliberately added none, because
-- the original module's policies already cover organization-level read/write.

-- ─── Indexes ─────────────────────────────────────────────────────────────────
drop index if exists public.competition_submission_invites_one_per_seat;
drop index if exists public.competition_submission_invites_org_idx;
drop index if exists public.competition_submission_rounds_org_slug;
drop index if exists public.competition_submission_rounds_org_round_key;

-- ─── Constraint ──────────────────────────────────────────────────────────────
alter table public.competition_submission_rounds
  drop constraint if exists competition_submission_rounds_settings_check;

-- ─── Derived-key trigger ─────────────────────────────────────────────────────
drop trigger if exists aoc_round_key_default on public.competition_submission_rounds;
drop function if exists public.aoc_round_key_default();

-- ─── Columns ─────────────────────────────────────────────────────────────────
alter table public.competition_submission_invites
  drop column if exists teacher_name;

alter table public.competition_submission_rounds
  drop column if exists deadline_label,
  drop column if exists instructions,
  drop column if exists description,
  drop column if exists slug,
  drop column if exists round_key;

-- ─── The original uniqueness, back in place ──────────────────────────────────
-- Recreating it can only succeed while no school holds two rounds for the same
-- competition and year. That is the correct behaviour: the constraint is the
-- point, and a failure here means a round created under the newer model would
-- be orphaned by rolling back.
do $$
declare existing text;
begin
  select c.conname
    into existing
    from pg_constraint c
   where c.conrelid = 'public.competition_submission_rounds'::regclass
     and c.contype = 'u'
     and (
       select array_agg(a.attname order by a.attname)
         from unnest(c.conkey) as k(attnum)
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
     ) = array['academic_year_label', 'competition_key', 'organization_id']::name[];

  if existing is null then
    -- Named explicitly this time, so a later rollback re-run finds it by name.
    alter table public.competition_submission_rounds
      add constraint competition_submission_rounds_org_year_key
      unique (organization_id, competition_key, academic_year_label);
  end if;
end $$;

commit;
