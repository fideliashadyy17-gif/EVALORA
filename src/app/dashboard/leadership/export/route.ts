import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { canOperate } from "@/lib/operationalAccess";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadInstitutionOverview } from "@/lib/institutionServer";
import { toCsv } from "@/lib/utils";

/**
 * Leadership data as CSV.
 *
 * This is the same loader the page renders, so the file and the screen can
 * never disagree — and it runs the same authorization, so a download is not a
 * way around a scope. Three sheets in one file, separated by a blank line and a
 * titled header rather than by inventing a second export format.
 *
 * Undefined figures are written as an empty cell, exactly as the page shows
 * "—": a spreadsheet that receives 0 for "no register" would be worse than the
 * page it came from.
 */
export const dynamic = "force-dynamic";

const cell = (value: number | null | undefined) => (value === null || value === undefined ? "" : value);

export async function GET(request: Request) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return new Response("No active organization", { status: 403 });

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  if (!moduleEnabled(entitlement.modules, "org_reports")) {
    return new Response("Reporting is not included in this organization's plan", { status: 403 });
  }
  // A separate permission from reading the page: exporting pupil data leaves the
  // building, so it is gated on reports.export.
  const allowed = await canOperate(ctx, org.id, "reports.export", "org_reports");
  if (!allowed) return new Response("Export is not permitted for your role", { status: 403 });

  const url = new URL(request.url);
  const today = new Date().toISOString().slice(0, 10);
  const view = await loadInstitutionOverview(createAdminClient(), ctx, org.id, {
    today,
    windowDays: url.searchParams.get("window") === "7" ? 7 : url.searchParams.get("window") === "90" ? 90 : 30,
    classId: url.searchParams.get("class") ?? undefined,
  });
  if (!view) return new Response("Not permitted", { status: 403 });

  const rows: (string | number | null)[][] = [
    ["Evalora leadership export"],
    ["Organization", org.name ?? ""],
    ["Generated for", today],
    [`Activity window`, `${view.windowDays} days`],
    ["Scope", view.scope.restricted ? "Your own classes only" : "Whole institution"],
    ...(view.scope.truncated.length > 0 ? [["Bounded", `Truncated: ${view.scope.truncated.join(", ")}`]] : []),
    [],
    ["Classes"],
    ["Class", "Students", "Marked students", "Average %", "Assessments", "Published", "Marks owed", "Attendance %", "Attendance of"],
    ...view.performance.allClasses.map((klass) => [
      klass.className,
      klass.studentCount,
      klass.markedStudents,
      cell(klass.averagePercent),
      klass.assessmentsRecorded,
      klass.assessmentsPublished,
      klass.outstandingMarks,
      cell(klass.attendanceRate?.value),
      cell(klass.attendanceRate?.of),
    ]),
    [],
    ["Subjects"],
    ["Subject", "Assessments", "Students", "Average %"],
    ...view.performance.allSubjects.map((subject) => [
      subject.subjectName,
      subject.assessments,
      subject.students,
      cell(subject.averagePercent),
    ]),
    [],
    ["Students below 50%"],
    ["Student", "Class", "Average %"],
    ...view.performance.struggling.map((student) => [student.name, student.className ?? "", student.averagePercent]),
    [],
    ["Teacher activity (workload, not a teaching score)"],
    ["Teacher", "Classes", "Assessments entered", "Published", "Examinations", "Scripts owed"],
    ...view.teachers.map((teacher) => [
      teacher.name,
      teacher.classes.join(" | "),
      teacher.assessmentsRecorded,
      teacher.assessmentsPublished,
      teacher.examsAuthored,
      teacher.scriptsOnAuthoredExamsAwaitingMarking,
    ]),
    [],
    ["Risks"],
    ["Severity", "Item", "Detail"],
    ...view.risks.map((risk) => [risk.severity, risk.title, risk.detail]),
  ];

  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leadership-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
