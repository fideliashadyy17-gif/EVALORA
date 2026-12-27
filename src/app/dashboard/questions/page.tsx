import {
  DashboardEmptyState,
  DashboardMetricStrip,
  DashboardPageHeader,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, Input } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { browseQuestionBank } from "@/lib/questionBankBrowse";
import { SubjectBankBrowser } from "@/components/bank/SubjectBankBrowser";
import { Library } from "lucide-react";
import type { Metadata } from "next";
import { createCategory } from "./actions";
import { ImportCsv } from "./ImportCsv";
import { AssistantPanel } from "@/components/dashboard/AssistantPanel";

export const metadata: Metadata = { title: "Question Bank" };
export const dynamic = "force-dynamic";

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; class?: string; curr?: string; type?: string; subject?: string; e?: string; page?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const supabase = await createClient();
  const [{ entitlement }, perms] = await Promise.all([
    getCapabilities(supabase, ctx, org.id),
    canOperateMany(ctx, org.id, {
      canCreate: { permission: "questions.create", module: "question_bank" },
      canEdit: { permission: "questions.edit", module: "question_bank" },
      canDelete: { permission: "questions.delete", module: "question_bank" },
      canPublish: { permission: "questions.publish", module: "question_bank" },
    }),
  ]);
  requireModule(entitlement, "question_bank", "/dashboard?e=module");

  const initial = await browseQuestionBank(supabase, {
    scope: "org",
    organizationId: org.id,
    subjectId: sp.subject,
    status: sp.status,
    classId: sp.class,
    type: sp.type,
    q: sp.q,
    page,
    pageSize: 20,
  }).catch((e: unknown) => ({
    error: e instanceof Error ? e.message : "Could not load the question bank.",
  }));
  if ("error" in initial) {
    return (
      <DashboardPageHeader
        eyebrow="Assessment · Repository"
        title="Question Bank"
        description="The question bank could not be loaded. No questions were changed."
      />
    );
  }
  const [{ data: categories }, { count: publishedCount }, { count: reviewCount }] = await Promise.all([
    supabase.from("question_categories").select("*").eq("organization_id", org.id).order("name"),
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id).eq("status", "published"),
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id).in("status", ["pending_review", "draft"]),
  ]);
  const allSubjectsCount = initial.subjects.reduce((sum, s) => sum + s.count, 0);
  const unclassified = initial.subjects.find((s) => s.name === "Non classées");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Repository"
        title="Question Bank"
        description="Browse by subject first, then narrow by class, chapter, type, difficulty, language or search. Every question is reused in quizzes and examinations."
        badge={<Badge tone="green">{allSubjectsCount} items</Badge>}
        actions={
          perms.canCreate ? (
            <>
              <ButtonLink href="/dashboard/questions/templates" variant="outline" className="text-xs">
                Templates
              </ButtonLink>
              <ButtonLink href="/dashboard/questions/new" variant="primary" className="text-xs">
                New question
              </ButtonLink>
            </>
          ) : undefined
        }
      />

      <DashboardMetricStrip
        items={[
          { label: "Matching questions", value: allSubjectsCount },
          { label: "Published", value: publishedCount ?? 0, tone: "emerald" },
          {
            label: "Draft & review",
            value: reviewCount ?? 0,
            tone: (reviewCount ?? 0) > 0 ? "gold" : "muted",
          },
          { label: "Subjects", value: initial.subjects.filter((s) => s.name !== "Non classées").length, tone: "muted" },
        ]}
      />

      {unclassified && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>{unclassified.count} questions sans matière</strong> apparaissent dans « Non classées ». Elles ne sont classées que lorsque le chapitre ou les étiquettes rendent la matière certaine ; le reste est signalé ici sans devinette.
        </p>
      )}
      {sp.e === "not_ready" && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          That question cannot be published yet. Open it and check its answer key, accepted answers, numeric answer, pairs/items or marking criteria.
        </p>
      )}
      {sp.e === "not_found" && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          That question no longer exists.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_290px]">
        <div className="min-w-0">
          <SubjectBankBrowser
            scope="org"
            initial={initial}
            defaultSubjectId={sp.subject ?? ""}
            defaultStatus={sp.status ?? ""}
            pageSize={20}
            mode="explorer"
            permissions={perms}
          />
        </div>

        <aside className="space-y-4">
          {perms.canCreate && <ImportCsv />}
          <Card className="p-5">
            <div className="flex items-center justify-between border-b border-evergreen-950/[0.06] pb-2.5">
              <h2 className="font-display text-[15px] font-semibold text-[#062518]">Categories</h2>
              <span className="tabular-nums text-xs text-ink-soft">{(categories ?? []).length}</span>
            </div>
            {(categories ?? []).length === 0 ? (
              <p className="mt-3 text-xs text-ink-soft">No categories yet.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(categories ?? []).map((c) => (
                  <span
                    key={c.id}
                    className="rounded-lg border border-evergreen-950/[0.09] bg-[#f8f9f6] px-2.5 py-1 text-xs font-medium text-[#062518]"
                  >
                    {c.name}
                  </span>
                ))}
              </div>
            )}
            {perms.canCreate && (
              <form action={createCategory} className="mt-4 flex gap-2">
                <Input name="name" placeholder="New category" required className="h-9 py-1 text-xs" />
                <Button type="submit" variant="outline" className="h-9 px-3 py-1 text-xs">Add</Button>
              </form>
            )}
          </Card>
          <Card className="bg-[#f8f9f6] p-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-ink-soft">LaTeX syntax</h2>
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">
              Write LaTeX anywhere: <code className="rounded bg-white px-1.5 py-0.5 text-[11px] ring-1 ring-evergreen-950/10">$x^2$</code> inline, {" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-[11px] ring-1 ring-evergreen-950/10">{"$$\\frac{3}{4}$$"}</code> as a block. It renders identically inside candidate papers.
            </p>
          </Card>
          {initial.rows.length === 0 && perms.canCreate && (
            <DashboardEmptyState
              icon={<Library className="h-5 w-5" />}
              title="No questions match these filters"
              description="Try another subject or clear the filters."
              action={<ButtonLink href="/dashboard/questions/new">Create a question</ButtonLink>}
            />
          )}
        </aside>
      </div>

      <AssistantPanel title="Question-bank assistant" />
    </div>
  );
}
