import { PageNavigation } from "@/components/PageNavigation";
import { DashboardMetricStrip, DashboardPageHeader, DashboardTableContainer } from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, DataTable, Field, Input, Select } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { isStaffRole } from "@/lib/navAccess";
import { createClient } from "@/lib/supabase/server";
import { loadMemberProfiles } from "@/lib/memberProfiles";
import { AlertTriangle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createStaffAccount } from "../accounts/actions";
import { setTeacherSubjects } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";
import { AssistantPanel } from "@/components/dashboard/AssistantPanel";

export const metadata: Metadata = { title: "Teachers" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  name: "Enter the teacher's full name.",
  role: "Choose a valid staff role.",
  password: "The initial password does not meet the requirements.",
  limit: "Your plan's member limit has been reached. Upgrade or remove a member first.",
  exists: "That person is already a member of this institution.",
  protected: "That account belongs to the EVALORA platform administrator.",
  failed: "The account could not be created. Please try again.",
  forbidden: "Only owners and administrators can add teachers.",
};

/**
 * Teachers — the teaching staff of this institution.
 *
 * Every row is a real `organization_members` record for the active
 * organization, joined to its profile, its classes (`classes.teacher_id`) and
 * the examinations it authored (`exams.created_by`). No counts are estimated.
 */
export default async function TeachersPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string; detail?: string; status?: string; page?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const { date: fmtDate } = await requestFormatter(org?.id ?? null);
  const sp = await searchParams;
  if (org.role === "school_founder") redirect("/dashboard?e=forbidden");
  if (!isStaffRole(org.role)) redirect("/student");

  const isManager = await canOperate(ctx, org.id, "organizations.manage_members", "teachers");
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "teachers", "/dashboard?e=module");
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 20;

  let teacherQuery = supabase
    .from("organization_members")
    .select("id, user_id, role, status, created_at", { count: "exact" })
    .eq("organization_id", org.id)
    .eq("role", "teacher")
    .order("created_at", { ascending: false });
  if (sp.status) teacherQuery = teacherQuery.eq("status", sp.status);
  const { data: members, count: teacherTotal } = await teacherQuery.range((page - 1) * pageSize, page * pageSize - 1);

  const teacherIds = (members ?? []).map((m) => m.user_id);
  // `profiles` is readable only for the caller's own row (prof_select:
  // id = auth.uid()), so reading colleagues with the session client returned the
  // administrator and nobody else. That is why a newly created teacher had no
  // name in the list even though the membership row existed. The ids come from
  // THIS organization's memberships, so the resolver cannot widen the tenant.
  const profiles = await loadMemberProfiles(teacherIds);
  const [{ data: classes }, { data: exams }, { count: activeTeacherTotal }, { data: orgSubjects }, { data: subjectRows }] = await Promise.all([
    supabase.from("classes").select("id, name, teacher_id").eq("organization_id", org.id),
    teacherIds.length
      ? supabase.from("exams").select("id, created_by, status").eq("organization_id", org.id).in("created_by", teacherIds)
      : Promise.resolve({ data: [] as { id: string; created_by: string | null; status: string | null }[] }),
    supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", org.id).eq("role", "teacher").eq("status", "active"),
    supabase.from("subjects").select("id, name").eq("organization_id", org.id).order("name"),
    supabase
      .from("teacher_subjects")
      .select("profile_id, subject_id, subjects(id, name)")
      .eq("organization_id", org.id),
  ]);

  // Teacher → subject names (organization-scoped assignments).
  const subjectsByTeacher = new Map<string, { id: string; name: string }[]>();
  for (const row of (subjectRows ?? []) as unknown as { profile_id: string; subjects: { id: string; name: string } | null }[]) {
    if (!row.subjects) continue;
    const list = subjectsByTeacher.get(row.profile_id) ?? [];
    list.push(row.subjects);
    subjectsByTeacher.set(row.profile_id, list);
  }

  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const classesByTeacher = new Map<string, string[]>();
  for (const klass of classes ?? []) {
    if (!klass.teacher_id) continue;
    const list = classesByTeacher.get(klass.teacher_id) ?? [];
    list.push(klass.name);
    classesByTeacher.set(klass.teacher_id, list);
  }
  const examsByTeacher = new Map<string, { total: number; published: number }>();
  for (const exam of exams ?? []) {
    if (!exam.created_by) continue;
    const entry = examsByTeacher.get(exam.created_by) ?? { total: 0, published: 0 };
    entry.total += 1;
    if (exam.status === "published" || exam.status === "closed") entry.published += 1;
    examsByTeacher.set(exam.created_by, entry);
  }

  const active = activeTeacherTotal ?? 0;
  const unassignedClasses = (classes ?? []).filter((k) => !k.teacher_id).length;

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Academics · Faculty"
        title="Teachers"
        description="Manage faculty accounts, subject specializations, and homeroom class allocations across your institution."
        badge={<Badge tone="green">{active} active</Badge>}
        actions={
          <>
            <ButtonLink href="/dashboard/teachers/assignments" variant="outline" className="text-xs">
              Teaching assignments
            </ButtonLink>
            {isManager && (
              <ButtonLink href="/dashboard/accounts" variant="outline" className="text-xs">
                Manage all accounts
              </ButtonLink>
            )}
          </>
        }
      />

      <DashboardMetricStrip
        items={[
          { label: "Teaching accounts", value: teacherTotal ?? 0 },
          { label: "Active teachers", value: active, tone: "emerald" },
          { label: "Subjects in catalog", value: (orgSubjects ?? []).length },
          {
            label: "Unassigned classes",
            value: unassignedClasses,
            hint: `of ${classes?.length ?? 0} total`,
            tone: unassignedClasses > 0 ? "gold" : "muted",
          },
        ]}
      />

      {sp.ok === "account_created" && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Teacher account created. Share the email address and the initial password with them directly — they can change
          it after signing in.
        </p>
      )}
      {sp.ok === "subjects" && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Teacher subject assignments saved.
        </p>
      )}
      {sp.ok === "invitation_sent" && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Teacher account created and a password-setup email was requested. Ask them to check their inbox.
        </p>
      )}
      {sp.e && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {ERRORS[sp.e] ?? "That request could not be completed."}
          {sp.detail ? ` (${sp.detail})` : ""}
        </p>
      )}
      {unassignedClasses > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/60 bg-amber-50/75 px-4 py-3 text-[13px] text-amber-950">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <strong>{unassignedClasses}</strong> {unassignedClasses === 1 ? "class currently has" : "classes currently have"} no teacher assigned.
            </span>
          </span>
          <Link href="/dashboard/academics/classes" className="text-xs font-semibold text-amber-900 underline underline-offset-2">
            Assign a teacher →
          </Link>
        </div>
      )}

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <DashboardTableContainer
          className="min-w-0"
          title="Faculty directory"
          subtitle={`${teacherTotal ?? 0} teacher account${teacherTotal === 1 ? "" : "s"} · page ${page}`}
          action={
            <form method="get" className="flex flex-nowrap items-center gap-2">
              <Select
                name="status"
                defaultValue={sp.status ?? ""}
                className="h-9 w-auto min-w-[132px] py-1 text-xs"
                aria-label="Filter teacher accounts by status"
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </Select>
              <Button type="submit" variant="outline" className="h-9 shrink-0 px-3 py-1 text-xs">Filter</Button>
              {sp.status && (
                <Link href="/dashboard/teachers" className="shrink-0 text-xs font-medium text-evergreen-800 underline underline-offset-2">
                  Clear
                </Link>
              )}
            </form>
          }
        >
          {(members ?? []).length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-ink-soft">
              No teacher accounts yet. {isManager ? "Add the first teacher with the panel on the right." : "An owner or administrator can add teachers."}
            </p>
          ) : (
            <DataTable head={["Teacher", "Subjects", "Status", "Classes", "Examinations", "Added"]} label="Teaching staff">
              {(members ?? []).map((member) => {
                const profile = profileById.get(member.user_id);
                const teacherClasses = classesByTeacher.get(member.user_id) ?? [];
                const teacherExams = examsByTeacher.get(member.user_id) ?? { total: 0, published: 0 };
                const suspended = member.status === "suspended" || member.status === "inactive";
                const displayName = profile?.full_name ?? "Unnamed teacher";
                const initials = displayName
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() ?? "")
                  .join("") || "T";
                return (
                  <tr key={member.id} className="align-top">
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-evergreen-50 text-[11px] font-semibold text-evergreen-800 ring-1 ring-evergreen-900/10">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-[#062518]">{displayName}</p>
                          <p className="truncate text-xs text-ink-soft">{profile?.email ?? "no email on file"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-ink-soft">
                      {(subjectsByTeacher.get(member.user_id) ?? []).length === 0 ? (
                        <span className="text-xs text-ink-soft">Unassigned</span>
                      ) : (
                        <div className="flex max-w-[200px] flex-wrap gap-1">
                          {(subjectsByTeacher.get(member.user_id) ?? []).map((subj) => (
                            <Badge key={subj.id} tone="green">{subj.name}</Badge>
                          ))}
                        </div>
                      )}
                      {isManager && (
                        <details className="mt-1.5">
                          <summary className="cursor-pointer text-[11px] font-semibold text-evergreen-700 hover:underline">
                            Edit subjects
                          </summary>
                          <form action={setTeacherSubjects} className="mt-1.5 space-y-1.5 rounded-lg border border-evergreen-900/15 bg-cream/60 p-2">
                            <input type="hidden" name="profile_id" value={member.user_id} />
                            {(orgSubjects ?? []).map((subj) => (
                              <label key={subj.id} className="flex items-center gap-1.5 text-[11px] text-evergreen-900">
                                <input
                                  type="checkbox"
                                  name="subject_ids"
                                  value={subj.id}
                                  defaultChecked={(subjectsByTeacher.get(member.user_id) ?? []).some((s) => s.id === subj.id)}
                                  className="h-3.5 w-3.5 accent-evergreen-700"
                                />
                                {subj.name}
                              </label>
                            ))}
                            {(orgSubjects ?? []).length === 0 && (
                                <p className="text-[11px] text-ink-soft">No subjects configured yet — add them in Academic Structure first.</p>
                              )}
                              <button type="submit" className="w-full rounded-md bg-evergreen-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-evergreen-800">
                                Save subjects
                              </button>
                            </form>
                          </details>
                        )}
                      </td>
                      <td>
                        <Badge tone={suspended ? "red" : "green"}>{suspended ? "suspended" : "active"}</Badge>
                      </td>
                      <td className="text-ink-soft">
                        {teacherClasses.length === 0 ? (
                          <span className="text-xs">Unassigned</span>
                        ) : (
                          <>
                            <span className="font-semibold tabular-nums text-[#062518]">{teacherClasses.length}</span>
                            <span className="block max-w-[200px] truncate text-xs">{teacherClasses.join(", ")}</span>
                          </>
                        )}
                      </td>
                      <td className="text-ink-soft">
                        <span className="font-semibold tabular-nums text-[#062518]">{teacherExams.total}</span>
                        {teacherExams.total > 0 && <span className="block text-xs">{teacherExams.published} published</span>}
                      </td>
                      <td className="text-xs tabular-nums text-ink-soft">{fmtDate(member.created_at)}</td>
                    </tr>
                  );
                })}
              </DataTable>
          )}
          <div className="border-t border-evergreen-950/[0.06] px-4 py-2">
            <PageNavigation page={page} pageSize={pageSize} total={teacherTotal ?? 0} pathname="/dashboard/teachers" query={{ status: sp.status }} label="teachers" />
          </div>
        </DashboardTableContainer>

        {isManager ? (
          <Card className="h-fit p-6">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Add a teacher</h2>
            <p className="mt-1 text-sm text-ink-soft">
              The account belongs to this institution only. EVALORA stores the password as a one-way hash in Supabase
              Auth — nobody, including platform staff, can read it back.
            </p>
            <form action={createStaffAccount} className="mt-4 space-y-3">
              <input type="hidden" name="role" value="teacher" />
              <input type="hidden" name="back" value="/dashboard/teachers" />
              <Field label="Full name">
                <Input name="full_name" required maxLength={160} placeholder="Grace Owusu" />
              </Field>
              <Field label="Email address">
                <Input name="email" type="email" required placeholder="grace@institution.edu" />
              </Field>
              <Field label="Setup method">
                <Select name="mode" defaultValue="password">
                  <option value="password">Set an initial password now</option>
                  <option value="invite">Send a password-setup email</option>
                </Select>
              </Field>
              <Field label="Initial password" hint="At least 10 characters, with letters and numbers. Used only when setting a password.">
                <Input name="password" type="password" autoComplete="new-password" minLength={10} />
              </Field>
              <Field label="Subjects taught" hint="Hold Ctrl/Cmd to select several. Stored on this teacher's profile for this institution.">
                <select
                  name="subject_ids"
                  multiple
                  size={Math.min(6, Math.max(3, (orgSubjects ?? []).length))}
                  className="w-full rounded-lg border border-evergreen-900/20 bg-white px-3 py-2 text-sm"
                  aria-label="Subjects taught by this teacher"
                >
                  {(orgSubjects ?? []).map((subj) => (
                    <option key={subj.id} value={subj.id}>{subj.name}</option>
                  ))}
                </select>
              </Field>
              {(orgSubjects ?? []).length === 0 && (
                <p className="text-xs text-ink-soft">No subjects yet — create them in Academic Structure to assign specializations.</p>
              )}
              <Button type="submit" className="w-full">Create teacher account</Button>
            </form>
          </Card>
        ) : (
          <Card className="h-fit p-6">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Adding teachers</h2>
            <p className="mt-2 text-sm text-ink-soft">
              Only an organization owner or administrator can create teaching accounts. Ask your administrator if a
              colleague is missing from this list.
            </p>
          </Card>
        )}
      </div>

      {/* The assistant reads this route from the shared map: "the teacher
          directory", so "who teaches Maths in JSS 2B?" is answered from the
          page the administrator is already on rather than from a chat box in a
          different room. It renders nothing when the module or the permission
          is absent. */}
      <AssistantPanel title="Teacher directory assistant" />
    </div>
  );
}
