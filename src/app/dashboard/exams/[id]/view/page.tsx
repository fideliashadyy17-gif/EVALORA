import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { ButtonLink } from "@/components/ui";
import { ExamPreviewClient } from "@/components/ExamPreviewClient";
import { loadExamPreview } from "@/lib/examPreview";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  setExamClassesAction,
  setExamLockdownAction,
  setExamProctoringAction,
  setExamStatusAction,
  setPreviewSchedule,
  setPreviewTiming,
  duplicateExamFromPreview,
} from "./actions";

export const metadata: Metadata = { title: "View exam" };
export const dynamic = "force-dynamic";

export default async function DashboardViewExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadExamPreview(id, "dashboard");
  if (!data) notFound();
  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Examinations", href: "/dashboard/exams" },
          { label: data.title, href: `/dashboard/exams/${id}` },
          { label: "View exam" },
        ]}
        eyebrow="Examinations · Candidate preview"
        title="View exam"
        description={`${data.title} — exact candidate rendering, answers hidden by default.`}
        actions={<ButtonLink href={`/dashboard/paper-builder/${data.quiz_id}/view`} variant="outline">View paper</ButtonLink>}
      />
      <ExamPreviewClient
        data={data}
        backHref={`/dashboard/exams/${id}`}
        actions={{
          setStatus: setExamStatusAction,
          setLockdown: setExamLockdownAction,
          setProctoring: setExamProctoringAction,
          setSchedule: setPreviewSchedule,
          setTiming: setPreviewTiming,
          setClasses: setExamClassesAction,
          duplicate: duplicateExamFromPreview,
        }}
      />
    </>
  );
}
