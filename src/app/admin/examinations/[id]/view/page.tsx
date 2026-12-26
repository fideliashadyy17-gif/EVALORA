import { PageTitle } from "@/components/ui";
import { ExamPreviewClient } from "@/components/ExamPreviewClient";
import { loadExamPreview } from "@/lib/examPreview";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  duplicateExamFromAdminPreview,
  setAdminPreviewClasses,
  setAdminPreviewLockdown,
  setAdminPreviewProctoring,
  setAdminPreviewSchedule,
  setAdminPreviewStatus,
  setAdminPreviewTiming,
} from "./actions";

export const metadata: Metadata = { title: "View exam · Platform" };
export const dynamic = "force-dynamic";

export default async function AdminViewExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadExamPreview(id, "admin");
  if (!data) notFound();
  return (
    <>
      <PageTitle
        eyebrow="Owner Control Center · Examinations"
        title="View exam"
        subtitle={`${data.title} · ${data.organization_name} — exact candidate rendering, answers hidden by default.`}
        action={
          <div className="flex items-center gap-4">
            <a href={`/admin/paper-builder/${data.quiz_id}/view`} className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">View paper</a>
            <a href="/admin/examinations" className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">← All examinations</a>
          </div>
        }
      />
      <ExamPreviewClient
        data={data}
        backHref="/admin/examinations"
        actions={{
          setStatus: setAdminPreviewStatus,
          setLockdown: setAdminPreviewLockdown,
          setProctoring: setAdminPreviewProctoring,
          setSchedule: setAdminPreviewSchedule,
          setTiming: setAdminPreviewTiming,
          setClasses: setAdminPreviewClasses,
          duplicate: duplicateExamFromAdminPreview,
        }}
      />
    </>
  );
}
