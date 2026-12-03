-- ═══════════════════════════════════════════════════════════════════════
-- EVALORA — examination security interruptions and authorised recovery
--
-- A supported native interruption (Windows lockdown-window focus loss,
-- minimization, hiding, or full-screen exit) closes the current attempt as
-- `auto_submitted` for a SECURITY reason. This is deliberately separate from
-- the clock: migration 0063 still rejects an automatic submission before the
-- official deadline unless the row carries the security reason written by the
-- server.
--
-- The incident is deduplicated per attempt, keeps the server-calculated
-- remaining seconds, and is resolved only by an explicit administrator action:
--
--   * CONTINUE EXAM restores the SAME attempt with a server deadline of
--     `now + remaining_seconds_at_automatic_submission`; answers, question
--     order, start and attempt number are untouched.
--   * RESTART EXAM creates a NEW attempt under the existing multi-attempt
--     rules (migration 0076) and leaves the old attempt, answers, incident and
--     audit history in place.
--
-- Students have no write policy on the incident/action tables. All mutations
-- go through server routes using the service role plus application RBAC.
-- ═══════════════════════════════════════════════════════════════════════

set lock_timeout = '5s';

-- ─── 1. Attempt security state ─────────────────────────────────────────
alter table public.exam_attempts
  add column if not exists security_reason text,
  add column if not exists security_submitted_at timestamptz,
  add column if not exists security_remaining_seconds integer,
  add column if not exists security_resume_question integer,
  add column if not exists security_deadline_at timestamptz,
  add column if not exists security_resume_count integer not null default 0,
  add column if not exists security_last_action text,
  add column if not exists security_last_action_at timestamptz,
  add column if not exists security_last_action_by uuid;

alter table public.exam_attempts
  drop constraint if exists exam_attempts_security_reason_check;
alter table public.exam_attempts
  add constraint exam_attempts_security_reason_check
  check (security_reason is null or security_reason in (
    'WINDOW_FOCUS_LOST', 'WINDOW_MINIMIZED', 'WINDOW_HIDDEN',
    'FULLSCREEN_EXIT', 'EXAM_WINDOW_INTERRUPTED'
  ));

alter table public.exam_attempts
  drop constraint if exists exam_attempts_security_remaining_check;
alter table public.exam_attempts
  add constraint exam_attempts_security_remaining_check
  check (security_remaining_seconds is null or security_remaining_seconds >= 0);

alter table public.exam_attempts
  drop constraint if exists exam_attempts_security_last_action_check;
alter table public.exam_attempts
  add constraint exam_attempts_security_last_action_check
  check (security_last_action is null or security_last_action in ('continue', 'restart'));

comment on column public.exam_attempts.security_reason is
  'Set only by the server security procedure. The attempt was auto-submitted because the native lockdown window was interrupted, not because the clock expired.';
comment on column public.exam_attempts.security_remaining_seconds is
  'Server-calculated seconds left at the security submission. CONTINUE EXAM restores exactly this much time.';
comment on column public.exam_attempts.security_resume_question is
  'One-based question position reported by the candidate presence heartbeat at the security submission.';
comment on column public.exam_attempts.security_deadline_at is
  'Authoritative deadline after an administrator CONTINUE EXAM. Overrides the ordinary duration/window formula while set.';

-- ─── 2. Deduplicated incidents ─────────────────────────────────────────
create table if not exists public.exam_security_incidents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  candidate_id uuid not null references public.exam_candidates(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  reason text not null check (reason in (
    'WINDOW_FOCUS_LOST', 'WINDOW_MINIMIZED', 'WINDOW_HIDDEN',
    'FULLSCREEN_EXIT', 'EXAM_WINDOW_INTERRUPTED'
  )),
  source text not null default 'lockdown_native'
    check (source in ('lockdown_native', 'lockdown_renderer')),
  status text not null default 'open' check (status in ('open', 'continued', 'restarted')),
  detected_at timestamptz not null,
  submitted_at timestamptz not null,
  remaining_seconds integer not null check (remaining_seconds >= 0),
  event_count integer not null default 1 check (event_count >= 1),
  last_event_id uuid,
  last_detected_at timestamptz,
  resolution_action text check (resolution_action is null or resolution_action in ('continue', 'restart')),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  resolution_attempt_id uuid references public.exam_attempts(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One security incident per interrupted attempt. Repeated native signals for
-- the same attempt update event_count instead of creating duplicate rows.
create unique index if not exists uq_exam_security_incident_attempt
  on public.exam_security_incidents(attempt_id);
create index if not exists idx_exam_security_incidents_org
  on public.exam_security_incidents(organization_id, status, created_at desc);
create index if not exists idx_exam_security_incidents_exam
  on public.exam_security_incidents(exam_id, created_at desc);
create index if not exists idx_exam_security_incidents_candidate
  on public.exam_security_incidents(candidate_id, created_at desc);

-- Every administrator decision is append-only evidence. `audit_logs` receives
-- the same action for the platform-wide audit trail; this table keeps the
-- examination-specific chain queryable next to the incident.
create table if not exists public.exam_security_actions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  incident_id uuid not null references public.exam_security_incidents(id) on delete cascade,
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  candidate_id uuid not null references public.exam_candidates(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('continue', 'restart')),
  resulting_attempt_id uuid references public.exam_attempts(id) on delete set null,
  remaining_seconds integer not null check (remaining_seconds >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_exam_security_actions_incident
  on public.exam_security_actions(incident_id, created_at desc);
create index if not exists idx_exam_security_actions_org
  on public.exam_security_actions(organization_id, created_at desc);

-- Integrity: the incident's tenant/exam/attempt/candidate must agree. Written
-- by the server, but the database refuses a mismatched row.
create or replace function public.guard_exam_security_incident()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_exam_org uuid;
  v_attempt_exam uuid;
  v_attempt_candidate uuid;
  v_candidate_exam uuid;
begin
  select organization_id into v_exam_org from public.exams where id = new.exam_id;
  if not found then raise exception 'Examination not found.'; end if;
  if new.organization_id is distinct from v_exam_org then
    raise exception 'A security incident must belong to the examination organization.';
  end if;

  select exam_id, candidate_id into v_attempt_exam, v_attempt_candidate
    from public.exam_attempts where id = new.attempt_id;
  if not found then raise exception 'Attempt not found.'; end if;
  if v_attempt_exam is distinct from new.exam_id
     or v_attempt_candidate is distinct from new.candidate_id then
    raise exception 'The incident attempt does not belong to this examination candidate.';
  end if;

  select exam_id into v_candidate_exam from public.exam_candidates where id = new.candidate_id;
  if not found then raise exception 'Candidate not found.'; end if;
  if v_candidate_exam is distinct from new.exam_id then
    raise exception 'The candidate does not belong to this examination.';
  end if;

  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_guard_exam_security_incident on public.exam_security_incidents;
create trigger trg_guard_exam_security_incident
  before insert or update on public.exam_security_incidents
  for each row execute function public.guard_exam_security_incident();

-- ─── 3. RLS: staff may read their tenant; only service role writes ─────
alter table public.exam_security_incidents enable row level security;
alter table public.exam_security_actions enable row level security;

drop policy if exists esi_staff_select on public.exam_security_incidents;
create policy esi_staff_select on public.exam_security_incidents for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.exams e
      where e.id = exam_id
        and coalesce(public.org_role(e.organization_id) in
          ('owner','admin','teacher','organizer','corrector','supervisor'), false)
    )
  );

drop policy if exists esa_staff_select on public.exam_security_actions;
create policy esa_staff_select on public.exam_security_actions for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.exams e
      where e.id = exam_id
        and coalesce(public.org_role(e.organization_id) in
          ('owner','admin','teacher','organizer','corrector','supervisor'), false)
    )
  );

-- No INSERT/UPDATE/DELETE policy is created for `authenticated`: a student
-- cannot create, resolve, continue or restart through direct PostgREST.

-- ─── 4. The security deadline participates in the authoritative rule ───
create or replace function public.exam_attempts_set_authoritative_deadline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duration int;
  v_ends_at timestamptz;
  v_computed timestamptz;
begin
  -- A genuine new start/extension invalidates a previous security-resume
  -- deadline. A CONTINUE statement only writes security_deadline_at/status, so
  -- the preserved remaining time is kept.
  if tg_op = 'UPDATE'
     and (new.started_at is distinct from old.started_at
          or new.extension_minutes is distinct from old.extension_minutes
          or new.exam_id is distinct from old.exam_id)
     and new.security_deadline_at is not distinct from old.security_deadline_at then
    new.security_deadline_at := null;
  end if;

  select e.duration_minutes, e.ends_at
    into v_duration, v_ends_at
    from public.exams e
   where e.id = new.exam_id;

  v_computed := public.exam_attempt_deadline_at(
    new.started_at,
    v_duration,
    v_ends_at,
    new.extension_minutes
  );
  new.deadline_at := coalesce(new.security_deadline_at, v_computed);
  return new;
end $$;

drop trigger if exists exam_attempts_authoritative_deadline on public.exam_attempts;
create trigger exam_attempts_authoritative_deadline
  before insert or update of started_at, extension_minutes, exam_id, security_deadline_at
  on public.exam_attempts
  for each row execute function public.exam_attempts_set_authoritative_deadline();

-- ─── 5. Allow ONLY the server-marked security closure before deadline ───
create or replace function public.exam_attempts_guard_premature_auto_submit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deadline timestamptz;
begin
  if new.status <> 'auto_submitted' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'auto_submitted' then
    return new;
  end if;

  -- The security procedure is the one non-clock closure. It must carry the
  -- complete server-written security record; a bare status/reason pair is not
  -- enough to bypass the ordinary deadline protection.
  if new.security_reason is not null then
    if new.security_submitted_at is null or new.security_remaining_seconds is null then
      raise exception
        'Automatic security submission refused: attempt % has an incomplete security record.',
        new.id
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  select coalesce(
           new.security_deadline_at,
           public.exam_attempt_deadline_at(new.started_at, e.duration_minutes, e.ends_at, new.extension_minutes)
         )
    into v_deadline
    from public.exams e
   where e.id = new.exam_id;
  if v_deadline is null then
    raise exception
      'Automatic submission refused: attempt % has no computable official deadline.',
      new.id
      using errcode = 'check_violation',
            hint = 'Set exams.duration_minutes or exams.ends_at before relying on automatic submission.';
  end if;

  if now() < v_deadline then
    raise exception
      'Automatic submission refused: attempt % is still within its official time (deadline %).',
      new.id, v_deadline
      using errcode = 'check_violation',
            hint = 'An attempt may only be submitted automatically at or after its official deadline.';
  end if;

  return new;
end $$;

drop trigger if exists exam_attempts_no_premature_auto_submit on public.exam_attempts;
create trigger exam_attempts_no_premature_auto_submit
  before insert or update of status on public.exam_attempts
  for each row execute function public.exam_attempts_guard_premature_auto_submit();