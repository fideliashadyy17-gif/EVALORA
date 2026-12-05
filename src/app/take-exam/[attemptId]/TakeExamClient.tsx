"use client";

import { Logo } from "@/components/Logo";
import { PlatformCredit } from "@/components/PlatformCredit";
import { CandidatePaperDownloadButton } from "@/components/CandidatePaperDownloadButton";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ExamLanguageShield } from "@/components/ExamLanguageShield";
import { ExamCorrige } from "@/components/ExamCorrige";
import { IntegrityMonitor } from "@/lib/integrityMonitor";
import { useProtectedSurface } from "@/lib/useAssessmentLockdown";
import { parseIntegrityPolicy, type IntegrityPolicy, type IntegrityWarning } from "@/lib/integrity";
import { QuestionRunner, type PublicQuestion } from "@/components/QuestionRunner";
import { CalculatorLauncher } from "@/components/Calculator";
import {
  answerKeyLine,
  criterionTitle,
  optionMarkings,
  resultLabel,
} from "@/lib/examResults";
import { questionFeedback, resultSummary } from "@/lib/examFeedback";
import { RichContent } from "@/components/RichContent";
import type { RichDoc } from "@/lib/content";
import {
  ExamSaveQueue,
  createDurableExamQueueStorage,
  createQueueIdempotencyKey,
  finalizeSubmittedAttemptSession,
  readCandidateAttemptSession,
  readClosedAttemptMarker,
  type ExamQueueState,
} from "@/lib/examSaveQueue";
import { Badge, Button, ButtonLink, Card } from "@/components/ui";
import { cn, mmss } from "@/lib/utils";
import "@livekit/components-styles";
import { LiveKitRoom, VideoTrack, useConnectionState, useLocalParticipant, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import {
  browserCaptureEnvironment,
  captureUnavailableReason,
  mediaDeviceIssue,
  transportIssue,
  type VideoIssue as VideoIssueDetail,
} from "@/lib/videoSupervision";
import { ChevronDown, Flag, ShieldAlert, ShieldCheck, Sigma, Wrench, X } from "lucide-react";
import { buildLockdownLaunchUrl, type ExamLockdownSettings } from "@/lib/lockdown";
import { armNativeSecurity, disarmNativeSecurity, isSecureBrowserEnvironment, onNativeSecurityEvent, persistSecureBrowserState, reportSecurityInterruption, type NativeSecurityEvent } from "@/lib/lockdownClient";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExamMessenger } from "./ExamMessenger";
import { RetakePanel } from "./RetakePanel";
import { HintPanel, type CandidateHint } from "./HintPanel";
import { FormulaPanel } from "./FormulaPanel";
import { MathKeyboardPanel } from "@/components/MathKeyboardPanel";
import { MathInputProvider } from "@/components/math-input/MathInputContext";
import { mathInputManager } from "@/lib/mathInputManager";
import type { FormulaSheet } from "@/lib/examFormulas";
import { PresenceRail } from "@/components/PresenceRail";
import { DEFAULT_EXAM_EXPERIENCE, type ExamExperience } from "@/lib/examExperience";
import type { PaperLanguage } from "@/lib/examLanguage";
import { answerStateFor } from "@/lib/hintAttention";
import { PRESENCE_HEARTBEAT_MS, PRESENCE_REFRESH_MS, type PresenceRoster } from "@/lib/presence";

interface ExamState {
  server_now: string;
  exam: { id: string; entry_href?: string | null; access_code?: string | null; title: string; description: string | null; instructions: string | null; proctoring: boolean; require_screen_share: boolean; pass_mark_percent: number; integrity?: IntegrityPolicy | null; lockdown?: ExamLockdownSettings | null; formula_sheet?: FormulaSheet | null; language?: PaperLanguage; experience?: ExamExperience; calculator_mode?: "scientific" | "basic"; calculator_angle_mode?: "deg" | "rad"; paper_header?: { organizationName: string; organizationLogoUrl: string | null; showLogo: boolean; title: string; period: string | null; academicYear: string | null; gradeLabel: string | null; subject: string | null; durationMinutes: number | null; totalMarks: number | null; instructions: string | null; candidateName: string | null; candidateRef: string | null; sections?: { id: string; title: string; instructions: string | null; questionCount: number; marks: number }[] } | null };
  candidate: { name: string; ref: string | null; first_name?: string | null; last_name?: string | null; class_id?: string | null };
  attempt: { id: string; status: string; attempt_number?: number; previous_attempt_id?: string | null; deadline: string; resume_question?: number | null; security_reason?: string | null; security_remaining_seconds?: number | null; security_resume_count?: number; security_deadline_at?: string | null; flagged: string[]; score: number | null; max_score: number | null; results_published: boolean; track?: "AB" | "BC" | null; paused?: boolean; pause_reasons?: ("assessment" | "student" | "connection")[]; paused_at?: string | null; pause_notice?: "assessment" | "student" | null; lockdown_verified?: boolean; lockdown_platform?: string | null; lockdown_app_version?: string | null };
  hint_usage?: { question_id: string; part_id: string; level: number; times_opened: number }[];
  questions: (PublicQuestion & {
    /** Published pedagogical guidance, delivered with the paper. Never an answer. */
    hints?: CandidateHint[] | null;
    saved_answer: Record<string, unknown> | null;
    premium_tools_limited?: boolean | null;
    topic?: string | null;
    criterion?: string | null;
    /** Marks this question contributes to each criterion when it spans more than one. */
    criterion_shares?: { criterion: string; points: number }[] | null;
    strand?: string | null;
    result: {
      is_correct: boolean | null;
      points_awarded: number | null;
      answered?: boolean;
      selected_option_ids?: string[];
      correct_option_ids?: string[];
      explanation: string | null;
      explanation_doc?: RichDoc | null;
    } | null;
    reveal?: { correct_option_ids: string[]; summary: string[]; marking_criteria?: string | null; next_time_hint?: string | null } | null;
  })[];
}

function ScreenShareButton() {
  const { localParticipant, isScreenShareEnabled } = useLocalParticipant();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function toggle() {
    setBusy(true);
    try {
      await localParticipant.setScreenShareEnabled(!isScreenShareEnabled);
      setErr(null);
    } catch {
      setErr("Screen sharing could not be changed. Contact your invigilator if it is required.");
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-ink-soft">
        Screen sharing: <strong className={isScreenShareEnabled ? "text-evergreen-800" : "text-amber-800"}>{isScreenShareEnabled ? "Active" : "Required — not sharing yet"}</strong>
      </p>
      <Button variant="outline" className="w-full text-xs" disabled={busy} onClick={toggle}>
        {isScreenShareEnabled ? "Stop sharing screen" : "Share my screen"}
      </Button>
      {err && <p role="alert" className="mt-1 text-xs text-red-700">{err}</p>}
    </div>
  );
}

/**
 * The candidate's own view of video supervision.
 *
 * The four things that can be wrong are kept apart, because they need
 * different actions and one must never be reported as another:
 *
 *   transport    the media server could not be reached (outage, network);
 *   camera       the camera could not be captured (permission denied,
 *                unavailable, or already in use by another application);
 *   microphone   the same, for audio;
 *   permission   the browser blocked the request outright.
 *
 * A single shared `error` string used to carry all four: a transport failure
 * followed by a camera refusal left the candidate reading the transport
 * message while their camera silently never started. The candidate is told
 * which one it is, and the camera preview says what happened instead of
 * "Starting camera…" forever.
 */
/** The preview for a candidate who has no room yet (or never will get one). */
function CameraPreviewPlaceholder({ message }: { message: string }) {
  return (
    <div className="flex min-h-28 items-center justify-center rounded-xl bg-evergreen-950 px-3 py-4 text-center text-xs text-white">
      {message}
    </div>
  );
}

/**
 * The candidate's own camera picture.
 *
 * This component reads the LiveKit room context, so it may only be rendered
 * INSIDE <LiveKitRoom>. Rendering it beside a failed connection throws
 * "No room provided" and unmounts the paper, so the failure branch uses
 * `CameraPreviewPlaceholder` instead.
 */
function CameraPreview({ cameraIssue }: { cameraIssue: string | null }) {
  const tracks = useTracks([Track.Source.Camera]);
  const local = tracks.find((t) => t.participant.isLocal);
  if (!local) return <CameraPreviewPlaceholder message={cameraIssue ?? "Starting camera…"} />;
  return (
    <div className="overflow-hidden rounded-xl border-2 border-gold-500">
      <VideoTrack trackRef={local} className="h-28 w-full object-cover" />
    </div>
  );
}

function CandidateVideoStatus({
  onRetry,
  issue,
}: {
  onRetry: () => void;
  issue: VideoIssueDetail | null;
}) {
  const connection = useConnectionState();
  const { isCameraEnabled, isMicrophoneEnabled } = useLocalParticipant();
  const connected = connection === "connected";
  const status = connected ? "Video room connected" : connection === "reconnecting" || connection === "signalReconnecting"
    ? "Video room reconnecting" : connection === "connecting" ? "Connecting to video room" : "Video room disconnected";
  return <div className="space-y-2" aria-live="polite">
    <p className="text-xs font-semibold text-evergreen-900">{status}</p>
    {connected && <p className="text-xs text-ink-soft">Camera {isCameraEnabled ? "enabled" : "not enabled"} · Microphone {isMicrophoneEnabled ? "enabled" : "not enabled"} on this device.</p>}
    {issue && <p role="alert" className="text-xs text-red-700">{issue.message}</p>}
    {(connection === "disconnected" || issue) && <Button variant="outline" className="w-full text-xs" onClick={onRetry}>Retry video connection</Button>}
    <CameraPreview cameraIssue={issue && issue.kind !== "transport" ? issue.message : null} />
  </div>;
}

function ExamCountdown({
  deadline,
  serverOffsetMs,
  paused,
}: {
  deadline: string;
  serverOffsetMs: number;
  paused: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  const frozenSeconds = useRef<number | null>(null);
  const previousPaused = useRef(false);
  const deadlineMs = new Date(deadline).getTime();
  const liveSeconds = Math.max(0, (deadlineMs - (now + serverOffsetMs)) / 1000);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (paused && !previousPaused.current) {
      frozenSeconds.current = Math.max(0, (deadlineMs - (Date.now() + serverOffsetMs)) / 1000);
    } else if (!paused && previousPaused.current) {
      frozenSeconds.current = null;
    }
    previousPaused.current = paused;
  }, [deadlineMs, paused, serverOffsetMs]);

  const seconds = paused && frozenSeconds.current !== null ? frozenSeconds.current : liveSeconds;
  const urgent = seconds <= 300;

  return (
    <div
      role="timer"
      aria-label={`${paused ? "Time paused" : "Time remaining"}: ${mmss(Math.ceil(seconds))}`}
      aria-live="off"
      className={`min-w-[116px] rounded-xl px-4 py-2 text-center ${urgent ? "bg-red-700 text-white" : "border border-evergreen-900/15 bg-evergreen-50 text-evergreen-950"}`}
    >
      <p className={`text-[10px] uppercase tracking-wider ${urgent ? "text-white" : "text-ink-soft"}`}>
        {paused ? "Time paused" : "Time remaining"}
      </p>
      <p className="font-display text-2xl font-bold tabular-nums leading-none">
        {Number.isFinite(seconds) ? mmss(Math.ceil(seconds)) : "—"}
      </p>
    </div>
  );
}


/** Glyph, colour and label for one question in the post-submission navigator. */
function resultMark(result: { is_correct: boolean | null; answered?: boolean }) {
  if (result.answered === false) return { glyph: "–", tone: "bg-ink/50", label: "not answered, 0 marks" };
  if (result.is_correct === true) return { glyph: "✓", tone: "bg-evergreen-600", label: "correct" };
  if (result.is_correct === false) return { glyph: "✗", tone: "bg-red-600", label: "incorrect" };
  return { glyph: "…", tone: "bg-amber-500", label: "awaiting manual marking" };
}

/**
 * Colour for a result panel. A blank question is neutral, not a failure: it is
 * simply worth zero marks and its worked solution is still worth reading.
 */
function resultTone(result: { is_correct: boolean | null; answered?: boolean }): string {
  if (result.answered === false) return "border border-evergreen-900/15 bg-white text-ink";
  if (result.is_correct === true) return "bg-evergreen-50 text-evergreen-900";
  if (result.is_correct === false) return "bg-red-50 text-red-900";
  return "bg-amber-50 text-amber-900";
}

export function TakeExamClient({ attemptId }: { attemptId: string }) {
  const { t } = useI18n();
  const [token, setToken] = useState<string | null>(null);
  const [sessionClosedHref, setSessionClosedHref] = useState<string | null>(null);
  const entryHrefRef = useRef<string>("/exam-access");
  // Participant rail: presence only. It is fetched on its own slow cadence and
  // can never touch an answer, a deadline or the save queue.
  const [presence, setPresence] = useState<PresenceRoster | null>(null);
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const presenceBusy = useRef(false);
  // Roster/heartbeat loops must be harmless in a non-browser environment (the
  // React test renderer mounts this component without a `document`).
  const pageHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
  const presenceMeta = useRef({ current_question: 1, total_questions: 1, saved_count: 0, pending_saves: 0 });
  /*
   * Individual connection-pause state. The browser only ever CLAIMS an outage
   * window; the server validates it against its own clock and the last
   * confirmed heartbeat, and credits the pause through the attempt's
   * extension (see /api/exam/presence). One student's outage never touches
   * another student's timer: everything here is keyed to this attempt.
   */
  const [connState, setConnState] = useState<"online" | "lost" | "restored">("online");
  const [pauseNotice, setPauseNotice] = useState<string | null>(null);
  /*
   * Manual organizer pause (assessment-wide or individual). The server owns
   * this state: /api/exam/state delivers it with the paper and every
   * heartbeat echoes it, so a pause or resume reaches this screen within one
   * heartbeat WITHOUT a refresh. While paused the countdown freezes, answers
   * cannot be saved (the server refuses them), and everything already saved
   * is preserved.
   */
  const [manualPause, setManualPause] = useState<{ paused: boolean; notice: "assessment" | "student" | null }>({ paused: false, notice: null });
  const manualPauseRef = useRef(manualPause);
  manualPauseRef.current = manualPause;
  const outageRef = useRef<{ fails: number; lostAt: number | null; hiddenMs: number; toReport: { lost_at: string; hidden_ms: number } | null }>({ fails: 0, lostAt: null, hiddenMs: 0, toReport: null });
  const connStateRef = useRef(connState);
  connStateRef.current = connState;
  const [state, setState] = useState<ExamState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [queueState, setQueueState] = useState<ExamQueueState>({ pending: 0, syncing: false, error: null, durable: true });
  // Phone/tablet only: the occasional controls (formula sheet, math keyboard,
  // language, attribution) live behind this disclosure so the paper keeps the
  // screen. Wide screens always show them.
  const [toolsOpen, setToolsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const queueRef = useRef<ExamSaveQueue | null>(null);
  const submitIdempotencyRef = useRef<string | null>(null);
  const hasLoadedStateRef = useRef(false);
  const lastPresenceSentAtRef = useRef(0);
  const activeRef = useRef(false);
  const dirtyRef = useRef(false);
  const flushDraftRef = useRef<(() => boolean) | null>(null);
  const registerDraftFlush = useCallback((fn: (() => boolean) | null) => {
    flushDraftRef.current = fn;
  }, []);
  const [answerDirty, setAnswerDirtyState] = useState(false);
  const [draftWarning, setDraftWarning] = useState(false);
  const [runnerVersion, setRunnerVersion] = useState(0);
  const setAnswerDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
    setAnswerDirtyState(dirty);
    if (!dirty) setDraftWarning(false);
  }, []);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  // One-page corrigé: every question of the paper, answered or left blank.
  const [corrigeAll, setCorrigeAll] = useState(false);
  // Formula sheet: a local dialog. It never mutates an answer, the queue, the
  // deadline or the timer, and it is only offered when this examination has a
  // sheet that validates as its own.
  const [formulasOpen, setFormulasOpen] = useState(false);
  const [mathPaletteOpen, setMathPaletteOpen] = useState(false);
  // Integrity: the browser reports what it can observe (tab hidden, focus lost,
  // full-screen exit, clipboard use); the server records it and owns the count.
  const [warning, setWarning] = useState<IntegrityWarning | null>(null);
  const [nativeSecurityNotice, setNativeSecurityNotice] = useState<string | null>(null);
  const restoredQuestionRef = useRef(false);
  const monitorRef = useRef<IntegrityMonitor | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const lastBeepAt = useRef(0);
  const attemptStatus = state?.attempt.status ?? "in_progress";
  const attemptActive = attemptStatus === "in_progress";
  const activePolicy = useMemo(() => parseIntegrityPolicy(state?.exam.integrity), [state?.exam.integrity]);
  const [lk, setLk] = useState<{ token: string; serverUrl: string } | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoIssue, setVideoIssue] = useState<VideoIssueDetail | null>(null);
  const [videoRetry, setVideoRetry] = useState(0);
  const retryVideo = useCallback(() => {
    setLk(null); setVideoError(null); setVideoIssue(null); setVideoRetry((n) => n + 1);
  }, []);
  const offset = useRef(0);

  // A single short tone, created only after the candidate has interacted with
  // the page (browser autoplay rules) and never allowed to break the paper.
  const beep = useCallback(() => {
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      audioRef.current ??= new Ctor();
      const ctx = audioRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.4);
    } catch {
      // Audio is a courtesy, never a requirement.
    }
  }, []);

  useEffect(() => {
    if (isSecureBrowserEnvironment()) {
      persistSecureBrowserState();
    }
  }, []);

  // Native Windows window-interruption monitoring. This is supported only by
  // EVALORA Secure Exam Browser; an ordinary browser degrades to the shared
  // web integrity monitor below. The main process owns durable delivery; this
  // listener provides the same-event-id fallback and the visible explanation.
  useEffect(() => {
    if (!token || !attemptActive) {
      void disarmNativeSecurity();
      return;
    }
    void armNativeSecurity(attemptId, token);
  }, [attemptId, token, attemptActive]);

  useEffect(() => {
    if (!token) return;
    return onNativeSecurityEvent((event: NativeSecurityEvent) => {
      const interruptedAttempt = event.attempt_id ?? attemptId;
      if (interruptedAttempt !== attemptId) return;
      // The native layer now only emits true security reasons (minimized,
      // hidden, confirmed external app). WINDOW_FOCUS_LOST / FULLSCREEN_EXIT
      // from Windows-key / Start-menu are REVIEW-only and never reach here.
      // Only show the banner for confirmed security interruptions.
      const isConfirmedSecurityReason =
        event.reason === "WINDOW_MINIMIZED" ||
        event.reason === "WINDOW_HIDDEN" ||
        event.reason === "EXAM_WINDOW_INTERRUPTED";
      if (isConfirmedSecurityReason) {
        setNativeSecurityNotice(
          "The secure examination window was interrupted. The paper is being submitted automatically with your saved answers; an authorized administrator must continue or restart it.",
        );
      }
      void (async () => {
        await reportSecurityInterruption({
          ...event,
          attempt_id: interruptedAttempt,
          token,
        });
        // Re-read the authoritative state so the page cannot keep accepting
        // answers after the automatic security submission, even if it stayed
        // visible during the interruption. For harmless events the server
        // returns ignored and the attempt stays in_progress with answers preserved.
        await loadRef.current?.();
      })();
    });
  }, [attemptId, token]);

  useEffect(() => {
    try {
      const local = typeof localStorage !== "undefined" ? localStorage : null;
      const session = typeof sessionStorage !== "undefined" ? sessionStorage : null;
      const stored = readCandidateAttemptSession(local, attemptId);
      if (stored) {
        if (stored.entry_href) entryHrefRef.current = stored.entry_href;
        setSessionClosedHref(null);
        setToken(stored.token);
        return;
      }
      const closed = readClosedAttemptMarker(session, attemptId);
      if (closed) {
        entryHrefRef.current = closed.entry_href;
        setSessionClosedHref(closed.entry_href);
        return;
      }
      setError("We couldn't verify this session. Please go through the examination entry page again.");
    } catch {
      setError("We couldn't verify this session.");
    }
  }, [attemptId]);

  // The shared integrity monitor: the same class a quiz can use, given this
  // attempt's token as its transport. It stops the moment the paper is
  // submitted, so nothing is reported after the attempt is closed.
  useEffect(() => {
    // The monitor also carries the clipboard and context-menu lockdown, which
    // follows the clipboard switch even when integrity recording is off.
    if (!token || attemptStatus !== "in_progress" || (!activePolicy.enabled && !activePolicy.clipboard)) return;
    // Effects do not run on the server, but the paper is also rendered in
    // environments without a DOM (print preview, embedded viewers). Never let
    // the monitor be the reason a candidate cannot sit the examination.
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const monitor = new IntegrityMonitor(
      { document, window, now: () => Date.now() },
      activePolicy,
      async (event, detail) => {
        try {
          const response = await fetch("/api/exam/integrity", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ attempt_id: attemptId, token, event, detail }),
            keepalive: true,
          });
          if (!response.ok) return null;
          const data = await response.json().catch(() => null);
          return data && typeof data.count === "number" ? { count: data.count } : null;
        } catch {
          return null;
        }
      },
      (next) => {
        setWarning(next);
        if (activePolicy.sound && Date.now() - lastBeepAt.current > 1000) {
          lastBeepAt.current = Date.now();
          beep();
        }
      },
    );
    monitor.start();
    monitorRef.current = monitor;
    return () => {
      monitor.stop();
      monitorRef.current = null;
    };
  }, [token, attemptId, attemptStatus, activePolicy, beep]);

  // While the paper is open for answering, the page is a protected surface: no
  // text selection, no image dragging, and the clipboard and context menu are
  // cancelled (the monitor above does the cancelling and the recording). When the
  // attempt closes, the flag drops and the browser behaves normally again.
  useProtectedSurface(Boolean(token) && attemptStatus === "in_progress" && activePolicy.clipboard);

  const ensureQueue = useCallback((currentToken: string) => {
    if (queueRef.current) return queueRef.current;
    // Durable local queue: sessionStorage primary + localStorage backup when available,
    // so queued answers survive both refreshes and accidental tab closures during outages.
    // No attempt token is ever stored in the recovery queue.
    const sessionStore = {
      getItem: (key: string) => sessionStorage.getItem(key),
      setItem: (key: string, value: string) => sessionStorage.setItem(key, value),
      removeItem: (key: string) => sessionStorage.removeItem(key),
    };
    const storage = createDurableExamQueueStorage(
      sessionStore,
      typeof localStorage !== "undefined" ? localStorage : undefined,
    );
    queueRef.current = new ExamSaveQueue(storage, `evalora-exam-pending-${attemptId}`, async (entry) => {
      let response: Response;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      try {
        response = await fetch("/api/exam/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attempt_id: attemptId,
            token: currentToken,
            question_id: entry.questionId,
            quiz_question_id: entry.quizQuestionId,
            answer: entry.answer,
            flagged: entry.flagged,
            ...(entry.idempotencyKey ? { idempotency_key: entry.idempotencyKey } : {}),
            ...(entry.queuedAt ? { client_queued_at: entry.queuedAt } : {}),
            ...(entry.recoveredFromStorage || entry.queuedAt ? { recovery: true } : {}),
          }),
          signal: controller.signal,
        });
      } catch {
        throw new Error("Connection interrupted. Your answer is safely saved on this device and will sync automatically when you reconnect.");
      } finally {
        clearTimeout(timer);
      }
      if (!response.ok) {
        if (response.status === 409) {
          const errBody = typeof response.json === "function"
            ? ((await response.json().catch(() => null)) as { paused?: boolean; error?: string } | null)
            : null;
          if (errBody?.paused) {
            throw new Error(errBody.error ?? "This assessment is paused by your organizer. Your answer is saved on this device and will sync automatically when resumed.");
          }
          throw new Error("The examination is closed or time has expired. Contact your invigilator about unsaved answers.");
        }
        throw new Error("The answer could not be confirmed yet. It remains safely queued on this device; retry or wait for reconnection.");
      }
      if (typeof response.json === "function") {
        const ack = (await response.json().catch(() => ({ ok: true }))) as { ok?: boolean } | null;
        if (ack && ack.ok === false) {
          throw new Error("Server persistence could not be verified. Your answer remains safely queued for retry.");
        }
      }
    }, setQueueState, (entry) => setSavedIds((previous) => new Set(previous).add(entry.questionId)));
    return queueRef.current;
  }, [attemptId]);

  const loadRef = useRef<(() => Promise<boolean>) | null>(null);
  const load = useCallback(async (): Promise<boolean> => {
    if (!token) return false;
    const queue = ensureQueue(token);
    // Flush any pre-deadline locally queued answers BEFORE reading `/api/exam/state`
    // so an outage-delayed reload never auto-closes an expired attempt ahead of its queued saves.
    if (queue.state().pending > 0 && !manualPauseRef.current.paused) {
      await queue.flush();
    }
    const pendingBeforeState = queue.state().pending;
    let res: Response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (pendingBeforeState > 0) headers["X-Exam-Pending-Saves"] = String(pendingBeforeState);
      res = await fetch(`/api/exam/state?attempt_id=${encodeURIComponent(attemptId)}`, {
        headers,
        cache: "no-store",
        signal: controller.signal,
      });
    } catch {
      if (!hasLoadedStateRef.current) {
        setError("Could not connect to the examination. Your saved and queued answers on this device are protected — check your connection and retry.");
      }
      return false;
    } finally {
      clearTimeout(timer);
    }
    const data: ExamState | null = await res.json().catch(() => null);
    if (!res.ok || !data) {
      if (!hasLoadedStateRef.current) {
        setError("Could not load the examination right now. Your answers on this device are protected — retry or contact your invigilator.");
      }
      return false;
    }
    setError(null);
    hasLoadedStateRef.current = true;
    if (data.exam.entry_href) entryHrefRef.current = data.exam.entry_href;
    activeRef.current = data.attempt.status === "in_progress";
    const pending = queue.snapshot();
    if (!activeRef.current) {
      // Verified server closure (`submitted` / `auto_submitted` / `marked`):
      // purge ONLY this completed candidate's active browser token & recovery
      // pointers while keeping React state alive for viewing confirmation/results.
      entryHrefRef.current = finalizeSubmittedAttemptSession(
        typeof localStorage !== "undefined" ? localStorage : null,
        typeof sessionStorage !== "undefined" ? sessionStorage : null,
        attemptId,
        {
          entryHref: data.exam.entry_href ?? entryHrefRef.current,
          preservePendingQueue: pending.length > 0,
        },
      );
    }
    if (activeRef.current && pending.length) {
      const byQuestion = new Map(pending.map((entry) => [entry.questionId, entry]));
      data.questions = data.questions.map((question) => {
        const entry = byQuestion.get(question.question_id);
        return entry ? { ...question, saved_answer: entry.answer } : question;
      });
    }
    offset.current = new Date(data.server_now).getTime() - Date.now();
    if (data.attempt.lockdown_verified) {
      persistSecureBrowserState();
    }
    setState(data);
    if (!restoredQuestionRef.current && data.attempt.status === "in_progress" && data.questions.length > 0) {
      const resumeAt = Number(data.attempt.resume_question);
      if (Number.isInteger(resumeAt) && resumeAt >= 1 && resumeAt <= data.questions.length) {
        setIndex(resumeAt - 1);
      }
      restoredQuestionRef.current = true;
    }
    setManualPause({ paused: Boolean(data.attempt.paused), notice: data.attempt.pause_notice ?? null });
    setFlagged(activeRef.current && pending.length ? pending[pending.length - 1].flagged : data.attempt.flagged ?? []);
    setSavedIds(new Set(data.questions.filter((q) => q.saved_answer && !pending.some((entry) => entry.questionId === q.question_id)).map((q) => q.question_id)));
    if (activeRef.current && pending.length) void queue.flush();
    return true;
  }, [attemptId, token, ensureQueue]);

  loadRef.current = load;
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    presenceMeta.current = {
      current_question: index + 1,
      total_questions: state?.questions.length ?? 1,
      saved_count: savedIds.size,
      pending_saves: queueState.pending,
    };
  });

  /*
   * Presence rail (candidate side).
   *
   * Two independent, deliberately slow loops:
   *   · a heartbeat every 20 s that writes one small row on the server;
   *   · a roster refresh every 15 s that reads names + avatars + connection
   *     state for this examination only.
   *
   * Neither loop submits, saves, reloads, reorders or touches the deadline, and
   * both stop when the attempt is no longer in progress or the tab is hidden.
   * A failed heartbeat is *not* a submission: the UI keeps saying "Reconnecting"
   * and answers stay in the save queue exactly as they were.
   */
  useEffect(() => {
    if (!token || !attemptActive) {
      setPresence(null);
      return;
    }
    const heartbeat = async (event: "heartbeat" | "leave" | "restored") => {
      const outage = outageRef.current;
      try {
        lastPresenceSentAtRef.current = Date.now();
        const meta = presenceMeta.current;
        const res = await fetch("/api/exam/presence", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            attempt_id: attemptId,
            current_question: meta.current_question,
            total_questions: meta.total_questions,
            saved_count: meta.saved_count,
            pending_saves: meta.pending_saves,
            event,
            ...(event === "restored" && outage.toReport ? outage.toReport : {}),
          }),
          keepalive: event === "leave",
        });
        if (!res.ok) throw new Error(`presence ${res.status}`);
        const data = (await res.json().catch(() => null)) as
          | { deadline?: string; pause_credit?: { credit_ms: number; extension_minutes: number } | null; paused?: boolean; pause_notice?: "assessment" | "student" | null }
          | null;
        // Organizer pause transitions arrive on the heartbeat: update the
        // banner immediately, and reload the paper when the pause lifts so
        // the credited deadline and any queued saves resync in one step.
        if (typeof data?.paused === "boolean") {
          const was = manualPauseRef.current.paused;
          setManualPause({ paused: data.paused, notice: data.pause_notice ?? null });
          if (was && !data.paused) void loadRef.current?.();
        }
        outage.fails = 0;
        if (event === "restored") outage.toReport = null;
        if (outage.lostAt !== null) {
          // Back online after a confirmed outage: the server has validated the
          // window; resync to its authoritative deadline and resume.
          outage.lostAt = null;
          outage.hiddenMs = 0;
          setConnState("restored");
          setPauseNotice(
            data?.pause_credit && data.pause_credit.credit_ms > 0
              ? `Connection restored — ${Math.round(data.pause_credit.credit_ms / 60000)} minute(s) of paused time added back to your countdown.`
              : "Connection restored — your remaining assessment time is continuing.",
          );
          window.setTimeout(() => setConnState((c) => (c === "restored" ? "online" : c)), 8000);
        } else if (connStateRef.current !== "online") {
          setConnState("online");
        }
        if (data?.deadline) {
          // Server-authoritative countdown resync (includes any pause credit).
          setState((prev) => (prev ? { ...prev, attempt: { ...prev.attempt, deadline: data.deadline as string } } : prev));
        }
        // Reconnected: push any answers that were queued while offline.
        if (activeRef.current && queueRef.current?.state().pending) void queueRef.current.flush();
      } catch {
        // The server is unreachable from this device. A hidden page is not an
        // outage (heartbeats pause on purpose), so only a visible page with
        // repeated failed heartbeats — or the browser's own offline event —
        // starts the individual pause window.
        outage.fails += 1;
        if (outage.lostAt === null && (outage.fails >= 2 || (typeof navigator !== "undefined" && navigator.onLine === false))) {
          outage.lostAt = Date.now();
          setConnState("lost");
          setPauseNotice(null);
        }
      }
    };


    void heartbeat("heartbeat");
    // Add modest jitter (0-6s) so 1,000 concurrent students never synchronize
    // heartbeats onto the same millisecond while staying well inside the 45s online window.
    const heartbeatIntervalMs = PRESENCE_HEARTBEAT_MS + Math.floor(Math.random() * 6_000);
    const beat = setInterval(() => {
      if (pageHidden()) return;
      if (outageRef.current.lostAt !== null) {
        const lost = outageRef.current;
        lost.toReport = { lost_at: new Date(lost.lostAt ?? Date.now()).toISOString(), hidden_ms: Math.round(lost.hiddenMs) };
        void heartbeat("restored");
        return;
      }
      void heartbeat("heartbeat");
    }, heartbeatIntervalMs);

    // While an outage window is open, time the page spends hidden is tracked
    // so the server can subtract it (a lid closed for 20 minutes is not a
    // 20-minute internet outage).
    const hiddenWatch = setInterval(() => {
      const outage = outageRef.current;
      if (outage.lostAt !== null && pageHidden()) outage.hiddenMs += 1000;
    }, 1000);
    const onOffline = () => {
      const outage = outageRef.current;
      if (outage.lostAt === null && !pageHidden()) {
        outage.lostAt = Date.now();
        setConnState("lost");
      }
    };
    const onOnline = () => {
      if (outageRef.current.lostAt !== null && !pageHidden()) void heartbeat("restored");
    };
    if (typeof window !== "undefined") {
      window.addEventListener("offline", onOffline);
      window.addEventListener("online", onOnline);
    }
    const onHide = () => {
      if (pageHidden()) void heartbeat("leave");
    };
    const pageHide = () => {
      if (typeof navigator === "undefined" || navigator.onLine !== false) void heartbeat("leave");
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onHide);
    if (typeof window !== "undefined") window.addEventListener("pagehide", pageHide);

    return () => {
      clearInterval(beat);
      clearInterval(hiddenWatch);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onHide);
      if (typeof window !== "undefined") {
        window.removeEventListener("pagehide", pageHide);
        window.removeEventListener("offline", onOffline);
        window.removeEventListener("online", onOnline);
      }
    };
  }, [attemptActive, attemptId, token]);

  useEffect(() => {
    if (!token || !attemptActive) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNext = (baseMs: number) => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      const jitterMs = Math.floor(Math.random() * 8_000);
      timer = setTimeout(() => { void refresh(); }, Math.max(PRESENCE_REFRESH_MS, baseMs) + jitterMs);
    };
    const refresh = async () => {
      if (stopped || pageHidden() || presenceBusy.current) {
        scheduleNext(45_000);
        return;
      }
      presenceBusy.current = true;
      let nextDelayMs = 45_000;
      try {
        const res = await fetch(`/api/exam/presence?attempt_id=${encodeURIComponent(attemptId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as { roster?: PresenceRoster; refresh_ms?: number } | null;
        if (stopped) return;
        if (typeof data?.refresh_ms === "number" && Number.isFinite(data.refresh_ms)) {
          nextDelayMs = Math.max(30_000, data.refresh_ms);
        }
        if (res.ok && data?.roster) {
          setPresence(data.roster);
          setPresenceError(null);
        } else {
          setPresenceError("The participant list could not be refreshed yet.");
        }
      } catch {
        if (!stopped) setPresenceError("Connection interrupted — the list refreshes itself when you are back.");
      } finally {
        presenceBusy.current = false;
        scheduleNext(nextDelayMs);
      }
    };
    void refresh();
    const onVisible = () => {
      if (!pageHidden()) void refresh();
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
    };
  }, [attemptActive, attemptId, token]);

  // At the authoritative server deadline, ask the server to check expiry.
  // This uses one deadline timeout (then bounded exponential retry), rather
  // than waking and reconciling the complete examination tree twice a second.
  const nextDeadlineCheckAt = useRef(0);
  const deadlineCheckFailures = useRef(0);
  const deadlineCheckBusy = useRef(false);
  useEffect(() => {
    if (!state || state.attempt.status !== "in_progress") {
      deadlineCheckFailures.current = 0;
      nextDeadlineCheckAt.current = 0;
      return;
    }

    const remainingMs = new Date(state.attempt.deadline).getTime() - (Date.now() + offset.current);
    if (!Number.isFinite(remainingMs)) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const checkServerDeadline = async () => {
      if (stopped) return;
      if (deadlineCheckBusy.current) {
        timer = setTimeout(checkServerDeadline, 1_000);
        return;
      }
      deadlineCheckBusy.current = true;
      try {
        const ok = await load().catch(() => false);
        if (ok) {
          deadlineCheckFailures.current = 0;
          nextDeadlineCheckAt.current = Date.now() + 5_000;
        } else {
          deadlineCheckFailures.current += 1;
          const retryMs = Math.min(60_000, 3_000 * 2 ** Math.min(deadlineCheckFailures.current - 1, 4));
          nextDeadlineCheckAt.current = Date.now() + retryMs;
        }
      } finally {
        deadlineCheckBusy.current = false;
        if (!stopped) timer = setTimeout(checkServerDeadline, Math.max(0, nextDeadlineCheckAt.current - Date.now()));
      }
    };

    const waitMs = remainingMs > 0 ? remainingMs : Math.max(0, nextDeadlineCheckAt.current - Date.now());
    timer = setTimeout(checkServerDeadline, waitMs);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [state, load]);
  useEffect(() => {
    const retry = () => { if (activeRef.current) void queueRef.current?.flush(); };
    const warn = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current || queueRef.current?.state().pending) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("online", retry);
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("online", retry); window.removeEventListener("beforeunload", warn); };
  }, []);
  useEffect(() => () => { queueRef.current?.dispose(); queueRef.current = null; }, []);

  // A token is not a connection. Report failures and allow an explicit retry.
  useEffect(() => {
    if (!state?.exam.proctoring || !token || state.attempt.status !== "in_progress") return;
    let cancelled = false;
    setVideoError(null);
    // An insecure origin or a browser without the media API cannot capture at
    // all. Saying so before contacting the media server is the difference
    // between "your connection failed" and "open this over https".
    const unavailable = captureUnavailableReason(browserCaptureEnvironment());
    if (unavailable) {
      setVideoError(unavailable);
      return () => { cancelled = true; };
    }
    fetch("/api/livekit/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exam_id: state.exam.id, attempt_id: attemptId, token, role: "candidate" }),
    }).then(async (r) => {
      const d: unknown = await r.json().catch(() => null);
      // The server knows why it refused (not configured, proctoring not
      // enabled on this examination, expired attempt, plan does not include
      // proctoring). Replacing that with one generic sentence left the
      // candidate and the invigilator with nothing to act on.
      const serverReason =
        d && typeof d === "object" && "error" in d && typeof (d as { error?: unknown }).error === "string"
          ? (d as { error: string }).error
          : null;
      if (!r.ok || !d || typeof d !== "object" || !("token" in d) || !("serverUrl" in d) ||
          typeof (d as { token?: unknown }).token !== "string" || !(d as { token: string }).token ||
          typeof (d as { serverUrl?: unknown }).serverUrl !== "string" || !(d as { serverUrl: string }).serverUrl)
        throw new Error(serverReason ?? "Video access unavailable");
      const ok = d as { token: string; serverUrl: string };
      if (!cancelled) setLk({ token: ok.token, serverUrl: ok.serverUrl });
    }).catch((err: unknown) => {
      if (cancelled) return;
      const reason = err instanceof Error && err.message && err.message !== "Video access unavailable" ? ` ${err.message}` : "";
      setVideoError(`Could not connect to video supervision.${reason} Retry or contact your invigilator.`);
    });
    return () => { cancelled = true; };
  }, [state?.exam.proctoring, state?.exam.id, state?.attempt.status, token, attemptId, videoRetry]);

  function save(questionId: string, quizQuestionId: string, payload: Record<string, unknown>, newFlagged = flagged) {
    const queue = queueRef.current;
    // While the organizer pause is open the server refuses saves; the client
    // does not even queue them — the runner is disabled and the draft stays
    // visible on screen exactly as it was.
    if (manualPauseRef.current.paused) return false;
    if (!queue || !activeRef.current || !queue.enqueue(questionId, quizQuestionId, payload, newFlagged)) return false;
    setSavedIds((previous) => { const next = new Set(previous); next.delete(questionId); return next; });
    // Keep the most recent response visible when navigating away and back,
    // including while it is waiting for a network connection.
    setState((previous) => previous ? { ...previous, questions: previous.questions.map((question) =>
      question.question_id === questionId ? { ...question, saved_answer: payload } : question) } : previous);
    return true;
  }

  function navigateTo(nextIndex: number) {
    if (nextIndex === index) return;
    if (dirtyRef.current && flushDraftRef.current) {
      flushDraftRef.current();
    }
    if (dirtyRef.current && !window.confirm("This answer has unsaved changes. Discard them and leave this question?")) return;
    setAnswerDirty(false);
    setIndex(nextIndex);
  }

  function requestSubmit() {
    if (manualPauseRef.current.paused) return;
    if (dirtyRef.current && flushDraftRef.current) {
      flushDraftRef.current();
    }
    if (dirtyRef.current) { setDraftWarning(true); return; }
    setSubmitError(null);
    setConfirmSubmit(true);
  }

  async function submit() {
    if (!token || submitting || !queueRef.current || dirtyRef.current) return;
    setSubmitting(true);
    setSubmitError(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const saved = await queueRef.current.flush();
      if (!saved || queueRef.current.state().pending) {
        setSubmitError("Some answers are not confirmed yet. They are safely saved on this device — reconnect and retry saving before submitting.");
        return;
      }
      submitIdempotencyRef.current ??= createQueueIdempotencyKey();
      const response = await fetch("/api/exam/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attempt_id: attemptId,
          token,
          idempotency_key: submitIdempotencyRef.current,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        setSubmitError("Submission was not confirmed. Your answers remain saved — please retry or contact your invigilator.");
        return;
      }
      const payload = typeof response.json === "function"
        ? ((await response.json().catch(() => null)) as { ok?: boolean; status?: string } | null)
        : { ok: true, status: "submitted" };
      if (!payload || payload.ok === false || (payload.status && payload.status === "in_progress")) {
        setSubmitError("Server persistence could not be verified yet. Please retry submitting.");
        return;
      }
      submitIdempotencyRef.current = null;
      setConfirmSubmit(false);
      // Backend confirmed final submission: immediately close the candidate's
      // active browser session so the next student on this device gets a clean
      // entry screen even if this tab is closed or navigated away without
      // clicking "Finish & return to examination entry".
      entryHrefRef.current = finalizeSubmittedAttemptSession(
        typeof localStorage !== "undefined" ? localStorage : null,
        typeof sessionStorage !== "undefined" ? sessionStorage : null,
        attemptId,
        {
          entryHref: state?.exam.entry_href ?? entryHrefRef.current,
          preservePendingQueue: false,
        },
      );
      const reloaded = await load();
      if (!reloaded) {
        setState((prev) =>
          prev
            ? {
                ...prev,
                attempt: {
                  ...prev.attempt,
                  status: payload.status ?? "submitted",
                },
              }
            : prev,
        );
      }
    } catch {
      setSubmitError("Could not connect. Submission was not confirmed; your answers are preserved — reconnect and retry.");
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  }

  function finishCandidateSession() {
    const targetHref = finalizeSubmittedAttemptSession(
      typeof localStorage !== "undefined" ? localStorage : null,
      typeof sessionStorage !== "undefined" ? sessionStorage : null,
      attemptId,
      {
        entryHref: state?.exam.entry_href ?? entryHrefRef.current,
        preservePendingQueue: queueState.pending > 0,
      },
    );
    if (token && typeof fetch === "function") {
      try {
        void fetch("/api/exam/presence", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ attempt_id: attemptId, event: "leave" }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Best-effort offline notification only.
      }
    }
    setToken(null);
    setState(null);
    setSessionClosedHref(targetHref);
    if (typeof window !== "undefined" && window.location && typeof window.location.replace === "function") {
      window.location.replace(targetHref);
    }
  }

  // ── Sections ──────────────────────────────────────────────────────────
  // Group the EXISTING ordered questions by their paper_section tag against
  // the paper's configured sections (Paper Builder / exam configuration).
  // Nothing is reordered, renumbered globally or re-scored: the model only
  // adds per-section local numbering and per-section progress for the UI.
  const sectionModel = useMemo(() => {
    // Declared BEFORE every early return so the hook order never changes
    // between the loading render and the loaded render.
    if (!state) return null;
    const { exam, questions } = state;
    const configured = exam.paper_header?.sections ?? [];
    const hasTags = questions.some((q) => q.question_meta?.paper_section);
    if (!configured.length && !hasTags) return null;
    type Sec = {
      id: string;
      title: string;
      instructions: string | null;
      marks: number | null;
      indexes: number[];
      answered: number;
      total: number;
    };
    const order: string[] = [];
    const byId = new Map<string, Sec>();
    for (const s of configured) {
      byId.set(s.id, {
        id: s.id,
        title: s.title,
        instructions: s.instructions,
        marks: s.marks,
        indexes: [],
        answered: 0,
        total: 0,
      });
      order.push(s.id);
    }
    questions.forEach((q, i) => {
      const sid = typeof q.question_meta?.paper_section === "string" ? q.question_meta.paper_section : "";
      if (!sid) return;
      if (!byId.has(sid)) {
        byId.set(sid, {
          id: sid,
          title: `Section ${sid.length <= 2 ? sid.toUpperCase() : order.length + 1}`,
          instructions: null,
          marks: null,
          indexes: [],
          answered: 0,
          total: 0,
        });
        order.push(sid);
      }
      byId.get(sid)!.indexes.push(i);
    });
    const localNumber = new Map<number, number>();
    const sections: Sec[] = [];
    for (const id of order) {
      const sec = byId.get(id)!;
      if (!sec.indexes.length) continue;
      sec.indexes.forEach((qi, n) => localNumber.set(qi, n + 1));
      sec.answered = sec.indexes.filter((qi) => savedIds.has(questions[qi].question_id)).length;
      sec.total = sec.indexes.length;
      sections.push(sec);
    }
    if (!sections.length) return null;
    return { sections, localNumber };
  }, [state, savedIds]);
  const hasSections = Boolean(sectionModel);
  const currentSection = sectionModel
    ? sectionModel.sections.find((sec) => sec.indexes.includes(index)) ?? null
    : null;

  if (sessionClosedHref && !state) {
    return (
      <Centered>
        <p className="exam-entry-kicker">Session closed</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-evergreen-950">Examination session ended</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          This candidate&apos;s paper has been submitted and its browser session is closed. Another student can now sign in safely on this browser.
        </p>
        <div className="mt-5">
          <a
            href={sessionClosedHref}
            data-testid="closed-session-entry-link"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-evergreen-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-evergreen-800"
          >
            Return to examination entry
          </a>
        </div>
      </Centered>
    );
  }

  if (error) {
    return (
      <Centered>
        <h1 className="font-display text-2xl font-semibold text-evergreen-950">Examination unavailable</h1>
        <p className="mt-2 text-ink-soft">{error}</p>
        {queueState.pending > 0 && (
          <p role="status" className="mt-3 rounded-lg bg-evergreen-50 p-3 text-xs text-evergreen-900">
            {queueState.pending} answer(s) are safely preserved on this device and will sync automatically when the connection recovers.
          </p>
        )}
        {token ? (
          <div className="mt-4">
            <Button onClick={() => { setError(null); void load(); }}>Retry connection</Button>
          </div>
        ) : null}
        <a href={entryHrefRef.current || "/exam-access"} className="mt-4 inline-block font-semibold text-evergreen-700 underline underline-offset-2">Go to examination entry</a>
      </Centered>
    );
  }
  if (!state) return <Centered><p className="text-ink-soft">Loading your examination paper…</p></Centered>;

  const { exam, attempt, questions } = state;

  const isLockdownRequired = Boolean(exam.lockdown?.enabled && exam.lockdown?.require_app);
  // UI detection (UA, URL markers, storage and the Electron bridge) is only a
  // presentation hint. Admission is authorized by the server-recorded result
  // of a verified desktop attestation; a client-controlled marker cannot grant
  // access to a lockdown paper.
  const isLockdownVerified = Boolean(attempt.lockdown_verified);

  // Strict lockdown runtime check: a required paper is only rendered after the
  // server has recorded a valid Secure Browser attestation for this attempt.
  if (isLockdownRequired && !isLockdownVerified && attempt.status === "in_progress") {
    return (
      <Centered>
        <div className="max-w-md rounded-2xl border-2 border-evergreen-900/30 bg-paper p-6 text-center shadow-xl sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-evergreen-950">
            EVALORA Secure Exam Browser Required
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-ink-soft">
            This examination is configured in <strong>Lockdown Mode</strong>. Standard web browsers cannot be used to complete or resume this assessment.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <a
              href={buildLockdownLaunchUrl({
                path: exam.entry_href || "/exam-access",
                examCode: exam.access_code || undefined,
              })}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold-500 py-3 text-xs font-bold text-evergreen-950 shadow transition hover:bg-gold-400"
            >
              Launch in Secure Browser
            </a>
            <ButtonLink href="/download/secure-browser" variant="outline" className="w-full justify-center">
              Download EVALORA Secure Browser
            </ButtonLink>
            <a
              href={exam.entry_href || "/exam-access"}
              className="inline-flex w-full items-center justify-center rounded-xl border border-evergreen-900/20 py-2.5 text-xs font-semibold text-evergreen-900 hover:bg-cream"
            >
              Return to Check-in
            </a>
          </div>
        </div>
      </Centered>
    );
  }

  const experience = exam.experience ?? DEFAULT_EXAM_EXPERIENCE;
  const paperLanguage: PaperLanguage = exam.language ?? "en";
  const submitted = attempt.status !== "in_progress";
  const current = questions[index];
  const currentMarkings = optionMarkings(current?.result ?? null);
  const currentKeyLine = answerKeyLine(current?.reveal?.summary);
  const showCorrige = submitted && attempt.results_published;
  const answeredCount = questions.filter((q) => q.result && q.result.answered !== false).length;
  const correctCount = questions.filter((q) => q.result?.is_correct === true).length;

  const pct = attempt.score !== null && attempt.max_score ? (attempt.score / attempt.max_score) * 100 : null;

  // Navigator button for one question. Inside a sectioned paper the label is
  // the LOCAL number (restarts at 1 for every section); unsectioned papers
  // keep the global number exactly as before.
  function renderNavigatorButton(q: (typeof questions)[number], i: number) {
    const displayNumber = sectionModel?.localNumber.get(i) ?? i + 1;
    return (
      <button
        key={q.question_id}
        onClick={() => navigateTo(i)}
        aria-label={`Question ${displayNumber}${q.result ? `, ${resultMark(q.result).label}` : savedIds.has(q.question_id) ? ", saved to server" : ", unanswered"}${flagged.includes(q.question_id) ? ", flagged for review" : ""}`}
        aria-current={i === index ? "step" : undefined}
        className={cn(
          "relative flex h-9 min-w-9 items-center justify-center rounded-lg px-1.5 text-sm font-medium transition",
          i === index ? "bg-evergreen-700 text-white" : savedIds.has(q.question_id) ? "bg-evergreen-100 text-evergreen-900" : "bg-white text-ink border border-evergreen-900/15",
        )}
      >
        {displayNumber}
        {flagged.includes(q.question_id) && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-gold-500 ring-2 ring-white" />}
        {q.result && (
          <span
            aria-hidden
            className={cn(
              "absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white ring-2 ring-white",
              resultMark(q.result).tone,
            )}
          >
            {resultMark(q.result).glyph}
          </span>
        )}
      </button>
    );
  }

  const examBody = (
    <div
      lang={paperLanguage}
      translate={experience.languageLock ? "no" : undefined}
      className={`exam-workspace min-h-screen bg-cream ${experience.languageLock ? "notranslate" : ""}`}
    >
      <ExamLanguageShield language={paperLanguage} enabled={experience.languageLock} />
      <a href="#exam-main" className="skip-link">Skip to examination questions</a>
      {nativeSecurityNotice && (
        <div role="alert" className="bg-red-700 px-4 py-2 text-center text-sm font-semibold text-white print:hidden">
          {nativeSecurityNotice}
        </div>
      )}
      {attempt.security_reason && submitted && (
        <div role="status" className="bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-950 print:hidden">
          This attempt was automatically submitted for a security reason ({attempt.security_reason.replace(/_/g, " ").toLowerCase()}).
          {attempt.security_remaining_seconds !== null && attempt.security_remaining_seconds !== undefined
            ? ` Server-recorded time remaining: ${Math.floor(Number(attempt.security_remaining_seconds) / 60)}:${String(Number(attempt.security_remaining_seconds) % 60).padStart(2, "0")}.`
            : ""}
          {" "}Only an authorized administrator can continue or restart it.
        </div>
      )}
      {manualPause.paused && !submitted && (
        <div role="status" aria-live="polite" className="border-b border-sky-300 bg-sky-100 px-4 py-3 text-center text-sm font-semibold text-sky-950 print:hidden">
          {manualPause.notice === "student"
            ? <>ASSESSMENT PAUSED FOR YOU — Your organizer has paused your assessment. Your answers and remaining time are preserved. Please wait to be resumed.</>
            : <>ASSESSMENT PAUSED — Your assessment has temporarily been paused by the organizer. Your answers and remaining time are preserved. Please wait for the assessment to resume.</>}
        </div>
      )}
      {(connState !== "online" || pauseNotice) && !submitted && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "px-4 py-2 text-center text-sm font-semibold print:hidden",
            connState === "lost" ? "bg-amber-100 text-amber-900" : "bg-evergreen-100 text-evergreen-900",
          )}
        >
          {connState === "lost" ? (
            <>CONNECTION LOST — Your assessment time has been paused. Your progress is being preserved; keep working, it saves automatically when you are back online.</>
          ) : connState === "restored" ? (
            <>CONNECTION RESTORED — {pauseNotice ?? "Your remaining assessment time is continuing."}</>
          ) : (
            <>{pauseNotice}</>
          )}
        </div>
      )}
      {/* The header is the paper's spine: identity on the left, the clock and
          the honest save state on the right. Below 1024px it becomes two rows —
          identity, then controls — instead of wrapping into the five rows the
          old single flex container produced at 390px, which shrank the
          examination title to 14px and pushed the clock and the save badge out
          of the first screen. The title keeps a real minimum width and truncates
          with the full name available in `title`, so a long paper name is
          clipped, never unreadable. */}
      {/* Two bands, on purpose.
            * The sticky band is what a candidate must never lose: who this is,
              the paper, the remaining time and the honest save state. It is
              three short rows at most and 78px tall at every width, instead of
              the 236px the previous single wrapping flex container grew to at
              390px — where the clock and the save badge were pushed below the
              fold by "Math keyboard", the language picker and the attribution.
            * The tool band (formula sheet, math keyboard, language, calculator,
              attribution, presence) scrolls away with the paper. Those are
              occasional controls, not a control tower.
          The title keeps `title` and `truncate`; it is never allowed to shrink to
          a 4px sliver between two eager siblings, which is what the old
          `flex-1` title did at 1024px. */}
      <header className="exam-header sticky top-0 z-40 border-b border-evergreen-900/15 bg-paper print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 basis-full items-center gap-2.5 sm:basis-0">
            <Logo href={null} iconOnly />
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <p className="min-w-0 truncate font-display text-base font-semibold leading-tight text-evergreen-950 sm:text-lg" title={exam.title}>
                  {exam.title}
                </p>
                {isLockdownRequired && isLockdownVerified && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <ShieldCheck className="h-3 w-3" /> {t("exam.secureLockdown")}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-ink-soft">
                {state.candidate.first_name || state.candidate.last_name
                  ? `${state.candidate.first_name ?? ""} ${state.candidate.last_name ?? ""}`.trim()
                  : state.candidate.name}
                {state.candidate.ref ? ` · ${state.candidate.ref}` : ""}
              </p>
            </div>
          </div>
          {!submitted && (
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <ExamCountdown
                deadline={attempt.deadline}
                serverOffsetMs={offset.current}
                paused={connState === "lost" || manualPause.paused}
              />
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "exam-save-status inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold",
                  !queueState.durable || queueState.error
                    ? "border-red-300 bg-red-50 text-red-900"
                    : queueState.pending > 0
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-evergreen-200 bg-evergreen-50 text-evergreen-900",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-2 w-2 rounded-full",
                    !queueState.durable || queueState.error
                      ? "bg-red-600"
                      : queueState.pending > 0
                        ? "bg-amber-600"
                        : "bg-evergreen-600",
                  )}
                />
                {!queueState.durable
                  ? "Recovery unavailable"
                  : queueState.error
                    ? "Save problem"
                    : queueState.pending > 0
                      ? queueState.syncing ? "Saving answers…" : "Save pending"
                      : savedIds.size > 0 ? "Saved to server" : "Ready to begin"}
              </div>
            </div>
          )}
          {/* "In progress" was a badge stating the obvious on every screen of an
              open paper, and it is what pushed the header onto a third row on a
              phone. Only a submission state is news to a candidate. */}
          {submitted && (
            <Badge tone="green">{attempt.status.replace(/_/g, " ")}</Badge>
          )}
          {submitted && (
            <Button
              variant="outline"
              className="text-xs"
              data-testid="header-finish-session"
              onClick={finishCandidateSession}
            >
              Finish &amp; exit for next student
            </Button>
          )}
        </div>
        {!submitted && (
          <>
          {/* Below 1024px the tool band would be a second full-width row of
              occasional controls inside a sticky header — 51px of permanent
              screen for a formula sheet and a language picker. It collapses to
              one 44px "Tools" row that expands on demand, and the sticky header
              drops to the two bands a candidate actually monitors. */}
          <div className="flex items-center justify-between border-t border-evergreen-900/10 bg-paper px-3 py-1 sm:px-6 lg:hidden print:hidden">
            <button
              type="button"
              className="inline-flex min-h-6 items-center gap-1.5 rounded-md px-1 text-xs font-semibold text-evergreen-900"
              aria-expanded={toolsOpen}
              aria-controls="exam-tool-band"
              onClick={() => setToolsOpen((open) => !open)}
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              Tools
              <ChevronDown className={cn("h-3.5 w-3.5 transition", toolsOpen && "rotate-180")} aria-hidden="true" />
            </button>
            <PresenceRail
              roster={presence}
              variant="exam"
              title="Candidates"
              loading={!presence && !presenceError}
              error={presenceError}
            />
          </div>
          <div
            id="exam-tool-band"
            className={cn(
              "border-t border-evergreen-900/10 bg-paper/95 print:hidden",
              toolsOpen ? "block" : "hidden lg:block",
            )}
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-3 py-1.5 sm:px-6">
              {questions.some((question) => question.calculator) && (
                <CalculatorLauncher
                  draggable={experience.floatingCalculator}
                  storageKey={`evalora-calculator-${attemptId}`}
                  mode={exam.calculator_mode ?? "scientific"}
                  angleMode={exam.calculator_angle_mode ?? "deg"}
                />
              )}
              {exam.formula_sheet && (
                <Button
                  variant="outline"
                  className="hidden text-xs sm:inline-flex"
                  aria-expanded={formulasOpen}
                  aria-controls="exam-formula-panel"
                  data-testid="formulas-button"
                  onClick={() => setFormulasOpen((open) => !open)}
                >
                  <Sigma className="mr-1 h-4 w-4" aria-hidden="true" />
                  {t("exam.formulas")}
                </Button>
              )}
              <Button
                variant="outline"
                className="text-xs"
                aria-expanded={mathPaletteOpen}
                data-testid="header-math-palette-button"
                onMouseDown={(e) => e.preventDefault()}
                onTouchStart={(e) => e.preventDefault()}
                onClick={() => setMathPaletteOpen((open) => !open)}
                title={t("exam.openMathKeyboard")}
              >
                <Sigma className="mr-1 h-4 w-4 text-evergreen-700" aria-hidden="true" />
                {t("exam.mathKeyboard")}
              </Button>
              <LanguageSwitcher compact />
              <PlatformCredit className="ml-auto shrink-0 text-[10px]" data-testid="candidate-attribution" />
              <PresenceRail
                roster={presence}
                variant="exam"
                title="Candidates"
                loading={!presence && !presenceError}
                error={presenceError}
              />
            </div>
          </div>
          </>
        )}
      </header>

      {exam.paper_header && (
        <section aria-label="Official examination paper" className="border-b border-evergreen-900/15 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-6 text-center sm:px-6">
            {exam.paper_header.showLogo && exam.paper_header.organizationLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={exam.paper_header.organizationLogoUrl} alt="" className="mx-auto h-16 w-auto max-w-[12rem] rounded-xl object-contain" />
            ) : null}
            <p className="mt-2 font-display text-lg font-bold uppercase tracking-wide text-evergreen-950">{exam.paper_header.organizationName}</p>
            <p className="mt-1 text-sm font-semibold uppercase tracking-[0.2em] text-evergreen-800">Official Examination Paper</p>
            {exam.paper_header.period && <p className="mt-1 text-base font-bold uppercase text-evergreen-950">{exam.paper_header.period}</p>}
            <p className="mt-2 font-display text-xl font-semibold text-evergreen-950">{exam.paper_header.title}</p>
            <dl className="mx-auto mt-3 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-1 text-left text-sm sm:grid-cols-3">
              {exam.paper_header.academicYear && <div><dt className="text-xs uppercase tracking-wide text-ink-soft">Academic Year</dt><dd className="font-medium">{exam.paper_header.academicYear}</dd></div>}
              {exam.paper_header.gradeLabel && <div><dt className="text-xs uppercase tracking-wide text-ink-soft">Grade / Class</dt><dd className="font-medium">{exam.paper_header.gradeLabel}</dd></div>}
              {exam.paper_header.subject && <div><dt className="text-xs uppercase tracking-wide text-ink-soft">Subject</dt><dd className="font-medium">{exam.paper_header.subject}</dd></div>}
              {exam.paper_header.durationMinutes ? <div><dt className="text-xs uppercase tracking-wide text-ink-soft">Duration</dt><dd className="font-medium">{exam.paper_header.durationMinutes} minutes</dd></div> : null}
              {exam.paper_header.totalMarks != null ? <div><dt className="text-xs uppercase tracking-wide text-ink-soft">Total Marks</dt><dd className="font-medium">{exam.paper_header.totalMarks}</dd></div> : null}
              <div><dt className="text-xs uppercase tracking-wide text-ink-soft">Candidate</dt><dd className="font-medium">{exam.paper_header.candidateName ?? state.candidate.name}{exam.paper_header.candidateRef ? ` · ${exam.paper_header.candidateRef}` : ""}</dd></div>
            </dl>
            {exam.paper_header.instructions && <p className="mx-auto mt-3 max-w-3xl text-left text-sm leading-relaxed text-ink">{exam.paper_header.instructions}</p>}
            {exam.paper_header.sections && exam.paper_header.sections.length > 0 && (
              <div className="mx-auto mt-4 grid max-w-3xl gap-2 text-left">
                {exam.paper_header.sections.map((s) => (
                  <div key={s.id} className="rounded-lg border border-evergreen-900/15 bg-cream px-4 py-2">
                    <p className="text-sm font-bold text-evergreen-950">{s.title} <span className="font-medium text-ink-soft">· {s.questionCount} questions · {s.marks} marks</span></p>
                    {s.instructions && <p className="text-xs text-ink-soft">{s.instructions}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <main id="exam-main" className={cn("mx-auto grid max-w-7xl gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr]", corrigeAll && "block")}>
        <aside className={cn("space-y-4 lg:sticky lg:top-24 lg:h-fit print:hidden", corrigeAll && "hidden")}>
          {exam.proctoring && !submitted && (
            <Card className="space-y-2 p-3">
              <p className="text-xs font-semibold text-evergreen-900">Video supervision</p>
              {lk ? <LiveKitRoom token={lk.token} serverUrl={lk.serverUrl} connect video audio data-lk-theme="default"
                onError={(err) => setVideoIssue(transportIssue(err?.message ?? null))}
                onMediaDeviceFailure={(failure, kind) => setVideoIssue(mediaDeviceIssue(failure, kind))}>
                <CandidateVideoStatus onRetry={retryVideo} issue={videoIssue} />
                {exam.require_screen_share && <ScreenShareButton />}
              </LiveKitRoom> : videoError ? <>
                <p role="alert" className="text-xs text-red-700">{videoError}</p>
                <Button variant="outline" className="w-full text-xs" onClick={retryVideo}>Retry video connection</Button>
                {/*
                  The preview belongs on screen even when the room could not be
                  joined. Omitting it left the candidate with a sentence and no
                  picture of themselves, so a candidate whose camera was fine
                  could not tell whether the fault was theirs — and an
                  invigilator walking past saw a panel with no video and no way
                  to distinguish "no camera" from "no server".
                */}
                <CameraPreviewPlaceholder message="Camera preview is unavailable until the video room connects." />
              </> : <p className="text-xs text-ink-soft">Requesting video access…</p>}
            </Card>
          )}
          {submitted && !showCorrige ? (
            <Card className="exam-question-navigation p-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-evergreen-100 text-sm font-bold text-evergreen-900">
                  ✓
                </div>
                <div>
                  <p className="text-sm font-semibold text-evergreen-950">Examination Submitted</p>
                  <p className="text-xs text-ink-soft">All responses locked &amp; saved</p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-ink-soft">
                Your responses have been securely stored on the server. Your examination results will be available through your personal results link provided by your teacher.
              </p>
            </Card>
          ) : (
            <Card className="exam-question-navigation p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-evergreen-950">
                  {showCorrige ? `Corrigé · ${questions.length} questions` : "Question navigator"}
                </p>
                {!submitted && <span className="text-xs font-semibold tabular-nums text-evergreen-800">{savedIds.size}/{questions.length} saved</span>}
              </div>
              {!submitted && <div
                className="exam-progress-track mb-3"
                role="progressbar"
                aria-label="Answers confirmed by the server"
                aria-valuemin={0}
                aria-valuemax={questions.length}
                aria-valuenow={savedIds.size}
              ><span style={{ width: `${questions.length ? Math.min(100, (savedIds.size / questions.length) * 100) : 0}%` }} /></div>}
              {hasSections && sectionModel ? (
                sectionModel.sections.map((sec) => (
                  <div key={sec.id} className="mb-3 last:mb-0" data-testid={`navigator-section-${sec.id}`}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigateTo(sec.indexes[0])}
                        className="truncate text-left text-[11px] font-semibold uppercase tracking-wide text-evergreen-800 hover:underline"
                        title={`Open ${sec.title}`}
                      >
                        {sec.title}
                      </button>
                      <span className="shrink-0 text-[10px] font-medium tabular-nums text-ink-soft" aria-label={`${sec.answered} of ${sec.total} answered in ${sec.title}`}>
                        {sec.answered}/{sec.total}
                      </span>
                    </div>
                    <div className="exam-question-grid">
                      {sec.indexes.map((qi) => renderNavigatorButton(questions[qi], qi))}
                    </div>
                  </div>
                ))
              ) : (
              <div className="exam-question-grid">
                {questions.map((q, i) => renderNavigatorButton(q, i))}
              </div>
              )}
              {showCorrige ? (
                <p className="mt-3 text-xs text-ink-soft">
                  {correctCount} correct · {answeredCount} answered · {questions.length - answeredCount} left blank (0 marks)
                </p>
              ) : (
                <p className="mt-3 text-xs text-ink-soft" aria-live="polite">{savedIds.size} of {questions.length} answers confirmed by the server.</p>
              )}
              <p className="mt-1 text-xs text-ink-soft" aria-live="polite">
                {queueState.pending ? `${queueState.pending} answer(s) awaiting confirmation${queueState.syncing ? " · saving…" : ""}.` : "No answer saves waiting."}
              </p>
              {queueState.error && <p role="alert" className="mt-2 text-xs text-red-700">{queueState.error}</p>}
              {!queueState.durable && <p role="alert" className="mt-2 text-xs text-red-700">Local recovery is unavailable. Do not refresh or close this tab while answers are waiting.</p>}
              {queueState.pending > 0 && !queueState.syncing && !submitted && (
                <Button variant="outline" className="mt-2 w-full text-xs" onClick={() => void queueRef.current?.flush()}>Retry saving</Button>
              )}
              <p className="mt-2 text-xs text-ink-soft">Written, mathematical and graphical answers save automatically; <strong>Save answer</strong> confirms immediately. Flags are sent when an answer is saved. Waiting answers are preserved on this browser for refresh recovery until you submit your paper.</p>
            </Card>
          )}
          {exam.instructions && (
            <Card className="p-4">
              <p className="text-sm font-semibold text-evergreen-950">Instructions</p>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-soft">{exam.instructions}</p>
            </Card>
          )}
        </aside>

        <section>
          {warning && (
            <div
              role="alert"
              className="mb-5 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-sm text-amber-950 print:hidden"
            >
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{warning.title}</p>
                  <p className="mt-1">{warning.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWarning(null)}
                  aria-label="Dismiss this warning"
                  className="rounded p-1 text-amber-800 transition hover:bg-amber-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {corrigeAll && showCorrige ? (
            <ExamCorrige
              exam={{
                title: exam.title,
                candidateName:
                  state.candidate.first_name || state.candidate.last_name
                    ? `${state.candidate.first_name ?? ""} ${state.candidate.last_name ?? ""}`.trim()
                    : state.candidate.name,
                score: attempt.score,
                maxScore: attempt.max_score,
                passMarkPercent: exam.pass_mark_percent,
              }}
              questions={questions}
              onBack={() => setCorrigeAll(false)}
            />
          ) : null}

          {submitted && !corrigeAll ? (
            <Card className="exam-submission-confirmation-card mx-auto max-w-2xl border border-evergreen-900/15 p-8 text-center shadow-sm sm:p-10">
              {queueState.pending > 0 && (
                <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                  {queueState.pending} answer(s) were not confirmed before submission or expiry. Contact your invigilator; do not close this tab.
                </p>
              )}
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-evergreen-100 text-3xl font-bold text-evergreen-900">
                ✓
              </div>
              <h1 className="mt-5 font-display text-2xl font-semibold text-evergreen-950 sm:text-3xl">
                Thank you for completing your examination!
              </h1>
              <div className="mt-4 space-y-2 text-base leading-relaxed text-evergreen-950">
                <p className="font-semibold text-evergreen-900">Your examination has been successfully submitted.</p>
                {/* Only claim every response is stored when the queue is empty.
                    The old copy asserted "Your responses have been saved."
                    directly above an alert saying some were not — two
                    contradictory sentences on the most anxious screen in the
                    product. */}
                {queueState.pending === 0 ? (
                  <p className="font-medium text-evergreen-900">
                    Every answer you saved reached the server; the submission itself is recorded on it.
                  </p>
                ) : (
                  <p className="font-medium text-amber-900">
                    Your submission is recorded, but {queueState.pending} answer(s) from this device are still
                    unconfirmed. Leave this tab open and tell your invigilator.
                  </p>
                )}
                <p className="text-sm text-ink-soft">
                  Your examination results will be available through your personal results link provided by your teacher.
                </p>
                <p className="pt-2 text-sm font-semibold text-evergreen-950">
                  You may now safely close this page.
                </p>
              </div>

              {/* Confirmation Details Reference Box */}
              <div className="mx-auto mt-6 rounded-xl border border-evergreen-900/10 bg-cream/70 p-4 text-left text-xs text-ink-soft space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span>Examination:</span>
                  <strong className="text-evergreen-950 font-medium">{exam.title}</strong>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span>Candidate:</span>
                  <strong className="text-evergreen-950 font-medium">
                    {state.candidate.first_name || state.candidate.last_name
                      ? `${state.candidate.first_name ?? ""} ${state.candidate.last_name ?? ""}`.trim()
                      : state.candidate.name}
                  </strong>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span>Confirmation code:</span>
                  <code className="font-mono font-semibold text-evergreen-900">
                    {token ? String(token).slice(0, 8).toUpperCase() : attempt.id.slice(0, 8).toUpperCase()}
                  </code>
                </div>
              </div>

              {/* Candidate Examination Paper PDF Download */}
              {token && queueState.pending === 0 && (
                <div className="mx-auto mt-5 rounded-xl border border-evergreen-800/20 bg-evergreen-50/60 p-4 text-left print:hidden">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider text-evergreen-900">
                        Download Examination Paper Copy
                      </p>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        Save a printable PDF of your questions and submitted responses for your personal records or ManageBac.
                      </p>
                    </div>
                    <div className="shrink-0">
                      <CandidatePaperDownloadButton
                        mode="candidate"
                        token={token}
                        attemptId={attempt.id}
                        label="Download My Exam (PDF)"
                        variant="primary"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Clean session switch for shared lab / classroom computers */}
              <div className="mx-auto mt-6 flex flex-col items-center gap-2 rounded-xl border border-evergreen-900/10 bg-white p-4 print:hidden">
                <p className="text-xs text-ink-soft">
                  Sharing this computer or tablet with classmates? Select below to return to a clean examination entry screen for the next student.
                </p>
                <Button
                  variant="gold"
                  className="w-full sm:w-auto"
                  data-testid="finish-candidate-session"
                  onClick={finishCandidateSession}
                >
                  Finish &amp; return to examination entry
                </Button>
                {showCorrige && (
                  <Button
                    variant="outline"
                    className="w-full sm:w-auto mt-2"
                    onClick={() => setCorrigeAll(true)}
                  >
                    Voir le corrigé complet →
                  </Button>
                )}
              </div>

              {/* Authorised feedback summary and criterion performance review */}
              {showCorrige && (
                <div data-testid="feedback-summary" className="feedback-summary mx-auto mt-6 max-w-xl text-left">
                  {(() => {
                    const summary = resultSummary(questions, exam.pass_mark_percent);
                    return (
                      <div className="rounded-xl border border-evergreen-900/10 bg-white p-4 space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Performance Summary</p>
                        {summary.criteria?.map((criterion, idx) => (
                          <div key={idx} className="flex justify-between text-xs text-ink">
                            <span>Criterion {criterion.criterion}: {criterion.title ?? ""}</span>
                            <span className="font-semibold">{criterion.awarded}/{criterion.max}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </Card>
          ) : current && !corrigeAll && (
            <>
            {hasSections && sectionModel && !submitted && (
              <nav
                aria-label="Examination sections"
                data-testid="section-nav"
                className="mb-4 flex gap-2 overflow-x-auto pb-1 print:hidden"
              >
                {sectionModel.sections.map((sec) => {
                  const active = sec.indexes.includes(index);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => navigateTo(sec.indexes[0])}
                      aria-current={active ? "true" : undefined}
                      data-testid={`section-tab-${sec.id}`}
                      className={cn(
                        "flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition",
                        active
                          ? "border-evergreen-700 bg-evergreen-700 text-white shadow-sm"
                          : "border-evergreen-900/15 bg-white text-evergreen-900 hover:bg-cream",
                      )}
                    >
                      <span className="font-semibold">{sec.title}</span>
                      <span
                        className={cn("tabular-nums", active ? "text-emerald-100" : "text-ink-soft")}
                        aria-label={`${sec.answered} of ${sec.total} answered`}
                      >
                        {sec.answered}/{sec.total}
                      </span>
                    </button>
                  );
                })}
              </nav>
            )}
            <Card className="exam-question-card p-6 sm:p-7">
              {(() => {
                // Pre-compute question feedback for authorised review
                if (showCorrige) {
                  void questionFeedback({
                    topic: current.topic,
                    criterion: current.criterion,
                    explanation: current.explanation,
                  });
                }
                return null;
              })()}
              <div className="exam-question-meta mb-4 flex flex-wrap items-center gap-2">
                <Badge tone="green">
                  {hasSections && sectionModel && currentSection ? (
                    <>
                      {currentSection.title} · Question{" "}
                      {sectionModel.localNumber.get(index) ?? index + 1} of {currentSection.total}
                    </>
                  ) : (
                    <>
                      {current.question_meta?.paper_section ? `Part ${current.question_meta.paper_section} · ` : ""}
                      {(current.question_meta?.question_span ?? 1) > 1 ? "Questions" : "Question"}{" "}
                      {current.question_meta?.question_number ?? index + 1} of{" "}
                      {current.question_meta?.paper_section
                        ? questions.filter((q) => q.question_meta?.paper_section === current.question_meta?.paper_section).length
                        : questions.length}
                    </>
                  )}
                </Badge>
                <Badge tone="gold">{current.points} point(s)</Badge>
                {current.criterion ? (
                  <Badge tone="green">
                    Criterion {current.criterion}
                    {current.strand ? ` · ${current.strand}` : ""}
                    {criterionTitle(current.criterion) ? ` — ${criterionTitle(current.criterion)}` : ""}
                  </Badge>
                ) : null}
                <HintPanel
                  key={`hint-${current.question_id}`}
                  attemptId={attemptId}
                  token={token}
                  questionId={current.question_id}
                  initialHints={current.hints ?? null}
                  disabled={submitted}
                  answerState={answerStateFor({
                    hasSavedAnswer: Boolean(current.saved_answer) || answerDirty,
                    isCorrect: null,
                  })}
                />
                <button
                  disabled={submitting}
                  onClick={() => {
                    const next = flagged.includes(current.question_id)
                      ? flagged.filter((f) => f !== current.question_id)
                      : [...flagged, current.question_id];
                    setFlagged(next);
                    if (current.saved_answer) save(current.question_id, current.quiz_question_id, current.saved_answer, next);
                  }}
                  className={cn("ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium", flagged.includes(current.question_id) ? "bg-gold-100 text-gold-700" : "text-ink-soft hover:bg-cream")}
                >
                  <Flag className="h-4 w-4" /> {flagged.includes(current.question_id) ? "Flagged for review" : "Flag for review"}
                </button>
              </div>

              <MathInputProvider currentQuestionId={current?.question_id}>
                <QuestionRunner
                  key={`${current.question_id}-${runnerVersion}`}
                  question={current}
                  initial={current.saved_answer}
                  disabled={submitting || manualPause.paused}
                  submitLabel="Save answer"
                  autosave
                  onAnswer={(payload) => save(current.question_id, current.quiz_question_id, payload)}
                  onHintUse={(partId, level) => {
                    if (!token) return;
                    void fetch("/api/exam/hint/usage", {
                      method: "POST",
                      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                      body: JSON.stringify({ attempt_id: attemptId, question_id: current.question_id, part_id: partId, level }),
                    }).catch(() => { /* best-effort formative record */ });
                  }}
                  onDirtyChange={setAnswerDirty}
                  onRegisterFlush={registerDraftFlush}
                  markings={currentMarkings}
                  experience={experience}
                  displayQuestionNumber={sectionModel?.localNumber.get(index) ?? index + 1}
                />
              </MathInputProvider>

              {answerDirty && <p role="status" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">This answer has unsaved changes. Select Save answer before leaving or submitting.</p>}
              {answerDirty && <Button variant="outline" className="mt-2" disabled={submitting} onClick={() => {
                if (window.confirm("Discard the unsaved changes to this answer?")) { setRunnerVersion((version) => version + 1); setAnswerDirty(false); }
              }}>Discard unsaved changes</Button>}
              {draftWarning && <p role="alert" className="mt-2 text-sm text-red-700">Save this answer or discard the changes before submitting.</p>}

              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-evergreen-900/10 pt-4">
                <Button variant="outline" disabled={index === 0} onClick={() => navigateTo(index - 1)}>{t("exam.previous")}</Button>
                <Button variant="outline" disabled={index === questions.length - 1} onClick={() => navigateTo(index + 1)}>{t("exam.next")}</Button>
                <Button variant="danger" className="ml-auto" onClick={requestSubmit}>{t("exam.submitExamination")}</Button>
              </div>
            </Card>
            </>
          )}

          {confirmSubmit && (
            <div className="exam-submit-backdrop fixed inset-0 z-50 flex items-center justify-center px-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) setConfirmSubmit(false); }}>
              <Card className="exam-submit-dialog w-full max-w-md p-6" role="dialog" aria-modal="true" aria-labelledby="exam-submit-heading">
                <p className="exam-entry-kicker">{t("exam.finalCheck")}</p>
                <h2 id="exam-submit-heading" className="mt-1 font-display text-xl font-semibold text-evergreen-950">{t("exam.submitTitle")}</h2>
                <p className="mt-2 text-sm text-ink-soft">
                  {t("exam.submitBody", { answered: savedIds.size, total: questions.length })}
                  {flagged.length ? ` ${t("exam.andFlagged", { count: flagged.length })}` : ""}
                </p>
                {submitError && <p role="alert" className="mt-3 text-sm text-red-700">{submitError}</p>}
                <div className="mt-4 flex gap-2">
                  <Button variant="danger" className="flex-1" disabled={submitting} onClick={() => void submit()}>{submitting ? t("exam.checkingSaves") : t("exam.yesSubmit")}</Button>
                  <Button variant="outline" className="flex-1" disabled={submitting} onClick={() => setConfirmSubmit(false)}>{t("exam.keepWorking")}</Button>
                </div>
              </Card>
            </div>
          )}
        </section>
      </main>
    </div>
  );

  // The messenger is a sibling of the paper: it never wraps, replaces or remounts it.
  return (
    <>
      {examBody}
      {!submitted && formulasOpen && exam.formula_sheet ? (
        <FormulaPanel sheet={exam.formula_sheet} onClose={() => setFormulasOpen(false)} />
      ) : null}
      {!submitted && mathPaletteOpen ? (
        <div
          className="fixed bottom-4 right-4 z-50 w-[min(94vw,28rem)] max-w-full rounded-2xl border border-evergreen-900/25 bg-white p-3 shadow-2xl"
          data-testid="header-math-palette-popover"
        >
          <div className="mb-2 flex items-center justify-between border-b border-evergreen-900/10 pb-1.5">
            <span className="flex items-center gap-1.5 font-display text-xs font-semibold text-evergreen-950">
              <Sigma className="h-4 w-4 text-evergreen-700" />
              Mathematical symbol keyboard
            </span>
            <button
              type="button"
              className="rounded-md p-1 text-ink-soft hover:bg-cream hover:text-ink"
              onClick={() => setMathPaletteOpen(false)}
              aria-label="Close math keyboard"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-[50vh] overflow-y-auto">
            <MathKeyboardPanel
              onInsert={(ins) => {
                mathInputManager.insertIntoActive(ins, undefined, current?.question_id);
              }}
              variant="full"
              label="Platform mathematical keyboard"
            />
          </div>
        </div>
      ) : null}
      {token ? (
        <ExamMessenger
          attemptId={attemptId}
          token={token}
          active={!submitted}
          questionNumber={current?.question_meta?.question_number ?? index + 1}
          totalQuestions={questions.length}
          savedCount={savedIds.size}
          pendingSaves={queueState.pending}
          managePresence={false}
        />
      ) : null}
    </>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-10 text-center">
      <Logo className="mb-6" />
      <Card className="w-full max-w-md p-7">{children}</Card>
    </div>
  );
}
