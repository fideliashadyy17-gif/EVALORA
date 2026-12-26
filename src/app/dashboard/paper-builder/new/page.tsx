import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { ButtonLink } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { getCapabilities } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperBuilder } from "../PaperBuilder";
import { loadPaperBuilderBank } from "@/lib/paperBuilderBank";

export const metadata: Metadata = { title: "New examination paper" };

export default async function NewPaperPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const perms = await canOperateMany(ctx, org.id, {
    create: { permission: "paper_builder.create", module: "paper_builder" },
    createQuestion: { permission: "questions.create", module: "question_bank" },
    publishQuestion: { permission: "questions.publish", module: "question_bank" },
  });
  if (!perms.create) notFound();
  const supabase = await createClient();
  const { capabilities } = await getCapabilities(supabase, ctx, org.id);
  if (!capabilities.question_paper_builder) notFound();

  const [{ data: templates }, { data: gradingSystems }, bankInfo] = await Promise.all([
    supabase
      .from("exam_paper_templates")
      .select("id, name, is_default")
      .eq("organization_id", org.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("grading_systems")
      .select("id, name, curriculum, config")
      .eq("organization_id", org.id)
      .eq("status", "active")
      .order("name"),
    loadPaperBuilderBank(supabase, org.id),
  ]);

  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Paper Builder", href: "/dashboard/paper-builder" },
          { label: "New paper" },
        ]}
        eyebrow="Question Paper Builder · New paper"
        title="New examination paper"
        description="Assemble published questions into an official paper with Section A and Section B, randomization, calculator, and template settings."
        actions={<ButtonLink href="/dashboard/paper-builder" variant="outline">All papers</ButtonLink>}
      />
      <PaperBuilder
        initialBank={bankInfo.initialBank}
        defaultSubjectId={bankInfo.defaultSubjectId}
        canCreateQuestion={perms.createQuestion}
        canPublishQuestion={perms.publishQuestion}
        templates={(templates ?? []).map((t) => ({ id: t.id, name: t.name, is_default: Boolean(t.is_default) }))}
        gradingSystems={(gradingSystems ?? []).map((gs) => ({
          id: gs.id,
          name: gs.name,
          curriculum: gs.curriculum,
          config: (gs.config ?? {}) as Record<string, unknown>,
        }))}
      />
    </>
  );
}
