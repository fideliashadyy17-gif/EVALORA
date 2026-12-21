"use client";

/**
 * The Live Class room: waiting-room lobby, admission, LiveKit A/V (camera,
 * microphone, screen sharing with focus), participant roster with
 * teacher moderation, chat and the collaborative math whiteboard — plus
 * honest degradation: when LiveKit/Egress audio-video configuration is
 * absent the room SAYS SO and keeps every written collaboration surface
 * working instead of simulating a video call.
 *
 * Possessing this URL grants nothing: the participant credential is
 * validated server-side for every join, token mint, chat message,
 * whiteboard save and recording playback.
 */

import { useFormatting } from "@/components/formatting/FormattingProvider";
import { Badge, Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  CLASS_STATUS_LABEL,
  CLASS_STATUS_TONE,
  type LiveClassParticipantRow,
  type LiveClassRecordingSafeRow,
  type LiveClassRow,
  type WhiteboardDocument,
} from "@/lib/liveClassShared";
import {
  AlertTriangle,
  ArrowLeft,
  Hand,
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
} from "lucide-react";
import {
  ControlBar,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useParticipants,
  useRoomContext,
  useTracks,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveClassChat } from "./LiveClassChat";
import { LiveClassWhiteboard } from "./LiveClassWhiteboard";

type RosterRow = LiveClassParticipantRow;

const tokenKey = (classId: string) => `evalora-lc-${classId}`;

export function LiveClassRoom({ classId }: { classId: string }) {
  const { dateTime: fmtDateTime } = useFormatting();
  const router = useRouter();
  const [cls, setCls] = useState<LiveClassRow | null>(null);
  const [own, setOwn] = useState<RosterRow | null>(null);
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [storageToken, setStorageToken] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<"people" | "chat" | "board">("people");
  const [syncNonce, setSyncNonce] = useState(0);
  const [recActive, setRecActive] = useState(false);
  const [endedRecordings, setEndedRecordings] = useState<LiveClassRecordingSafeRow[]>([]);
  const [lk, setLk] = useState<{
    state: "idle" | "loading" | "ready" | "unconfigured" | "error";
    token?: string;
    url?: string;
    roomName?: string;
    error?: string;
    setup?: string[];
  }>({ state: "idle" });
  const [leaving, setLeaving] = useState(false);
  const syncSenderRef = useRef<((json: string) => void) | null>(null);

  const tokenHeader = useMemo(() => {
    const h: Record<string, string> = {};
    if (storageToken) h["x-live-class-token"] = storageToken;
    return h;
  }, [storageToken]);

  /* ── Session + credential discovery ─────────────────────────────────── */
  useEffect(() => {
    const stored = typeof window !== "undefined" ? sessionStorage.getItem(tokenKey(classId)) : null;
    setStorageToken(stored);
    createClient()
      .auth.getSession()
      .then(({ data }) => setHasSession(!!data.session?.user))
      .catch(() => setHasSession(false));
  }, [classId]);

  /* ── Core loader: class, own row, roster ────────────────────────────── */
  const loadAll = useCallback(async () => {
    const supabase = createClient();
    const jsonHeaders = { "content-type": "application/json", ...tokenHeader };

    const [clsRes, ownRes] = await Promise.all([
      supabase.from("live_classes").select("*").eq("id", classId).maybeSingle(),
      fetch(`/api/live-class/classes/${classId}/self`, { headers: jsonHeaders }).catch(() => null),
    ]);

    type SelfBody = { participant?: RosterRow; class?: LiveClassRow };
    const ownBody: SelfBody | null = ownRes?.ok
      ? ((await ownRes.json().catch(() => null)) as SelfBody | null)
      : null;

    // Class row: direct read first (RLS covers teachers and session
    // participants). Credential holders — guests whose participant row has
    // no user_id — can never pass the uid-gated live_classes policy, so the
    // room falls back to the class payload the authorized self route
    // returns; without it a guest would see "class does not exist" instead
    // of the waiting-room queue.
    const classRow: LiveClassRow | null =
      (clsRes.data as LiveClassRow | null) ?? ownBody?.class ?? null;
    if (classRow) setCls(classRow);
    if (!clsRes.error && !clsRes.data && !classRow) setLoadError("This class does not exist.");

    // Own row: credential/session route first, uid-gated view as fallback.
    if (ownRes?.ok) {
      setOwn(ownBody?.participant ?? null);
    } else if (ownRes && (ownRes.status === 401 || ownRes.status === 403)) {
      const { data } = await supabase
        .from("live_class_participants_safe")
        .select("*")
        .eq("class_id", classId)
        .eq("is_self", true)
        .maybeSingle();
      setOwn((data as RosterRow | null) ?? null);
    }

    // Roster through the authorized route in both modes: guests pass their
    // class credential; signed-in participants resolve server-side from the
    // session cookie (the same path /self uses). The direct uid-gated view
    // read is skipped — it only works when the browser client attaches a
    // session to PostgREST, and the server session is authoritative anyway.
    {
      const res = await fetch(`/api/live-class/classes/${classId}/participants`, {
        headers: jsonHeaders,
      }).catch(() => null);
      if (res?.ok) {
        const body = await res.json().catch(() => ({}));
        setRoster((body.participants as RosterRow[] | null) ?? []);
      }
    }
  }, [classId, tokenHeader]);

  useEffect(() => {
    loadAll().catch(() => setLoadError("Could not load the classroom."));
    const t = setInterval(() => loadAll().catch(() => undefined), 5000);
    return () => clearInterval(t);
  }, [loadAll]);

  /* ── LiveKit token mint (only once admission allows it) ─────────────── */
  const ensureToken = useCallback(async () => {
    if (lk.state === "ready" || lk.state === "loading") return;
    setLk({ state: "loading" });
    try {
      const res = await fetch(`/api/live-class/classes/${classId}/token`, {
        method: "POST",
        headers: { "content-type": "application/json", ...tokenHeader },
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 503) {
        setLk({ state: "unconfigured", error: body.error, setup: body.setup });
        return;
      }
      if (!res.ok) {
        setLk({ state: "error", error: body.error ?? "Could not start audio/video." });
        return;
      }
      setLk({
        state: "ready",
        token: body.token,
        // The mint route answers with camelCase (serverUrl/roomName); accept
        // snake_case too so older cached bundles keep connecting.
        url: body.serverUrl ?? body.server_url,
        roomName: body.roomName ?? body.room_name,
      });
    } catch {
      setLk({ state: "error", error: "Network error while starting audio/video." });
    }
  }, [classId, lk.state, tokenHeader]);

  const canEnter = !!own && (own.role === "teacher" || own.status === "admitted");
  useEffect(() => {
    if (canEnter) ensureToken().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEnter]);

  /* ── LiveKit token refresh when media grants change ────────────────────
   * The room token embeds the publish permissions (canPublish/canPublishSources)
   * minted at connect time. A student connects with the flags they have at
   * admission — teachers moderate Allow camera / Allow mic afterwards — so
   * without a re-mint the grant would stay dead until the student reloads.
   * Watch the OWN row (refreshed by the 5s self poll); on a change, re-mint
   * and remount the room with the fresh token so the granted tracks publish.
   * Security is unchanged: only the server decides what the new token allows.
   */
  const grantKey = own ? `${own.can_speak ? 1 : 0}${own.can_video ? 1 : 0}` : null;
  const lastGrantKey = useRef<string | null>(null);
  const intentionalDisconnect = useRef(false);
  useEffect(() => {
    if (grantKey === null) {
      lastGrantKey.current = null;
      return;
    }
    if (lastGrantKey.current === null) {
      lastGrantKey.current = grantKey;
      return;
    }
    if (lastGrantKey.current === grantKey) return;
    // Not connected yet: keep the stale baseline so this effect re-fires
    // once the room is ready and picks the change up then.
    if (!canEnter || lk.state !== "ready") return;
    lastGrantKey.current = grantKey;
    (async () => {
      try {
        const res = await fetch(`/api/live-class/classes/${classId}/token`, {
          method: "POST",
          headers: { "content-type": "application/json", ...tokenHeader },
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.token) return;
        intentionalDisconnect.current = true;
        window.setTimeout(() => {
          intentionalDisconnect.current = false;
        }, 5000);
        setLk({
          state: "ready",
          token: body.token,
          url: body.serverUrl ?? body.server_url,
          roomName: body.roomName ?? body.room_name,
        });
      } catch {
        /* transient — a page reload retries the mint */
      }
    })();
  }, [grantKey, canEnter, lk.state, classId, tokenHeader]);

  /* ── Recording status (visible REC indicator) ────────────────────────── */
  useEffect(() => {
    if (!cls || !canEnter || (cls.status !== "waiting" && cls.status !== "live")) {
      setRecActive(false);
      return;
    }
    let cancelled = false;
    const pull = async () => {
      try {
        let rows: LiveClassRecordingSafeRow[] = [];
        if (tokenHeader["x-live-class-token"]) {
          const res = await fetch(`/api/live-class/classes/${classId}/recording`, {
            headers: { "content-type": "application/json", ...tokenHeader },
          });
          const body = await res.json().catch(() => ({}));
          rows = (body.recordings as LiveClassRecordingSafeRow[] | null) ?? [];
        } else {
          const { data } = await createClient()
            .from("live_class_recordings_safe")
            .select("*")
            .eq("class_id", classId);
          rows = (data as LiveClassRecordingSafeRow[] | null) ?? [];
        }
        if (!cancelled) setRecActive(rows.some((r) => r.status === "starting" || r.status === "active"));
      } catch {
        /* transient */
      }
    };
    pull().catch(() => undefined);
    const t = setInterval(() => pull().catch(() => undefined), 10000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [cls, canEnter, classId, tokenHeader]);

  /* ── Ended-class recordings (replay surface) ────────────────────────── */
  useEffect(() => {
    if (!cls || (cls.status !== "completed" && cls.status !== "cancelled")) return;
    let cancelled = false;
    (async () => {
      try {
        let rows: LiveClassRecordingSafeRow[] = [];
        if (tokenHeader["x-live-class-token"]) {
          const res = await fetch(`/api/live-class/classes/${classId}/recording`, {
            headers: { "content-type": "application/json", ...tokenHeader },
          });
          const body = await res.json().catch(() => ({}));
          rows = (body.recordings as LiveClassRecordingSafeRow[] | null) ?? [];
        } else {
          const { data } = await createClient()
            .from("live_class_recordings_safe")
            .select("*")
            .eq("class_id", classId)
            .order("created_at", { ascending: false });
          rows = (data as LiveClassRecordingSafeRow[] | null) ?? [];
        }
        if (!cancelled) setEndedRecordings(rows.filter((r) => r.status === "completed"));
      } catch {
        /* transient */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cls, classId, tokenHeader]);

  /* ── Leave / hand ────────────────────────────────────────────────────── */
  const leave = useCallback(async () => {
    setLeaving(true);
    try {
      if (own) {
        await fetch(`/api/live-class/classes/${classId}/self`, {
          method: "POST",
          headers: { "content-type": "application/json", ...tokenHeader },
          body: JSON.stringify({ action: "leave" }),
        });
      }
    } catch {
      /* best effort — client-side exit must always proceed */
    }
    sessionStorage.removeItem(tokenKey(classId));
    router.push("/live-class");
  }, [classId, own, router, tokenHeader]);

  const toggleHand = useCallback(async () => {
    if (!own) return;
    await fetch(`/api/live-class/classes/${classId}/self`, {
      method: "POST",
      headers: { "content-type": "application/json", ...tokenHeader },
      body: JSON.stringify({ action: "hand", hand_raised: !own.hand_raised }),
    }).catch(() => undefined);
    setOwn({ ...own, hand_raised: !own.hand_raised });
  }, [classId, own, tokenHeader]);

  const moderate = useCallback(
    async (participantId: string, action: string) => {
      await fetch(`/api/live-class/classes/${classId}/participants`, {
        method: "POST",
        headers: { "content-type": "application/json", ...tokenHeader },
        body: JSON.stringify({ participant_id: participantId, action }),
      }).catch(() => undefined);
      await loadAll().catch(() => undefined);
    },
    [classId, loadAll, tokenHeader],
  );

  async function watchRecording(recordingId: string) {
    const res = await fetch(
      `/api/live-class/classes/${classId}/recording/${recordingId}/playback`,
      { headers: { "content-type": "application/json", ...tokenHeader } },
    ).catch(() => null);
    if (!res || !res.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      alert(body.error ?? "Playback is not available for you.");
      return;
    }
    const body = await res.json();
    window.open(body.url, "_blank", "noopener,noreferrer");
  }

  /* ── Whiteboard loaders (token route vs session view) ───────────────── */
  const loadPage = useCallback(
    async (page: number) => {
      if (tokenHeader["x-live-class-token"]) {
        const res = await fetch(`/api/live-class/classes/${classId}/whiteboard?page=${page}`, {
          headers: { "content-type": "application/json", ...tokenHeader },
        });
        if (!res.ok) return null;
        const body = await res.json().catch(() => ({}));
        return {
          document: body.document as WhiteboardDocument,
          version: body.version as number,
        };
      }
      const { data } = await createClient()
        .from("live_class_whiteboard_documents")
        .select("document, version")
        .eq("class_id", classId)
        .eq("page", page)
        .maybeSingle();
      if (!data) return { document: { objects: [], background: "grid" as const }, version: 0 };
      return {
        document: (data as { document: WhiteboardDocument }).document,
        version: (data as { version: number }).version,
      };
    },
    [classId, tokenHeader],
  );

  const savePage = useCallback(
    async (page: number, doc: WhiteboardDocument, expectedVersion?: number) => {
      const res = await fetch(`/api/live-class/classes/${classId}/whiteboard`, {
        method: "POST",
        headers: { "content-type": "application/json", ...tokenHeader },
        body: JSON.stringify({ page, document: doc, expected_version: expectedVersion }),
      }).catch(() => null);
      if (!res) return { ok: false as const, error: "Network error." };
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false as const, error: body.error ?? "Save failed." };
      return { ok: true as const, version: body.version as number };
    },
    [classId, tokenHeader],
  );

  /* ── Screens ─────────────────────────────────────────────────────────── */

  if (loadError && !cls) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm text-red-700">{loadError}</p>
        <Button className="mt-4" variant="outline" onClick={() => router.push("/live-class")}>
          Back to classes
        </Button>
      </div>
    );
  }
  if (!cls) {
    return <p className="py-20 text-center text-sm text-ink-soft">Opening the classroom…</p>;
  }

  if (cls.status === "completed" || cls.status === "cancelled") {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Badge tone={CLASS_STATUS_TONE[cls.status]}>{CLASS_STATUS_LABEL[cls.status]}</Badge>
        <h1 className="mt-3 font-display text-2xl font-semibold text-evergreen-950">{cls.title}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          This class has ended. Thank you for attending — your attendance is recorded.
        </p>
        <h2 className="mt-6 font-display text-base font-semibold">Recordings you attended</h2>
        {endedRecordings.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">
            No recordings are available for you from this class.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {endedRecordings.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-evergreen-900/10 bg-paper px-4 py-3">
                <span className="text-sm">
                  {r.created_at ? fmtDateTime(new Date(r.created_at)) : ""}
                  {r.duration_seconds ? ` · ${Math.round(r.duration_seconds / 60)} min` : ""}
                </span>
                <Button variant="primary" className="!px-3 !py-1.5 text-xs" onClick={() => watchRecording(r.id)}>
                  <MonitorPlay className="mr-1 inline h-3.5 w-3.5" /> Watch replay
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button className="mt-6" variant="outline" onClick={() => router.push("/live-class")}>
          <ArrowLeft className="mr-1.5 inline h-4 w-4" /> Back to classes
        </Button>
      </div>
    );
  }

  if (cls.status === "draft" || cls.status === "scheduled") {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <Badge tone={CLASS_STATUS_TONE[cls.status]}>{CLASS_STATUS_LABEL[cls.status]}</Badge>
        <h1 className="mt-3 font-display text-2xl font-semibold text-evergreen-950">{cls.title}</h1>
        <p className="mt-2 text-sm text-ink-soft">
          {cls.scheduled_at
            ? `Scheduled for ${fmtDateTime(new Date(cls.scheduled_at))}. The waiting room opens when the teacher starts the class.`
            : "The teacher has not opened this class yet. Check back soon."}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          {own?.role === "teacher" && (
            <Button variant="gold" onClick={() => router.push(`/live-class/${classId}`)}>
              Manage class
            </Button>
          )}
          <Button variant="ghost" onClick={() => router.push("/live-class")}>
            Back to classes
          </Button>
        </div>
      </div>
    );
  }

  if (!own) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="font-display text-xl font-semibold">You are not on the roster</h1>
        <p className="mt-2 text-sm text-ink-soft">
          This classroom is invitation-only. Open your private invitation link to register, or ask
          your teacher for a fresh one.
        </p>
        <Button className="mt-5" variant="outline" onClick={() => router.push("/live-class")}>
          Back to classes
        </Button>
      </div>
    );
  }

  if (own.status === "denied" || own.status === "removed") {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="font-display text-xl font-semibold">
          {own.status === "denied" ? "Entry denied" : "Access removed"}
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          {own.status === "denied"
            ? "The teacher did not admit you to this class."
            : "You have been removed from this class by the teacher."}
        </p>
        <Button className="mt-5" variant="outline" onClick={() => router.push("/live-class")}>
          Back to classes
        </Button>
      </div>
    );
  }

  if (own.status === "waiting" || own.status === "invited") {
    return (
      <div className="mx-auto max-w-xl py-16 text-center" aria-live="polite">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-gold-100 text-gold-700">
          <Radio className="h-7 w-7" />
        </span>
        <h1 className="mt-4 font-display text-xl font-semibold">Waiting for the teacher…</h1>
        <p className="mt-2 text-sm text-ink-soft">
          You are in the queue. The teacher sees you in the waiting room and will admit you — this
          page updates automatically.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="ghost" onClick={leave} disabled={leaving}>
            Leave queue
          </Button>
        </div>
      </div>
    );
  }

  /* Admitted / teacher → the live room */
  const isTeacher = own.role === "teacher";
  const chatDisabled = (cls.settings as Record<string, unknown>)?.chat_disabled === true;
  const canSendChat = isTeacher
    ? cls.status === "waiting" || cls.status === "live"
    : own.status === "admitted" && cls.status === "live" && !chatDisabled;
  const chatReason = isTeacher
    ? "Chat is unavailable while the class is closed."
    : chatDisabled
      ? "The teacher has disabled chat for this class."
      : "Chat opens for students when the class is live.";
  // Earlier returns guarantee status is waiting|live here.
  const canEditBoard =
    isTeacher || (own.status === "admitted" && own.can_whiteboard && cls.status === "live");
  const boardReason =
    cls.status !== "live"
      ? "opens when the class is live"
      : !own.can_whiteboard
        ? "teacher control"
        : "not admitted";

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      {/* Room header */}
      <header className="flex flex-wrap items-center gap-2 border-b border-evergreen-900/10 bg-paper px-3 py-2 sm:px-4">
        <button
          type="button"
          onClick={() => router.push(isTeacher ? `/live-class/${classId}` : "/live-class")}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-ink-soft hover:bg-cream"
        >
          <ArrowLeft className="h-4 w-4" /> {isTeacher ? "Manage" : "Classes"}
        </button>
        <h1 className="min-w-0 flex-1 truncate font-display text-sm font-semibold text-evergreen-950">
          {cls.title}
        </h1>
        <Badge tone={CLASS_STATUS_TONE[cls.status]}>{CLASS_STATUS_LABEL[cls.status]}</Badge>
        {recActive && (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Rec
          </span>
        )}
        <button
          type="button"
          onClick={toggleHand}
          aria-pressed={own.hand_raised}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
            own.hand_raised
              ? "border-gold-400 bg-gold-100 text-gold-800"
              : "border-evergreen-900/15 bg-paper text-ink-soft hover:bg-cream"
          }`}
        >
          <Hand className="h-3.5 w-3.5" /> {own.hand_raised ? "Hand raised" : "Raise hand"}
        </button>
        <Button variant="danger" className="!px-3 !py-1.5 text-xs" onClick={leave} disabled={leaving}>
          {leaving ? "Leaving…" : "Leave"}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Stage */}
        <section className="relative flex min-h-[45vh] flex-1 flex-col bg-evergreen-950">
          {lk.state === "ready" && lk.token && lk.url ? (
            <div className="relative h-full w-full">
            <LiveKitRoom
              key={lk.token}
              className="h-full w-full"
              serverUrl={lk.url}
              token={lk.token}
              audio
              video
              connect
              onDisconnected={() => {
                // A deliberate token refresh (media-grant change) remounts
                // this room — that fires this handler too. Don't navigate
                // away for an intentional reconnect.
                if (intentionalDisconnect.current) {
                  intentionalDisconnect.current = false;
                  return;
                }
                // Keep the class-scoped credential on disconnect: this event
                // also fires when the room component unmounts (navigation),
                // and deleting the credential there locked returning students
                // out of the room — their re-mount then minted without it and
                // fell into the management guard. Revocation happens server
                // side; the explicit Leave button still clears it locally.
                router.push(isTeacher ? `/live-class/${classId}` : "/live-class");
              }}
              onError={(err) => {
                // Network blips are tolerated by LiveKit retries; only surface
                // persistent failures as an honest notice.
                if (String(err).includes("Connection")) {
                  setLk((prev) =>
                    prev.state === "ready" ? { ...prev, error: "Connection interrupted — retrying…" } : prev,
                  );
                }
              }}
            >
              <RoomBridge onData={() => setSyncNonce((n) => n + 1)} onSenderReady={(fn) => (syncSenderRef.current = fn)} />
              <VideoStage />
              <RoomAudioRenderer />
              <ControlBar controls={{ microphone: true, camera: true, screenShare: true, leave: true }} />
            </LiveKitRoom>
            </div>
          ) : lk.state === "unconfigured" ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="max-w-md rounded-2xl border border-amber-400/40 bg-amber-50/10 p-5 text-amber-100">
                <p className="flex items-center gap-2 font-display text-sm font-semibold text-amber-200">
                  <AlertTriangle className="h-4 w-4" /> Audio/video is not configured on this deployment
                </p>
                <p className="mt-2 text-xs leading-relaxed text-amber-100/90">
                  {lk.error ??
                    "This server has no LiveKit credentials yet, so no camera, microphone or screen-share session can be created. Nothing is simulated — chat, the whiteboard and the roster below work fully."}
                </p>
                {lk.setup && lk.setup.length > 0 && (
                  <ul className="mt-2 list-inside list-disc text-[11px] text-amber-100/80">
                    {lk.setup.slice(0, 4).map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : lk.state === "error" ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="max-w-md rounded-2xl border border-red-400/40 bg-red-50/10 p-5 text-red-100">
                <p className="flex items-center gap-2 font-display text-sm font-semibold text-red-200">
                  <AlertTriangle className="h-4 w-4" /> Audio/video unavailable
                </p>
                <p className="mt-2 text-xs text-red-100/90">{lk.error}</p>
                <Button variant="outline" className="mt-3" onClick={() => { setLk({ state: "idle" }); ensureToken(); }}>
                  Try again
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-stone-300">
              {lk.state === "loading" || canEnter ? "Starting audio/video…" : "Waiting for admission…"}
            </div>
          )}
        </section>

        {/* Dock */}
        <aside className="flex min-h-0 w-full flex-col border-t border-evergreen-900/10 bg-paper lg:w-[400px] lg:border-l lg:border-t-0">
          <nav className="flex border-b border-evergreen-900/10" aria-label="Classroom panels">
            {(
              [
                ["people", `People (${roster.filter((r) => r.status === "admitted" || r.status === "waiting").length})`],
                ["chat", "Chat"],
                ["board", "Whiteboard"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id}
                className={`flex-1 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide transition ${
                  tab === id
                    ? "border-b-2 border-evergreen-700 text-evergreen-800"
                    : "text-ink-soft hover:text-evergreen-700"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-hidden p-3">
            {tab === "people" && (
              <PeoplePanel
                rows={roster}
                selfId={own.id}
                isTeacher={isTeacher}
                classStatus={cls.status}
                onModerate={moderate}
              />
            )}
            {tab === "chat" && (
              <LiveClassChat
                classId={classId}
                tokenHeader={tokenHeader}
                canSend={canSendChat}
                disabledReason={chatReason}
                mode={hasSession === false ? "poll" : "realtime"}
              />
            )}
            {tab === "board" && (
              <LiveClassWhiteboard
                canEdit={canEditBoard}
                readOnlyReason={boardReason}
                loadPage={loadPage}
                savePage={savePage}
                syncNonce={syncNonce}
                onSaved={() => {
                  // Broadcast a lightweight sync signal to classmates.
                  syncSenderRef.current?.(JSON.stringify({ t: "wb:sync" }));
                }}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ── Room bridge: data-channel sync in, sync broadcasts out ───────────── */

function RoomBridge({
  onData,
  onSenderReady,
}: {
  onData: () => void;
  onSenderReady: (fn: (json: string) => void) => void;
}) {
  const room = useRoomContext();
  useEffect(() => {
    const handler = (payload: Uint8Array) => {
      try {
        const msg = JSON.parse(new TextDecoder().decode(payload)) as { t?: string };
        if (msg.t === "wb:sync") onData();
      } catch {
        /* ignore non-JSON traffic (LiveKit internals, other apps) */
      }
    };
    room.on("dataReceived", handler);
    onSenderReady((json) => {
      try {
        void room.localParticipant.publishData(new TextEncoder().encode(json), {
          topic: "evalora-wb",
        });
      } catch {
        /* peers converge through the versioned save path regardless */
      }
    });
    return () => {
      room.off("dataReceived", handler);
    };
  }, [room, onData, onSenderReady]);
  return null;
}

/* ── Video stage (inside LiveKitRoom) ─────────────────────────────────── */

function VideoStage() {
  const participants = useParticipants();
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare]);
  const screen = tracks.find((t) => t.source === Track.Source.ScreenShare);
  const cams = tracks.filter((t) => t.source === Track.Source.Camera);

  if (screen) {
    return (
      <div className="relative h-full w-full p-2 pb-16">
        <div className="h-full w-full overflow-hidden rounded-xl bg-black">
          <ParticipantTile trackRef={screen} className="h-full w-full" />
        </div>
        <div className="absolute bottom-16 right-3 flex gap-2">
          {cams.slice(0, 4).map((t) => (
            <div key={`${t.participant.identity}-pip`} className="h-24 w-32 overflow-hidden rounded-lg border border-white/20 bg-black">
              <ParticipantTile trackRef={t} className="h-full w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto grid gap-2 p-2 pb-16 sm:grid-cols-2 xl:grid-cols-3 content-start">
      {cams.length === 0 ? (
        <div className="col-span-full flex flex-col items-center justify-center gap-2 text-stone-400">
          <Video className="h-8 w-8 opacity-60" />
          <p className="text-xs">No cameras are on yet — turn yours on below, or share your screen.</p>
        </div>
      ) : (
        cams.map((t) => (
          <div key={`${t.participant.identity}-cam`} className="relative min-h-[140px] overflow-hidden rounded-xl bg-black">
            <ParticipantTile trackRef={t} className="h-full w-full" />
          </div>
        ))
      )}
      {/* Audio-only participants as presence tiles */}
      {participants
        .filter((p) => !cams.some((c) => c.participant.identity === p.identity))
        .map((p) => (
          <div
            key={p.identity}
            className="flex min-h-[100px] flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 text-stone-300"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-evergreen-700 text-sm font-bold text-white">
              {(p.name || p.identity).charAt(0).toUpperCase()}
            </span>
            <span className="max-w-[90%] truncate text-xs">{p.name || p.identity}</span>
            {!p.isMicrophoneEnabled && <MicOff className="h-3.5 w-3.5 text-stone-500" />}
          </div>
        ))}
    </div>
  );
}

/* ── People panel ─────────────────────────────────────────────────────── */

function PeoplePanel({
  rows,
  selfId,
  isTeacher,
  classStatus,
  onModerate,
}: {
  rows: RosterRow[];
  selfId: string;
  isTeacher: boolean;
  classStatus: LiveClassRow["status"];
  onModerate: (participantId: string, action: string) => Promise<void>;
}) {
  const waiting = rows.filter((r) => r.status === "waiting" || r.status === "invited");
  const active = rows.filter((r) => r.status === "admitted" || r.status === "left");

  return (
    <div className="h-full overflow-y-auto pr-1">
      {isTeacher && waiting.length > 0 && (
        <div className="mb-3 rounded-xl border border-gold-300 bg-gold-50 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gold-800">
            Waiting room ({waiting.length})
          </p>
          <ul className="space-y-2">
            {waiting.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{r.display_name}</span>
                <span className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onModerate(r.id, "admit")}
                    className="inline-flex items-center gap-1 rounded-lg bg-evergreen-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-evergreen-800"
                  >
                    <UserCheck className="h-3 w-3" /> Admit
                  </button>
                  <button
                    type="button"
                    onClick={() => onModerate(r.id, "deny")}
                    className="inline-flex items-center gap-1 rounded-lg border border-evergreen-900/20 px-2 py-1 text-[11px] font-medium hover:bg-cream"
                  >
                    <UserX className="h-3 w-3" /> Deny
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="space-y-2">
        {active.map((r) => {
          const isSelf = r.id === selfId;
          return (
            <li
              key={r.id}
              className={`rounded-xl border px-3 py-2.5 ${
                isSelf ? "border-evergreen-300 bg-evergreen-50/60" : "border-evergreen-900/10 bg-cream"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {r.display_name}
                    {isSelf && <span className="ml-1.5 text-[10px] font-semibold uppercase text-evergreen-600">you</span>}
                    {r.role === "teacher" && <Badge tone="gold">Teacher</Badge>}
                    {r.hand_raised && <Badge tone="amber">✋</Badge>}
                    {r.status === "left" && <Badge tone="gray">left</Badge>}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-ink-soft">
                  {r.can_speak ? <Mic className="h-3.5 w-3.5 text-evergreen-700" /> : <MicOff className="h-3.5 w-3.5 text-stone-400" />}
                  {r.can_video ? <Video className="h-3.5 w-3.5 text-evergreen-700" /> : <VideoOff className="h-3.5 w-3.5 text-stone-400" />}
                  {r.can_whiteboard && <ShieldCheck className="h-3.5 w-3.5 text-evergreen-700" />}
                  {isTeacher && r.role !== "teacher" && (
                    <span className="ml-1 flex gap-1">
                      <MiniAct label={r.can_speak ? "Mute" : "Allow mic"} onClick={() => onModerate(r.id, r.can_speak ? "revoke_speak" : "grant_speak")}>
                        {r.can_speak ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                      </MiniAct>
                      <MiniAct label={r.can_video ? "Stop camera" : "Allow camera"} onClick={() => onModerate(r.id, r.can_video ? "revoke_video" : "grant_video")}>
                        {r.can_video ? <VideoOff className="h-3 w-3" /> : <Video className="h-3 w-3" />}
                      </MiniAct>
                      <MiniAct label="Whiteboard" onClick={() => onModerate(r.id, r.can_whiteboard ? "revoke_whiteboard" : "grant_whiteboard")}>
                        <ShieldCheck className="h-3 w-3" />
                      </MiniAct>
                      {r.hand_raised && (
                        <MiniAct label="Lower hand" onClick={() => onModerate(r.id, "lower_hand")}>
                          <Hand className="h-3 w-3" />
                        </MiniAct>
                      )}
                      <MiniAct label="Remove" danger onClick={() => onModerate(r.id, "remove")}>
                        <Trash2 className="h-3 w-3" />
                      </MiniAct>
                    </span>
                  )}
                </div>
              </div>
              {classStatus === "live" && r.status === "left" && (
                <p className="mt-1 text-[11px] text-ink-soft">Left the room — read-only until the next class session.</p>
              )}
            </li>
          );
        })}
        {active.length === 0 && (
          <li className="rounded-xl border border-dashed border-evergreen-900/15 px-3 py-6 text-center text-xs text-ink-soft">
            Nobody has entered yet.
          </li>
        )}
      </ul>
    </div>
  );
}

function MiniAct({
  children,
  label,
  danger,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-6 w-6 items-center justify-center rounded-md border transition ${
        danger
          ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
          : "border-evergreen-900/15 bg-paper hover:bg-cream"
      }`}
    >
      {children}
    </button>
  );
}
