-- Per-paper section assignment for paper questions.
--
-- Why: a paper's sections (SECTION A / SECTION B …) belong to the paper, not
-- to the shared question bank. Section assignment used to be written into
-- questions.config.paper_section, which made it bank-wide: the same bank
-- question carried its section into every paper that included it, and editing
-- one paper's section silently rewrote the tag on every other paper that used
-- the question. (Defect: papers could not be re-sectioned independently, and
-- the bank accumulated drift that no paper author could see or fix.)
--
-- Where: quiz_questions is the paper↔question association row, unique per
-- paper + question and ordered by position. Section assignment belongs there,
-- exactly like the per-paper points override and the per-question assessment
-- mapping snapshot (see 20261124210000_question_assessment_mapping.sql).
--
-- Additive only. Nothing is dropped, rewritten or deleted: question config
-- keeps whatever it already holds for historical inspection, and this file
-- never touches attempts, answers or papers that are in use.
--
-- Backfill: copy the authored bank tag into the existing association rows
-- once, preserving exactly what every paper shows today. New papers write
-- section directly and never write questions.config.paper_section again.
--
-- Historical safety: quiz_questions is frozen once a candidate attempt or a
-- live session uses the paper (guard_assessment_source_mutation), so the
-- backfill cannot change what an in-flight paper prints mid-exam; it can only
-- mirror the bank tag the paper was built against.

alter table public.quiz_questions
  add column if not exists section text;

comment on column public.quiz_questions.section is
  'Per-paper section id; matches a settings.sections[].id on the owning quiz. NULL = unsectioned (question keeps its authored position).';

update public.quiz_questions as qq
set section = left(nullif(trim(q.config->>'paper_section'), ''), 32)
from public.questions as q
where q.id = qq.question_id
  and qq.section is null
  and jsonb_typeof(q.config->'paper_section') = 'string'
  and nullif(trim(q.config->>'paper_section'), '') is not null;
