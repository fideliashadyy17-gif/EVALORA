import { AdminBreadcrumbs } from "@/components/admin/AdminPage";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { getPaymentConfig } from "@/lib/admin";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProofUrl, reviewPayment } from "../../actions";
import { setPaymentStatusAdmin, updatePayment } from "../../actions/payments";
import { ConfirmField, Notice, Section, StatusBadge, Table } from "../../ui";
import { requestFormatter } from "@/lib/formattingRequest";
import { PAYMENT_PROOF_ACCEPT } from "@/lib/security/fileSniff";

export const metadata: Metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

export default async function PaymentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  await requireSuperAdmin();
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the platform-wide scope.
  const { date: fmtDate, dateTime: fmtDateTime, money } = await requestFormatter(null);
  const { id } = await params;
  const sp = await searchParams;
  const admin = createAdminClient();

  const [{ data: p }, { data: plans }, config, { data: trail }] = await Promise.all([
    admin
      .from("payment_requests")
      .select("*, plans(name), organizations(id, name), submitter:profiles!payment_requests_submitted_by_fkey(full_name, email), reviewer:profiles!payment_requests_reviewed_by_fkey(full_name, email)")
      .eq("id", id)
      .maybeSingle(),
    admin.from("plans").select("id, name").order("sort"),
    getPaymentConfig(),
    admin.from("audit_logs").select("action, created_at, metadata, profiles(email)").eq("entity_id", id).order("created_at", { ascending: false }).limit(30),
  ]);
  if (!p) notFound();

  const proofUrl = p.proof_url ? await getProofUrl(p.proof_url) : null;
  const org = p.organizations as unknown as { id: string; name: string } | null;
  const submitter = p.submitter as unknown as { full_name: string | null; email: string } | null;
  const reviewer = p.reviewer as unknown as { full_name: string | null; email: string } | null;

  return (
    <>
      <AdminBreadcrumbs
        items={[
          { label: "Super Admin", href: "/admin" },
          { label: "Payments", href: "/admin/payments" },
          { label: p.transaction_ref },
        ]}
        action={
          <Link href="/admin/revenue" className="rounded-md bg-slate-100 px-2 py-1 font-medium text-teal-800 transition hover:bg-slate-200">
            Recognized revenue report →
          </Link>
        }
      />
      <Notice
        ok={sp.ok}
        e={sp.e}
        messages={{
          "proof-type": "Unsupported or corrupted receipt file. Upload a real PNG, JPEG, WebP, PDF or HEIC photo.",
          "proof-size": "The receipt exceeds the 10 MB limit.",
          recorded: "Payment recorded.",
          saved: "Payment updated (before/after values are in the audit trail).",
          status_refunded: "Payment marked refunded.",
          status_cancelled: "Payment record cancelled.",
          status_pending: "Payment moved back to pending.",
          status_rejected: "Payment rejected.",
          confirm: "Tick the confirmation box for status changes.",
          status: "That status change is not available here.",
          duplicate_ref: "That transaction reference is already used by another payment for this organization — the change was not saved.",
          failed: "The change could not be saved. Please check the values and try again.",
        }}
      />

      <Card className="relative overflow-hidden border-slate-900/[0.1] p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-20px_rgba(15,23,42,0.16)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#0c121a] via-[#0f766e] to-[#c9a227]"
        />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-800">Payment Transaction Record</p>
            <h1 className="mt-1 font-display text-3xl font-semibold tabular-nums text-slate-950">{money(p.amount_cents, p.currency)}</h1>
            <p className="mt-1 text-sm text-ink-soft">
              Ref <span className="font-mono font-semibold text-evergreen-800">{p.transaction_ref}</span> · {p.method ?? "—"} ·{" "}
              {org && <Link href={`/admin/organizations/${org.id}?tab=subscription`} className="font-medium text-evergreen-700 underline-offset-2 hover:underline">{org.name}</Link>}
              {(p.plans as unknown as { name: string } | null)?.name ? ` → ${(p.plans as unknown as { name: string }).name} (${p.billing_period})` : " · no plan attached"}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              Source: <span className="capitalize">{p.source ?? "portal"}</span>
              {p.payer_name && <> · Payer: {p.payer_name}</>}
              {p.paid_at && <> · Paid {fmtDate(p.paid_at)}</>}
              {" "}· Recorded {fmtDateTime(p.created_at)} by {submitter?.full_name || submitter?.email || "system"}
              {reviewer && <> · Reviewed by {reviewer.full_name || reviewer.email} {p.reviewed_at ? `on ${fmtDateTime(p.reviewed_at)}` : ""}</>}
            </p>
            {p.description && <p className="mt-2 text-sm text-ink">{p.description}</p>}
            {proofUrl && (
              <a href={proofUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-medium text-evergreen-700 underline underline-offset-2">
                View / download payment proof ↗
              </a>
            )}
          </div>
          <StatusBadge status={p.status} />
        </div>

        {p.status === "pending" && (
          <form action={reviewPayment} className="mt-5 flex flex-wrap items-end gap-2 border-t border-evergreen-900/10 pt-4">
            <input type="hidden" name="id" value={id} />
            <Field label="Note / rejection reason" className="min-w-56 flex-1"><Input name="note" placeholder="Visible to the organization on rejection" /></Field>
            <Button type="submit" name="decision" value="approve" variant="gold">✓ Approve{p.plan_id ? " & activate subscription" : ""}</Button>
            <Button type="submit" name="decision" value="reject" variant="danger">✕ Reject</Button>
          </form>
        )}
      </Card>

      <Section title="Edit record" hint="Every edit is written to the audit trail with before/after values. Moving a pending payment to approved activates its plan once.">
        <Card className="p-6">
          <form action={updatePayment} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="id" value={id} />
            <Field label="Payer name"><Input name="payer_name" defaultValue={p.payer_name ?? ""} /></Field>
            <Field label="Amount"><Input name="amount" type="number" step="0.01" min={0} defaultValue={(p.amount_cents / 100).toFixed(2)} /></Field>
            <Field label="Currency">
              <Select name="currency" defaultValue={p.currency}>
                {config.currencies.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                {!config.currencies.includes(p.currency) && <option value={p.currency}>{p.currency}</option>}
              </Select>
            </Field>
            <Field label="Method">
              <Select name="method" defaultValue={p.method ?? config.methods[0]}>
                {config.methods.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
                {p.method && !config.methods.includes(p.method) && <option value={p.method}>{p.method}</option>}
              </Select>
            </Field>
            <Field label="Transaction reference"><Input name="transaction_ref" defaultValue={p.transaction_ref} /></Field>
            <Field label="Payment date"><Input name="paid_at" type="date" defaultValue={p.paid_at ? String(p.paid_at).slice(0, 10) : ""} /></Field>
            <Field label="Related plan">
              <Select name="plan_id" defaultValue={p.plan_id ?? ""}>
                <option value="">— No plan —</option>
                {(plans ?? []).map((pl) => (
                  <option key={pl.id} value={pl.id}>{pl.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select name="status" defaultValue={p.status}>
                {["pending", "approved", "rejected", "expired", "refunded", "cancelled"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Replace proof"><Input name="proof" type="file" accept={PAYMENT_PROOF_ACCEPT} /></Field>
            <Field label="Description"><Input name="description" defaultValue={p.description ?? ""} /></Field>
            <Field label="Administrative notes" className="sm:col-span-2"><Textarea name="admin_note" rows={2} defaultValue={p.admin_note ?? ""} /></Field>
            <div className="sm:col-span-2"><Button type="submit">Save payment</Button></div>
          </form>
        </Card>
      </Section>

      {p.status !== "pending" && (
        <Section title="Refund / cancel">
          <Card className="p-6">
            <form action={setPaymentStatusAdmin} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="id" value={id} />
              <Field label="New status">
                <Select name="status" defaultValue="refunded">
                  <option value="refunded">Refunded (money returned)</option>
                  <option value="cancelled">Cancelled (incorrect record)</option>
                  <option value="rejected">Rejected</option>
                  <option value="pending">Back to pending</option>
                </Select>
              </Field>
              <Field label="Reason note" className="min-w-[220px] flex-1"><Input name="note" placeholder="Why?" /></Field>
              <ConfirmField label="Confirm status change" />
              <Button type="submit" variant="danger">Apply</Button>
            </form>
          </Card>
        </Section>
      )}

      <Section title="Immutable audit trail">
        {(trail ?? []).length === 0 ? (
          <p className="text-sm text-ink-soft">No audit entries for this record yet.</p>
        ) : (
          <Table head={["When", "Action", "Actor", "Details"]}>
            {(trail ?? []).map((t, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap text-xs text-ink-soft">{fmtDateTime(t.created_at)}</td>
                <td className="font-medium">{t.action}</td>
                <td className="text-xs text-ink-soft">{(t.profiles as unknown as { email: string } | null)?.email ?? "system"}</td>
                <td className="max-w-[320px] truncate font-mono text-[11px] text-ink-soft">{JSON.stringify(t.metadata ?? {})}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </>
  );
}
