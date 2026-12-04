import { StudentImportWizard } from "@/components/StudentImportWizard";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { PageNavigation } from "@/components/PageNavigation";
import { Badge, Button, ButtonLink, Card, DataTable, EmptyState, Field, Input, Select, StatCard } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { identityKey } from "@/lib/studentImport";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { BookOpen, FileUp, KeyRound, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { transferStudent } from "../academics/actions";
import { createStudentLogin, setStudentStatus } from "./actions";
import { StudentRegistrationForm } from "./StudentRegistrationForm";
import { requestFormatter } from "@/lib/formattingRequest";
import { AssistantPanel } from "@/components/dashboard/AssistantPanel";
import { loadMemberProfileMap, memberDisplayName } from "@/lib/memberProfiles";

export const metadata: Metadata = { title: "Students" };
export const dynamic = "force-dynamic";

interface SP { q?: string; class?: string; status?: string; ok?: string; e?: string; page?: string }

const ERR: Record<string, string> = {
  status: "That status change was not valid.", student: "Student not found in your school.",
  student_email: "Add the student's email first — it is needed for a portal login.",
  login_failed: "The login account could not be created.",
};
const OK: Record<string, string> = {
  status: "Student status updated.", transferred: "Student transferred.", unenrolled: "Student removed from class.",
  reset_sent: "Password reset email sent to the student.", login_sent: "Login created — a set-password email was sent to the student.",
};

/** Academic Management → Students: register, import, enroll, transfer. */
export default async function DashboardStudentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // This workspace's configured date and time profile (Platform Control Center → Presentation).
  const { dateTime: fmtDateTime } = await requestFormatter(org.id);
  const { canEdit, canManageClasses } = await canOperateMany(ctx, org.id, {
    canEdit: { permission: "students.edit", module: "students" },
    canManageClasses: { permission: "classes.edit", module: "classes" },
  });
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "students", "/dashboard?e=module");
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 25;

  // Start every independent read at once. The roster query depends only on the
  // optional class filter, so it is chained off that one promise instead of
  // serialising five separate waits. This page previously issued six
  // sequential Supabase round-trips before it could render.
  const classFilterPromise = sp.class
    ? supabase
        .from("student_enrollments")
        .select("student_id")
        .eq("organization_id", org.id)
        .eq("class_id", sp.class)
        .eq("status", "active")
        .limit(2000)
    : Promise.resolve({ data: null as { student_id: string }[] | null, error: null });

  const rosterPromise = classFilterPromise.then(async (filtered) => {
    const classStudentIds = sp.class ? (filtered.data ?? []).map((row) => row.student_id) : null;
    if (classStudentIds && classStudentIds.length === 0) {
      return { students: [] as { id: string }[], total: 0, enrollmentRows: [] as { student_id: string; class_id: string }[] };
    }
    let sq = supabase
      .from("students")
      .select("*", { count: "exact" })
      .eq("organization_id", org.id)
      .order("full_name");
    if (sp.q?.trim()) sq = sq.or(`full_name.ilike.%${sp.q.trim()}%,email.ilike.%${sp.q.trim()}%,student_ref.ilike.%${sp.q.trim()}%`);
    if (sp.status) sq = sq.eq("status", sp.status);
    if (classStudentIds) sq = sq.in("id", classStudentIds);
    const result = await sq.range((page - 1) * pageSize, page * pageSize - 1);
    const rows = result.data ?? [];
    const enrollmentRows = rows.length
      ? ((await supabase
          .from("student_enrollments")
          .select("student_id, class_id")
          .eq("organization_id", org.id)
          .in("student_id", rows.map((student) => student.id))
          .eq("status", "active")).data ?? [])
      : [];
    return { students: rows, total: result.count ?? 0, enrollmentRows };
  });

  const allStudentsPromise = supabase
    .from("students")
    .select("full_name, email, student_ref, date_of_birth, status, user_id")
    .eq("organization_id", org.id)
    .limit(20000);
  const batchesPromise = supabase
    .from("import_batches")
    .select("id, file_name, file_type, status, total_rows, imported_count, updated_count, skipped_count, failed_count, created_at")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(8);

  const [
    { data: years },
    { data: levels },
    { data: departments },
    { data: classRows },
    { data: members },
    roster,
    { data: allStudents },
    { data: batches },
  ] = await Promise.all([
    supabase.from("academic_years").select("id, name, is_current").eq("organization_id", org.id).order("created_at", { ascending: false }),
    supabase.from("education_levels").select("id, name").eq("organization_id", org.id).order("sort").order("name"),
    supabase.from("departments").select("id, name").eq("organization_id", org.id).order("sort").order("name"),
    supabase.from("classes").select("id, name, code, academic_year_id, level_id, status").eq("organization_id", org.id).order("name"),
    // No embedded `profiles(...)` join: it is filtered by prof_select, so every
    // colleague came back null. Names are resolved after this batch from the
    // tenant-scoped member ids (see `loadMemberProfileMap`).
    supabase.from("organization_members").select("user_id, role").eq("organization_id", org.id).eq("status", "active"),
    rosterPromise,
    allStudentsPromise,
    batchesPromise,
  ]);

  const classes = classRows ?? [];
  const activeClasses = classes.filter((c) => c.status === "active");
  const className = new Map(classes.map((c) => [c.id, c.name]));
  const memberProfiles = await loadMemberProfileMap((members ?? []).map((m) => m.user_id));
  const teachers = (members ?? []).filter((m) => ["owner", "admin", "teacher", "organizer"].includes(m.role)).map((m) => ({
    id: m.user_id,
    name: memberDisplayName(memberProfiles.get(m.user_id), "Member"),
  }));

  // Student list is tenant-scoped and server-paginated; a class filter is
  // resolved to student ids first so search, status, count and page boundaries
  // all apply to the same roster.
  const students = roster.students;
  const studentTotal = roster.total;
  const enrollmentByStudent = new Map<string, string>();
  for (const e of roster.enrollmentRows) if (!enrollmentByStudent.has(e.student_id)) enrollmentByStudent.set(e.student_id, e.class_id);

  // Existing identities for import duplicate detection (this school only).
  const existing = {
    refs: (allStudents ?? []).map((s) => s.student_ref?.trim().toLowerCase()).filter(Boolean) as string[],
    emails: (allStudents ?? []).map((s) => s.email?.trim().toLowerCase()).filter(Boolean) as string[],
    nameDob: (allStudents ?? []).map((s) => identityKey(s.full_name, s.date_of_birth)),
  };
  const totalActiveStudents = (allStudents ?? []).filter((s) => s.status === "active").length;
  const totalWithLogin = (allStudents ?? []).filter((s) => Boolean(s.user_id)).length;

  return (
    <>
      <DashboardPageHeader
        title="Students"
        description="Register students into your school's classes, import registers from CSV, Excel, PDF or Word, and manage enrollments."
        badge={<Badge tone="green">{totalActiveStudents} active</Badge>}
        actions={<ButtonLink href="/dashboard/academics/classes" variant="outline">Manage classes</ButtonLink>}
      />
      {sp.ok && OK[sp.ok] && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">{OK[sp.ok]}</p>}
      {sp.e && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{ERR[sp.e] ?? decodeURIComponent(sp.e)}</p>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active students" value={totalActiveStudents} hint={`${(allStudents ?? []).length} total on roster`} icon={<Users className="h-5 w-5" />} />
        <StatCard label="Active classes" value={activeClasses.length} icon={<BookOpen className="h-5 w-5" />} />
        <StatCard label="Portal logins linked" value={totalWithLogin} icon={<KeyRound className="h-5 w-5" />} />
        <StatCard label="Recent imports" value={(batches ?? []).length} icon={<FileUp className="h-5 w-5" />} />
      </div>

      {(years ?? []).length === 0 ? (
        <Card className="mb-6 p-6">
          <EmptyState
            title="Set up your academic structure first"
            body="Student registration is organized by academic year and class. Create an academic year (and your education levels), then your first class — it takes a minute."
            action={<ButtonLink href="/dashboard/academics" variant="gold">Create academic year →</ButtonLink>}
          />
        </Card>
      ) : canEdit ? (
        <Card className="mb-6 p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Register a student</h2>
          <p className="mb-4 mt-1 text-sm text-ink-soft">Classes are loaded from your school for the selected academic year. Need a new class? Create it inline without leaving this form.</p>
          <StudentRegistrationForm
            years={(years ?? []).map((y) => ({ id: y.id, name: y.name, is_current: y.is_current }))}
            classes={activeClasses.map((c) => ({ id: c.id, name: c.name, code: c.code, academic_year_id: c.academic_year_id, level_id: c.level_id }))}
            levels={levels ?? []} departments={departments ?? []} teachers={teachers}
            canManageClasses={canManageClasses}
          />
        </Card>
      ) : null}

      {canEdit && (
        <Card className="mb-6 p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Import students</h2>
          <p className="mb-4 mt-1 text-sm text-ink-soft">Upload a register in CSV, XLS, XLSX, PDF, DOC or DOCX format — map the columns, fix anything flagged, then confirm. Every row is accounted for in the final report.</p>
          <StudentImportWizard
            organizationId={org.id}
            classes={activeClasses.map((c) => ({ id: c.id, name: c.name, code: c.code, academic_year_id: c.academic_year_id, status: c.status }))}
            years={(years ?? []).map((y) => ({ id: y.id, name: y.name, is_current: y.is_current }))}
            existing={existing}
          />
          {(batches ?? []).length > 0 && (
            <div className="mt-6 border-t border-evergreen-900/10 pt-4">
              <h3 className="font-semibold text-evergreen-950">Recent import operations</h3>
              <ul className="mt-2 divide-y divide-evergreen-900/10 text-sm">
                {(batches ?? []).map((b) => (
                  <li key={b.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="text-ink"><strong>{b.file_name ?? "Import"}</strong> <span className="text-ink-soft">· {fmtDateTime(b.created_at)}</span></span>
                    <span className="text-ink-soft">{b.status} · {b.imported_count} imported, {b.updated_count} updated, {b.skipped_count} skipped, {b.failed_count} failed / {b.total_rows}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      <Card className="p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-display text-lg font-semibold text-evergreen-950">Student list</h2><span className="text-sm text-ink-soft">{studentTotal ?? 0} matching students · page {page}</span></div>
        <form method="get" className="mt-4 grid gap-3 sm:grid-cols-4">
          <Field label="Search"><Input name="q" defaultValue={sp.q ?? ""} placeholder="Name, email or reference" /></Field>
          <Field label="Class"><Select name="class" defaultValue={sp.class ?? ""}><option value="">All classes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Status"><Select name="status" defaultValue={sp.status ?? ""}><option value="">All statuses</option>{["active", "suspended", "graduated", "withdrawn"].map((s) => <option key={s} value={s}>{s}</option>)}</Select></Field>
          <div className="flex items-end gap-3"><Button type="submit" variant="outline">Apply filters</Button><Link href="/dashboard/students" className="inline-flex min-h-11 items-center text-sm font-medium text-evergreen-800 underline underline-offset-2">Clear</Link></div>
        </form>
        {students.length === 0 ? (
          <EmptyState title={sp.q || sp.class || sp.status ? "No students match these filters" : "No students yet"} body={sp.q || sp.class || sp.status ? "Try another search or clear the filters. Student records are unchanged." : "Register your first student above, or import a class register."} />
        ) : (
          <div className="mt-4">
            <DataTable head={["Student", "Reference", "Class", "Status", "Portal login", "Actions"]} label="Students roster">
              {students.map((s) => (
                <tr key={s.id} className="align-top">
                  <td><strong className="text-evergreen-950">{s.full_name}</strong>{s.email ? <span className="block text-xs text-ink-soft">{s.email}</span> : null}</td>
                  <td>{s.student_ref ?? "—"}</td>
                  <td>{enrollmentByStudent.get(s.id) ? className.get(enrollmentByStudent.get(s.id)!) ?? "—" : "Not enrolled"}</td>
                  <td><Badge tone={s.status === "active" ? "green" : "gray"}>{s.status}</Badge></td>
                  <td>{s.user_id ? <Badge tone="green">Linked</Badge> : <span className="text-ink-soft">No login</span>}</td>
                  <td>
                    {canEdit ? (
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        <form action={transferStudent} className="flex gap-1">
                          <input type="hidden" name="back" value="/dashboard/students" /><input type="hidden" name="student_id" value={s.id} />
                          <Select name="class_id" aria-label="Move to class" className="max-w-40">
                            {activeClasses.filter((c) => c.id !== enrollmentByStudent.get(s.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </Select>
                          <button className="text-evergreen-800 underline underline-offset-2" type="submit">Move</button>
                        </form>
                        <form action={setStudentStatus} className="flex gap-1">
                          <input type="hidden" name="id" value={s.id} />
                          <Select name="status" aria-label="Student status" defaultValue={s.status} className="max-w-32">
                            {["active", "suspended", "graduated", "withdrawn"].map((st) => <option key={st} value={st}>{st}</option>)}
                          </Select>
                          <button className="text-evergreen-800 underline underline-offset-2" type="submit">Set</button>
                        </form>
                        <form action={createStudentLogin}>
                          <input type="hidden" name="id" value={s.id} />
                          <button className="text-evergreen-800 underline underline-offset-2" type="submit">{s.user_id ? "Reset login" : "Create login"}</button>
                        </form>
                      </div>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
      <AssistantPanel title="Registration & roster assistant" />
      <PageNavigation page={page} pageSize={pageSize} total={studentTotal ?? 0} pathname="/dashboard/students" query={{ q: sp.q, class: sp.class, status: sp.status }} label="students" />
    </>
  );
}
