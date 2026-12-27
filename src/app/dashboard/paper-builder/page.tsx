import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, StatCard } from "@/components/ui";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { PageNavigation } from "@/components/PageNavigation";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate, canOperateMany } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { parsePaperSections } from "@/lib/examPaper";
import { parsePageParam } from "@/lib/requestUtils";
import { createClient } from "@/lib/supabase/server";
import { listTrash } from "@/lib/moduleTrash";
import { Library } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { duplicatePaper, publishPaper } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Question Paper Builder" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 18;

export default async function PaperBuilderPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string; sort?: string }>;
}) {
  const ctx = await requireUser();
  const [sp, supabase] = await Promise.all([searchParams, createClient()]);
  const org = activeOrg(ctx)!;
  const page = parsePageParam(sp.page);
  const [{ dateTime: fmtDateTime }, perms, { capabilities, featureFlags, entitlement }] = await Promise.all([
    requestFormatter(org?.id ?? null),
    canOperateMany(ctx, org.id, {
      canView: { permission: "paper_builder.view" },
      canCreate: { permission: "paper_builder.create", module: "paper_builder" },
      canEdit: { permission: "paper_builder.edit", module: "paper_builder" },
      canDelete: { permission: "paper_builder.delete", module: "paper_builder" },
      canCreateExam: { permission: "exams.create", module: "examinations" },
    }),
    getCapabilities(supabase, ctx, org.id),
  ]);
  if (!perms.canView) return null;
  requireModule(entitlement, "paper_builder", "/dashboard?e=module");
  const builderEnabled = capabilities.question_paper_builder;
  const canTrash = perms.canDelete && (await canOperate(ctx, org.id, "paper_builder.delete", "paper_builder"));

  let paperQuery = supabase
    .from("quizzes")
    .select("id, title, description, status, settings, updated_at, quiz_questions(id, points, questions(type))", { count: "exact" })
    .eq("organization_id", org.id)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (sp.q?.trim()) paperQuery = paperQuery.ilike("title", `%${sp.q.trim().replace(/[%,()*]/g, " ")}%`);
  if (sp.status) paperQuery = paperQuery.eq("status", sp.status);

  const [{ data: papers, count: totalPapers }, { count: publishedCount }, trashResult] = await Promise.all([
    paperQuery.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("organization_id", org.id).is("deleted_at", null).eq("status", "published"),
    listTrash("dashboard", org.id, "paper"),
  ]);

  const rows = papers ?? [];
  const total = totalPapers ?? rows.length;
  const published = publishedCount ?? rows.filter((p) => p.status === "published").length;

  const items: CollectionRow[] = rows.map((p) => {
    const settings = (p.settings ?? {}) as Record<string, unknown>;
    const sections = parsePaperSections(settings.sections);
    const qq = ((p.quiz_questions as unknown as { id: string; points: number | null; questions: { type: string } | { type: string }[] | null }[]) ?? []);
    const marks = qq.reduce((s, r) => s + Number(r.points ?? 0), 0);
    const mcq = qq.filter((r) => {
      const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
      return ["single_choice", "multiple_select", "true_false"].includes(q?.type ?? "");
    }).length;
    const theory = qq.length - mcq;
    return {
      id: p.id,
      title: p.title,
      subtitle: p.description || "Aucune description.",
      status: p.status ?? "draft",
      meta: `${qq.length} questions · ${marks} points · Mis à jour ${fmtDateTime(p.updated_at)}`,
      badges: [
        ...(sections.length ? sections.map((s) => `${s.title.split("—")[0].trim()}: ${s.questionCount}Q`) : [`MCQ ${mcq} · Théorie ${theory}`]),
      ],
      href: `/dashboard/paper-builder/${p.id}`,
      actions: (
        <>
          {perms.canEdit && (
            <>
              <Link href={`/dashboard/paper-builder/${p.id}`} className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">Éditer</Link>
              {perms.canCreate && (
                <form action={duplicatePaper} className="inline"><input type="hidden" name="id" value={p.id} /><button className="text-ink-soft underline-offset-2 hover:underline">Dupliquer</button></form>
              )}
              <form action={publishPaper} className="inline">
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="status" value={p.status === "published" ? "draft" : "published"} />
                <button className="text-gold-800 underline-offset-2 hover:underline">{p.status === "published" ? "Dépublier" : "Publier"}</button>
              </form>
            </>
          )}
          <Link href={`/dashboard/paper-builder/${p.id}/view`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">View paper</Link>
          <Link href={`/dashboard/quizzes/${p.id}`} className="text-evergreen-700 underline-offset-2 hover:underline">Éditeur Quiz</Link>
        </>
      ),
    };
  });

  const filterKey = `${sp.q ?? ""}|${sp.status ?? ""}|${page}`;

  return (
    <>
      <DashboardPageHeader
        eyebrow="Assessment Authoring · Question Paper Builder"
        title="Question Paper Builder"
        description="Assemble examination papers from your Question Bank with Section A (MCQ) and Section B (Theory), randomization, calculator rules, and official templates."
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/dashboard/questions" variant="outline"><Library className="mr-1.5 h-4 w-4" /> Question Bank</ButtonLink>
            {perms.canCreateExam && <ButtonLink href="/dashboard/exams/new" variant="outline">New examination</ButtonLink>}
            {perms.canCreate && <ButtonLink href="/dashboard/paper-builder/new">+ New paper</ButtonLink>}
          </div>
        }
      />

      {!builderEnabled && (
        <p role="alert" className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          The Question Paper Builder is currently disabled platform-wide by the Super Admin
          (Modules &amp; Features → Question Paper Builder). Existing papers are unaffected.
          {featureFlags.question_paper_builder === false ? "" : " Your plan does not include examinations."}
        </p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Papers" value={total} icon={<Badge tone="green">{total}</Badge>} />
        <StatCard label="Published papers" value={published} />
        <StatCard label="Question Bank" value="—" hint="Published questions feed every paper" icon={<Library className="h-5 w-5" />} />
      </div>

      <ModuleCollection
        scope="dashboard"
        kind="paper"
        rows={items}
        filterKey={filterKey}
        canDelete={canTrash}
        defaultView="cards"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
        filterSlots={
          <form method="get" className="flex flex-wrap items-center gap-2">
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Rechercher un sujet…" aria-label="Rechercher un sujet" className="h-9 min-w-[180px] flex-1 rounded-lg border border-evergreen-900/10 bg-white px-3 text-xs sm:max-w-xs" />
            <select name="status" defaultValue={sp.status ?? ""} aria-label="Filtrer par statut" className="h-9 rounded-lg border border-evergreen-900/10 bg-white px-2.5 text-xs">
              <option value="">Tous les statuts</option>
              <option value="published">Publié</option>
              <option value="draft">Brouillon</option>
              <option value="archived">Archivé</option>
            </select>
            <button type="submit" className="h-9 rounded-lg border border-evergreen-900/15 bg-[#f7faf7] px-3 text-xs font-medium hover:bg-stone-100">Filtrer</button>
            {(sp.q || sp.status) && <Link href="/dashboard/paper-builder" className="text-xs font-medium text-evergreen-800 underline underline-offset-2">Réinitialiser</Link>}
          </form>
        }
      />

      <PageNavigation
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        pathname="/dashboard/paper-builder"
        query={{ q: sp.q, status: sp.status }}
        label="papers"
      />
    </>
  );
}
