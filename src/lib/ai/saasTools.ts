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
 * Reads are the everyday case. The one WRITE (`set_institution_status`) is the
 * same suspend/reinstate operation the SaaS console pages perform, and it is
 * classified SENSITIVE: every execution goes through the human approval queue
 * (`ai_approvals`) before anything changes — a second pair of eyes, exactly
 * like the organization workspace's sensitive operations.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  emptySchema,
  int,
  str,
  bool,
  type ActorIdentity,
  type CallScope,
  type ToolDefinition,
  type ToolResult,
} from "./types";
import type { MarkingTransport } from "../ai-marking";
import type { SourceMaterial } from "./sourceMaterial";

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
  /**
   * Carried by the engine-built runtime (declared optional here so the
   * registry keeps its narrow slice): the document-production pipeline needs
   * the same model configuration, attachments and clock the org handlers get.
   */
  env?: NodeJS.ProcessEnv;
  modelTransport?: MarkingTransport;
  settings?: { preferredProvider?: string | null; preferredModel?: string | null };
  sourceMaterial?: SourceMaterial;
  now?: () => Date;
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
    name: "list_platform_users",
    title: "Platform users and accounts",
    description:
      "List registered platform user accounts: name, email, platform role, status and signup date, with totals by role and status. Accounts across ALL institutions.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({ limit: int("How many recent accounts to return (1-50, default 20).") }),
    modelHint: "Call this when the user asks about users, accounts, members or signups.",
  },
  {
    name: "platform_content_stats",
    title: "Platform examination and assessment statistics",
    description:
      "Platform-wide content statistics: examinations, quizzes, competitions and questions by status, plus recent activity (attempts in the last 30 days).",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({}),
    modelHint: "Call this for platform-level examination, quiz, question or competition statistics.",
  },
  {
    name: "platform_ai_operations",
    title: "AI operations and monitoring",
    description:
      "AI operations across the platform: registered agents by status, journaled executions by status and risk, and approvals awaiting or recently decided.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({}),
    modelHint: "Call this when the user asks about AI agents, AI operations, approvals or system monitoring.",
  },
  {
    name: "set_institution_status",
    title: "Suspend or reinstate an institution",
    description:
      "Set an institution's status to \"active\" or \"suspended\". SUSPENDING blocks the whole institution's access; reinstating restores it. This is a sensitive, high-impact operation: it always goes through the human approval queue and nothing changes before a super admin approves it.",
    risk: { risk: "sensitive", permission: "platform.manage", writes: true, mayRequireApproval: true, context: "saas" },
    input: emptySchema(
      {
        name: str("The institution's exact name or slug (e.g. \"Oak School\")."),
        status: str('The new status: "active" or "suspended".'),
      },
      ["name", "status"],
    ),
    modelHint: "Call this ONLY when the user explicitly asks to suspend or reinstate an institution.",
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
  {
    name: "produce_platform_report",
    title: "Produce a platform report (PDF, DOCX, XLSX or PPTX)",
    description:
      "Author and produce a complete, downloadable report for the Super Admin console as PDF, DOCX, XLSX or PPTX — platform overview, subscription analysis, institution summary, operational review, slide deck: written by the AI model from the request (and any attached files), laid out with cover page/cover slide, sections, slides, lists, tables and charts, re-opened and inspected byte by byte, stored privately and returned as a real download link. Creates only the downloadable file — no platform record is changed. Never claims success unless the validated file exists.",
    // Writes (the file + its record): the platform write verb, same family as
    // set_institution_status — never a `.view` key (registry rule).
    risk: { risk: "ordinary", permission: "platform.manage", writes: true, context: "saas" },
    input: emptySchema(
      {
        title: str("The report's title (shown on the cover)."),
        brief: str("What the report must cover: scope, points to analyse, expected structure."),
        language: str("Language code or name (e.g. fr, en). Defaults to the request's language."),
        audience: str("Who the report is for (e.g. operations review, board)."),
        format: str('Output format: "pdf" (default), "docx" (Word document), "xlsx" (spreadsheet) or "pptx" (PowerPoint presentation).'),
        from_attachments: bool("Set true to write the report FROM the attached file(s)."),
      },
      ["title", "brief"],
    ),
    modelHint:
      "Call when the super admin asks for a report, document, presentation or exported deliverable as a FILE — not for short answers or chat. Set format from the request (Word → docx, table/spreadsheet → xlsx, presentation/slides/deck → pptx, else pdf).",
  },

  /* ─── Internet research (platform twin of the organization's tools) ──── */
  {
    name: "platform_web_search",
    title: "Search the web and read sources",
    description:
      "Search the Internet for information Evalora does not hold and OPEN the top matching pages: returns each source's title, URL, publication date when the page states one, and the text actually read from it. Platform twin of web_search for the Super Admin console. Use ONLY when the answer needs external or current information (news, dates, prices, rankings, official notices, general facts needing sources) — never for greetings, Evalora's own features, mathematics, or platform/organization records (those use the platform data tools). Failures are honest: if the search cannot be reached or nothing reliable is found, the result says so — nothing is ever invented.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema(
      {
        query: str("What to search for — the user's question, precise and self-contained."),
        max_results: int("How many top pages to open and read (1–5, default 3)."),
      },
      ["query"],
    ),
    modelHint:
      "Plan this ONLY when the needed facts live on the wider Internet, not in Evalora's platform data. One call searches and reads the top pages; then reply citing each source by title and URL with its date (or 'date not stated'). If it reports no reliable results, say so plainly instead of guessing.",
  },
  {
    name: "platform_read_webpage",
    title: "Open one web page",
    description:
      "Open ONE public http(s) page by its full address and return its title, publication date when stated, and extracted text. Platform twin of read_webpage for the Super Admin console. Private, localhost and non-web addresses are refused. Failures are honest — a page that cannot be reached is reported, never paraphrased from memory.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({ url: str("The full public web address to open (https://…).") }, ["url"]),
    modelHint:
      "Use when the user gives a URL, or a source from a previous platform_web_search must be opened directly. Never invent a URL — only addresses the user or a search result provided.",
  },
  {
    name: "get_plan_module_adoption",
    title: "Plan and module adoption",
    description:
      "How modules are adopted across the platform: each plan's module matrix (which modules every tier includes), how many organizations sit on each plan, how many organizations carry a modules override, and — per module — how many organizations actually have it enabled once plan defaults and overrides are resolved. Reads the real plans and organizations rows; nothing is estimated.",
    risk: { risk: "ordinary", permission: "platform.view", writes: false, context: "saas" },
    input: emptySchema({
      module: str("Optional module key to zoom in on (e.g. live_class, examinations)."),
    }),
    modelHint:
      "Use for \"which plans include which modules\", \"how many orgs have module X enabled\", \"who is on premium\", plan/module adoption questions. For one organization's own modules use get_institution.",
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
  const [examinations, quizzes, competitions, questions, classes, students, aiOperations] = await Promise.all([
    countOf("exams"),
    countOf("quizzes"),
    countOf("competitions"),
    countOf("questions"),
    countOf("classes"),
    countOf("students"),
    countOf("ai_executions"),
  ]);
  return {
    ok: true,
    data: { examinations, quizzes, competitions, questions, classes, students, ai_operations: aiOperations },
    summary: `Platform usage: ${examinations} examination(s), ${quizzes} quiz(zes), ${competitions} competition(s), ${questions} question(s), ${classes} class(es), ${students} student(s), ${aiOperations} journaled AI operation(s).`,
    preview: {
      kind: "analysis",
      title: "Platform usage",
      sections: [
        {
          heading: "Content and activity",
          rows: [
            { label: "Examinations", value: String(examinations) },
            { label: "Quizzes", value: String(quizzes) },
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
  list_platform_users: (r, a) => listPlatformUsers(r, a),
  platform_content_stats: (r) => platformContentStats(r),
  platform_ai_operations: (r) => platformAiOperations(r),
  get_plan_module_adoption: (r, a) => planModuleAdoption(r, a),
  set_institution_status: (r, a) => setInstitutionStatus(r, a),
  // produce_platform_report is wired in handlers.ts alongside its organization
  // sibling: both run the shared document-production pipeline, and keeping the
  // registry module (this file's defs) free of the renderer's dependency graph
  // is what lets the pure registry suites compile it without a Next runtime.
};


/* ── Plan & module adoption (control-center questions) ──────────────── */

async function planModuleAdoption(r: SaasToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const zoom = typeof args.module === "string" && args.module.trim() ? args.module.trim().slice(0, 60) : null;

  const [plansRes, subsRes, orgsRes] = await Promise.all([
    r.admin.from("plans").select("id, slug, name, modules").order("slug"),
    r.admin
      .from("subscriptions")
      .select("organization_id, status, plan_id, modules_override, plans(id, slug, name, modules)")
      .limit(2000),
    r.admin.from("organizations").select("id").limit(2000),
  ]);
  if (plansRes.error || subsRes.error || orgsRes.error) {
    const message = plansRes.error?.message ?? subsRes.error?.message ?? orgsRes.error?.message ?? "unknown error";
    return {
      ok: false,
      data: {},
      summary: "The plan matrix could not be read.",
      error: { code: "internal", message: `Plans could not be read: ${message}` },
    };
  }

  type PlanRow = { id: string; slug: string; name: string | null; modules: Record<string, unknown> | null };
  type SubRow = {
    organization_id: string;
    status: string | null;
    plan_id: string;
    modules_override: Record<string, unknown> | null;
    plans: PlanRow[] | PlanRow | null;
  };
  const plans = (plansRes.data ?? []) as PlanRow[];
  const subs = (subsRes.data ?? []) as SubRow[];
  const orgIds = ((orgsRes.data ?? []) as { id: string }[]).map((o) => o.id);
  const freePlan = plans.find((pl) => pl.slug === "free") ?? null;

  // One current subscription per organization (active/trialing first, else the
  // newest), the same resolution the entitlements layer uses; organizations
  // without one fall back to the free plan matrix. The subscription's
  // modules_override layers on top; a missing key anywhere means the catalogue
  // default (enabled).
  const currentSubByOrg = new Map<string, SubRow>();
  for (const sub of subs) {
    const existing = currentSubByOrg.get(sub.organization_id);
    if (!existing) currentSubByOrg.set(sub.organization_id, sub);
    else {
      const rank = (s: SubRow) => (["active", "trialing"].includes(s.status ?? "") ? 1 : 0);
      if (rank(sub) > rank(existing)) currentSubByOrg.set(sub.organization_id, sub);
    }
  }
  const resolveFor = (orgId: string) => {
    const sub = currentSubByOrg.get(orgId) ?? null;
    const embedded = sub?.plans ?? null;
    const plan = (Array.isArray(embedded) ? embedded[0] ?? null : embedded) ?? freePlan;
    return { plan, override: sub?.modules_override ?? null };
  };

  const byPlan: Record<string, number> = {};
  let withOverrides = 0;
  for (const orgId of orgIds) {
    const { plan, override } = resolveFor(orgId);
    const slug = plan?.slug ?? "none";
    byPlan[slug] = (byPlan[slug] ?? 0) + 1;
    if (override && Object.keys(override).length > 0) withOverrides += 1;
  }

  const moduleKeys = new Set<string>();
  for (const plan of plans) for (const key of Object.keys(plan.modules ?? {})) moduleKeys.add(key);

  const adoption: Record<string, { plan_default: Record<string, boolean>; organizations_enabled: number }> = {};
  for (const key of [...moduleKeys].sort()) {
    const planDefault: Record<string, boolean> = {};
    for (const plan of plans) planDefault[plan.slug] = plan.modules?.[key] !== false;
    let enabled = 0;
    for (const orgId of orgIds) {
      const { plan, override } = resolveFor(orgId);
      const overridden = override && key in override ? Boolean(override[key]) : null;
      const resolved = overridden ?? (plan ? plan.modules?.[key] !== false : true);
      if (resolved) enabled += 1;
    }
    adoption[key] = { plan_default: planDefault, organizations_enabled: enabled };
  }

  const zoomed = zoom ? { [zoom]: adoption[zoom] ?? { plan_default: {}, organizations_enabled: 0 } } : adoption;
  const planLines = plans.map((pl) => `${pl.slug}: ${byPlan[pl.slug] ?? 0} organization(s)`);
  const moduleLine = zoom
    ? `${zoom}: enabled in ${adoption[zoom]?.organizations_enabled ?? 0} of ${orgIds.length} organization(s)`
    : `${Object.keys(adoption).length} module key(s) tracked across ${orgIds.length} organization(s)`;

  return {
    ok: true,
    data: {
      plans: plans.map((pl) => ({ slug: pl.slug, name: pl.name, modules: pl.modules ?? {} })),
      organizations_total: orgIds.length,
      organizations_by_plan: byPlan,
      organizations_with_module_overrides: withOverrides,
      module_adoption: zoomed,
    },
    summary:
      `Plan adoption — ${planLines.join("; ") || "no plans found"}. ` +
      `${withOverrides} organization(s) carry a modules override. ${moduleLine}.`,
    preview: {
      kind: "analysis",
      title: "Plan & module adoption",
      sections: [
        {
          heading: "Organizations by plan",
          rows: plans.map((pl) => ({ label: pl.slug, value: String(byPlan[pl.slug] ?? 0) })),
        },
        {
          heading: "Module adoption",
          rows: Object.entries(zoomed).map(([key, v]) => ({ label: key, value: `${v.organizations_enabled} org(s)` })),
        },
      ],
    },
  };
}

/* ── Platform users, content statistics and AI operations monitoring ──── */

async function listPlatformUsers(r: SaasToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const limit = pickLimit(args.limit);
  const monthAgo = new Date(Date.now() - 30 * DAY).toISOString();
  const [usersRes, recentRes] = await Promise.all([
    r.admin
      .from("profiles")
      .select("id, full_name, email, platform_role, status, created_at")
      .order("created_at", { ascending: false })
      .limit(limit),
    r.admin.from("profiles").select("created_at").gte("created_at", monthAgo).limit(10_000),
  ]);
  const users = (usersRes.data ?? []) as {
    full_name?: string | null;
    email?: string | null;
    platform_role?: string | null;
    status?: string | null;
    created_at?: string | null;
  }[];
  const { count: total } = await r.admin.from("profiles").select("id", { count: "exact", head: true });
  const byRole: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const u of users) {
    byRole[u.platform_role ?? "member"] = (byRole[u.platform_role ?? "member"] ?? 0) + 1;
    byStatus[u.status ?? "unknown"] = (byStatus[u.status ?? "unknown"] ?? 0) + 1;
  }
  return {
    ok: true,
    data: {
      total: total ?? users.length,
      new_last_30_days: (recentRes.data ?? []).length,
      recent: users.map((u) => ({
        name: u.full_name ?? "—",
        email: u.email ?? "—",
        role: u.platform_role ?? "member",
        status: u.status ?? "unknown",
        joined: (u.created_at ?? "").slice(0, 10),
      })),
    },
    summary: `Platform users: ${total ?? users.length} account(s) registered (${(recentRes.data ?? []).length} new in the last 30 days).`,
    preview: {
      kind: "analysis",
      title: "Platform users",
      sections: [
        {
          heading: "Accounts",
          rows: [
            { label: "Registered users", value: String(total ?? users.length) },
            { label: "New (30 days)", value: String((recentRes.data ?? []).length) },
            ...Object.entries(byRole).map(([k, v]) => ({ label: `Role: ${k}`, value: String(v) })),
          ],
        },
        {
          heading: "Most recent accounts",
          rows: users.slice(0, 10).map((u) => ({ label: `${u.full_name ?? "—"} (${u.platform_role ?? "member"})`, value: String(u.email ?? "—") })),
        },
      ],
    },
  };
}

async function platformContentStats(r: SaasToolRuntime): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const byStatus = async (table: string) => {
    const { data } = await r.admin.from(table).select("status").limit(10_000);
    const out: Record<string, number> = {};
    for (const row of (data ?? []) as { status?: string | null }[]) {
      const k = row.status ?? "unknown";
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  };
  const countOf = async (table: string) => {
    const { count } = await r.admin.from(table).select("id", { count: "exact", head: true });
    return count ?? 0;
  };
  const monthAgo = new Date(Date.now() - 30 * DAY).toISOString();
  const [exams, quizzes, competitions, questions, attempts, recentAttempts] = await Promise.all([
    byStatus("exams"),
    byStatus("quizzes"),
    byStatus("competitions"),
    countOf("questions"),
    countOf("exam_attempts"),
    r.admin.from("exam_attempts").select("id", { count: "exact", head: true }).gte("created_at", monthAgo),
  ]);
  return {
    ok: true,
    data: {
      exams,
      quizzes,
      competitions,
      questions,
      exam_attempts: attempts,
      exam_attempts_last_30_days: recentAttempts.count ?? 0,
    },
    summary: `Platform content: ${Object.values(exams).reduce((a, b) => a + b, 0)} examination(s), ${Object.values(quizzes).reduce((a, b) => a + b, 0)} quiz(zes), ${Object.values(competitions).reduce((a, b) => a + b, 0)} competition(s), ${questions} question(s).`,
    preview: {
      kind: "analysis",
      title: "Platform examination and assessment statistics",
      sections: [
        {
          heading: "Examinations",
          rows: Object.entries(exams).map(([k, v]) => ({ label: k, value: String(v) })),
        },
        {
          heading: "Quizzes and competitions",
          rows: [
            ...Object.entries(quizzes).map(([k, v]) => ({ label: `quiz: ${k}`, value: String(v) })),
            ...Object.entries(competitions).map(([k, v]) => ({ label: `competition: ${k}`, value: String(v) })),
          ],
        },
        {
          heading: "Questions and attempts",
          rows: [
            { label: "Questions", value: String(questions) },
            { label: "Exam attempts (total)", value: String(attempts) },
            { label: "Exam attempts (30 days)", value: String(recentAttempts.count ?? 0) },
          ],
        },
      ],
    },
  };
}

async function platformAiOperations(r: SaasToolRuntime): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const summarize = async (table: string, field: string) => {
    const { data } = await r.admin.from(table).select(field).limit(10_000);
    const out: Record<string, number> = {};
    for (const row of (data ?? []) as unknown as Record<string, unknown>[]) {
      const k = String(row[field] ?? "unknown");
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  };
  const monthAgo = new Date(Date.now() - 30 * DAY).toISOString();
  const [agents, executions, executionsRisk, approvals, recentExecutions] = await Promise.all([
    summarize("ai_agents", "status"),
    summarize("ai_executions", "status"),
    summarize("ai_executions", "risk"),
    summarize("ai_approvals", "status"),
    r.admin.from("ai_executions").select("id", { count: "exact", head: true }).gte("created_at", monthAgo),
  ]);
  const pendingApprovals = approvals.pending ?? 0;
  return {
    ok: true,
    data: { agents, executions, executions_by_risk: executionsRisk, approvals, executions_last_30_days: recentExecutions.count ?? 0 },
    summary: `AI operations: ${Object.values(agents).reduce((a, b) => a + b, 0)} agent credential(s), ${Object.values(executions).reduce((a, b) => a + b, 0)} journaled execution(s), ${pendingApprovals} approval(s) awaiting a decision.`,
    preview: {
      kind: "analysis",
      title: "AI operations and monitoring",
      sections: [
        { heading: "Agent credentials", rows: Object.entries(agents).map(([k, v]) => ({ label: k, value: String(v) })) },
        {
          heading: "Executions (journal)",
          rows: [
            ...Object.entries(executions).map(([k, v]) => ({ label: k, value: String(v) })),
            { label: "Last 30 days", value: String(recentExecutions.count ?? 0) },
          ],
        },
        { heading: "Approvals", rows: Object.entries(approvals).map(([k, v]) => ({ label: k, value: String(v) })) },
      ],
    },
  };
}

async function setInstitutionStatus(r: SaasToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const denied = superAdminOnly(r);
  if (denied) return denied;
  const name = String(args.name ?? "").trim();
  const status = String(args.status ?? "").trim();
  if (!name) {
    return { ok: false, data: {}, summary: "The institution name is required.", error: { code: "invalid_arguments", message: "Give the institution's name or slug." } };
  }
  if (status !== "active" && status !== "suspended") {
    return { ok: false, data: {}, summary: "Unsupported status.", error: { code: "invalid_arguments", message: 'The status must be "active" or "suspended".' } };
  }
  const { data: org } = await r.admin
    .from("organizations")
    .select("id, name, slug, status")
    .or(`slug.eq.${name},name.eq.${name}`)
    .maybeSingle();
  if (!org) {
    return {
      ok: false,
      data: {},
      summary: "No institution matches that name.",
      error: { code: "not_found", message: `No institution is named "${name}". Check the exact name or slug (list_institutions shows them).` },
    };
  }
  const current = String((org as { status?: string }).status ?? "unknown");
  if (current === status) {
    return {
      ok: true,
      data: { name: (org as { name?: string }).name, status },
      summary: `${(org as { name?: string }).name} is already ${status}. Nothing was changed.`,
    };
  }
  const { error } = await r.admin.from("organizations").update({ status }).eq("id", (org as { id: string }).id);
  if (error) {
    return { ok: false, data: {}, summary: "The status could not be changed.", error: { code: "internal", message: error.message } };
  }
  return {
    ok: true,
    data: { name: (org as { name?: string }).name, previous_status: current, status },
    summary:
      status === "suspended"
        ? `${(org as { name?: string }).name} is now suspended — its members cannot use the platform until it is reinstated.`
        : `${(org as { name?: string }).name} is active again.`,
    preview: {
      kind: "analysis",
      title: `${(org as { name?: string }).name}: ${current} → ${status}`,
      sections: [{ heading: "Institution status", rows: [{ label: "Status", value: status }] }],
    },
  };
}
