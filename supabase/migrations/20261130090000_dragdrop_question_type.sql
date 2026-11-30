-- Widen the question-type constraint to admit drag-and-drop questions.
--
-- This is additive only: the existing eleven types stay exactly as they were and
-- no stored row changes. It exists because the type list is enforced by a CHECK
-- constraint, so a new authorable type cannot be saved until the constraint
-- admits it.
begin;

alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check
  check (type in ('single_choice','multiple_select','true_false','short_answer',
                  'numeric','ordering','matching','poll','open_ended','slide',
                  'assess_parts','dragdrop'));

commit;
