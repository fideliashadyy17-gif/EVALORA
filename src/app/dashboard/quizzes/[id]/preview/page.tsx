import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { QuizPreviewClient } from "@/components/QuizPreviewClient";
import { loadQuizPreview } from "@/lib/quizPreview";
import { loadQuizPreviewManage } from "@/lib/quizPreviewManage";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { previewDuplicateQuiz, previewLaunchLive, previewSaveSettings } from "./actions";

export const metadata: Metadata = { title: "View quiz" };
export const dynamic = "force-dynamic";

export default async function DashboardQuizPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, manage] = await Promise.all([loadQuizPreview(id, "dashboard"), loadQuizPreviewManage(id, "dashboard")]);
  if (!data || !manage) notFound();
  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Quizzes", href: "/dashboard/quizzes" },
          { label: data.title, href: `/dashboard/quizzes/${id}` },
          { label: "View quiz" },
        ]}
        eyebrow="Quizzes · Candidate preview"
        title="View quiz"
        description={`${data.title} — ${data.questions.length} questions, answers hidden by default.`}
      />
      <QuizPreviewClient
        data={data}
        manage={manage}
        backHref={`/dashboard/quizzes/${id}`}
        actions={{
          saveSettings: previewSaveSettings,
          launchLive: previewLaunchLive,
          duplicateQuiz: previewDuplicateQuiz,
        }}
      />
    </>
  );
}
