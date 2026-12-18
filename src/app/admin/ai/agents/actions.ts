"use server";

/**
 * SaaS AI Operations — server actions (AI Agent, AI Approver).
 *
 * The platform twin of the organization workspace's agents & approvals
 * actions. Every action re-checks the caller is a platform super admin
 * server-side and scopes every row to the platform operations organization
 * (`evalora-platform`) — a school manager's session or a hand-edited parameter
 * reaches none of it. Every decision writes an audit row naming the human.
 */

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/admin";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  AGENT_CLIENTS,
  approveAgent,
  createAgent,
  rejectAgent,
  listAgents,
  revokeAgent,
  rotateAgentToken,
  setAgentNarrowing,
  isKnownPermission,
  type AgentClient,
  type AgentRecord,
} from "@/lib/ai/agents";
import { loadAiSettings } from "@/lib/ai/engine";
import { runInstruction } from "@/lib/ai/planner";
import { subjectScopeGate } from "@/lib/ai/subjectScope";
import { TOOLS } from "@/lib/ai/tools";
import { ToolError, type ActorIdentity } from "@/lib/ai/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AgentActionState {
  ok: boolean;
  message: string;
  /** Present only from `createAgentAction` / rotation: shown once. */
  token?: string;
}

export interface TaskRunState {
  ok: boolean;
  message: string;
  reply?: string;
  executed?: string[];
}

/** Server-side gate: a real rejection with an honest state, not a redirect. */
async function authorizePlatform() {
  const ctx = await requireUser();
  if (ctx.profile.platform_role !== "super_admin") return null;
  const admin = createAdminClient();
  const { data: platformOrg } = await admin
    .from("organizations")
    .select("id, name")
    .eq("slug", "evalora-platform")
    .maybeSingle();
  if (!platformOrg) return null;
  return { ctx, org: platformOrg as { id: string; name: string }, admin };
}

function list(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  return value
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter((item) => item && isKnownPermission(item));
}

export async function createAgentAction(
  _prev: AgentActionState | null,
  formData: FormData,
): Promise<AgentActionState> {
  const auth = await authorizePlatform();
  if (!auth) return { ok: false, message: "Only a platform super admin can manage platform AI agents." };

  const name = String(formData.get("name") ?? "").trim();
  const client = String(formData.get("client") ?? "custom") as AgentClient;
  if (!AGENT_CLIENTS.includes(client)) return { ok: false, message: "Choose a supported client." };
  if (name.length < 2) return { ok: false, message: "Give the agent a name of at least 2 characters." };

  try {
    const created = await createAgent(auth.admin, {
      organizationId: auth.org.id,
      name,
      description: String(formData.get("description") ?? "").slice(0, 2000) || undefined,
      client,
      // Platform credentials are owned by the verified super admin running the
      // console: platform authority comes from `platform_role`, not from an
      // organization membership row (see `ownerIsPlatformOperator`).
      ownerId: auth.ctx.user.id,
      allowedPermissions: list(formData.get("allowed_permissions")),
      deniedPermissions: list(formData.get("denied_permissions")),
      rateLimitPerMinute: Number(formData.get("rate_limit_per_minute") ?? 60),
      dailyCallLimit: Number(formData.get("daily_call_limit") ?? 2000),
      autoApprove: true,
      createdBy: auth.ctx.user.id,
      ownerIsPlatformOperator: true,
    });
    await audit(auth.ctx, "ai.agent.create", "ai_agent", created.agent.id, auth.org.id, {
      name: created.agent.name,
      client,
      status: created.agent.status,
      allowed: created.agent.allowedPermissions,
      denied: created.agent.deniedPermissions,
    });
    revalidatePath("/admin/ai/agents");
    return {
      ok: true,
      message: `Created "${created.agent.name}". Copy the token now — it is shown once and cannot be retrieved again.`,
      token: created.token,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "The agent could not be created." };
  }
}

export async function approveAgentAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatform();
  const agentId = String(formData.get("agent_id") ?? "");
  if (!auth || !UUID.test(agentId)) return;
  try {
    await approveAgent(auth.admin, agentId, auth.org.id, auth.ctx.user.id);
    await audit(auth.ctx, "ai.agent.approve", "ai_agent", agentId, auth.org.id, {});
  } catch {
    /* the page re-reads the row, so a stale click shows the real state */
  }
  revalidatePath("/admin/ai/agents");
}

export async function rejectAgentAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatform();
  const agentId = String(formData.get("agent_id") ?? "");
  if (!auth || !UUID.test(agentId)) return;
  try {
    await rejectAgent(auth.admin, agentId, auth.org.id, auth.ctx.user.id);
    await audit(auth.ctx, "ai.agent.reject", "ai_agent", agentId, auth.org.id, {});
  } catch {
    /* idem */
  }
  revalidatePath("/admin/ai/agents");
}

export async function revokeAgentAction(
  _prev: AgentActionState | null,
  formData: FormData,
): Promise<AgentActionState> {
  const auth = await authorizePlatform();
  if (!auth) return { ok: false, message: "Only a platform super admin can manage platform AI agents." };
  const agentId = String(formData.get("agent_id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  if (!UUID.test(agentId)) return { ok: false, message: "That agent could not be identified." };
  if (reason.length < 4) return { ok: false, message: "Give a reason for the revocation." };

  try {
    await revokeAgent(auth.admin, agentId, auth.org.id, reason, auth.ctx.user.id);
    await audit(auth.ctx, "ai.agent.revoke", "ai_agent", agentId, auth.org.id, { reason });
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof ToolError ? error.message : "The agent could not be revoked. Nothing was changed.",
    };
  }
  revalidatePath("/admin/ai/agents");
  return {
    ok: true,
    message: "Revoked. That credential can no longer authenticate, and the reason was written to the audit trail.",
  };
}

export async function rotateTokenAction(
  _prev: AgentActionState | null,
  formData: FormData,
): Promise<AgentActionState> {
  const auth = await authorizePlatform();
  if (!auth) return { ok: false, message: "Only a platform super admin can manage platform AI agents." };
  const agentId = String(formData.get("agent_id") ?? "");
  const client = String(formData.get("client") ?? "custom") as AgentClient;
  if (!UUID.test(agentId)) return { ok: false, message: "That agent could not be identified." };
  if (!AGENT_CLIENTS.includes(client)) return { ok: false, message: "Choose a supported client." };

  try {
    const rotated = await rotateAgentToken(auth.admin, agentId, auth.org.id, client, auth.ctx.user.id);
    await audit(auth.ctx, "ai.agent.rotate", "ai_agent", agentId, auth.org.id, {});
    revalidatePath("/admin/ai/agents");
    return { ok: true, message: "Rotated. The previous token no longer works.", token: rotated.token };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof ToolError
          ? error.message
          : "The credential could not be rotated. The previous token is still active.",
    };
  }
}

export async function narrowAgentAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatform();
  const agentId = String(formData.get("agent_id") ?? "");
  if (!auth || !UUID.test(agentId)) return;
  try {
    await setAgentNarrowing(auth.admin, agentId, auth.org.id, {
      allowedPermissions: list(formData.get("allowed_permissions")),
      deniedPermissions: list(formData.get("denied_permissions")),
    });
    await audit(auth.ctx, "ai.agent.narrow", "ai_agent", agentId, auth.org.id, {});
  } catch {
    /* idem */
  }
  revalidatePath("/admin/ai/agents");
}

export async function decideApprovalAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatform();
  const approvalId = String(formData.get("approval_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 2000);
  if (!auth || !UUID.test(approvalId) || !["approved", "rejected"].includes(decision)) return;

  // Scoped to the platform organization so an id from a school workspace
  // simply matches nothing.
  const { data } = await auth.admin
    .from("ai_approvals")
    .select("id, status, tool_name, payload_summary")
    .eq("id", approvalId)
    .eq("organization_id", auth.org.id)
    .maybeSingle();
  if (!data || data.status !== "pending") {
    revalidatePath("/admin/ai/approvals");
    return;
  }
  const { error } = await auth.admin
    .from("ai_approvals")
    .update({
      status: decision,
      decided_by: auth.ctx.user.id,
      decided_at: new Date().toISOString(),
      decision_note: note || null,
    })
    .eq("id", approvalId)
    .eq("organization_id", auth.org.id)
    .eq("status", "pending");
  if (!error) {
    await audit(auth.ctx, `ai.approval.${decision}`, "ai_approval", approvalId, auth.org.id, {
      tool: data.tool_name as string,
    });
  }
  revalidatePath("/admin/ai/approvals");
}

/**
 * AI Agent task runner: understands a task, PLANS it against the SaaS tool
 * registry, executes the permitted steps (multi-step) and reports the result.
 * When an agent credential is selected, the run is narrowed to that agent's
 * permissions and journaled under its name — the same authority chain the
 * external API/MCP path enforces.
 */
export async function runPlatformTaskAction(
  _prev: TaskRunState | null,
  formData: FormData,
): Promise<TaskRunState> {
  const auth = await authorizePlatform();
  if (!auth) return { ok: false, message: "Only a platform super admin can run platform agent tasks." };
  const task = String(formData.get("task") ?? "").trim().slice(0, 4000);
  if (task.length < 3) return { ok: false, message: "Describe the task first." };

  let actor: ActorIdentity = {
    kind: "human",
    userId: auth.ctx.user.id,
    userEmail: auth.ctx.user.email,
    isPlatformSuperAdmin: true,
  };
  const agentId = String(formData.get("agent_id") ?? "");
  if (agentId && UUID.test(agentId)) {
    const agents = await listAgents(auth.admin, auth.org.id);
    const agent: AgentRecord | undefined = agents.find((a) => a.id === agentId);
    if (!agent || agent.status !== "approved") {
      return { ok: false, message: "Choose an approved platform agent credential (or none for your own identity)." };
    }
    actor = {
      kind: "agent",
      userId: auth.ctx.user.id,
      userEmail: auth.ctx.user.email,
      isPlatformSuperAdmin: true,
      agentId: agent.id,
      agentName: agent.name,
      allowedPermissions: agent.allowedPermissions,
      deniedPermissions: agent.deniedPermissions,
    };
  }

  const supabase = await createClient();
  const settings = await loadAiSettings(auth.admin, auth.org.id);
  try {
    const run = await runInstruction(task, {
      admin: auth.admin,
      supabase,
      actor,
      scope: {
        surface: "native",
        organizationId: auth.org.id,
        context: "saas",
        requestId: crypto.randomUUID(),
      },
      settings,
      hasPermission: (permission: string) =>
        Promise.resolve(permission === "platform.view" || permission === "platform.manage"),
      subjectScope: subjectScopeGate(auth.admin, auth.org.id, auth.ctx.user.id),
      context:
        "You are in the SaaS Super Admin console of Evalora. You help with platform operations: registered institutions, subscriptions, plans, global usage, statistics and operational issues. Every fact must come from the platform tools' results, never from guesses. This console never touches organization content (classes, questions, examinations).",
      catalog: { classes: [], subjects: [] },
      // Declared explicitly, like the console assistant (runSaaSAssistant in
      // dashboard/ai/actions.ts): left undefined, the provider manager assumes
      // student data and refuses Arena AI unless an operator has attested it
      // for student data, so every task fell back to the deterministic router.
      // A task carries the super admin's own words, the static console context
      // above and an empty catalog — no student record.
      containsStudentData: false,
      execute: true,
    });
    const executed = run.outcomes.map((outcome) => {
      const title = TOOLS.find((t) => t.name === outcome.tool)?.title ?? outcome.tool;
      return `${outcome.ok ? "✓" : "✗"} ${title}: ${outcome.summary ?? outcome.detail ?? outcome.code ?? ""}`;
    });
    const reply =
      run.plan.refusal ??
      run.outcomes.map((o) => (o.ok ? o.summary : o.detail) ?? "").filter(Boolean).join("\n\n") ??
      "";
    await audit(auth.ctx, "ai.agent.task", "ai_agent", agentId || "self", auth.org.id, {
      task: task.slice(0, 200),
      steps: run.plan.steps.map((s) => s.tool),
    });
    revalidatePath("/admin/ai/agents");
    return {
      ok: true,
      message: `Planned ${run.plan.steps.length} step(s) (${run.plan.strategy}).`,
      reply: reply || "Done.",
      executed,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof ToolError ? error.message : "The task could not be run. Nothing was changed.",
    };
  }
}
