import { AdminMetricStrip, AdminExamsSubNav } from "@/components/admin/AdminPage";
import { Button, ButtonLink, PageTitle, Select } from "@/components/ui";
import { ExamBrowserFilters, type ExamFilterCounts, type ExamFilterOption } from "@/components/exams/ExamBrowserFilters";
import { ExamPagination } from "@/components/exams/ExamPagination";
import { CompetitionBrowser, type CompetitionRow } from "@/components/exams/CompetitionBrowser";
import { EXAM_CATEGORIES, parseExamCategory } from "@/lib/examTaxonomy";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { listTrash } from "@/lib/moduleTrash";
import { firstRel, relationCount } from "@/lib/requestUtils";
import { CandidatePaperDownloadButton } from "@/components/CandidatePaperDownloadButton";
import { parseLockdownSettings } from "@/lib/lockdown";
import { registerClassForExam } from "../actions/academics";
import { enterOrgWorkspace } from "../actions/orgs";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { CheckCircle2, FileCheck2, ShieldAlert, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { adminSetExamStatus } from "../actions";
import { requestFormatter } from "@/lib/formattingRequest";
import { ADMIN_EXAM_LIST_COLUMNS, applyCategory, applyDateRange, clampPage, parseDateRange, parsePageSize } from "@/lib/examBrowserQuery";

export const metadata: Metadata = { title: "Examinations" };
export const dynamic = "force-dynamic";

export default async function AdminExaminations({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    org?: string;
    exam?: string;
    saved?: string;
    e?: string;
    ok?: string;
    page?: string;
    category?: string;
    subject?: string;
    class?: string;
    per?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requireSuperAdmin();
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the platform-wide scope.
  const fmt = await requestFormatter(null);
  const { dateTime: fmtDateTime } = fmt;
  const fmtTimezone = fmt.cfg.timezone;
  const sp = await searchParams;
  const category = parseExamCategory(sp.category);
  const pageSize = parsePageSize(sp.per);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const dateRange = parseDateRange(sp.from, sp.to);
  const admin = createAdminClient();

  /**
   * The Super Admin scope is every tenant, so there is no org pin here. The
   * ownership dimension is a *filter*, not an implicit scope.
   */
  const base = () => admin.from("exams").select(ADMIN_EXAM_LIST_COLUMNS, { count: "exact" });
  const baseCount = () => admin.from("exams").select("id", { count: "exact", head: true });

  const terms = {
    exam: sp.exam,
    org: sp.org,
    subject: sp.subject,
    klass: sp.class,
    status: sp.status && sp.status !== "archived" ? sp.status : undefined,
    search: sp.q?.trim().replace(/[(),*%]/g, " ").trim() || undefined,
  };

  const addTerms = <
    T extends {
      eq: (c: string, v: string) => T;
      or: (f: string) => T;
      gte: (c: string, v: string) => T;
      lt: (c: string, v: string) => T;
    },
  >(q: T): T => {
    let out: T = q;
    if (terms.exam) out = out.eq("id", terms.exam);
    if (terms.org) out = out.eq("organization_id", terms.org);
    if (terms.subject) out = out.eq("subject_id", terms.subject);
    if (terms.klass) out = out.eq("class_id", terms.klass);
    if (terms.status) out = out.eq("status", terms.status);
    if (terms.search) out = out.or(`title.ilike.%${terms.search}%,access_code.ilike.%${terms.search}%`);
    return applyDateRange(out, dateRange, fmtTimezone);
  };

  const withRowFilters = (q: ReturnType<typeof base>, key = category) => addTerms(applyCategory(q, key));
  const withCountFilters = (q: ReturnType<typeof baseCount>, key = category) => addTerms(applyCategory(q, key));

  const { count: categoryTotal } = await withCountFilters(baseCount());
  const safePage = clampPage(page, categoryTotal ?? 0, pageSize);

  const listQuery = withRowFilters(base())
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((safePage - 1) * pageSize, safePage * pageSize - 1);

  const countFor = (key: Parameters<typeof applyCategory>[1]) => withCountFilters(baseCount(), key);

  const [
    { data: exams, count: filteredTotal },
    { data: orgList },
    { data: classList },
    { data: subjectList },
    allCount,
    regularCount,
    competitionCount,
    assessmentCount,
    archivedCount,
    { count: openCount },
    { count: scheduledCount },
    { count: closedCount },
    trashResult,
  ] = await Promise.all([
    listQuery,
    admin.from("organizations").select("id, name").order("name").limit(500),
    admin.from("classes").select("id, name, organization_id").order("name").limit(1000),
    admin.from("subjects").select("id, name").order("name").limit(500),
    countFor("all"),
    countFor("regular"),
    countFor("competitions"),
    countFor("assessments"),
    countFor("archived"),
    admin.from("exams").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("status", "open"),
    admin.from("exams").select("id", { count: "exact", head: true }).is("deleted_at", null).in("status", ["scheduled", "paused"]),
    admin.from("exams").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("status", "closed"),
    listTrash("admin"),
  ]);

  const counts: ExamFilterCounts = {
    all: allCount.count ?? 0,
    regular: regularCount.count ?? 0,
    competitions: competitionCount.count ?? 0,
    assessments: assessmentCount.count ?? 0,
    archived: archivedCount.count ?? 0,
  };

  const orgOptions: ExamFilterOption[] = (orgList ?? []).map((o) => ({ value: String(o.id), label: String(o.name) }));
  const subjectOptions: ExamFilterOption[] = (subjectList ?? []).map((s) => ({ value: String(s.id), label: String(s.name) }));
  const classOptions: ExamFilterOption[] = (classList ?? []).map((c) => ({ value: String(c.id), label: String(c.name) }));

  const rows = exams ?? [];

  /** Every per-examination action, shared by the table/cards and competition grouping. */
  const renderActions = (e: (typeof rows)[number]) => {
    const settings = (e.settings as Record<string, unknown> | null) ?? {};
    const isArchived = Boolean(e.deleted_at || settings.archived);
    return (
      <>
        <form action={enterOrgWorkspace} className="inline">
          <input type="hidden" name="organization_id" value={e.organization_id} />
          <input type="hidden" name="next" value={`/dashboard/exams/${e.id}`} />
          <button className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">Manage / candidates / marking →</button>
        </form>
        <Link className="font-semibold text-evergreen-800 underline-offset-2 hover:underline" href={`/admin/examinations/${e.id}/view`}>
          View exam
        </Link>
        <Link className="font-semibold text-evergreen-800 underline-offset-2 hover:underline" href={`/admin/examinations/results?exam=${e.id}`}>
          Results &amp; Candidate Links →
        </Link>
        {!isArchived && (
          <form action={adminSetExamStatus} className="inline-flex items-center gap-1">
            <input type="hidden" name="id" value={e.id} />
            <select name="status" defaultValue={e.status} aria-label="Change status" className="h-7 rounded border border-evergreen-900/15 bg-white px-1 text-[11px]">
              <option value="draft">draft</option>
              <option value="scheduled">scheduled</option>
              <option value="open">open</option>
              <option value="closed">closed</option>
            </select>
            <button className="text-evergreen-700 underline-offset-2 hover:underline">Apply</button>
          </form>
        )}
      </>
    );
  };

  const renderMoreActions = (e: (typeof rows)[number]) => (
    <>
      <Link className="font-medium text-gold-800 underline-offset-2 hover:underline" href={`/admin/examinations/invitations?exam=${e.id}`}>
        Access link &amp; code
      </Link>
      <form action={enterOrgWorkspace} className="inline">
        <input type="hidden" name="organization_id" value={e.organization_id} />
        <input type="hidden" name="next" value={`/dashboard/exams/${e.id}/paper`} />
        <button className="font-medium text-gold-800 underline-offset-2 hover:underline">Print paper</button>
      </form>
      {/* Saves the same paper straight to the device without entering the org
          workspace; the Super Admin role itself authorizes the download. */}
      <CandidatePaperDownloadButton mode="paper" examId={e.id} compact />
      <form action={enterOrgWorkspace} className="inline">
        <input type="hidden" name="organization_id" value={e.organization_id} />
        <input type="hidden" name="next" value={`/dashboard/reports/exam/${e.id}`} />
        <button className="font-medium text-gold-800 underline-offset-2 hover:underline">Results</button>
      </form>
      <form action={registerClassForExam} className="flex flex-wrap items-center gap-1.5">
        <input type="hidden" name="exam_id" value={e.id} />
        <input type="hidden" name="back" value="/admin/examinations" />
        <select name="class_id" aria-label="Class to register" className="max-w-[180px] rounded-lg border border-evergreen-900/55 bg-white px-2 py-1 text-xs">
          {(classList ?? []).filter((c) => c.organization_id === e.organization_id).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button className="font-medium text-evergreen-700 underline-offset-2 hover:underline">Register class as candidates</button>
      </form>
    </>
  );

  const examItems: CollectionRow[] = rows.map((e) => {
    const settings = (e.settings as Record<string, unknown> | null) ?? {};
    const lockdown = parseLockdownSettings(settings.lockdown);
    const proctored = Boolean(settings.proctoring);
    const isArchived = Boolean(e.deleted_at || settings.archived);
    const candidateCount = (e.exam_candidates as { count: number }[] | null)?.[0]?.count ?? relationCount(e.exam_candidates);
    const attempts = e.exam_attempts ?? [];
    const org = firstRel(e.organizations as { name: string } | { name: string }[] | null);
    return {
      id: e.id,
      title: e.title,
      subtitle: `${org?.name ?? "—"} · Owning institution · Code ${e.access_code} · ${e.duration_minutes} min`,
      status: isArchived ? "archived" : e.status ?? "draft",
      meta: `${e.starts_at ? fmtDateTime(e.starts_at) : "—"} → ${e.ends_at ? fmtDateTime(e.ends_at) : "—"} · ${candidateCount} candidats / ${attempts.length} tentatives`,
      badges: [
        proctored ? "Proctored" : lockdown.enabled ? "Lockdown" : "Standard Web",
        ...EXAM_CATEGORIES.filter((c) => c.key === category).map((c) => c.label),
      ],
      href: `/admin/examinations/${e.id}`,
      actions: renderActions(e),
      menuActions: renderMoreActions(e),
    };
  });

  const competitionRowActions: Record<string, React.ReactNode> = Object.fromEntries(
    rows.map((e) => [e.id, <>{renderActions(e)}{renderMoreActions(e)}</>]),
  );

  return (
    <>
      <PageTitle
        eyebrow="Examinations · Platform Assessment Register"
        title="Examination management"
        subtitle="Create and run formal examinations in any workspace, register whole classes as candidates, and control exam windows platform-wide."
        action={
          <div className="flex flex-wrap items-end gap-2">
            <ButtonLink href="/admin/examinations/results" variant="gold">Results &amp; Candidate Links</ButtonLink>
            <ButtonLink href="/admin/examinations/retakes" variant="outline">Retake requests</ButtonLink>
            <ButtonLink href="/admin/examinations/links" variant="outline">Link expiration</ButtonLink>
            <ButtonLink href="/admin/examinations/hints" variant="outline">Question hints</ButtonLink>
            <form action={enterOrgWorkspace} className="flex items-end gap-2">
              <input type="hidden" name="next" value="/dashboard/exams/new" />
              <Select name="organization_id" className="w-52" aria-label="Organization for new examination">
                {(orgList ?? []).map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
              <Button type="submit" variant="gold">+ Create examination</Button>
            </form>
          </div>
        }
      />
      <AdminExamsSubNav active="all" />
      {sp.ok === "candidates_added" && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Class registered — candidate access codes are ready in the workspace.</p>}
      {sp.ok === "deleted" && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Examination permanently removed from the platform.</p>}
      {sp.ok === "archived" && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Examination safely archived. Historical student attempts, answers, and scores are preserved.</p>}
      {sp.ok === "lockdown" && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Lockdown environment settings updated.</p>}
      {sp.e === "protected_benchmark" && <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">Official platform benchmark examinations cannot be deleted.</p>}
      {sp.e === "not_found" && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">That examination could not be found. It may already have been removed — reload the list to confirm.</p>}
      {sp.e === "delete_failed" && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">The examination could not be permanently deleted. Nothing was removed. Please try again.</p>}
      {sp.e === "archive_failed" && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">The examination could not be archived. Nothing was changed. Please try again.</p>}
      {sp.saved && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Done — the change is in the audit log.</p>}

      <AdminMetricStrip
        columns={4}
        className="mb-5"
        items={[
          { label: "Matching examinations", value: filteredTotal ?? 0, icon: <FileCheck2 className="h-4 w-4" />, tone: "default", href: "/admin/examinations" },
          { label: "Open now", value: openCount ?? 0, icon: <CheckCircle2 className="h-4 w-4" />, tone: "emerald", href: "/admin/examinations?status=open" },
          { label: "Scheduled / paused", value: scheduledCount ?? 0, icon: <ShieldAlert className="h-4 w-4" />, tone: "amber", href: "/admin/examinations?status=paused" },
          { label: "Closed", value: closedCount ?? 0, icon: <Video className="h-4 w-4" />, tone: "teal", href: "/admin/examinations?status=closed" },
        ]}
      />

      <ModuleCollection
        scope="admin"
        kind="exam"
        rows={examItems}
        serverSearch
        searchPlaceholder="Rechercher titre ou code d'accès…"
        filterKey={`${sp.q ?? ""}|${sp.status ?? ""}|${sp.org ?? ""}|${category}|${safePage}|${pageSize}`}
        canDelete
        defaultView="table"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
        filterSlots={
          <ExamBrowserFilters
            counts={counts}
            category={category}
            pageSize={pageSize}
            subjects={subjectOptions}
            classes={classOptions}
            organizations={orgOptions}
            showOrgFilter
          />
        }
        customRows={
          category === "competitions" && rows.length > 0 ? (
            <CompetitionBrowser
              rows={rows as CompetitionRow[]}
              hrefBase="/admin/examinations"
              rowActions={competitionRowActions}
            />
          ) : undefined
        }
        emptyState={
          <div className="rounded-2xl border border-dashed border-evergreen-900/15 bg-white px-6 py-14 text-center">
            <p className="font-display text-base font-semibold text-evergreen-950">No examinations match this filter.</p>
            <Link href="/admin/examinations" className="mt-2 inline-block text-xs font-medium text-evergreen-800 underline underline-offset-2">Reset filters</Link>
          </div>
        }
        footer={
          <ExamPagination
            page={safePage}
            pageSize={pageSize}
            total={filteredTotal ?? 0}
            pathname="/admin/examinations"
            params={{
              q: sp.q,
              status: sp.status,
              org: sp.org,
              exam: sp.exam,
              category: category === "all" ? undefined : category,
              subject: sp.subject,
              class: sp.class,
              per: sp.per,
            }}
          />
        }
      />
    </>
  );
}
