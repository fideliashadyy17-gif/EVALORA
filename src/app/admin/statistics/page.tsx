import { AdminMetricStrip } from "@/components/admin/AdminPage";
import {
  AreaTrendChart,
  DonutDistributionChart,
  SegmentedBarChart,
} from "@/components/charts/InteractiveCharts";
import { ExportButton } from "@/components/ExportTools";
import { Badge, Card, PageTitle } from "@/components/ui";
import { buildDailyTrend, computeWindowDelta } from "@/lib/analyticsHelpers";
import { requireSuperAdmin } from "@/lib/auth";
import { requestFormatter } from "@/lib/formattingRequest";
import { createAdminClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/utils";
import { Activity, Building2, CreditCard, FileCheck2, GraduationCap, Library, Trophy, Users } from "lucide-react";
import type { Metadata } from "next";
import { Section, Table } from "../ui";

export const metadata: Metadata = { title: "Platform statistics" };
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

const PALETTE = ["#0f172a", "#0f766e", "#c9a227", "#0284c7", "#475569", "#10b981", "#d97706", "#64748b"];

function countBy(rows: Row[] | null | undefined, key: string) {
  const out = new Map<string, number>();
  for (const row of rows ?? []) {
    const value = row[key] == null || row[key] === "" ? "—" : String(row[key]);
    out.set(value, (out.get(value) ?? 0) + 1);
  }
  return [...out.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function toSlices(rows: [string, number][], max = 6) {
  const top = rows.slice(0, max);
  const rest = rows.slice(max).reduce((s, [, v]) => s + v, 0);
  const list = top.map(([label, value], i) => ({
    id: `${label}-${i}`,
    label: label.replace(/_/g, " "),
    value,
    color: PALETTE[i % PALETTE.length],
  }));
  if (rest > 0) list.push({ id: "other", label: "other", value: rest, color: "#cbd5e1" });
  return list;
}

function Breakdown({ title, rows, total }: { title: string; rows: [string, number][]; total: number }) {
  return (
    <Card className="p-5">
      <h3 className="font-display text-[1rem] font-semibold tracking-tight text-slate-900">{title}</h3>
      <div className="mt-4 space-y-2.5">
        {rows.length === 0 && <p className="text-xs text-slate-500">No records yet.</p>}
        {rows.map(([label, count], idx) => {
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="font-medium capitalize text-slate-800">{label.replace(/_/g, " ")}</span>
                <span className="tabular-nums text-slate-500">
                  <strong className="text-slate-900">{count}</strong> · {pct}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: PALETTE[idx % PALETTE.length] }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export default async function PlatformStatisticsPage() {
  await requireSuperAdmin();
  const { money, number: fmtNum } = await requestFormatter(null);
  const admin = createAdminClient();
  const head = { count: "exact" as const, head: true };
  const count = async (table: string, apply?: (q: ReturnType<typeof admin.from>) => unknown) => {
    let q = admin.from(table).select("id", head);
    if (apply) q = apply(q as never) as typeof q;
    const { count } = await q;
    return count ?? 0;
  };

  // The permanent DEMO school is excluded from real platform metrics.
  const { data: demoOrg } = await admin.from("organizations").select("id").eq("is_demo", true).maybeSingle();
  const demoId = demoOrg?.id ?? null;
  const notDemo = (q: never) => (demoId ? (q as unknown as { neq: (c: string, v: string) => never }).neq("organization_id", demoId) : q);

  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [
    users, orgs, students, questions, quizzes, competitions, exams,
    orgRowsRaw, memberRowsRaw, studentRowsRaw, questionRowsRaw, quizRowsRaw,
    competitionRowsRaw, examRowsRaw, attemptRowsRaw, subscriptionRowsRaw, paymentRowsRaw, auditRows,
  ] = await Promise.all([
    count("profiles", (q) => (q as unknown as { not: (c: string, op: string, v: string) => unknown }).not("email", "ilike", "%@demo.evalora.example")),
    count("organizations", (q) => (q as unknown as { eq: (c: string, v: boolean) => unknown }).eq("is_demo", false)),
    count("students", notDemo as never), count("questions", notDemo as never),
    count("quizzes", notDemo as never), count("competitions", notDemo as never), count("exams", notDemo as never),
    admin.from("organizations").select("type, status, is_demo").limit(10000).then((r) => (r.data ?? []) as Row[]),
    admin.from("organization_members").select("role, status, organization_id").limit(20000).then((r) => (r.data ?? []) as Row[]),
    admin.from("students").select("status, organization_id").limit(20000).then((r) => (r.data ?? []) as Row[]),
    admin.from("questions").select("type, status, difficulty, organization_id").limit(20000).then((r) => (r.data ?? []) as Row[]),
    admin.from("quizzes").select("status, organization_id").limit(10000).then((r) => (r.data ?? []) as Row[]),
    admin.from("competitions").select("status, format, results_published, organization_id").limit(10000).then((r) => (r.data ?? []) as Row[]),
    admin.from("exams").select("status, organization_id").limit(10000).then((r) => (r.data ?? []) as Row[]),
    admin.from("exam_attempts").select("status, started_at, exams(organization_id)").limit(20000).then((r) => (r.data ?? []) as Row[]),
    admin.from("subscriptions").select("status, source, billing_period, organization_id").limit(10000).then((r) => (r.data ?? []) as Row[]),
    admin.from("payment_requests").select("status, source, amount_cents, currency, organization_id").limit(20000).then((r) => (r.data ?? []) as Row[]),
    admin.from("audit_logs").select("action, created_at").gte("created_at", since30).limit(20000).then((r) => (r.data ?? []) as Row[]),
  ]);

  const withoutDemo = (rows: Row[]) => (demoId ? rows.filter((r) => r.organization_id !== demoId) : rows);
  const orgRows = orgRowsRaw.filter((r) => r.is_demo !== true);
  const memberRows = withoutDemo(memberRowsRaw);
  const studentRows = withoutDemo(studentRowsRaw);
  const questionRows = withoutDemo(questionRowsRaw);
  const quizRows = withoutDemo(quizRowsRaw);
  const competitionRows = withoutDemo(competitionRowsRaw);
  const examRows = withoutDemo(examRowsRaw);
  const attemptRows = demoId
    ? attemptRowsRaw.filter((r) => (r.exams as { organization_id?: string } | null)?.organization_id !== demoId)
    : attemptRowsRaw;
  const subscriptionRows = withoutDemo(subscriptionRowsRaw);
  const paymentRows = withoutDemo(paymentRowsRaw);

  const verifiedByCurrency = new Map<string, number>();
  for (const p of paymentRows) {
    if (p.status === "approved") {
      const currency = String(p.currency ?? "USD");
      verifiedByCurrency.set(currency, (verifiedByCurrency.get(currency) ?? 0) + Number(p.amount_cents ?? 0));
    }
  }

  const auditTrend = buildDailyTrend(auditRows.map((r) => (r.created_at ? String(r.created_at) : null)), 30);
  const attemptTrend = buildDailyTrend(attemptRows.map((r) => (r.started_at ? String(r.started_at) : null)), 30);
  const auditDelta = computeWindowDelta(auditTrend, 7);
  const attemptDelta = computeWindowDelta(attemptTrend, 7);

  const exportRows: (string | number)[][] = [["Metric", "Breakdown", "Count"]];
  const push = (metric: string, rows: [string, number][]) => rows.forEach(([label, value]) => exportRows.push([metric, label, value]));
  push("Organizations by type", countBy(orgRows, "type"));
  push("Organization members by role", countBy(memberRows, "role"));
  push("Students by status", countBy(studentRows, "status"));
  push("Questions by type", countBy(questionRows, "type"));
  push("Competitions by status", countBy(competitionRows, "status"));
  push("Exam attempts by status", countBy(attemptRows, "status"));
  push("Subscriptions by source", countBy(subscriptionRows, "source"));
  push("Payments by status", countBy(paymentRows, "status"));

  const qTypeCols = countBy(questionRows, "type")
    .slice(0, 6)
    .map(([label, value], i) => ({
      id: label,
      label: label.replace(/_/g, " "),
      shortLabel: label.replace(/_/g, " ").split(" ")[0],
      value,
      color: PALETTE[i % PALETTE.length],
    }));

  return (
    <>
      <PageTitle
        eyebrow="Executive · Platform Analytics"
        title="Platform statistics"
        subtitle="Live operational intelligence across institutions, assessments, and verified commerce. The permanent DEMO school is excluded."
        action={<ExportButton filename="evalora-platform-statistics.csv" csv={toCsv(exportRows)} label="Export CSV" />}
      />

      <AdminMetricStrip
        columns={4}
        items={[
          { label: "Platform users", value: fmtNum(users), icon: <Users className="h-4 w-4" />, tone: "teal" },
          { label: "Organizations", value: fmtNum(orgs), icon: <Building2 className="h-4 w-4" />, tone: "default" },
          { label: "Students", value: fmtNum(students), icon: <GraduationCap className="h-4 w-4" />, tone: "default" },
          { label: "Questions", value: fmtNum(questions), icon: <Library className="h-4 w-4" />, tone: "emerald" },
          { label: "Quizzes", value: fmtNum(quizzes), icon: <Activity className="h-4 w-4" />, tone: "default" },
          { label: "Competitions", value: fmtNum(competitions), icon: <Trophy className="h-4 w-4" />, tone: "brass" },
          { label: "Examinations", value: fmtNum(exams), hint: `${fmtNum(attemptRows.length)} attempts`, icon: <FileCheck2 className="h-4 w-4" />, tone: "teal" },
          { label: "Payment records", value: fmtNum(paymentRows.length), icon: <CreditCard className="h-4 w-4" />, tone: "brass" },
        ]}
      />

      <Section title="30-day operational velocity" subtitle="Switch between daily examination attempts and immutable audit-log events (excluding DEMO).">
        <AreaTrendChart
          theme="admin"
          title="Trailing 30-day activity"
          series={[
            {
              id: "attempts",
              label: "Exam attempts",
              unit: "attempts",
              color: "#0f766e",
              points: attemptTrend,
              deltaLabel: attemptDelta?.label ?? null,
              deltaTone: attemptDelta?.tone,
            },
            {
              id: "audit",
              label: "Audit events",
              unit: "events",
              color: "#c9a227",
              points: auditTrend,
              deltaLabel: auditDelta?.label ?? null,
              deltaTone: auditDelta?.tone,
            },
          ]}
        />
      </Section>

      <Section title="Learning & assessment distributions">
        <div className="grid gap-4 lg:grid-cols-3">
          <DonutDistributionChart
            theme="admin"
            title="Examinations by status"
            centerLabel="Exams"
            slices={toSlices(countBy(examRows, "status"))}
          />
          <DonutDistributionChart
            theme="admin"
            title="Exam attempts by status"
            centerLabel="Attempts"
            slices={toSlices(countBy(attemptRows, "status"))}
          />
          <SegmentedBarChart
            theme="admin"
            title="Top question types"
            subtitle="Hover any bar for exact bank share."
            items={qTypeCols}
          />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Breakdown title="Questions by difficulty" rows={countBy(questionRows, "difficulty")} total={questionRows.length} />
          <Breakdown title="Quizzes by status" rows={countBy(quizRows, "status")} total={quizRows.length} />
          <Breakdown title="Competitions by status" rows={countBy(competitionRows, "status")} total={competitionRows.length} />
        </div>
      </Section>

      <Section title="Institutions & membership">
        <div className="grid gap-4 lg:grid-cols-3">
          <DonutDistributionChart
            theme="admin"
            title="Organizations by type"
            centerLabel="Orgs"
            slices={toSlices(countBy(orgRows, "type"))}
          />
          <DonutDistributionChart
            theme="admin"
            title="Members by role"
            centerLabel="Members"
            slices={toSlices(countBy(memberRows, "role"))}
          />
          <Breakdown title="Students by status" rows={countBy(studentRows, "status")} total={studentRows.length} />
        </div>
      </Section>

      <Section title="Commerce integrity" hint="Only approved payments are shown as verified revenue. Administrative grants remain separate from paid subscriptions.">
        <div className="grid gap-4 lg:grid-cols-3">
          <Breakdown title="Payments by status" rows={countBy(paymentRows, "status")} total={paymentRows.length} />
          <DonutDistributionChart
            theme="admin"
            title="Subscriptions by status"
            centerLabel="Subs"
            slices={toSlices(countBy(subscriptionRows, "status"))}
          />
          <DonutDistributionChart
            theme="admin"
            title="Subscriptions by source"
            centerLabel="Subs"
            slices={toSlices(countBy(subscriptionRows, "source"))}
          />
        </div>
        <div className="mt-4">
          <Table head={["Currency", "Verified approved revenue"]}>
            {[...verifiedByCurrency.entries()].length === 0 ? (
              <tr><td colSpan={2} className="text-center text-slate-500">No approved payments yet.</td></tr>
            ) : [...verifiedByCurrency.entries()].map(([currency, cents]) => (
              <tr key={currency}>
                <td><Badge tone="gold">{currency}</Badge></td>
                <td className="font-semibold tabular-nums">{money(cents, currency)}</td>
              </tr>
            ))}
          </Table>
        </div>
      </Section>
    </>
  );
}
