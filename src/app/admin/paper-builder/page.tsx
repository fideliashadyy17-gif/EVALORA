import { PageTitle } from "@/components/ui";
import { AdminMetricStrip } from "@/components/admin/AdminPage";
import { Button, ButtonLink, Select } from "@/components/ui";
import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { PageNavigation } from "@/components/PageNavigation";
import { listTrash } from "@/lib/moduleTrash";
import { parsePaperSections } from "@/lib/examPaper";
import { firstRel, parsePageParam } from "@/lib/requestUtils";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { requestFormatter } from "@/lib/formattingRequest";
import { CheckCircle2, FileEdit, FileText, Library } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { enterOrgWorkspace } from "../actions/orgs";
import { adminDuplicatePaper, adminPublishPaper } from "./actions";

export const metadata: Metadata = { title: "Question Paper Builder · Platform" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 18;

export default async function AdminPaperBuilder({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string; org?: string; ok?: string; e?: string }>;
}) {
  await requireSuperAdmin();
  const [sp, { date: fmtDate }] = await Promise.all([searchParams, requestFormatter(null)]);
  const admin = createAdminClient();
  const page = parsePageParam(sp.page);

  let query = admin
    .from("quizzes")
    .select("id, title, description, status, settings, updated_at, organization_id, organizations(name), quiz_questions(id, points, questions(type))", { count: "exact" })
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (sp.q?.trim()) query = query.ilike("title", `%${sp.q.trim().replace(/[%,()*]/g, " ")}%`);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.org) query = query.eq("organization_id", sp.org);

  const [{ data: papers, count: totalPapers }, { data: orgList }, { count: publishedCount }, { count: draftCount }, trashResult] =
    await Promise.all([
      query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
      admin.from("organizations").select("id, name").order("name").limit(500),
      admin.from("quizzes").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("status", "published"),
      admin.from("quizzes").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("status", "draft"),
      listTrash("admin"),
    ]);

  const orgNames: Record<string, string> = Object.fromEntries((orgList ?? []).map((o) => [o.id, o.name]));
  const rows = papers ?? [];
  const total = totalPapers ?? rows.length;

  const items: CollectionRow[] = rows.map((p) => {
    const settings = (p.settings ?? {}) as Record<string, unknown>;
    const sections = parsePaperSections(settings.sections);
    const qq = (p.quiz_questions as unknown as { id: string; points: number | null; questions: { type: string } | { type: string }[] | null }[]) ?? [];
    const marks = qq.reduce((s, r) => s + Number(r.points ?? 0), 0);
    const mcq = qq.filter((r) => {
      const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
      return ["single_choice", "multiple_select", "true_false"].includes(q?.type ?? "");
    }).length;
    const theory = qq.length - mcq;
    const orgName = firstRel(p.organizations as { name: string } | { name: string }[] | null)?.name;
    return {
      id: p.id,
      title: p.title,
      subtitle: `${orgName ?? orgNames[p.organization_id] ?? "—"} · ${p.description || "Aucune description."}`,
      status: p.status ?? "draft",
      meta: `${qq.length} questions · ${marks} points · Maj ${fmtDate(p.updated_at)}`,
      badges: [
        orgName ?? orgNames[p.organization_id] ?? "",
        ...(sections.length ? sections.map((s) => `${s.title.split("—")[0].trim()}: ${s.questionCount}Q`) : [`MCQ ${mcq} · Théorie ${theory}`]),
      ].filter(Boolean),
      actions: (
        <>
          <form action={enterOrgWorkspace} className="inline">
            <input type="hidden" name="organization_id" value={p.organization_id} />
            <input type="hidden" name="next" value={`/dashboard/paper-builder/${p.id}`} />
            <button className="font-semibold text-evergreen-700 underline-offset-2 hover:underline">Ouvrir / Éditer →</button>
          </form>
          <a href={`/admin/paper-builder/${p.id}/view`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">View paper</a>
          <form action={adminDuplicatePaper} className="inline">
            <input type="hidden" name="id" value={p.id} />
            <button className="text-ink-soft underline-offset-2 hover:underline">Dupliquer</button>
          </form>
          <form action={adminPublishPaper} className="inline">
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="status" value={p.status === "published" ? "draft" : "published"} />
            <button className="text-gold-800 underline-offset-2 hover:underline">{p.status === "published" ? "Dépublier" : "Publier"}</button>
          </form>
          <form action={enterOrgWorkspace} className="inline">
            <input type="hidden" name="organization_id" value={p.organization_id} />
            <input type="hidden" name="next" value={`/dashboard/quizzes/${p.id}`} />
            <button className="text-evergreen-700 underline-offset-2 hover:underline">Éditeur Quiz</button>
          </form>
        </>
      ),
    };
  });

  return (
    <>
      <PageTitle
        eyebrow="Assessment Authoring · Question Paper Builder"
        title="Question Paper Builder"
        subtitle="Assemble, edit, publish, duplicate and archive examination papers across every organization workspace."
        action={
          <div className="flex flex-wrap items-end gap-2">
            <ButtonLink href="/admin/questions" variant="outline"><Library className="mr-1.5 h-4 w-4" /> Question Bank</ButtonLink>
            <ButtonLink href="/admin/quizzes" variant="outline">Manage quizzes</ButtonLink>
            <form action={enterOrgWorkspace} className="flex items-end gap-2">
              <input type="hidden" name="next" value="/dashboard/paper-builder/new" />
              <Select name="organization_id" className="w-52" aria-label="Organization for new paper">
                {(orgList ?? []).map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
              <Button type="submit" variant="gold">+ New paper</Button>
            </form>
          </div>
        }
      />
      {sp.ok === "duplicated" && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Paper duplicated as a draft.</p>}
      {sp.ok === "status" && <p className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">Paper status updated.</p>}
      {sp.e && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">The requested action could not be completed ({sp.e}).</p>}

      <AdminMetricStrip
        columns={3}
        className="mb-5"
        items={[
          { label: "Papers (matching)", value: total, icon: <FileText className="h-4 w-4" />, tone: "default", href: "/admin/paper-builder" },
          { label: "Published", value: publishedCount ?? 0, icon: <CheckCircle2 className="h-4 w-4" />, tone: "emerald", href: "/admin/paper-builder?status=published" },
          { label: "Drafts", value: draftCount ?? 0, icon: <FileEdit className="h-4 w-4" />, tone: "amber", href: "/admin/paper-builder?status=draft" },
        ]}
      />

      <ModuleCollection
        scope="admin"
        kind="paper"
        rows={items}
        serverSearch
        searchPlaceholder="Rechercher un sujet…"
        filterKey={`${sp.q ?? ""}|${sp.status ?? ""}|${sp.org ?? ""}|${page}`}
        canDelete
        defaultView="cards"
        initialTrash={(trashResult.ok ? trashResult.data.rows : []) as TrashEntry[]}
        filterSlots={
          <form method="get" className="flex flex-wrap items-center gap-2">
            <Select name="status" defaultValue={sp.status ?? ""} aria-label="Filtrer par statut" className="h-9 w-auto min-w-[150px] text-xs">
              <option value="">Tous les statuts</option>
              <option value="published">Publié</option>
              <option value="draft">Brouillon</option>
            </Select>
            <Select name="org" defaultValue={sp.org ?? ""} aria-label="Filtrer par organisation" className="h-9 w-auto min-w-[190px] text-xs">
              <option value="">Toutes les organisations</option>
              {(orgList ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
            <button type="submit" className="h-9 rounded-lg border border-evergreen-900/15 bg-[#f7faf7] px-3 text-xs font-medium hover:bg-stone-100">Filtrer</button>
            <Link href="/admin/paper-builder" className="text-xs font-medium text-evergreen-800 underline underline-offset-2">Réinitialiser</Link>
          </form>
        }
        footer={
          <PageNavigation
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            pathname="/admin/paper-builder"
            query={{ q: sp.q, status: sp.status, org: sp.org }}
            label="papers"
          />
        }
      />
    </>
  );
}
