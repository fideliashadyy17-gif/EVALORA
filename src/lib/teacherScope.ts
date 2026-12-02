/**
 * Who a teacher may see, decided without a database.
 *
 * This lives apart from `resolveTeacherScope` (which loads the rows) because the
 * decision itself is the part that has a security consequence and deserves to be
 * testable on its own, with no fake Supabase in the way.
 *
 * The rule that matters: **a non-administrator is always restricted.** An empty
 * list of assignments means "restricted to nothing", never "restricted to
 * everything". The previous inline version returned
 * `restricted: classIds.length > 0`, so a teacher with no recorded assignment
 * resolved to an unrestricted scope — a fail-open bug in a fail-closed system.
 */

export interface TeacherScope {
  restricted: boolean;
  classIds: string[];
  subjectIds: string[];
}

const ADMIN_ROLES = new Set(["owner", "admin", "school_owner", "school_admin"]);

export function isAdministrativeRole(role: string | null | undefined): boolean {
  return ADMIN_ROLES.has(String(role ?? "").toLowerCase());
}

export interface ScopeInput {
  platformRole: string | null | undefined;
  membershipRole: string | null | undefined;
  /** Classes where this actor is the recorded class teacher. */
  taughtClassIds: (string | null | undefined)[];
  /** Subjects from the legacy `teacher_subjects` table. */
  taughtSubjectIds: (string | null | undefined)[];
  /** Rows from `teaching_assignments`, the table the class workspace uses. */
  assignments: { classId: string | null | undefined; subjectId: string | null | undefined }[];
  /** Classes that teach one of those subjects (a subject teacher reaches them). */
  classesForSubjects: (string | null | undefined)[];
}

/** Union of every source, deduplicated, with blanks and duplicates removed. */
function collect(values: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    if (!value) continue;
    const id = String(value);
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

export function decideTeacherScope(input: ScopeInput): TeacherScope {
  if (String(input.platformRole ?? "") === "super_admin") {
    return { restricted: false, classIds: [], subjectIds: [] };
  }
  if (isAdministrativeRole(input.membershipRole)) {
    return { restricted: false, classIds: [], subjectIds: [] };
  }

  const classIds = collect([
    ...input.taughtClassIds,
    ...input.assignments.map((a) => a.classId),
  ]);
  const subjectIds = collect([
    ...input.taughtSubjectIds,
    ...input.assignments.map((a) => a.subjectId),
  ]);
  const withSubjectClasses = collect([...classIds, ...input.classesForSubjects]);

  // Restricted, always — even when both lists are empty.
  return { restricted: true, classIds: withSubjectClasses, subjectIds };
}

/**
 * The same rule, applied to a single row.
 *
 * `decideTeacherScope` answers "which classes"; these answer "may this actor see
 * this one", with the empty case handled the way the rule requires.
 *
 * They exist because six call sites wrote the narrowing by hand and every one of
 * them wrote `restricted && classIds.length > 0`, which silently turned a teacher
 * with no assignment back into an unrestricted reader. Putting the comparison
 * here means the fallback cannot be re-typed at a call site: there is nothing to
 * type.
 */
export function canSeeClass(scope: TeacherScope, classId: string | null | undefined): boolean {
  if (!scope.restricted) return true;
  if (!classId) return false;
  return scope.classIds.includes(String(classId));
}

/** Subject narrowing applies only to an actor that is subject-scoped. */
export function canSeeSubject(scope: TeacherScope, subjectId: string | null | undefined): boolean {
  if (!scope.restricted) return true;
  if (scope.subjectIds.length === 0) return true;
  if (!subjectId) return false;
  return scope.subjectIds.includes(String(subjectId));
}

/**
 * True when the actor is restricted to nothing at all.
 *
 * Callers must short-circuit on this *before* building a class-narrowed query:
 * dropping the filter through a falsy condition reads the whole institution, and
 * `.in(column, [])` is not a reliable "no rows" across clients.
 */
export function isRestrictedToNothing(scope: TeacherScope): boolean {
  return scope.restricted && scope.classIds.length === 0;
}
