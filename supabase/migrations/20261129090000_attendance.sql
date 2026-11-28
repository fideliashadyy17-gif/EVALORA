-- ─── Attendance ────────────────────────────────────────────────────────────
--
-- The brief asked for an attendance module and reported it could not be found
-- in the UI. It could not be found because it did not exist: there was no
-- attendance table, no route and no navigation entry anywhere in the tree.
--
-- This migration adds the storage only. It is additive: no existing table is
-- altered, no row is touched, and nothing here can affect a school's current
-- data. Attendance hangs off `student_enrollments`, which is the single source
-- of truth for "who is in this class this year" — so a roster is never a copy
-- that can drift from the real enrolment.
--
-- Model
--   attendance_sessions : one row per (class, date, session), where session is
--                         morning or afternoon. Two sessions a day is the
--                         common African secondary-school pattern and the brief
--                         requires both.
--   attendance_records  : one row per (session, student). The status is
--                         present / absent / late / excused, which is the set
--                         the brief names.
--
-- Uniqueness is enforced in the database, not only in the form: a class cannot
-- have two morning registers for the same day, and a student cannot appear
-- twice in one register.

create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  session_date date not null,
  session_slot text not null check (session_slot in ('morning', 'afternoon')),
  subject_id uuid references public.subjects(id) on delete set null,
  notes text,
  status text not null default 'open' check (status in ('open', 'submitted', 'locked')),
  recorded_by uuid references public.profiles(id) on delete set null,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One register per class, per day, per slot.
  unique (class_id, session_date, session_slot)
);

create index if not exists idx_attendance_sessions_org_date
  on public.attendance_sessions(organization_id, session_date desc);
create index if not exists idx_attendance_sessions_class
  on public.attendance_sessions(class_id, session_date desc);
create index if not exists idx_attendance_sessions_year
  on public.attendance_sessions(academic_year_id);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  -- Free text for "arrived 20 minutes late", "medical certificate on file".
  reason text,
  minutes_late int check (minutes_late is null or (minutes_late >= 0 and minutes_late <= 1440)),
  marked_by uuid references public.profiles(id) on delete set null,
  marked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A student appears at most once in a given register.
  unique (session_id, student_id)
);

create index if not exists idx_attendance_records_session
  on public.attendance_records(session_id);
create index if not exists idx_attendance_records_student
  on public.attendance_records(student_id);
create index if not exists idx_attendance_records_org
  on public.attendance_records(organization_id);

-- ─── Integrity guards ──────────────────────────────────────────────────────

-- The session and the record must belong to the same organization. Without
-- this, a record could reference a session from another tenant and every
-- subsequent aggregate would mix schools.
create or replace function public.attendance_record_same_org()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  session_org uuid;
  enrolled boolean;
begin
  select organization_id into session_org
  from public.attendance_sessions
  where id = new.session_id;

  if session_org is null then
    raise exception 'attendance session % does not exist', new.session_id;
  end if;

  if session_org <> new.organization_id then
    raise exception 'attendance record organization % does not match its session organization %',
      new.organization_id, session_org;
  end if;

  -- A student can only be marked in a register for a class they are actually
  -- enrolled in. This is what keeps attendance tied to real enrolments rather
  -- than to a hand-maintained list.
  select exists (
    select 1
    from public.attendance_sessions s
    join public.student_enrollments e
      on e.class_id = s.class_id
     and e.student_id = new.student_id
     and e.organization_id = s.organization_id
     and e.status = 'active'
    where s.id = new.session_id
  ) into enrolled;

  if not enrolled then
    raise exception 'student % is not enrolled in the class for session %',
      new.student_id, new.session_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_attendance_record_same_org on public.attendance_records;
create trigger trg_attendance_record_same_org
  before insert or update on public.attendance_records
  for each row execute function public.attendance_record_same_org();

-- Keep `updated_at` truthful on edits (the brief requires controlled edits).
create or replace function public.attendance_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_attendance_sessions_touch on public.attendance_sessions;
create trigger trg_attendance_sessions_touch
  before update on public.attendance_sessions
  for each row execute function public.attendance_touch_updated_at();

drop trigger if exists trg_attendance_records_touch on public.attendance_records;
create trigger trg_attendance_records_touch
  before update on public.attendance_records
  for each row execute function public.attendance_touch_updated_at();

-- ─── Row level security ────────────────────────────────────────────────────
--
-- Reads: any active member of the organization (a homeroom teacher, a year
-- head and an administrator all need to see attendance; the brief asks for
-- reports by class, student, subject and period).
--
-- Writes: the same people who may create content in the organization, i.e.
-- owner / admin / teacher / organizer — reusing `can_create_content` rather
-- than inventing a parallel rule. A locked session is refused by the service
-- layer, which is where the "controlled edits" rule lives.

alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;

drop policy if exists att_sessions_select on public.attendance_sessions;
create policy att_sessions_select on public.attendance_sessions for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());

drop policy if exists att_sessions_write on public.attendance_sessions;
create policy att_sessions_write on public.attendance_sessions for all to authenticated
  using (public.can_create_content(organization_id) or public.is_super_admin())
  with check (public.can_create_content(organization_id) or public.is_super_admin());

drop policy if exists att_records_select on public.attendance_records;
create policy att_records_select on public.attendance_records for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());

drop policy if exists att_records_write on public.attendance_records;
create policy att_records_write on public.attendance_records for all to authenticated
  using (public.can_create_content(organization_id) or public.is_super_admin())
  with check (public.can_create_content(organization_id) or public.is_super_admin());

-- ─── Reporting view ────────────────────────────────────────────────────────
--
-- Per-student totals over any slice the caller can already read. `security_invoker`
-- makes the view obey the caller's RLS on the underlying tables instead of the
-- view owner's, which is what keeps tenant isolation intact for a reporting view.
create or replace view public.attendance_totals
with (security_invoker = true) as
select
  r.organization_id,
  s.class_id,
  s.academic_year_id,
  s.session_date,
  s.session_slot,
  r.student_id,
  count(*) filter (where r.status = 'present') as present_count,
  count(*) filter (where r.status = 'absent') as absent_count,
  count(*) filter (where r.status = 'late') as late_count,
  count(*) filter (where r.status = 'excused') as excused_count,
  count(*) as record_count
from public.attendance_records r
join public.attendance_sessions s on s.id = r.session_id
group by
  r.organization_id, s.class_id, s.academic_year_id,
  s.session_date, s.session_slot, r.student_id;

comment on table public.attendance_sessions is
  'One register per class, day and slot (morning/afternoon). Roster is derived from student_enrollments, never copied.';
comment on table public.attendance_records is
  'One status per student per register: present, absent, late, excused. Insert is refused for a student not enrolled in the class.';
