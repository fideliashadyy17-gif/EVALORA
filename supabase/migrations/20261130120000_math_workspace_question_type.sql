-- Widen the question-type constraint to admit composition sheets.
--
-- `math_workspace` is the structured written-response question: a candidate
-- writes prose, equations, column arithmetic, tables and drawings across
-- teacher-defined sections. The type list is enforced by a CHECK constraint, so
-- the type cannot be saved until the constraint admits it.
--
-- Additive only, and written to be safe against a database whose constraint has
-- drifted from this file: the replacement lists every type that exists right
-- now, so no stored row can become invalid. No row is updated and no data is
-- touched. Rolling back deletes the type from the list and is only valid once no
-- `math_workspace` question exists.
begin;

alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check
  check (type in ('single_choice','multiple_select','true_false','short_answer',
                  'numeric','ordering','matching','poll','open_ended','slide',
                  'assess_parts','dragdrop','math_workspace'));

commit;
