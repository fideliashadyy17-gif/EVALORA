import { AdminMetricStrip, AdminQuestionsSubNav } from "@/components/admin/AdminPage";
import { Badge, Button, ButtonLink, PageTitle, Select } from "@/components/ui";
import { SubjectBankBrowser } from "@/components/bank/SubjectBankBrowser";
import { enterOrgWorkspace } from "../actions/orgs";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { browseQuestionBank } from "@/lib/questionBankBrowse";
import { BookOpen, CheckCircle2, Clock, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { Notice } from "../ui";
import Link from "next/link";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Question Bank" };
export const dynamic = "force-dynamic";

export default async function AdminQuestions({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; org?: string; class?: string; curr?: string; review?: string; type?: string; subject?: string; saved?: string; e?: string; ok?: string; n?: string; dup?: string; short?: string; page?: string }>;
}) {
  await requireSuperAdmin();
  const { date: fmtDate } = await requestFormatter(null);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const admin = createAdminClient();

  const [initial, { data: orgList }, pendingCount, publishedCount, approvedReviewCount, totalBankCount] = await Promise.all([
    browseQuestionBank(admin, {
      scope: "platform",
      organizationFilter: sp.org,
      subjectId: sp.subject,
      classId: sp.class,
      type: sp.type,
      q: sp.q,
      status: sp.status,
      page,
      pageSize: 25,
    }).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "Could not load the question bank." })),
    admin.from("organizations").select("id, name").order("name").limit(500),
    admin.from("questions").select("id", { count: "exact", head: true }).eq("status", "pending_review").then((r) => r.count ?? 0),
    admin.from("questions").select("id", { count: "exact", head: true }).eq("status", "published").then((r) => r.count ?? 0),
    admin.from("questions").select("id", { count: "exact", head: true }).eq("review_status", "approved").then((r) => r.count ?? 0),
    admin.from("questions").select("id", { count: "exact", head: true }).then((r) => r.count ?? 0),
  ]);
  if ("error" in initial) {
    return (
      <>
        <PageTitle eyebrow="Assessment Authoring · Platform Question Bank" title="Question bank (platform-wide)" />
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          The question bank could not be loaded: {initial.error}. No questions were changed.
        </p>
      </>
    );
  }
  const allSubjectsCount = initial.subjects.reduce((sum, s) => sum + s.count, 0);
  const unclassified = initial.subjects.find((s) => s.name === "Non classées");

  return (
    <>
      <PageTitle
        eyebrow="Assessment Authoring · Platform Question Bank"
        title="Question bank (platform-wide)"
        subtitle={`Browse by subject first, then filter by class, chapter, type, difficulty, language or search. ${pendingCount} currently pending review.`}
        action={
          <div className="flex flex-wrap items-end gap-2">
            <ButtonLink href={sp.org ? `/admin/questions/new?org=${sp.org}` : "/admin/questions/new"} variant="gold">+ Create question</ButtonLink>
            <ButtonLink href={sp.org ? `/admin/questions/generate?org=${sp.org}` : "/admin/questions/generate"} variant="outline">Generate batch</ButtonLink>
            <form action={enterOrgWorkspace} className="flex items-end gap-2">
              <input type="hidden" name="next" value="/dashboard/questions/new" />
              <Select name="organization_id" className="w-52" aria-label="Organization for new question">
                {(orgList ?? []).map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
              <Button type="submit" variant="outline">Add in workspace</Button>
            </form>
          </div>
        }
      />
      <AdminQuestionsSubNav active="all" />
      <Notice ok={sp.ok} e={sp.e} messages={{ duplicated: "Question duplicated as a draft.", duplicate_failed: "The question could not be duplicated.", confirm: "Tick the confirmation box before deleting.", not_ready: "That question cannot be approved/published yet — it needs at least two options with a correct answer marked. Open Answers & Solutions to see what is missing.", not_found: "That question no longer exists.", generated: `Generation complete: ${sp.n ?? 0} new questions added as Pending review${sp.dup && sp.dup !== "0" ? `, ${sp.dup} duplicates skipped` : ""}${sp.short && sp.short !== "0" ? `, shortfall of ${sp.short} reported (not padded with repeats)` : ""}. Review and approve them below.`, review_approved: "Question approved and published to its class pool.", review_rejected: "Question rejected (kept as draft for correction).", review_reviewed: "Marked as reviewed — still needs approval before competition use.", review_archived: "Question archived.", review_draft: "Question sent back to draft." }} />
      {sp.saved && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Done — the change is in the audit log.</p>}

      <AdminMetricStrip
        columns={4}
        className="mb-5"
        items={[
          { label: "Total bank items", value: totalBankCount, icon: <BookOpen className="h-4 w-4" />, tone: "default", href: "/admin/questions" },
          { label: "Published items", value: publishedCount, icon: <CheckCircle2 className="h-4 w-4" />, tone: "emerald", href: "/admin/questions?status=published" },
          { label: "Approved for competition", value: approvedReviewCount, icon: <Sparkles className="h-4 w-4" />, tone: "brass", href: "/admin/questions?review=approved" },
          { label: "Pending review", value: pendingCount, icon: <Clock className="h-4 w-4" />, tone: pendingCount > 0 ? "amber" : "default", href: "/admin/questions?status=pending_review" },
        ]}
      />
      <div className="mb-5 flex items-center justify-between text-sm">
        <span className="text-ink-soft"><Badge tone="green">{allSubjectsCount} items in subjects</Badge></span>
        <form method="get" className="flex items-center gap-2">
          <Select name="org" defaultValue={sp.org ?? ""} aria-label="Filter by organization" className="h-9 w-52 py-1 text-xs">
            <option value="">All organizations</option>
            {(orgList ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
          <button type="submit" className="h-9 rounded-lg border border-evergreen-900/15 bg-white px-3 text-xs font-medium hover:bg-stone-50">Apply</button>
          <Link href="/admin/questions" className="text-xs font-medium text-evergreen-800 underline underline-offset-2">Clear</Link>
        </form>
      </div>
      {unclassified && (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>{unclassified.count} questions sans matière</strong> apparaissent dans « Non classées ». Seules les classifications certaines ont été appliquées ; le reste est signalé ici.
        </p>
      )}

      <SubjectBankBrowser
        scope="platform"
        organizationId={sp.org}
        initial={initial}
        defaultSubjectId={sp.subject ?? ""}
        defaultStatus={sp.status ?? ""}
        pageSize={25}
        mode="explorer"
      />
      <p className="mt-3 text-xs text-ink-soft">Dates shown in the platform presentation format: {fmtDate(new Date().toISOString())}</p>
    </>
  );
}
