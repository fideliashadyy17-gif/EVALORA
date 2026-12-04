import { AdminMetricStrip } from "@/components/admin/AdminPage";
import { DonutDistributionChart, SegmentedBarChart } from "@/components/charts/InteractiveCharts";
import { ExportButton, PrintButton } from "@/components/ExportTools";
import { PageNavigation } from "@/components/PageNavigation";
import { Badge, Card, PageTitle } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/utils";
import { CheckCircle2, CircleDollarSign, Clock3, Repeat } from "lucide-react";
import type { Metadata } from "next";
import { Section, Table } from "../ui";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Revenue & Reports" };
export const dynamic = "force-dynamic";

export default async function AdminRevenue({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireSuperAdmin();
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the platform-wide scope.
  const { date: fmtDate, money } = await requestFormatter(null);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 25;
  const admin = createAdminClient();

  const [approved, counts, subs] = await Promise.all([
    admin
      .from("payment_requests")
      .select("amount_cents, currency, billing_period, transaction_ref, created_at, reviewed_at, organizations(name), plans(name)")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(1000),
    Promise.all(
      ["pending", "approved", "rejected", "expired", "refunded"].map((s) =>
        admin.from("payment_requests").select("id", { count: "exact", head: true }).eq("status", s).then((r) => [s, r.count ?? 0] as const),
      ),
    ),
    admin.from("subscriptions").select("status, plans(name)").in("status", ["active", "trialing"]).limit(1000),
  ]);

  const rows = approved.data ?? [];
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.amount_cents);

  // Monthly revenue (last 12 months, by review/creation date), first currency grouping kept simple & explicit.
  const months = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const d = new Date(r.reviewed_at ?? r.created_at);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!months.has(key)) months.set(key, new Map());
    const m = months.get(key)!;
    m.set(r.currency, (m.get(r.currency) ?? 0) + r.amount_cents);
  }
  const monthRows = [...months.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 12);

  const dist = new Map<string, { active: number; trialing: number }>();
  for (const s of subs.data ?? []) {
    const name = (s.plans as { name?: string } | null)?.name ?? "Plan";
    const d = dist.get(name) ?? { active: 0, trialing: 0 };
    if (s.status === "active") d.active++; else d.trialing++;
    dist.set(name, d);
  }

  const csv = toCsv([
    ["Date", "Organization", "Plan", "Billing", "Amount (cents)", "Currency", "Reference"],
    ...rows.map((r) => [
      fmtDate(r.created_at),
      (r.organizations as { name?: string } | null)?.name ?? "",
      (r.plans as { name?: string } | null)?.name ?? "",
      r.billing_period,
      r.amount_cents,
      r.currency,
      r.transaction_ref,
    ]),
  ]);

  const totalLabel = [...totals.entries()].map(([c, v]) => money(v, c)).join(" · ") || money(0, "USD");

  return (
    <>
      <PageTitle
        eyebrow="Commerce & Entitlements · Recognized Revenue"
        title="Revenue & commercial reports"
        subtitle="Real figures from approved manual payments only — pending submissions never count as revenue."
        action={<span className="flex gap-2"><ExportButton filename="evalora-approved-payments.csv" csv={csv} /><PrintButton /></span>}
      />

      <AdminMetricStrip
        columns={4}
        items={[
          { label: "Recognized revenue", value: totalLabel, hint: "Approved payments only", icon: <CircleDollarSign className="h-4 w-4" />, tone: "brass" },
          { label: "Approved payments", value: rows.length, icon: <CheckCircle2 className="h-4 w-4" />, tone: "emerald" },
          { label: "Awaiting review", value: counts.find(([s]) => s === "pending")?.[1] ?? 0, href: "/admin/payments?status=pending", icon: <Clock3 className="h-4 w-4" />, tone: "amber" },
          { label: "Active & trialing subs", value: (subs.data ?? []).length, href: "/admin/subscriptions", icon: <Repeat className="h-4 w-4" />, tone: "teal" },
        ]}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <DonutDistributionChart
          theme="admin"
          title="Subscription distribution"
          subtitle="Active paid & trialing organizations by tier."
          centerLabel="Subs"
          emptyText="No active or trialing subscriptions yet."
          slices={[...dist.entries()].map(([name, d], i) => ({
            id: name,
            label: `${name} (${d.active} active${d.trialing ? `, ${d.trialing} trial` : ""})`,
            value: d.active + d.trialing,
            color: ["#0f172a", "#0f766e", "#c9a227", "#475569"][i % 4],
            href: "/admin/subscriptions",
          }))}
        />

        <SegmentedBarChart
          theme="admin"
          title="Payment pipeline"
          subtitle="All manual submission statuses."
          emptyText="No payment submissions yet."
          items={counts.map(([s, n]) => ({
            id: s,
            label: s,
            value: n,
            color: s === "approved" ? "#0f766e" : s === "pending" ? "#c9a227" : s === "rejected" ? "#be123c" : "#64748b",
            href: `/admin/payments?status=${s}`,
          }))}
        />

        <Card className="p-5">
          <h2 className="font-display text-[1.02rem] font-semibold tracking-tight text-slate-900">Monthly revenue</h2>
          <p className="mt-0.5 text-xs text-slate-500">Trailing 12 months of verified settlements.</p>
          {monthRows.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-xs text-slate-500">
              No approved payments yet.
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 text-xs">
              {monthRows.map(([m, byCur]) => (
                <li key={m} className="flex items-center justify-between py-2">
                  <span className="font-mono font-medium text-slate-700">{m}</span>
                  <span className="font-semibold tabular-nums text-slate-950">
                    {[...byCur.entries()].map(([c, v]) => money(v, c)).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
            {counts.map(([s, n]) => (
              <Badge key={s} tone={s === "approved" ? "green" : s === "pending" ? "amber" : "gray"}>
                {s}: {n}
              </Badge>
            ))}
          </div>
        </Card>
      </div>

      <Section title="Approved payment ledger" hint="Paginated recognized-revenue ledger across all organizations.">
        <Table head={["Date", "Organization", "Plan", "Amount", "Reference"]}>
          {rows.slice((page - 1) * pageSize, page * pageSize).map((r, i) => (
            <tr key={i}>
              <td className="text-ink-soft">{fmtDate(r.created_at)}</td>
              <td className="font-medium text-evergreen-950">{(r.organizations as { name?: string } | null)?.name ?? "—"}</td>
              <td>{(r.plans as { name?: string } | null)?.name ?? "—"} <span className="text-ink-soft">({r.billing_period})</span></td>
              <td className="font-semibold tabular-nums">{money(r.amount_cents, r.currency)}</td>
              <td className="font-mono text-xs">{r.transaction_ref}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={5} className="px-4 py-8 text-center text-ink-soft">No approved payments yet.</td></tr>
          )}
        </Table>
        <PageNavigation
          page={page}
          pageSize={pageSize}
          total={rows.length}
          pathname="/admin/revenue"
          label="approved payments"
        />
      </Section>
    </>
  );
}
