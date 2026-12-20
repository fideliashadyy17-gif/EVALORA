"use client";

/**
 * Public certificate verification portal.
 * Verify and download are deliberately different actions: verification is
 * unlimited and shows authenticity status with minimal PII; the download is
 * granted exactly once per certificate, enforced server-side.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormatting } from "@/components/formatting/FormattingProvider";

interface VerifyResult {
  number: string;
  student_masked: string;
  competition: string;
  phase: string | null;
  distinction: string | null;
  score: number | null;
  rank: number | null;
  issued_at: string | null;
  status: string;
  download_used: boolean;
  download_enabled: boolean;
  /** Present for Super Admin viewers: repeated downloads are allowed. */
  download_unlimited?: boolean;
}

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body;
}

export function VerifyCertificateClient() {
  const { date: fmtDate } = useFormatting();
  const params = useSearchParams();
  const [number, setNumber] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  useEffect(() => {
    const preset = params.get("n");
    if (preset) {
      setNumber(preset.toUpperCase());
      void verify(preset);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  async function verify(value?: string) {
    const target = (value ?? number).trim().toUpperCase();
    if (!target) {
      setError("Enter a certificate number.");
      return;
    }
    setChecking(true);
    setError(null);
    setResult(null);
    setDownloadNote(null);
    try {
      const body = await postJson<{ found: boolean; certificate?: VerifyResult; error?: string }>(
        "/api/public/certificates/verify",
        { number: target },
      );
      if (!body.found || !body.certificate) {
        setError(body.error ?? "No certificate matches that number.");
      } else {
        setResult(body.certificate);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setChecking(false);
    }
  }

  async function download() {
    if (!result) return;
    setDownloading(true);
    setDownloadNote(null);
    setError(null);
    try {
      const res = await fetch("/api/public/certificates/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number: result.number }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Download failed.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${result.number}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      if (result.download_unlimited) {
        setResult({ ...result });
        setDownloadNote("Downloaded — Super Admin downloads are unlimited. The public one-time allowance was not consumed.");
      } else {
        setResult({ ...result, download_used: true });
        setDownloadNote("Downloaded — this certificate's one public download has now been used. It remains verifiable forever.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloading(false);
    }
  }

  const revoked = result?.status === "revoked";

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-900/5 sm:p-8">
        <div className="mb-1 text-center">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-lg text-emerald-700 ring-1 ring-emerald-200">
            ✓
          </span>
        </div>
        <h1 className="text-center text-xl font-bold text-slate-900">Verify your certificate</h1>
        <p className="mt-1 text-center text-sm text-slate-500">
          Enter the certificate number printed on the award — for example{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">EVAL-OAK-2027-COMP-000001</code>
        </p>

        <form
          className="mt-5 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value.toUpperCase())}
            placeholder="EVAL-…-COMP-…"
            aria-label="Certificate number"
            className="flex-1 rounded-lg border border-slate-300 px-4 py-3 font-mono text-sm tracking-wide focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          />
          <button
            type="submit"
            disabled={checking}
            className="rounded-lg bg-emerald-700 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {checking ? "Checking…" : "Verify"}
          </button>
        </form>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">{error}</div>
        )}

        {result && (
          <div className={`mt-4 rounded-xl border p-5 ${revoked ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50/60"}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className={`text-sm font-bold ${revoked ? "text-red-700" : "text-emerald-800"}`}>
                  {revoked ? "✗ Revoked — not valid" : "✓ Authentic certificate"}
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-600">{result.number}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  revoked ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {result.status.replace(/_/g, " ")}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-400">Student</dt>
                <dd className="font-medium text-slate-800">{result.student_masked || "—"}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-400">Distinction</dt>
                <dd className="font-medium text-slate-800">{result.distinction ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-400">Competition</dt>
                <dd className="font-medium text-slate-800">
                  {result.competition}
                  {result.phase ? ` · ${result.phase}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-400">Result</dt>
                <dd className="font-medium text-slate-800">
                  {result.score != null ? `Score ${result.score}` : ""}
                  {result.rank != null ? ` · Rank ${result.rank}` : ""}
                  {!result.score && !result.rank ? "—" : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-400">Issued</dt>
                <dd className="font-medium text-slate-800">
                  {result.issued_at ? fmtDate(result.issued_at) : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-slate-400">Public download</dt>
                <dd className="font-medium text-slate-800">
                  {result.download_unlimited
                    ? "unlimited (Super Admin)"
                    : result.download_used
                      ? "already used"
                      : result.download_enabled
                        ? "available once"
                        : "not offered"}
                </dd>
              </div>
            </dl>

            {revoked ? (
              <p className="mt-4 rounded bg-white px-3 py-2 text-xs text-red-700">
                This certificate was revoked by the issuing organization and must not be accepted.
              </p>
            ) : result.download_enabled && (!result.download_used || result.download_unlimited) ? (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={download}
                  disabled={downloading}
                  className="w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
                >
                  {downloading
                    ? "Preparing your copy…"
                    : result.download_unlimited
                      ? "Download certificate PDF"
                      : "Download certificate PDF (one-time)"}
                </button>
                <p className="mt-1.5 text-center text-[11px] text-slate-500">
                  {result.download_unlimited
                    ? "Verification stays available after downloading. Super Admin downloads are unlimited."
                    : "Verification stays available after downloading. This download can be used exactly once."}
                </p>
              </div>
            ) : result.download_used ? (
              <p className="mt-4 rounded bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                This certificate&apos;s single public download has already been used. Verification remains available —
                request another copy from the issuer if needed.
              </p>
            ) : null}

            {downloadNote && (
              <p className="mt-3 rounded bg-white px-3 py-2 text-xs text-emerald-800 ring-1 ring-emerald-200">{downloadNote}</p>
            )}
          </div>
        )}
      </div>

      <p className="mt-4 text-center text-xs text-slate-400">
        Verification confirms authenticity only. Each certificate allows exactly one public download — enforced
        server-side.
      </p>
    </div>
  );
}
