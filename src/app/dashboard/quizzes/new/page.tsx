import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { ButtonLink } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { QuizBuilder } from "../QuizBuilder";

export const metadata: Metadata = { title: "New quiz" };

export default async function NewQuizPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  if (!(await canOperate(ctx, org.id, "quizzes.create", "quizzes"))) redirect("/dashboard/quizzes");
  const supabase = await createClient();
  const { data: bank } = await supabase
    .from("questions")
    .select("id, type, prompt, points, status, topic")
    .eq("organization_id", org.id)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(300);

  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Quizzes", href: "/dashboard/quizzes" },
          { label: "New quiz" },
        ]}
        eyebrow="Assessment Authoring · Quiz Builder"
        title="New quiz"
        description="Assemble published questions into a quiz you can run live or attach to a formal examination."
        actions={<ButtonLink href="/dashboard/quizzes" variant="outline">All quizzes</ButtonLink>}
      />
      <QuizBuilder bank={(bank ?? []).map((q) => ({ ...q, points: Number(q.points) }))} />
    </>
  );
}
