import { Badge, Card } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { describeAiProviders } from "@/lib/ai/provider";
import type { Metadata } from "next";
import { AdminSaaSClient } from "./AdminSaaSClient";
import { AdminAiSubNav } from "./AdminAiSubNav";

export const metadata: Metadata = { title: "AI operations assistant" };
export const dynamic = "force-dynamic";
// Cycle 11: declare the SAME server-function ceiling as /dashboard/ai — the
// observed production kill was ~300 s on both routes (Vercel default; Hobby
// max is 300 s and the project plan cannot be read from here, so we never
// configure a duration the platform may not honour). Every AI turn budgets
// against this window — see src/lib/ai/executionBudget.ts.
export const maxDuration = 300;

/**
 * The SaaS Super Admin assistant.
 *
 * The layout has already required a platform super admin; this page re-checks
 * (every admin page does) and derives the conversation CONTEXT server-side —
 * the request carries no context parameter to tamper with. This assistant is
 * read-only about the platform: institutions, subscriptions, plans, usage and
 * operational issues, through the same admin queries the console pages run.
 */
export default async function AdminAiPage() {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const [orgs, subs, users, issues] = await Promise.all([
    admin.from("organizations").select("id", { count: "exact", head: true }),
    admin.from("subscriptions").select("id", { count: "exact", head: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin
      .from("subscriptions")
      .select("id", { count: "exact", head: true })
      .in("status", ["past_due", "suspended", "expired"]),
  ]);
  const aiProviders = describeAiProviders();

  return (
    <div className="space-y-5">
      <AdminAiSubNav active="assistant" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800/70">SaaS console · platform operations</p>
          <h1 className="mt-1 font-serif text-2xl text-evergreen-950 sm:text-3xl">Operations assistant</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-evergreen-800/80">
            Ask about institutions, subscriptions, plans, global usage or operational issues. The assistant reads platform
            data through the same queries as these console pages — it writes only through the AI Approver queue (every
            change is previewed first and needs a human approval), and it never touches any organization’s classes,
            questions or examinations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={aiProviders.configured ? "green" : "gray"}>
            {aiProviders.configured ? "Provider ready" : "Provider not configured"}
          </Badge>
          <Badge tone="gray">Writes via approval queue</Badge>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-2 text-xs text-evergreen-800/80">
          <span className="rounded-full border border-emerald-600/25 bg-emerald-50/80 px-3 py-1">
            {orgs.count ?? 0} institutions
          </span>
          <span className="rounded-full border border-evergreen-900/10 bg-white/70 px-3 py-1">
            {subs.count ?? 0} subscriptions
          </span>
          <span className="rounded-full border border-evergreen-900/10 bg-white/70 px-3 py-1">
            {users.count ?? 0} registered users
          </span>
          <span className="rounded-full border border-amber-300/60 bg-amber-50 px-3 py-1">
            {(issues.count ?? 0) > 0 ? `${issues.count} subscription(s) need attention` : "No overdue subscriptions"}
          </span>
          <span className="rounded-full border border-evergreen-900/10 bg-white/70 px-3 py-1">
            Separated context: platform data only
          </span>
        </div>
      </Card>

      <AdminSaaSClient
        userName={ctx.profile.full_name ?? ctx.user.email ?? "Super Admin"}
        providerLabel={aiProviders.configured ? aiProviders.order.join(" → ") : "not configured"}
        modelConfigured={aiProviders.configured}
      />
    </div>
  );
}
