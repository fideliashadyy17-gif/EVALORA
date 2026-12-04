import { PageNavigation } from "@/components/PageNavigation";
import {
  DashboardDisclosure,
  DashboardEmptyState,
  DashboardMetricStrip,
  DashboardPageHeader,
  DashboardTableContainer,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, DataTable, Field, Input, Select, Textarea } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { loadMemberProfileMap } from "@/lib/memberProfiles";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { Plus, School } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { classLifecycle, saveClassForm, transferStudent, withdrawEnrollment } from "../actions";
import { AssistantPanel } from "@/components/dashboard/AssistantPanel";

export const metadata: Metadata = { title: "Classes" };
export const dynamic = "force-dynamic";

interface SP { q?: string; year?: string; level?: string; status?: string; sort?: string; edit?: string; roster?: string; ok?: string; e?: string; page?: string }

/** Academic Management → Classes: full class lifecycle for one school. */
export default async function ClassesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const { canEdit, isManager } = await canOperateMany(ctx, org.id, {
    canEdit: { permission: "classes.edit", module: "classes" },
    isManager: { permission: "classes.delete", module: "classes" },
  });
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "classes", "/dashboard?e=module");

  const [{ data: years }, { data: levels }, { data: departments }, { data: members }] = await Promise.all([
    supabase.from("academic_years").select("id, name, is_current").eq("organization_id", org.id).order("created_at", { ascending: false }),
    supabase.from("education_levels").select("id, name").eq("organization_id", org.id).order("sort").order("name"),
    supabase.from("departments").select("id, name").eq("organization_id", org.id).order("sort").order("name"),
    supabase.from("organization_members").select("user_id, role").eq("organization_id", org.id).eq("status", "active"),
  ]);
  // Do not join `profiles` here: an embedded read is subject to the same row
  // policy (prof_select: id = auth.uid()), so the join returned null for every
  // colleague and the selector fell back to bare emails — and to the literal
  // "Member" label when an email was absent. Read the names with the admin
  // client, scoped to this organization's own member ids.
  const memberIds = [...new Set((members ?? []).map((m) => m.user_id))];
  const nameById = await loadMemberProfileMap(memberIds);
  const teachers = (members ?? [])
    .filter((m) => ["owner", "admin", "teacher", "organizer"].includes(m.role))
    .map((m) => {
      const p = nameById.get(m.user_id);
      return { id: m.user_id, name: p?.full_name || p?.email || "Member" };
    });
  const yearName = new Map((years ?? []).map((y) => [y.id, y.name]));
  const levelName = new Map((levels ?? []).map((l) => [l.id, l.name]));
  const deptName = new Map((departments ?? []).map((d) => [d.id, d.name]));
  const teacherName = new Map(teachers.map((t) => [t.id, t.name]));

  const status = sp.status === "archived" ? "archived" : sp.status === "all" ? "all" : "active";
  let query = supabase.from("classes").select("*").eq("organization_id", org.id);
  if (status !== "all") query = query.eq("status", status);
  if (sp.year) query = query.eq("academic_year_id", sp.year);
  if (sp.level) query = query.eq("level_id", sp.level);
  if (sp.q) query = query.or(`name.ilike.%${sp.q}%,code.ilike.%${sp.q}%`);
  query = sp.sort === "capacity" ? query.order("capacity", { ascending: false })
    : sp.sort === "recent" ? query.order("created_at", { ascending: false })
    : query.order("name");
  const { data: classes } = await query.limit(500);
  const classIds = (classes ?? []).map((c) => c.id);

  const { data: enrollments } = classIds.length
    ? await supabase.from("student_enrollments").select("id, class_id, student_id, status").eq("organization_id", org.id).in("class_id", classIds).eq("status", "active")
    : { data: [] };
  const enrolledCount = new Map<string, number>();
  for (const e of enrollments ?? []) enrolledCount.set(e.class_id, (enrolledCount.get(e.class_id) ?? 0) + 1);

  const editClass = sp.edit ? (classes ?? []).find((c) => c.id === sp.edit) : null;
  const rosterClass = sp.roster ? (classes ?? []).find((c) => c.id === sp.roster) : null;
  let roster: { enrollment_id: string; student: { id: string; full_name: string; email: string | null; student_ref: string | null; status: string } }[] = [];
  if (rosterClass) {
    const { data } = await supabase.from("student_enrollments")
      .select("id, students(id, full_name, email, student_ref, status)")
      .eq("organization_id", org.id).eq("class_id", rosterClass.id).eq("status", "active").order("created_at");
    roster = (data ?? []).map((e) => ({
      enrollment_id: e.id,
      student: e.students as unknown as { id: string; full_name: string; email: string | null; student_ref: string | null; status: string },
    })).filter((r) => r.student);
  }

  const backUrl = "/dashboard/academics/classes";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 25;
  const totalEnrollments = (enrollments ?? []).length;
  const unassignedCount = (classes ?? []).filter((c) => !c.teacher_id).length;

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Academics · Cohorts"
        title="Classes"
        description="Manage your school's active and archived classes by academic year and education level, inspect rosters, and transfer students."
        badge={<Badge tone="green">{(classes ?? []).length} classes</Badge>}
        actions={
          <>
            <ButtonLink href="/dashboard/academics" variant="outline" className="text-xs">
              Academic structure
            </ButtonLink>
            {canEdit && (
              <ButtonLink href="#class-form" variant="primary" className="text-xs">
                {editClass ? "Editing class" : "New class"}
              </ButtonLink>
            )}
          </>
        }
      />

      {sp.ok && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Done — classes updated.
        </p>
      )}
      {sp.e && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {decodeURIComponent(sp.e)}
        </p>
      )}

      <DashboardMetricStrip
        items={[
          { label: "Classes shown", value: (classes ?? []).length },
          { label: "Active enrollments", value: totalEnrollments, tone: "emerald" },
          {
            label: "Unassigned teacher",
            value: unassignedCount,
            tone: unassignedCount > 0 ? "gold" : "muted",
          },
        ]}
      />

      {(years ?? []).length === 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No academic year exists yet.{" "}
          <Link className="font-semibold underline" href="/dashboard/academics">
            Create your academic year and levels first
          </Link>{" "}
          — classes and student registration are organized by year.
        </p>
      )}

      <DashboardTableContainer
        title="Class directory"
        subtitle={`${(classes ?? []).length} class${(classes ?? []).length === 1 ? "" : "es"} · capacity & teacher coverage`}
        toolbar={
          <form method="get" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_0.8fr_0.9fr_auto]">
            <Input name="q" defaultValue={sp.q ?? ""} placeholder="Search name or code…" aria-label="Search classes" className="h-9 py-1 text-xs" />
            <Select name="year" defaultValue={sp.year ?? ""} aria-label="Academic year" className="h-9 py-1 text-xs">
              <option value="">All years</option>
              {(years ?? []).map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </Select>
            <Select name="level" defaultValue={sp.level ?? ""} aria-label="Level" className="h-9 py-1 text-xs">
              <option value="">All levels</option>
              {(levels ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
            <Select name="status" defaultValue={status} aria-label="Status" className="h-9 py-1 text-xs">
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </Select>
            <Select name="sort" defaultValue={sp.sort ?? "name"} aria-label="Sort" className="h-9 py-1 text-xs">
              <option value="name">Name A–Z</option>
              <option value="capacity">Capacity</option>
              <option value="recent">Recent</option>
            </Select>
            <div className="flex items-center gap-2">
              <Button type="submit" variant="outline" className="h-9 px-3 py-1 text-xs">Apply</Button>
              {(sp.q || sp.year || sp.level || sp.status || sp.sort) && (
                <Link href={backUrl} className="text-xs font-medium text-evergreen-800 underline underline-offset-2">
                  Clear
                </Link>
              )}
            </div>
          </form>
        }
      >
        {(classes ?? []).length === 0 ? (
          <div className="p-6">
            <DashboardEmptyState
              icon={<School className="h-5 w-5" />}
              title="No classes found"
              description={canEdit ? "Expand “Create a class” below to add your first class cohort." : "No classes match these filters."}
            />
          </div>
        ) : (
          <>
            <DataTable head={["Class", "Year", "Level", "Teacher", "Utilization", "Status", "Actions"]} label="School classes">
              {(classes ?? []).slice((page - 1) * pageSize, page * pageSize).map((c) => {
                const n = enrolledCount.get(c.id) ?? 0;
                const cap = Math.max(1, Number(c.capacity ?? 40));
                const fillPct = Math.min(100, Math.round((n / cap) * 100));
                const over = n > cap;
                const tName = c.teacher_id ? teacherName.get(c.teacher_id) : null;
                return (
                  <tr key={c.id} className="align-middle">
                    <td>
                      <strong className="text-[13.5px] font-semibold text-[#062518]">{c.name}</strong>
                      <span className="mt-0.5 block text-xs text-ink-soft">
                        {c.code ? <span className="font-mono">{c.code}</span> : "No code"}
                        {c.department_id && deptName.get(c.department_id) ? ` · ${deptName.get(c.department_id)}` : ""}
                      </span>
                    </td>
                    <td className="tabular-nums text-xs text-ink-soft">
                      {c.academic_year_id ? yearName.get(c.academic_year_id) ?? "—" : "—"}
                    </td>
                    <td className="text-xs text-ink-soft">
                      {c.level_id ? levelName.get(c.level_id) ?? "—" : "—"}
                    </td>
                    <td className="text-xs">
                      {tName ? (
                        <span className="font-medium text-[#062518]">{tName}</span>
                      ) : (
                        <Badge tone="amber">Unassigned</Badge>
                      )}
                    </td>
                    <td className="min-w-[120px]">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className={over ? "font-semibold text-amber-800" : "font-medium text-[#062518]"}>
                          {n} / {c.capacity}
                        </span>
                        <span className="text-[11px] text-ink-soft">{fillPct}%</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-950/[0.08]">
                        <div
                          className={`h-full rounded-full ${over ? "bg-amber-600" : "bg-evergreen-700"}`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </td>
                    <td>
                      <Badge tone={c.status === "active" ? "green" : "gray"}>{c.status}</Badge>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
                        <Link className="font-semibold text-evergreen-800 underline-offset-2 hover:underline" href={`${backUrl}?roster=${c.id}`}>
                          Roster
                        </Link>
                        {canEdit && (
                          <Link className="text-evergreen-800 underline-offset-2 hover:underline" href={`${backUrl}?edit=${c.id}#class-form`}>
                            Edit
                          </Link>
                        )}
                        {canEdit && (
                          <form action={classLifecycle} className="inline">
                            <input type="hidden" name="back" value={backUrl} />
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="op" value={c.status === "active" ? "archive" : "restore"} />
                            <button className="text-ink-soft underline-offset-2 hover:text-[#062518] hover:underline" type="submit">
                              {c.status === "active" ? "Archive" : "Restore"}
                            </button>
                          </form>
                        )}
                        {isManager && (
                          <details>
                            <summary className="cursor-pointer text-red-700 underline-offset-2 hover:underline">Delete</summary>
                            <form action={classLifecycle} className="mt-2 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
                              <input type="hidden" name="back" value={backUrl} />
                              <input type="hidden" name="id" value={c.id} />
                              <input type="hidden" name="op" value="delete" />
                              <label className="flex items-start gap-2 text-xs text-red-900">
                                <input type="checkbox" name="confirm" className="mt-0.5" />
                                Permanently delete this class (blocked if it has enrollment history — archive instead).
                              </label>
                              <Button type="submit" variant="danger" className="text-xs">Delete class</Button>
                            </form>
                          </details>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
            <div className="border-t border-evergreen-950/[0.06] px-4 py-2">
              <PageNavigation
                page={page}
                pageSize={pageSize}
                total={(classes ?? []).length}
                pathname={backUrl}
                query={{ q: sp.q, year: sp.year, level: sp.level, status: sp.status, sort: sp.sort }}
                label="classes"
              />
            </div>
          </>
        )}
      </DashboardTableContainer>

      {rosterClass && (
        <DashboardTableContainer
          title={`Roster — ${rosterClass.name}`}
          subtitle={`${roster.length} active student${roster.length === 1 ? "" : "s"}`}
          action={<ButtonLink href="/dashboard/students" variant="outline" className="text-xs">Register students</ButtonLink>}
        >
          {roster.length === 0 ? (
            <div className="p-6">
              <DashboardEmptyState
                title="No students enrolled"
                description="Register students and enroll them into this class, or import a class register from the Students page."
              />
            </div>
          ) : (
            <DataTable head={["Student", "Reference", "Email", "Transfer to", "Actions"]} label={`Roster for ${rosterClass.name}`}>
              {roster.map(({ enrollment_id, student }) => (
                <tr key={enrollment_id} className="align-middle">
                  <td className="font-semibold text-[#062518]">{student.full_name}</td>
                  <td className="font-mono text-xs text-ink-soft">{student.student_ref ?? "—"}</td>
                  <td className="text-xs text-ink-soft">{student.email ?? "—"}</td>
                  <td>
                    {canEdit ? (
                      <form action={transferStudent} className="flex items-center gap-2">
                        <input type="hidden" name="back" value={`${backUrl}?roster=${rosterClass.id}`} />
                        <input type="hidden" name="student_id" value={student.id} />
                        <Select name="class_id" aria-label="Destination class" className="h-8 py-1 text-xs">
                          {(classes ?? []).filter((c) => c.id !== rosterClass.id && c.status === "active").map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </Select>
                        <Button type="submit" variant="outline" className="h-8 px-2.5 py-1 text-xs">Transfer</Button>
                      </form>
                    ) : "—"}
                  </td>
                  <td>
                    {canEdit && (
                      <form action={withdrawEnrollment}>
                        <input type="hidden" name="back" value={`${backUrl}?roster=${rosterClass.id}`} />
                        <input type="hidden" name="enrollment_id" value={enrollment_id} />
                        <button className="text-xs font-medium text-red-700 underline-offset-2 hover:underline" type="submit">
                          Remove from class
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </DashboardTableContainer>
      )}

      {canEdit && (
        <DashboardDisclosure
          id="class-form"
          title={editClass ? `Edit class — ${editClass.name}` : "Create a class"}
          description="Assign an academic year, education level, homeroom teacher, and student capacity."
          icon={<Plus className="h-4 w-4" />}
          defaultOpen={Boolean(editClass) || (classes ?? []).length === 0}
          className="scroll-mt-24"
        >
          <form action={saveClassForm} className="grid gap-4 sm:grid-cols-3">
            <input type="hidden" name="back" value={backUrl} />
            <input type="hidden" name="id" value={editClass?.id ?? ""} />
            <Field label="Class name *">
              <Input name="name" required defaultValue={editClass?.name ?? ""} placeholder="e.g. Grade 10 — MYP 5" />
            </Field>
            <Field label="Class code">
              <Input name="code" defaultValue={editClass?.code ?? ""} placeholder="Optional, unique per year" />
            </Field>
            <Field label="Academic year">
              <Select name="academic_year_id" defaultValue={editClass?.academic_year_id ?? (years ?? []).find((y) => y.is_current)?.id ?? ""}>
                <option value="">No year</option>
                {(years ?? []).map((y) => <option key={y.id} value={y.id}>{y.name}{y.is_current ? " (current)" : ""}</option>)}
              </Select>
            </Field>
            <Field label="Education level">
              <Select name="level_id" defaultValue={editClass?.level_id ?? ""}>
                <option value="">None</option>
                {(levels ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </Select>
            </Field>
            <Field label="Department / stream">
              <Select name="department_id" defaultValue={editClass?.department_id ?? ""}>
                <option value="">None</option>
                {(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Class teacher">
              <Select name="teacher_id" defaultValue={editClass?.teacher_id ?? ""}>
                <option value="">Unassigned</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Capacity">
              <Input type="number" name="capacity" min={1} max={1000} defaultValue={editClass?.capacity ?? 40} />
            </Field>
            <Field label="Status">
              <Select name="status" defaultValue={editClass?.status ?? "active"}>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            </Field>
            <Field label="Description" className="sm:col-span-3">
              <Textarea name="description" rows={2} defaultValue={editClass?.description ?? ""} placeholder="Optional notes about this class" />
            </Field>
            <div className="flex gap-3 sm:col-span-3">
              <Button type="submit" variant="primary" className="text-xs">
                {editClass ? "Save changes" : "Create class"}
              </Button>
              {editClass && <ButtonLink href={backUrl} variant="ghost" className="text-xs">Cancel editing</ButtonLink>}
            </div>
          </form>
        </DashboardDisclosure>
      )}

      <AssistantPanel title="Class management assistant" />
    </div>
  );
}
