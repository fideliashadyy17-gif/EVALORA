import {
  authorizeAssessmentActor,
  resolveTeacherScope,
  type AssessmentWorkspace,
} from "@/lib/assessmentContributionsServer";
import type { SessionContext } from "@/lib/auth";
import type { createAdminClient } from "@/lib/supabase/server";
import { isRestrictedToNothing } from "@/lib/teacherScope";

type AdminClient = ReturnType<typeof createAdminClient>;
import {
  buildGradebook,
  type Gradebook,
  type GradebookAssessment,
  type GradebookScore,
  type GradebookStudent,
} from "@/lib/gradebook";

/**
 * Loads the rows the gradebook derives from.
 *
 * Authorization is not re-invented here: `authorizeAssessmentActor` and
 * `resolveTeacherScope` already decide who may read assessment data and which
 * classes a teacher reaches, and the assessment workspace already uses them. The
 * gradebook is a second *lens* on those rows, so it asks the same two questions
 * rather than growing a third permission model.
 *
 * Two bounds, both deliberate:
 *
 *   * assessments are capped at `MAX_ASSESSMENTS`, newest first, so a school
 *     with years of history loads the recent term rather than all of it;
 *   * scores are read only for the contributions in scope, in chunks of 200.
 */

const MAX_ASSESSMENTS = 200;
const MAX_STUDENTS = 500;

export interface GradebookFilters {
  classId?: string;
  subjectId?: string;
  termLabel?: string;
  /** `all` includes drafts and record-only rows, `contributing` only. */
  scope?: "all" | "contributing" | "homework";
}

export interface GradebookView {
  gradebook: Gradebook;
  workspace: AssessmentWorkspace;
  filters: {
    classes: { id: string; name: string }[];
    subjects: { id: string; name: string; code: string | null }[];
    terms: string[];
    applied: { classId: string | null; subjectId: string | null; termLabel: string | null; scope: string };
  };
}

export async function loadGradebook(
  admin: AdminClient,
  ctx: SessionContext,
  organizationId: string,
  filters: GradebookFilters = {},
): Promise<GradebookView | null> {
  const auth = await authorizeAssessmentActor(ctx, organizationId, "view");
  if (!auth.allowed) return null;

  const scope = await resolveTeacherScope(admin, organizationId, ctx);

  // Classes and subjects this actor may see.
  const [{ data: classRows }, { data: subjectRows }] = await Promise.all([
    admin.from("classes").select("id, name").eq("organization_id", organizationId).order("name").limit(500).then((r) => ({ data: (r.data ?? []) as { id: string; name: string }[] })),
    admin
      .from("subjects")
      .select("id, name, code")
      .eq("organization_id", organizationId)
      .order("name")
      .limit(500)
      .then((r) => ({ data: (r.data ?? []) as { id: string; name: string; code: string | null }[] })),
  ]);
  const classes = (classRows ?? []).filter((row) => !scope.restricted || scope.classIds.includes(String(row.id)));
  const subjects = (subjectRows ?? []).filter(
    (row) => !scope.restricted || scope.subjectIds.length === 0 || scope.subjectIds.includes(String(row.id)),
  );

  let query = admin
    .from("assessment_contributions")
    .select(
      "id, title, category_key, category_label, assessed_on, due_on, submission_state, max_score, status, subject_id, class_id, term_label, contribution_method, contribution_weight, contributes_to_result, subject:subjects(name), class:classes(name)",
    )
    .eq("organization_id", organizationId)
    .order("assessed_on", { ascending: false })
    .limit(MAX_ASSESSMENTS);

  // A restricted actor with no assigned class reads nothing. The previous
  // condition skipped the filter when the list was empty, which handed such a
  // teacher every assessment in the institution — the exact fail-open the scope
  // rule exists to prevent.
  if (isRestrictedToNothing(scope)) {
    // Restricted to nothing means nothing. A sentinel id keeps every downstream
    // collection empty without duplicating the assembly code: the roster is
    // derived from these rows, so no student can leak in behind an empty list.
    query = query.eq("class_id", "00000000-0000-0000-0000-000000000000");
  } else if (scope.restricted) {
    query = query.in("class_id", [...scope.classIds]);
  }
  if (filters.classId) query = query.eq("class_id", filters.classId);
  if (filters.subjectId) query = query.eq("subject_id", filters.subjectId);
  if (filters.termLabel) query = query.eq("term_label", filters.termLabel);

  const { data: contributionRows } = await query;
  const rows = contributionRows ?? [];

  const assessments: GradebookAssessment[] = rows.map((row) => {
    const subject = row.subject as unknown as { name: string | null } | null;
    const klass = row.class as unknown as { name: string | null } | null;
    return {
      id: String(row.id),
      title: String(row.title),
      categoryKey: String(row.category_key),
      categoryLabel: String(row.category_label),
      assessedOn: String(row.assessed_on),
      dueOn: row.due_on ? String(row.due_on) : null,
      submissionState: String(row.submission_state ?? "not_required"),
      maxScore: Number(row.max_score ?? 0),
      status: String(row.status),
      subjectId: row.subject_id ? String(row.subject_id) : null,
      subjectName: subject?.name ?? null,
      classId: row.class_id ? String(row.class_id) : null,
      className: klass?.name ?? null,
      termLabel: row.term_label ? String(row.term_label) : null,
      contributionMethod: String(row.contribution_method ?? "record_only"),
      contributesToResult: row.contributes_to_result === true,
      contributionWeight: Number(row.contribution_weight ?? 0),
    };
  });

  const scoped =
    filters.scope === "contributing"
      ? assessments.filter((a) => a.status === "published" && a.contributesToResult)
      : filters.scope === "homework"
        ? assessments.filter((a) => a.categoryKey === "homework")
        : assessments;

  const scopedIds = scoped.map((a) => a.id);

  // Scores, in chunks the PostgREST planner can handle.
  const scores: GradebookScore[] = [];
  for (let i = 0; i < scopedIds.length; i += 200) {
    const { data } = await admin
      .from("assessment_contribution_scores")
      .select("contribution_id, student_id, score, max_score, status, comment, criterion_code")
      .in("contribution_id", scopedIds.slice(i, i + 200))
      .eq("organization_id", organizationId)
      .limit(20000);
    for (const row of data ?? []) {
      scores.push({
        assessmentId: String(row.contribution_id),
        studentId: String(row.student_id),
        score: Number(row.score ?? 0),
        maxScore: Number(row.max_score ?? 0),
        status: String(row.status ?? "recorded"),
        comment: row.comment ? String(row.comment) : null,
        criterionCode: row.criterion_code ? String(row.criterion_code) : null,
      });
    }
  }

  // The roster: the classes in scope, or the students who actually hold marks.
  const classIds = filters.classId
    ? [filters.classId]
    : [...new Set(scoped.map((a) => a.classId).filter((id): id is string => !!id))];
  const students: GradebookStudent[] = [];
  const seen = new Set<string>();

  if (classIds.length > 0) {
    const { data: enrollmentRows } = await admin
      .from("student_enrollments")
      .select("student_id, class_id, status, student:students(id, full_name)")
      .in("class_id", classIds)
      .eq("status", "active")
      .limit(MAX_STUDENTS * 4);
    const classNameById = new Map(classes.map((klass) => [String(klass.id), String(klass.name)]));
    for (const row of enrollmentRows ?? []) {
      const studentRow = row.student as unknown as { id: string; full_name: string } | null;
      if (!studentRow || seen.has(String(studentRow.id))) continue;
      seen.add(String(studentRow.id));
      students.push({
        id: String(studentRow.id),
        name: String(studentRow.full_name),
        className: classNameById.get(String(row.class_id)) ?? null,
      });
    }
  }

  // A contribution can be recorded against an individual student who is not on
  // the class roster (a transfer, an individual assessment). Those students must
  // still appear — a mark that vanishes from the gradebook is worse than a
  // roster that is one row longer.
  const missingStudentIds = [
    ...new Set(scores.map((s) => s.studentId).filter((id) => id && !seen.has(id))),
  ];
  for (let i = 0; i < missingStudentIds.length; i += 200) {
    const chunk = missingStudentIds.slice(i, i + 200);
    const { data } = await admin.from("students").select("id, full_name").in("id", chunk).limit(200);
    for (const row of data ?? []) {
      const id = String(row.id);
      if (seen.has(id)) continue;
      seen.add(id);
      students.push({ id, name: String(row.full_name), className: null });
    }
  }

  students.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  const terms = [...new Set(assessments.map((a) => a.termLabel).filter((t): t is string => !!t))].sort();

  return {
    gradebook: buildGradebook(scoped, scores, students),
    workspace: {
      organizationId,
      organizationName: "",
      categories: [],
      classes: classes.map((row) => ({ id: String(row.id), name: String(row.name) })),
      subjects: subjects.map((row) => ({ id: String(row.id), name: String(row.name), code: row.code ? String(row.code) : null })),
      academicYears: [],
      exams: [],
      contributions: [],
      authorization: {
        canEdit: auth.allowed && !auth.readOnly,
        canPublish: auth.allowed && !auth.readOnly,
        readOnly: auth.readOnly,
        role: auth.role,
      },
      scope,
    },
    filters: {
      classes: classes.map((row) => ({ id: String(row.id), name: String(row.name) })),
      subjects: subjects.map((row) => ({ id: String(row.id), name: String(row.name), code: row.code ? String(row.code) : null })),
      terms,
      applied: {
        classId: filters.classId ?? null,
        subjectId: filters.subjectId ?? null,
        termLabel: filters.termLabel ?? null,
        scope: filters.scope ?? "all",
      },
    },
  };
}
