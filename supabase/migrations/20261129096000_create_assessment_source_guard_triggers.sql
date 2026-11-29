-- Create the assessment-source guard triggers the chain always referenced
-- but never created.
--
-- Discovery (2026-11-29, EVALORA takeover anchor (b) live-PG smoke test):
--   * supabase/migrations/20261124210000_question_assessment_mapping.sql and
--     20261129093000_quiz_questions_section.sql both state that "the existing
--     quiz_questions_assessment_source_guard already freezes every
--     quiz_questions mutation … once a candidate attempt or live session uses
--     the paper". 20261126210000_myp4_version_c_q7_answer_key_correction.sql
--     disables/re-enables question_options_assessment_source_guard inside its
--     transaction for the same reason. 20261124170000_writable_paper_settings_
--     _and_attempt_scoped_guard.sql narrows guard_assessment_source_mutation()
--     so paper SETTINGS stay writable — implying an attacker can still freeze
--     content, just not metadata.
--   * A full-chain replay of every migration against a fresh PGlite Postgres,
--     and the production-schema verification branch, BOTH show zero triggers
--     attached to guard_assessment_source_mutation(). The function is defined
--     (0000s, re-narrowed 20261124170000) but never fired anywhere.
--   * Net effect before this file: membership rewrites, assessment-mapping
--     edits and section edits on papers with existing candidate attempts were
--     never blocked by the database — the freeze the paper builder, the
--     examiner runtime and the marking workflow all assume did not exist.
--
-- This migration creates the four triggers matching the tg_table_name branches
-- the function supports. Semantics are defined entirely by
-- guard_assessment_source_mutation() and are unchanged here:
--   * quizzes   — UPDATE always allowed (settings/metadata stay writable);
--                 DELETE blocked while any exam, attempt or live session
--                 references the paper.
--   * quiz_questions — INSERT (membership add) and UPDATE/DELETE blocked once
--                 an attempt or live session uses the paper; this is what
--                 freezes question order, per-paper mappings, sections and
--                 points/scoring overrides.
--   * questions / question_options — bank edits blocked once any attempt or
--                 live session references a paper using the question.
--
-- Attempt-locked papers therefore now genuinely reject content/membership/
-- mapping/section mutation with SQLSTATE 55000
-- (ASSESSMENT_SOURCE_IMMUTABLE), and the app's save_paper_txn wraps the
-- resulting failure in one atomic rollback with a friendly "duplicate the
-- paper" message. Settings-only saves issue no quiz_questions writes and
-- continue to work.
--
-- Additive and reversible: dropping these four triggers restores the previous
-- (unguarded) behavior exactly.

drop trigger if exists quizzes_assessment_source_guard on public.quizzes;
create trigger quizzes_assessment_source_guard
  before insert or update or delete on public.quizzes
  for each row execute function public.guard_assessment_source_mutation();

drop trigger if exists questions_assessment_source_guard on public.questions;
create trigger questions_assessment_source_guard
  before insert or update or delete on public.questions
  for each row execute function public.guard_assessment_source_mutation();

drop trigger if exists question_options_assessment_source_guard on public.question_options;
create trigger question_options_assessment_source_guard
  before insert or update or delete on public.question_options
  for each row execute function public.guard_assessment_source_mutation();

drop trigger if exists quiz_questions_assessment_source_guard on public.quiz_questions;
create trigger quiz_questions_assessment_source_guard
  before insert or update or delete on public.quiz_questions
  for each row execute function public.guard_assessment_source_mutation();
