"use client";

/**
 * Certificate registry + archive: search, status/competition filters, full
 * record columns, and per-record actions (open PDF, overlay, print record,
 * reprint audit, photo attach, revoke, audit history).
 */
import { useCallback, useEffect, useState } from "react";
import { useFormatting } from "@/components/formatting/FormattingProvider";
import { PhotoCropModal } from "./PhotoCropModal";

interface CertRecord {
  id: string;
  certificate_number: string;
  student_name: string;
  class_name: string | null;
  competition_name: string;
  phase_title: string | null;
  season: string | null;
  score: number | null;
  rank: number | null;
  distinction: string;
  status: string;
  kind: string;
  photo_path: string | null;
  pdf_path: string | null;
  overlay_path: string | null;
  public_download_used_at: string | null;
  printed_at: string | null;
  issued_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface AuditEvent {
  id: string;
  action: string;
  actor: string;
  actor_kind: string;
  created_at: string;
  metadata: Record<string, unknown> | null;
}

const STATUS_TONE: Record<string, string> = {
  prepared: "bg-slate-100 text-slate-600",
  awaiting_results: "bg-amber-50 text-amber-700",
  generated: "bg-sky-50 text-sky-700",
  issued: "bg-emerald-50 text-emerald-700",
  printed: "bg-indigo-50 text-indigo-700",
  publicly_downloaded: "bg-gold-50 text-gold-800",
  reissued: "bg-purple-50 text-purple-700",
  revoked: "bg-red-50 text-red-700",
};

const STATUS_FILTERS = ["", "issued", "printed", "publicly_downloaded", "revoked", "prepared"];

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body;
}

export function RegistryTable() {
  const { date: fmtDate, dateTime: fmtDateTime } = useFormatting();
  const [rows, setRows] = useState<CertRecord[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CertRecord | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [cropping, setCropping] = useState<{ cert: CertRecord; file: File } | null>(null);

  const notify = (tone: "ok" | "err", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 6000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (status) params.set("status", status);
      const body = await api<{ certificates: CertRecord[] }>(`/api/certificates/registry?${params.toString()}`);
      setRows(body.certificates);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Registry failed to load.");
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => load().catch(() => undefined), q ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load, q]);

  const openDetail = async (cert: CertRecord) => {
    setSelected(cert);
    try {
      const body = await api<{ audit: AuditEvent[] }>(`/api/certificates/${cert.id}`);
      setAudit(body.audit);
    } catch {
      setAudit([]);
    }
  };

  const action = async (path: string, method: "POST" = "POST", okMessage?: string) => {
    setBusy(true);
    try {
      await api(path, { method, body: method === "POST" ? JSON.stringify({ reason: "Reprint requested from registry" }) : undefined });
      if (okMessage) notify("ok", okMessage);
      await load();
      if (selected) {
        const fresh = (await api<{ certificates: CertRecord[] }>("/api/certificates/registry")).certificates.find(
          (c) => c.id === selected.id,
        );
        if (fresh) setSelected(fresh);
      }
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const attachPhoto = async (cert: CertRecord, file: File) => {
    const form = new FormData();
    form.set("photo", file);
    setBusy(true);
    try {
      const res = await fetch(`/api/certificates/${cert.id}/photo`, { method: "POST", body: form });
      const body = (await res.json().catch(() => ({}))) as { error?: string; regenerated?: boolean };
      if (!res.ok) throw new Error(body.error || "Upload failed.");
      notify("ok", body.regenerated ? "Photo attached and PDFs regenerated." : "Photo attached.");
      await load();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (cert: CertRecord) => {
    const reason = window.prompt("Revocation reason (recorded in the audit trail):");
    if (!reason || reason.trim().length < 4) return;
    setBusy(true);
    try {
      await api(`/api/certificates/${cert.id}/revoke`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      notify("ok", "Certificate revoked — it is now invalid on the public portal.");
      await load();
      setSelected(null);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Revocation failed.");
    } finally {
      setBusy(false);
    }
  };

  const open = (url: string) => window.open(url, "_blank", "noopener");

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`rounded-lg px-4 py-2.5 text-sm ${
            notice.tone === "ok" ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-red-50 text-red-700 ring-1 ring-red-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <input
          className="w-72 rounded-md border border-slate-300 px-3 py-2 text-sm"
          placeholder="Search number, student or competition…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((value) => (
            <button
              key={value || "all"}
              type="button"
              onClick={() => setStatus(value)}
              className={`rounded-full px-3 py-1 text-xs ${
                status === value ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {value ? value.replace(/_/g, " ") : "All"}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => load().catch(() => undefined)} className="ml-auto text-xs text-slate-500 hover:text-slate-700">
          Refresh
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Student</th>
              <th className="px-4 py-3 font-medium">Class</th>
              <th className="px-4 py-3 font-medium">Competition</th>
              <th className="px-4 py-3 font-medium">Phase</th>
              <th className="px-4 py-3 font-medium">Season</th>
              <th className="px-4 py-3 font-medium">Score</th>
              <th className="px-4 py-3 font-medium">Rank</th>
              <th className="px-4 py-3 font-medium">Distinction</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Public DL</th>
              <th className="px-4 py-3 font-medium">Printed</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading && (
              <tr>
                <td colSpan={14} className="px-4 py-6 text-center text-slate-500">
                  Loading registry…
                </td>
              </tr>
            )}
            {!loading && !rows.length && (
              <tr>
                <td colSpan={14} className="px-4 py-6 text-center text-slate-500">
                  No certificates match this view.
                </td>
              </tr>
            )}
            {rows.map((cert) => (
              <tr key={cert.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5 font-mono">{cert.certificate_number}</td>
                <td className="px-4 py-2.5 font-medium text-slate-900">{cert.student_name || "—"}</td>
                <td className="px-4 py-2.5">{cert.class_name ?? "—"}</td>
                <td className="px-4 py-2.5">{cert.competition_name}</td>
                <td className="px-4 py-2.5">{cert.phase_title ?? "—"}</td>
                <td className="px-4 py-2.5">{cert.season ?? "—"}</td>
                <td className="px-4 py-2.5">{cert.score ?? "—"}</td>
                <td className="px-4 py-2.5">{cert.rank ?? "—"}</td>
                <td className="px-4 py-2.5">{cert.distinction}</td>
                <td className="px-4 py-2.5">
                  <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${STATUS_TONE[cert.status] ?? "bg-slate-100 text-slate-600"}`}>
                    {cert.status.replace(/_/g, " ")}
                  </span>
                </td>
                <td className="px-4 py-2.5">{cert.kind === "preprint" ? "Option A" : "Live"}</td>
                <td className="px-4 py-2.5">
                  {cert.public_download_used_at ? (
                    <span className="text-emerald-700" title={fmtDateTime(cert.public_download_used_at)}>
                      used ✓
                    </span>
                  ) : (
                    <span className="text-slate-400">unused</span>
                  )}
                </td>
                <td className="px-4 py-2.5">{cert.printed_at ? fmtDate(cert.printed_at) : "—"}</td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      disabled={!cert.pdf_path}
                      onClick={() => open(`/api/certificates/${cert.id}/pdf`)}
                      className="rounded border border-slate-200 px-1.5 py-0.5 disabled:opacity-40"
                    >
                      Open
                    </button>
                    <button type="button" onClick={() => openDetail(cert)} className="rounded border border-slate-200 px-1.5 py-0.5">
                      Details
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={() => setSelected(null)}>
          <div
            className="h-full w-full max-w-lg overflow-y-auto bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-sm font-semibold text-slate-900">{selected.certificate_number}</p>
                <p className="text-sm text-slate-600">{selected.student_name || "— unnamed —"}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-700">
                ✕
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {[
                ["Competition", selected.competition_name],
                ["Phase", selected.phase_title ?? "—"],
                ["Season", selected.season ?? "—"],
                ["Class", selected.class_name ?? "—"],
                ["Distinction", selected.distinction],
                ["Score", selected.score != null ? String(selected.score) : "—"],
                ["Rank", selected.rank != null ? String(selected.rank) : "—"],
                ["Status", selected.status.replace(/_/g, " ")],
                ["Issued", selected.issued_at ? fmtDateTime(selected.issued_at) : "—"],
                ["Printed", selected.printed_at ? fmtDateTime(selected.printed_at) : "—"],
                ["Public download", selected.public_download_used_at ? `used ${fmtDateTime(selected.public_download_used_at)}` : "not used yet"],
                ["Revoked", selected.revoked_at ? fmtDateTime(selected.revoked_at) : "—"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] uppercase tracking-wide text-slate-400">{label}</dt>
                  <dd className="font-medium text-slate-700">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!selected.pdf_path || busy}
                onClick={() => {
                  open(`/api/certificates/${selected.id}/pdf`);
                  action(`/api/certificates/${selected.id}/print`, "POST", "Print recorded.");
                }}
                className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                🖨 Print (records status)
              </button>
              <button
                type="button"
                disabled={!selected.overlay_path}
                onClick={() => open(`/api/certificates/${selected.id}/overlay?calibration=1`)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Overlay + calibration
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => action(`/api/certificates/${selected.id}/reprint`, "POST", "Reprint logged (public counter untouched).")}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Admin reprint (logged)
              </button>
              <label className="cursor-pointer rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
                Attach photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) setCropping({ cert: selected, file });
                  }}
                />
              </label>
              {selected.status !== "revoked" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => revoke(selected)}
                  className="rounded-md border border-red-200 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  Revoke
                </button>
              )}
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Authenticity audit</h3>
              <ol className="mt-2 space-y-2">
                {audit.map((event) => (
                  <li key={event.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <span className="font-medium text-slate-800">{event.action.replace(/_/g, " ")}</span>
                    <span className="text-slate-500"> · {event.actor}</span>
                    <div className="text-[11px] text-slate-400">{fmtDateTime(event.created_at)}</div>
                  </li>
                ))}
                {!audit.length && <li className="text-xs text-slate-400">No audit events.</li>}
              </ol>
            </div>
          </div>
        </div>
      )}

      {cropping && (
        <PhotoCropModal
          file={cropping.file}
          aspect={0.8}
          onCancel={() => setCropping(null)}
          onCropped={(file) => {
            const cert = cropping.cert;
            setCropping(null);
            attachPhoto(cert, file);
          }}
        />
      )}
    </div>
  );
}
