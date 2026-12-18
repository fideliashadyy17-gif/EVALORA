/**
 * The decide step behind the chat's "Approve and run for real" button.
 *
 * Mirrors `decideApprovalAction` on the Agents & approvals pages exactly —
 * same table, same `pending → approved` transition guarded by organization
 * scope and the `status = pending` filter, same `ai.approval.approved` audit
 * event — minus the FormData and revalidatePath plumbing, so both chat
 * surfaces (organization workspace, SaaS console) can call it and a unit
 * suite can drive it with a fake client.
 *
 * AUTHORITY IS NOT HERE ON PURPOSE: the caller must already have checked
 * who is asking (`ai.manage_agents` for an organization, `super_admin` for
 * the platform). This function only performs the state transition it is
 * given; it never decides WHETHER the caller may decide.
 *
 * Idempotent by design: an approval that is already `approved` returns ok —
 * a retry after a dropped response must not fail the second click.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type DecideOutcome = { ok: true } | { ok: false; message: string };

export async function decideApprovalForAssistant(
  admin: SupabaseClient,
  opts: {
    approvalId: string;
    organizationId: string;
    decidedBy: string;
    /** Recorded as the decision note, so the Approver page shows where it came from. */
    note: string;
    /** Injected so the caller owns its own audit context (user, org, entity). */
    audit: (toolName: string) => Promise<void>;
  },
): Promise<DecideOutcome> {
  // Scoped by organization so an id from another tenant simply matches nothing.
  const { data } = await admin
    .from("ai_approvals")
    .select("id, status, tool_name")
    .eq("id", opts.approvalId)
    .eq("organization_id", opts.organizationId)
    .maybeSingle();
  if (!data) return { ok: false, message: "That approval does not exist for this workspace." };
  if (data.status === "approved") return { ok: true };
  if (data.status !== "pending") {
    return { ok: false, message: `That approval is ${data.status}. Review it in Agents & approvals.` };
  }
  const { error } = await admin
    .from("ai_approvals")
    .update({
      status: "approved",
      decided_by: opts.decidedBy,
      decided_at: new Date().toISOString(),
      decision_note: opts.note,
    })
    .eq("id", opts.approvalId)
    .eq("organization_id", opts.organizationId)
    .eq("status", "pending");
  if (error) return { ok: false, message: "The approval could not be recorded, so nothing was executed." };
  await opts.audit(String(data.tool_name ?? ""));
  return { ok: true };
}
