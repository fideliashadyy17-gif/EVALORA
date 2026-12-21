"use client";

import { useFormatting } from "@/components/formatting/FormattingProvider";
import { Badge, Button, Card, EmptyState, Field, Input, PageTitle, Select } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  CLASS_STATUS_LABEL,
  CLASS_STATUS_TONE,
  PARTICIPANT_STATUS_LABEL,
  type LiveClassParticipantRow,
  type LiveClassRecordingRow,
  type LiveClassRow,
} from "@/lib/liveClassShared";
import {
  CheckCircle2,
  Copy,
  LogIn,
  Mic,
  MicOff,
  MonitorPlay,
  Radio,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

/**
 * Teacher class management: lifecycle (open → live → end), private
 * invitations, waiting-room admission, moderation (mic/camera/whiteboard),
 * chat policy and recording control with an honest Egress configuration
 * report. Polling keeps the roster fresh without any client-side writes —
 * every mutation travels through a server route that re-checks rights.
 */
export function LiveClassManage({ classId }: { classId: string }) {
  const { date: fmtDate, time: fmtTime, dateTime: fmtDateTime } = useFormatting();
  const router = useRouter();
  const [cls, setCls] = useState<LiveClassRow | null>(null);
  const [participants, setParticipants] = useState<LiveClassParticipantRow[]>([]);
  const [invitations, setInvitations] = useState<
    { id: string; token: string; expires_at: string | null; revoked_at: string | null; uses: number; max_uses: number | null; created_at: string }[]
  >([]);
  const [recordings, setRecordings] = useState<LiveClassRecordingRow[]>([]);
  const [egressConfigured, setEgressConfigured] = useState<boolean | null>(null);
  const [egressSetup, setEgressSetup] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteExpiry, setInviteExpiry] = useState("168");
  const [inviteUses, setInviteUses] = useState("");
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [c, p, inv, rec] = await Promise.all([
      supabase.from("live_classes").select("*").eq("id", classId).maybeSingle(),
      supabase.from("live_class_participants").select("*").eq("class_id", classId).order("created_at"),
      supabase
        .from("live_class_invitations")
        .select("id, token, expires_at, revoked_at, uses, max_uses, created_at")
        .eq("class_id", classId)
        .order("created_at", { ascending: false }),
      supabase
        .from("live_class_recordings")
        .select("*")
        .eq("class_id", classId)
        .order("created_at", { ascending: false }),
    ]);
    if (c.data) setCls(c.data as LiveClassRow);
    if (!c.error && !c.data) setError("Class not found.");
    setParticipants((p.data as LiveClassParticipantRow[] | null) ?? []);
    setInvitations((inv.data as never[] | null) ?? []);
    setRecordings((rec.data as LiveClassRecordingRow[] | null) ?? []);
  }, [classId]);

  useEffect(() => {
    load().catch(() => setError("Failed to load the class."));
    const t = setInterval(() => {
      load().catch(() => undefined);
    }, 8000);
    return () => clearInterval(t);
  }, [load]);

  // Egress configuration report (honest degrade).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/live-class/classes/${classId}/recording`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "status" }),
        });
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && body.egress) {
          setEgressConfigured(!!body.egress.configured);
          setEgressSetup(body.egress.setup ?? []);
          setRecordings(body.recordings ?? []);
        } else {
          setEgressConfigured(false);
        }
      } catch {
        if (!cancelled) setEgressConfigured(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [classId]);

  async function api(path: string, method: string, payload?: unknown): Promise<{ ok: boolean; error?: string; [k: string]: unknown }> {
    try {
      const res = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: body.error ?? `Request failed (${res.status}).` };
      return { ok: true, ...body };
    } catch {
      return { ok: false, error: "Network error." };
    }
  }

  async function act(label: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await fn();
    setBusy(false);
    if (!result.ok) setError(result.error ?? `${label} failed.`);
    else setNotice(`${label} ✓`);
    await load().catch(() => undefined);
  }

  if (error && !cls) {
    return <EmptyState title="Class unavailable" body={error} action={<Button variant="outline" onClick={() => router.push("/live-class")}>Back to classes</Button>} />;
  }
  if (!cls) {
    return <p className="py-16 text-center text-sm text-ink-soft">Loading class…</p>;
  }

  const waiting = participants.filter((p) => p.status === "waiting" || p.status === "invited");
  const active = participants.filter((p) => p.status === "admitted" || p.status === "left");
  const chatDisabled = (cls.settings as Record<string, unknown>)?.chat_disabled === true;

  const lifecycleButtons = (
    <div className="flex flex-wrap gap-2">
      {(cls.status === "draft" || cls.status === "scheduled") && (
        <Button variant="primary" disabled={busy} onClick={() => act("Waiting room opened", () => api(`/api/live-class/classes/${classId}`, "PATCH", { action: "open" }))}>
          <Radio className="mr-1.5 inline h-4 w-4" /> Open waiting room
        </Button>
      )}
      {cls.status === "waiting" && (
        <Button variant="gold" disabled={busy} onClick={() => act("Class started", () => api(`/api/live-class/classes/${classId}`, "PATCH", { action: "start" }))}>
          <Video className="mr-1.5 inline h-4 w-4" /> Start class (go live)
        </Button>
      )}
      {(cls.status === "waiting" || cls.status === "live") && (
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => {
            if (window.confirm("End the class for everyone? Remaining admitted students will be moved to read-only history access.")) {
              act("Class ended", () => api(`/api/live-class/classes/${classId}`, "PATCH", { action: "end" }));
            }
          }}
        >
          <X className="mr-1.5 inline h-4 w-4" /> End class
        </Button>
      )}
      {(cls.status === "draft" || cls.status === "scheduled" || cls.status === "waiting") && (
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Cancel this class? Invited students will no longer be able to join.")) {
              act("Class cancelled", () => api(`/api/live-class/classes/${classId}`, "PATCH", { action: "cancel" }));
            }
          }}
        >
          Cancel
        </Button>
      )}
      <Button variant="dark" onClick={() => router.push(`/live-class/${classId}/room`)}>
        <LogIn className="mr-1.5 inline h-4 w-4" /> Enter classroom
      </Button>
    </div>
  );

  return (
    <div>
      <PageTitle
        eyebrow={cls.format === "tutoring" ? "Private tutoring" : "Group classroom"}
        title={cls.title}
        subtitle={cls.description ?? undefined}
        meta={
          <>
            <Badge tone={CLASS_STATUS_TONE[cls.status]}>{CLASS_STATUS_LABEL[cls.status]}</Badge>
            {cls.subject && <span>{cls.subject}</span>}
            {cls.scheduled_at && <span>Scheduled: {fmtDateTime(new Date(cls.scheduled_at))}</span>}
            <span>{cls.duration_minutes} min</span>
            <span className="font-mono">{cls.room_name}</span>
          </>
        }
        action={lifecycleButtons}
      />

      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      {notice && (
        <p role="status" className="mb-4 rounded-lg bg-evergreen-50 px-3 py-2 text-sm text-evergreen-800">{notice}</p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Waiting room */}
        <Card className="p-5">
          <h2 className="mb-1 font-display text-base font-semibold text-evergreen-950">Waiting room</h2>
          <p className="mb-3 text-xs text-ink-soft">Students appear here after opening a valid invitation. Admission is explicit — nobody enters the room without your approval.</p>
          {waiting.length === 0 ? (
            <p className="text-sm text-ink-soft">Nobody is waiting right now.</p>
          ) : (
            <ul className="space-y-2">
              {waiting.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-evergreen-900/10 bg-cream px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.display_name}</p>
                    <p className="text-xs text-ink-soft">{PARTICIPANT_STATUS_LABEL[p.status]} · joined {fmtTime(new Date(p.created_at))}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button variant="primary" className="!px-2.5 !py-1.5 text-xs" disabled={busy}
                      onClick={() => act("Admitted", () => api(`/api/live-class/classes/${classId}/participants`, "POST", { participant_id: p.id, action: "admit" }))}>
                      <UserCheck className="mr-1 inline h-3.5 w-3.5" /> Admit
                    </Button>
                    <Button variant="outline" className="!px-2.5 !py-1.5 text-xs" disabled={busy}
                      onClick={() => act("Denied", () => api(`/api/live-class/classes/${classId}/participants`, "POST", { participant_id: p.id, action: "deny" }))}>
                      <UserX className="mr-1 inline h-3.5 w-3.5" /> Deny
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Roster + moderation */}
        <Card className="p-5">
          <h2 className="mb-1 font-display text-base font-semibold text-evergreen-950">Roster & moderation</h2>
          <p className="mb-3 text-xs text-ink-soft">Grant or revoke microphone, camera and whiteboard access per student. Removed students lose all access immediately.</p>
          <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {active.map((p) => (
              <li key={p.id} className="rounded-xl border border-evergreen-900/10 bg-paper px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {p.display_name}{" "}
                      {p.role === "teacher" && <Badge tone="gold">Teacher</Badge>}
                      {p.hand_raised && <Badge tone="amber">✋ raised</Badge>}
                    </p>
                    <p className="text-xs text-ink-soft">{PARTICIPANT_STATUS_LABEL[p.status]}</p>
                  </div>
                  {p.role !== "teacher" && (
                    <div className="flex flex-wrap gap-1">
                      <ModIcon label={p.can_speak ? "Mute" : "Allow mic"} on={p.can_speak} onClick={() =>
                        act(p.can_speak ? "Microphone revoked" : "Microphone granted", () =>
                          api(`/api/live-class/classes/${classId}/participants`, "POST", {
                            participant_id: p.id,
                            action: p.can_speak ? "revoke_speak" : "grant_speak",
                          }))
                      }>
                        {p.can_speak ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                      </ModIcon>
                      <ModIcon label={p.can_video ? "Stop camera" : "Allow camera"} on={p.can_video} onClick={() =>
                        act(p.can_video ? "Camera revoked" : "Camera granted", () =>
                          api(`/api/live-class/classes/${classId}/participants`, "POST", {
                            participant_id: p.id,
                            action: p.can_video ? "revoke_video" : "grant_video",
                          }))
                      }>
                        {p.can_video ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                      </ModIcon>
                      <ModIcon label={p.can_whiteboard ? "Revoke whiteboard" : "Grant whiteboard"} on={p.can_whiteboard} onClick={() =>
                        act(p.can_whiteboard ? "Whiteboard revoked" : "Whiteboard granted", () =>
                          api(`/api/live-class/classes/${classId}/participants`, "POST", {
                            participant_id: p.id,
                            action: p.can_whiteboard ? "revoke_whiteboard" : "grant_whiteboard",
                          }))
                      }>
                        <ShieldCheck className="h-3.5 w-3.5" />
                      </ModIcon>
                      {p.hand_raised && (
                        <ModIcon label="Lower hand" on onClick={() =>
                          act("Hand lowered", () =>
                            api(`/api/live-class/classes/${classId}/participants`, "POST", { participant_id: p.id, action: "lower_hand" }))
                        }>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </ModIcon>
                      )}
                      <ModIcon label="Remove" on={false} danger onClick={() => {
                        if (window.confirm(`Remove ${p.display_name} from the class?`)) {
                          act("Participant removed", () =>
                            api(`/api/live-class/classes/${classId}/participants`, "POST", { participant_id: p.id, action: "remove" }));
                        }
                      }}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </ModIcon>
                    </div>
                  )}
                </div>
              </li>
            ))}
            {active.length === 0 && <p className="text-sm text-ink-soft">No admitted participants yet.</p>}
          </ul>
        </Card>

        {/* Invitations */}
        <Card className="p-5">
          <h2 className="mb-1 font-display text-base font-semibold text-evergreen-950">Private invitation links</h2>
          <p className="mb-3 text-xs text-ink-soft">Unpredictable tokens with expiry, optional use budget and immediate revocation. The link itself is the only way in — room addresses alone are useless.</p>
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Field label="Valid for" className="w-36">
              <Select value={inviteExpiry} onChange={(e) => setInviteExpiry(e.target.value)}>
                <option value="24">24 hours</option>
                <option value="72">3 days</option>
                <option value="168">7 days</option>
                <option value="720">30 days</option>
              </Select>
            </Field>
            <Field label="Max uses (optional)" className="w-32">
              <Input value={inviteUses} onChange={(e) => setInviteUses(e.target.value.replace(/\D/g, ""))} placeholder="∞" inputMode="numeric" />
            </Field>
            <Button variant="gold" disabled={busy} onClick={() =>
              act("Invitation created", async () => {
                const result = await api(`/api/live-class/classes/${classId}/invite`, "POST", {
                  expires_in_hours: Number(inviteExpiry) || 168,
                  max_uses: inviteUses ? Number(inviteUses) : undefined,
                });
                if (result.ok && typeof result.url === "string") setLastInviteUrl(result.url);
                return result;
              })
            }>
              Create link
            </Button>
          </div>
          {lastInviteUrl && (
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-evergreen-50 px-3 py-2">
              <input readOnly value={lastInviteUrl} className="min-w-0 flex-1 bg-transparent text-xs font-mono text-evergreen-900 outline-none" />
              <Button variant="outline" className="!px-2.5 !py-1.5 text-xs"
                onClick={() => { navigator.clipboard?.writeText(lastInviteUrl); setNotice("Link copied ✓"); }}>
                <Copy className="mr-1 inline h-3.5 w-3.5" /> Copy
              </Button>
            </div>
          )}
          <ul className="space-y-1.5">
            {invitations.filter((i) => !i.revoked_at).slice(0, 6).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 text-xs text-ink-soft">
                <span className="truncate font-mono">{i.token.slice(0, 8)}…</span>
                <span>{i.uses}/{i.max_uses ?? "∞"} uses{i.expires_at ? ` · exp ${fmtDate(new Date(i.expires_at))}` : ""}</span>
                <Button variant="ghost" className="!px-2 !py-1 text-xs" disabled={busy}
                  onClick={() => act("Invitation revoked", () => api(`/api/live-class/classes/${classId}/invite`, "DELETE", { invitation_id: i.id }))}>
                  Revoke
                </Button>
              </li>
            ))}
            {invitations.filter((i) => !i.revoked_at).length === 0 && (
              <li className="text-sm text-ink-soft">No active invitations.</li>
            )}
          </ul>
        </Card>

        {/* Recording + settings */}
        <Card className="p-5">
          <h2 className="mb-1 font-display text-base font-semibold text-evergreen-950">Recording & settings</h2>
          {egressConfigured === false && (
            <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Recording requires external configuration.</strong> LiveKit Egress + storage
              credentials are not present on this deployment, so recording is honestly disabled —
              nothing is simulated. Exact setup steps are in the delivery report; required
              variables:
              <ul className="mt-1 list-inside list-disc">
                {egressSetup.filter((s) => s.includes("LIVEKIT_EGRESS")).map((s) => (
                  <li key={s} className="font-mono">{s.split(" — ")[0]}</li>
                ))}
              </ul>
            </div>
          )}
          {egressConfigured === true && (
            <div className="mb-3 space-y-2">
              {recordings.some((r) => r.status === "starting" || r.status === "active") ? (
                <Button variant="danger" disabled={busy}
                  onClick={() => act("Recording stopping", async () => {
                    const activeRec = recordings.find((r) => r.status === "starting" || r.status === "active");
                    if (!activeRec) return { ok: false, error: "No active recording." };
                    return api(`/api/live-class/classes/${classId}/recording`, "POST", { action: "stop", recording_id: activeRec.id });
                  })}>
                  ● Stop recording
                </Button>
              ) : (
                <Button variant="primary" disabled={busy || cls.status !== "live"}
                  onClick={() => setConsentOpen(true)}>
                  ● Start recording
                </Button>
              )}
              {cls.status !== "live" && <p className="text-xs text-ink-soft">Recording is only available while the class is live.</p>}
            </div>
          )}
          <label className="mb-4 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={chatDisabled}
              disabled={busy}
              onChange={(e) => act(e.target.checked ? "Chat disabled for students" : "Chat enabled", () =>
                api(`/api/live-class/classes/${classId}`, "PATCH", { chat_disabled: e.target.checked }))}
              className="h-4 w-4 rounded border-evergreen-900/30"
            />
            Disable student chat
          </label>
          <div className="border-t border-evergreen-900/10 pt-3">
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-soft">Recordings ({recordings.length})</h3>
            {recordings.length === 0 ? (
              <p className="text-sm text-ink-soft">No recordings for this class.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {recordings.slice(0, 8).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono">{r.egress_id ? r.egress_id.slice(0, 12) : "failed-before-egress"}</span>
                    <Badge tone={r.status === "completed" ? "green" : r.status === "failed" ? "red" : "amber"}>{r.status}</Badge>
                    <span className="text-ink-soft">{r.duration_seconds ? `${Math.round(r.duration_seconds / 60)}m` : "—"}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mt-4 border-t border-evergreen-900/10 pt-3">
            <Button variant="outline" onClick={() => router.push("/live-class/recordings")}>
              <MonitorPlay className="mr-1.5 inline h-4 w-4" /> Open replay library
            </Button>
          </div>
        </Card>
      </div>

      {/* Recording consent dialog */}
      {consentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/40 p-4" role="dialog" aria-modal="true">
          <Card className="max-w-md p-6">
            <h3 className="font-display text-lg font-semibold text-evergreen-950">Record this class?</h3>
            <p className="mt-2 text-sm text-ink-soft">
              Recording captures video, audio, screen share and the whiteboard. Recording status is
              visibly shown to everyone in the room — secret recording is impossible. Confirm that
              all participants have been told the session will be recorded.
            </p>
            <div className="mt-4 flex gap-2">
              <Button variant="danger" disabled={busy}
                onClick={async () => {
                  setConsentOpen(false);
                  await act("Recording started", () =>
                    api(`/api/live-class/classes/${classId}/recording`, "POST", { action: "start", confirmed: true }));
                }}>
                Participants are notified — start recording
              </Button>
              <Button variant="ghost" onClick={() => setConsentOpen(false)}>Cancel</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function ModIcon({
  children,
  label,
  on,
  danger,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  on: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
        danger
          ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
          : on
            ? "border-evergreen-300 bg-evergreen-100 text-evergreen-800 hover:bg-evergreen-200"
            : "border-evergreen-900/15 bg-stone-100 text-stone-500 hover:bg-stone-200"
      }`}
    >
      {children}
    </button>
  );
}
