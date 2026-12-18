import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { describeCoreProvider } from "@/lib/ai/provider";
import { knownPermissions, listAgents } from "@/lib/ai/agents";
import { AdminAiSubNav } from "../AdminAiSubNav";
import { CreateAgentForm } from "./AgentForms";
import { RevokeAgentForm, RotateTokenForm } from "./RevokeAgentForm";
import { TaskRunnerForm } from "./TaskRunnerForm";

export const metadata: Metadata = { title: "AI Agent — platform operations" };
export const dynamic = "force-dynamic";

/**
 * The SaaS AI Agent surface.
 *
 * Two genuine capabilities, the platform twin of the organization workspace's
 * agents page: (1) credentials for external assistants (MCP/REST) scoped to
 * the PLATFORM operations organization and owned by verified super admins, and
 * (2) an in-console task runner that plans a task against the SaaS tool
 * registry, executes the permitted steps and reports the result — under the
 * chosen agent's narrowing when one is selected. Every step is journaled.
 */
export default async function AdminAgentsPage() {
  const ctx = await requireUser();
  if (ctx.profile.platform_role !== "super_admin") {
    return (
      <div className="space-y-4">
        <AdminAiSubNav active="agent" />
        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">Platform super admins only</h2>
          <p className="mt-2 text-sm text-ink-soft">
            The SaaS AI Operations surfaces are available only to platform super admins. This check runs
            server-side — organization members cannot reach platform tools or platform data from here.
          </p>
        </Card>
      </div>
    );
  }

  const admin = createAdminClient();
  const { data: platformOrg } = await admin
    .from("organizations")
    .select("id, name")
    .eq("slug", "evalora-platform")
    .maybeSingle();
  if (!platformOrg) {
    return (
      <div className="space-y-4">
        <AdminAiSubNav active="agent" />
        <Card className="p-6">
          <p className="text-sm text-ink-soft">The platform operations organization was not found.</p>
        </Card>
      </div>
    );
  }
  const org = platformOrg as { id: string; name: string };

  const agents = await listAgents(admin, org.id);
  const provider = describeCoreProvider();

  const { data: recent } = await admin
    .from("ai_executions")
    .select("id, tool_name, status, surface, actor_kind, agent_name, created_at")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(12);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800/70">
            SaaS console · AI Operations
          </p>
          <h1 className="mt-1 font-serif text-2xl text-evergreen-950 sm:text-3xl">AI Agent</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-evergreen-800/80">
            Platform-level agent credentials and task execution for{" "}
            <strong className="font-semibold text-evergreen-950">{org.name}</strong>. A credential works only
            with platform tools — organization tools are refused server-side — and every step is journaled.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={provider.configured ? "gold" : "gray"}>
            {provider.configured ? `Model: ${provider.provider}` : "No model credential"}
          </Badge>
          {/* Parity with the organization agents page: the two surfaces link
              to each other, so nobody has to guess the other one exists. */}
          <Link
            href="/admin/ai"
            className="rounded-xl border border-evergreen-900/25 bg-white px-3.5 py-2 text-xs font-semibold text-evergreen-900 transition hover:bg-evergreen-50"
          >
            Open the assistant
          </Link>
        </div>
      </div>
      <AdminAiSubNav active="agent" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="font-display text-base font-semibold text-evergreen-900">Run a platform task</h2>
            <p className="mt-1 text-xs text-ink-soft">
              Describe a task in plain words. The agent plans it against the SaaS tool registry, executes the
              permitted read steps (multi-step) and reports the result. Sensitive operations always land in the
              approval queue first — nothing changes before a human approves.
            </p>
            <TaskRunnerForm agents={agents.map((a) => ({ id: a.id, name: a.name, status: a.status }))} />
          </Card>

          <Card className="p-4">
            <h2 className="font-display text-base font-semibold text-evergreen-900">Registered credentials</h2>
            {agents.length === 0 ? (
              <p className="mt-2 text-sm text-ink-soft">
                No platform agent has been registered. Until one exists, nothing outside EVALORA can call the
                AI API or the MCP server with platform scope.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-evergreen-900/10">
                {agents.map((agent) => (
                  <li key={agent.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-evergreen-950">
                          {agent.name}{" "}
                          <span className="text-xs font-normal text-ink-soft">({agent.client})</span>
                        </p>
                        <p className="text-xs text-ink-soft">
                          Prefix <span className="font-mono">{agent.tokenPrefix ?? "—"}</span>
                          {agent.tokenLastRotatedAt ? " · rotated" : ""}
                        </p>
                      </div>
                      <Badge
                        tone={
                          agent.status === "approved"
                            ? "green"
                            : agent.status === "revoked"
                              ? "red"
                              : agent.status === "rejected"
                                ? "gray"
                                : "amber"
                        }
                      >
                        {agent.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      Allowed:{" "}
                      {agent.allowedPermissions.length ? (
                        <span className="font-mono">{agent.allowedPermissions.join(", ")}</span>
                      ) : (
                        "everything its owner may do (platform tools only)"
                      )}
                      {agent.deniedPermissions.length > 0 && (
                        <>
                          {" "}
                          · Denied: <span className="font-mono">{agent.deniedPermissions.join(", ")}</span>
                        </>
                      )}
                    </p>
                    {agent.status === "approved" && (
                      <RotateTokenForm agentId={agent.id} agentName={agent.name} client={agent.client} />
                    )}
                    {agent.status !== "revoked" && <RevokeAgentForm agentId={agent.id} agentName={agent.name} />}
                    {agent.revokeReason && (
                      <p className="mt-1 text-xs text-ink-soft">Revoked: {agent.revokeReason}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="font-display text-base font-semibold text-evergreen-900">Recent AI activity</h2>
            {!recent?.length ? (
              <p className="mt-2 text-sm text-ink-soft">No AI call has been made in the platform scope yet.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-xs">
                {recent.map((row) => (
                  <li
                    key={row.id as string}
                    className="flex flex-wrap justify-between gap-2 border-b border-evergreen-900/10 py-1 last:border-0"
                  >
                    <span className="font-mono text-evergreen-800">{row.tool_name as string}</span>
                    <span className="text-ink-soft">
                      {row.actor_kind as string}
                      {row.agent_name ? ` · ${row.agent_name as string}` : ""} · {row.surface as string} ·{" "}
                      {row.status as string}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/admin/ai/activity" className="mt-2 inline-block text-xs font-medium text-evergreen-800 underline">
              Full operation log →
            </Link>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="font-display text-base font-semibold text-evergreen-900">Register a platform agent</h2>
            <p className="mt-1 text-xs text-ink-soft">
              A credential acts as one named platform operator, with platform tools only. Narrow it to the
              least access the task needs.
            </p>
            <CreateAgentForm permissions={knownPermissions().filter((p) => p.startsWith("platform."))} />
          </Card>

          <Card className="p-4">
            <h2 className="font-display text-sm font-semibold text-evergreen-900">How to connect</h2>
            <p className="mt-1 text-xs text-ink-soft">REST:</p>
            <code className="mt-1 block break-all rounded bg-stone-100 px-2 py-1 font-mono text-[11px]">
              GET /api/ai/v1 · POST /api/ai/v1/tools/&lt;name&gt;
            </code>
            <p className="mt-2 text-xs text-ink-soft">MCP (streamable HTTP):</p>
            <code className="mt-1 block break-all rounded bg-stone-100 px-2 py-1 font-mono text-[11px]">
              POST /api/mcp
            </code>
            <p className="mt-2 text-xs text-ink-soft">
              Send <span className="font-mono">Authorization: Bearer &lt;token&gt;</span>.
            </p>
          </Card>

          <Card className="p-4">
            <h2 className="font-display text-sm font-semibold text-evergreen-900">Approval queue</h2>
            <p className="mt-1 text-xs text-ink-soft">
              Sensitive platform operations (like suspending an institution) wait here for a human decision.
            </p>
            <Link href="/admin/ai/approvals" className="mt-2 inline-block text-xs font-medium text-evergreen-800 underline">
              Open AI Approver →
            </Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}
