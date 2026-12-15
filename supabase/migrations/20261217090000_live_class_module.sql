-- EVALORA LIVE CLASS — dedicated module schema (additive only).
-- REVISED for production approval: security corrections 1–6 applied.
--
-- 8 module tables (unchanged architecture):
--   live_classes, live_class_invitations, live_class_participants,
--   live_class_attendance, live_class_messages,
--   live_class_whiteboard_documents, live_class_recordings, live_class_events
-- plus ONE server-only credential store:
--   live_class_participant_credentials   (correction 1: access tokens never
--     live on the participant row, so no client SELECT can ever expose them)
--
-- Security model:
--   * RLS grants SELECT to the minimum audience per table; ALL writes happen
--     in server routes through the service-role client only.
--   * Explicit GRANT/REVOKE statements override Supabase's default
--     ALL-for-authenticated privileges (correction 5).
--   * Composite foreign keys guarantee every child row's participant belongs
--     to the same class (correction 4).
--   * Recording visibility requires verified attendance, not invitation or
--     waiting status (correction 3). Attended students read ONLY the
--     playback-metadata safe view — internal fields (storage_path, egress_id,
--     error) stay on the base table for teachers/admins/server (final
--     correction 1).
--   * Students never SELECT the participant base table; they read a minimal
--     safe view instead (correction 2).
--   * Chat and whiteboard require ADMITTED status for live access; invited
--     and waiting participants are denied, and former participants get an
--     explicitly scoped read-only historical permission after the class ends
--     (final correction 2).
-- No existing table, policy, or workflow is touched.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. live_classes
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_classes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  description text check (description is null or char_length(description) <= 4000),
  format text not null default 'group' check (format in ('tutoring', 'group')),
  subject text check (subject is null or char_length(subject) <= 120),
  scheduled_at timestamptz,
  duration_minutes integer not null default 60 check (duration_minutes between 5 and 600),
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'waiting', 'live', 'completed', 'cancelled')),
  room_name text not null unique check (room_name like 'class-%'),
  settings jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index live_classes_org_status_idx on public.live_classes (organization_id, status);
create index live_classes_org_schedule_idx on public.live_classes (organization_id, scheduled_at);
create index live_classes_creator_idx on public.live_classes (created_by, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────
-- 2. live_class_invitations
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_invitations (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  email text,
  expires_at timestamptz,
  revoked_at timestamptz,
  max_uses integer check (max_uses is null or max_uses > 0),
  uses integer not null default 0 check (uses >= 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index live_class_invitations_class_idx on public.live_class_invitations (class_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────
-- 3. live_class_participants  (NO access token on this row — correction 1)
--    Composite unique (id, class_id) is the parent half of every
--    same-class composite foreign key (correction 4).
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_participants (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  guest_name text,
  display_name text not null check (char_length(display_name) between 1 and 120),
  role text not null default 'student' check (role in ('teacher', 'student')),
  status text not null default 'invited'
    check (status in ('invited', 'waiting', 'admitted', 'denied', 'removed', 'left')),
  identity text not null,
  can_speak boolean not null default false,
  can_video boolean not null default false,
  can_whiteboard boolean not null default false,
  hand_raised boolean not null default false,
  first_joined_at timestamptz,
  last_left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, identity),
  constraint live_class_participants_id_class_uq unique (id, class_id),
  -- Guests (no user account) must provide a captured name.
  constraint live_class_guest_name_required
    check (role = 'teacher' or user_id is not null or guest_name is not null)
);

create index live_class_participants_class_idx on public.live_class_participants (class_id, status);
create index live_class_participants_user_idx on public.live_class_participants (user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 4. live_class_participant_credentials — SERVER-ONLY (correction 1).
--    One row per participant; the join/token routes are the only readers.
--    RLS is enabled with ZERO policies: anon and authenticated are denied
--    outright (deny-by-default), and explicit privileges below grant them
--    nothing. Only the service-role client (bypasses RLS) reads this table.
--    Composite FK guarantees the credential's class matches its participant.
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_participant_credentials (
  participant_id uuid primary key references public.live_class_participants (id) on delete cascade,
  class_id uuid not null references public.live_classes (id) on delete cascade,
  access_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  constraint live_class_credentials_participant_class_fk
    foreign key (participant_id, class_id)
    references public.live_class_participants (id, class_id)
    on delete cascade
);

-- ─────────────────────────────────────────────────────────────────────────
-- 5. live_class_attendance — composite FK: participant must belong to class
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_attendance (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  participant_id uuid not null,
  joins integer not null default 0 check (joins >= 0),
  total_seconds bigint not null default 0 check (total_seconds >= 0),
  first_joined_at timestamptz,
  last_left_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint live_class_attendance_participant_uq unique (participant_id),
  constraint live_class_attendance_participant_class_fk
    foreign key (participant_id, class_id)
    references public.live_class_participants (id, class_id)
    on delete cascade
);

create index live_class_attendance_class_idx on public.live_class_attendance (class_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 6. live_class_messages — composite FK (correction 4)
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_messages (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  participant_id uuid not null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  constraint live_class_messages_participant_class_fk
    foreign key (participant_id, class_id)
    references public.live_class_participants (id, class_id)
    on delete cascade
);

create index live_class_messages_class_idx on public.live_class_messages (class_id, created_at);

-- ─────────────────────────────────────────────────────────────────────────
-- 7. live_class_whiteboard_documents
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_whiteboard_documents (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  page integer not null default 1 check (page between 1 and 20),
  document jsonb not null default '{"strokes": []}'::jsonb,
  version integer not null default 1 check (version > 0),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (class_id, page)
);

create index live_class_whiteboard_class_idx on public.live_class_whiteboard_documents (class_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 8. live_class_recordings
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_recordings (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  egress_id text unique,
  status text not null default 'pending'
    check (status in ('pending', 'starting', 'active', 'processing', 'completed', 'failed')),
  error text,
  storage_path text,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index live_class_recordings_class_idx on public.live_class_recordings (class_id, created_at desc);
create index live_class_recordings_status_idx on public.live_class_recordings (status);

-- ─────────────────────────────────────────────────────────────────────────
-- 9. live_class_events — composite FK when a participant is attached
--    (MATCH SIMPLE: participant_id NULL is allowed and skips the check)
-- ─────────────────────────────────────────────────────────────────────────
create table public.live_class_events (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  participant_id uuid,
  event text not null check (char_length(event) between 1 and 64),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint live_class_events_participant_class_fk
    foreign key (participant_id, class_id)
    references public.live_class_participants (id, class_id)
    on delete cascade
);

create index live_class_events_class_idx on public.live_class_events (class_id, created_at desc);

-- Realtime for chat + teacher roster (students receive roster updates from
-- server routes / data channels because they have no base-table SELECT).
do $$
begin
  begin alter publication supabase_realtime add table public.live_class_messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_class_participants; exception when duplicate_object then null; end;
end $$;

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────
alter table public.live_classes enable row level security;
alter table public.live_class_invitations enable row level security;
alter table public.live_class_participants enable row level security;
alter table public.live_class_participant_credentials enable row level security;
alter table public.live_class_attendance enable row level security;
alter table public.live_class_messages enable row level security;
alter table public.live_class_whiteboard_documents enable row level security;
alter table public.live_class_recordings enable row level security;
alter table public.live_class_events enable row level security;

-- Helper: caller is an invited/waiting/admitted/left participant of a class.
-- SECURITY DEFINER so policies can read participants while the caller has no
-- base-table SELECT. Read-only predicate; returns boolean only; parameterized
-- on a single uuid — cannot leak data or be abused to bypass authorization.
create or replace function public.is_live_class_participant(p_class uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.live_class_participants p
    where p.class_id = p_class
      and p.user_id = auth.uid()
      and p.status in ('invited', 'waiting', 'admitted', 'left')
  );
$$;

-- Helper: caller may create/manage classes in the org (teacher set).
create or replace function public.can_teach_live_class(p_org uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.is_super_admin()
    or coalesce(public.org_role(p_org) = any (array['owner','admin','teacher','organizer']), false);
$$;

-- Helper (correction 3): VERIFIED ATTENDANCE for recording access.
-- Requires an attendance row with at least one real join for a participant
-- of the caller in that class, and the participant must not have been
-- denied/removed/never-admitted — invitation or waiting status grants
-- nothing.
create or replace function public.has_attended_live_class(p_class uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1
    from public.live_class_attendance a
    join public.live_class_participants p on p.id = a.participant_id
    where a.class_id = p_class
      and p.class_id = p_class
      and p.user_id = auth.uid()
      and a.joins > 0
      and coalesce(a.first_joined_at, a.last_left_at) is not null
      and p.status in ('admitted', 'left')
  );
$$;

-- Helper (final correction 2 + final check): LIVE interaction requires BOTH
-- an ADMITTED participant AND the class itself being in the exact active
-- lifecycle state from the schema CHECK: status = 'live'. Invited and
-- waiting students never read live chat/whiteboard; a `left` participant
-- gains no new live interaction; and no participant reaches live content
-- while the class is draft/scheduled/waiting/completed/cancelled.
create or replace function public.can_use_live_class_room(p_class uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1
    from public.live_class_participants p
    join public.live_classes c on c.id = p.class_id
    where p.class_id = p_class
      and p.user_id = auth.uid()
      and p.status = 'admitted'
      and c.status = 'live'
  );
$$;

-- Helper (final correction 2): HISTORICAL read-only access — only former
-- participants who left in good standing may read chat/whiteboard history
-- once the class has ended. Removed/denied/invited/waiting never match, and
-- this helper grants no write capability of any kind.
create or replace function public.can_read_live_class_history(p_class uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1
    from public.live_class_participants p
    join public.live_classes c on c.id = p.class_id
    where p.class_id = p_class
      and p.user_id = auth.uid()
      and p.status = 'left'
      and c.status in ('completed', 'cancelled')
  );
$$;

-- ── live_classes ─────────────────────────────────────────────────────────
-- Teachers/admins see their org's classes; students see ONLY classes they
-- are (or were) a participant of — org membership alone never reveals a
-- class a student was not invited to, and removed participants lose it.
create policy lc_select on public.live_classes for select to authenticated
  using (
    public.is_super_admin()
    or public.can_teach_live_class(organization_id)
    or public.is_live_class_participant(id)
  );

-- ── invitations: organizers only; students never read tokens via RLS ─────
create policy lci_select on public.live_class_invitations for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.live_classes c
      where c.id = class_id and public.can_teach_live_class(c.organization_id)
    )
  );

-- ── participants base table (correction 2): TEACHERS/ADMINS ONLY.
--    Students have NO direct SELECT here at all — they read the minimal
--    live_class_participants_safe view defined below. This row contains
--    identity + moderation fields but never an access token (correction 1).
create policy lcp_select on public.live_class_participants for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.live_classes c
      where c.id = class_id and public.can_teach_live_class(c.organization_id)
    )
  );

-- ── credentials: NO POLICY — deny-by-default for anon and authenticated ──

-- ── attendance: organizers only (student privacy) ────────────────────────
create policy lca_select on public.live_class_attendance for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.live_classes c
      where c.id = class_id and public.can_teach_live_class(c.organization_id)
    )
  );

-- ── messages: participants of that class only ────────────────────────────
create policy lcm_select on public.live_class_messages for select to authenticated
  using (
    public.is_super_admin()
    or public.can_use_live_class_room(class_id)
    or public.can_read_live_class_history(class_id)
    or exists (
      select 1 from public.live_classes c
      where c.id = class_id
        and (c.created_by = auth.uid() or public.can_teach_live_class(c.organization_id))
    )
  );

-- ── whiteboard: participants of that class only ──────────────────────────
create policy lcw_select on public.live_class_whiteboard_documents for select to authenticated
  using (
    public.is_super_admin()
    or public.can_use_live_class_room(class_id)
    or public.can_read_live_class_history(class_id)
    or exists (
      select 1 from public.live_classes c
      where c.id = class_id and public.can_teach_live_class(c.organization_id)
    )
  );

-- ── recordings base table (final correction 1): TEACHERS/ADMINS ONLY.
--    Internal fields (storage_path, egress_id, error, processing detail)
--    never leave the base table for students. Attended students read the
--    playback-metadata-only safe view defined with the other views below.
create policy lcr_select on public.live_class_recordings for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.live_classes c
      where c.id = class_id and public.can_teach_live_class(c.organization_id)
    )
  );

-- ── events: organizers only ──────────────────────────────────────────────
create policy lce_select on public.live_class_events for select to authenticated
  using (
    public.is_super_admin()
    or exists (
      select 1 from public.live_classes c
      where c.id = class_id and public.can_teach_live_class(c.organization_id)
    )
  );

-- ─────────────────────────────────────────────────────────────────────────
-- SAFE ROSTER VIEW (correction 2)
-- Minimal participant information for classmates: no identity, no guest
-- name field, no user_id column, no timestamps of record creation, no
-- credential of any kind. Row filter is embedded (definer view): only rows
-- of classes the caller participates in, or classes the caller may teach.
-- ─────────────────────────────────────────────────────────────────────────
create view public.live_class_participants_safe as
  select
    p.id,
    p.class_id,
    p.display_name,
    p.role,
    p.status,
    p.hand_raised,
    p.can_speak,
    p.can_video,
    p.can_whiteboard,
    p.first_joined_at,
    p.last_left_at,
    (p.user_id = auth.uid()) as is_self
  from public.live_class_participants p
  where public.is_super_admin()
     or public.is_live_class_participant(p.class_id)
     or exists (
          select 1 from public.live_classes c
          where c.id = p.class_id and public.can_teach_live_class(c.organization_id)
        );

-- ─────────────────────────────────────────────────────────────────────────
-- SAFE RECORDINGS VIEW (final correction 1)
-- Attended students (and teachers) get ONLY playback metadata: identifier,
-- class, status, duration, timestamps. storage_path, egress_id and error are
-- deliberately absent — students cannot read internal storage/processing
-- details, and playback URLs are produced exclusively by an authorized
-- server route that checks attendance before signing a short-lived URL.
-- ─────────────────────────────────────────────────────────────────────────
create view public.live_class_recordings_safe as
  select
    r.id,
    r.class_id,
    r.status,
    r.duration_seconds,
    r.started_at,
    r.completed_at,
    r.created_at
  from public.live_class_recordings r
  where public.is_super_admin()
     or public.has_attended_live_class(r.class_id)
     or exists (
          select 1 from public.live_classes c
          where c.id = r.class_id and public.can_teach_live_class(c.organization_id)
        );

-- ─────────────────────────────────────────────────────────────────────────
-- EXPLICIT PRIVILEGES (correction 5)
-- Supabase default privileges give anon/authenticated ALL on new tables;
-- these statements run last and reduce every Live Class table to exactly
-- the intended surface. Writes are physically impossible from clients —
-- even before RLS is evaluated — and all writes stay in validated server
-- routes using the service-role client.
-- ─────────────────────────────────────────────────────────────────────────
revoke all on public.live_classes,
             public.live_class_invitations,
             public.live_class_participants,
             public.live_class_participant_credentials,
             public.live_class_attendance,
             public.live_class_messages,
             public.live_class_whiteboard_documents,
             public.live_class_recordings,
             public.live_class_events
  from anon, authenticated;

grant select on public.live_classes,
                public.live_class_invitations,
                public.live_class_participants,
                public.live_class_attendance,
                public.live_class_messages,
                public.live_class_whiteboard_documents,
                public.live_class_recordings,
                public.live_class_events
  to authenticated;
-- NOTE: no SELECT grant on live_class_participant_credentials — clients
-- have no table privilege on it at all.

revoke all on public.live_class_participants_safe from PUBLIC, anon, authenticated;
grant select on public.live_class_participants_safe to authenticated;

revoke all on public.live_class_recordings_safe from PUBLIC, anon, authenticated;
grant select on public.live_class_recordings_safe to authenticated;
-- The view is a simple (auto-updatable) projection, so write privileges on
-- the view itself are the only thing standing between a client INSERT and
-- the view owner's rights on the base table. They are revoked explicitly
-- for PUBLIC, anon and authenticated: clients can only ever SELECT.

-- Helper functions: no PUBLIC/anonymous execute; only authenticated (RLS
-- evaluation needs it) and service_role (server routes). All are
-- security definer, stable, single-uuid parameters, boolean results only.
revoke execute on function public.is_live_class_participant(uuid),
                         public.can_teach_live_class(uuid),
                         public.has_attended_live_class(uuid),
                         public.can_use_live_class_room(uuid),
                         public.can_read_live_class_history(uuid)
  from public, anon;
grant execute on function public.is_live_class_participant(uuid),
                          public.can_teach_live_class(uuid),
                          public.has_attended_live_class(uuid),
                          public.can_use_live_class_room(uuid),
                          public.can_read_live_class_history(uuid)
  to authenticated, service_role;
