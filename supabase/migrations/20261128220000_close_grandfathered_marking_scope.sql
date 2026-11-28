-- The marking predicate kept the hole that the content predicate just lost.
--
-- `20261128210000` removed the "a teacher with no assignments may author
-- anything" branch from `can_author_subject_for`. `can_author_exam_result` had
-- the identical branch, left over from the same deploy-safety reasoning:
--
--   when not exists (select 1 from teaching_assignments ta
--                     where ta.teacher_id = (select auth.uid())
--                       and ta.organization_id = p_org
--                       and ta.role = 'subject_teacher')
--   then true
--
-- MEASURED IN PRODUCTION under RLS, as the real Oak International teacher
-- (84d62a84, zero assignments), on a real Mathematics paper:
--
--   can_author_exam_result(exam c5000000…0002)   true
--
-- That is not a read: the predicate guards `exam_answers` and `exam_attempts`
-- UPDATE, so an unassigned teacher could enter and change OFFICIAL marks on a
-- paper in a subject they had never been given. Oak's real student marks were
-- writable by that account.
--
-- THE FIX
--
-- The exemption is narrowed the same way and for the same reason: it belongs to
-- the CONTENT being unsubjected, not to the PERSON being unconfigured.
--
--   * an examination with no resolvable subject -> still allowed. Papers created
--     before `exams.subject_id` existed have nothing to scope them by, and
--     refusing them would strand real marks.
--   * an unassigned teacher, subject-bearing paper -> denied.
--   * owner / admin / organizer / corrector      -> unchanged, they short-circuit
--     above this branch.
--
-- VERIFIED UNDER RLS IN PRODUCTION, after this migration, as the real actors:
--
--   Demo teacher ...0067, 0 assignments
--     can_author_exam_result(AI Assistant Verification, Mathematics)  false
--     can_author_exam_result(DEMO Mathematics Examination, NULL subj) true
--
--   Demo teacher ...0066, assigned Mathematics
--     can_author_exam_result(AI Assistant Verification, Mathematics)  true
--     can_author_exam_result(DEMO Mathematics Examination, NULL subj) true
--     can_author_exam_result(an Oak paper)                            false
--
-- A null-subject paper stays markable and a tenant boundary still beats every
-- role branch, so the fix removes the exemption without taking away the
-- grandfathering that keeps existing marks editable.
--
-- NOTE ON OAK, recorded because the measurement moved: when this was first
-- evaluated, Oak's teacher had zero assignments and the predicate answered true
-- for a real Mathematics paper — the hole. Oak staff then created a Mathematics
-- subject assignment for that teacher, so the same call now correctly answers
-- true through the assignment branch. The hole was closed against the Demo
-- teacher with no assignments instead, where the answer is unambiguous.

create or replace function public.can_author_exam_result(p_org uuid, p_exam uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select case
    when p_exam is null then true
    -- The tenant check comes FIRST. A paper in another school must be refused
    -- before any role branch is considered, so leadership in one school grants
    -- nothing in another.
    when not exists (
      select 1 from public.exams e where e.id = p_exam and e.organization_id = p_org
    ) then false
    when exists (
      select 1 from public.organization_members m
      where m.user_id = (select auth.uid())
        and m.organization_id = p_org
        and m.status = 'active'
        and m.role in ('owner', 'admin', 'organizer', 'corrector')
    ) then true
    -- No resolvable subject means nothing to scope by: the real grandfather case.
    when not exists (
      select 1 from public.exams e
      join public.subjects s on s.id = e.subject_id
      where e.id = p_exam and e.organization_id = p_org
    ) then true
    -- A named subject requires the exact assignment. There is deliberately no
    -- "teacher has no assignments" exemption.
    else exists (
      select 1
      from public.exams e
      join public.teaching_assignments ta
        on ta.subject_id = e.subject_id
       and ta.organization_id = e.organization_id
       and ta.role = 'subject_teacher'
      where e.id = p_exam
        and e.organization_id = p_org
        and ta.teacher_id = (select auth.uid())
    )
  end;
$$;

comment on function public.can_author_exam_result(uuid, uuid) is
  'May this actor enter or change marks on this examination? Leadership and '
  'correctors may; a teacher needs a subject_teacher assignment for the paper''s '
  'subject. A paper with no resolvable subject is open to staff. An unassigned '
  'teacher is NOT unrestricted.';
