import { notFound, redirect } from "next/navigation";
import { QuizPreviewClient } from "@/components/QuizPreviewClient";
import { loadQuizPreview } from "@/lib/quizPreview";

export const dynamic = "force-dynamic";
export const metadata = { title: "View quiz" };

export default async function DashboardQuizPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadQuizPreview(id, "dashboard");
  if (!data) {
    const { requireUser, activeOrg } = await import("@/lib/auth");
    const ctx = await requireUser();
    if (!activeOrg(ctx)) redirect("/dashboard");
    notFound();
  }
  return <QuizPreviewClient data={data} backHref="/dashboard/quizzes" />;
}
