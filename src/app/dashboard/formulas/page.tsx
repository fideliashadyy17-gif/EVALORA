import { DashboardMetricStrip, DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { groupLibraryEntries, type FormulaLibraryEntry } from "@/lib/formulaLibrary";
import { Badge, ButtonLink } from "@/components/ui";
import { FormulaLibraryClient } from "@/components/formulas/FormulaLibraryClient";
import { isOperationalRole } from "@/lib/navAccess";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Formula Library" };
export const dynamic = "force-dynamic";

/**
 * Formula Library — the reusable formula sheet source for Mathematics,
 * Physics, Chemistry and every other subject. Teachers organize formulas by
 * subject → topic → chapter here, then attach the exact set they want to an
 * examination from the examination workspace (enable/disable is per exam).
 */
export default async function FormulasPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const sp = await searchParams;
  if (!isOperationalRole(org.role)) redirect("/student");

  const [supabase, canEdit] = await Promise.all([
    createClient(),
    canOperate(ctx, org.id, "exams.edit", "examinations"),
  ]);
  const [{ entitlement }, { data: subjects }, { data: rows }] = await Promise.all([
    getCapabilities(supabase, ctx, org.id),
    supabase.from("subjects").select("id, name").eq("organization_id", org.id).order("name"),
    supabase
      .from("formula_library")
      .select("id, organization_id, subject_id, topic, chapter, title, latex, note, created_by, created_at, updated_at")
      .eq("organization_id", org.id)
      .order("topic")
      .order("chapter")
      .order("title"),
  ]);
  requireModule(entitlement, "examinations", "/dashboard?e=module");

  const entries = (rows ?? []) as FormulaLibraryEntry[];
  const grouped = groupLibraryEntries(entries);
  const subjectIdsUsed = new Set(entries.map((e) => e.subject_id).filter(Boolean)).size;
  const chapterCount = grouped.reduce((acc, g) => acc + g.chapters.length, 0);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Scientific Reference"
        title="Formula Library"
        description="Curate mathematical and scientific formulas by subject, topic, and chapter — then attach exact reference sheets directly to any examination."
        badge={<Badge tone="green">{entries.length} formulas</Badge>}
        actions={
          <ButtonLink href="/dashboard/exams" variant="outline" className="text-xs">
            Attach to examination
          </ButtonLink>
        }
      />
      {sp.ok && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {sp.ok === "deleted" ? "Formula removed from the library." : "Formula saved to the library."}
        </p>
      )}
      {sp.e && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          That formula could not be saved ({sp.e}). Check the topic, title and LaTeX length and try again.
        </p>
      )}

      <DashboardMetricStrip
        items={[
          { label: "Total formulas", value: entries.length, tone: "emerald" },
          { label: "Topics", value: grouped.length },
          { label: "Chapters", value: chapterCount },
          { label: "Subjects covered", value: subjectIdsUsed, hint: `of ${(subjects ?? []).length}` },
        ]}
      />

      <FormulaLibraryClient
        subjects={(subjects ?? []) as { id: string; name: string }[]}
        grouped={grouped}
        canEdit={canEdit}
      />
    </div>
  );
}
