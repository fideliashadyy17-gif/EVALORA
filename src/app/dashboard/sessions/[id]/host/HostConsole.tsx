"use client";

import { ParticipantAvatar } from "@/components/ParticipantAvatar";
import { RichContent } from "@/components/RichContent";
import type { RichDoc } from "@/lib/content";
import { parseLiveSettings } from "@/lib/live";
import { Badge, Button, Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { screenLinks } from "@/lib/liveLinks";
import { mmss } from "@/lib/utils";
import { Eye, Flag, Lock, Play, Radio, Sparkles, Trophy, Unlock, UserCheck, Users, UserX, Wifi } from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  hostEnd,
  hostFinishPresentation,
  hostNext,
  hostPauseToggle,
  hostPrev,
  hostRevealNextPlace,
  hostRevealResults,
  hostReplayPodium,
  hostSetAnswerLock,
  hostShowFullBoard,
  hostRevokeDisplayToken,
  hostRotateDisplayToken,
  hostSetAdmission,
  hostSetApprovalRequired,
  hostSetParticipantStatus,
  hostSetPhase,
  hostStart,
  hostUpdateLiveSettings,
} from "./actions";

interface Session {
  id: string;
  join_code: string;
  title: string | null;
  mode: string;
  status: string;
  phase?: string;
  answer_locked?: boolean;
  presentation_stage?: string;
  session_round?: number;
  current_question_index: number;
  question_started_at: string | null;
  question_deadline_at?: string | null;
  admission_open?: boolean;
  require_approval?: boolean;
  display_token_version?: number;
  settings: Record<string, unknown>;
}

interface QRow {
  id: string;
  prompt: string;
  prompt_doc?: RichDoc | null;
  type: string;
  time_limit_seconds: number | null;
}

interface HostParticipant {
  id: string;
  display_name: string;
  participant_ref: string | null;
  avatar_key: string;
  score: number;
  status: string;
  current_index: number;
  joined_at: string;
  last_seen_at: string;
  reconnect_count: number;
  connected: boolean;
  answered_current: boolean;
  answers_count: number;
  average_response_ms: number | null;
  last_response_ms: number | null;
  /** Personal extra time granted by the host, in milliseconds. */
  extra_time_ms: number;
}

interface HostState {
  server_now: string;
  session: Session;
  public_screen_path: string;
  progress: { index: number; total: number; remaining_after_current: number; percent: number };
  current_question: {
    type: string;
    time_limit_seconds: number;
    correct_summary: string[];
    correct_option_ids: string[];
    options: { id: string; label: string; content_doc?: RichDoc | null }[];
    option_distribution: Record<string, number>;
  } | null;
  counts: {
    registered: number;
    joined: number;
    active: number;
    pending: number;
    connected: number;
    disconnected: number;
    finished: number;
    answered_current: number;
    not_answered_current: number;
  };
  participants: HostParticipant[];
}

type ActionResult = { ok?: boolean; error?: string; public_screen_path?: string } | void;

export function HostConsole({
  session: initial,
  competition,
  publicScreenPath,
  questions,
  timePerQuestion,
  appUrl,
}: {
  session: Session;
  competition: { id: string; title: string } | null;
  publicScreenPath: string;
  questions: QRow[];
  timePerQuestion: number;
  appUrl: string;
}) {
  const [session, setSession] = useState(initial);
  const [hostData, setHostData] = useState<HostState | null>(null);
  const [screenPath, setScreenPath] = useState(publicScreenPath);
  const [qr, setQr] = useState("");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [volume, setVolume] = useState(() => Math.round(parseLiveSettings(initial.settings).audio.volume * 100));
  // Built lazily and defensively: `createBrowserClient` throws when the public
  // Supabase settings are absent from the bundle, and this call site runs during
  // render — so a throw here replaced the host console with a client-side
  // exception for the teacher running the quiz. Every realtime update in this
  // console is also fetched by its polling loop, so a null client only costs
  // latency.
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  if (supabaseRef.current === null) {
    try {
      supabaseRef.current = createClient();
    } catch {
      supabaseRef.current = null;
    }
  }
  const offsetRef = useRef(0);
  const displayVersionRef = useRef(Number(initial.display_token_version ?? 1));

  const joinUrl = `${appUrl}/play/${session.join_code}`;
  // `screenUrl` is the canonical link to copy for a projector; `hostScreenUrl`
  // stays on the hostname this console is served from, so the organizer's own
  // session cookie is actually sent with it (cookies are host-scoped, and the
  // console can be used on any of this deployment's domains). The extra `host`
  // flag only lets the page explain a genuinely missing toolbar.
  const { absolute: screenUrl, host: hostScreenUrl } = screenLinks(screenPath, appUrl);
  const current = questions[session.current_question_index] ?? null;
  const settings = useMemo(() => parseLiveSettings(session.settings), [session.settings]);
  const participants = hostData?.participants ?? [];
  const counts = hostData?.counts;
  const phase = hostData?.session.phase ?? session.phase ?? "waiting";

  useEffect(() => {
    QRCode.toDataURL(joinUrl, { width: 220, margin: 1 }).then(setQr).catch(() => setQr(""));
  }, [joinUrl]);

  const broadcast = useCallback(async () => {
    try {
      const supabase = supabaseRef.current;
      if (!supabase) return;
      await supabase.channel(`live:${session.id}`).send({
        type: "broadcast",
        event: "state-changed",
        payload: { at: Date.now() },
      });
    } catch {
      // Polling remains the recovery path; broadcasts carry no data.
    }
  }, [session.id]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/live/host/state?session_id=${session.id}`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as HostState | null;
      if (!res.ok || !data) throw new Error("host state unavailable");
      offsetRef.current = new Date(data.server_now).getTime() - Date.now();
      setHostData(data);
      setSession(data.session);
      setConnectionError(false);
      const version = Number(data.session.display_token_version ?? 1);
      if (version !== displayVersionRef.current) {
        displayVersionRef.current = version;
        setScreenPath(data.public_screen_path);
      }
    } catch {
      setConnectionError(true);
    }
  }, [session.id]);

  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, 2000);
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  async function act(fn: () => Promise<ActionResult>) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = await fn();
      if (result && "error" in result && result.error) setActionError(result.error);
      if (result && "public_screen_path" in result && result.public_screen_path) {
        displayVersionRef.current += 1;
        setScreenPath(result.public_screen_path);
      }
      await refresh();
      await broadcast();
    } catch {
      setActionError("The action could not be completed. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyScreenLink() {
    try {
      await navigator.clipboard.writeText(new URL(screenUrl, window.location.origin).toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setActionError("Copy failed in this browser. Open the screen link and copy it from the address bar.");
    }
  }

  const serverNow = now + offsetRef.current;
  const startsAt = session.question_started_at ? new Date(session.question_started_at).getTime() : null;
  const deadlineAt = session.question_deadline_at
    ? new Date(session.question_deadline_at).getTime()
    : startsAt
      ? startsAt + (current?.time_limit_seconds ?? timePerQuestion) * 1000
      : null;
  const countdownSeconds = startsAt && serverNow < startsAt ? Math.ceil((startsAt - serverNow) / 1000) : null;
  const remainingSeconds = deadlineAt ? Math.max(0, Math.ceil((deadlineAt - serverNow) / 1000)) : null;
  const phaseLabel = livePhaseLabel(session, phase);
  const answered = counts?.answered_current ?? 0;
  const activeCount = counts?.active ?? 0;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
      <div className="min-w-0 space-y-6">
        <Card className="overflow-hidden">
          <div className="border-b border-evergreen-900/10 bg-evergreen-950 px-6 py-5 text-white">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">
                  <Radio className="h-4 w-4" /> Private host control screen
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold">
                  {competition?.title ?? session.title ?? "Live competition"}
                </h2>
                <p className="mt-1 text-sm text-evergreen-100">
                  {competition ? `Competition ${competition.id.slice(0, 8)}… · ` : ""}Session {session.id.slice(0, 8)}… · Code {session.join_code}
                </p>
              </div>
              <div className="text-right">
                <Badge tone={session.status === "live" ? "amber" : session.status === "ended" ? "gray" : "green"} className="px-3 py-1 text-sm">
                  {phaseLabel}
                </Badge>
                {countdownSeconds !== null && session.status === "live" ? (
                  <p className="mt-2 font-display text-3xl font-bold text-gold-300">Starts in {countdownSeconds}s</p>
                ) : remainingSeconds !== null && session.status === "live" && session.mode === "synchronized" ? (
                  <p className="mt-2 font-display text-4xl font-bold tabular-nums">{mmss(remainingSeconds)}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="p-6">
            {connectionError && (
              <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
                Reconnecting to the authoritative host state… Controls remain server-validated when the connection returns.
              </p>
            )}
            {actionError && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{actionError}</p>}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Registered" value={counts?.registered ?? "—"} detail={`${counts?.joined ?? 0} joined live`} />
              <Stat label="Connected" value={counts?.connected ?? "—"} detail={`${counts?.disconnected ?? 0} disconnected`} />
              <Stat
                label="Answered current"
                value={session.mode === "synchronized" ? `${answered}/${activeCount}` : "Per participant"}
                detail={session.mode === "synchronized" ? `${counts?.not_answered_current ?? 0} waiting` : "Self-paced progress"}
              />
              <Stat
                label="Question progress"
                value={questions.length ? `${Math.max(0, session.current_question_index + 1)}/${questions.length}` : "—"}
                detail={`${hostData?.progress.remaining_after_current ?? Math.max(0, questions.length - session.current_question_index - 1)} remaining after this`}
              />
            </div>

            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-evergreen-100" aria-label="Competition progress">
              <div
                className="h-full bg-evergreen-700 transition-all"
                style={{ width: `${hostData?.progress.percent ?? 0}%` }}
              />
            </div>

            <section className="mt-6 rounded-2xl border border-evergreen-900/10 bg-cream p-4">
              <h3 className="font-display text-base font-semibold text-evergreen-950">Competition flow</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {session.status === "lobby" && (
                  <Button variant="gold" disabled={busy} onClick={() => act(() => hostStart(session.id))} className="px-6 py-3">
                    <Play className="h-4 w-4" aria-hidden="true" /> Start competition
                  </Button>
                )}
                {(session.status === "live" || session.status === "paused") && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostPauseToggle(session.id))} className="py-3">
                    {session.status === "paused" ? "Resume" : "Pause"}
                  </Button>
                )}
                {session.mode === "synchronized" && ["live", "paused"].includes(session.status) && phase !== "answer_reveal" && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostSetPhase(session.id, "answer_reveal"))} className="py-3">
                    <Eye className="mr-2 h-4 w-4" /> Reveal correct answer
                  </Button>
                )}
                {session.mode === "synchronized" && ["live", "paused"].includes(session.status) && phase === "answer_reveal" && session.status === "live" && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostSetPhase(session.id, "question"))} className="py-3">
                    Back to question
                  </Button>
                )}
                {["live", "paused"].includes(session.status) && phase !== "leaderboard" && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostSetPhase(session.id, "leaderboard"))} className="py-3">
                    <Trophy className="mr-2 h-4 w-4" /> Show intermediate rankings
                  </Button>
                )}
                {phase === "leaderboard" && session.status === "live" && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostSetPhase(session.id, "question"))} className="py-3">
                    Return to question
                  </Button>
                )}
                {session.mode === "synchronized" && (session.status === "live" || session.status === "paused") && (
                  <Button variant="outline" disabled={busy || session.current_question_index <= 0} onClick={() => act(() => hostPrev(session.id))} className="py-3">
                    ← Previous question
                  </Button>
                )}
                {session.mode === "synchronized" && (session.status === "live" || session.status === "paused") && (
                  <Button variant="gold" disabled={busy} onClick={() => act(() => hostNext(session.id))} className="px-6 py-3">
                    {session.current_question_index + 1 >= questions.length ? (
                      <><Flag className="h-4 w-4" aria-hidden="true" /> Finish competition</>
                    ) : (
                      "Next question →"
                    )}
                  </Button>
                )}
                {(session.status === "live" || session.status === "paused") && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostSetAnswerLock(session.id, !session.answer_locked))} className="py-3">
                    {session.answer_locked ? (
                      <><Unlock className="h-4 w-4" aria-hidden="true" /> Unlock answers</>
                    ) : (
                      <><Lock className="h-4 w-4" aria-hidden="true" /> Lock answers</>
                    )}
                  </Button>
                )}
                {session.status === "ended" && session.presentation_stage !== "suspense" && session.presentation_stage !== "third" && session.presentation_stage !== "second" && session.presentation_stage !== "champion" && session.presentation_stage !== "board" && session.presentation_stage !== "finished" && (
                  <Button variant="gold" disabled={busy} onClick={() => act(() => hostRevealResults(session.id))} className="px-6 py-3">
                    <Sparkles className="h-4 w-4" aria-hidden="true" /> Reveal final results
                  </Button>
                )}
                {session.status === "ended" && ["suspense", "third", "second", "champion"].includes(String(session.presentation_stage)) && (
                  <Button variant="gold" disabled={busy} onClick={() => act(() => hostRevealNextPlace(session.id))} className="px-6 py-3">
                    Reveal next place
                  </Button>
                )}
                {session.status === "ended" && ["third", "second", "champion"].includes(String(session.presentation_stage)) && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostShowFullBoard(session.id))} className="py-3">
                    Full leaderboard
                  </Button>
                )}
                {session.status === "ended" && ["champion", "board"].includes(String(session.presentation_stage)) && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostReplayPodium(session.id))} className="py-3">
                    ↺ Replay podium
                  </Button>
                )}
                {session.status === "ended" && session.presentation_stage !== "finished" && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostFinishPresentation(session.id))} className="py-3">
                    ✅ Finish & return to waiting room
                  </Button>
                )}
                {session.status !== "ended" && (
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => {
                      if (confirm("End this competition for everyone? Scores and answers already recorded will be kept.")) {
                        act(() => hostEnd(session.id));
                      }
                    }}
                    className="py-3"
                  >
                    End competition
                  </Button>
                )}
                {session.status === "ended" && phase !== "podium" && (
                  <Button variant="gold" disabled={busy} onClick={() => act(() => hostSetPhase(session.id, "podium"))} className="px-6 py-3">
                    <Trophy className="mr-2 h-4 w-4" /> Display final podium
                  </Button>
                )}
                {session.status === "ended" && phase === "podium" && (
                  <Button variant="outline" disabled={busy} onClick={() => act(() => hostSetPhase(session.id, "completed"))} className="py-3">
                    Hide final podium
                  </Button>
                )}
              </div>
            </section>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <section className="rounded-2xl border border-evergreen-900/10 p-4">
                <h3 className="font-display text-base font-semibold text-evergreen-950">Room & admission</h3>
                <div className="mt-3 space-y-3">
                  <Toggle
                    label={session.admission_open !== false ? "Admission open" : "Admission closed"}
                    hint="Existing participants can reconnect; new joins are blocked when closed."
                    checked={session.admission_open !== false}
                    disabled={busy || session.status === "ended"}
                    onChange={(v) => act(() => hostSetAdmission(session.id, v))}
                  />
                  <Toggle
                    label="Require participant approval"
                    hint="New participants wait in Pending until you approve them."
                    checked={Boolean(session.require_approval)}
                    disabled={busy || session.status === "ended"}
                    onChange={(v) => act(() => hostSetApprovalRequired(session.id, v))}
                  />
                  <Toggle
                    label="Allow final leaderboard data"
                    hint="Public rankings still appear only in leaderboard or podium phase."
                    checked={settings.show_leaderboard}
                    disabled={busy}
                    onChange={(v) => act(() => hostUpdateLiveSettings(session.id, { show_leaderboard: v }))}
                  />
                </div>
              </section>

              <section className="rounded-2xl border border-evergreen-900/10 p-4">
                <h3 className="font-display text-base font-semibold text-evergreen-950">Participant entry</h3>
                <div className="mt-3 flex items-center gap-4">
                  {qr && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qr} alt="QR code for participants to join" className="h-24 w-24 rounded-lg border border-evergreen-900/15 bg-white p-1" />
                  )}
                  <div className="min-w-0">
                    <p className="break-all font-mono text-xs text-ink-soft">{joinUrl}</p>
                    <p className="mt-1 font-display text-4xl font-bold tracking-[0.18em] text-evergreen-800">{session.join_code}</p>
                    <p className="text-xs text-ink-soft">Students choose a name and illustrated avatar on their own device.</p>
                  </div>
                </div>
              </section>
            </div>

            <section className="mt-4 rounded-2xl border border-gold-500/40 bg-gold-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-evergreen-950">Secure public projection screen</h3>
                  <p className="mt-1 max-w-2xl text-sm text-ink-soft">
                    Open this separate token-protected link on the projector/TV. Rotate or revoke it if the link is shared outside the room.
                    {" "}Open it from here to keep your organizer controls — it stays on the address you are signed in on; the copied link stays a clean projection for the room.
                  </p>
                </div>
                <Badge tone={settings.projector_enabled ? "green" : "red"}>{settings.projector_enabled ? "Enabled" : "Revoked / disabled"}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={hostScreenUrl} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg bg-evergreen-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-evergreen-700">
                  Open Public Live Screen ↗
                </a>
                <Button variant="outline" disabled={busy} onClick={copyScreenLink}>{copied ? "Copied ✓" : "Copy secure link"}</Button>
                <Button variant="outline" disabled={busy} onClick={() => act(() => hostRotateDisplayToken(session.id))}>
                  Rotate token
                </Button>
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Revoke the current public-screen link and disable the screen?")) act(() => hostRevokeDisplayToken(session.id));
                  }}
                >
                  Revoke screen
                </Button>
              </div>
              <p className="mt-2 break-all font-mono text-[11px] text-ink-soft">{screenUrl}</p>
            </section>
          </div>
        </Card>

        {session.mode === "synchronized" && current && ["live", "paused"].includes(session.status) && (
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-evergreen-700">Organizer-only current question</p>
                <h2 className="mt-1 font-display text-xl font-semibold text-evergreen-950">
                  Question {session.current_question_index + 1} of {questions.length}
                </h2>
              </div>
              <Badge tone={phase === "answer_reveal" ? "green" : phase === "time_expired" ? "red" : "gold"}>{phaseLabel}</Badge>
            </div>
            <div className="mt-4 rounded-2xl bg-cream p-5 text-lg font-medium text-ink">
              <RichContent doc={current.prompt_doc ?? null} text={current.prompt} />
            </div>
            <div className="mt-4">
              <div className="flex justify-between text-sm font-medium text-ink-soft">
                <span>{answered} answered</span>
                <span>{counts?.not_answered_current ?? 0} not answered</span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-evergreen-100">
                <div className="h-full bg-gold-500 transition-all" style={{ width: `${activeCount ? (answered / activeCount) * 100 : 0}%` }} />
              </div>
            </div>

            {hostData?.current_question && (
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <details className="rounded-2xl border border-evergreen-900/10 p-4">
                  <summary className="cursor-pointer font-semibold text-evergreen-950">Private answer key</summary>
                  {hostData.current_question.correct_summary.length ? (
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink">
                      {hostData.current_question.correct_summary.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-ink-soft">No automatic answer key for this question type.</p>
                  )}
                </details>
                <div className="rounded-2xl border border-evergreen-900/10 p-4">
                  <h3 className="font-semibold text-evergreen-950">Live answer distribution</h3>
                  {hostData.current_question.options.length ? (
                    <div className="mt-3 space-y-2">
                      {hostData.current_question.options.map((o, i) => {
                        const n = hostData.current_question?.option_distribution[o.id] ?? 0;
                        const correct = hostData.current_question?.correct_option_ids.includes(o.id);
                        return (
                          <div key={o.id} className="flex items-center gap-2 text-sm">
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${correct ? "bg-evergreen-700 text-white" : "bg-cream text-ink-soft"}`}>{String.fromCharCode(65 + i)}</span>
                            <span className="min-w-0 flex-1 truncate"><RichContent doc={o.content_doc ?? null} text={o.label} /></span>
                            <strong className="tabular-nums">{n}</strong>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-ink-soft">{answered} response(s) recorded. Individual responses stay in the private report.</p>
                  )}
                </div>
              </div>
            )}
          </Card>
        )}

        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Public-screen sound & presentation</h2>
          <p className="mt-1 text-sm text-ink-soft">
            The projection computer owns the room soundtrack and starts it after its operator presses “Sound”. Student devices stay silent unless you
            explicitly share the music with them, so a room never hears the same track twice. Every listener can still lower the volume or mute on their own device.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Toggle
              label="Room audio (master)"
              checked={settings.audio.enabled}
              disabled={busy}
              onChange={(v) => act(() => hostUpdateLiveSettings(session.id, { audio: { enabled: v } }))}
            />
            <Toggle
              label="Music on the public screen"
              checked={settings.audio.music_enabled && settings.audio.theme !== "off"}
              disabled={busy}
              onChange={(v) => act(() => hostUpdateLiveSettings(session.id, { audio: { music_enabled: v } }))}
            />
            <Toggle
              label="Sound effects (correct, incorrect, transitions)"
              checked={settings.audio.sfx_enabled && settings.audio.sound_effects}
              disabled={busy}
              onChange={(v) => act(() => hostUpdateLiveSettings(session.id, { audio: { sfx_enabled: v } }))}
            />
            <label className="block">
              <span className="text-sm font-semibold text-evergreen-950">Music identity</span>
              <select
                className="mt-2 w-full rounded-xl border border-evergreen-900/20 bg-white px-3 py-2.5"
                value={settings.audio.theme}
                disabled={busy}
                onChange={(e) => act(() => hostUpdateLiveSettings(session.id, { audio: { theme: e.target.value as typeof settings.audio.theme } }))}
              >
                <option value="evergreen">Evergreen — original EVALORA score</option>
                <option value="focus">Focus — calmer evening sitting</option>
                <option value="celebration">Celebration — finals &amp; winners</option>
                <option value="off">Off</option>
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-evergreen-950">Volume: {volume}%</span>
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                disabled={busy}
                onChange={(e) => setVolume(Number(e.target.value))}
                onMouseUp={() => act(() => hostUpdateLiveSettings(session.id, { audio: { volume: volume / 100 } }))}
                onTouchEnd={() => act(() => hostUpdateLiveSettings(session.id, { audio: { volume: volume / 100 } }))}
                onBlur={() => {
                  if (Math.abs(settings.audio.volume - volume / 100) > 0.001) {
                    act(() => hostUpdateLiveSettings(session.id, { audio: { volume: volume / 100 } }));
                  }
                }}
                className="mt-3 w-full accent-evergreen-700"
              />
            </label>
            <Toggle
              label="Public-screen animations"
              checked={settings.presentation.animations_enabled}
              disabled={busy}
              onChange={(v) => act(() => hostUpdateLiveSettings(session.id, { presentation: { animations_enabled: v } }))}
            />
            <Toggle
              label="Show join code while waiting"
              checked={settings.presentation.show_join_code_on_screen}
              disabled={busy}
              onChange={(v) => act(() => hostUpdateLiveSettings(session.id, { presentation: { show_join_code_on_screen: v } }))}
            />
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Questions in this session</h2>
          <ol className="mt-3 divide-y divide-evergreen-900/10">
            {questions.map((q, i) => (
              <li key={q.id} className={`flex items-center gap-3 py-2.5 ${i === session.current_question_index && session.status === "live" ? "rounded-lg bg-gold-50 px-2 font-semibold" : ""}`}>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-evergreen-100 text-xs font-bold text-evergreen-800">{i + 1}</span>
                <span className="line-clamp-1 min-w-0 flex-1 text-sm"><RichContent doc={q.prompt_doc ?? null} text={q.prompt} /></span>
                <Badge tone="gray">{q.type.replace(/_/g, " ")}</Badge>
              </li>
            ))}
          </ol>
          {session.status === "ended" && (
            <p className="mt-4 rounded-xl bg-evergreen-50 px-4 py-3 text-sm text-ink">
              Full results and CSV export are available in the{" "}
              <a href={`/dashboard/reports/session/${session.id}`} className="font-semibold text-evergreen-700 underline underline-offset-2">session report</a>.
            </p>
          )}
        </Card>
      </div>

      <Card className="h-fit overflow-hidden xl:sticky xl:top-6">
        <div className="border-b border-evergreen-900/10 bg-cream px-5 py-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
            <Users className="h-5 w-5" /> Live participant monitor
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-soft">
            <Wifi className="h-4 w-4" /> {counts?.connected ?? 0} connected · {counts?.pending ?? 0} pending · {participants.length} records
          </p>
        </div>
        <div className="max-h-[78vh] overflow-y-auto p-3">
          {!hostData ? (
            <p className="px-2 py-6 text-sm text-ink-soft">Loading live participants…</p>
          ) : participants.length === 0 ? (
            <p className="px-2 py-6 text-sm text-ink-soft">No participants yet. Share the code or QR code to fill the waiting room.</p>
          ) : (
            <ol className="space-y-2">
              {participants.map((p, i) => (
                <li key={p.id} className={`rounded-2xl border p-3 ${p.status === "pending" ? "border-gold-500/60 bg-gold-50" : "border-evergreen-900/10 bg-white"} ${["rejected", "blocked"].includes(p.status) ? "opacity-55" : ""}`}>
                  <div className="flex items-start gap-3">
                    <span className="mt-1 w-5 text-right text-xs font-bold text-ink-soft">{i + 1}</span>
                    <ParticipantAvatar avatarKey={p.avatar_key} name={p.display_name} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="min-w-0 flex-1 truncate font-semibold text-ink">{p.display_name}</p>
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.connected ? "bg-emerald-500" : "bg-red-400"}`} title={p.connected ? "Connected" : "Disconnected"} />
                      </div>
                      <p className="truncate text-xs text-ink-soft">
                        {p.participant_ref ? `${p.participant_ref} · ` : ""}{statusLabel(p.status)} · last seen {lastSeenLabel(p.last_seen_at, serverNow)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-medium">
                        <span className="rounded-full bg-evergreen-50 px-2 py-1">{p.score} pts</span>
                        <span className="rounded-full bg-cream px-2 py-1">{p.answers_count} answered</span>
                        {session.mode === "synchronized" && (
                          <span className={`rounded-full px-2 py-1 ${p.answered_current ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
                            {p.answered_current ? "Current ✓" : "Current —"}
                          </span>
                        )}
                        {p.average_response_ms !== null && <span className="rounded-full bg-cream px-2 py-1">avg {(p.average_response_ms / 1000).toFixed(1)}s</span>}
                        {p.reconnect_count > 0 && <span className="rounded-full bg-blue-50 px-2 py-1">↻ reconnected ×{p.reconnect_count}</span>}
                        {p.extra_time_ms > 0 && (
                          <span className="rounded-full bg-evergreen-700 px-2 py-1 text-white">+{Math.round(p.extra_time_ms / 1000)}s extra time</span>
                        )}
                      </div>
                      <ParticipantActions participant={p} busy={busy} ended={session.status === "ended"} act={act} sessionId={session.id} />
                      <ParticipantExtraTime
                        participant={p}
                        busy={busy}
                        ended={session.status === "ended"}
                        act={act}
                        sessionId={session.id}
                        synchronized={session.mode === "synchronized"}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Card>
    </div>
  );
}

function ParticipantActions({
  participant,
  busy,
  ended,
  sessionId,
  act,
}: {
  participant: HostParticipant;
  busy: boolean;
  ended: boolean;
  sessionId: string;
  act: (fn: () => Promise<ActionResult>) => Promise<void>;
}) {
  if (ended) return null;
  const set = (status: "pending" | "admitted" | "rejected" | "blocked") =>
    act(() => hostSetParticipantStatus(sessionId, participant.id, status));
  return (
    <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
      {participant.status === "pending" && (
        <>
          <button disabled={busy} onClick={() => set("admitted")} className="inline-flex items-center gap-1 rounded-full bg-evergreen-700 px-2.5 py-1.5 text-white disabled:opacity-50">
            <UserCheck className="h-3.5 w-3.5" /> Approve
          </button>
          <button disabled={busy} onClick={() => set("rejected")} className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1.5 text-red-700 disabled:opacity-50">
            <UserX className="h-3.5 w-3.5" /> Reject
          </button>
        </>
      )}
      {["admitted", "finished"].includes(participant.status) && (
        <button disabled={busy} onClick={() => set("blocked")} className="rounded-full bg-red-50 px-2.5 py-1.5 text-red-700 disabled:opacity-50">
          Remove / block
        </button>
      )}
      {["rejected", "blocked"].includes(participant.status) && (
        <button disabled={busy} onClick={() => set("admitted")} className="rounded-full bg-evergreen-50 px-2.5 py-1.5 text-evergreen-800 disabled:opacity-50">
          Restore
        </button>
      )}
    </div>
  );
}

/**
 * Personal extra time for one participant.
 *
 * A dropped connection or a slow device costs one person time without changing
 * what everyone else sees. This grants that person a personal allowance: the
 * room's countdown, the projected screen and every other participant's window
 * are untouched, and only when THIS participant may still answer is extended.
 * It is deliberately unavailable in self-paced sessions, where there is no
 * shared window to extend.
 */
function ParticipantExtraTime({
  participant,
  busy,
  ended,
  sessionId,
  synchronized,
  act,
}: {
  participant: HostParticipant;
  busy: boolean;
  ended: boolean;
  sessionId: string;
  synchronized: boolean;
  act: (fn: () => Promise<ActionResult>) => Promise<void>;
}) {
  if (ended || !synchronized) return null;
  const grant = (seconds: number) =>
    act(async () => {
      const res = await fetch("/api/live/participants/extra-time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, participant_id: participant.id, seconds, mode: "add" }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) return { error: data?.error ?? "The extra time could not be granted." };
      return { ok: true };
    });
  const clear = () =>
    act(async () => {
      const res = await fetch("/api/live/participants/extra-time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, participant_id: participant.id, seconds: 0, mode: "clear" }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) return { error: data?.error ?? "The extra time could not be cleared." };
      return { ok: true };
    });
  const has = participant.extra_time_ms > 0;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
      <span className="text-ink-soft">Extra time:</span>
      {[15, 30, 60].map((seconds) => (
        <button
          key={seconds}
          disabled={busy}
          onClick={() => grant(seconds)}
          className="rounded-full border border-evergreen-900/15 bg-cream px-2.5 py-1 text-evergreen-900 hover:bg-evergreen-50 disabled:opacity-50"
          title={`Give ${participant.display_name} ${seconds} more seconds on the current question without changing anyone else's timer`}
        >
          +{seconds}s
        </button>
      ))}
      {has && (
        <button
          disabled={busy}
          onClick={clear}
          className="rounded-full border border-evergreen-900/15 bg-white px-2.5 py-1 text-ink-soft hover:bg-cream disabled:opacity-50"
        >
          Clear {Math.round(participant.extra_time_ms / 1000)}s
        </button>
      )}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 h-5 w-5 shrink-0 accent-evergreen-700"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block font-semibold text-evergreen-950">{label}</span>
        {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
      </span>
    </label>
  );
}

function Stat({ label, value, detail }: { label: string; value: React.ReactNode; detail: string }) {
  return (
    <div className="rounded-2xl border border-evergreen-900/10 bg-paper p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums text-evergreen-950">{value}</p>
      <p className="mt-1 text-xs text-ink-soft">{detail}</p>
    </div>
  );
}

function livePhaseLabel(session: Session, phase: string) {
  if (session.status === "ended") return phase === "podium" ? "Final podium" : "Completed";
  if (session.status === "paused") return `Paused · ${phase.replace(/_/g, " ")}`;
  if (session.status === "lobby") {
    return session.admission_open === false ? "Preparation · admission closed" : "Waiting room · admission open";
  }
  return (
    {
      countdown: "Starting countdown",
      question: "Live question",
      time_expired: "Time expired",
      answer_reveal: "Answer reveal",
      leaderboard: "Intermediate rankings",
      waiting: "Waiting",
    }[phase] ?? phase.replace(/_/g, " ")
  );
}

function statusLabel(status: string) {
  return {
    pending: "Pending approval",
    admitted: "Admitted",
    finished: "Finished",
    rejected: "Rejected",
    blocked: "Blocked",
  }[status] ?? status;
}

function lastSeenLabel(iso: string, serverNow: number) {
  const diff = Math.max(0, Math.round((serverNow - new Date(iso).getTime()) / 1000));
  if (diff <= 2) return "now";
  if (diff < 60) return `${diff}s ago`;
  return `${Math.floor(diff / 60)}m ago`;
}
