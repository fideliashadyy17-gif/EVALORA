import {
  DashboardEmptyState,
  DashboardMetricStrip,
  DashboardPageHeader,
} from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink } from "@/components/ui";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { listTrash } from "@/lib/moduleTrash";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { firstRel, relationCount } from "@/lib/requestUtils";
import { ExamBrowserFilters, type ExamFilterCounts, type ExamFilterOption } from "@/components/exams/ExamBrowserFilters";
import { ExamPagination } from "@/components/exams/ExamPagination";
import { CompetitionBrowser, type CompetitionRow } from "@/components/exams/CompetitionBrowser";
import {
  EXAM_LIST_COLUMNS,
  applyCategory,
  applyDateRange,
  clampPage,
  parseDateRange,
  parsePageSize,
} from "@/lib/examBrowserQuery";
import { EXAM_CATEGORIES, parseExamCategory } from "@/lib/examTaxonomy";
import { FileCheck2 } from "lucide-react";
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
  // days on the same boundary the reader sees the dates rendered with.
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
   * The tenant scope, applied exactly once: every query below starts from this
   * builder, so an organisation user can never see another tenant's examination.
   */
  const scoped = () =>
    supabase.from("exams").select(EXAM_LIST_COLUMNS, { count: "exact" }).eq("organization_id", org.id).is("deleted_at", null);
  const scopedCount = () =>
    supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id).is("deleted_at", null);

  /**
   * Search, subject, class, status and date terms, shared by the list and every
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
      // land on the examination without retyping its title.
      const escaped = term.replace(/[(),*%]/g, " ").trim();
      if (escaped) out = out.or(`title.ilike.%${escaped}%,access_code.ilike.%${escaped}%`);
    }
    if (sp.subject) out = out.eq("subject_id", sp.subject);
    if (sp.class) out = out.eq("class_id", sp.class);
    if (sp.status && sp.status !== "archived") out = out.eq("status", sp.status);
    return applyDateRange(out, dateRange, fmtTimezone);
  };

  const listScope = () => applyTerms(applyCategory(scoped(), category));
  const countScope = (key: Parameters<typeof applyCategory>[1] = category) =>
    applyTerms(applyCategory(scopedCount(), key));

  /** Clamp the page before fetching so a shrunk filter never lands on an empty page. */
  const { count: categoryTotal } = await countScope();
  const safePage = clampPage(page, categoryTotal ?? 0, pageSize);

  const listQuery = listScope()
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((safePage - 1) * pageSize, safePage * pageSize - 1);

  const countFor = (key: Parameters<typeof applyCategory>[1]) => countScope(key);

  /** Status headline numbers, pinned to the non-archived set. */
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

  const subjectOptions: ExamFilterOption[] = (subjectRows ?? []).map((r) => ({ value: String(r.id), label: String(r.name) }));
  const classOptions: ExamFilterOption[] = (classRows ?? []).map((r) => ({ value: String(r.id), label: String(r.name) }));

  const rows = exams ?? [];
  const hasActiveFilters = Boolean(sp.q?.trim() || sp.status || sp.subject || sp.class || category !== "all");

  /** Every per-examination action, shared by the table/cards and competition grouping. */
  const renderActions = (e: (typeof rows)[number]) => {
    const settings = (e.settings ?? {}) as Record<string, unknown>;
    const isArchived = Boolean(e.deleted_at || settings.archived);
    const isLive = e.status === "open" || e.status === "paused";
    return (
      <>
        <Link href={`/dashboard/exams/${e.id}`} className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">
          {perms.canEdit ? "Gérer" : "Inspecter"}
        </Link>
        <Link href={`/dashboard/exams/${e.id}/view`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">
          View exam
        </Link>
        {isLive && examMonitoringEnabled && (
          <Link href={`/dashboard/exams/${e.id}/monitor`} className="text-evergreen-700 underline-offset-2 hover:underline">
            Monitor
          </Link>
        )}
        {perms.canEdit && !isArchived && (
          e.status === "paused" ? (
            <form action={pauseExam}>
              <input type="hidden" name="id" value={e.id} />
              <input type="hidden" name="pause_action" value="resume" />
              <button className="text-amber-800 underline-offset-2 hover:underline">Resume</button>
            </form>
          ) : e.status !== "open" ? (
            <form action={setExamStatus}>
              <input type="hidden" name="id" value={e.id} />
              <input type="hidden" name="status" value="open" />
              <button className="text-evergreen-800 underline-offset-2 hover:underline">Open</button>
            </form>
          ) : (
            <form action={setExamStatus}>
              <input type="hidden" name="id" value={e.id} />
              <input type="hidden" name="status" value="closed" />
              <button className="text-red-700 underline-offset-2 hover:underline">Close</button>
            </form>
          )
        )}
        <Link href={`/dashboard/reports/exam/${e.id}`} className="text-ink-soft underline-offset-2 hover:underline">
          Rapport
        </Link>
        <Link href={`/dashboard/exams/${e.id}/insights`} className="text-ink-soft underline-offset-2 hover:underline">
          Insights
        </Link>
      </>
    );
  };

  const examItems: CollectionRow[] = rows.map((e) => {
    const settings = (e.settings ?? {}) as Record<string, unknown>;
    const attempts = (e.exam_attempts as { status: string }[]) ?? [];
    const candidates = relationCount(e.exam_candidates);
    const submitted = attempts.filter((a) => a.status !== "in_progress").length;
    const inProgress = attempts.filter((a) => a.status === "in_progress").length;
    const isArchived = Boolean(e.deleted_at || settings.archived);
    const paperTitle = firstRel(e.quizzes as { title: string } | { title: string }[] | null)?.title ?? "—";
    const progress = candidates > 0 ? Math.min(100, Math.round((submitted / candidates) * 100)) : 0;
    return {
      id: e.id,
      title: e.title,
      subtitle: `Paper: ${paperTitle}${perms.canViewCodes ? ` · Code ${e.access_code}` : " · Code protected"}${candidates} candidat${candidates === 1 ? "" : "s"}`,
      status: isArchived ? "archived" : e.status ?? "draft",
      statusNote: inProgress > 0 && !isArchived ? `${inProgress} sitting now` : undefined,
      meta: `${e.duration_minutes} min · ${submitted}/${candidates} rendus · ${fmtDateTime(e.starts_at ?? e.created_at)}`,
      progress,
      badges: [
        ...EXAM_CATEGORIES.filter((c) => c.key === category).map((c) => c.label),
        ...(Boolean(settings.proctoring) ? ["Proctored"] : []),
        ...(Boolean(settings.lockdown) ? ["Lockdown"] : []),
      ],
      href: `/dashboard/exams/${e.id}`,
      actions: renderActions(e),
    };
  });

  const competitionRowActions: Record<string, React.ReactNode> = Object.fromEntries(
    rows.map((e) => [e.id, renderActions(e)]),
  );

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Sittings"
        title="Examinations"
        description="Formal, server-timed examinations with candidate admission, autosave, lockdown mode, and optional video proctoring."
        badge={openCount > 0 ? <Badge tone="green">{openCount} active</Badge> : undefined}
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
          { label: "Live & paused", value: openCount, tone: openCount > 0 ? "emerald" : "muted" },
          { label: "Draft & scheduled", value: scheduledCount, tone: "gold" },
          { label: "Completed / closed", value: closedCount, tone: "muted" },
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
        serverSearch
        searchPlaceholder="Rechercher titre ou code d'accès…"
        filterKey={`${sp.q ?? ""}|${sp.status ?? ""}|${sp.subject ?? ""}|${sp.class ?? ""}|${sp.from ?? ""}|${sp.to ?? ""}|${category}|${safePage}|${pageSize}`}
        canDelete={perms.canDelete}
        defaultView="table"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
        filterSlots={
          <ExamBrowserFilters
            counts={counts}
            category={category}
            pageSize={pageSize}
            subjects={subjectOptions}
            classes={classOptions}
          />
        }
        customRows={
          category === "competitions" && rows.length > 0 ? (
            <CompetitionBrowser
              rows={rows as CompetitionRow[]}
              hrefBase="/dashboard/exams"
              rowActions={competitionRowActions}
            />
          ) : undefined
        }
        emptyState={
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
        }
        footer={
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
        }
      />
    </div>
  );
}
