"use client";

/**
 * Certificate Designer — genuine visual editor: element list, true-A4 canvas
 * with drag/resize, contextual inspector, template save/duplicate/reuse,
 * distinction configuration, photo-area toggle and layer previews for the
 * pre-print / overlay two-layer print flow.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DEFAULT_DISTINCTIONS,
  defaultTemplateElements,
  type CertElement,
  type CertificateData,
  type Orientation,
} from "@/lib/certificates/types";
import { CertificateCanvas } from "./CertificateCanvas";
import { useFormatting } from "@/components/formatting/FormattingProvider";

interface TemplateRow {
  id: string;
  name: string;
  orientation: Orientation;
  photo_enabled: boolean;
  elements: CertElement[];
  distinctions: string[];
  is_default: boolean;
}

interface SettingsLike {
  organization_name: string;
  logo_url: string | null;
  director_name: string | null;
  director_title: string | null;
  head_name: string | null;
  head_title: string | null;
  director_signature_path: string | null;
  head_signature_path: string | null;
  stamp_path: string | null;
}

const uid = (prefix = "el") => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body;
}

export function CertificateDesigner() {
  const { date: fmtDate } = useFormatting();
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<TemplateRow, "id" | "is_default"> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Distinguishes "still loading" from "loaded and there are no templates yet"
  // so a fresh organisation can create its first template instead of being
  // stuck on the loading placeholder forever.
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<SettingsLike | null>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string | null>>({});
  const [layer, setLayer] = useState<"complete" | "preprint" | "overlay">("complete");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [newDistinction, setNewDistinction] = useState("");
  const customInputRef = useRef<HTMLInputElement>(null);

  const notify = (tone: "ok" | "err", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const resolveAssetUrl = useCallback(async (path: string): Promise<string | null> => {
    if (path.startsWith("http")) return path;
    try {
      const body = await api<{ url: string }>(`/api/certificates/asset?path=${encodeURIComponent(path)}`);
      return body.url;
    } catch {
      return null;
    }
  }, []);

  const loadAll = useCallback(async () => {
    const [{ templates: rows }, { settings: s }] = await Promise.all([
      api<{ templates: TemplateRow[] }>("/api/certificates/templates"),
      api<{ settings: SettingsLike }>("/api/certificates/settings"),
    ]);
    setTemplates(rows);
    setSettings(s);
    const current = rows[0] ?? null;
    setTemplateId(current?.id ?? null);
    setDraft(
      current
        ? {
            name: current.name,
            orientation: current.orientation,
            photo_enabled: current.photo_enabled,
            elements: current.elements,
            distinctions: current.distinctions.length ? current.distinctions : [...DEFAULT_DISTINCTIONS],
          }
        : null,
    );
    setLoaded(true);
    return { rows, s };
  }, []);

  useEffect(() => {
    loadAll().catch((err) => notify("err", err instanceof Error ? err.message : "Failed to load templates."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resolve private asset URLs for signatures/stamp/logo + custom artwork.
  useEffect(() => {
    if (!settings) return;
    let cancelled = false;
    (async () => {
      const next: Record<string, string | null> = { logo: settings.logo_url };
      for (const [key, path] of [
        ["director_signature", settings.director_signature_path],
        ["head_signature", settings.head_signature_path],
        ["stamp", settings.stamp_path],
      ] as const) {
        if (path) next[key] = await resolveAssetUrl(path);
      }
      for (const el of draft?.elements ?? []) {
        if (el.type === "image" && el.source === "custom" && el.customUrl) {
          next[`custom:${el.customUrl}`] = await resolveAssetUrl(el.customUrl);
        }
      }
      if (!cancelled) setAssetUrls((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
  }, [settings, draft?.elements, resolveAssetUrl]);

  const previewData: CertificateData = useMemo(
    () => ({
      student_name: "Ama Mensah",
      score: "92",
      rank: "1",
      distinction: draft?.distinctions?.[0] ?? "Champion",
      competition: "Inter-School Science Quiz",
      phase: "Grand Final",
      season: "2026/27",
      class: "Grade 10",
      certificate_number: "EVAL-ORG-2027-COMP-000001",
      organization: settings?.organization_name ?? "Your Organization",
      director: settings?.director_name ?? "Director",
      director_title: settings?.director_title ?? "Director",
      head: settings?.head_name ?? "Head of Department",
      head_title: settings?.head_title ?? "Head of Department",
      date: fmtDate(new Date()),
    }),
    [draft?.distinctions, settings, fmtDate],
  );

  const selected = draft?.elements.find((el) => el.id === selectedId) ?? null;

  const updateElement = useCallback((id: string, patch: Partial<CertElement>) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            elements: prev.elements.map((el) =>
              el.id === id ? ({ ...el, ...patch } as CertElement) : el,
            ),
          }
        : prev,
    );
  }, []);

  const removeElement = useCallback((id: string) => {
    setDraft((prev) => (prev ? { ...prev, elements: prev.elements.filter((el) => el.id !== id) } : prev));
    setSelectedId((current) => (current === id ? null : current));
  }, []);

  // Keyboard: arrow nudge + delete for the selected element.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (!selectedId || !draft) return;
      const step = event.shiftKey ? 10 : 1;
      const arrows: Record<string, [number, number]> = {
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
      };
      if (arrows[event.key]) {
        event.preventDefault();
        const el = draft.elements.find((e) => e.id === selectedId);
        if (!el || !("x" in el)) return;
        const [dx, dy] = arrows[event.key];
        updateElement(selectedId, { x: Math.max(0, el.x + dx), y: Math.max(0, el.y + dy) } as Partial<CertElement>);
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removeElement(selectedId);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectedId, draft, updateElement, removeElement]);

  const addElement = (element: CertElement) => {
    setDraft((prev) => (prev ? { ...prev, elements: [...prev.elements, element] } : prev));
    setSelectedId(element.id);
  };

  const handleAdd = (kind: string) => {
    if (!draft) return;
    const W = draft.orientation === "landscape" ? 841.89 : 595.28;
    const H = draft.orientation === "landscape" ? 595.28 : 841.89;
    switch (kind) {
      case "text":
        return addElement({
          id: uid(), type: "text", x: W / 2 - 150, y: H / 2 - 20, w: 300, h: 40,
          text: "New text", fontSize: 18, fontFamily: "serif", fontWeight: "regular",
          italic: false, color: "#111827", align: "center", lineHeight: 1.3, uppercase: false,
        });
      case "logo":
        return addElement({ id: uid(), type: "image", x: W / 2 - 45, y: 40, w: 90, h: 90, source: "logo", fit: "contain", opacity: 1, frame: false, radius: 0 });
      case "stamp":
        return addElement({ id: uid(), type: "image", x: W - 190, y: H - 190, w: 110, h: 110, source: "stamp", fit: "contain", opacity: 0.9, frame: false, radius: 0 });
      case "sig_director":
        return addElement({ id: uid(), type: "image", x: 90, y: H - 170, w: 160, h: 56, source: "director_signature", fit: "contain", opacity: 1, frame: false, radius: 0 });
      case "sig_head":
        return addElement({ id: uid(), type: "image", x: W - 250, y: H - 170, w: 160, h: 56, source: "head_signature", fit: "contain", opacity: 1, frame: false, radius: 0 });
      case "photo":
        return addElement({ id: uid(), type: "image", x: W - 210, y: 70, w: 140, h: 170, source: "photo", fit: "cover", opacity: 1, frame: true, radius: 8 });
      case "rect":
        return addElement({ id: uid(), type: "rect", x: W / 2 - 120, y: H / 2 - 60, w: 240, h: 120, fill: "#f8fafc", stroke: "#94a3b8", strokeWidth: 1, radius: 0 });
      case "line":
        return addElement({ id: uid(), type: "line", x: W / 2 - 120, y: H / 2, w: 240, h: 0, color: "#c9a227", strokeWidth: 1.5 });
      case "qr":
        return addElement({ id: uid(), type: "qr", x: W - 130, y: H - 130, w: 84, h: 84, color: "#0f172a" });
      default:
        return;
    }
  };

  const uploadCustom = async (file: File) => {
    const form = new FormData();
    form.set("kind", "custom");
    form.set("file", file);
    const res = await fetch("/api/certificates/settings/signature", { method: "POST", body: form });
    const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
    if (!res.ok || !body.path) throw new Error(body.error || "Upload failed.");
    const url = await resolveAssetUrl(body.path);
    setAssetUrls((prev) => ({ ...prev, [`custom:${body.path}`]: url }));
    addElement({
      id: uid(), type: "image", x: 120, y: 120, w: 160, h: 160,
      source: "custom", customUrl: body.path, fit: "contain", opacity: 1, frame: false, radius: 0,
    });
  };

  const selectTemplate = (id: string, known?: TemplateRow) => {
    // `known` carries the row straight from a create/duplicate response —
    // the `templates` closure still holds the pre-update list at that point.
    const row = known ?? templates.find((t) => t.id === id);
    if (!row) return;
    setTemplateId(row.id);
    setDraft({
      name: row.name,
      orientation: row.orientation,
      photo_enabled: row.photo_enabled,
      elements: row.elements,
      distinctions: row.distinctions.length ? row.distinctions : [...DEFAULT_DISTINCTIONS],
    });
    setSelectedId(null);
  };

  const save = async () => {
    if (!templateId || !draft) return;
    setBusy(true);
    try {
      await api(`/api/certificates/templates/${templateId}`, {
        method: "PUT",
        body: JSON.stringify(draft),
      });
      const rows = await api<{ templates: TemplateRow[] }>("/api/certificates/templates");
      setTemplates(rows.templates);
      notify("ok", "Template saved.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  };

  const createTemplate = async () => {
    setBusy(true);
    try {
      const body = await api<{ template: TemplateRow }>("/api/certificates/templates", {
        method: "POST",
        body: JSON.stringify({ name: `Certificate ${templates.length + 1}`, orientation: "landscape" }),
      });
      setTemplates((prev) => [body.template, ...prev]);
      selectTemplate(body.template.id, body.template);
      notify("ok", "New template created.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Could not create template.");
    } finally {
      setBusy(false);
    }
  };

  const duplicateTemplate = async () => {
    if (!templateId) return;
    setBusy(true);
    try {
      const body = await api<{ template: TemplateRow }>(`/api/certificates/templates/${templateId}/duplicate`, { method: "POST" });
      setTemplates((prev) => [body.template, ...prev]);
      selectTemplate(body.template.id, body.template);
      notify("ok", "Template duplicated.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Duplicate failed.");
    } finally {
      setBusy(false);
    }
  };

  const deleteTemplate = async () => {
    if (!templateId || templates.length <= 1) {
      notify("err", "Keep at least one template.");
      return;
    }
    if (!window.confirm("Delete this template? Issued certificates keep their own copies.")) return;
    setBusy(true);
    try {
      await api(`/api/certificates/templates/${templateId}`, { method: "DELETE" });
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
      const next = templates.find((t) => t.id !== templateId);
      if (next) selectTemplate(next.id);
      notify("ok", "Template deleted.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  };

  const switchOrientation = (orientation: Orientation) => {
    if (!draft || draft.orientation === orientation) return;
    if (
      draft.elements.length &&
      !window.confirm(
        "Switching orientation re-applies the premium starter layout so every element lands on the new page correctly. Continue?",
      )
    )
      return;
    setDraft({ ...draft, orientation, elements: defaultTemplateElements(orientation) });
    setSelectedId(null);
  };

  const togglePhoto = (on: boolean) => {
    if (!draft) return;
    setDraft({ ...draft, photo_enabled: on });
  };

  if (!draft) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        {loaded ? (
          <div className="space-y-3">
            <p>No certificate templates yet — create the first one to start designing.</p>
            <button
              type="button"
              onClick={createTemplate}
              disabled={busy}
              className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              New
            </button>
          </div>
        ) : (
          "Loading the certificate designer…"
        )}
      </div>
    );
  }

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

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <select
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          value={templateId ?? ""}
          onChange={(e) => selectTemplate(e.target.value)}
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.is_default ? " (default)" : ""}
            </option>
          ))}
        </select>
        <input
          className="w-44 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Template name"
        />
        <div className="flex overflow-hidden rounded-md border border-slate-300 text-sm">
          {(["landscape", "portrait"] as Orientation[]).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => switchOrientation(o)}
              className={`px-3 py-1.5 ${draft.orientation === o ? "bg-emerald-700 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              {o === "landscape" ? "A4 Landscape" : "A4 Portrait"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={draft.photo_enabled} onChange={(e) => togglePhoto(e.target.checked)} />
          Photo area
        </label>
        <div className="flex overflow-hidden rounded-md border border-slate-300 text-xs">
          {(
            [
              ["complete", "Complete"],
              ["preprint", "Pre-print layer"],
              ["overlay", "Overlay layer"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setLayer(value)}
              className={`px-2.5 py-1.5 ${layer === value ? "bg-slate-800 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" onClick={createTemplate} disabled={busy} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50">
            New
          </button>
          <button type="button" onClick={duplicateTemplate} disabled={busy} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50">
            Duplicate
          </button>
          <button type="button" onClick={deleteTemplate} disabled={busy} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50">
            Delete
          </button>
          <button type="button" onClick={save} disabled={busy} className="rounded-md bg-emerald-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
            {busy ? "Saving…" : "Save template"}
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)_300px]">
        {/* Elements panel */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Add element</div>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {[
              ["text", "Text"],
              ["logo", "Logo"],
              ["stamp", "Stamp"],
              ["sig_director", "Director sign."],
              ["sig_head", "HOD sign."],
              ["photo", "Photo"],
              ["rect", "Rectangle"],
              ["line", "Line"],
              ["qr", "QR code"],
            ].map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                onClick={() => handleAdd(kind)}
                className="rounded-md border border-slate-200 px-2 py-1.5 text-left hover:border-emerald-400 hover:bg-emerald-50"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => customInputRef.current?.click()}
              className="rounded-md border border-slate-200 px-2 py-1.5 text-left hover:border-emerald-400 hover:bg-emerald-50"
            >
              Upload image
            </button>
          </div>
          <input
            ref={customInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                await uploadCustom(file);
              } catch (err) {
                notify("err", err instanceof Error ? err.message : "Upload failed.");
              }
            }}
          />

          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Elements</div>
          <ul className="max-h-56 space-y-1 overflow-auto">
            {draft.elements.map((el) => (
              <li key={el.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(el.id)}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs ${
                    selectedId === el.id ? "bg-emerald-50 ring-1 ring-emerald-500" : "bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  <span className="truncate">
                    {el.type === "text"
                      ? `Text: ${(el.text || "…").slice(0, 18)}`
                      : el.type === "image"
                        ? `${el.source}${el.source === "custom" ? " (uploaded)" : ""}`
                        : el.type === "qr"
                          ? "QR code"
                          : el.type === "rect"
                            ? "Rectangle"
                            : el.type === "line"
                              ? "Line"
                              : "Element"}
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeElement(el.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.stopPropagation();
                        removeElement(el.id);
                      }
                    }}
                    className="ml-1 rounded px-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Remove"
                  >
                    ✕
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Distinctions</div>
          <div className="flex flex-wrap gap-1">
            {draft.distinctions.map((d) => (
              <span key={d} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                {d}
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, distinctions: draft.distinctions.filter((x) => x !== d) })}
                  className="text-slate-400 hover:text-red-600"
                  aria-label={`Remove ${d}`}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input
              className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1 text-xs"
              placeholder="Add distinction…"
              value={newDistinction}
              onChange={(e) => setNewDistinction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newDistinction.trim()) {
                  setDraft({ ...draft, distinctions: [...draft.distinctions, newDistinction.trim()] });
                  setNewDistinction("");
                }
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (!newDistinction.trim()) return;
                setDraft({ ...draft, distinctions: [...draft.distinctions, newDistinction.trim()] });
                setNewDistinction("");
              }}
              className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
            >
              Add
            </button>
          </div>
          <button
            type="button"
            onClick={() => setDraft({ ...draft, distinctions: [...DEFAULT_DISTINCTIONS] })}
            className="w-full rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50"
          >
            Reset to premium defaults
          </button>
        </div>

        {/* Canvas */}
        <div className="rounded-xl border border-slate-200 bg-slate-100/70">
          <CertificateCanvas
            orientation={draft.orientation}
            elements={draft.elements}
            selectedId={selectedId}
            previewData={previewData}
            assetUrls={assetUrls}
            photoEnabled={draft.photo_enabled}
            onSelect={setSelectedId}
            onUpdate={updateElement}
            layer={layer}
          />
          <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
            Click to select · drag to move · corner handle resizes · arrow keys nudge (Shift = 10pt) · Delete removes.
            Layer tabs show exactly what the pre-print sheet and the variable-data overlay will print.
          </p>
        </div>

        {/* Inspector */}
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Inspector</div>
          {!selected ? (
            <p className="text-xs text-slate-500">Select an element on the canvas or in the list to edit it.</p>
          ) : (
            <Inspector element={selected} onChange={(patch) => updateElement(selected.id, patch)} photoEnabled={draft.photo_enabled} />
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-2 block text-[11px] font-medium text-slate-600">
      <span className="mb-0.5 block">{label}</span>
      {children}
    </label>
  );
}

const inputCls = "w-full rounded-md border border-slate-300 px-2 py-1 text-xs";

function Num({ label, value, onChange, step = 1, min }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number }) {
  return (
    <Field label={label}>
      <input
        type="number"
        className={inputCls}
        value={Number.isFinite(value) ? Math.round(value * 10) / 10 : 0}
        step={step}
        min={min}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </Field>
  );
}

function Inspector({
  element,
  onChange,
  photoEnabled,
}: {
  element: CertElement;
  onChange: (patch: Partial<CertElement>) => void;
  photoEnabled: boolean;
}) {
  return (
    <div className="space-y-1">
      <div className="mb-2 rounded bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700">
        {element.type}
        {element.type === "image" ? ` · ${element.source}` : ""}
      </div>

      <div className="grid grid-cols-2 gap-x-2">
        <Num label="X" value={element.x} onChange={(v) => onChange({ x: v } as Partial<CertElement>)} />
        <Num label="Y" value={element.y} onChange={(v) => onChange({ y: v } as Partial<CertElement>)} />
        <Num label="Width" value={element.w} onChange={(v) => onChange({ w: Math.max(10, v) } as Partial<CertElement>)} />
        <Num label="Height" value={element.h} onChange={(v) => onChange({ h: Math.max(4, v) } as Partial<CertElement>)} />
      </div>

      {element.type === "text" && (
        <>
          <Field label="Wording (supports {{student_name}}, {{score}}, {{competition}}, {{distinction}}, {{certificate_number}}, {{date}} …)">
            <textarea
              className={`${inputCls} h-20 resize-none font-mono`}
              value={element.text}
              onChange={(e) => onChange({ text: e.target.value } as Partial<CertElement>)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-x-2">
            <Num label="Font size" value={element.fontSize} onChange={(v) => onChange({ fontSize: Math.max(6, v) } as Partial<CertElement>)} />
            <Num label="Line height" value={element.lineHeight} step={0.05} min={0.8} onChange={(v) => onChange({ lineHeight: v } as Partial<CertElement>)} />
            <Field label="Font">
              <select className={inputCls} value={element.fontFamily} onChange={(e) => onChange({ fontFamily: e.target.value } as Partial<CertElement>)}>
                <option value="serif">Serif (classic)</option>
                <option value="sans">Sans (modern)</option>
              </select>
            </Field>
            <Field label="Weight">
              <select className={inputCls} value={element.fontWeight} onChange={(e) => onChange({ fontWeight: e.target.value } as Partial<CertElement>)}>
                <option value="regular">Regular</option>
                <option value="bold">Bold</option>
              </select>
            </Field>
            <Field label="Align">
              <select className={inputCls} value={element.align} onChange={(e) => onChange({ align: e.target.value } as Partial<CertElement>)}>
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </Field>
            <Field label="Colour">
              <input type="color" className="h-7 w-full cursor-pointer rounded border border-slate-300" value={element.color} onChange={(e) => onChange({ color: e.target.value } as Partial<CertElement>)} />
            </Field>
            <label className="mb-2 flex items-center gap-1.5 text-[11px]">
              <input type="checkbox" checked={element.italic} onChange={(e) => onChange({ italic: e.target.checked } as Partial<CertElement>)} />
              Italic
            </label>
            <label className="mb-2 flex items-center gap-1.5 text-[11px]">
              <input type="checkbox" checked={element.uppercase} onChange={(e) => onChange({ uppercase: e.target.checked } as Partial<CertElement>)} />
              UPPERCASE
            </label>
          </div>
        </>
      )}

      {element.type === "image" && (
        <>
          <Field label="Source">
            <select className={inputCls} value={element.source} onChange={(e) => onChange({ source: e.target.value } as Partial<CertElement>)}>
              <option value="logo">Organization logo</option>
              <option value="stamp">Stamp / seal</option>
              <option value="signature_director">Director signature</option>
              <option value="signature_head">HOD signature</option>
              <option value="photo">Student photo</option>
              {element.source === "custom" && <option value="custom">Uploaded image</option>}
            </select>
          </Field>
          <Field label="Fit">
            <select className={inputCls} value={element.fit} onChange={(e) => onChange({ fit: e.target.value } as Partial<CertElement>)}>
              <option value="contain">Contain (fit inside)</option>
              <option value="cover">Cover (fill & crop)</option>
              <option value="stretch">Stretch</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-x-2">
            <Num label="Opacity" value={element.opacity} step={0.05} min={0.05} onChange={(v) => onChange({ opacity: Math.min(1, Math.max(0.05, v)) } as Partial<CertElement>)} />
            <Num label="Radius" value={element.radius} onChange={(v) => onChange({ radius: Math.max(0, v) } as Partial<CertElement>)} />
          </div>
          {element.source === "photo" && (
            <label className="mb-2 flex items-center gap-1.5 text-[11px]">
              <input type="checkbox" checked={element.frame} onChange={(e) => onChange({ frame: e.target.checked } as Partial<CertElement>)} />
              Draw reserved photo frame (shown on pre-print sheet)
            </label>
          )}
          {element.source === "photo" && !photoEnabled && (
            <p className="mb-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-700">
              The Photo area toggle is off — this element will not print.
            </p>
          )}
        </>
      )}

      {element.type === "rect" && (
        <div className="grid grid-cols-2 gap-x-2">
          <Field label="Fill">
            <input type="color" className="h-7 w-full cursor-pointer rounded border border-slate-300" value={element.fill ?? "#ffffff"} onChange={(e) => onChange({ fill: e.target.value } as Partial<CertElement>)} />
          </Field>
          <Field label="Border">
            <input type="color" className="h-7 w-full cursor-pointer rounded border border-slate-300" value={element.stroke ?? "#000000"} onChange={(e) => onChange({ stroke: e.target.value } as Partial<CertElement>)} />
          </Field>
          <Num label="Border width" value={element.strokeWidth} onChange={(v) => onChange({ strokeWidth: Math.max(0, v) } as Partial<CertElement>)} />
        </div>
      )}

      {element.type === "line" && (
        <div className="grid grid-cols-2 gap-x-2">
          <Field label="Colour">
            <input type="color" className="h-7 w-full cursor-pointer rounded border border-slate-300" value={element.color} onChange={(e) => onChange({ color: e.target.value } as Partial<CertElement>)} />
          </Field>
          <Num label="Thickness" value={element.strokeWidth} onChange={(v) => onChange({ strokeWidth: Math.max(0.5, v) } as Partial<CertElement>)} />
        </div>
      )}

      {element.type === "qr" && (
        <Field label="QR colour">
          <input type="color" className="h-7 w-full cursor-pointer rounded border border-slate-300" value={element.color} onChange={(e) => onChange({ color: e.target.value } as Partial<CertElement>)} />
        </Field>
      )}
    </div>
  );
}
