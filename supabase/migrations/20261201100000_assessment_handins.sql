-- ─── Per-student hand-in state for assessments ─────────────────────────────
--
-- `assessment_contributions.submission_state` answers one question for the
-- whole assessment: "was this work expected, and did it arrive?" For a
-- homework set to a class that is not enough. One student hands in on Friday,
-- another is ill, a third is two days late — and the deadline and the late
-- arithmetic belong to each of them.
--
-- NULLABILITY IS THE POINT. `assessment_contribution_scores.score` is NOT NULL
-- with `check (score >= 0)`, so a student who handed in but has not been marked
-- cannot have a row there. Hand-in state therefore cannot live on the scores
-- table without inventing a zero for an unmarked child — which is exactly the
-- bug the gradebook was built to avoid. It gets its own row, and its own table.
--
-- Deliberately NOT added: a second homework mechanism, a second scoring table,
-- or a parallel assignment. This is the missing per-student dimension of a
-- column that already exists. An assessment with no deadline keeps
-- `not_required` and this table stays empty for it, so every existing
-- behaviour is unchanged.
--
-- Additive only: one new table, no column removed, no row rewritten.

create table if not exists public.assessment_handins (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contribution_id uuid not null references public.assessment_contributions(id) on delete cascade,
  student_id      uuid not null references public.students(id) on delete cascade,
  -- Same vocabulary as the assessment-level column, so the two can never drift
  -- apart into two different ideas of "handed in".
  state           text not null check (state in (
    'expected', 'submitted', 'late', 'missed', 'returned'
  )),
  handed_in_at    timestamptz,
  returned_at     timestamptz,
  note            text check (note is null or char_length(note) <= 500),
  recorded_by     uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- One hand-in record per student per assessment: a correction updates this
  -- row and is written to the audit trail, it never duplicates the student.
  constraint uq_assessment_handin_student unique (contribution_id, student_id),
  -- A returned paper must say when it went back, and a hand-in must say when it
  -- arrived. Stating it here means the UI, an import and the AI inherit it.
  constraint ck_assessment_handin_times check (
    (state in ('submitted', 'late', 'returned') and handed_in_at is not null)
    or (state in ('expected', 'missed') and handed_in_at is null)
  ),
  constraint ck_assessment_handin_returned check (
    (state = 'returned' and returned_at is not null)
    or (state <> 'returned')
  )
);

comment on table public.assessment_handins is
  'Per-student hand-in state for one assessment. Lives apart from scores because a score is NOT NULL: recording "handed in, not yet marked" there would require inventing a mark.';

create index if not exists idx_assessment_handins_contribution
  on public.assessment_handins (contribution_id, state);
create index if not exists idx_assessment_handins_student
  on public.assessment_handins (organization_id, student_id, updated_at desc);

-- RLS: same posture as every assessment table. No client write policy exists;
-- all writes run through the server with the service role AFTER
-- authorizeAssessmentActor("edit"), which is the authorization.
alter table public.assessment_handins enable row level security;

-- Read policy reuses the predicate the assessment tables already use, rather
-- than inventing a second idea of "may read this organization's marks".
-- (There is no `memberships` table on this platform: membership lives in
-- `organization_members`, and the predicate itself is
-- `can_read_assessment_contributions`.)
drop policy if exists assessment_handins_read on public.assessment_handins;
create policy assessment_handins_read on public.assessment_handins
  for select using (public.can_read_assessment_contributions(organization_id));

-- Tenant integrity: a hand-in may not point at an assessment or a student from
-- another organization, even if both ids are individually valid.
create or replace function public.guard_assessment_handin_tenant()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.assessment_contributions c
    where c.id = new.contribution_id and c.organization_id = new.organization_id
  ) then
    raise exception 'hand-in contribution does not belong to this organization';
  end if;
  if not exists (
    select 1 from public.students s
    where s.id = new.student_id and s.organization_id = new.organization_id
  ) then
    raise exception 'hand-in student does not belong to this organization';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assessment_handin_tenant on public.assessment_handins;
create trigger trg_assessment_handin_tenant
  before insert or update on public.assessment_handins
  for each row execute function public.guard_assessment_handin_tenant();

create or replace function public.assessment_handin_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_assessment_handin_touch on public.assessment_handins;
create trigger trg_assessment_handin_touch
  before update on public.assessment_handins
  for each row execute function public.assessment_handin_touch_updated_at();

-- ─── Audit trail: give hand-ins their own event types ──────────────────────
--
-- Recording a hand-in as a generic 'updated' would technically pass the existing
-- check, but the audit trail exists to answer "who said this child was late, and
-- when?" — a question 'updated' cannot answer. Two event types are added to the
-- vocabulary. The constraint is REPLACED WITH A SUPERSET, so every existing row
-- still satisfies it and nothing is rewritten.
alter table public.assessment_contribution_events
  drop constraint if exists assessment_contribution_events_event_type_check;
alter table public.assessment_contribution_events
  add constraint assessment_contribution_events_event_type_check
  check (event_type in (
    'created', 'updated', 'score_recorded', 'score_modified', 'score_excluded',
    'score_included', 'published', 'unpublished', 'archived',
    'consolidation_created', 'consolidation_changed', 'consolidation_published',
    'consolidation_unpublished', 'adjustment_recorded',
    'handin_recorded', 'handin_corrected'
  ));
