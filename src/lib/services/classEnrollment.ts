/**
 * Moving a student between classes.
 *
 * This logic lived inside the `"use server"` action for `/dashboard/academics`,
 * which meant only a browser form could reach it. An agent asking "move Amara to
 * JSS 2B" would have needed a second implementation, and two implementations of
 * a rule that ends an enrollment and starts another is two chances to leave a
 * student enrolled twice or in neither.
 *
 * So the rule lives here, once. The action supplies a session client and the
 * caller's permission result; the MCP tool supplies the service-role client and
 * the agent's permission result. Neither branch is privileged: both must name a
 * class and a student in this organization, and both write the same audit event.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { audit } from "@/lib/admin";

export type EnrollmentFailure =
  | "student_not_found"
  | "class_not_found"
  | "class_archived"
  | "write_failed";

export interface TransferResult {
  ok: boolean;
  failure?: EnrollmentFailure;
  detail?: string;
  studentName?: string;
  className?: string;
  academicYearId?: string | null;
}

/**
 * Enrolls a student in a class, ending their other active enrollment in the same
 * academic year.
 *
 * Deliberately NOT a delete: the previous enrollment is marked `transferred`, so
 * the student's history survives the move. Ending and starting happen against
 * the same academic year, because two placements in one year is the defect this
 * function exists to prevent — but a placement in a *different* year is not this
 * student's current one and must be left alone.
 */
export async function transferStudentToClass(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    studentId: string;
    classId: string;
    actorId: string | null;
  },
): Promise<TransferResult> {
  const { organizationId, studentId, classId, actorId } = params;

  const [{ data: student }, { data: cls }] = await Promise.all([
    supabase
      .from("students")
      .select("id, full_name")
      .eq("id", studentId)
      .eq("organization_id", organizationId)
      .maybeSingle(),
    supabase
      .from("classes")
      .select("id, name, academic_year_id, status")
      .eq("id", classId)
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  // Both lookups are tenant-filtered, so "not found" and "another school's row"
  // are the same answer and cannot be told apart by the caller.
  if (!student) return { ok: false, failure: "student_not_found" };
  const target = cls as { id: string; name: string; academic_year_id: string | null; status: string } | null;
  if (!target) return { ok: false, failure: "class_not_found" };
  if (target.status !== "active") return { ok: false, failure: "class_archived", className: target.name };

  let ending = supabase
    .from("student_enrollments")
    .update({ status: "transferred" })
    .eq("organization_id", organizationId)
    .eq("student_id", studentId)
    .eq("status", "active")
    .neq("class_id", classId);
  ending = target.academic_year_id
    ? ending.eq("academic_year_id", target.academic_year_id)
    : ending.is("academic_year_id", null);
  const { error: endError } = await ending;
  if (endError) return { ok: false, failure: "write_failed", detail: endError.message };

  const { error } = await supabase.from("student_enrollments").upsert(
    {
      organization_id: organizationId,
      student_id: studentId,
      class_id: classId,
      academic_year_id: target.academic_year_id,
      status: "active",
    },
    { onConflict: "student_id,class_id" },
  );
  if (error) return { ok: false, failure: "write_failed", detail: error.message };

  await audit(
    { user: { id: actorId } } as Parameters<typeof audit>[0],
    "student.transferred",
    "student_enrollments",
    studentId,
    organizationId,
    { class_id: classId, class_name: target.name },
  );

  return {
    ok: true,
    studentName: (student as { full_name: string }).full_name,
    className: target.name,
    academicYearId: target.academic_year_id,
  };
}
