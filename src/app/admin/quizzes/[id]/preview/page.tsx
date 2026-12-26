import { notFound } from "next/navigation";
import { QuizPreviewClient } from "@/components/QuizPreviewClient";
import { loadQuizPreview } from "@/lib/quizPreview";

export const dynamic = "force-dynamic";
export const metadata = { title: "View quiz" };

export default async function AdminQuizPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadQuizPreview(id, "admin", { phaseLabel: "Super Admin review" });
  if (!data) {
    const { requireSuperAdmin } = await import("@/lib/auth");
    await requireSuperAdmin();
    notFound();
  }
  return <QuizPreviewClient data={data} backHref="/admin/quizzes/assignments" />;
}
