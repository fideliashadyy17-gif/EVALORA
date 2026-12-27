import { AdminQuizzesSubNav } from "@/components/admin/AdminPage";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { listTrash } from "@/lib/moduleTrash";
import { PageNavigation } from "@/components/PageNavigation";
import { Badge, Button, ButtonLink, Input, PageTitle, Select, StatCard } from "@/components/ui";
import { enterOrgWorkspace } from "../actions/orgs";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { CheckCircle2, FileEdit, PlayCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { adminSetQuizStatus } from "../actions";
import { Table } from "../ui";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Quiz Management" };
export const dynamic = "force-dynamic";

const tone = (s: string) => (s === "published" ? "green" : s === "draft" ? "amber" : "gray") as "green" | "amber" | "gray";

export default async function AdminQuizzes({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; org?: string; saved?: string; e?: string; page?: string }>;
}) {
  await requireSuperAdmin();
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the platform-wide scope.
  const { date: fmtDate } = await requestFormatter(null);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 25;
  const admin = createAdminClient();

  let query = admin
    .from("quizzes")
    .select("*, organizations(name), quiz_questions(count)", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.q) query = query.ilike("title", `%${sp.q}%`);
  if (sp.org) query = query.eq("organization_id", sp.org);
  const head = { count: "exact" as const, head: true };
  const [{ data: pageRows, count: quizTotal }, { data: orgList }, totalQuizzes, publishedQuizzes, draftQuizzes, trashResult] = await Promise.all([
    query.range((page - 1) * pageSize, page * pageSize - 1),
    admin.from("organizations").select("id, name").order("name").limit(500),
    admin.from("quizzes").select("id", head).then((r) => r.count ?? 0),
    admin.from("quizzes").select("id", head).eq("status", "published").then((r) => r.count ?? 0),
    admin.from("quizzes").select("id", head).eq("status", "draft").then((r) => r.count ?? 0),
    listTrash("admin"),
  ]);

  const orgNames: Record<string, string> = Object.fromEntries((orgList ?? []).map((o) => [o.id, o.name]));
  const quizItems: CollectionRow[] = (pageRows ?? []).map((q) => ({
    id: q.id,
    title: q.title,
    subtitle: orgNames[q.organization_id] ?? "—",
    status: q.status ?? "draft",
    meta: `${(q.quiz_questions as { count: number }[] | null)?.[0]?.count ?? 0} questions · Maj ${fmtDate(q.updated_at)}`,
    badges: [orgNames[q.organization_id] ?? ""].filter(Boolean),
    actions: (
      <>
        <form action={enterOrgWorkspace} className="inline">
          <input type="hidden" name="organization_id" value={q.organization_id} />
          <input type="hidden" name="next" value={`/dashboard/quizzes/${q.id}`} />
          <button className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">Ouvrir / éditer →</button>
        </form>
        <a href={`/admin/quizzes/${q.id}/preview`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">View quiz</a>
        <form action={adminSetQuizStatus} className="inline-flex items-center gap-1">
          <input type="hidden" name="id" value={q.id} />
          <select name="status" defaultValue={q.status} aria-label="Changer le statut" className="h-7 rounded border border-evergreen-900/15 bg-white px-1 text-[11px]">
            <option value="draft">draft</option><option value="published">published</option><option value="archived">archived</option>
          </select>
          <button className="text-evergreen-700 underline-offset-2 hover:underline">Appliquer</button>
        </form>
      </>
    ),
  }));
  return (
    <>
      <PageTitle
        eyebrow="Assessment Authoring · Quiz Management"
        title="Quiz management"
        subtitle="Create, edit, duplicate and run quizzes inside any organization's workspace — or moderate them from here. Deleting also removes sessions and results."
        action={
          <div className="flex flex-wrap items-end gap-2">
            <ButtonLink href="/admin/quizzes/assignments" variant="outline">Assignments</ButtonLink>
            <ButtonLink href="/admin/quizzes/results" variant="outline">Results</ButtonLink>
            <form action={enterOrgWorkspace} className="flex items-end gap-2">
              <input type="hidden" name="next" value="/dashboard/quizzes/new" />
              <Select name="organization_id" className="w-52" aria-label="Organization for new quiz">
                {(orgList ?? []).map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
              <Button type="submit" variant="gold">+ Create quiz</Button>
            </form>
          </div>
        }
      />
      <AdminQuizzesSubNav active="all" />
      {sp.saved && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Done — the change is in the audit log.</p>}
      {sp.e === "confirm" && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">Tick the confirmation box before deleting.</p>}

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Total quizzes" value={totalQuizzes} icon={<PlayCircle className="h-5 w-5" />} />
        <StatCard label="Published" value={publishedQuizzes} icon={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard label="Drafts" value={draftQuizzes} icon={<FileEdit className="h-5 w-5" />} />
      </div>

      <form method="get" className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={sp.q} placeholder="Search quiz title…" className="max-w-sm" />
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="Filter quizzes by status">
          <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
        </Select>
        <Select name="org" defaultValue={sp.org ?? ""} aria-label="Filter quizzes by organization">
          <option value="">All organizations</option>{(orgList ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <Button type="submit" variant="outline">Apply filters</Button>
        <Link href="/admin/quizzes" className="inline-flex min-h-11 items-center text-sm font-medium text-evergreen-800 underline underline-offset-2">Clear</Link>
      </form>

      <ModuleCollection
        scope="admin"
        kind="quiz"
        rows={quizItems}
        filterKey={`${sp.q ?? ""}|${sp.status ?? ""}|${sp.org ?? ""}|${page}`}
        canDelete
        defaultView="table"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
        filterSlots={
          <form method="get" className="flex flex-wrap items-center gap-2">
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Rechercher un quiz…" aria-label="Rechercher un quiz" className="h-9 min-w-[160px] flex-1 rounded-lg border border-evergreen-900/10 bg-white px-3 text-xs sm:max-w-xs" />
            <select name="status" defaultValue={sp.status ?? ""} aria-label="Filtrer par statut" className="h-9 rounded-lg border border-evergreen-900/10 bg-white px-2.5 text-xs">
              <option value="">Tous les statuts</option><option value="published">Publié</option><option value="draft">Brouillon</option><option value="archived">Archivé</option>
            </select>
            <select name="org" defaultValue={sp.org ?? ""} aria-label="Filtrer par organisation" className="h-9 rounded-lg border border-evergreen-900/10 bg-white px-2.5 text-xs">
              <option value="">Toutes les organisations</option>{(orgList ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <button type="submit" className="h-9 rounded-lg border border-evergreen-900/15 bg-[#f7faf7] px-3 text-xs font-medium hover:bg-stone-100">Filtrer</button>
            <Link href="/admin/quizzes" className="text-xs font-medium text-evergreen-800 underline underline-offset-2">Réinitialiser</Link>
          </form>
        }
      />

      <PageNavigation page={page} pageSize={pageSize} total={quizTotal ?? 0} pathname="/admin/quizzes" query={{ q: sp.q, status: sp.status, org: sp.org }} label="quizzes" />
    </>
  );
}
