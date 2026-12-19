-- EVALORA — Competition Certificate Management System (competitions only)
--
-- Additive migration. It never touches the examination certificate / result
-- PDF workflow: no existing table, column, policy or function used by the
-- examination system is modified here. Everything below is scoped to the new
-- competition certification module and is organization-isolated through the
-- same helpers the rest of the platform uses (is_org_member / can_create_content
-- / can_manage_org / is_super_admin).
--
-- Contents:
--   1. certificate_settings       — per-org certificate identity (director,
--                                   HoD, footer, numbering, signatures, QR)
--   2. certificate_templates      — designer templates (elements, photo,
--                                   configurable distinctions)
--   3. certificate_batches        — Option A pre-print production batches
--   4. certificates               — issued certificate records (registry)
--   5. certificate_audit_events   — append-only audit trail
--   6. RBAC keys + role grants    — certificates.view/edit/issue/revoke
--   7. Numbering + one-time public download RPCs (atomic, security definer)
--   8. Private storage buckets    — certificate-docs, certificate-photos

set lock_timeout = '5s';

-- ─── 1. Organization certificate identity ────────────────────────────────
create table if not exists public.certificate_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  director_name text,
  director_title text default 'Director',
  head_name text,
  head_title text default 'Head of Department',
  footer_text text,
  org_code text check (org_code is null or org_code ~ '^[A-Z0-9]{2,10}$'),
  number_prefix text not null default 'EVAL',
  signatures_enabled boolean not null default false,
  director_signature_path text,
  head_signature_path text,
  stamp_path text,
  default_photo_enabled boolean not null default false,
  qr_enabled boolean not null default true,
  public_download_enabled boolean not null default true,
  sequence integer not null default 0 check (sequence >= 0),
  number_year integer not null default extract(year from now())::int,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint certificate_settings_year_check check (number_year between 2000 and 2100)
);

alter table public.certificate_settings enable row level security;

drop policy if exists cert_settings_select on public.certificate_settings;
create policy cert_settings_select on public.certificate_settings for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());
drop policy if exists cert_settings_write on public.certificate_settings;
create policy cert_settings_write on public.certificate_settings for all to authenticated
  using (public.can_manage_org(organization_id) or public.is_super_admin())
  with check (public.can_manage_org(organization_id) or public.is_super_admin());

-- ─── 2. Certificate templates (premium designer) ────────────────────────
-- elements: JSON array of design elements in A4 point coordinates with the
-- origin at the top-left of the page:
--   { id, type: text|image|rect|line|qr, x, y, w, h, ...type-specific }
-- distinctions: ordered award titles indexed by rank position
--   ["Champion", "First Runner-up", "Second Runner-up", "Third Place", ...]
create table if not exists public.certificate_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  orientation text not null default 'landscape' check (orientation in ('landscape','portrait')),
  photo_enabled boolean not null default false,
  elements jsonb not null default '[]'::jsonb,
  distinctions jsonb not null default '[]'::jsonb,
  is_default boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_cert_templates_org
  on public.certificate_templates(organization_id, updated_at desc);

alter table public.certificate_templates enable row level security;
drop policy if exists cert_templates_select on public.certificate_templates;
create policy cert_templates_select on public.certificate_templates for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());
drop policy if exists cert_templates_write on public.certificate_templates;
create policy cert_templates_write on public.certificate_templates for all to authenticated
  using (public.can_create_content(organization_id) or public.is_super_admin())
  with check (public.can_create_content(organization_id) or public.is_super_admin());

-- ─── 3. Option A production batches ─────────────────────────────────────
create table if not exists public.certificate_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  template_id uuid not null references public.certificate_templates(id) on delete restrict,
  competition_id uuid references public.competitions(id) on delete set null,
  event_id uuid references public.competition_events(id) on delete set null,
  phase_id uuid references public.competition_event_phases(id) on delete set null,
  class_id uuid references public.classes(id) on delete set null,
  session_id uuid references public.quiz_sessions(id) on delete set null,
  competition_name text not null,
  phase_title text,
  season text,
  class_name text,
  positions jsonb not null default '[]'::jsonb,
  photo_enabled boolean not null default false,
  status text not null default 'prepared'
    check (status in ('prepared','completed','cancelled')),
  prepared_by uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_cert_batches_org
  on public.certificate_batches(organization_id, created_at desc);
create index if not exists idx_cert_batches_session
  on public.certificate_batches(session_id);

alter table public.certificate_batches enable row level security;
drop policy if exists cert_batches_select on public.certificate_batches;
create policy cert_batches_select on public.certificate_batches for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());
drop policy if exists cert_batches_write on public.certificate_batches;
create policy cert_batches_write on public.certificate_batches for all to authenticated
  using (public.can_create_content(organization_id) or public.is_super_admin())
  with check (public.can_create_content(organization_id) or public.is_super_admin());

-- ─── 4. Issued certificates (registry + archive) ────────────────────────
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  certificate_number text not null unique,
  template_id uuid references public.certificate_templates(id) on delete set null,
  batch_id uuid references public.certificate_batches(id) on delete set null,
  kind text not null default 'preprint' check (kind in ('preprint','live')),
  competition_id uuid references public.competitions(id) on delete set null,
  event_id uuid references public.competition_events(id) on delete set null,
  phase_id uuid references public.competition_event_phases(id) on delete set null,
  class_id uuid references public.classes(id) on delete set null,
  session_id uuid references public.quiz_sessions(id) on delete set null,
  participant_id uuid references public.session_participants(id) on delete set null,
  student_id uuid references public.students(id) on delete set null,
  student_name text not null default '',
  class_name text,
  competition_name text not null,
  phase_title text,
  season text,
  score numeric,
  rank integer check (rank is null or rank >= 1),
  distinction text not null,
  photo_path text,
  photo_transform jsonb,
  pdf_path text,
  overlay_path text,
  status text not null default 'awaiting_results'
    check (status in ('prepared','awaiting_results','generated','issued','printed','publicly_downloaded','reissued','revoked')),
  public_download_used_at timestamptz,
  public_download_count integer not null default 0 check (public_download_count >= 0),
  printed_at timestamptz,
  issued_at timestamptz,
  reissued_from uuid references public.certificates(id) on delete set null,
  revoked_at timestamptz,
  revoked_reason text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_certificates_org
  on public.certificates(organization_id, created_at desc);
create index if not exists idx_certificates_session
  on public.certificates(session_id, rank);
create index if not exists idx_certificates_student
  on public.certificates(student_id);
create index if not exists idx_certificates_batch
  on public.certificates(batch_id);
create index if not exists idx_certificates_status
  on public.certificates(organization_id, status);

-- One active certificate per participant per distinction per session: an
-- authorized correction must go through reissue/revocation, never a silent
-- duplicate. Expression UUID keeps NULL sessions out of the uniqueness.
create unique index if not exists uq_certificates_active_distinction
  on public.certificates (
    organization_id,
    coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(participant_id, '00000000-0000-0000-0000-000000000000'::uuid),
    distinction
  )
  where participant_id is not null
    and status in ('generated','issued','printed','publicly_downloaded');

alter table public.certificates enable row level security;
drop policy if exists cert_records_select on public.certificates;
create policy cert_records_select on public.certificates for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());
-- No INSERT/UPDATE/DELETE policy for authenticated users: every certificate
-- mutation runs through the service-role client inside audited API routes.
-- The public portal never reads this table through PostgREST at all.

-- ─── 5. Append-only audit trail ─────────────────────────────────────────
create table if not exists public.certificate_audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  certificate_id uuid references public.certificates(id) on delete cascade,
  batch_id uuid references public.certificate_batches(id) on delete set null,
  action text not null check (action in (
    'settings_updated','template_saved','template_deleted','batch_prepared',
    'batch_completed','certificates_generated','photo_attached','issued',
    'printed','reprint','revoke','reissue','public_download','public_download_denied'
  )),
  actor_user_id uuid references public.profiles(id) on delete set null,
  actor_kind text not null default 'admin' check (actor_kind in ('admin','public','system')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_cert_audit_org
  on public.certificate_audit_events(organization_id, created_at desc);
create index if not exists idx_cert_audit_cert
  on public.certificate_audit_events(certificate_id, created_at desc);

alter table public.certificate_audit_events enable row level security;
drop policy if exists cert_audit_select on public.certificate_audit_events;
create policy cert_audit_select on public.certificate_audit_events for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());
-- Writes happen only through the service-role client (audited API routes).

-- ─── 6. RBAC: certificate permission keys + role grants ─────────────────
insert into public.access_permissions (key, name, description, category, scope, is_system)
values
  ('certificates.view', 'View Certificates',
   'View competition certificates, the registry and the archive.',
   'Quizzes and live competitions', 'organization', true),
  ('certificates.edit', 'Design Certificates',
   'Manage certificate templates, organization certificate identity and signatures.',
   'Quizzes and live competitions', 'organization', true),
  ('certificates.issue', 'Issue Certificates',
   'Prepare, generate, print and reprint competition certificates.',
   'Quizzes and live competitions', 'organization', true),
  ('certificates.revoke', 'Revoke Certificates',
   'Revoke issued competition certificates.',
   'Quizzes and live competitions', 'organization', true)
on conflict (key) do nothing;

-- Grants: owner/admin everything; organizer + teacher view/issue; founder view.
insert into public.access_role_permissions (role_id, permission_id, granted)
select r.id, p.id, true
from public.access_roles r
join public.access_permissions p
  on p.key in ('certificates.view','certificates.edit','certificates.issue','certificates.revoke')
where r.is_system and r.organization_id is null
  and r.slug in ('org_owner','org_admin')
on conflict (role_id, permission_id) do nothing;

insert into public.access_role_permissions (role_id, permission_id, granted)
select r.id, p.id, true
from public.access_roles r
join public.access_permissions p
  on p.key in ('certificates.view','certificates.issue')
where r.is_system and r.organization_id is null
  and r.slug in ('teacher','organizer')
on conflict (role_id, permission_id) do nothing;

insert into public.access_role_permissions (role_id, permission_id, granted)
select r.id, p.id, true
from public.access_roles r
join public.access_permissions p on p.key = 'certificates.view'
where r.is_system and r.organization_id is null
  and r.slug = 'school_founder'
on conflict (role_id, permission_id) do nothing;

-- ─── 7a. Atomic certificate numbering ───────────────────────────────────
-- EVAL-<ORG>-<YEAR>-COMP-<000001>. One row-level increment per call; the
-- UPDATE takes the row lock, so concurrent issuances cannot share a number.
create or replace function public.next_certificate_number(p_org uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_prefix text;
  v_year int;
  v_seq int;
begin
  if p_org is null then
    raise exception 'organization required';
  end if;

  update public.certificate_settings
     set sequence = case when number_year = extract(year from now())::int
                         then sequence + 1 else 1 end,
         number_year = case when number_year = extract(year from now())::int
                            then number_year else extract(year from now())::int end,
         updated_at = now()
   where organization_id = p_org
   returning coalesce(org_code, 'ORG'), number_prefix,
             number_year, sequence
   into v_code, v_prefix, v_year, v_seq;

  if not found then
    -- First issuance for this organization: create the settings row inline.
    insert into public.certificate_settings (organization_id, org_code, sequence, number_year)
    values (p_org, 'ORG', 1, extract(year from now())::int)
    on conflict (organization_id) do update
      set sequence = public.certificate_settings.sequence + 1, updated_at = now()
    returning coalesce(org_code, 'ORG'), number_prefix, number_year, sequence
    into v_code, v_prefix, v_year, v_seq;
  end if;

  return upper(v_prefix) || '-' || v_code || '-' || v_year::text
         || '-COMP-' || lpad(v_seq::text, 6, '0');
end;
$$;
revoke all on function public.next_certificate_number(uuid) from public, anon, authenticated;

-- ─── 7b. One-time public download (atomic) ──────────────────────────────
-- A single conditional UPDATE is the gate: of N concurrent requests exactly
-- one sees public_download_used_at IS NULL and wins; the rest return
-- already_used. Verification stays available afterwards (status remains
-- verifiable; only the download is consumed).
create or replace function public.consume_certificate_public_download(p_number text)
returns table (
  certificate_id uuid,
  organization_id uuid,
  number text,
  student_name text,
  competition_name text,
  distinction text,
  status text,
  pdf_path text,
  result text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cert public.certificates;
begin
  if p_number is null or length(trim(p_number)) < 6 or length(trim(p_number)) > 64 then
    result := 'not_found';
    return;
  end if;

  select * into v_cert from public.certificates
   where certificate_number = upper(trim(p_number))
   for update;

  if not found then
    result := 'not_found';
    return;
  end if;

  if v_cert.status = 'revoked' then
    result := 'revoked';
    return;
  end if;

  if v_cert.public_download_used_at is not null then
    certificate_id := v_cert.id;
    organization_id := v_cert.organization_id;
    number := v_cert.certificate_number;
    student_name := v_cert.student_name;
    competition_name := v_cert.competition_name;
    distinction := v_cert.distinction;
    status := v_cert.status;
    pdf_path := v_cert.pdf_path;
    result := 'already_used';
    return;
  end if;

  if v_cert.pdf_path is null then
    result := 'not_ready';
    return;
  end if;

  update public.certificates
     set public_download_used_at = now(),
         public_download_count = public_download_count + 1,
         status = 'publicly_downloaded',
         updated_at = now()
   where id = v_cert.id
     and public_download_used_at is null
  returning * into v_cert;

  if v_cert.public_download_used_at is null then
    -- Lost the race to a concurrent request.
    result := 'already_used';
    certificate_id := v_cert.id;
    organization_id := v_cert.organization_id;
    number := v_cert.certificate_number;
    student_name := v_cert.student_name;
    competition_name := v_cert.competition_name;
    distinction := v_cert.distinction;
    status := v_cert.status;
    pdf_path := v_cert.pdf_path;
    return;
  end if;

  insert into public.certificate_audit_events
    (organization_id, certificate_id, action, actor_kind, metadata)
  values (v_cert.organization_id, v_cert.id, 'public_download', 'public',
          jsonb_build_object('number', v_cert.certificate_number));

  certificate_id := v_cert.id;
  organization_id := v_cert.organization_id;
  number := v_cert.certificate_number;
  student_name := v_cert.student_name;
  competition_name := v_cert.competition_name;
  distinction := v_cert.distinction;
  status := v_cert.status;
  pdf_path := v_cert.pdf_path;
  result := 'ok';
  return;
end;
$$;
revoke all on function public.consume_certificate_public_download(text) from public, anon, authenticated;

-- ─── 8. Private storage buckets ─────────────────────────────────────────
insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values
  ('certificate-docs', 'certificate-docs', false,
   ARRAY['application/pdf']::text[], 20971520),
  ('certificate-photos', 'certificate-photos', false,
   ARRAY['image/png','image/jpeg','image/webp']::text[], 8388608)
on conflict (id) do nothing;

-- Path convention: "<organization_id>/<filename>" in both buckets.
drop policy if exists certdocs_read on storage.objects;
create policy certdocs_read on storage.objects for select to authenticated
  using (
    bucket_id = 'certificate-docs'
    and (public.is_super_admin()
         or public.is_org_member(((storage.foldername(name))[1])::uuid))
  );
drop policy if exists certdocs_insert on storage.objects;
create policy certdocs_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'certificate-docs'
    and (public.is_super_admin()
         or public.can_create_content(((storage.foldername(name))[1])::uuid))
  );
drop policy if exists certdocs_delete on storage.objects;
create policy certdocs_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'certificate-docs'
    and (public.is_super_admin()
         or public.can_manage_org(((storage.foldername(name))[1])::uuid))
  );

drop policy if exists certphotos_read on storage.objects;
create policy certphotos_read on storage.objects for select to authenticated
  using (
    bucket_id = 'certificate-photos'
    and (public.is_super_admin()
         or public.is_org_member(((storage.foldername(name))[1])::uuid))
  );
drop policy if exists certphotos_insert on storage.objects;
create policy certphotos_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'certificate-photos'
    and (public.is_super_admin()
         or public.can_create_content(((storage.foldername(name))[1])::uuid))
  );
drop policy if exists certphotos_delete on storage.objects;
create policy certphotos_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'certificate-photos'
    and (public.is_super_admin()
         or public.can_manage_org(((storage.foldername(name))[1])::uuid))
  );
-- No public (anon) policy on either bucket: certificate PDFs and student
-- photographs are never reachable without an authenticated organization
-- session, except through the audited one-time public download route.
