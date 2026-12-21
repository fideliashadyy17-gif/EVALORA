-- Cycle 2: (1) DOCX/XLSX as first-class deliverable formats, (2) truthful
-- live execution progress — a per-submission record the composer polls while
-- the assistant runs. Progress rows are written only by the service-role
-- engine at REAL execution points (planning, each step, authoring, QC,
-- delivery); members read their own rows.

-- ── Deliverable formats ────────────────────────────────────────────────────
alter table public.ai_deliverables
  add column if not exists format text not null default 'pdf';

update storage.buckets
set allowed_mime_types = array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]
where id = 'ai-documents';

-- ── Live execution progress ────────────────────────────────────────────────
create table if not exists public.ai_execution_progress (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  status text not null default 'running',
  stage text not null,
  detail text,
  steps_total integer,
  steps_done integer,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_execution_progress_user
  on public.ai_execution_progress(user_id, updated_at desc);
create index if not exists idx_ai_execution_progress_org
  on public.ai_execution_progress(organization_id, updated_at desc);

comment on table public.ai_execution_progress is
  'Live execution stages for one assistant submission (id = the composer''s requestId): written only at real execution points by the service-role engine, readable only by the user who submitted, polled by the composer while the turn is running.';

alter table public.ai_execution_progress enable row level security;

drop policy if exists ai_execution_progress_select on public.ai_execution_progress;
create policy ai_execution_progress_select on public.ai_execution_progress for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());
-- No insert/update policy for authenticated users on purpose: only the
-- service-role engine writes progress (RLS is bypassed by the admin client).
