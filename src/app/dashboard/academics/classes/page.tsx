import { PageNavigation } from "@/components/PageNavigation";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, DataTable, EmptyState, Field, Input, Select, StatCard, Textarea } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { loadMemberProfileMap } from "@/lib/memberProfiles";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { BookOpen, GraduationCap, Users } from "lucide-react";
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
    <>
      <DashboardPageHeader
        title="Classes"
        description="Create and manage your school's classes by academic year and education level, view rosters and move students between classes."
        badge={<Badge tone="green">{(classes ?? []).length} classes</Badge>}
        actions={<ButtonLink href="/dashboard/academics" variant="outline">Academic structure</ButtonLink>}
      />
      {sp.ok && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Done — classes updated.</p>}
      {sp.e && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{decodeURIComponent(sp.e)}</p>}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Classes shown" value={(classes ?? []).length} icon={<BookOpen className="h-5 w-5" />} />
        <StatCard label="Active enrollments" value={totalEnrollments} icon={<Users className="h-5 w-5" />} />
        <StatCard label="Unassigned teacher" value={unassignedCount} icon={<GraduationCap className="h-5 w-5" />} />
      </div>

      {(years ?? []).length === 0 && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No academic year exists yet. <Link className="font-semibold underline" href="/dashboard/academics">Create your academic year and levels first</Link> — classes and student registration are organized by year.
        </p>
      )}

      {canEdit && (
        <Card className="mb-6 p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">{editClass ? `Edit class — ${editClass.name}` : "Create a class"}</h2>
          <form action={saveClassForm} className="mt-4 grid gap-4 sm:grid-cols-3">
            <input type="hidden" name="back" value={backUrl} />
            <input type="hidden" name="id" value={editClass?.id ?? ""} />
            <Field label="Class name *"><Input name="name" required defaultValue={editClass?.name ?? ""} placeholder="e.g. JSS 1A, Form 2 East, 6ème B" /></Field>
            <Field label="Class code"><Input name="code" defaultValue={editClass?.code ?? ""} placeholder="Optional, unique per year" /></Field>
            <Field label="Academic year">
              <Select name="academic_year_id" defaultValue={editClass?.academic_year_id ?? (years ?? []).find((y) => y.is_current)?.id ?? ""}>
                <option value="">No year</option>
                {(years ?? []).map((y) => <option key={y.id} value={y.id}>{y.name}{y.is_current ? " (current)" : ""}</option>)}
              </Select>
            </Field>
            <Field label="Education level">
              <Select name="level_id" defaultValue={editClass?.level_id ?? ""}>
                <option value="">None</option>{(levels ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </Select>
            </Field>
            <Field label="Department / stream">
              <Select name="department_id" defaultValue={editClass?.department_id ?? ""}>
                <option value="">None</option>{(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Class teacher">
              <Select name="teacher_id" defaultValue={editClass?.teacher_id ?? ""}>
                <option value="">Unassigned</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Capacity"><Input type="number" name="capacity" min={1} max={1000} defaultValue={editClass?.capacity ?? 40} /></Field>
            <Field label="Status">
              <Select name="status" defaultValue={editClass?.status ?? "active"}>
                <option value="active">Active</option><option value="archived">Archived</option>
              </Select>
            </Field>
            <Field label="Description" className="sm:col-span-3"><Textarea name="description" rows={2} defaultValue={editClass?.description ?? ""} placeholder="Optional notes about this class" /></Field>
            <div className="flex gap-3 sm:col-span-3">
              <Button type="submit" variant="gold">{editClass ? "Save changes" : "Create class"}</Button>
              {editClass && <ButtonLink href={backUrl} variant="ghost">Cancel editing</ButtonLink>}
            </div>
          </form>
        </Card>
      )}

      <Card className="p-6">
        <form method="get" className="grid gap-3 sm:grid-cols-5">
          <Field label="Search"><Input name="q" defaultValue={sp.q ?? ""} placeholder="Name or code" /></Field>
          <Field label="Academic year"><Select name="year" defaultValue={sp.year ?? ""}><option value="">All years</option>{(years ?? []).map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}</Select></Field>
          <Field label="Level"><Select name="level" defaultValue={sp.level ?? ""}><option value="">All levels</option>{(levels ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
          <Field label="Status"><Select name="status" defaultValue={status}><option value="active">Active</option><option value="archived">Archived</option><option value="all">All</option></Select></Field>
          <Field label="Sort"><Select name="sort" defaultValue={sp.sort ?? "name"}><option value="name">Name A–Z</option><option value="capacity">Capacity</option><option value="recent">Recently created</option></Select></Field>
          <div className="flex items-center gap-3 sm:col-span-5">
            <Button type="submit" variant="outline">Apply filters</Button>
            {(sp.q || sp.year || sp.level || sp.status || sp.sort) && (
              <Link href={backUrl} className="inline-flex min-h-10 items-center text-sm font-medium text-evergreen-800 underline underline-offset-2">
                Clear
              </Link>
            )}
          </div>
        </form>

        {(classes ?? []).length === 0 ? (
          <EmptyState title="No classes found" body={canEdit ? "Create your first class above — students can then be registered and enrolled into it." : "No classes match these filters."} />
        ) : (
          <div className="mt-4">
            <DataTable head={["Class", "Year", "Level", "Dept.", "Teacher", "Students / capacity", "Status", "Actions"]} label="School classes">
              {(classes ?? []).slice((page - 1) * pageSize, page * pageSize).map((c) => {
                const n = enrolledCount.get(c.id) ?? 0;
                return (
                  <tr key={c.id} className="align-top">
                    <td><strong className="text-evergreen-950">{c.name}</strong>{c.code ? <span className="text-ink-soft"> · {c.code}</span> : null}</td>
                    <td>{c.academic_year_id ? yearName.get(c.academic_year_id) ?? "—" : "—"}</td>
                    <td>{c.level_id ? levelName.get(c.level_id) ?? "—" : "—"}</td>
                    <td>{c.department_id ? deptName.get(c.department_id) ?? "—" : "—"}</td>
                    <td>{c.teacher_id ? teacherName.get(c.teacher_id) ?? "—" : "—"}</td>
                    <td>{n} / {c.capacity}{n > c.capacity ? <span className="ml-1 text-amber-700">(over capacity)</span> : null}</td>
                    <td><Badge tone={c.status === "active" ? "green" : "gray"}>{c.status}</Badge></td>
                    <td>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        <Link className="text-evergreen-800 underline underline-offset-2" href={`${backUrl}?roster=${c.id}`}>Roster</Link>
                        {canEdit && <Link className="text-evergreen-800 underline underline-offset-2" href={`${backUrl}?edit=${c.id}`}>Edit</Link>}
                        {canEdit && (
                          <form action={classLifecycle} className="inline">
                            <input type="hidden" name="back" value={backUrl} /><input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="op" value={c.status === "active" ? "archive" : "restore"} />
                            <button className="text-evergreen-800 underline underline-offset-2" type="submit">{c.status === "active" ? "Archive" : "Restore"}</button>
                          </form>
                        )}
                        {isManager && (
                          <details>
                            <summary className="cursor-pointer text-red-700 underline underline-offset-2">Delete</summary>
                            <form action={classLifecycle} className="mt-2 space-y-2 rounded-lg bg-red-50 p-3">
                              <input type="hidden" name="back" value={backUrl} /><input type="hidden" name="id" value={c.id} /><input type="hidden" name="op" value="delete" />
                              <label className="flex items-start gap-2 text-xs text-red-900"><input type="checkbox" name="confirm" className="mt-0.5" /> Permanently delete this class (blocked if it has enrollment history — archive instead).</label>
                              <Button type="submit" variant="danger">Delete class</Button>
                            </form>
                          </details>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
            <PageNavigation
              page={page}
              pageSize={pageSize}
              total={(classes ?? []).length}
              pathname={backUrl}
              query={{ q: sp.q, year: sp.year, level: sp.level, status: sp.status, sort: sp.sort }}
              label="classes"
            />
          </div>
        )}
      </Card>

      {rosterClass && (
        <Card className="mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Roster — {rosterClass.name} ({roster.length} student(s))</h2>
            <ButtonLink href="/dashboard/students" variant="outline">Register students</ButtonLink>
          </div>
          {roster.length === 0 ? (
            <EmptyState title="No students enrolled" body="Register students and enroll them into this class, or import a class register from the Students page." />
          ) : (
            <div className="mt-4">
              <DataTable head={["Student", "Reference", "Email", "Transfer to", "Actions"]} label={`Roster for ${rosterClass.name}`}>
                {roster.map(({ enrollment_id, student }) => (
                  <tr key={enrollment_id}>
                    <td><strong>{student.full_name}</strong></td>
                    <td>{student.student_ref ?? "—"}</td>
                    <td>{student.email ?? "—"}</td>
                    <td>
                      {canEdit ? (
                        <form action={transferStudent} className="flex gap-2">
                          <input type="hidden" name="back" value={`${backUrl}?roster=${rosterClass.id}`} />
                          <input type="hidden" name="student_id" value={student.id} />
                          <Select name="class_id" aria-label="Destination class">
                            {(classes ?? []).filter((c) => c.id !== rosterClass.id && c.status === "active").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </Select>
                          <Button type="submit" variant="outline">Transfer</Button>
                        </form>
                      ) : "—"}
                    </td>
                    <td>
                      {canEdit && (
                        <form action={withdrawEnrollment}>
                          <input type="hidden" name="back" value={`${backUrl}?roster=${rosterClass.id}`} />
                          <input type="hidden" name="enrollment_id" value={enrollment_id} />
                          <button className="text-red-700 underline underline-offset-2" type="submit">Remove from class</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}
        </Card>
      )}

      <AssistantPanel title="Class management assistant" />
    </>
  );
}
