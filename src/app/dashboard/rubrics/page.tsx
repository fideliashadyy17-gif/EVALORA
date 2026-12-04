import {
  DashboardEmptyState,
  DashboardMetricStrip,
  DashboardPageHeader,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, Field, Input, Textarea } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { loadRubrics } from "@/lib/grading";
import { createClient } from "@/lib/supabase/server";
import { ListChecks } from "lucide-react";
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

  const publishedCount = rubrics.filter((r) => r.status === "published").length;

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Marking Standards"
        title="Grading rubrics"
        description="Mark open-ended answers criterion by criterion. Totals are derived directly from the criteria so bands never drift out of sync."
        badge={<Badge tone="green">{rubrics.length} rubrics</Badge>}
        actions={
          <ButtonLink href="/dashboard/exams" variant="outline" className="text-xs">
            Examinations
          </ButtonLink>
        }
      />
      {sp.ok && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Rubric created.
        </p>
      )}
      {sp.e && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {sp.e === "title"
            ? "A rubric needs a title."
            : "The request could not be completed. Check your workspace and permissions."}
        </p>
      )}

      <DashboardMetricStrip
        items={[
          { label: "Total rubrics", value: rubrics.length },
          { label: "Published rubrics", value: publishedCount, tone: "emerald" },
          { label: "Criteria bands", value: (criteria ?? []).length, tone: "muted" },
        ]}
      />

      <div className={canMark ? "grid gap-6 xl:grid-cols-[1fr_340px]" : "space-y-4"}>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-evergreen-950/[0.08] bg-[#f8f9f6] p-3">
            {[
              ["", "All families"],
              ["myp", "IB MYP"],
              ["cambridge", "Cambridge"],
              ["british", "British"],
              ["ap", "AP"],
              ["beninese", "Beninese"],
              ["custom", "Custom"],
            ].map(([val, label]) => {
              const active = curriculumFilter === val;
              return (
                <Link
                  key={val || "all"}
                  href={val ? `/dashboard/rubrics?curriculum=${val}` : "/dashboard/rubrics"}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#0b2b1e] text-white shadow-sm"
                      : "bg-white text-ink-soft ring-1 ring-evergreen-950/[0.08] hover:text-[#062518]"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>

          {visibleRubrics.length === 0 ? (
            <DashboardEmptyState
              icon={<ListChecks className="h-5 w-5" />}
              title={curriculumFilter ? "No rubrics in this curriculum family" : "No rubrics yet"}
              description="A rubric splits a written question into criteria, each with its own band maximum. Attach it to an examination so markers score criterion by criterion."
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <ul className="divide-y divide-evergreen-950/[0.07]">
                {visibleRubrics.map((rubric) => (
                  <li key={rubric.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[#f7faf8]">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/dashboard/rubrics/${rubric.id}`}
                          className="font-display text-[15.5px] font-semibold text-[#062518] underline-offset-4 hover:text-evergreen-800 hover:underline"
                        >
                          {rubric.title}
                        </Link>
                        <Badge tone={STATUS_TONE[rubric.status] ?? "gray"}>{rubric.status}</Badge>
                        {(rubric as { curriculum?: string | null }).curriculum && (
                          <Badge tone="green">{(rubric as { curriculum?: string }).curriculum}</Badge>
                        )}
                        <span className="rounded bg-[#f2f4f0] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink-soft">
                          v{Number((rubric as { version?: number }).version ?? 1)}
                        </span>
                      </div>
                      <p className="mt-1 tabular-nums text-[13px] text-ink-soft">
                        <strong className="font-semibold text-[#062518]">{Number(rubric.total_marks)}</strong> marks across{" "}
                        <strong className="font-semibold text-[#062518]">{counts.get(rubric.id) ?? 0}</strong> criteria
                        {rubric.framework ? ` · ${rubric.framework}` : ""}
                        {(rubric as { grade_label?: string | null }).grade_label ? ` · ${(rubric as { grade_label?: string }).grade_label}` : ""}
                      </p>
                      <p className="mt-0.5 tabular-nums text-xs text-ink-soft">Updated {fmtDateTime(rubric.updated_at)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <ButtonLink href={`/dashboard/rubrics/${rubric.id}`} variant="outline" className="h-9 px-3 py-1 text-xs">
                        Open rubric
                      </ButtonLink>
                      {canMark && (
                        <form action={duplicateRubric}>
                          <input type="hidden" name="id" value={rubric.id} />
                          <Button type="submit" variant="ghost" className="h-9 px-2.5 py-1 text-xs">Duplicate</Button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {canMark && (
          <Card className="h-fit p-5 sm:p-6 xl:sticky xl:top-20">
            <h2 className="font-display text-[16px] font-semibold text-[#062518]">New rubric</h2>
            <p className="mt-0.5 text-xs text-ink-soft">Define a rubric shell, then add criteria bands inside.</p>
            <form action={createRubric} className="mt-4 space-y-3">
              <Field label="Title">
                <Input name="title" required maxLength={200} placeholder="Essay — argument and evidence" />
              </Field>
              <Field label="Framework" hint="Optional, e.g. IB MYP, Cambridge, AP">
                <Input name="framework" maxLength={60} placeholder="IB MYP" />
              </Field>
              <Field label="Description">
                <Textarea name="description" rows={3} maxLength={4000} placeholder="What this rubric measures and how markers should apply it." />
              </Field>
              <Button type="submit" className="w-full text-xs">Create rubric</Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
