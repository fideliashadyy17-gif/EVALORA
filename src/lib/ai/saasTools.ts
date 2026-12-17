/**
 * SaaS Super Admin assistant tools — read-only platform operations.
 *
 * The Super Admin assistant speaks about the PLATFORM: institutions,
 * subscriptions, plans, global usage and operational issues. Every function
 * here reads through the same admin client the SaaS console pages use, and
 * every handler re-verifies that the caller is a platform super admin inside
 * the SaaS context — the request parameters can never smuggle these tools
 * into an organization conversation.
 *
 * Deliberately read-only: this mission never writes production data. Platform
 * WRITE operations (grant subscription, suspend organization) already live in
 * the SaaS console behind human actions and approvals; wiring them to the
 * assistant is future work, not a quiet side effect here.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  emptySchema,
  int,
  str,
  type ActorIdentity,
  type CallScope,
  type ToolDefinition,
  type ToolResult,
} from "./types";

const DAY = 24 * 60 * 60 * 1000;

/**
 * The slice of the tool runtime these handlers use. Declared locally (not
 * imported from ./handlers) so the tool registry stays free of the handler
 * module's service graph — the engine passes its full runtime, which carries
 * these fields and more.
 */
export interface SaasToolRuntime {
  admin: SupabaseClient;
  actor: ActorIdentity;
  scope: CallScope;
}

/** Defense in depth: every SaaS handler re-checks who is asking. */
function superAdminOnly(r: SaasToolRuntime): ToolResult | null {
  if (r.scope.context === "saas" && r.actor.isPlatformSuperAdmin) return null;
  return {
    ok: false,
    data: {},
    summary: "This operation is available only to a platform super admin in the SaaS console.",
    error: { code: "permission_denied", message: "Not a platform super admin request." },
  };
}

const pickLimit = (v: unknown): number => Math.min(Math.max(Number(v) || 20, 1), 50);

/* ── Tool definitions (shared catalogue, SaaS context) ────────────────── */

export const SAAS_TOOLS: ToolDefinition[] = [
  {
    name: "list_institutions",
    title: "List registered institutions",
    description:
      "List organizations registered on the platform with their type, status, plan and subscription status. Optionally filter by status (active, suspended) or search by name.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({
      status: str("Filter: active or suspended."),
      search: str("Search organizations by name."),
      limit: int("How many to return (1-50, default 20)."),
    }),
    modelHint: "Call when the super admin asks which institutions exist, their status or their plans.",
  },
  {
    name: "get_institution",
    title: "Inspect one institution",
    description:
      "Return one organization's platform record: type, status, plan, subscription window, member count and when it was registered.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({ name: str("The institution's name or slug.") }, ["name"]),
    modelHint: "Call for a detailed view of one named institution.",
  },
  {
    name: "platform_stats",
    title: "Platform-wide statistics",
    description:
      "Aggregate the whole platform: organization counts by status and type, subscription counts by status, plan roster, registered users and recent growth.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({}),
    modelHint: "Call first for any 'how is the platform doing' question.",
  },
  {
    name: "list_subscriptions",
    title: "List subscriptions",
    description:
      "List subscriptions with organization, plan, billing period, source and the current period window. Optionally filter by status (trialing, active, past_due, suspended, expired, cancelled).",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({
      status: str("Filter by subscription status."),
      limit: int("How many to return (1-50, default 20)."),
    }),
    modelHint: "Call for subscription, plan or billing questions.",
  },
  {
    name: "platform_usage",
    title: "Platform usage overview",
    description:
      "Counts of the platform's live educational content and activity: examinations, competitions, questions, classes, students and journaled AI operations.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({}),
    modelHint: "Call for platform-wide usage or activity questions.",
  },
  {
    name: "platform_issues",
    title: "Platform operational issues",
    description:
      "Operational signals worth a super admin's attention: suspended organizations, subscriptions past due, suspended or expired subscriptions, and trials ending within seven days.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({}),
    modelHint: "Call when asked what needs attention, what is wrong, or for an operational health check.",
  },
];

/* ── Read functions (same queries the SaaS console pages run) ─────────── */

async function listInstitutions(r: SaasToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const limit = pickLimit(args.limit);
  let query = r.admin
    .from("organizations")
    .select("id, name, slug, type, status, is_demo, created_at, subscriptions(status, plans(name))")
    .order("name")
    .limit(limit);
  if (args.status) query = query.eq("status", String(args.status));
  if (args.search) query = query.ilike("name", `%${String(args.search)}%`);
  const { data, error } = await query;
  if (error) return { ok: false, data: {}, summary: "The institution list could not be read." };
  const rows = (data ?? []).map((o) => ({
    name: o.name,
    slug: o.slug,
    type: o.type,
    status: o.status,
    demo: o.is_demo,
    plan: pickPlan(o.subscriptions),
    registered: o.created_at,
  }));
  return {
    ok: true,
    data: { institutions: rows },
    summary: `${rows.length} institution(s) on the platform.`,
    preview: {
      kind: "analysis",
      title: "Registered institutions",
      sections: rows.slice(0, 12).map((o) => ({
        heading: o.name,
        rows: [
          { label: "Status", value: o.status },
          { label: "Type", value: o.type },
          { label: "Plan", value: o.plan },
        ],
      })),
    },
  };
}

type SubRow = { status?: string; plans?: { name?: string } | { name?: string }[] | null };

function planNameOf(plans: SubRow["plans"]): string {
  const first = Array.isArray(plans) ? plans[0] : plans;
  return first?.name ?? "custom plan";
}

function relName(rel: unknown): string {
  const first = Array.isArray(rel) ? rel[0] : rel;
  return (first as { name?: string } | null)?.name ?? "—";
}

function pickPlan(subs: SubRow[] | null | undefined): string {
  const current = (subs ?? []).find((s) => ["active", "trialing"].includes(s.status ?? ""));
  const s = current ?? (subs ?? [])[0];
  return s ? `${planNameOf(s.plans)} (${s.status ?? "unknown"})` : "no subscription";
}

async function getInstitution(r: SaasToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const needle = String(args.name ?? "").trim();
  if (!needle) return { ok: false, data: {}, summary: "Name an institution to inspect." };
  const { data, error } = await r.admin
    .from("organizations")
    .select("id, name, slug, type, status, is_demo, created_at, subscriptions(*, plans(name))")
    .or(`name.ilike.%${needle}%,slug.ilike.%${needle}%`)
    .limit(5);
  if (error) return { ok: false, data: {}, summary: "The institution could not be read." };
  const rows = data ?? [];
  if (!rows.length) return { ok: false, data: {}, summary: `No institution matches "${needle}".` };
  if (rows.length > 1 && !rows.some((o) => o.name === needle || o.slug === needle)) {
    return {
      ok: false,
      data: { matches: rows.map((o) => o.name) },
      summary: `Several institutions match "${needle}": ${rows.map((o) => o.name).join(", ")}. Ask which one.`,
    };
  }
  const org = rows.find((o) => o.name === needle || o.slug === needle) ?? rows[0];
  const { count: members } = await r.admin
    .from("organization_members")
    .select("user_id", { count: "exact", head: true })
    .eq("organization_id", org.id);
  const sub = ((org.subscriptions ?? []) as SubRow[]).find((s) => ["active", "trialing"].includes(s.status ?? ""));
  return {
    ok: true,
    data: {
      name: org.name,
      slug: org.slug,
      type: org.type,
      status: org.status,
      registered: org.created_at,
      members: members ?? 0,
      subscription: sub ?? null,
    },
    summary: `${org.name} — ${org.status}, ${members ?? 0} member(s), ${pickPlan(org.subscriptions as SubRow[])}.`,
    preview: {
      kind: "analysis",
      title: org.name,
      sections: [
        {
          heading: "Institution",
          rows: [
            { label: "Status", value: String(org.status) },
            { label: "Type", value: String(org.type) },
            { label: "Slug", value: String(org.slug ?? "—") },
            { label: "Members", value: String(members ?? 0) },
            { label: "Registered", value: String(org.created_at).slice(0, 10) },
            { label: "Plan", value: pickPlan(org.subscriptions as SubRow[]) },
          ],
        },
      ],
    },
  };
}

async function platformStats(r: SaasToolRuntime): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const [orgsRes, subsRes, plansRes, usersRes] = await Promise.all([
    r.admin.from("organizations").select("type, status, is_demo, created_at").limit(10_000),
    r.admin.from("subscriptions").select("status, created_at").limit(10_000),
    r.admin.from("plans").select("id, name, is_active").order("sort"),
    r.admin.from("profiles").select("id", { count: "exact", head: true }),
  ]);
  const orgs = (orgsRes.data ?? []) as { type?: string; status?: string; created_at?: string }[];
  const subs = (subsRes.data ?? []) as { status?: string; created_at?: string }[];
  const byStatus = (rows: { status?: string }[]) => {
    const out: Record<string, number> = {};
    for (const row of rows) out[row.status ?? "unknown"] = (out[row.status ?? "unknown"] ?? 0) + 1;
    return out;
  };
  const monthAgo = Date.now() - 30 * DAY;
  const recentOrgs = orgs.filter((o) => o.created_at && new Date(o.created_at).getTime() >= monthAgo).length;
  const recentSubs = subs.filter((s) => s.created_at && new Date(s.created_at).getTime() >= monthAgo).length;
  return {
    ok: true,
    data: {
      organizations: { total: orgs.length, by_status: byStatus(orgs), new_last_30_days: recentOrgs },
      subscriptions: { total: subs.length, by_status: byStatus(subs), new_last_30_days: recentSubs },
      users: usersRes.count ?? 0,
      plans: (plansRes.data ?? []).map((p) => ({ name: p.name, active: p.is_active })),
    },
    summary: `Platform: ${orgs.length} organization(s), ${subs.length} subscription(s), ${usersRes.count ?? 0} registered user(s).`,
    preview: {
      kind: "analysis",
      title: "Platform-wide statistics",
      sections: [
        {
          heading: "Organizations",
          rows: [
            { label: "Total", value: String(orgs.length) },
            ...Object.entries(byStatus(orgs)).map(([k, v]) => ({ label: `Status: ${k}`, value: String(v) })),
            { label: "New (30 days)", value: String(recentOrgs) },
          ],
        },
        {
          heading: "Subscriptions",
          rows: [
            { label: "Total", value: String(subs.length) },
            ...Object.entries(byStatus(subs)).map(([k, v]) => ({ label: `Status: ${k}`, value: String(v) })),
            { label: "New (30 days)", value: String(recentSubs) },
          ],
        },
        {
          heading: "Users & plans",
          rows: [
            { label: "Registered users", value: String(usersRes.count ?? 0) },
            { label: "Plans", value: (plansRes.data ?? []).map((p) => p.name).join(", ") || "— " },
          ],
        },
      ],
    },
  };
}

async function listSubscriptions(r: SaasToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const limit = pickLimit(args.limit);
  let query = r.admin
    .from("subscriptions")
    .select("id, status, source, billing_period, current_period_start, current_period_end, trial_ends_at, created_at, organizations(id, name), plans(name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (args.status) query = query.eq("status", String(args.status));
  const { data, error } = await query;
  if (error) return { ok: false, data: {}, summary: "The subscription list could not be read." };
  const rows = (data ?? []).map((s) => ({
    organization: relName((s as { organizations?: unknown }).organizations),
    plan: planNameOf((s as { plans?: SubRow["plans"] }).plans),
    status: s.status,
    billing: s.billing_period,
    source: s.source,
    period: `${String(s.current_period_start ?? "").slice(0, 10)} → ${String(s.current_period_end ?? "").slice(0, 10)}`,
  }));
  return {
    ok: true,
    data: { subscriptions: rows },
    summary: `${rows.length} subscription(s).`,
    preview: {
      kind: "analysis",
      title: "Subscriptions",
      sections: rows.slice(0, 12).map((s) => ({
        heading: s.organization,
        rows: [
          { label: "Plan", value: s.plan },
          { label: "Status", value: String(s.status) },
          { label: "Billing", value: String(s.billing ?? "—") },
          { label: "Period", value: s.period },
        ],
      })),
    },
  };
}

async function platformUsage(r: SaasToolRuntime): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const countOf = async (table: string) => {
    const { count } = await r.admin.from(table).select("id", { count: "exact", head: true });
    return count ?? 0;
  };
  const [examinations, competitions, questions, classes, students, aiOperations] = await Promise.all([
    countOf("examinations"),
    countOf("competitions"),
    countOf("questions"),
    countOf("classes"),
    countOf("students"),
    countOf("ai_executions"),
  ]);
  return {
    ok: true,
    data: { examinations, competitions, questions, classes, students, ai_operations: aiOperations },
    summary: `Platform usage: ${examinations} examination(s), ${competitions} competition(s), ${questions} question(s), ${classes} class(es), ${students} student(s), ${aiOperations} journaled AI operation(s).`,
    preview: {
      kind: "analysis",
      title: "Platform usage",
      sections: [
        {
          heading: "Content and activity",
          rows: [
            { label: "Examinations", value: String(examinations) },
            { label: "Competitions", value: String(competitions) },
            { label: "Questions", value: String(questions) },
            { label: "Classes", value: String(classes) },
            { label: "Students", value: String(students) },
            { label: "AI operations (journaled)", value: String(aiOperations) },
          ],
        },
      ],
    },
  };
}

async function platformIssues(r: SaasToolRuntime): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const soon = new Date(Date.now() + 7 * DAY).toISOString();
  const [suspendedOrgs, badSubs, endingTrials] = await Promise.all([
    r.admin.from("organizations").select("id, name, status").eq("status", "suspended").limit(20),
    r.admin
      .from("subscriptions")
      .select("status, current_period_end, organizations(name)")
      .in("status", ["past_due", "suspended", "expired"])
      .limit(20),
    r.admin
      .from("subscriptions")
      .select("status, trial_ends_at, organizations(name)")
      .eq("status", "trialing")
      .lt("trial_ends_at", soon)
      .limit(20),
  ]);
  const issues: { kind: string; detail: string }[] = [];
  for (const o of suspendedOrgs.data ?? []) issues.push({ kind: "suspended_organization", detail: String(o.name) });
  for (const s of badSubs.data ?? []) {
    issues.push({
      kind: `subscription_${s.status}`,
      detail: `${relName((s as { organizations?: unknown }).organizations)} (until ${String(s.current_period_end ?? "?").slice(0, 10)})`,
    });
  }
  for (const s of endingTrials.data ?? []) {
    issues.push({
      kind: "trial_ending_within_7_days",
      detail: `${relName((s as { organizations?: unknown }).organizations)} (ends ${String(s.trial_ends_at ?? "?").slice(0, 10)})`,
    });
  }
  return {
    ok: true,
    data: { issues },
    summary: issues.length ? `${issues.length} operational item(s) need attention.` : "No operational issues found.",
    preview: {
      kind: "analysis",
      title: "Operational issues",
      sections: issues.length
        ? issues.slice(0, 12).map((i) => ({ heading: i.kind.replace(/_/g, " "), bullets: [i.detail] }))
        : [{ heading: "All clear", bullets: ["No suspended organizations, no overdue subscriptions, no trials ending within seven days."] }],
    },
  };
}

/* ── Handler registry (engine side) ───────────────────────────────────── */

export const SAAS_HANDLERS: Record<string, (r: SaasToolRuntime, args: Record<string, unknown>) => Promise<ToolResult>> = {
  list_institutions: (r, a) => listInstitutions(r, a),
  get_institution: (r, a) => getInstitution(r, a),
  platform_stats: (r) => platformStats(r),
  list_subscriptions: (r, a) => listSubscriptions(r, a),
  platform_usage: (r) => platformUsage(r),
  platform_issues: (r) => platformIssues(r),
};
