import { PageTitle } from "@/components/ui";
import { QuizPreviewClient } from "@/components/QuizPreviewClient";
import { loadQuizPreview } from "@/lib/quizPreview";
import { loadQuizPreviewManage } from "@/lib/quizPreviewManage";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminPreviewDuplicateQuiz, adminPreviewLaunchLive, adminPreviewSaveSettings } from "./actions";

export const metadata: Metadata = { title: "View quiz · Platform" };
export const dynamic = "force-dynamic";

export default async function AdminQuizPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, manage] = await Promise.all([loadQuizPreview(id, "admin"), loadQuizPreviewManage(id, "admin")]);
  if (!data || !manage) notFound();
  return (
    <>
      <PageTitle
        eyebrow="Owner Control Center · Quizzes"
        title="View quiz"
        subtitle={`${data.title} · ${data.organization_name ?? "Platform"} — ${data.questions.length} questions, answers hidden by default.`}
        action={<a href="/admin/quizzes" className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">← All quizzes</a>}
      />
      <QuizPreviewClient
        data={data}
        manage={manage}
        backHref="/admin/quizzes"
        actions={{
          saveSettings: adminPreviewSaveSettings,
          launchLive: adminPreviewLaunchLive,
          duplicateQuiz: adminPreviewDuplicateQuiz,
        }}
      />
    </>
  );
}
