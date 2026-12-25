import { AdminMetricStrip, AdminExamsSubNav } from "@/components/admin/AdminPage";
import { Badge, Button, ButtonLink, PageTitle, Select } from "@/components/ui";
import { ExamBrowserFilters, type ExamFilterCounts, type ExamFilterOption } from "@/components/exams/ExamBrowserFilters";
import { ExamPagination } from "@/components/exams/ExamPagination";
import { CompetitionBrowser, type CompetitionRow } from "@/components/exams/CompetitionBrowser";
import { ExamCategoryBadge } from "@/components/exams/ExamCategoryBadge";
import { EXAM_CATEGORIES, parseExamCategory } from "@/lib/examTaxonomy";
import { deleteExamAsAdmin } from "./actions";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { listTrash } from "@/lib/moduleTrash";
import { firstRel, relationCount } from "@/lib/requestUtils";
import { CandidatePaperDownloadButton } from "@/components/CandidatePaperDownloadButton";
import { parseLockdownSettings } from "@/lib/lockdown";
import { registerClassForExam } from "../actions/academics";
import { enterOrgWorkspace } from "../actions/orgs";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { Archive, CheckCircle2, FileCheck2, ShieldAlert, ShieldCheck, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { adminSetExamStatus } from "../actions";
import { Table } from "../ui";
import { requestFormatter } from "@/lib/formattingRequest";
import { ADMIN_EXAM_LIST_COLUMNS, applyCategory, applyDateRange, clampPage, parseDateRange, parsePageSize } from "@/lib/examBrowserQuery";

export const metadata: Metadata = { title: "Examinations" };
export const dynamic = "force-dynamic";

const tone = (s: string) =>
  (s === "open" ? "green" : s === "scheduled" || s === "paused" ? "amber" : "gray") as "green" | "amber" | "gray";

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
  // The date filter cuts days in the platform's configured timezone — the same
  // zone the dates are rendered in, so the filter and the label cannot disagree.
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
   * ownership dimension is a *filter*, not an implicit scope, which is exactly
   * the difference from the organisation workspace: an org user can never drop
   * the tenant predicate, a Super Admin chooses it.
   */
  const base = () => admin.from("exams").select(ADMIN_EXAM_LIST_COLUMNS, { count: "exact" });
  const baseCount = () => admin.from("exams").select("id", { count: "exact", head: true });

  /**
   * The shared terms: a pinned exam id, organisation, subject, class, status and
   * a partial search over title or access code.
   *
   * Written once and applied through `withRowFilters` / `withCountFilters` below
   * — two tiny wrappers rather than one generic — because supabase-js builds a
   * different fluent type for a row query and a head-only count query, and a
   * single generic over both pushes TypeScript into an instantiation-depth
   * error instead of giving a useful type.
   */
  const terms = {
    exam: sp.exam,
    org: sp.org,
    subject: sp.subject,
    klass: sp.class,
    status: sp.status && sp.status !== "archived" ? sp.status : undefined,
    // Characters that carry PostgREST filter syntax are stripped, so a pasted
    // access code containing a comma cannot reshape the query.
    search: sp.q?.trim().replace(/[(),*%]/g, " ").trim() || undefined,
  };

  /** Terms that both builders share, written out once per builder type. */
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
    // Dates are applied here so the tab counts, the clamped page and the list all
    // describe one filtered set rather than three slightly different ones.
    return applyDateRange(out, dateRange, fmtTimezone);
  };

  const withRowFilters = (q: ReturnType<typeof base>, key = category) =>
    addTerms(applyCategory(q, key));
  const withCountFilters = (q: ReturnType<typeof baseCount>, key = category) =>
    addTerms(applyCategory(q, key));

  /** Clamp the page before fetching, so a shrunken filter never lands on an empty page. */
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
  // Super Admin grade filter is platform-wide: the same class name repeats per
  // tenant, so the option carries the plain name and the value stays the id.
  const classOptions: ExamFilterOption[] = (classList ?? []).map((c) => ({ value: String(c.id), label: String(c.name) }));

  const categoryLabel = EXAM_CATEGORIES.find((c) => c.key === category)?.label ?? "All examinations";
  const rows = exams ?? [];
  const examItems: CollectionRow[] = rows.map((e) => {
    const settings = (e.settings ?? {}) as Record<string, unknown>;
    const attempts = (e.exam_attempts as { status: string }[]) ?? [];
    const candidates = relationCount(e.exam_candidates);
    const submitted = attempts.filter((a) => a.status !== "in_progress").length;
    const inProgress = attempts.filter((a) => a.status === "in_progress").length;
    const isArchived = Boolean(e.deleted_at || settings.archived);
    const org = firstRel(e.organizations as { name: string } | { name: string }[] | null);
    return {
      id: e.id,
      title: e.title,
      subtitle: `${org?.name ?? "—"} · Code ${e.access_code}`,
      status: isArchived ? "archived" : e.status ?? "draft",
      meta: `${e.duration_minutes} min · ${submitted}/${candidates} rendus${inProgress ? ` · ${inProgress} en cours` : ""} · ${fmtDateTime(e.starts_at ?? e.created_at)}`,
      badges: [String(org?.name ?? ""), ...(Boolean(settings.proctoring) ? ["Proctored"] : [])].filter(Boolean),
      href: `/admin/examinations/${e.id}`,
      actions: (
        <>
          <Link href={`/admin/examinations/${e.id}`} className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">Gérer</Link>
          <Link href={`/admin/examinations/results?exam=${e.id}`} className="text-ink-soft underline-offset-2 hover:underline">Résultats</Link>
        </>
      ),
    };
  });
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

      {/*
        The same filter surface as the organisation workspace: category tabs
        with real counts, debounced search over title and access code, and the
        organisation, subject, class, status and page-size filters. Every
        control writes the URL, so all of the work stays in Postgres.
      */}
      <ModuleCollection
        scope="admin"
        kind="exam"
        rows={examItems}
        filterKey={`${sp.q ?? ""}|${sp.status ?? ""}|${sp.org ?? ""}|${category}|${safePage}|${pageSize}`}
        canDelete
        defaultView="table"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
      />

      <ExamBrowserFilters
        counts={counts}
        category={category}
        pageSize={pageSize}
        subjects={subjectOptions}
        classes={classOptions}
        organizations={orgOptions}
        showOrgFilter
      />

      {category === "competitions" ? (
        <div className="mt-3">
          <CompetitionBrowser
            rows={rows as CompetitionRow[]}
            hrefBase="/admin/examinations"
            formatDate={fmtDateTime}
          />
        </div>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{categoryLabel}</h2>
            <p className="text-[11px] tabular-nums text-ink-soft">
              {rows.length} on this page · {filteredTotal ?? 0} matching platform-wide
            </p>
          </div>
          <Table head={["Examination", "Organization", "Window", "Candidates / attempts", "Security & Environment", "Status", "Actions"]}>
          {(exams ?? []).map((e) => {
            const settings = (e.settings as Record<string, unknown> | null) ?? {};
            const lockdown = parseLockdownSettings(settings.lockdown);
            const proctored = Boolean(settings.proctoring);
            const isArchived = Boolean(e.deleted_at || settings.archived);
            const candidateCount = (e.exam_candidates as { count: number }[] | null)?.[0]?.count ?? 0;
            // The embed carries attempt rows (id + status) rather than an
            // aggregate, so the count is the length and the same rows feed the
            // submitted/in-progress split.
            const attempts = e.exam_attempts ?? [];
            const attemptCount = attempts.length;
            return (
              <tr key={e.id}>
                <td>
                  <span className="font-medium text-evergreen-950">{e.title}</span>
                  <span className="block font-mono text-xs text-ink-soft">access code {e.access_code} · {e.duration_minutes} min</span>
                  <span className="mt-1 flex flex-wrap gap-3 text-xs">
                    <form action={enterOrgWorkspace} className="inline">
                      <input type="hidden" name="organization_id" value={e.organization_id} />
                      <input type="hidden" name="next" value={`/dashboard/exams/${e.id}`} />
                      <button className="font-medium text-evergreen-700 underline-offset-2 hover:underline">Manage / candidates / marking →</button>
                    </form>
                    <Link className="font-medium text-gold-800 underline-offset-2 hover:underline" href={`/admin/examinations/invitations?exam=${e.id}`}>Access link & code</Link>
                    <form action={enterOrgWorkspace} className="inline">
                      <input type="hidden" name="organization_id" value={e.organization_id} />
                      <input type="hidden" name="next" value={`/dashboard/exams/${e.id}/paper`} />
                      <button className="font-medium text-gold-800 underline-offset-2 hover:underline">Print paper</button>
                    </form>
                    {/* Saves the same paper straight to the device, without entering
                        the organization workspace. The Super Admin role itself is
                        what authorizes the download — see src/lib/examPaperAccess.ts. */}
                    <CandidatePaperDownloadButton mode="paper" examId={e.id} compact />
                    <Link className="font-semibold text-evergreen-800 underline-offset-2 hover:underline" href={`/admin/examinations/results?exam=${e.id}`}>Results &amp; Candidate Links →</Link>
                    <form action={enterOrgWorkspace} className="inline">
                      <input type="hidden" name="organization_id" value={e.organization_id} />
                      <input type="hidden" name="next" value={`/dashboard/reports/exam/${e.id}`} />
                      <button className="font-medium text-gold-800 underline-offset-2 hover:underline">Results</button>
                    </form>
                  </span>
                  <form action={registerClassForExam} className="mt-1.5 flex items-center gap-1.5">
                    <input type="hidden" name="exam_id" value={e.id} />
                    <input type="hidden" name="back" value="/admin/examinations" />
                    <select name="class_id" aria-label="Class to register" className="max-w-[180px] rounded-lg border border-evergreen-900/55 bg-white px-2 py-1 text-xs">
                      {(classList ?? []).filter((c) => c.organization_id === e.organization_id).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <button className="text-xs font-medium text-evergreen-700 underline-offset-2 hover:underline">Register class as candidates</button>
                  </form>
                </td>
                <td className="text-ink-soft">
                {(e.organizations as { name?: string } | null)?.name ?? "—"}
                <span className="mt-0.5 block text-[11px] uppercase tracking-wide text-ink-soft/70">Owning institution</span>
              </td>
                <td className="text-ink-soft">
                  {e.starts_at ? fmtDateTime(e.starts_at) : "—"} → {e.ends_at ? fmtDateTime(e.ends_at) : "—"}
                </td>
                <td className="tabular-nums">
                  {candidateCount} / {attemptCount}
                </td>
                <td>
                  <div className="flex flex-col gap-1 items-start">
                    {proctored ? <Badge tone="gold"><Video className="h-3 w-3" /> Proctored</Badge> : null}
                    {lockdown.enabled ? (
                      <Badge tone="amber"><ShieldCheck className="h-3 w-3" /> Lockdown</Badge>
                    ) : null}
                    {!proctored && !lockdown.enabled ? (
                      <Badge tone="gray">Standard Web</Badge>
                    ) : null}
                  </div>
                </td>
                <td>
                  <div className="flex flex-col items-start gap-1">
                    {isArchived ? (
                      <Badge tone="gray"><Archive className="h-3 w-3" /> Archived</Badge>
                    ) : (
                      <Badge tone={tone(e.status)}>{e.status}</Badge>
                    )}
                    <ExamCategoryBadge row={{ ...e, settings }} />
                  </div>
                </td>
                <td>
                  <div className="flex flex-col gap-2">
                    {!isArchived && (
                      <form action={adminSetExamStatus} className="flex items-center gap-1.5">
                        <input type="hidden" name="id" value={e.id} />
                        <select name="status" defaultValue={e.status} aria-label="Change status" className="rounded-lg border border-evergreen-900/55 bg-white px-2 py-1.5 text-xs">
                          <option value="draft">draft</option>
                          <option value="scheduled">scheduled</option>
                          <option value="open">open</option>
                          <option value="closed">closed</option>
                        </select>
                        <button className="text-xs font-medium text-evergreen-700 underline-offset-2 hover:underline">Apply</button>
                      </form>
                    )}

                  </div>
                </td>
              </tr>
            );
          })}
          {(exams ?? []).length === 0 && (
            <tr><td colSpan={7} className="px-4 py-8 text-center text-ink-soft">No examinations match this filter.</td></tr>
          )}
        </Table>
        </>
      )}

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
    </>
  );
}
