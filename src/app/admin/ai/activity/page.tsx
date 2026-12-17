import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { AdminAiSubNav } from "../AdminAiSubNav";

export const metadata: Metadata = { title: "AI Operation Log — platform operations" };
export const dynamic = "force-dynamic";

/**
 * The platform AI operation journal (AI Operation Log).
 *
 * What the AI core actually did in the platform scope: every tool execution,
 * its status, its risk class, who or which agent ran it and any error — read
 * straight from `ai_executions`, the same journal the organization workspace
 * shows for its own scope. Platform rows only: an organization's operations
 * stay in its own workspace.
 */
export default async function AdminAiActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ tool?: string; status?: string }>;
}) {
  const ctx = await requireUser();
  if (ctx.profile.platform_role !== "super_admin") {
    return (
      <div className="space-y-4">
        <AdminAiSubNav active="activity" />
        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">Platform super admins only</h2>
          <p className="mt-2 text-sm text-ink-soft">The operation log is readable by platform super admins only.</p>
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
        <AdminAiSubNav active="activity" />
        <Card className="p-6">
          <p className="text-sm text-ink-soft">The platform operations organization was not found.</p>
        </Card>
      </div>
    );
  }

  const sp = await searchParams;
  let query = admin
    .from("ai_executions")
    .select(
      "id, tool_name, risk, status, surface, actor_kind, agent_name, actor_email, error_code, error_message, latency_ms, created_at, arguments_summary",
      { count: "exact" },
    )
    .eq("organization_id", (platformOrg as { id: string }).id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (sp.tool) query = query.eq("tool_name", sp.tool);
  if (sp.status) query = query.eq("status", sp.status);
  const { data, error } = await query;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800/70">
          SaaS console · AI Operations · Audit Journal
        </p>
        <h1 className="mt-1 font-serif text-2xl text-evergreen-950 sm:text-3xl">AI Operation Log</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-evergreen-800/80">
          Every AI operation in the platform scope, journaled: what ran, with which risk class, by whom or by
          which agent, and what happened. Organization workspaces keep their own journals.
        </p>
      </div>
      <AdminAiSubNav active="activity" />

      {error ? (
        <Card className="p-6">
          <p className="text-sm text-ink-soft">
            The journal could not be read ({error.message}). Nothing is shown rather than an incomplete picture
            presented as complete.
          </p>
        </Card>
      ) : (data ?? []).length === 0 ? (
        <Card className="p-6">
          <p className="text-sm text-ink-soft">No AI operation has been journaled in the platform scope yet.</p>
        </Card>
      ) : (
        <Card className="p-4">
          <ul className="divide-y divide-evergreen-900/10">
            {(data ?? []).map((row) => {
              const r = row as unknown as {
                id: string;
                tool_name: string;
                risk: string;
                status: string;
                surface: string;
                actor_kind: string;
                agent_name: string | null;
                actor_email: string | null;
                error_code: string | null;
                error_message: string | null;
                latency_ms: number | null;
                created_at: string;
                arguments_summary: Record<string, unknown> | null;
              };
              return (
                <li key={r.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-evergreen-950">
                      <span className="font-mono">{r.tool_name}</span>{" "}
                      <span className="text-xs font-normal text-ink-soft">
                        · {r.surface} · {r.actor_kind}
                        {r.agent_name ? ` · ${r.agent_name}` : ""}
                        {r.actor_email ? ` · ${r.actor_email}` : ""}
                      </span>
                    </p>
                    <div className="flex items-center gap-2">
                      <Badge tone={r.risk === "sensitive" ? "amber" : "gray"}>{r.risk}</Badge>
                      <Badge
                        tone={
                          r.status === "succeeded"
                            ? "green"
                            : r.status === "awaiting_approval"
                              ? "amber"
                              : r.status === "failed"
                                ? "red"
                                : "gray"
                        }
                      >
                        {r.status}
                      </Badge>
                      <span className="text-xs text-ink-soft">
                        {r.created_at.slice(0, 16).replace("T", " ")}
                        {r.latency_ms != null ? ` · ${r.latency_ms}ms` : ""}
                      </span>
                    </div>
                  </div>
                  {r.arguments_summary && (
                    <p className="mt-1 text-xs text-ink-soft">
                      {Object.entries(r.arguments_summary)
                        .map(([k, v]) => `${k}=${String(v)}`)
                        .join(", ")
                        .slice(0, 240)}
                    </p>
                  )}
                  {r.error_message && (
                    <p className="mt-1 text-xs text-red-700">
                      {r.error_code ? `${r.error_code}: ` : ""}
                      {r.error_message}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
