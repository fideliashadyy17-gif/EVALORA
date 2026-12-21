"use client";

import { useFormatting } from "@/components/formatting/FormattingProvider";
import { Badge, Card, EmptyState, PageTitle } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { LiveClassRecordingSafeRow, LiveClassRow } from "@/lib/liveClassShared";
import { Clapperboard, Play } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Replay library. Rows come from the SAFE view (attendance-gated for
 * students, org-wide for teachers) — internal storage/egress fields are
 * simply not part of this surface. Playback URLs are minted server-side,
 * per request, after an attendance/management check, and expire quickly.
 */
export function LiveClassRecordings() {
  const { dateTime: fmtDateTime } = useFormatting();
  const [rows, setRows] = useState<LiveClassRecordingSafeRow[] | null>(null);
  const [classes, setClasses] = useState<LiveClassRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    (async () => {
      const [rec, cls] = await Promise.all([
        supabase
          .from("live_class_recordings_safe")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase.from("live_classes").select("*").order("created_at", { ascending: false }).limit(200),
      ]);
      if (cancelled) return;
      if (rec.error) setError(rec.error.message);
      setRows((rec.data as LiveClassRecordingSafeRow[] | null) ?? []);
      setClasses((cls.data as LiveClassRow[] | null) ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function watch(recordingId: string) {
    setPlayError(null);
    setPlaying(recordingId);
    try {
      const res = await fetch(
        `/api/live-class/classes/${(rows ?? []).find((r) => r.id === recordingId)?.class_id}/recording/${recordingId}/playback`,
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPlayError(body.error ?? "Playback is not available.");
        return;
      }
      window.open(body.url, "_blank", "noopener,noreferrer");
    } catch {
      setPlayError("Network error while requesting playback.");
    } finally {
      setPlaying(null);
    }
  }

  if (error) {
    return <EmptyState title="Recordings could not be loaded" body={error} />;
  }
  if (rows === null) {
    return <p className="py-16 text-center text-sm text-ink-soft">Loading recordings…</p>;
  }

  const titleOf = (classId: string) => classes.find((c) => c.id === classId)?.title ?? "Live Class";

  return (
    <div>
      <PageTitle
        eyebrow="Replay"
        title="Class recordings"
        subtitle="Only classes you attended (or teach) appear here. Every playback link is generated on the server after an attendance check and expires after a few minutes."
      />
      {playError && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {playError}
        </p>
      )}
      {rows.length === 0 ? (
        <EmptyState
          icon={<Clapperboard className="h-5 w-5" />}
          title="No recordings yet"
          body="Completed class recordings you attended will appear here once the teacher records a session and processing finishes."
        />
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-semibold text-evergreen-950">
                  {titleOf(r.class_id)}
                </p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {r.created_at ? fmtDateTime(new Date(r.created_at)) : ""}
                  {r.duration_seconds ? ` · ${Math.round(r.duration_seconds / 60)} min` : ""}
                </p>
              </div>
              <Badge tone={r.status === "completed" ? "green" : r.status === "failed" ? "red" : "amber"}>
                {r.status}
              </Badge>
              {r.status === "completed" ? (
                <button
                  onClick={() => watch(r.id)}
                  disabled={playing === r.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-evergreen-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-evergreen-800 disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {playing === r.id ? "Preparing…" : "Watch"}
                </button>
              ) : (
                <span className="text-xs text-ink-soft">
                  {r.status === "failed" ? "Unavailable" : "Processing"}
                </span>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
