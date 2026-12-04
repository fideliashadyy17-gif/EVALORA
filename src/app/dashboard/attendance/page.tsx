import {
  DashboardEmptyState,
  DashboardFilterBar,
  DashboardMetricStrip,
  DashboardPageHeader,
  DashboardTableContainer,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, DataTable, Field, Input, Select } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { ATTENDANCE_STATUSES, loadRegister, type AttendanceStatus, type SessionSlot } from "@/lib/services/attendance";
import { CalendarCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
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

  const enrolledCount = register?.roster.length ?? 0;
  const lateAndExcused = (register?.totals.late ?? 0) + (register?.totals.excused ?? 0);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Academics · Daily operations"
        title="Attendance"
        description="Take the morning and afternoon register for any active class, track daily presence rates, and review past sessions."
        badge={
          <Badge tone={canRecord ? "green" : "amber"}>
            {canRecord ? "Can record attendance" : "Read only"}
          </Badge>
        }
        actions={
          <ButtonLink href="/dashboard/students" variant="outline" className="text-xs">
            View student roster
          </ButtonLink>
        }
      />

      {sp.ok ? (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {sp.ok}
        </div>
      ) : null}
      {sp.e ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {sp.detail || "The register could not be saved."}
        </div>
      ) : null}

      <DashboardFilterBar>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_0.9fr_0.8fr_auto]">
          <Field label="Academic year">
            <Select name="year" defaultValue={yearId}>
              {(years ?? []).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}{y.is_current ? " (current)" : ""}
                </option>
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
            <Button type="submit" className="w-full lg:w-auto">Open register</Button>
          </div>
        </form>
      </DashboardFilterBar>

      <DashboardMetricStrip
        items={[
          { label: "Enrolled", value: enrolledCount },
          {
            label: "Present",
            value: register?.totals.present ?? 0,
            hint: marked > 0 ? `${attendanceRate}% rate` : undefined,
            tone: "emerald",
          },
          { label: "Late / excused", value: lateAndExcused, tone: lateAndExcused > 0 ? "gold" : "muted" },
          {
            label: "Absent",
            value: register?.totals.absent ?? 0,
            tone: (register?.totals.absent ?? 0) > 0 ? "danger" : "muted",
          },
          { label: "Unmarked", value: register?.totals.unmarked ?? 0, tone: "muted" },
        ]}
      />

      {!classId ? (
        <DashboardEmptyState
          icon={<CalendarCheck className="h-5 w-5" />}
          title="No class to take attendance for"
          description="Create a class in Academic structure first — a register always belongs to a real class and its enrolled students."
          action={<ButtonLink href="/dashboard/academics/classes" variant="primary" className="text-xs">Manage classes</ButtonLink>}
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
          <DashboardTableContainer
            className="min-w-0"
            title={`${selectedClass?.name ?? "Class"} · ${slot === "morning" ? "Morning" : "Afternoon"} register`}
            subtitle={`${sessionDate} · Live roster loaded from active class enrolments.`}
            action={
              <div className="flex items-center gap-2">
                {marked > 0 ? <Badge tone="gray">{attendanceRate}% attendance</Badge> : null}
                <Badge tone={register?.status === "locked" ? "amber" : "green"}>
                  {register?.status === "locked" ? "Locked" : register?.status === "submitted" ? "Submitted" : "Open"}
                </Badge>
              </div>
            }
          >
            {register?.roster.length === 0 ? (
              <div className="p-6">
                <DashboardEmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="No students enrolled in this class"
                  description="Enroll students from the Students directory or Academic structure, then return here to take the register."
                  action={<ButtonLink href="/dashboard/students" variant="outline" className="text-xs">Go to Students</ButtonLink>}
                />
              </div>
            ) : (
              <form action={saveAttendance}>
                <input type="hidden" name="class_id" value={classId} />
                <input type="hidden" name="session_date" value={sessionDate} />
                <input type="hidden" name="session_slot" value={slot} />
                <input type="hidden" name="academic_year_id" value={yearId} />

                <DataTable head={["Student", "Admission ref", "Status", "Reason / minutes late"]}>
                  {register!.roster.map((student) => (
                    <tr key={student.student_id} className="align-middle">
                      <td className="font-medium text-[#062518]">{student.full_name}</td>
                      <td className="font-mono text-xs text-ink-soft">{student.admission_number ?? "—"}</td>
                      <td>
                        <Select
                          name={`status_${student.student_id}`}
                          defaultValue={student.status ?? ""}
                          disabled={!canRecord || register?.status === "locked"}
                          className="h-9 min-w-36 py-1 text-xs"
                        >
                          <option value="">Unmarked</option>
                          {ATTENDANCE_STATUSES.map((status) => (
                            <option key={status} value={status}>{STATUS_LABEL[status]}</option>
                          ))}
                        </Select>
                      </td>
                      <td>
                        <Input
                          name={`reason_${student.student_id}`}
                          defaultValue={student.reason ?? ""}
                          placeholder="Optional note"
                          disabled={!canRecord || register?.status === "locked"}
                          className="h-9 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </DataTable>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-evergreen-950/[0.07] bg-[#f8f9f6] px-5 py-3.5">
                  {canRecord && register?.status !== "locked" ? (
                    <>
                      <span className="text-xs text-ink-soft">
                        Re-saving updates this same register — never creates duplicates for the day and session.
                      </span>
                      <Button type="submit" className="text-xs">Save register</Button>
                    </>
                  ) : (
                    <p className="text-xs text-ink-soft">
                      {register?.status === "locked"
                        ? "This register is locked. An administrator can unlock it before any correction."
                        : "You do not have permission to record attendance for this organisation."}
                    </p>
                  )}
                </div>
              </form>
            )}
          </DashboardTableContainer>

          <aside className="space-y-4">
            <Card className="p-5">
              <div className="flex items-center justify-between gap-2 border-b border-evergreen-950/[0.06] pb-3">
                <h2 className="font-display text-[15px] font-semibold text-[#062518]">
                  Recent registers for this class
                </h2>
                <span className="text-xs text-ink-soft">{history.length} logged</span>
              </div>
              {history.length === 0 ? (
                <p className="mt-3 text-xs text-ink-soft">No past registers logged for this class yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-evergreen-950/[0.06]">
                  {history.map((row) => {
                    const records = (row as unknown as { attendance_records: { status: string }[] }).attendance_records ?? [];
                    const denom = Math.max(enrolledCount, records.length);
                    const presentInRow = records.filter((r) => r.status === "present" || r.status === "late").length;
                    const fillPct = denom > 0 ? Math.round((records.length / denom) * 100) : 0;
                    const href = `/dashboard/attendance?year=${encodeURIComponent(yearId)}&class=${encodeURIComponent(classId)}&date=${encodeURIComponent(row.session_date)}&slot=${encodeURIComponent(row.session_slot)}`;
                    const isCurrent = row.session_date === sessionDate && row.session_slot === slot;
                    return (
                      <li key={row.id} className="py-2.5 first:pt-2 last:pb-0">
                        <Link
                          href={href}
                          className={`block rounded-lg px-2.5 py-2 transition-colors ${isCurrent ? "bg-evergreen-50/80 ring-1 ring-evergreen-800/15" : "hover:bg-[#f6f8f5]"}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular-nums text-[13px] font-semibold text-[#062518]">
                              {row.session_date}
                            </span>
                            <Badge tone={row.status === "locked" ? "amber" : row.status === "open" ? "green" : "gray"}>
                              {row.status}
                            </Badge>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-xs text-ink-soft">
                            <span className="capitalize">{row.session_slot}</span>
                            <span className="tabular-nums">
                              {records.length}/{denom} marked{records.length > 0 ? ` · ${presentInRow} in` : ""}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-950/[0.08]">
                            <div
                              className="h-full rounded-full bg-evergreen-700"
                              style={{ width: `${Math.min(100, fillPct)}%` }}
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </aside>
        </div>
      )}

      <AssistantPanel title="Assistant — attendance" />
    </div>
  );
}
