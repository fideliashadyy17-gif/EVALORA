-- A teacher with no teaching assignments could author every subject in the school.
--
-- THE HOLE, MEASURED IN PRODUCTION
--
-- `can_author_subject_for` ends in a grandfathering branch:
--
--   when not exists (select 1 from teaching_assignments ta
--                     where ta.teacher_id = p_actor and ta.organization_id = p_org
--                       and ta.role = 'subject_teacher')
--   then true
--
-- The branch exists so that deploying subject scope does not lock out every
-- existing school at once. What it actually does is make "no assignments" the
-- most permissive state in the system: a teacher nobody has configured can write
-- every subject, and the only way to restrict them is to configure them.
--
-- Evaluated under RLS in production, as the real Oak International teacher:
--
--   questions visible                2,479  (the whole school)
--   can_author_subject(any subject)  true
--   teaching_assignments             0
--
-- That person could author, edit, move and delete content in all five of Oak's
-- subjects. The intended reading of "grandfathered" is "not yet restricted by
-- subject", not "restricted by nothing".
--
-- THE FIX
--
-- The exemption is narrowed from the teacher to the CONTENT:
--
--   * content with no subject          -> allowed for any staff member who could
--                                         already create content. This is the real
--                                         grandfather case: 545 Oak questions have
--                                         a null subject, and every paper created
--                                         before subjects existed. It
--                                         keeps working, and keeps being editable.
--   * an unassigned teacher, any subject -> denied. Authoring a NEW subject
--                                         question, or moving an existing one
--                                         into a subject, is a deliberate act and
--                                         must be attributable to a responsibility.
--
-- Owner, admin and organizer are unaffected: they short-circuit above this branch.
-- A teacher who is assigned keeps exactly the scope they had. A school that has
-- never opened the teaching-assignments screen keeps its no-subject content and
-- loses the ability to write into subjects nobody granted.
--
-- The two-argument `can_author_subject` and every policy that calls it are
-- untouched: they delegate here, so they inherit the fix without being redefined.
-- No policy is dropped or rewritten, so nothing can be left half-applied.
--
-- VERIFIED UNDER RLS IN PRODUCTION, before and after, as the real actor
-- (`set local role authenticated; set local request.jwt.claims = '{"sub": ...}'`):
--
--   Oak teacher 84d62a84, 0 assignments        before   after
--     can_author_subject(Mathematics)          true     false
--     can_author_subject(English Language)     true     false
--     can_author_subject(NULL subject)         true     true
--     questions visible                        2,479    2,479   (reads unchanged)
--
--   Demo Mathematics teacher ...0066, 1 assignment
--     can_author_subject(Mathematics)          true     true
--     can_author_subject(English Language)     false    false
--     can_author_subject(NULL subject)         true     true
--
--   Demo teacher ...0067, 0 assignments
--     INSERT an English question               succeeded  now refused (42501)
--
-- Oak's real data was re-counted after the change and is untouched: 2,479
-- questions, 308 attempts, sum(points) 5,358, sum(score) 6,773.

create or replace function public.can_author_subject_for(
  p_actor uuid,
  p_org uuid,
  p_subject uuid
) returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select case
    when p_actor is null then false
    when not exists (
      select 1 from public.organization_members m
      join public.profiles p on p.id = m.user_id and p.status = 'active'
      where m.user_id = p_actor
        and m.organization_id = p_org
        and m.status = 'active'
    ) then false
    when exists (
      select 1 from public.organization_members m
      where m.user_id = p_actor
        and m.organization_id = p_org
        and m.status = 'active'
        and m.role in ('owner', 'admin', 'organizer')
    ) then true
    -- Unsubjected content stays editable by staff: this is the grandfathering
    -- that matters, and it is attached to the content rather than to the person.
    when p_subject is null then true
    -- Everything below is a named subject, so a teacher needs a responsibility
    -- for that exact subject. There is deliberately no "has no assignments"
    -- exemption: absence of configuration is absence of authority, not a licence.
    else exists (
      select 1 from public.teaching_assignments ta
      where ta.teacher_id = p_actor
        and ta.organization_id = p_org
        and ta.role = 'subject_teacher'
        and ta.subject_id = p_subject
    )
  end;
$$;

comment on function public.can_author_subject_for(uuid, uuid, uuid) is
  'May this actor author content in this subject? Unsubjected content is open to '
  'staff; subject-scoped content requires a subject_teacher assignment for that '
  'subject. A teacher with no assignments is NOT unrestricted.';

-- The RLS policies on questions and exams call can_author_subject(org, subject),
-- which delegates to the function above with auth.uid(). Re-assert that link so
-- the fix cannot be bypassed by an old definition of the wrapper.
create or replace function public.can_author_subject(p_org uuid, p_subject uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select public.can_author_subject_for((select auth.uid()), p_org, p_subject);
$$;
