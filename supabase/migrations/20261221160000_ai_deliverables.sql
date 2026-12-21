-- AI deliverables: complete files the assistant produces (documents, reports)
-- — stored privately per organization, served through an authenticated
-- download route. A deliverable row exists only after the produced file
-- passed validation; the AI engine writes rows and objects with the service
-- role, members read through RLS.
--
-- Bucket: private, PDF-only for this first production cycle (other formats
-- extend the mime list when their generator lands).

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('ai-documents', 'ai-documents', false, array['application/pdf'], 10485760)
on conflict (id) do nothing;

create table if not exists public.ai_deliverables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  tool text not null,
  title text not null,
  filename text not null,
  path text not null,
  bytes integer not null,
  pages integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_deliverables_org
  on public.ai_deliverables(organization_id, created_at desc);

comment on table public.ai_deliverables is
  'Files produced by the AI assistant (documents/reports): one row per validated, downloadable artifact. The file lives in the private ai-documents bucket under the organization folder; rows are readable by organization members, written only by the service-role engine.';

alter table public.ai_deliverables enable row level security;

drop policy if exists ai_deliverables_select on public.ai_deliverables;
drop policy if exists ai_deliverables_insert on public.ai_deliverables;

-- Members of the owning organization (and the platform owner) may see the
-- deliverables of their tenant — the download route double-checks the same
-- rule server-side before streaming any object.
create policy ai_deliverables_select on public.ai_deliverables for select to authenticated
  using (public.is_org_member(organization_id) or public.is_super_admin());
create policy ai_deliverables_insert on public.ai_deliverables for insert to authenticated
  with check (public.is_org_member(organization_id) or public.is_super_admin());
