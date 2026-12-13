import { DashboardPageHeader, DashboardTableContainer } from "@/components/dashboard/DashboardPage";
import { Badge, Button, Card, DataTable, Field, Input, Select } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { getEntitlementFor } from "@/lib/entitlements";
import { computePlanCoverage } from "@/lib/modules";
import { createClient } from "@/lib/supabase/server";
import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { submitPayment } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";
import { PAYMENT_PROOF_ACCEPT } from "@/lib/security/fileSniff";

export const metadata: Metadata = { title: "Billing & Plan" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, "amber" | "green" | "red" | "gray"> = {
  pending: "amber", approved: "green", rejected: "red", expired: "gray", refunded: "gray",
};

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string; e?: string; plan?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const { date: fmtDate, dateTime: fmtDateTime, money } = await requestFormatter(org?.id ?? null);
  const sp = await searchParams;
  const canViewBilling = await canOperate(ctx, org.id, "billing.view", "billing");
  if (!canViewBilling) redirect("/dashboard?e=forbidden");
  const isManager = await canOperate(ctx, org.id, "billing.manage", "billing");
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "billing", "/dashboard?e=module");

  const [{ data: plans }, { data: payments }, { data: setting }, ent, usage] = await Promise.all([
    supabase.from("plans").select("*").eq("is_active", true).order("sort"),
    supabase.from("payment_requests").select("*, plans(name)").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("platform_settings").select("value").eq("key", "payment_instructions").maybeSingle(),
    getEntitlementFor(supabase, ctx, org.id),
    (async (): Promise<Record<string, number>> => {
      // Same single-round-trip aggregate used by the workspace dashboard.
      // Falls back to direct counts if the database function is not present.
      const overview = await supabase.rpc("workspace_overview", { p_org: org.id });
      const counts = (overview.data as { counts?: Record<string, number> } | null)?.counts;
      if (!overview.error && counts) return counts;
      const [q, qu, e, m] = await Promise.all([
        supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase.from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
      ]);
      return {
        quizzes: q.count ?? 0,
        questions: qu.count ?? 0,
        exams: e.count ?? 0,
        members: m.count ?? 0,
      };
    })(),
  ]);

  const instructions = (setting?.value ?? {}) as { methods?: { name: string; details: string }[]; note?: string };
  const paidPlans = (plans ?? []).filter((p) => p.price_monthly_cents > 0);
  const selectedPlanId = sp.plan ?? paidPlans[0]?.id;

  const usageRows = [
    ["Quizzes", usage.quizzes ?? 0, ent.limits.max_quizzes],
    ["Questions", usage.questions ?? 0, ent.limits.max_questions],
    ["Examinations", usage.exams ?? 0, ent.limits.max_exams],
    ["Team members", usage.members ?? 0, ent.limits.max_members],
  ] as const;

  const activeCov = computePlanCoverage(ent.modules);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Administration · Subscription"
        title="Billing & Plan"
        description="Server-enforced institutional entitlements, live workspace usage, and manual payment verification history."
      />
      {sp.submitted && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Payment submitted and now <strong>pending verification</strong>. You&apos;ll be notified as soon as our team reviews it — paid features activate only after approval.
        </p>
      )}
      {sp.e && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Something needs attention — please check the form and try again.
        </p>
      )}

      {/* Active Subscription Hero */}
      <section className="overflow-hidden rounded-xl border border-[#0b2b1e]/20 bg-gradient-to-br from-[#0b2b1e] to-[#071f15] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.1] pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#dfc46c]">
              Current institutional plan
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                {ent.planName}
              </h2>
              <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-xs font-semibold capitalize text-[#e2f0e7] ring-1 ring-white/15">
                {ent.status}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#b5ccbe]">
              {ent.trialEndsAt && ent.status === "trialing"
                ? `Trial ends ${fmtDate(ent.trialEndsAt)}`
                : ent.currentPeriodEnd && ent.status === "active"
                  ? `Active through ${fmtDate(ent.currentPeriodEnd)}`
                  : "Standard active entitlement"}
              {" · "}
              {activeCov.enabled} of {activeCov.total} workspace modules enabled ({activeCov.percentLabel})
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-medium text-[#d4e5da]">
            <span className="rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1">
              Proctoring: {ent.limits.proctoring ? "Included" : "Off"}
            </span>
            <span className="rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1">
              Reports: {ent.limits.advanced_reports ? "Advanced" : "Standard"}
            </span>
            <span className="rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1">
              Max session: {ent.limits.max_participants_per_session === -1 ? "Unlimited" : ent.limits.max_participants_per_session}
            </span>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {usageRows.map(([label, used, limit]) => {
            const pctUsed = limit === -1 ? 18 : limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
            return (
              <div key={label} className="rounded-lg border border-white/[0.1] bg-white/[0.05] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#a6c1b1]">{label}</p>
                <p className="mt-1 font-display text-xl font-semibold tabular-nums text-white">
                  {used}{" "}
                  <span className="text-xs font-normal text-[#9eb9a9]">
                    / {limit === -1 ? "Unlimited" : limit}
                  </span>
                </p>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/12">
                  <div
                    className="h-full rounded-full bg-[#dfc46c]"
                    style={{ width: `${limit === -1 ? 100 : pctUsed}%`, opacity: limit === -1 ? 0.35 : 1 }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[11.5px] text-[#9eb9a9]">
          Institutional / Enterprise: {ent.limits.institutional ? "included" : "not included"} · Multi-class operations:{" "}
          {ent.limits.multi_class_operations ? "included" : "restricted"} · Centralized resources:{" "}
          {ent.limits.central_asset_management ? "included" : "restricted"} · Classes:{" "}
          {ent.limits.max_classes === -1 ? "unlimited" : ent.limits.max_classes} · Students:{" "}
          {ent.limits.max_students === -1 ? "unlimited" : ent.limits.max_students}
        </p>
      </section>

      {/* Plan Comparison */}
      <section className="space-y-3">
        <h2 className="font-display text-[17px] font-semibold text-[#062518]">Available plans</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {(plans ?? []).map((p) => {
            const planMods = (p.modules as Record<string, boolean> | null) ?? null;
            const cov = computePlanCoverage(planMods);
            const isCurrent = p.slug === ent.planSlug;
            return (
              <Card
                key={p.id}
                className={`flex flex-col p-6 ${isCurrent ? "border-evergreen-800 ring-1 ring-evergreen-800/20" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#062518]">{p.name}</h3>
                    <p className="mt-0.5 text-xs text-ink-soft">{cov.enabled}/{cov.total} modules ({cov.percentLabel})</p>
                  </div>
                  {isCurrent && <Badge tone="green">Current</Badge>}
                </div>
                <p className="mt-2.5 text-[13px] leading-relaxed text-ink-soft">{p.description}</p>
                <div className="mt-4 border-y border-evergreen-950/[0.07] py-3.5">
                  <p className="font-display text-3xl font-semibold tabular-nums tracking-tight text-[#062518]">
                    {money(p.price_monthly_cents, p.currency)}
                    <span className="text-sm font-normal text-ink-soft">/mo</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    or {money(p.price_yearly_cents, p.currency)} billed yearly
                  </p>
                </div>
                <ul className="mt-4 flex-1 space-y-2">
                  {((p.features as string[]) ?? []).slice(0, 5).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-[13px] text-ink">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-evergreen-700" aria-hidden="true" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </section>

      {isManager ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-evergreen-800">Step 1</p>
            <h2 className="mt-0.5 font-display text-[17px] font-semibold text-[#062518]">Make your payment</h2>
            <div className="mt-4 space-y-3">
              {(instructions.methods ?? []).map((m) => (
                <div key={m.name} className="rounded-lg border border-evergreen-950/[0.07] bg-[#f8f9f6] p-4">
                  <p className="text-[13.5px] font-semibold text-[#062518]">{m.name}</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-soft">{m.details}</p>
                </div>
              ))}
            </div>
            {instructions.note && <p className="mt-3 text-xs text-ink-soft">{instructions.note}</p>}
          </Card>

          <Card className="p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-evergreen-800">Step 2</p>
            <h2 className="mt-0.5 font-display text-[17px] font-semibold text-[#062518]">Submit payment reference</h2>
            <form action={submitPayment} className="mt-4 space-y-3" encType="multipart/form-data">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Plan">
                  <Select name="plan_id" defaultValue={selectedPlanId} required>
                    {paidPlans.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Billing period">
                  <Select name="billing_period" defaultValue="monthly">
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </Field>
              </div>
              <Field label="Payment method used">
                <Input name="method" placeholder="e.g. Mobile Money / Bank transfer" />
              </Field>
              <Field label="Transaction reference" hint="Exactly as shown on your receipt — verified manually by EVALORA.">
                <Input name="transaction_ref" required placeholder="e.g. MP260404.1032.A12345" />
              </Field>
              <Field label="Payment proof (optional, image/PDF ≤ 5 MB)">
                <Input name="proof" type="file" accept={PAYMENT_PROOF_ACCEPT} />
              </Field>
              <Button type="submit" variant="primary" className="w-full py-2.5 text-xs">Submit for verification</Button>
              <p className="text-[11.5px] leading-relaxed text-ink-soft">
                Submitting does <strong>not</strong> activate features automatically. A Super Admin reviews every request and notifies you on approval or rejection.
              </p>
            </form>
          </Card>
        </div>
      ) : (
        <Card className="p-5">
          <p className="text-sm text-ink-soft">Billing is managed by your organization owner or administrators.</p>
        </Card>
      )}

      <DashboardTableContainer
        title="Payment history"
        subtitle="Last 10 manual payment verification requests"
      >
        {(payments ?? []).length === 0 ? (
          <p className="px-5 py-8 text-sm text-ink-soft">No payment requests yet.</p>
        ) : (
          <DataTable head={["Submitted", "Plan", "Amount", "Reference", "Status"]} label="Payment request history">
            {(payments ?? []).map((p) => (
              <tr key={p.id} className="align-middle">
                <td className="tabular-nums text-xs text-ink-soft">{fmtDateTime(p.created_at)}</td>
                <td className="text-[13px] font-medium text-[#062518]">
                  {(p.plans as { name: string } | null)?.name}{" "}
                  <span className="font-normal text-ink-soft">({p.billing_period})</span>
                </td>
                <td className="tabular-nums text-[13px] font-semibold text-[#062518]">
                  {money(p.amount_cents, p.currency)}
                </td>
                <td className="font-mono text-xs text-ink-soft">{p.transaction_ref}</td>
                <td>
                  <Badge tone={STATUS_TONE[p.status] ?? "gray"}>{p.status}</Badge>
                  {p.status === "rejected" && p.rejection_reason && (
                    <span className="mt-0.5 block text-xs text-red-700">{p.rejection_reason}</span>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </DashboardTableContainer>
    </div>
  );
}
