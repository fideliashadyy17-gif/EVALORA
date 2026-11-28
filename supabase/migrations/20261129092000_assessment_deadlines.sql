-- ─── Assessment deadlines and submission state ─────────────────────────────
--
-- The assessment layer already records homework, class tests, quizzes, projects
-- and the rest as contributions, and consolidates them into results. Two things
-- the brief asks for were missing:
--
--   * a deadline — "assigned" and "due" are not the same date, and a homework
--     item without a due date cannot be chased;
--   * submission state — whether the work actually arrived, and when.
--
-- Deliberately NOT added: a second homework table, a second scoring table, or a
-- parallel assignment mechanism. Homework is an assessment category that
-- already scores, consolidates and audits. It gains two columns, nothing more.
--
-- Additive only: new nullable columns with defaults. Existing rows are
-- unaffected — `due_on` is null where no deadline was ever set, and
-- `submission_state` defaults to 'not_required' so every existing assessment
-- keeps exactly the behaviour it had.

alter table public.assessment_contributions
  add column if not exists due_on date,
  add column if not exists submission_state text not null default 'not_required'
    check (submission_state in ('not_required', 'expected', 'submitted', 'late', 'missed', 'returned')),
  add column if not exists submitted_at timestamptz,
  add column if not exists returned_at timestamptz;

-- A deadline may not precede the day the work was assigned. Stating it in the
-- database means the UI, an import and the AI all inherit the same rule.
alter table public.assessment_contributions
  drop constraint if exists assessment_due_after_assessed;
alter table public.assessment_contributions
  add constraint assessment_due_after_assessed
    check (due_on is null or due_on >= assessed_on);

create index if not exists idx_assessment_contrib_due
  on public.assessment_contributions(organization_id, due_on)
  where due_on is not null;

comment on column public.assessment_contributions.due_on is
  'Deadline for work to be handed in. Distinct from assessed_on, which is when the assessment is recorded.';
comment on column public.assessment_contributions.submission_state is
  'Per-assessment tracking of whether work was expected and arrived. Defaults to not_required so scored assessments are unaffected.';
