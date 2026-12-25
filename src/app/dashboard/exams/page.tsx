import {
  DashboardEmptyState,
  DashboardMetricStrip,
  DashboardPageHeader,
  DashboardTableContainer,
} from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card, DataTable } from "@/components/ui";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { listTrash } from "@/lib/moduleTrash";
import { parseLockdownSettings } from "@/lib/lockdown";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { firstRel, relationCount } from "@/lib/requestUtils";
import { ExamBrowserFilters, type ExamFilterCounts, type ExamFilterOption } from "@/components/exams/ExamBrowserFilters";
import { ExamPagination } from "@/components/exams/ExamPagination";
import { CompetitionBrowser, type CompetitionRow } from "@/components/exams/CompetitionBrowser";
import { ExamCategoryBadge } from "@/components/exams/ExamCategoryBadge";
import {
  EXAM_LIST_COLUMNS,
  applyCategory,
  applyDateRange,
  clampPage,
  parseDateRange,
  parsePageSize,
} from "@/lib/examBrowserQuery";
import { EXAM_CATEGORIES, parseExamCategory } from "@/lib/examTaxonomy";
import { Archive, Calendar, Clock3, FileCheck2, ShieldCheck, Users, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { pauseExam, setExamStatus } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Examinations" };
export const dynamic = "force-dynamic";

export default async function ExamsPage({
  searchParams,
}: {
  searchParams: Promise<{
    e?: string;
    ok?: string;
    q?: string;
    status?: string;
    page?: string;
    category?: string;
    subject?: string;
    class?: string;
    per?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  // The timezone is resolved alongside the formatter: the date filter must cut
  // days on the same boundary the reader sees the dates rendered with, or a
  // filter for "today" would disagree with the date printed beside it.
  const fmt = await requestFormatter(org?.id ?? null);
  const { dateTime: fmtDateTime } = fmt;
  const fmtTimezone = fmt.cfg.timezone;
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
  const category = parseExamCategory(sp.category);
  const pageSize = parsePageSize(sp.per);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const dateRange = parseDateRange(sp.from, sp.to);

  /**
   * The tenant scope, applied exactly once.
   *
   * Every query that follows (the page fetch and all five tab counts) starts
   * from this builder, so no future branch can forget `organization_id`: an
   * organisation user must never see another tenant's examination.
   */
  const scoped = () =>
    supabase.from("exams").select(EXAM_LIST_COLUMNS, { count: "exact" }).eq("organization_id", org.id).is("deleted_at", null);

  /** The same tenant pin, head-only: a number and no rows. */
  const scopedCount = () =>
    supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id).is("deleted_at", null);

  /**
   * The search, subject, class and status terms, shared by the list and every
   * category count so the numbers always describe the same result set.
   */
  const applyTerms = <
    T extends {
      or: (f: string) => T;
      eq: (c: string, v: string) => T;
      gte: (c: string, v: string) => T;
      lt: (c: string, v: string) => T;
    },
  >(q: T): T => {
    let out: T = q;
    const term = sp.q?.trim();
    if (term) {
      // Title OR access code: a user pasting the code from an invitation must
      // land on the examination without retyping its title. Characters that
      // PostgREST treats as filter syntax are stripped so a stray comma cannot
      // change the shape of the query.
      const escaped = term.replace(/[(),*%]/g, " ").trim();
      if (escaped) out = out.or(`title.ilike.%${escaped}%,access_code.ilike.%${escaped}%`);
    }
    if (sp.subject) out = out.eq("subject_id", sp.subject);
    if (sp.class) out = out.eq("class_id", sp.class);
    if (sp.status && sp.status !== "archived") out = out.eq("status", sp.status);
    // Dates are part of the shared terms, not bolted onto the list query, so the
    // tab counts and the pagination total describe the same filtered set.
    return applyDateRange(out, dateRange, fmtTimezone);
  };

  /**
   * Both categories of query, with the shared category predicate applied.
   *
   * `all` adds nothing, so the unfiltered case stays on the organisation index.
   * The two builders are listed separately rather than behind one generic:
   * a row query and a head-only count query are different fluent types, and
   * `applyCategory` needs a concrete one to be typed correctly.
   */
  const listScope = () => applyTerms(applyCategory(scoped(), category));
  const countScope = (key: Parameters<typeof applyCategory>[1] = category) =>
    applyTerms(applyCategory(scopedCount(), key));

  /**
   * A filtered page can vanish under the user (a filter shrank the set, a row
   * was archived). Count the category first, clamp the page to it, then fetch —
   * one cheap head-only count instead of rendering an empty page two.
   */
  const { count: categoryTotal } = await countScope();
  const safePage = clampPage(page, categoryTotal ?? 0, pageSize);

  const listQuery = listScope()
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((safePage - 1) * pageSize, safePage * pageSize - 1);

  /**
   * Category totals: head-only requests (count, no rows) over the same scope and
   * the same search/filter terms, so each tab reports a real number for the
   * whole result set rather than the current page.
   */
  const countFor = (key: Parameters<typeof applyCategory>[1]) => countScope(key);

  /**
   * Status headline numbers. Pinned to the non-archived set so "Live" never
   * counts an archived examination that happens to still read `open`.
   */
  const statusCount = (bucket: "live" | "upcoming" | "closed") => {
    const q = supabase
      .from("exams")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org.id)
      .is("deleted_at", null);
    if (bucket === "live") return q.in("status", ["open", "paused"]);
    if (bucket === "upcoming") return q.in("status", ["draft", "scheduled"]);
    return q.eq("status", "closed");
  };

  const [
    { data: exams, count: examTotal },
    allCount,
    regularCount,
    competitionCount,
    assessmentCount,
    archivedCount,
    { data: subjectRows },
    { data: classRows },
    statusLive,
    statusUpcoming,
    statusClosed,
    trashResult,
  ] = await Promise.all([
    listQuery,
    countFor("all"),
    countFor("regular"),
    countFor("competitions"),
    countFor("assessments"),
    countFor("archived"),
    supabase.from("subjects").select("id, name").eq("organization_id", org.id).order("name"),
    supabase.from("classes").select("id, name").eq("organization_id", org.id).order("name"),
    statusCount("live"),
    statusCount("upcoming"),
    statusCount("closed"),
    listTrash("dashboard", org.id, "exam"),
  ]);

  const openCount = statusLive.count ?? 0;
  const scheduledCount = statusUpcoming.count ?? 0;
  const closedCount = statusClosed.count ?? 0;

  const counts: ExamFilterCounts = {
    all: allCount.count ?? 0,
    regular: regularCount.count ?? 0,
    competitions: competitionCount.count ?? 0,
    assessments: assessmentCount.count ?? 0,
    archived: archivedCount.count ?? 0,
  };

  const subjectOptions: ExamFilterOption[] = (subjectRows ?? []).map((r) => ({
    value: String(r.id),
    label: String(r.name),
  }));
  const classOptions: ExamFilterOption[] = (classRows ?? []).map((r) => ({
    value: String(r.id),
    label: String(r.name),
  }));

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

  const categoryLabel = EXAM_CATEGORIES.find((c) => c.key === category)?.label ?? "All examinations";
  const hasActiveFilters = Boolean(sp.q?.trim() || sp.status || sp.subject || sp.class || category !== "all");

  const examItems: CollectionRow[] = rows.map((e) => {
    const settings = (e.settings ?? {}) as Record<string, unknown>;
    const attempts = (e.exam_attempts as { status: string }[]) ?? [];
    const candidates = relationCount(e.exam_candidates);
    const submitted = attempts.filter((a) => a.status !== "in_progress").length;
    const inProgress = attempts.filter((a) => a.status === "in_progress").length;
    const isArchived = Boolean(e.deleted_at || settings.archived);
    const isLive = e.status === "open" || e.status === "paused";
    const paperTitle = firstRel(e.quizzes as { title: string } | { title: string }[] | null)?.title ?? "—";
    return {
      id: e.id,
      title: e.title,
      subtitle: `Paper: ${paperTitle}${perms.canViewCodes ? ` · Code ${e.access_code}` : ""}`,
      status: isArchived ? "archived" : e.status ?? "draft",
      meta: `${e.duration_minutes} min · ${submitted}/${candidates} rendus${inProgress ? ` · ${inProgress} en cours` : ""} · ${fmtDateTime(e.starts_at ?? e.created_at)}`,
      badges: [
        ...EXAM_CATEGORIES.filter((c) => c.key === category).map((c) => c.label),
        ...(Boolean(settings.proctoring) ? ["Proctored"] : []),
        ...(Boolean(settings.lockdown) ? ["Lockdown"] : []),
      ],
      href: `/dashboard/exams/${e.id}`,
      actions: (
        <>
          <Link href={`/dashboard/exams/${e.id}`} className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">{perms.canEdit ? "Gérer" : "Inspecter"}</Link>
          {isLive && examMonitoringEnabled && <Link href={`/dashboard/exams/${e.id}/monitor`} className="text-evergreen-700 underline-offset-2 hover:underline">Monitor</Link>}
          <Link href={`/dashboard/reports/exam/${e.id}`} className="text-ink-soft underline-offset-2 hover:underline">Rapport</Link>
          <Link href={`/dashboard/exams/${e.id}/insights`} className="text-ink-soft underline-offset-2 hover:underline">Insights</Link>
        </>
      ),
    };
  });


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

      <ModuleCollection
        scope="dashboard"
        kind="exam"
        rows={examItems}
        filterKey={`${sp.q ?? ""}|${sp.status ?? ""}|${sp.subject ?? ""}|${sp.class ?? ""}|${sp.from ?? ""}|${sp.to ?? ""}|${category}|${safePage}|${pageSize}`}
        canDelete={perms.canDelete}
        defaultView="table"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
      />

      <ExamBrowserFilters
        counts={counts}
        category={category}
        pageSize={pageSize}
        subjects={subjectOptions}
        classes={classOptions}
      />

      {rows.length === 0 ? (
        <DashboardEmptyState
          icon={<FileCheck2 className="h-5 w-5" />}
          title={hasActiveFilters ? "No examinations match these filters" : category === "archived" ? "Nothing archived" : "No examinations in this category yet"}
          description={
            hasActiveFilters
              ? "Try a different search or clear the filters. Existing examination records are unchanged."
              : category === "archived"
                ? "Examinations with student attempts are archived here rather than deleted, so their marks stay readable."
                : "Schedule your first formal server-timed examination when a paper is ready."
          }
          action={perms.canCreate ? <ButtonLink href="/dashboard/exams/new">Create an examination</ButtonLink> : undefined}
        />
      ) : category === "competitions" ? (
        /*
         * Competitions keep their own structure. The rows below are the same
         * examination records as everywhere else — no copies, no flattened
         * list — arranged by event, edition and phase so the relationship
         * between an elimination round and a final is visible at a glance.
         */
        <CompetitionBrowser
          rows={rows as CompetitionRow[]}
          hrefBase="/dashboard/exams"
          formatDate={fmtDateTime}
        />
      ) : (
        <>
          {/* Desktop & wide tablet: unified, scannable Examination Register */}
          <div className="hidden lg:block">
            <DashboardTableContainer
              title={categoryLabel}
              subtitle={
                examTotal
                  ? `${categoryLabel} · ${rows.length} of ${examTotal} on this page`
                  : categoryLabel
              }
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
                            <ExamCategoryBadge row={{ ...e, settings }} />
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
                      <ExamCategoryBadge row={{ ...e, settings }} />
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
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <ExamPagination
        page={safePage}
        pageSize={pageSize}
        total={examTotal ?? 0}
        pathname="/dashboard/exams"
        params={{
          q: sp.q,
          status: sp.status,
          category: category === "all" ? undefined : category,
          subject: sp.subject,
          class: sp.class,
          per: sp.per,
        }}
      />
    </div>
  );
}
