import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { ButtonLink } from "@/components/ui";
import { PaperViewClient } from "@/components/PaperViewClient";
import { loadPaperView } from "@/lib/paperView";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { duplicateDashboardPaperView, saveDashboardPaperView, uploadDashboardPaperImage } from "./actions";

export const metadata: Metadata = { title: "View paper" };
export const dynamic = "force-dynamic";

export default async function DashboardViewPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadPaperView(id, "dashboard");
  if (!data) notFound();
  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Paper Builder", href: "/dashboard/paper-builder" },
          { label: data.title, href: `/dashboard/paper-builder/${id}` },
          { label: "View paper" },
        ]}
        eyebrow="Question Paper Builder · Candidate / printed view"
        title="View paper"
        description={`${data.title} — ${data.header.organizationName} · ${data.questions.length} questions · answers hidden by default.`}
        actions={<ButtonLink href={`/dashboard/paper-builder/${id}`} variant="outline">Classic editor</ButtonLink>}
      />
      <PaperViewClient
        data={data}
        backHref="/dashboard/paper-builder"
        saveEdits={saveDashboardPaperView}
        duplicatePaper={duplicateDashboardPaperView}
        uploadImage={uploadDashboardPaperImage}
      />
    </>
  );
}
