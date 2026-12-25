import { DashboardMetricStrip, DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { AiWorkspaceSubNav } from "@/components/dashboard/InternalNav";
import type { Metadata } from "next";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import { describeAiProviders } from "@/lib/ai/provider";
import { loadOrgGrounding } from "./grounding";
import { AssistantClient } from "./AssistantClient";

export const metadata: Metadata = { title: "AI Assistant" };
export const dynamic = "force-dynamic";
// The assistant's server actions run in this page's function, and one turn
// can author a whole paper from the teacher's files: Arena AI took up to 87 s
// for a single generation in the live runs, and a generator call may retry
// once (90 s per attempt, providerManager.ts). Declare the ceiling here rather
// than inherit an unknown project default.
// Cycle 11: the whole assistant turn — planning, authoring, verification,
// visual QC, storage — must finish inside this server-function lifetime.
// Next.js requires a numeric LITERAL here (a computed expression fails the
// build); test-cycle11 pins it to FUNCTION_MAX_DURATION_MS / 1000 from
// src/lib/ai/executionBudget.ts, the single source both routes mirror.
export const maxDuration = 600;

/**
 * The native assistant.
 *
 * Gated on `ai.use` at the page level as well as inside the action, so a user
 * without the permission never sees a composer that would refuse them. The
 * grounding strip shows the live counts the assistant reads, so a teacher can
 * see whether it is working from real workspace data.
 */
export default async function AiAssistantPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const { entitlement } = await getCapabilities(await createClient(), ctx, org.id);
  requireModule(entitlement, "ai_assistant", "/dashboard?e=module");
  const [canUse, canManageAgents, grounding, quickRights] = await Promise.all([
    canOperate(ctx, org.id, "ai.use"),
    canOperate(ctx, org.id, "ai.manage_agents"),
    loadOrgGrounding(org.id),
    // The welcome screen's quick actions only offer what this user can actually
    // run — a card the assistant would refuse must never be shown.
    Promise.all([
      canOperate(ctx, org.id, "exams.create"),
      canOperate(ctx, org.id, "quizzes.create"),
      canOperate(ctx, org.id, "competitions.create"),
      canOperate(ctx, org.id, "questions.create"),
      canOperate(ctx, org.id, "assessments.edit"),
      canOperate(ctx, org.id, "reports.view"),
      canOperate(ctx, org.id, "students.view"),
      canOperate(ctx, org.id, "dashboard.view"),
    ]).then(([exams, quizzes, competitions, questions, assessments, reports, students, dashboard]) => ({
      exams,
      quizzes,
      competitions,
      questions,
      assessments,
      reports,
      students,
      dashboard,
    })),
  ]);
  const aiProviders = describeAiProviders();

  if (!canUse) {
    return (
      <div className="space-y-6">
        <DashboardPageHeader
          eyebrow="AI Workspace"
          title="AI Assistant"
          description="Permission-scoped institutional intelligence for drafting, review, and academic analysis."
        />
        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-[#062518]">
            The assistant is not enabled for your role
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
            Using the assistant requires the <code className="rounded bg-[#f2f4f0] px-1.5 py-0.5 font-mono text-xs">ai.use</code> permission. An administrator can
            grant it in Role &amp; Access Management. Nothing about your workspace has changed.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="AI Workspace · Grounded Intelligence"
        title="AI Assistant"
        description="Draft examinations, author questions, audit papers, analyse results, or prepare marking schemes — grounded strictly in your institution's data and permissions."
        badge={
          <Badge tone={aiProviders.configured ? "green" : "gray"}>
            {aiProviders.configured ? "Provider ready" : "Not configured"}
          </Badge>
        }
        actions={
          canManageAgents ? (
            <>
              <ButtonLink href="/dashboard/ai/approvals" variant="outline" className="text-xs">
                Approvals
              </ButtonLink>
              <ButtonLink href="/dashboard/ai/agents" variant="outline" className="text-xs">
                Agents &amp; activity
              </ButtonLink>
            </>
          ) : undefined
        }
      />
      <AiWorkspaceSubNav active="assistant" />

      <DashboardMetricStrip
        items={[
          { label: "Grounded classes", value: grounding.classes },
          { label: "Subjects", value: grounding.subjects },
          { label: "Questions", value: grounding.questions, tone: "emerald" },
          { label: "Examinations", value: grounding.examinations },
        ]}
      />

      {grounding.notes.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-300/60 bg-amber-50/75 px-4 py-3 text-xs text-amber-950">
          <strong>Grounding notes:</strong> {grounding.notes.join(" ")}
        </div>
      )}

      <AssistantClient
        canApproveSensitive={canManageAgents}
        modelConfigured={aiProviders.configured}
        providerLabel={aiProviders.configured ? aiProviders.order.join(" → ") : "not configured"}
        userName={ctx.profile.full_name ?? ctx.user.email}
        quickRights={quickRights}
        scopeKey={`${org.id}.${ctx.user.id}`}
      />
    </div>
  );
}
