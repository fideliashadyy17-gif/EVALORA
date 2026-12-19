"use client";

/**
 * Organization certificate identity settings: official name, logo, Director &
 * HOD (name/title), signature images, optional stamp, footer, numbering
 * preferences and the public-download/QR/signature switches.
 */
import { useEffect, useState, type ReactNode } from "react";

interface Settings {
  organization_name: string;
  logo_url: string | null;
  accent_color: string | null;
  director_name: string | null;
  director_title: string | null;
  head_name: string | null;
  head_title: string | null;
  footer_text: string | null;
  org_code: string;
  number_prefix: string;
  signatures_enabled: boolean;
  director_signature_path: string | null;
  head_signature_path: string | null;
  stamp_path: string | null;
  default_photo_enabled: boolean;
  qr_enabled: boolean;
  public_download_enabled: boolean;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body instanceof FormData ? {} : { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body;
}

async function signedUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  try {
    const body = await api<{ url: string }>(`/api/certificates/asset?path=${encodeURIComponent(path)}`);
    return body.url;
  } catch {
    return null;
  }
}

export function SettingsForm() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [previews, setPreviews] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const notify = (tone: "ok" | "err", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 5000);
  };

  useEffect(() => {
    (async () => {
      try {
        const body = await api<{ settings: Settings }>("/api/certificates/settings");
        setSettings(body.settings);
        const [director, head, stamp] = await Promise.all([
          signedUrl(body.settings.director_signature_path),
          signedUrl(body.settings.head_signature_path),
          signedUrl(body.settings.stamp_path),
        ]);
        setPreviews({ director_signature: director, head_signature: head, stamp, logo: body.settings.logo_url });
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to load settings.");
      }
    })();
  }, []);

  const patch = (updates: Partial<Settings>) => setSettings((prev) => (prev ? { ...prev, ...updates } : prev));

  const save = async () => {
    if (!settings) return;
    setBusy(true);
    try {
      const body = await api<{ settings: Settings }>("/api/certificates/settings", {
        method: "PUT",
        body: JSON.stringify({
          director_name: settings.director_name,
          director_title: settings.director_title,
          head_name: settings.head_name,
          head_title: settings.head_title,
          footer_text: settings.footer_text,
          org_code: settings.org_code,
          number_prefix: settings.number_prefix,
          signatures_enabled: settings.signatures_enabled,
          default_photo_enabled: settings.default_photo_enabled,
          qr_enabled: settings.qr_enabled,
          public_download_enabled: settings.public_download_enabled,
        }),
      });
      setSettings(body.settings);
      notify("ok", "Certificate settings saved.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  };

  const upload = async (kind: "director_signature" | "head_signature" | "stamp", file: File) => {
    const form = new FormData();
    form.set("kind", kind);
    form.set("file", file);
    setBusy(true);
    try {
      const body = await api<{ path: string; settings: Settings }>(`/api/certificates/settings/signature`, {
        method: "POST",
        body: form,
      });
      setSettings(body.settings);
      const url = await signedUrl(body.path);
      setPreviews((prev) => ({ ...prev, [kind]: url }));
      notify("ok", `${kind.replace("_", " ")} uploaded.`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  if (!settings) {
    return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading settings…</div>;
  }

  const sampleNumber = `${settings.number_prefix || "EVAL"}-${settings.org_code || "ORG"}-${new Date().getFullYear()}-COMP-000001`;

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

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Institutional identity</h2>
          <p className="mt-1 text-xs text-slate-500">Auto-loaded from your organization; fill anything missing.</p>
          <div className="mt-3 space-y-3 text-xs">
            <Field label="Official organization name (on certificates)">
              <input className={inputCls} value={settings.organization_name} disabled />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Director name">
                <input className={inputCls} value={settings.director_name ?? ""} onChange={(e) => patch({ director_name: e.target.value || null })} placeholder="e.g. Dr. Kwame Boateng" />
              </Field>
              <Field label="Director title">
                <input className={inputCls} value={settings.director_title ?? ""} onChange={(e) => patch({ director_title: e.target.value || null })} placeholder="Director" />
              </Field>
              <Field label="Head of Department name">
                <input className={inputCls} value={settings.head_name ?? ""} onChange={(e) => patch({ head_name: e.target.value || null })} placeholder="e.g. Ms. Aisha Diallo" />
              </Field>
              <Field label="Head of Department title">
                <input className={inputCls} value={settings.head_title ?? ""} onChange={(e) => patch({ head_title: e.target.value || null })} placeholder="Head of Department" />
              </Field>
            </div>
            <Field label="Footer line (optional)">
              <input className={inputCls} value={settings.footer_text ?? ""} onChange={(e) => patch({ footer_text: e.target.value || null })} placeholder="e.g. Accreditated by the Ministry of Education" />
            </Field>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Signatures & stamp</h2>
          <p className="mt-1 text-xs text-slate-500">
            Stored privately — images only render inside this organization&apos;s certificates. Signature integration is
            visual: no cryptographic verification is claimed.
          </p>
          <div className="mt-3 space-y-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={settings.signatures_enabled}
                onChange={(e) => patch({ signatures_enabled: e.target.checked })}
              />
              Print digital signatures on certificates
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ["director_signature", "Director signature"],
                  ["head_signature", "HOD signature"],
                  ["stamp", "Stamp / seal (optional)"],
                ] as const
              ).map(([kind, label]) => (
                <div key={kind} className="rounded-lg border border-dashed border-slate-300 p-2 text-center">
                  <div className="flex h-16 items-center justify-center">
                    {previews[kind] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={previews[kind]!} alt={label} className="max-h-16 object-contain" />
                    ) : (
                      <span className="text-[10px] text-slate-400">none</span>
                    )}
                  </div>
                  <label className="mt-1 cursor-pointer text-[11px] font-medium text-emerald-700 hover:underline">
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) upload(kind, file);
                      }}
                    />
                  </label>
                  <p className="text-[10px] text-slate-400">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Numbering</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <Field label="Organization code (2–10 letters/digits)">
              <input className={inputCls} value={settings.org_code} onChange={(e) => patch({ org_code: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Prefix">
              <input className={inputCls} value={settings.number_prefix} onChange={(e) => patch({ number_prefix: e.target.value.toUpperCase() })} />
            </Field>
          </div>
          <p className="mt-2 rounded bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">{sampleNumber}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Sequence numbers are issued atomically per organization — no duplicates, even under concurrency.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Output & verification</h2>
          <div className="mt-3 space-y-2 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.qr_enabled} onChange={(e) => patch({ qr_enabled: e.target.checked })} />
              Print a QR code linking to the public verification page
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.public_download_enabled} onChange={(e) => patch({ public_download_enabled: e.target.checked })} />
              Allow exactly one public download per certificate (server-enforced)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settings.default_photo_enabled} onChange={(e) => patch({ default_photo_enabled: e.target.checked })} />
              Photo area enabled by default for new templates
            </label>
          </div>
        </section>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="rounded-md bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save settings"}
        </button>
      </div>
    </div>
  );
}

const inputCls = "w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-500";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block font-medium text-slate-600">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}
