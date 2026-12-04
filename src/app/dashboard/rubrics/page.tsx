import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, EmptyState, Field, Input, Select, StatCard, Textarea } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { loadRubrics } from "@/lib/grading";
import { createClient } from "@/lib/supabase/server";
import { CheckCircle2, ClipboardList, ListChecks } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createRubric, duplicateRubric } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Grading rubrics" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, "amber" | "green" | "gray"> = {
  draft: "amber",
  published: "green",
  archived: "gray",
};

export default async function RubricsPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; ok?: string ; curriculum?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const { dateTime: fmtDateTime } = await requestFormatter(org?.id ?? null);
  const sp = await searchParams;
  const canMark = await canOperate(ctx, org.id, "grading.edit", "rubrics");
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "rubrics", "/dashboard?e=module");
  const rubrics = await loadRubrics(supabase, org.id);
  const curriculumFilter = typeof sp.curriculum === "string" && sp.curriculum ? sp.curriculum : "";
  const visibleRubrics = curriculumFilter
    ? rubrics.filter((r) => (r as { curriculum?: string | null }).curriculum === curriculumFilter)
    : rubrics;

  const { data: criteria } = await supabase
    .from("grading_rubric_criteria")
    .select("id, rubric_id")
    .eq("organization_id", org.id);
  const counts = new Map<string, number>();
  for (const c of criteria ?? []) counts.set(c.rubric_id, (counts.get(c.rubric_id) ?? 0) + 1);

  return (
    <>
      <DashboardPageHeader
        title="Grading rubrics"
        description="Mark open-ended answers criterion by criterion. Totals are derived from the criteria, so a rubric can never drift out of step with its own bands."
        actions={<ButtonLink href="/dashboard/exams" variant="outline">Examinations</ButtonLink>}
      />
      {sp.ok && (
        <p role="status" className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Rubric created.
        </p>
      )}
      {sp.e && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {sp.e === "title"
            ? "A rubric needs a title."
            : "The request could not be completed. Check your workspace and permissions."}
        </p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Total rubrics" value={rubrics.length} icon={<ClipboardList className="h-5 w-5" />} />
        <StatCard label="Published rubrics" value={rubrics.filter((r) => r.status === "published").length} icon={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard label="Criteria bands" value={(criteria ?? []).length} icon={<ListChecks className="h-5 w-5" />} />
      </div>

      <div className={canMark ? "grid gap-6 lg:grid-cols-[1.6fr_1fr]" : "space-y-4"}>
        <div>
          <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
            <label className="text-sm font-medium text-evergreen-900">
              Curriculum family
              <Select name="curriculum" defaultValue={curriculumFilter} className="mt-1 block min-w-48">
                <option value="">All families</option>
                <option value="cambridge">Cambridge International</option>
                <option value="british">British Curriculum</option>
                <option value="myp">IB MYP</option>
                <option value="ap">AP</option>
                <option value="beninese">Beninese</option>
                <option value="custom">Custom</option>
              </Select>
            </label>
            <Button type="submit" variant="outline">Apply</Button>
            {curriculumFilter && (
              <Link href="/dashboard/rubrics" className="inline-flex min-h-11 items-center text-sm text-evergreen-800 underline underline-offset-2">
                Clear
              </Link>
            )}
          </form>
          {visibleRubrics.length === 0 ? (
            <EmptyState
              title={curriculumFilter ? "No rubrics in this family" : "No rubrics yet"}
              body="A rubric splits a question into criteria, each with its own maximum. Once attached to an examination, markers score every criterion and the total becomes the mark."
            />
          ) : (
            <div className="space-y-3">
              {visibleRubrics.map((rubric) => (
                <Card key={rubric.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/dashboard/rubrics/${rubric.id}`} className="font-semibold text-evergreen-950 underline-offset-4 hover:underline">
                        {rubric.title}
                      </Link>
                      <Badge tone={STATUS_TONE[rubric.status] ?? "gray"}>{rubric.status}</Badge>
                      {(rubric as { curriculum?: string | null }).curriculum && (
                        <Badge tone="green">{(rubric as { curriculum?: string }).curriculum}</Badge>
                      )}
                      <Badge tone="gold">v{Number((rubric as { version?: number }).version ?? 1)}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">
                      {Number(rubric.total_marks)} marks across {counts.get(rubric.id) ?? 0} criteria
                      {rubric.framework ? ` · ${rubric.framework}` : ""}
                      {(rubric as { grade_label?: string | null }).grade_label ? ` · ${(rubric as { grade_label?: string }).grade_label}` : ""}
                    </p>
                    <p className="text-xs text-ink-soft">Updated {fmtDateTime(rubric.updated_at)}</p>
                  </div>
                  <div className="flex gap-2">
                    <ButtonLink href={`/dashboard/rubrics/${rubric.id}`} variant="outline">
                      Open
                    </ButtonLink>
                    {canMark && (
                      <form action={duplicateRubric}>
                        <input type="hidden" name="id" value={rubric.id} />
                        <Button type="submit" variant="ghost" className="text-xs">Duplicate</Button>
                      </form>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {canMark && (
          <Card className="h-fit p-6">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">New rubric</h2>
            <form action={createRubric} className="mt-3 space-y-3">
              <Field label="Title">
                <Input name="title" required maxLength={200} placeholder="Essay — argument and evidence" />
              </Field>
              <Field label="Framework" hint="Optional, e.g. WAEC, Cambridge, internal 4-band">
                <Input name="framework" maxLength={60} placeholder="WAEC" />
              </Field>
              <Field label="Description">
                <Textarea name="description" rows={3} maxLength={4000} placeholder="What this rubric is for and how markers should apply it." />
              </Field>
              <Button type="submit" className="w-full">Create rubric</Button>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
