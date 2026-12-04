import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadGradebook } from "@/lib/gradebookServer";
import { StudentRecordView } from "@/components/academic/GradebookView";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { resolveTeacherScope } from "@/lib/assessmentContributionsServer";
import { canSeeClass } from "@/lib/teacherScope";
import { ArrowLeft, Mail, Hash } from "lucide-react";
import Link from "next/link";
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

  const fullName = String(student.full_name);
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "S";
  const statusStr = String(student.status ?? "active");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Link
          href="/dashboard/students"
          className="inline-flex items-center gap-1.5 font-medium text-ink-soft transition-colors hover:text-evergreen-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Students
        </Link>
        <span className="text-ink-soft/40">/</span>
        <Link
          href="/dashboard/gradebook"
          className="font-medium text-ink-soft transition-colors hover:text-evergreen-900"
        >
          Gradebook
        </Link>
      </div>

      <DashboardPageHeader
        eyebrow="Academics · Student profile"
        title={
          <span className="inline-flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-evergreen-900 text-sm font-semibold text-white shadow-sm">
              {initials}
            </span>
            <span>{fullName}</span>
          </span>
        }
        badge={
          <Badge tone={statusStr === "active" ? "green" : statusStr === "suspended" ? "amber" : "gray"}>
            {statusStr}
          </Badge>
        }
        meta={
          <>
            {student.student_ref && (
              <span className="inline-flex items-center gap-1 font-mono text-xs text-ink">
                <Hash className="h-3 w-3 text-ink-soft" />
                {String(student.student_ref)}
              </span>
            )}
            {student.email && (
              <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
                <Mail className="h-3 w-3" />
                {String(student.email)}
              </span>
            )}
            {shown.student.className && (
              <span className="text-xs font-medium text-evergreen-800">{shown.student.className}</span>
            )}
          </>
        }
        actions={
          <>
            <ButtonLink href="/dashboard/gradebook" variant="outline" className="text-xs">
              Open gradebook
            </ButtonLink>
            <ButtonLink href="/dashboard/assessments" variant="primary" className="text-xs">
              Record assessment
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <StudentRecordView
            record={shown}
            gradebook={view.gradebook}
            assessmentHref={(aid) => `/dashboard/assessments/${aid}`}
          />
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-soft">
              Student details
            </h2>
            <dl className="mt-3 divide-y divide-evergreen-950/[0.06] text-[13px]">
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-ink-soft">Reference</dt>
                <dd className="font-mono text-xs font-medium text-[#062518]">
                  {student.student_ref ? String(student.student_ref) : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-ink-soft">Class</dt>
                <dd className="font-medium text-[#062518]">{shown.student.className ?? "Unassigned"}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-ink-soft">Status</dt>
                <dd className="capitalize font-medium text-[#062518]">{statusStr}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-ink-soft">Counting marks</dt>
                <dd className="tabular-nums font-medium text-[#062518]">{shown.countedAssessments}</dd>
              </div>
            </dl>
          </Card>

          <Card className="bg-[#f8f9f6] p-5 text-xs leading-relaxed text-ink-soft">
            <p className="font-semibold text-[#062518]">Examination results</p>
            <p className="mt-1.5">
              Examination marks, moderation and published results remain in{" "}
              <Link href="/dashboard/results" className="font-medium text-evergreen-800 underline underline-offset-2">
                Results management
              </Link>
              . This profile tracks classroom assessments that consolidate into official reports.
            </p>
            <div className="mt-3">
              <Badge tone="gray">{shown.countedAssessments} counting assessments</Badge>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
