import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadGradebook } from "@/lib/gradebookServer";
import { loadClassQueueSummary } from "@/lib/academicMarkingServer";
import { ClassOverview } from "@/components/academic/GradebookView";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { AcademicSubNav } from "@/components/dashboard/InternalNav";
import { ButtonLink, Card, EmptyState } from "@/components/ui";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Academic workspace" };
export const dynamic = "force-dynamic";

/**
 * The teacher's academic workspace, organised by class.
 *
 * This is the path the brief asks for — class → student → assessments → results
 * → feedback — built from loaders and components that already exist rather than
 * a new module beside them. Each class card shows its own gradebook summary, and
 * a class opens its own view.
 */
export default async function AcademicWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "exam_results", "/dashboard?e=module");

  const admin = createAdminClient();
  const view = await loadGradebook(admin, ctx, org.id, { classId: sp.class, scope: "all" });
  if (!view) redirect("/dashboard?e=forbidden");

  const classes = view.filters.classes;
  const selected = classes.find((c) => c.id === sp.class) ?? null;
  // The marking queue is looked up through the same `buildMarkingQueue` the
  // grading route uses, so a class never shows two different counts of what is owed.
  const marking = selected ? (await loadClassQueueSummary(admin, org.id, [selected.id])).get(selected.id) ?? null : null;

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Academic · Classes"
        title={selected ? selected.name : "Academic workspace"}
        description="Your classes, each with its roster, recorded assessments, and marks still owed. Choose a class to inspect students and full records."
        actions={
          <span className="flex flex-wrap gap-2">
            <ButtonLink href="/dashboard/gradebook" variant="outline">
              Gradebook
            </ButtonLink>
            <ButtonLink href="/dashboard/assessments" variant="outline">
              Assessments
            </ButtonLink>
            <ButtonLink href="/dashboard/homework" variant="gold">
              Homework
            </ButtonLink>
          </span>
        }
      />
      <AcademicSubNav active="classes" />

      <nav aria-label="Classes" className="flex flex-wrap gap-2">
        <Link
          href="/dashboard/academic"
          className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-medium ${
            selected ? "border-evergreen-900/20 text-evergreen-800" : "border-evergreen-700 bg-evergreen-700 text-white"
          }`}
        >
          All classes
        </Link>
        {classes.map((klass) => (
          <Link
            key={klass.id}
            href={`/dashboard/academic?class=${klass.id}`}
            aria-current={selected?.id === klass.id ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-medium ${
              selected?.id === klass.id
                ? "border-evergreen-700 bg-evergreen-700 text-white"
                : "border-evergreen-900/20 text-evergreen-800 hover:bg-cream"
            }`}
          >
            {klass.name}
          </Link>
        ))}
      </nav>

      {classes.length > 0 && (
        <Card className="p-4">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Open a class workspace</h2>
          <p className="mt-1 text-xs text-ink-soft">
            One page per class: its roster with marks, its assessments, the marking owed, its examinations, homework
            and attendance.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {classes.map((klass) => (
              <Link
                key={klass.id}
                href={`/dashboard/academic/${klass.id}`}
                className="inline-flex min-h-11 items-center rounded-lg border border-evergreen-900/20 px-3 text-sm font-medium text-evergreen-800 hover:bg-cream"
              >
                {klass.name} →
              </Link>
            ))}
          </div>
        </Card>
      )}

      {classes.length === 0 ? (
        <EmptyState
          title="No classes yet"
          body="Create a class and enrol students, and this workspace organises their assessments, marks and outstanding work by class."
        />
      ) : (
        <ClassOverview
          gradebook={view.gradebook}
          className={selected?.name ?? `All ${classes.length} classes in scope`}
          classHref={(id) => `/dashboard/students/${id}`}
          marking={marking}
        />
      )}

      <Card className="p-4 text-xs text-ink-soft">
        <p className="font-semibold text-evergreen-900">What this page is made of</p>
        <p className="mt-1">
          The same assessments, scores and roster the{" "}
          <Link href="/dashboard/assessments" className="font-medium text-evergreen-800 underline underline-offset-2">
            Assessment Contributions
          </Link>{" "}
          workspace writes, read through the same authorization. Marking still happens in{" "}
          <Link href="/dashboard/results" className="font-medium text-evergreen-800 underline underline-offset-2">
            Results management
          </Link>{" "}
          and on each examination&apos;s grading page — this workspace never introduces a second marking path.
        </p>
      </Card>
    </div>
  );
}
