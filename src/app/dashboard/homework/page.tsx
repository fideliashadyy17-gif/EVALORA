import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadGradebook } from "@/lib/gradebookServer";
import { buildHomeworkBoard, type HomeworkItem } from "@/lib/gradebook";
import { loadHandinCounts } from "@/lib/homeworkServer";
import { DashboardMetricStrip, DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card, EmptyState } from "@/components/ui";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Homework" };
export const dynamic = "force-dynamic";

const STATE_LABEL: Record<string, string> = {
  not_required: "No submission expected",
  expected: "Expected",
  submitted: "Handed in",
  late: "Handed in late",
  missed: "Missed",
  returned: "Returned",
};

/**
 * The teacher's homework board.
 *
 * Homework is the `homework` assessment category, which already carries a due
 * date and a submission state. This page does not introduce a second homework
 * table: it groups the rows that exist by what needs doing next, and links each
 * one into the assessment register where the marks are actually entered.
 */
export default async function HomeworkPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "exam_results", "/dashboard?e=module");

  const admin = createAdminClient();
  const view = await loadGradebook(admin, ctx, org.id, { scope: "homework" });
  if (!view) redirect("/dashboard?e=forbidden");

  const handins = await loadHandinCounts(
    admin,
    org.id,
    view.gradebook.assessments.map((a) => a.id),
  );

  const items: HomeworkItem[] = view.gradebook.assessments
    .filter((a) => a.dueOn !== null)
    .map((assessment) => {
      const column = view.gradebook.columns.find((c) => c.assessmentId === assessment.id);
      return {
        id: assessment.id,
        title: assessment.title,
        categoryLabel: assessment.categoryLabel,
        className: assessment.className,
        subjectName: assessment.subjectName,
        dueOn: assessment.dueOn as string,
        submissionState: assessment.submissionState,
        daysUntilDue: 0,
        recorded: column?.marked ?? 0,
        expected: (column?.marked ?? 0) + (column?.unmarked ?? 0),
        // Null, not zero, when nobody has recorded a hand-in: the two mean
        // different things and a board that conflates them nags about work the
        // teacher never tracked.
        handins: handins.get(assessment.id)
          ? {
              received: handins.get(assessment.id)!.received,
              outstanding: handins.get(assessment.id)!.outstanding,
              late: handins.get(assessment.id)!.late,
            }
          : null,
      };
    });

  const board = buildHomeworkBoard(items, new Date());
  // Homework recorded without a deadline still exists and must be reachable;
  // dropping it would make the board silently lossy.
  const undated = view.gradebook.assessments.filter((a) => a.dueOn === null);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Academic · Homework"
        title="Homework"
        description="Work with a deadline, grouped by what needs you next. Hand-in status and marks stay synced with your assessment register."
        actions={
          <span className="flex flex-wrap gap-2">
            <ButtonLink href="/dashboard/assessments" variant="gold">
              Record an assessment
            </ButtonLink>
            <ButtonLink href="/dashboard/gradebook" variant="outline">
              Gradebook
            </ButtonLink>
          </span>
        }
      />

      <DashboardMetricStrip
        items={[
          {
            label: "Overdue",
            value: board.totals.overdue,
            hint: "Past deadline",
            tone: board.totals.overdue > 0 ? "danger" : "default",
          },
          {
            label: "Due today or tomorrow",
            value: board.totals.dueSoon,
            hint: "Next 48 hours",
            tone: board.totals.dueSoon > 0 ? "gold" : "default",
          },
          {
            label: "Settled",
            value: board.totals.settled,
            hint: "Returned & complete",
            tone: board.totals.settled > 0 ? "emerald" : "default",
          },
          {
            label: "With a deadline",
            value: board.totals.total,
            hint: undated.length > 0 ? `+ ${undated.length} undated` : "Scheduled tasks",
          },
        ]}
      />

      {board.totals.total === 0 && undated.length === 0 ? (
        <EmptyState
          title="No homework recorded"
          body="Record a homework assessment with a deadline and it appears here, grouped by whether it is overdue, due soon or finished."
        />
      ) : (
        <div className="space-y-4">
          {[
            { key: "overdue", title: "Overdue", tone: "red" as const, items: board.overdue, empty: "Nothing is past its deadline." },
            { key: "dueSoon", title: "Due today or tomorrow", tone: "gold" as const, items: board.dueSoon, empty: "Nothing falls due in the next two days." },
            { key: "settled", title: "Settled", tone: "green" as const, items: board.settled, empty: "Nothing has been returned yet." },
          ].map((group) => (
            <Card key={group.key} className="p-4">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
                {group.title} <Badge tone={group.tone}>{group.items.length}</Badge>
              </h2>
              {group.items.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">{group.empty}</p>
              ) : (
                <ul className="mt-3 divide-y divide-evergreen-900/10">
                  {group.items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/assessments/${item.id}`}
                          className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                        >
                          {item.title}
                        </Link>
                        <p className="text-xs text-ink-soft">
                          due {item.dueOn}
                          {item.className ? ` · ${item.className}` : ""}
                          {item.subjectName ? ` · ${item.subjectName}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="gray">{STATE_LABEL[item.submissionState] ?? item.submissionState}</Badge>
                        {item.handins && (
                          <span
                            className={`text-xs tabular-nums ${
                              item.handins.outstanding > 0 ? "text-amber-800" : "text-ink-soft"
                            }`}
                            title={`${item.handins.received} of ${item.handins.received + item.handins.outstanding} handed in${
                              item.handins.late > 0 ? `, ${item.handins.late} late` : ""
                            }`}
                          >
                            {item.handins.received}/{item.handins.received + item.handins.outstanding} handed in
                            {item.handins.late > 0 ? ` · ${item.handins.late} late` : ""}
                          </span>
                        )}
                        <span className="text-xs tabular-nums text-ink-soft">
                          {item.recorded}/{item.expected} marked
                        </span>
                        <Link
                          href={`/dashboard/assessments/${item.id}`}
                          className="inline-flex min-h-11 items-center text-xs font-medium text-evergreen-800 underline underline-offset-2"
                        >
                          Enter marks
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}

          {undated.length > 0 && (
            <Card className="p-4">
              <h2 className="font-display text-lg font-semibold text-evergreen-950">
                Recorded without a deadline <Badge tone="gray">{undated.length}</Badge>
              </h2>
              <p className="mt-1 text-xs text-ink-soft">
                These are still homework records — they simply never had a hand-in date, so no board can say whether
                they are late.
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {undated.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/dashboard/assessments/${a.id}`}
                      className="text-evergreen-800 underline-offset-2 hover:underline"
                    >
                      {a.title}
                    </Link>{" "}
                    <span className="text-xs text-ink-soft">
                      {a.assessedOn}
                      {a.className ? ` · ${a.className}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
