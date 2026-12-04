import { DashboardFilterBar, DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { AcademicSubNav } from "@/components/dashboard/InternalNav";
import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadGradebook } from "@/lib/gradebookServer";
import { GradebookTable } from "@/components/academic/GradebookView";
import { Badge, Button, ButtonLink, Field, Select } from "@/components/ui";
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

  const subjectName = view.filters.subjects.find((s) => s.id === sp.subject)?.name;
  const hasFilters = Boolean(sp.class || sp.subject || sp.term || (sp.scope && sp.scope !== "all"));

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Grading & Results · Academic Ledger"
        title={className ? `Gradebook — ${className}` : "Gradebook"}
        description="Unified student mark matrix showing contributing work, record-only assessments, and outstanding entries. Official consolidated marks remain owned by the consolidation engine."
        badge={subjectName ? <Badge tone="green">{subjectName}</Badge> : undefined}
        actions={
          <>
            <ButtonLink href="/dashboard/assessments" variant="outline" className="text-xs">
              Record assessment
            </ButtonLink>
            <ButtonLink href="/dashboard/results" variant="outline" className="text-xs">
              Exam results
            </ButtonLink>
          </>
        }
      />
      <AcademicSubNav active="gradebook" />

      <DashboardFilterBar>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr_1.1fr_auto]">
          <Field label="Class">
            <Select name="class" defaultValue={sp.class ?? ""} className="h-9 py-1 text-xs">
              <option value="">All classes in scope</option>
              {view.filters.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Subject">
            <Select name="subject" defaultValue={sp.subject ?? ""} className="h-9 py-1 text-xs">
              <option value="">All subjects</option>
              {view.filters.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Term">
            <Select name="term" defaultValue={sp.term ?? ""} className="h-9 py-1 text-xs">
              <option value="">All terms</option>
              {view.filters.terms.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Scope">
            <Select name="scope" defaultValue={view.filters.applied.scope} className="h-9 py-1 text-xs">
              {scopes.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" className="h-9 px-4 py-1 text-xs">
              Apply
            </Button>
            {hasFilters && (
              <Link
                href="/dashboard/gradebook"
                className="inline-flex h-9 items-center px-1.5 text-xs font-medium text-evergreen-800 underline underline-offset-2"
              >
                Clear
              </Link>
            )}
          </div>
        </form>
      </DashboardFilterBar>

      <GradebookTable gradebook={view.gradebook} studentHref={(id) => `/dashboard/students/${id}`} />

      <p className="text-xs text-ink-soft">
        Assessments are ordered newest first, up to 200 per view. Filter by class or term to reach older work. Today is{" "}
        {fmtDate(new Date())}.
      </p>
    </div>
  );
}
