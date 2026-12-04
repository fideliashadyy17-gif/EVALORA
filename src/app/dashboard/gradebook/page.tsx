import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadGradebook } from "@/lib/gradebookServer";
import { GradebookTable } from "@/components/academic/GradebookView";
import { Select, Button } from "@/components/ui";
import { requestFormatter } from "@/lib/formattingRequest";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Gradebook" };
export const dynamic = "force-dynamic";

/**
 * The organization gradebook.
 *
 * Deliberately a read-only lens over `assessment_contributions` and their
 * scores. It does not store a second result, does not recalculate an official
 * consolidated mark, and does not write anything: the consolidation engine stays
 * the only producer of a consolidated result, and marking stays where it already
 * happens (the examination page and the dedicated grading route).
 */
export default async function GradebookPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string; subject?: string; term?: string; scope?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "exam_results", "/dashboard?e=module");

  const admin = createAdminClient();
  const view = await loadGradebook(admin, ctx, org.id, {
    classId: sp.class,
    subjectId: sp.subject,
    termLabel: sp.term,
    scope: sp.scope === "contributing" || sp.scope === "homework" ? sp.scope : "all",
  });
  if (!view) redirect("/dashboard?e=forbidden");

  const { date: fmtDate } = await requestFormatter(org.id);
  const scopes = [
    { value: "all", label: "Everything recorded" },
    { value: "contributing", label: "Only what counts towards a result" },
    { value: "homework", label: "Homework only" },
  ];
  const className = view.filters.classes.find((c) => c.id === sp.class)?.name;

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title={className ? `Gradebook — ${className}` : "Gradebook"}
        description="Every student's recorded marks in one grid, with what counts towards a result, what is recorded only, and what is still owed. Nothing is written here: the official consolidated result is still produced by the consolidation engine."
      />

      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium text-ink-soft">
          Class
          <Select name="class" defaultValue={sp.class ?? ""} className="mt-1 min-w-44">
            <option value="">All classes in scope</option>
            {view.filters.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-xs font-medium text-ink-soft">
          Subject
          <Select name="subject" defaultValue={sp.subject ?? ""} className="mt-1 min-w-44">
            <option value="">All subjects</option>
            {view.filters.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-xs font-medium text-ink-soft">
          Term
          <Select name="term" defaultValue={sp.term ?? ""} className="mt-1 min-w-40">
            <option value="">All terms</option>
            {view.filters.terms.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-xs font-medium text-ink-soft">
          Show
          <Select name="scope" defaultValue={view.filters.applied.scope} className="mt-1 min-w-56">
            {scopes.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="outline" className="min-h-11">
          Apply
        </Button>
        <Link
          href="/dashboard/gradebook"
          className="inline-flex min-h-11 items-center text-sm font-medium text-evergreen-800 underline underline-offset-2"
        >
          Clear
        </Link>
      </form>

      <GradebookTable gradebook={view.gradebook} studentHref={(id) => `/dashboard/students/${id}`} />

      <p className="text-xs text-ink-soft">
        Assessments are read newest first, up to 200 per view. Filter by class or term to reach older work. Dates
        follow this workspace&apos;s configured format — today is {fmtDate(new Date())}.
      </p>
    </div>
  );
}
