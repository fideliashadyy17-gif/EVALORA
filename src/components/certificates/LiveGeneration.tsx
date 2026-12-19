"use client";

/**
 * Option B — live certificate generation for the ceremony.
 * The official finalized leaderboard is loaded first (never provisional),
 * the organizer picks a student, optionally attaches a photo taken on the
 * spot, and the complete branded PDF is generated for immediate print.
 */
import { useEffect, useRef, useState } from "react";
import { PhotoCropModal } from "./PhotoCropModal";

interface Source {
  id: string;
  label: string;
  finalized: boolean;
  session_status: string | null;
  session_id: string | null;
}

interface TemplateRow {
  id: string;
  name: string;
  is_default: boolean;
}

interface Entry {
  participant_id: string;
  display_name: string;
  student_name: string;
  score: number;
  rank: number;
  student_id: string | null;
}

interface GeneratedCert {
  id: string;
  certificate_number: string;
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

export function LiveGeneration() {
  const [sources, setSources] = useState<Source[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [photos, setPhotos] = useState<Record<string, File>>({});
  const [cropping, setCropping] = useState<{ participant_id: string; file: File } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [lastCert, setLastCert] = useState<GeneratedCert | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const notify = (tone: "ok" | "err", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 7000);
  };

  useEffect(() => {
    (async () => {
      try {
        const [src, tpl] = await Promise.all([
          api<{ sources: Source[] }>("/api/certificates/sources"),
          api<{ templates: TemplateRow[] }>("/api/certificates/templates"),
        ]);
        const finalized = src.sources.filter((s) => s.finalized && s.session_id);
        setSources(finalized);
        setTemplates(tpl.templates);
        setSourceId(finalized[0]?.id ?? "");
        setTemplateId(tpl.templates[0]?.id ?? "");
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to load.");
      }
    })();
  }, []);

  const loadBoard = async (id: string) => {
    if (!id) return;
    setLoadingBoard(true);
    setEntries([]);
    try {
      const body = await api<{ leaderboard: { entries: Entry[] } }>("/api/certificates/leaderboard", {
        method: "POST",
        body: JSON.stringify({ source_id: id }),
      });
      setEntries(body.leaderboard.entries);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Leaderboard could not be loaded.");
    } finally {
      setLoadingBoard(false);
    }
  };

  useEffect(() => {
    if (sourceId) loadBoard(sourceId).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId]);

  const generate = async (entry: Entry) => {
    setBusyKey(entry.participant_id);
    try {
      let photoPath: string | null = null;
      const file = photos[entry.participant_id];
      if (file) {
        // Upload the photo first (client-side crop happens before selection in
        // the picker; here we store the chosen file as-is).
        const form = new FormData();
        form.set("kind", "custom");
        form.set("file", file);
        const res = await fetch("/api/certificates/settings/signature", { method: "POST", body: form });
        const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
        if (!res.ok || !body.path) throw new Error(body.error || "Photo upload failed.");
        photoPath = body.path;
      }

      const cert = await api<GeneratedCert>("/api/certificates/live", {
        method: "POST",
        body: JSON.stringify({
          source_id: sourceId,
          template_id: templateId,
          participant_id: entry.participant_id,
          photo_path: photoPath,
        }),
      });
      setLastCert(cert);
      notify("ok", `Certificate ${cert.certificate_number} generated for ${entry.student_name}.`);
      // Print immediately for the ceremony.
      window.open(`/api/certificates/${cert.id}/pdf`, "_blank", "noopener");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const printLast = () => {
    if (lastCert) window.open(`/api/certificates/${lastCert.id}/pdf`, "_blank", "noopener");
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

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3">
        <label className="text-xs font-medium text-slate-600">
          Finalized competition
          <select
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 text-sm"
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
            {!sources.length && <option value="">No finalized competitions</option>}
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
        <div className="flex items-end justify-between gap-2">
          <p className="text-[11px] leading-snug text-slate-500">
            Only finalized official rankings are shown. Generate opens the print dialog automatically.
          </p>
          {lastCert && (
            <button
              type="button"
              onClick={printLast}
              className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
            >
              Re-print last
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Rank</th>
              <th className="px-4 py-3 font-medium">Student</th>
              <th className="px-4 py-3 font-medium">Score</th>
              <th className="px-4 py-3 font-medium">Photo (optional)</th>
              <th className="px-4 py-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loadingBoard && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-500">
                  Loading the finalized leaderboard…
                </td>
              </tr>
            )}
            {!loadingBoard && !entries.length && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-500">
                  No finalized participants for this source yet.
                </td>
              </tr>
            )}
            {entries.map((entry) => {
              const file = photos[entry.participant_id];
              return (
                <tr key={entry.participant_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                      {entry.rank}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{entry.student_name}</td>
                  <td className="px-4 py-3 text-slate-600">{entry.score}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => fileInputs.current[entry.participant_id]?.click()}
                        className="rounded-md border border-slate-300 px-2 py-1 hover:bg-slate-50"
                      >
                        {file ? `📎 ${file.name.slice(0, 14)}` : "Add photo"}
                      </button>
                      {file && (
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => {
                              const next = { ...prev };
                              delete next[entry.participant_id];
                              return next;
                            })
                          }
                          className="text-slate-400 hover:text-red-600"
                        >
                          ✕
                        </button>
                      )}
                      <input
                        ref={(el) => {
                          fileInputs.current[entry.participant_id] = el;
                        }}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        capture="user"
                        onChange={(e) => {
                          const chosen = e.target.files?.[0];
                          if (chosen) setCropping({ participant_id: entry.participant_id, file: chosen });
                          e.target.value = "";
                        }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => generate(entry)}
                      disabled={busyKey === entry.participant_id || !templateId}
                      className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {busyKey === entry.participant_id ? "Generating…" : "Generate & print"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {cropping && (
        <PhotoCropModal
          file={cropping.file}
          aspect={0.8}
          onCancel={() => setCropping(null)}
          onCropped={(file) => {
            setPhotos((prev) => ({ ...prev, [cropping.participant_id]: file }));
            setCropping(null);
          }}
        />
      )}
    </div>
  );
}
