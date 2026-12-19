"use client";

/**
 * Option A — pre-print + automatic leaderboard fill.
 * 1) Prepare numbered positions for a competition/phase/grade.
 * 2) Print the static pre-print PDF (names/scores blank).
 * 3) After finalization, complete the batch from the OFFICIAL leaderboard.
 * 4) Print the mandatory variable-data overlay (optionally with the
 *    calibration page) — the background is never printed twice.
 */
import { useCallback, useEffect, useState } from "react";
import { useFormatting } from "@/components/formatting/FormattingProvider";

interface Source {
  id: string;
  label: string;
  competition_name: string;
  phase_title: string | null;
  class_name: string | null;
  season: string | null;
  session_id: string | null;
  finalized: boolean;
  session_status: string | null;
}

interface TemplateRow {
  id: string;
  name: string;
  is_default: boolean;
}

interface PreparedPosition {
  rank: number;
  distinction: string;
  certificate_id: string;
  certificate_number: string;
}

interface BatchRow {
  id: string;
  competition_name: string;
  phase_title: string | null;
  class_name: string | null;
  season: string | null;
  status: string;
  photo_enabled: boolean;
  created_at: string;
  positions: PreparedPosition[];
}

interface CertRow {
  id: string;
  certificate_number: string;
  rank: number;
  distinction: string;
  student_name: string;
  status: string;
  pdf_path: string | null;
  overlay_path: string | null;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body;
}

export function PrePrintFlow() {
  const { date: fmtDate } = useFormatting();
  const [sources, setSources] = useState<Source[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [positions, setPositions] = useState(10);
  const [openBatch, setOpenBatch] = useState<string | null>(null);
  const [batchCerts, setBatchCerts] = useState<CertRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const notify = (tone: "ok" | "err", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 6000);
  };

  const refreshBatches = useCallback(async () => {
    const body = await api<{ batches: BatchRow[] }>("/api/certificates/batches");
    setBatches(body.batches);
  }, []);

  const loadBatch = useCallback(async (id: string) => {
    const body = await api<{ batch: BatchRow; certificates: CertRow[] }>(`/api/certificates/batches/${id}`);
    setBatchCerts(body.certificates);
    setOpenBatch(id);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [src, tpl] = await Promise.all([
          api<{ sources: Source[] }>("/api/certificates/sources"),
          api<{ templates: TemplateRow[] }>("/api/certificates/templates"),
        ]);
        setSources(src.sources);
        setTemplates(tpl.templates);
        setSourceId(src.sources[0]?.id ?? "");
        setTemplateId(tpl.templates[0]?.id ?? "");
        await refreshBatches();
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to load.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const source = sources.find((s) => s.id === sourceId) ?? null;

  const prepare = async () => {
    setBusy(true);
    try {
      const body = await api<{ batchId: string }>("/api/certificates/batches", {
        method: "POST",
        body: JSON.stringify({ source_id: sourceId, template_id: templateId, positions }),
      });
      await refreshBatches();
      await loadBatch(body.batchId);
      notify("ok", `Prepared ${positions} numbered positions. Print the pre-print PDF next.`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Preparation failed.");
    } finally {
      setBusy(false);
    }
  };

  const complete = async (batchId: string) => {
    setBusy(true);
    try {
      const result = await api<{ generated: number; skipped: number; entries: number }>(
        `/api/certificates/batches/${batchId}/complete`,
        { method: "POST" },
      );
      await refreshBatches();
      await loadBatch(batchId);
      notify(
        "ok",
        `Issued ${result.generated} certificate(s) from the official leaderboard (${result.entries} ranked entr${result.entries === 1 ? "y" : "ies"}${result.skipped ? `, ${result.skipped} skipped` : ""}).`,
      );
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Completion failed.");
    } finally {
      setBusy(false);
    }
  };

  const openPdf = (url: string) => {
    window.open(url, "_blank", "noopener");
  };

  const printPdf = async (url: string) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("PDF could not be loaded.");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.src = objectUrl;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      };
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Print failed — use Download instead.");
    }
  };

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

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">1 · Prepare a production batch</h2>
        <p className="mt-1 text-xs text-slate-500">
          Pick the competition (event → phase → grade), a saved template and how many ranked positions to prepare.
          Each position receives its unique certificate number up-front so it can be printed before results exist.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <label className="text-xs font-medium text-slate-600">
            Competition source
            <select
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 text-sm"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
            >
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.finalized ? " ✓ final" : ""}
                </option>
              ))}
              {!sources.length && <option value="">No competitions yet</option>}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600">
            Template
            <select
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 text-sm"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.is_default ? " (default)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600">
            Positions (top N)
            <input
              type="number"
              min={1}
              max={100}
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 text-sm"
              value={positions}
              onChange={(e) => setPositions(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={prepare}
              disabled={busy || !sourceId || !templateId}
              className="w-full rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Prepare batch
            </button>
          </div>
        </div>
        {source && !source.finalized && (
          <p className="mt-2 rounded bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
            This competition is still running ({source.session_status ?? "live"}). You can print pre-print sheets now;
            completing with results becomes available once it ends.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Production batches</h2>
          <button type="button" onClick={() => refreshBatches().catch(() => undefined)} className="text-xs text-slate-500 hover:text-slate-700">
            Refresh
          </button>
        </div>
        {!batches.length ? (
          <p className="px-4 py-6 text-sm text-slate-500">No batches yet — prepare one above.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {batches.map((batch) => (
              <li key={batch.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {batch.competition_name}
                      {batch.phase_title ? ` · ${batch.phase_title}` : ""}
                      {batch.class_name ? ` · ${batch.class_name}` : ""}
                      {batch.season ? ` · ${batch.season}` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      {Array.isArray(batch.positions) ? batch.positions.length : 0} positions · status{" "}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          batch.status === "completed" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {batch.status}
                      </span>{" "}
                      · prepared {fmtDate(batch.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => openPdf(`/api/certificates/batches/${batch.id}/preprint`)}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-50"
                    >
                      ⬇ Pre-print PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => printPdf(`/api/certificates/batches/${batch.id}/preprint`)}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-50"
                    >
                      🖨 Print pre-print
                    </button>
                    <button
                      type="button"
                      onClick={() => complete(batch.id)}
                      disabled={busy}
                      className="rounded-md bg-slate-900 px-2.5 py-1.5 font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                      title="Consumes the finalized official leaderboard"
                    >
                      Fill from finalized results
                    </button>
                    <button
                      type="button"
                      onClick={() => openPdf(`/api/certificates/batches/${batch.id}/overlay`)}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-50"
                    >
                      ⬇ Overlay PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => openPdf(`/api/certificates/batches/${batch.id}/overlay?calibration=1`)}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-50"
                      title="Appends the alignment test page"
                    >
                      Overlay + calibration
                    </button>
                    <button
                      type="button"
                      onClick={() => printPdf(`/api/certificates/batches/${batch.id}/overlay`)}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-50"
                    >
                      🖨 Print overlay
                    </button>
                    <button
                      type="button"
                      onClick={() => (openBatch === batch.id ? setOpenBatch(null) : loadBatch(batch.id).catch(() => undefined))}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-50"
                    >
                      {openBatch === batch.id ? "Hide positions" : "Positions"}
                    </button>
                  </div>
                </div>

                {openBatch === batch.id && (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                    <table className="min-w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2 font-medium">Pos.</th>
                          <th className="px-3 py-2 font-medium">Distinction</th>
                          <th className="px-3 py-2 font-medium">Number</th>
                          <th className="px-3 py-2 font-medium">Student</th>
                          <th className="px-3 py-2 font-medium">Status</th>
                          <th className="px-3 py-2 font-medium">Outputs</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {batchCerts.map((cert) => (
                          <tr key={cert.id}>
                            <td className="px-3 py-2">{cert.rank}</td>
                            <td className="px-3 py-2">{cert.distinction}</td>
                            <td className="px-3 py-2 font-mono">{cert.certificate_number}</td>
                            <td className="px-3 py-2">{cert.student_name || <span className="text-slate-400">— blank until results —</span>}</td>
                            <td className="px-3 py-2">{cert.status}</td>
                            <td className="px-3 py-2">
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={!cert.pdf_path}
                                  onClick={() => openPdf(`/api/certificates/${cert.id}/pdf`)}
                                  className="rounded border border-slate-200 px-1.5 py-0.5 disabled:opacity-40"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  disabled={!cert.overlay_path}
                                  onClick={() => openPdf(`/api/certificates/${cert.id}/overlay`)}
                                  className="rounded border border-slate-200 px-1.5 py-0.5 disabled:opacity-40"
                                >
                                  Overlay
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
