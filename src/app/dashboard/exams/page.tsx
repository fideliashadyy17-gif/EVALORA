import { PageNavigation } from "@/components/PageNavigation";
import {
  DashboardEmptyState,
  DashboardFilterBar,
  DashboardMetricStrip,
  DashboardPageHeader,
  DashboardTableContainer,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, DataTable, Input } from "@/components/ui";
import { DeleteExamDialog } from "@/components/DeleteExamDialog";
import { parseLockdownSettings } from "@/lib/lockdown";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { firstRel, relationCount } from "@/lib/requestUtils";
import { Archive, Calendar, Clock3, FileCheck2, ShieldCheck, Users, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteExam, pauseExam, setExamStatus } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Examinations" };
export const dynamic = "force-dynamic";

export default async function ExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; ok?: string; q?: string; status?: string; page?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const { dateTime: fmtDateTime } = await requestFormatter(org?.id ?? null);
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ entitlement }, perms] = await Promise.all([
    getCapabilities(supabase, ctx, org.id),
    canOperateMany(ctx, org.id, {
      canCreate: { permission: "exams.create", module: "examinations" },
      canEdit: { permission: "exams.edit", module: "examinations" },
      canDelete: { permission: "exams.delete", module: "examinations" },
      canViewCodes: { permission: "candidate_links.edit", module: "exam_share_codes" },
      canManageTemplates: { permission: "organizations.edit", module: "exam_templates" },
    }),
  ]);
  requireModule(entitlement, "examinations", "/dashboard?e=module");
  const examLinksEnabled = moduleEnabled(entitlement.modules, "exam_links");
  const examMonitoringEnabled = moduleEnabled(entitlement.modules, "exam_monitoring");
  const rubricsEnabled = moduleEnabled(entitlement.modules, "rubrics");
  const examTemplatesEnabled = moduleEnabled(entitlement.modules, "exam_templates");
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 12;

  let examQuery = supabase
    .from("exams")
    .select(
      "id, title, status, access_code, duration_minutes, starts_at, ends_at, settings, created_at, deleted_at, quizzes(title), exam_candidates(count), exam_attempts(id, status)",
      { count: "exact" },
    )
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  if (sp.q?.trim()) examQuery = examQuery.ilike("title", `%${sp.q.trim()}%`);
  if (sp.status === "archived") {
    examQuery = examQuery.not("deleted_at", "is", null);
  } else if (sp.status) {
    examQuery = examQuery.eq("status", sp.status).is("deleted_at", null);
  } else {
    examQuery = examQuery.is("deleted_at", null);
  }

  const [
    { data: exams, count: examTotal },
    { count: openCount },
    { count: scheduledCount },
    { count: closedCount },
  ] = await Promise.all([
    examQuery.range((page - 1) * pageSize, page * pageSize - 1),
    supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id).is("deleted_at", null).in("status", ["open", "paused"]),
    supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id).is("deleted_at", null).in("status", ["draft", "scheduled"]),
    supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id).is("deleted_at", null).eq("status", "closed"),
  ]);

  const rows = exams ?? [];

  function renderStatusBadge(status: string, isArchived: boolean) {
    if (isArchived) {
      return (
        <Badge tone="gray">
          <Archive className="h-3 w-3" /> Archived
        </Badge>
      );
    }
    if (status === "open") {
      return (
        <Badge tone="green">
          <span className="mr-0.5 inline-block h-1.5 w-1.5 rounded-full bg-evergreen-600" />
          Live · Open
        </Badge>
      );
    }
    if (status === "paused") return <Badge tone="amber">Paused</Badge>;
    if (status === "scheduled") return <Badge tone="gold">Scheduled</Badge>;
    if (status === "draft") return <Badge tone="gray">Draft</Badge>;
    return <Badge tone="gray">Closed</Badge>;
  }

  const statusFilterLabel = sp.status
    ? `${sp.status.charAt(0).toUpperCase()}${sp.status.slice(1)} examinations`
    : "All active examinations";

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Sittings"
        title="Examinations"
        description="Formal, server-timed examinations with candidate admission, autosave, lockdown mode, and optional video proctoring."
        badge={(openCount ?? 0) > 0 ? <Badge tone="green">{openCount} active</Badge> : undefined}
        actions={
          <>
            {examLinksEnabled && (
              <ButtonLink href="/dashboard/exams/links" variant="outline" className="px-3 py-2 text-xs">
                Links &amp; codes
              </ButtonLink>
            )}
            {examMonitoringEnabled && (
              <ButtonLink href="/dashboard/monitoring" variant="outline" className="px-3 py-2 text-xs">
                Live monitoring
              </ButtonLink>
            )}
            {rubricsEnabled && (
              <ButtonLink href="/dashboard/rubrics" variant="outline" className="px-3 py-2 text-xs">
                Rubrics
              </ButtonLink>
            )}
            {examTemplatesEnabled && perms.canManageTemplates && (
              <ButtonLink href="/dashboard/settings/templates" variant="outline" className="px-3 py-2 text-xs">
                Templates
              </ButtonLink>
            )}
            {perms.canCreate && (
              <ButtonLink href="/dashboard/exams/new" variant="primary" className="px-3.5 py-2 text-xs">
                New examination
              </ButtonLink>
            )}
          </>
        }
      />

      <DashboardMetricStrip
        items={[
          { label: "Total matching", value: examTotal ?? 0 },
          { label: "Live & paused", value: openCount ?? 0, tone: (openCount ?? 0) > 0 ? "emerald" : "muted" },
          { label: "Draft & scheduled", value: scheduledCount ?? 0, tone: "gold" },
          { label: "Completed / closed", value: closedCount ?? 0, tone: "muted" },
        ]}
      />

      {sp.ok && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          {sp.ok === "deleted"
            ? "Examination permanently removed."
            : sp.ok === "archived"
              ? "Examination safely archived. Historical student records, submissions, and scores are preserved."
              : "Examination status updated."}
        </p>
      )}
      {sp.e === "protected_benchmark" && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Official platform benchmark examinations cannot be deleted.
        </p>
      )}
      {sp.e === "delete_forbidden" && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          You do not have permission to delete examinations in this workspace, or the workspace is not active. Nothing was deleted.
        </p>
      )}
      {sp.e === "delete_notfound" && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          That examination could not be found in this workspace. It may already have been removed — reload the list to confirm.
        </p>
      )}
      {(sp.e === "delete" || sp.e === "status" || sp.e === "candidate" || sp.e === "incident") && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {sp.e === "delete"
            ? "The examination could not be removed or archived. Please try again."
            : "The requested change could not be confirmed. Check your workspace and permissions."}
        </p>
      )}
      {sp.e === "limit" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Your current plan has reached its examination limit. See <Link className="font-semibold underline" href="/dashboard/billing">Billing</Link> to upgrade.
        </p>
      )}
      {sp.e === "module" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          The Examinations module is temporarily disabled platform-wide by the administrator. Existing examinations are unaffected.
        </p>
      )}
      {sp.e === "proctoring" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Video proctoring is a Premium feature. Start a trial or upgrade in <Link className="font-semibold underline" href="/dashboard/billing">Billing</Link>.
        </p>
      )}

      <DashboardFilterBar>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter examinations by status">
            {[
              ["", "All active"],
              ["open", "Open"],
              ["paused", "Paused"],
              ["scheduled", "Scheduled"],
              ["draft", "Draft"],
              ["closed", "Closed"],
              ["archived", "Archived"],
            ].map(([val, label]) => {
              const active = (sp.status ?? "") === val;
              const href = val
                ? `/dashboard/exams?status=${val}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`
                : sp.q
                  ? `/dashboard/exams?q=${encodeURIComponent(sp.q)}`
                  : "/dashboard/exams";
              return (
                <Link
                  key={val || "all"}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#0b2b1e] text-white shadow-sm"
                      : "bg-white text-ink-soft ring-1 ring-evergreen-950/[0.08] hover:text-[#062518]"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
          <form method="get" className="flex flex-wrap items-center gap-2">
            {sp.status && <input type="hidden" name="status" value={sp.status} />}
            <Input
              name="q"
              defaultValue={sp.q ?? ""}
              placeholder="Search examination title…"
              aria-label="Search examinations"
              className="h-9 w-full min-w-[200px] py-1 text-xs sm:w-64"
            />
            <Button type="submit" variant="outline" className="h-9 px-3 py-1 text-xs">
              Search
            </Button>
            {(sp.q || sp.status) && (
              <Link
                href="/dashboard/exams"
                className="inline-flex h-9 items-center px-1.5 text-xs font-medium text-evergreen-800 underline underline-offset-2"
              >
                Reset
              </Link>
            )}
          </form>
        </div>
      </DashboardFilterBar>

      {rows.length === 0 ? (
        <DashboardEmptyState
          icon={<FileCheck2 className="h-5 w-5" />}
          title={sp.q || sp.status ? "No examinations match these filters" : "No examinations yet"}
          description={
            sp.q || sp.status
              ? "Try another search or reset the status filter. Existing examination records are unchanged."
              : "Schedule your first formal server-timed examination when a paper is ready."
          }
          action={perms.canCreate ? <ButtonLink href="/dashboard/exams/new">Create an examination</ButtonLink> : undefined}
        />
      ) : (
        <>
          {/* Desktop & wide tablet: unified, scannable Examination Register */}
          <div className="hidden lg:block">
            <DashboardTableContainer
              title={statusFilterLabel}
              subtitle={`Showing ${rows.length} of ${examTotal ?? rows.length} examination${(examTotal ?? rows.length) === 1 ? "" : "s"}`}
            >
              <div className="[&>div[role='region']]:rounded-none [&>div[role='region']]:border-0 [&>div[role='region']]:shadow-none [&_th:last-child]:text-right">
                <DataTable
                  head={["Examination & Paper", "Status", "Schedule & Duration", "Submissions", "Actions"]}
                  label="Examinations register"
                >
                  {rows.map((e) => {
                    const settings = (e.settings ?? {}) as Record<string, unknown>;
                    const lockdown = parseLockdownSettings(settings.lockdown);
                    const attempts = (e.exam_attempts as { status: string }[]) ?? [];
                    const candidates = relationCount(e.exam_candidates);
                    const submitted = attempts.filter((a) => a.status !== "in_progress").length;
                    const inProgress = attempts.filter((a) => a.status === "in_progress").length;
                    const pctDone = candidates > 0 ? Math.min(100, Math.round((submitted / candidates) * 100)) : 0;
                    const isArchived = Boolean(e.deleted_at || settings.archived);
                    const isLive = e.status === "open" || e.status === "paused";
                    const paperTitle =
                      firstRel(e.quizzes as { title: string } | { title: string }[] | null)?.title ?? "—";

                    return (
                      <tr key={e.id} className="align-top transition-colors hover:bg-[#f7faf7]">
                        <td className="px-5 py-4">
                          <Link
                            href={`/dashboard/exams/${e.id}`}
                            className="font-display text-[15px] font-semibold leading-snug text-[#062518] underline-offset-2 hover:text-evergreen-800 hover:underline"
                          >
                            {e.title}
                          </Link>
                          <p className="mt-1 text-xs text-ink-soft">
                            Paper: <span className="font-medium text-ink">{paperTitle}</span>
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {perms.canViewCodes ? (
                              <span className="inline-flex items-center rounded-md border border-evergreen-950/[0.09] bg-[#f8f9f6] px-2 py-0.5 font-mono text-[11px] font-semibold text-evergreen-900">
                                {e.access_code}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md bg-stone-100 px-2 py-0.5 text-[11px] text-ink-soft">
                                Code protected
                              </span>
                            )}
                            {Boolean(settings.proctoring) && (
                              <Badge tone="gray" className="text-[11px]">
                                <Video className="h-3 w-3" /> Proctored
                              </Badge>
                            )}
                            {Boolean(lockdown.enabled) && (
                              <Badge tone="gray" className="text-[11px]">
                                <ShieldCheck className="h-3 w-3" /> Lockdown
                              </Badge>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap">
                          {renderStatusBadge(e.status, isArchived)}
                          {inProgress > 0 && !isArchived && (
                            <p className="mt-1.5 text-[11px] font-medium text-evergreen-800 tabular-nums">
                              {inProgress} sitting now
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4 text-xs">
                          <div className="inline-flex items-center gap-1 font-semibold text-[#062518] tabular-nums">
                            <Clock3 className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                            {e.duration_minutes} min
                          </div>
                          {e.starts_at ? (
                            <p className="mt-1 flex items-center gap-1 text-ink-soft tabular-nums">
                              <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{fmtDateTime(e.starts_at)}</span>
                            </p>
                          ) : (
                            <p className="mt-1 text-ink-soft tabular-nums">
                              Created {fmtDateTime(e.created_at)}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#062518]">
                              <Users className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                              {submitted} / {candidates}
                            </span>
                            {candidates > 0 && (
                              <span className="text-[11px] text-ink-soft">{pctDone}%</span>
                            )}
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-950/[0.08]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                e.status === "open"
                                  ? "bg-evergreen-700"
                                  : e.status === "paused"
                                    ? "bg-amber-500"
                                    : "bg-evergreen-900/45"
                              }`}
                              style={{ width: `${pctDone}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-ink-soft tabular-nums">
                            {candidates} candidate{candidates === 1 ? "" : "s"}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-right">
                          <div className="flex flex-col items-end gap-2">
                            <div className="flex items-center justify-end gap-1.5">
                              <ButtonLink
                                href={`/dashboard/exams/${e.id}`}
                                variant={isLive ? "primary" : "outline"}
                                className="px-3 py-1.5 text-xs"
                              >
                                {perms.canEdit ? "Manage" : "Inspect"}
                              </ButtonLink>
                              {isLive && examMonitoringEnabled && (
                                <ButtonLink
                                  href={`/dashboard/exams/${e.id}/monitor`}
                                  variant="outline"
                                  className="px-2.5 py-1.5 text-xs"
                                >
                                  Monitor
                                </ButtonLink>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs font-medium">
                              {perms.canEdit && !isArchived && (
                                e.status === "paused" ? (
                                  <form action={pauseExam}>
                                    <input type="hidden" name="id" value={e.id} />
                                    <input type="hidden" name="pause_action" value="resume" />
                                    <button className="text-amber-800 underline-offset-2 hover:underline">
                                      Resume
                                    </button>
                                  </form>
                                ) : e.status !== "open" ? (
                                  <form action={setExamStatus}>
                                    <input type="hidden" name="id" value={e.id} />
                                    <input type="hidden" name="status" value="open" />
                                    <button className="text-evergreen-800 underline-offset-2 hover:underline">
                                      Open
                                    </button>
                                  </form>
                                ) : (
                                  <form action={setExamStatus}>
                                    <input type="hidden" name="id" value={e.id} />
                                    <input type="hidden" name="status" value="closed" />
                                    <button className="text-red-700 underline-offset-2 hover:underline">
                                      Close
                                    </button>
                                  </form>
                                )
                              )}
                              <Link
                                href={`/dashboard/reports/exam/${e.id}`}
                                className="text-ink-soft underline-offset-2 hover:text-[#062518] hover:underline"
                              >
                                Report
                              </Link>
                              <Link
                                href={`/dashboard/exams/${e.id}/insights`}
                                className="text-ink-soft underline-offset-2 hover:text-[#062518] hover:underline"
                              >
                                Insights
                              </Link>
                              {perms.canDelete && (
                                <DeleteExamDialog
                                  examId={e.id}
                                  examTitle={e.title}
                                  accessCode={e.access_code}
                                  attemptCount={attempts.length}
                                  candidateCount={candidates}
                                  action={deleteExam}
                                />
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </DataTable>
              </div>
            </DashboardTableContainer>
          </div>

          {/* Mobile & narrow tablet: consistent stacked cards with zero horizontal overflow */}
          <div className="space-y-3 lg:hidden">
            {rows.map((e) => {
              const settings = (e.settings ?? {}) as Record<string, unknown>;
              const lockdown = parseLockdownSettings(settings.lockdown);
              const attempts = (e.exam_attempts as { status: string }[]) ?? [];
              const candidates = relationCount(e.exam_candidates);
              const submitted = attempts.filter((a) => a.status !== "in_progress").length;
              const inProgress = attempts.filter((a) => a.status === "in_progress").length;
              const pctDone = candidates > 0 ? Math.min(100, Math.round((submitted / candidates) * 100)) : 0;
              const isArchived = Boolean(e.deleted_at || settings.archived);
              const isLive = e.status === "open" || e.status === "paused";
              const paperTitle =
                firstRel(e.quizzes as { title: string } | { title: string }[] | null)?.title ?? "—";

              return (
                <Card key={e.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderStatusBadge(e.status, isArchived)}
                      {Boolean(settings.proctoring) && (
                        <Badge tone="gray"><Video className="h-3 w-3" /> Proctored</Badge>
                      )}
                      {Boolean(lockdown.enabled) && (
                        <Badge tone="gray"><ShieldCheck className="h-3 w-3" /> Lockdown</Badge>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft tabular-nums">
                      <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                      {e.duration_minutes} min
                    </span>
                  </div>

                  <h2 className="mt-2.5 font-display text-base font-semibold leading-snug text-[#062518]">
                    <Link href={`/dashboard/exams/${e.id}`} className="hover:text-evergreen-800 hover:underline underline-offset-2">
                      {e.title}
                    </Link>
                  </h2>
                  <p className="mt-1 text-xs text-ink-soft">
                    Paper: <span className="font-medium text-ink">{paperTitle}</span>
                    {perms.canViewCodes ? (
                      <> · Code <span className="font-mono font-semibold text-evergreen-800">{e.access_code}</span></>
                    ) : (
                      <> · Code protected</>
                    )}
                  </p>

                  <div className="mt-3 rounded-lg border border-evergreen-950/[0.06] bg-[#f8f9f6] px-3 py-2">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-[#062518]">
                        {submitted} / {candidates} submitted{inProgress > 0 ? ` · ${inProgress} sitting` : ""}
                      </span>
                      <span className="text-ink-soft">{pctDone}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-950/[0.09]">
                      <div className="h-full rounded-full bg-evergreen-700" style={{ width: `${pctDone}%` }} />
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-evergreen-950/[0.07] pt-3">
                    <ButtonLink href={`/dashboard/exams/${e.id}`} variant={isLive ? "primary" : "outline"} className="px-3 py-1.5 text-xs">
                      {perms.canEdit ? "Manage" : "Inspect"}
                    </ButtonLink>
                    {isLive && examMonitoringEnabled && (
                      <ButtonLink href={`/dashboard/exams/${e.id}/monitor`} variant="outline" className="px-2.5 py-1.5 text-xs">
                        Monitor
                      </ButtonLink>
                    )}
                    <Link href={`/dashboard/reports/exam/${e.id}`} className="px-1.5 text-xs font-medium text-ink-soft hover:text-[#062518]">
                      Report
                    </Link>
                    <Link href={`/dashboard/exams/${e.id}/insights`} className="px-1.5 text-xs font-medium text-ink-soft hover:text-[#062518]">
                      Insights
                    </Link>
                    {perms.canEdit && !isArchived && (
                      e.status === "paused" ? (
                        <form action={pauseExam}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="pause_action" value="resume" />
                          <button className="px-1.5 text-xs font-medium text-amber-800 hover:underline">Resume</button>
                        </form>
                      ) : e.status !== "open" ? (
                        <form action={setExamStatus}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="status" value="open" />
                          <button className="px-1.5 text-xs font-medium text-evergreen-800 hover:underline">Open</button>
                        </form>
                      ) : (
                        <form action={setExamStatus}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="status" value="closed" />
                          <button className="px-1.5 text-xs font-medium text-red-700 hover:underline">Close</button>
                        </form>
                      )
                    )}
                    {perms.canDelete && (
                      <div className="ml-auto">
                        <DeleteExamDialog
                          examId={e.id}
                          examTitle={e.title}
                          accessCode={e.access_code}
                          attemptCount={attempts.length}
                          candidateCount={candidates}
                          action={deleteExam}
                        />
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <PageNavigation
        page={page}
        pageSize={pageSize}
        total={examTotal ?? 0}
        pathname="/dashboard/exams"
        query={{ q: sp.q, status: sp.status }}
        label="examinations"
      />
    </div>
  );
}
