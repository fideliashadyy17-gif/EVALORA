import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadGradebook } from "@/lib/gradebookServer";
import { StudentRecordView } from "@/components/academic/GradebookView";
import { Badge, ButtonLink, Card, PageTitle } from "@/components/ui";
import { resolveTeacherScope } from "@/lib/assessmentContributionsServer";
import { canSeeClass } from "@/lib/teacherScope";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Student" };
export const dynamic = "force-dynamic";

/**
 * One student's academic record, reached from the gradebook or a class overview.
 *
 * The tenant filter is explicit: the student must belong to the active
 * organization, and a teacher restricted to certain classes reaches only
 * students enrolled in them. Both are checked before any mark is read, so a
 * guessed id returns 404 rather than another school's child.
 */
export default async function StudentAcademicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "students", "/dashboard?e=module");

  const admin = createAdminClient();
  const { data: student } = await admin
    .from("students")
    .select("id, full_name, email, student_ref, status, class_id")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!student) notFound();

  // A teacher restricted to some classes must not read a student in another.
  const scope = await resolveTeacherScope(admin, org.id, ctx);
  // Restricted means restricted. An empty class list used to skip this block, so
  // a teacher with no assignment could open any student in the school.
  if (scope.restricted) {
    const classOnStudent = student.class_id as string | null;
    if (!canSeeClass(scope, classOnStudent)) {
      // Also covers the empty scope: no assigned class means no student.
      const { data: enrolment } = await admin
        .from("student_enrollments")
        .select("class_id, status")
        .eq("student_id", id)
        .eq("status", "active")
        .in("class_id", scope.classIds)
        .maybeSingle();
      if (!enrolment) redirect("/dashboard/gradebook?e=forbidden");
    }
  }

  const view = await loadGradebook(admin, ctx, org.id, { scope: "all" });
  if (!view) redirect("/dashboard?e=forbidden");
  const record = view.gradebook.students.find((r) => r.student.id === id) ?? null;

  // A student with no assessment yet still has a page: it says so rather than
  // 404ing, because "nothing recorded" is information a teacher needs.
  const shown =
    record ??
    {
      student: { id: String(student.id), name: String(student.full_name), className: null },
      columns: [],
      averagePercent: null,
      countedAssessments: 0,
      outstanding: 0,
      recordedOnly: 0,
    };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <ButtonLink href="/dashboard/gradebook" variant="outline" className="min-h-11 text-xs">
          ← Gradebook
        </ButtonLink>
        <ButtonLink href="/dashboard/students" variant="outline" className="min-h-11 text-xs">
          All students
        </ButtonLink>
        <ButtonLink href="/dashboard/assessments" variant="outline" className="min-h-11 text-xs">
          Record an assessment
        </ButtonLink>
      </div>

      <PageTitle
        eyebrow="Academic · Student record"
        title={String(student.full_name)}
        subtitle={[student.student_ref, student.email, student.status]
          .filter(Boolean)
          .map(String)
          .join(" · ")}
      />

      <StudentRecordView record={shown} gradebook={view.gradebook} assessmentHref={(aid) => `/dashboard/assessments/${aid}`} />

      <Card className="p-4 text-xs text-ink-soft">
        <p className="font-semibold text-evergreen-900">Examination results</p>
        <p className="mt-1">
          Examination marks, moderation and published results remain in{" "}
          <a href="/dashboard/results" className="font-medium text-evergreen-800 underline underline-offset-2">
            Results management
          </a>
          . This page covers the classroom assessments that consolidate into them, and never restates an examination
          mark that the Results module owns.
        </p>
        <Badge tone="gray">{shown.countedAssessments} counting assessments</Badge>
      </Card>
    </div>
  );
}
