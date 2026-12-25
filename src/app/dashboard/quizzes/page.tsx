import { PageNavigation } from "@/components/PageNavigation";
import { DashboardMetricStrip, DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink } from "@/components/ui";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { relationCount } from "@/lib/requestUtils";
import { listTrash } from "@/lib/moduleTrash";
import type { Metadata } from "next";
import Link from "next/link";
import { duplicateQuiz, setQuizStatus, startSession } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Quiz Studio" };
export const dynamic = "force-dynamic";

export default async function QuizzesPage({ searchParams }: { searchParams: Promise<{ e?: string; q?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const { dateTime: fmtDateTime } = await requestFormatter(org?.id ?? null);
  const supabase = await createClient();
  const [{ entitlement }, perms] = await Promise.all([
    getCapabilities(supabase, ctx, org.id),
    canOperateMany(ctx, org.id, {
      canCreate: { permission: "quizzes.create", module: "quizzes" },
      canEdit: { permission: "quizzes.edit", module: "quizzes" },
      canDelete: { permission: "quizzes.delete", module: "quizzes" },
      canHost: { permission: "competitions.edit", module: "competitions" },
    }),
  ]);
  requireModule(entitlement, "quizzes", "/dashboard?e=module");
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 12;
  let quizQuery = supabase
    .from("quizzes")
    .select("id, title, description, status, updated_at, quiz_questions(count), quiz_sessions(count)", { count: "exact" })
    .eq("organization_id", org.id)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (sp.q?.trim()) quizQuery = quizQuery.ilike("title", `%${sp.q.trim().replace(/[%,()*]/g, " ")}%`);
  if (sp.status) quizQuery = quizQuery.eq("status", sp.status);
  const [
    { data: quizzes, count: quizTotal },
    { count: publishedQuizzes },
    { count: liveSessions },
    trashResult,
  ] = await Promise.all([
    quizQuery.range((page - 1) * pageSize, page * pageSize - 1),
    supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("organization_id", org.id).is("deleted_at", null).eq("status", "published"),
    supabase.from("quiz_sessions").select("id", { count: "exact", head: true }).eq("organization_id", org.id).in("status", ["lobby", "live"]),
    listTrash("dashboard", org.id, "quiz"),
  ]);

  const items: CollectionRow[] = (quizzes ?? []).map((q) => {
    const nQ = relationCount(q.quiz_questions);
    const nS = relationCount(q.quiz_sessions);
    return {
      id: q.id,
      title: q.title,
      subtitle: q.description || "Aucune description fournie.",
      status: q.status ?? "draft",
      meta: `${nQ} questions · ${nS} session${nS > 1 ? "s" : ""} · Maj ${fmtDateTime(q.updated_at)}`,
      badges: q.status === "published" ? ["Prêt pour examination"] : [],
      href: `/dashboard/quizzes/${q.id}`,
      actions: (
        <>
          {nQ > 0 && (
            <Link href={`/dashboard/quizzes/${q.id}/preview`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">
              View quiz
            </Link>
          )}
          {perms.canHost && q.status === "published" && nQ > 0 && (
            <form action={startSession} className="inline-flex items-center gap-1">
              <input type="hidden" name="quiz_id" value={q.id} />
              <select name="mode" aria-label="Mode de session" className="h-7 rounded border border-evergreen-900/15 bg-white px-1 text-[11px]">
                <option value="synchronized">Sync</option>
                <option value="self_paced">Libre</option>
              </select>
              <button className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">Go live</button>
            </form>
          )}
          <Link href={`/dashboard/quizzes/${q.id}`} className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">
            {perms.canEdit ? "Éditer" : "Inspecter"}
          </Link>
          {perms.canCreate && (
            <form action={duplicateQuiz} className="inline"><input type="hidden" name="id" value={q.id} /><button className="text-ink-soft underline-offset-2 hover:underline">Dupliquer</button></form>
          )}
          {perms.canEdit && (
            <form action={setQuizStatus} className="inline">
              <input type="hidden" name="id" value={q.id} />
              <input type="hidden" name="status" value={q.status === "published" ? "draft" : "published"} />
              <button className="text-gold-800 underline-offset-2 hover:underline">{q.status === "published" ? "Dépublier" : "Publier"}</button>
            </form>
          )}
        </>
      ),
    };
  });

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Studio"
        title="Quiz Studio"
        description="Assemble reusable papers and quizzes from your question bank, publish them, run live classroom sessions, or attach them to formal examinations."
        badge={<Badge tone="green">{quizTotal ?? 0} total</Badge>}
        actions={
          <>
            <ButtonLink href="/dashboard/questions" variant="outline" className="text-xs">Question bank</ButtonLink>
            {perms.canCreate && <ButtonLink href="/dashboard/quizzes/new" variant="primary" className="text-xs">New quiz</ButtonLink>}
          </>
        }
      />
      {sp.e === "module" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          The Live Quizzes module is temporarily disabled platform-wide by the administrator. Existing sessions are unaffected.
        </p>
      )}

      <DashboardMetricStrip
        items={[
          { label: "Matching quizzes", value: quizTotal ?? 0 },
          { label: "Published papers", value: publishedQuizzes ?? 0, tone: "emerald" },
          { label: "Open / live sessions", value: liveSessions ?? 0, tone: (liveSessions ?? 0) > 0 ? "gold" : "muted" },
        ]}
      />

      <ModuleCollection
        scope="dashboard"
        kind="quiz"
        rows={items}
        filterKey={`${sp.q ?? ""}|${sp.status ?? ""}|${page}`}
        canDelete={perms.canDelete}
        defaultView="cards"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
        filterSlots={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                ["", "All statuses"],
                ["published", "Published"],
                ["draft", "Draft"],
                ["archived", "Archived"],
              ].map(([val, label]) => {
                const active = (sp.status ?? "") === val;
                const href = val
                  ? `/dashboard/quizzes?status=${val}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`
                  : sp.q
                    ? `/dashboard/quizzes?q=${encodeURIComponent(sp.q)}`
                    : "/dashboard/quizzes";
                return (
                  <Link key={val || "all"} href={href} className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${active ? "bg-[#0b2b1e] text-white shadow-sm" : "bg-white text-ink-soft ring-1 ring-evergreen-950/[0.08] hover:text-[#062518]"}`}>
                    {label}
                  </Link>
                );
              })}
            </div>
            <form method="get" className="ml-auto flex flex-wrap items-center gap-2">
              {sp.status && <input type="hidden" name="status" value={sp.status} />}
              <input name="q" defaultValue={sp.q ?? ""} placeholder="Search quiz title…" aria-label="Search quizzes" className="h-9 min-w-[180px] rounded-lg border border-evergreen-900/10 bg-white px-3 text-xs sm:w-56" />
              <button type="submit" className="h-9 rounded-lg border border-evergreen-900/15 bg-[#f7faf7] px-3 text-xs font-medium hover:bg-stone-100">Search</button>
              {(sp.q || sp.status) && <Link href="/dashboard/quizzes" className="text-xs font-medium text-evergreen-800 underline underline-offset-2">Clear</Link>}
            </form>
          </div>
        }
      />

      <PageNavigation
        page={page}
        pageSize={pageSize}
        total={quizTotal ?? 0}
        pathname="/dashboard/quizzes"
        query={{ q: sp.q, status: sp.status }}
        label="quizzes"
      />
    </div>
  );
}
