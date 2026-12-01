import type { createAdminClient } from "@/lib/supabase/server";
import type { HandinState } from "@/lib/assessmentHandins";

type AdminClient = ReturnType<typeof createAdminClient>;

export interface HandinCount {
  received: number;
  outstanding: number;
  late: number;
  returned: number;
  total: number;
}

/**
 * Hand-in counts per assessment, in one query for a whole page.
 *
 * The homework board needs to say "12 of 18 handed in, 3 late" without a query
 * per row. Counting is done here from the stored states rather than from the
 * assessment-level column, because that column is a single summary and cannot
 * tell a teacher which child is still owed.
 *
 * A reception state is decided by exactly the rule the pure module uses, so the
 * board and the assessment page can never disagree about what "received" means.
 */
export async function loadHandinCounts(
  admin: AdminClient,
  organizationId: string,
  contributionIds: readonly string[],
): Promise<Map<string, HandinCount>> {
  const counts = new Map<string, HandinCount>();
  if (contributionIds.length === 0) return counts;

  const receivedStates: HandinState[] = ["submitted", "late", "returned"];

  for (let i = 0; i < contributionIds.length; i += 200) {
    const chunk = contributionIds.slice(i, i + 200);
    const { data } = await admin
      .from("assessment_handins")
      .select("contribution_id, state")
      .eq("organization_id", organizationId)
      .in("contribution_id", chunk)
      .limit(5000);

    for (const row of data ?? []) {
      const id = String(row.contribution_id);
      const state = String(row.state) as HandinState;
      const current =
        counts.get(id) ?? { received: 0, outstanding: 0, late: 0, returned: 0, total: 0 };
      current.total += 1;
      if (receivedStates.includes(state)) current.received += 1;
      else current.outstanding += 1;
      if (state === "late") current.late += 1;
      if (state === "returned") current.returned += 1;
      counts.set(id, current);
    }
  }

  return counts;
}
