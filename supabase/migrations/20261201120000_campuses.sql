-- ─── Campuses: several sites inside one institution ────────────────────────
--
-- A school group runs three sites under one organization: one set of staff, one
-- plan, one set of academic years — and three buildings whose registers, classes
-- and rolls must not be mixed up. Until now the only way to express that was to
-- create three organizations, which loses the shared staff, the shared grading
-- scheme and the single leadership view; or to encode the site in the class name,
-- which is not a fact the database can be asked about.
--
-- THE ISOLATION RULE IS UNCHANGED. A campus is a *subdivision of one
-- organization*, never a tenant. Every campus is organization-scoped, every
-- cross-table reference is guarded so a class cannot be attached to another
-- organization's campus, and no query anywhere relaxes `organization_id`. A
-- campus therefore narrows what an administrator looks at; it never widens what
-- anyone may read.
--
-- ADDITIVE ONLY. One new table, two nullable columns. Every existing row keeps
-- `campus_id = NULL`, which means "not assigned to a campus" — the whole
-- institution — so all current behaviour, including every existing report, is
-- byte-for-byte what it was.

create table if not exists public.campuses (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  code            text check (code is null or char_length(btrim(code)) between 1 and 24),
  city            text check (city is null or char_length(btrim(city)) <= 120),
  address         text check (address is null or char_length(btrim(address)) <= 300),
  -- A campus can be retired without deleting the history attached to it: the
  -- classes that sat there, the registers that were taken, the cohorts that
  -- left. Deleting is never the way to close a site.
  status          text not null default 'active' check (status in ('active', 'archived')),
  is_primary      boolean not null default false,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- Same canonicalisation as every other org-scoped key on this platform: two
  -- spellings of one campus cannot become two campuses.
  constraint uq_campuses_org_name unique (organization_id, name)
);

comment on table public.campuses is
  'A site within one organization (a campus, a branch, a building). Never a tenant: organization_id remains the isolation boundary everywhere, and campus_id is a nullable narrowing filter.';

create index if not exists idx_campuses_org
  on public.campuses (organization_id, status, name);

-- An organization has at most one primary campus. A partial unique index is what
-- makes "primary" a fact rather than a label two rows can share.
create unique index if not exists uq_campuses_one_primary
  on public.campuses (organization_id)
  where is_primary and status = 'active';

-- ─── Normalise and guard ───────────────────────────────────────────────────
create or replace function public.guard_campus()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.name := btrim(new.name);
  new.code := nullif(btrim(coalesce(new.code, '')), '');
  new.city := nullif(btrim(coalesce(new.city, '')), '');
  new.address := nullif(btrim(coalesce(new.address, '')), '');
  -- A campus is created inside the organization of the actor who created it;
  -- the trigger cannot move it afterwards, because moving a campus would move
  -- every class attached to it across a tenant boundary.
  if tg_op = 'UPDATE' and new.organization_id <> old.organization_id then
    raise exception 'A campus cannot be moved to another organization.'
      using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_campus on public.campuses;
create trigger trg_guard_campus
  before insert or update on public.campuses
  for each row execute function public.guard_campus();

-- ─── Attach classes and students to a site, without ever crossing tenants ──
alter table public.classes
  add column if not exists campus_id uuid references public.campuses(id) on delete set null;
alter table public.students
  add column if not exists campus_id uuid references public.campuses(id) on delete set null;

create index if not exists idx_classes_campus
  on public.classes (organization_id, campus_id) where campus_id is not null;
create index if not exists idx_students_campus
  on public.students (organization_id, campus_id) where campus_id is not null;

-- The same shape as guard_assessment_contribution(): a referenced row must belong
-- to the SAME organization. Here a class may only sit on a campus of its own
-- organization, and a student likewise. Enforced in the database, so an import,
-- a script or a future API cannot attach a class to a stranger's campus.
create or replace function public.guard_campus_membership()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_campus_org uuid;
begin
  if new.campus_id is null then
    return new;
  end if;
  select organization_id into v_campus_org from public.campuses where id = new.campus_id;
  if v_campus_org is null then
    raise exception 'Unknown campus.' using errcode = '23503';
  end if;
  if v_campus_org <> new.organization_id then
    raise exception 'A % may only be attached to a campus of its own organization.', tg_table_name
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_class_campus on public.classes;
create trigger trg_guard_class_campus
  before insert or update of campus_id, organization_id on public.classes
  for each row execute function public.guard_campus_membership();

drop trigger if exists trg_guard_student_campus on public.students;
create trigger trg_guard_student_campus
  before insert or update of campus_id, organization_id on public.students
  for each row execute function public.guard_campus_membership();

-- ─── RLS: same posture as every organization-scoped table ──────────────────
alter table public.campuses enable row level security;

-- Read: any member of the organization. A campus is not sensitive; it is the
-- name of a building the staff already work in.
drop policy if exists campuses_read on public.campuses;
create policy campuses_read on public.campuses
  for select using (public.is_org_member(organization_id));

-- Write: the same administration predicate the rest of the platform's
-- org-configuration surfaces use. Reads are wide, writes are narrow.
drop policy if exists campuses_write on public.campuses;
create policy campuses_write on public.campuses
  for all
  using (public.access_has_permission(auth.uid(), organization_id, 'organizations.edit'))
  with check (public.access_has_permission(auth.uid(), organization_id, 'organizations.edit'));
