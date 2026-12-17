import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { AdminAiSubNav } from "../AdminAiSubNav";
import { decideApprovalAction } from "../agents/actions";

export const metadata: Metadata = { title: "AI Approver — platform operations" };
export const dynamic = "force-dynamic";

interface ApprovalRow {
  id: string;
  tool_name: string;
  target_kind: string | null;
  target_id: string | null;
  requested_by_label: string | null;
  surface: string;
  payload_summary: string;
  status: string;
  created_at: string;
  expires_at: string | null;
  decided_at: string | null;
  decision_note: string | null;
  agent_id: string | null;
}

/**
 * The platform approval queue (AI Approver).
 *
 * An approval authorises exactly ONE execution of one sensitive platform
 * operation. The decision is server-side, scoped to the platform organization,
 * and audited. Nothing executes before this queue says yes — and a rejected or
 * expired approval cannot be claimed.
 */
export default async function AdminApprovalsPage() {
  const ctx = await requireUser();
  if (ctx.profile.platform_role !== "super_admin") {
    return (
      <div className="space-y-4">
        <AdminAiSubNav active="approvals" />
        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">Platform super admins only</h2>
          <p className="mt-2 text-sm text-ink-soft">
            The approval queue is decided by platform super admins only. This check runs server-side.
          </p>
        </Card>
      </div>
    );
  }

  const admin = createAdminClient();
  const { data: platformOrg } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", "evalora-platform")
    .maybeSingle();
  if (!platformOrg) {
    return (
      <div className="space-y-4">
        <AdminAiSubNav active="approvals" />
        <Card className="p-6">
          <p className="text-sm text-ink-soft">The platform operations organization was not found.</p>
        </Card>
      </div>
    );
  }

  const { data, error } = await admin
    .from("ai_approvals")
    .select(
      "id, tool_name, target_kind, target_id, requested_by_label, surface, payload_summary, status, created_at, expires_at, decided_at, decision_note, agent_id",
    )
    .eq("organization_id", (platformOrg as { id: string }).id)
    .order("created_at", { ascending: false })
    .limit(50);

  const rows = (data ?? []) as unknown as ApprovalRow[];
  const pending = rows.filter((r) => r.status === "pending");

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800/70">
          SaaS console · AI Operations
        </p>
        <h1 className="mt-1 font-serif text-2xl text-evergreen-950 sm:text-3xl">AI Approver</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-evergreen-800/80">
          Sensitive platform operations wait here for a human decision. An approval authorises exactly one
          execution — approving is a second pair of eyes, not a standing permission.
        </p>
      </div>
      <AdminAiSubNav active="approvals" />

      {error ? (
        <Card className="p-6">
          <p className="text-sm text-ink-soft">
            The approval queue could not be read ({error.message}). Nothing is shown rather than an incomplete
            picture presented as complete.
          </p>
        </Card>
      ) : rows.length === 0 ? (
        <Card className="p-6">
          <p className="text-sm text-ink-soft">
            No platform operation has requested approval yet. When a sensitive operation runs (for example
            suspending an institution), it appears here before anything changes.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-ink-soft">
            {pending.length} pending · {rows.length} recent
          </p>
          {rows.map((row) => (
            <Card key={row.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-evergreen-950">
                    {row.tool_name}{" "}
                    <span className="text-xs font-normal text-ink-soft">
                      · {row.surface}
                      {row.agent_id ? " · agent" : ""}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    Requested by {row.requested_by_label ?? "—"} · {row.created_at.slice(0, 16).replace("T", " ")}
                  </p>
                  <p className="mt-1 max-w-2xl text-xs text-evergreen-800">{row.payload_summary}</p>
                </div>
                <Badge
                  tone={
                    row.status === "approved" ? "green" : row.status === "rejected" ? "red" : row.status === "pending" ? "amber" : "gray"
                  }
                >
                  {row.status}
                </Badge>
              </div>
              {row.status === "pending" ? (
                <form action={decideApprovalAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="approval_id" value={row.id} />
                  <div>
                    <label className="block text-xs font-semibold text-evergreen-900" htmlFor={`note-${row.id}`}>
                      Decision note (optional)
                    </label>
                    <input
                      id={`note-${row.id}`}
                      name="note"
                      maxLength={2000}
                      className="mt-1 rounded-xl border border-evergreen-900/20 bg-white px-3 py-1.5 text-xs text-evergreen-950"
                      placeholder="Why this decision"
                    />
                  </div>
                  <button
                    type="submit"
                    name="decision"
                    value="approved"
                    className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Approve (one execution)
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="rejected"
                    className="rounded-xl border border-red-700/40 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Reject
                  </button>
                </form>
              ) : (
                row.decided_at && (
                  <p className="mt-2 text-xs text-ink-soft">
                    Decided {row.decided_at.slice(0, 16).replace("T", " ")}
                    {row.decision_note ? ` · ${row.decision_note}` : ""}
                  </p>
                )
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
