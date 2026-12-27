import { PageTitle } from "@/components/ui";
import { PaperViewClient } from "@/components/PaperViewClient";
import { loadPaperView } from "@/lib/paperView";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { duplicateAdminPaperView, saveAdminPaperView, uploadAdminPaperImage } from "./actions";

export const metadata: Metadata = { title: "View paper · Platform" };
export const dynamic = "force-dynamic";

export default async function AdminViewPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadPaperView(id, "admin");
  if (!data) notFound();
  return (
    <>
      <PageTitle
        eyebrow="Owner Control Center · Question Paper Builder"
        title="View paper"
        subtitle={`${data.title} · ${data.header.organizationName} — ${data.questions.length} questions, answers hidden by default.`}
        action={<a href="/admin/paper-builder" className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">← All papers</a>}
      />
      <PaperViewClient
        data={data}
        backHref="/admin/paper-builder"
        saveEdits={saveAdminPaperView}
        duplicatePaper={duplicateAdminPaperView}
        uploadImage={uploadAdminPaperImage}
      />
    </>
  );
}
