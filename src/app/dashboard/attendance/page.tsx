import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, Button, Card, DataTable, EmptyState, Field, Input, Select, StatCard, Textarea } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { ATTENDANCE_STATUSES, loadRegister, type AttendanceStatus, type SessionSlot } from "@/lib/services/attendance";
import { CalendarCheck, CheckCircle2, Clock, UserX } from "lucide-react";
import type { Metadata } from "next";
import { AssistantPanel } from "@/components/dashboard/AssistantPanel";
import { saveAttendance } from "./actions";

export const metadata: Metadata = { title: "Attendance" };
export const dynamic = "force-dynamic";

interface SP {
  year?: string;
  class?: string;
  date?: string;
  slot?: string;
  subject?: string;
  ok?: string;
  e?: string;
  detail?: string;
}

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Excused",
};

function todayInSchoolTimezone(): string {
  // A date-only default. The school's own clock is the authority for "today",
  // and the browser sends the resolved date back, so a student marking from
  // another timezone cannot shift the register onto the wrong day.
  return new Date().toISOString().slice(0, 10);
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "attendance", "/dashboard?e=module");

  const canRecord = await canOperate(ctx, org.id, "classes.edit", "attendance");

  const [{ data: years }, { data: classes }] = await Promise.all([
    supabase
      .from("academic_years")
      .select("id, name, is_current")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("classes")
      .select("id, name, academic_year_id, level_id, education_levels(name)")
      .eq("organization_id", org.id)
      .eq("status", "active")
      .order("name"),
  ]);

  type ClassRow = { id: string; name: string; academic_year_id: string | null; level_id: string | null; education_levels: { name: string } | null };
  const classRows = ((classes ?? []) as unknown as ClassRow[]) ?? [];

  const yearId = sp.year && years?.some((y) => y.id === sp.year)
    ? sp.year
    : (years ?? []).find((y) => y.is_current)?.id ?? years?.[0]?.id ?? "";

  const yearClasses = classRows.filter((c) => !yearId || c.academic_year_id === yearId);
  const classId = sp.class && yearClasses.some((c) => c.id === sp.class) ? sp.class : yearClasses[0]?.id ?? "";
  const sessionDate = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : todayInSchoolTimezone();
  const slot: SessionSlot = sp.slot === "afternoon" ? "afternoon" : "morning";

  const register = classId
    ? await loadRegister(supabase, { organizationId: org.id, classId, sessionDate, sessionSlot: slot })
    : null;

  const history = classId
    ? await (async () => {
        const { data } = await supabase
          .from("attendance_sessions")
          .select("id, session_date, session_slot, status, attendance_records(status)")
          .eq("organization_id", org.id)
          .eq("class_id", classId)
          .order("session_date", { ascending: false })
          .limit(10);
        return data ?? [];
      })()
    : [];

  const selectedClass = yearClasses.find((c) => c.id === classId);
  const marked = (register?.totals.present ?? 0) + (register?.totals.absent ?? 0) + (register?.totals.late ?? 0) + (register?.totals.excused ?? 0);
  const attendanceRate = marked > 0
    ? Math.round((((register?.totals.present ?? 0) + (register?.totals.late ?? 0)) / marked) * 100)
    : 0;

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Attendance"
        description="Take the morning and afternoon register for a class, then review any past session."
        badge={
          <Badge tone={canRecord ? "green" : "amber"}>
            {canRecord ? "You can record attendance" : "Read only"}
          </Badge>
        }
      />

      {sp.ok ? (
        <Card className="border-emerald-200 bg-emerald-50">
          <p className="text-sm text-emerald-900">{sp.ok}</p>
        </Card>
      ) : null}
      {sp.e ? (
        <Card className="border-rose-200 bg-rose-50">
          <p className="text-sm text-rose-900">{sp.detail || "The register could not be saved."}</p>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Enrolled" value={String(register?.roster.length ?? 0)} icon={<CalendarCheck className="h-4 w-4" />} />
        <StatCard label="Present" value={String(register?.totals.present ?? 0)} icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatCard label="Absent" value={String(register?.totals.absent ?? 0)} icon={<UserX className="h-4 w-4" />} />
        <StatCard label="Unmarked" value={String(register?.totals.unmarked ?? 0)} icon={<Clock className="h-4 w-4" />} />
      </div>

      <Card>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Academic year">
            <Select name="year" defaultValue={yearId}>
              {(years ?? []).map((y) => (
                <option key={y.id} value={y.id}>{y.name}{y.is_current ? " (current)" : ""}</option>
              ))}
            </Select>
          </Field>
          <Field label="Class">
            <Select name="class" defaultValue={classId}>
              {yearClasses.length === 0 ? <option value="">No classes in this year</option> : null}
              {yearClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.education_levels?.name ? ` · ${c.education_levels.name}` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" name="date" defaultValue={sessionDate} />
          </Field>
          <Field label="Session">
            <Select name="slot" defaultValue={slot}>
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
            </Select>
          </Field>
          <div className="flex items-end">
            <Button type="submit" className="w-full">Open register</Button>
          </div>
        </form>
      </Card>

      {!classId ? (
        <EmptyState
          title="No class to take attendance for"
          body="Create a class in Academic structure first — a register always belongs to a real class and its enrolled students."
        />
      ) : (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-evergreen-950">
                {selectedClass?.name ?? "Class"} · {sessionDate} · {slot === "morning" ? "Morning" : "Afternoon"}
              </h2>
              <p className="text-sm text-ink-soft">
                The roster is read from real enrolments. Students who joined appear; students who left do not.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={register?.status === "locked" ? "amber" : "green"}>
                {register?.status === "locked" ? "Locked" : register?.status === "submitted" ? "Submitted" : "Open"}
              </Badge>
              {marked > 0 ? <Badge tone="gray">{attendanceRate}% attendance</Badge> : null}
            </div>
          </div>

          {register?.roster.length === 0 ? (
            <EmptyState
              title="No students enrolled in this class"
              body="Enrol students from Students or Academic structure, then take the register."
            />
          ) : (
            <form action={saveAttendance} className="space-y-3">
              <input type="hidden" name="class_id" value={classId} />
              <input type="hidden" name="session_date" value={sessionDate} />
              <input type="hidden" name="session_slot" value={slot} />
              <input type="hidden" name="academic_year_id" value={yearId} />

              <DataTable head={["Student", "Admission number", "Status", "Reason / minutes late"]}>
                {register!.roster.map((student) => (
                  <tr key={student.student_id} className="border-b border-evergreen-900/10 last:border-0">
                    <td className="px-4 py-3 font-medium text-evergreen-950">{student.full_name}</td>
                    <td className="px-4 py-3 text-ink-soft">{student.admission_number ?? "—"}</td>
                    <td className="px-4 py-3">
                      <Select
                        name={`status_${student.student_id}`}
                        defaultValue={student.status ?? ""}
                        disabled={!canRecord || register?.status === "locked"}
                      >
                        <option value="">Unmarked</option>
                        {ATTENDANCE_STATUSES.map((status) => (
                          <option key={status} value={status}>{STATUS_LABEL[status]}</option>
                        ))}
                      </Select>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        name={`reason_${student.student_id}`}
                        defaultValue={student.reason ?? ""}
                        placeholder="Optional"
                        disabled={!canRecord || register?.status === "locked"}
                      />
                    </td>
                  </tr>
                ))}
              </DataTable>

              {canRecord && register?.status !== "locked" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit">Save register</Button>
                  <span className="text-xs text-ink-soft">
                    Re-saving updates the same register — it never creates a duplicate for the same day and session.
                  </span>
                </div>
              ) : (
                <p className="text-sm text-ink-soft">
                  {register?.status === "locked"
                    ? "This register is locked. An administrator can unlock it before any correction."
                    : "You do not have permission to record attendance for this organisation."}
                </p>
              )}
            </form>
          )}
        </Card>
      )}

      {history.length ? (
        <Card>
          <h2 className="mb-2 text-base font-semibold text-evergreen-950">Recent registers for this class</h2>
          <DataTable head={["Date", "Session", "Status", "Marked"]}>
            {history.map((row) => {
              const records = (row as unknown as { attendance_records: { status: string }[] }).attendance_records ?? [];
              return (
                <tr key={row.id} className="border-b border-evergreen-900/10 last:border-0">
                  <td className="px-4 py-3">{row.session_date}</td>
                  <td className="px-4 py-3 capitalize">{row.session_slot}</td>
                  <td className="px-4 py-3"><Badge tone={row.status === "locked" ? "amber" : "gray"}>{row.status}</Badge></td>
                  <td className="px-4 py-3 text-ink-soft">{records.length} of {register?.roster.length ?? records.length}</td>
                </tr>
              );
            })}
          </DataTable>
        </Card>
      ) : null}

      <AssistantPanel title="Assistant — attendance" />
    </div>
  );
}
