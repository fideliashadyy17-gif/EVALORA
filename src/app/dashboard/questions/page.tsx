import { RichContent } from "@/components/RichContent";
import { PageNavigation } from "@/components/PageNavigation";
import {
  DashboardEmptyState,
  DashboardFilterBar,
  DashboardMetricStrip,
  DashboardPageHeader,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, Input, Select } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { relationCount } from "@/lib/requestUtils";
import { Library } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createCategory, deleteQuestion, setQuestionStatus } from "./actions";
import { ImportCsv } from "./ImportCsv";
import { AssistantPanel } from "@/components/dashboard/AssistantPanel";

export const metadata: Metadata = { title: "Question Bank" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, "green" | "amber" | "gray"> = {
  published: "green",
  pending_review: "amber",
  draft: "gray",
  archived: "gray",
};

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; class?: string; curr?: string; type?: string; e?: string; page?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 20;
  const supabase = await createClient();
  const [{ entitlement }, perms] = await Promise.all([
    getCapabilities(supabase, ctx, org.id),
    canOperateMany(ctx, org.id, {
      canCreate: { permission: "questions.create", module: "question_bank" },
      canEdit: { permission: "questions.edit", module: "question_bank" },
      canDelete: { permission: "questions.delete", module: "question_bank" },
    }),
  ]);
  requireModule(entitlement, "question_bank", "/dashboard?e=module");

  let query = supabase
    .from("questions")
    .select("id, status, type, topic, points, prompt, prompt_doc, difficulty, question_options(count), question_categories(name)", { count: "exact" })
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });
  if (sp.q) query = query.ilike("prompt", `%${sp.q}%`);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.class) query = query.eq("class_id", sp.class);
  if (sp.curr) query = query.eq("curriculum", sp.curr);
  // Type filter. The bank holds 13 authorable types across the platform and the
  // only filter for them was the status dropdown, so "show me the drag-and-drop
  // questions I wrote" meant scrolling the whole list.
  if (sp.type) query = query.eq("type", sp.type);
  // Every read below is independent of the others. Issuing them together
  // removes two serialised Supabase round-trips from the module open path.
  const [
    { data: questions, count: questionTotal },
    { data: classList },
    { data: categories },
    { count: publishedCount },
    { count: reviewCount },
  ] = await Promise.all([
    query.range((page - 1) * pageSize, page * pageSize - 1),
    supabase
      .from("classes")
      .select("id, name")
      .eq("organization_id", org.id)
      .order("grade_order")
      .order("name"),
    supabase.from("question_categories").select("*").eq("organization_id", org.id).order("name"),
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id).eq("status", "published"),
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id).in("status", ["pending_review", "draft"]),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Repository"
        title="Question Bank"
        description="Reusable, math-ready questions for quizzes and examinations. Imported items queue here for review before publication."
        badge={<Badge tone="green">{questionTotal ?? 0} items</Badge>}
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
          { label: "Matching questions", value: questionTotal ?? 0 },
          { label: "Published", value: publishedCount ?? 0, tone: "emerald" },
          {
            label: "Draft & review",
            value: reviewCount ?? 0,
            tone: (reviewCount ?? 0) > 0 ? "gold" : "muted",
          },
          { label: "Categories", value: (categories ?? []).length, tone: "muted" },
        ]}
      />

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
        <div className="min-w-0 space-y-4">
          <DashboardFilterBar>
            <form className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.9fr_0.9fr_1fr_auto]" method="get">
              <Input
                name="q"
                placeholder="Search prompts…"
                defaultValue={sp.q}
                className="h-9 py-1 text-xs"
                aria-label="Search question prompts"
              />
              <Select
                name="status"
                defaultValue={sp.status ?? ""}
                className="h-9 py-1 text-xs"
                aria-label="Filter by question status"
              >
                <option value="">All statuses</option>
                <option value="published">Published</option>
                <option value="pending_review">Pending review</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </Select>
              <Select
                name="class"
                defaultValue={sp.class ?? ""}
                className="h-9 py-1 text-xs"
                aria-label="Filter by class"
              >
                <option value="">All classes</option>
                {(classList ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
              <Select
                name="type"
                defaultValue={sp.type ?? ""}
                className="h-9 py-1 text-xs"
                aria-label="Filter by question type"
              >
                <option value="">All types</option>
                {[
                  ["single_choice", "Single choice"],
                  ["multiple_select", "Multiple select"],
                  ["true_false", "True / false"],
                  ["short_answer", "Short answer"],
                  ["numeric", "Numeric"],
                  ["open_ended", "Open ended (written)"],
                  ["assess_parts", "Assess parts"],
                  ["matching", "Matching"],
                  ["ordering", "Ordering"],
                  ["dragdrop", "Drag and drop"],
                  ["math_workspace", "Maths workspace"],
                  ["poll", "Poll"],
                  ["slide", "Slide"],
                ].map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
              <div className="flex items-center gap-2">
                <Button type="submit" variant="outline" className="h-9 px-3 py-1 text-xs">Filter</Button>
                {(sp.q || sp.status || sp.class || sp.type) && (
                  <Link href="/dashboard/questions" className="text-xs font-medium text-evergreen-800 underline underline-offset-2">
                    Clear
                  </Link>
                )}
              </div>
            </form>
          </DashboardFilterBar>

          {(questions ?? []).length === 0 ? (
            <DashboardEmptyState
              icon={<Library className="h-5 w-5" />}
              title={sp.q || sp.status || sp.class || sp.type ? "No questions match these filters" : "No questions yet"}
              description={
                sp.q || sp.status || sp.class || sp.type
                  ? "Try another search or clear the filters. No question content has been changed."
                  : "Author your first question or import a CSV batch from the side panel."
              }
              action={perms.canCreate ? <ButtonLink href="/dashboard/questions/new">Create a question</ButtonLink> : undefined}
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-evergreen-950/[0.07] bg-[#f8f9f6] px-5 py-2.5 text-xs text-ink-soft">
                <span>Showing {(questions ?? []).length} of {questionTotal ?? 0} items</span>
                <span>Page {page}</span>
              </div>
              <ul className="divide-y divide-evergreen-950/[0.07]">
                {(questions ?? []).map((q) => {
                  const categoryRel = q.question_categories as { name: string } | { name: string }[] | null;
                  const categoryName = Array.isArray(categoryRel) ? categoryRel[0]?.name : categoryRel?.name;
                  const optionCount = relationCount(q.question_options);
                  return (
                    <li key={q.id} className="px-5 py-4 transition-colors hover:bg-[#f7faf8]">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={STATUS_TONE[q.status] ?? "gray"}>{q.status.replace(/_/g, " ")}</Badge>
                            <Badge tone="gray">{q.type.replace(/_/g, " ")}</Badge>
                            {q.topic && <span className="rounded-md bg-evergreen-50 px-2 py-0.5 text-[11px] font-medium text-evergreen-900">{q.topic}</span>}
                            <span className="ml-auto tabular-nums text-xs font-semibold text-evergreen-900 sm:ml-1">
                              {q.points} pt{Number(q.points) !== 1 ? "s" : ""}
                            </span>
                          </div>
                          <div className="mt-2 line-clamp-2 text-[14px] leading-relaxed text-[#062518]">
                            <RichContent doc={(q as { prompt_doc?: import("@/lib/content").RichDoc | null }).prompt_doc ?? null} text={q.prompt} />
                          </div>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-soft">
                            {categoryName && <span>{categoryName}</span>}
                            {optionCount > 0 && <span className="tabular-nums">{optionCount} options</span>}
                            {q.difficulty && <span className="capitalize">Difficulty: {q.difficulty}</span>}
                          </p>
                        </div>
                        {(perms.canEdit || perms.canDelete) && (
                          <div className="flex shrink-0 flex-wrap items-center gap-3 pt-0.5 text-xs font-medium">
                            {perms.canEdit && (
                              <Link href={`/dashboard/questions/${q.id}`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">
                                Edit
                              </Link>
                            )}
                            {perms.canEdit && q.status !== "published" && (
                              <form action={setQuestionStatus}>
                                <input type="hidden" name="id" value={q.id} />
                                <input type="hidden" name="status" value="published" />
                                <button className="text-amber-800 underline-offset-2 hover:underline">Publish</button>
                              </form>
                            )}
                            {perms.canDelete && (
                              <form action={deleteQuestion}>
                                <input type="hidden" name="id" value={q.id} />
                                <button className="text-red-700 underline-offset-2 hover:underline">Delete</button>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          <PageNavigation
            page={page}
            pageSize={pageSize}
            total={questionTotal ?? 0}
            pathname="/dashboard/questions"
            query={{ q: sp.q, status: sp.status, class: sp.class, curr: sp.curr }}
            label="questions"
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
              Write LaTeX anywhere: <code className="rounded bg-white px-1.5 py-0.5 text-[11px] ring-1 ring-evergreen-950/10">$x^2$</code> inline,{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-[11px] ring-1 ring-evergreen-950/10">{"$$\\frac{3}{4}$$"}</code> as a block. It renders identically inside candidate papers.
            </p>
          </Card>
        </aside>
      </div>

      <AssistantPanel title="Question-bank assistant" />
    </div>
  );
}
