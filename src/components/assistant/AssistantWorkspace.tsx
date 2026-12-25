"use client";

/**
 * The shared premium assistant experience.
 *
 * One product identity for both environments: the organization workspace and
 * the SaaS Super Admin console use the same welcome screen, the same
 * conversation workspace and the same composer. What changes per surface is
 * the CONTENT (school quick actions vs platform prompts) and the MODE switch
 * (the org composer previews before executing; the platform assistant is
 * read-only, so it just answers).
 *
 * Multimodal, and honest about it:
 *  - Voice input uses the browser's own speech recognition (Web Speech API)
 *    when the browser has it; when it has not, the button says so instead of
 *    pretending. The transcript lands in the composer, editable before send.
 *  - Voice output uses the browser's speech synthesis for assistant replies —
 *    labelled as a browser voice, never as a studio feature.
 *  - Images are downscaled client-side and really sent to the model as vision
 *    parts; documents are parsed server-side into quoted context. Both show
 *    server truth: a refused file is refused in the chat, not silently dropped.
 */

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Badge, Button, Card, buttonClass } from "@/components/ui";
import { AssistantTurnCard } from "./AssistantTurnCard";
import { buildTurnAttachmentCards, type SerializedConversation, type TurnAttachmentCard } from "@/lib/ai/conversation";
import type { AssistantTurnErrorKind } from "@/app/dashboard/ai/actions";
import {
  startExecutionProgressPoll,
  stageLabel,
  stageLine,
  type ExecutionProgressView,
} from "./executionProgress";
import { useFormatting } from "@/components/formatting/FormattingProvider";
import {
  MAX_CLIENT_ATTACHMENTS,
  base64SizeLabel,
  classifyFiles,
  downscaleImageToBudget,
  formatFileSize,
  readFileAsBase64,
  textPreviewOf,
} from "./attachmentInput";

export interface AssistantTurnItem {
  tool: string;
  title: string;
  ok: boolean;
  summary?: string;
  detail?: string;
  code?: string;
  approvalId?: string;
  links?: { label: string; href: string }[];
  preview?: { kind: string; title: string; sections?: { heading: string; rows?: { label: string; value: string }[]; bullets?: string[] }[] };
  warnings?: string[];
  issuedToken?: string;
}

export interface AssistantTurn {
  instruction: string;
  reply: string;
  strategy: string;
  executed: AssistantTurnItem[];
  grounding?: { classes: number; subjects: number; questions: number; examinations: number; modules: string[]; notes: string[] };
  conversation?: unknown;
  error?: string;
  /** The category behind `error` — drives the labelled chip on the error card. */
  errorKind?: AssistantTurnErrorKind;
  approvalRequired?: boolean;
  issuedToken?: string;
  /**
   * Cards for the files this message carried, built client-side at submit and
   * persisted with the thread, so a refused or sent file stays visible in the
   * conversation across reloads (name, size, server note, preview, bytes).
   */
  attachments?: TurnAttachmentCard[];
  /** The page context the assistant understood, echoed back to the teacher. */
  pageContext?: { class?: { name?: string } | null; subject?: { name?: string } | null; surface?: string } | null;
}

export interface AssistantAttachmentInput {
  name: string;
  kind: "image" | "document";
  mime?: string;
  dataBase64?: string;
  dataUri?: string;
  /** Display only — the chip's human size ("412 KB"); the server ignores it. */
  sizeLabel?: string;
}

export interface AssistantSubmitInput {
  instruction: string;
  mode: "preview" | "execute";
  approvalId?: string;
  requestId?: string;
  pagePath?: string;
  conversation?: unknown;
  attachments?: AssistantAttachmentInput[];
}

export interface QuickAction {
  title: string;
  description: string;
  instruction: string;
  icon: ReactNode;
}

export interface ChipGroup {
  label: string;
  chips: { label: string; instruction: string }[];
}

interface PendingAttachment {
  id: string;
  name: string;
  kind: "image" | "document";
  mime: string;
  /** For images: a downscaled data URI. For documents: bare base64. */
  dataUri?: string;
  dataBase64?: string;
  sizeLabel: string;
  /** Honest per-file read state shown while the browser decodes the bytes. */
  status: "reading" | "ready" | "error";
  error?: string;
  /** Short readable excerpt for TXT/CSV/Markdown attachments. */
  preview?: string;
}

type SavedConversation = {
  id: string;
  title: string;
  updatedAt: number;
  turns: AssistantTurn[];
  conversation?: unknown;
};

export const MAX_ATTACHMENTS = MAX_CLIENT_ATTACHMENTS;

/* ── Persistence budget ─────────────────────────────────────────────── */

/**
 * localStorage holds ~5 MB of UTF-16; attachment cards carry real file bytes
 * (a single document can be 2.7 M characters of base64), so a full thread can
 * overflow the quota on its own. Serialise within budget instead of letting
 * `setItem` throw away the whole save: when the payload is too big the BYTES
 * go first — oldest saved thread, then oldest active turn, the newest turn
 * last — while names, sizes, notes and previews stay. Every card therefore
 * remains visible after a reload; only "Open" degrades, on the files the
 * teacher is least likely to reopen. Returns the payload string; if even the
 * byte-stripped state exceeds the quota the caller's try/catch handles it,
 * exactly as before.
 */
function serialiseWithinBudget(payload: {
  saved: SavedConversation[];
  active: SavedConversation | null;
}): string {
  const BUDGET = 4_500_000;
  const hasBytes = (turn: AssistantTurn) => Boolean(turn.attachments?.some((a) => a.dataUri));
  const stripTurn = (turn: AssistantTurn): AssistantTurn => {
    if (!hasBytes(turn)) return turn;
    const next: AssistantTurn = { ...turn };
    next.attachments = (next.attachments ?? []).map((card) => {
      if (!card.dataUri) return card;
      const bare: TurnAttachmentCard = { ...card };
      delete bare.dataUri;
      return bare;
    });
    return next;
  };
  const stripTurns = (turns: AssistantTurn[]) => turns.map(stripTurn);

  let { saved, active } = payload;
  let text = JSON.stringify({ saved, active });
  if (text.length > BUDGET) {
    // Saved threads first — history, not the conversation on screen.
    for (let i = 0; i < saved.length && text.length > BUDGET; i += 1) {
      if (!saved[i].turns.some(hasBytes)) continue;
      saved = saved.map((s, j) => (j === i ? { ...s, turns: stripTurns(s.turns) } : s));
      text = JSON.stringify({ saved, active });
    }
  }
  if (text.length > BUDGET && active) {
    // Then the active thread, oldest turn first: the just-sent file keeps its
    // bytes as long as any quota remains.
    const turns = [...active.turns];
    for (let i = 0; i < turns.length && text.length > BUDGET; i += 1) {
      if (!hasBytes(turns[i])) continue;
      turns[i] = stripTurn(turns[i]);
      active = { ...active, turns };
      text = JSON.stringify({ saved, active });
    }
  }
  return text;
}

/* ── Browser speech: feature-detected, never faked ───────────────────── */

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => SpeechRecognitionLike) | null;
}

export type SpeechLanguage = "fr-FR" | "en-US";

function defaultSpeechLanguage(): SpeechLanguage {
  const lang = typeof navigator !== "undefined" ? navigator.language || "fr-FR" : "fr-FR";
  return lang.toLowerCase().startsWith("fr") ? "fr-FR" : "en-US";
}

/* ── The workspace ───────────────────────────────────────────────────── */

export function AssistantWorkspace({
  surface,
  userName,
  storageKey,
  submitAction,
  approveAction,
  quickActions,
  chipGroups,
  grounding,
  pagePath,
  showModeToggle,
  hero,
  headerExtra,
}: {
  surface: "org" | "saas";
  userName: string;
  storageKey: string;
  submitAction: (input: AssistantSubmitInput) => Promise<AssistantTurn>;
  /**
   * Decides a pending approval with the caller's authority. Present only
   * when the surface's user may approve (org: `ai.manage_agents`; SaaS:
   * super admin) — without it the approval box keeps its advisory text and
   * offers no button, exactly like the embedded panel.
   */
  approveAction?: (approvalId: string) => Promise<{ ok: boolean; message?: string }>;
  quickActions: QuickAction[];
  chipGroups: ChipGroup[];
  grounding: ReactNode;
  pagePath?: string;
  showModeToggle: boolean;
  hero: { eyebrow: string; title: string; subtitle: string };
  headerExtra?: ReactNode;
}) {
  const [instruction, setInstruction] = useState("");
  const { date: fmtDate } = useFormatting();
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [saved, setSaved] = useState<SavedConversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [pending, startTransition] = useTransition();
  // Real execution stages for the in-flight submission (null when idle):
  // written by the server at actual execution points, polled while pending.
  const [progress, setProgress] = useState<ExecutionProgressView | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<"preview" | "execute">("preview");
  // Feature-detected after mount: rendering this from `typeof window` during
  // SSR would make the mic's title differ between server and client HTML.
  const [speechSupported, setSpeechSupported] = useState<boolean | null>(null);
  // Explicit French/English dictation choice (Arena has no audio endpoint, so
  // dictation is the browser's own speech recognizer — its language must be
  // selectable rather than silently inherited from the OS locale).
  const [speechLang, setSpeechLang] = useState<SpeechLanguage>("fr-FR");
  const [micPermission, setMicPermission] = useState<"unknown" | "granted" | "denied" | "prompt">("unknown");
  const [previewAttachment, setPreviewAttachment] = useState<PendingAttachment | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const dragDepth = useRef(0);
  const stopRequested = useRef(false);
  useEffect(() => {
    setSpeechSupported(Boolean(speechRecognitionCtor()));
    const initialLang = defaultSpeechLanguage();
    setSpeechLang(initialLang);
    try {
      const stored = window.localStorage.getItem(`${storageKey}.voice`) as SpeechLanguage | null;
      if (stored === "fr-FR" || stored === "en-US") setSpeechLang(stored);
    } catch {
      /* storage unavailable */
    }
    const permissions = (navigator as Navigator & { permissions?: { query: (d: { name: string }) => Promise<{ state: string; onchange?: (() => void) | null }> } }).permissions;
    if (permissions?.query) {
      permissions
        .query({ name: "microphone" })
        .then((status) => {
          setMicPermission(
            status.state === "granted" || status.state === "denied" || status.state === "prompt"
              ? status.state
              : "unknown",
          );
          status.onchange = () => setMicPermission(
            status.state === "granted" || status.state === "denied" || status.state === "prompt"
              ? status.state
              : "unknown",
          );
        })
        .catch(() => undefined);
    }
  }, [storageKey]);
  const conversationState = useRef<unknown>(undefined);
  const requestId = useRef<string | null>(null);
  const lastText = useRef("");
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const baseTranscript = useRef("");
  const preSpeechText = useRef("");
  const heardSpeech = useRef(false);
  const stopSafety = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recentRef = useRef<HTMLDetailsElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /* ── Persistence (per surface, so contexts never mix in storage) ─── */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { saved?: SavedConversation[]; active?: SavedConversation };
        if (parsed.saved) setSaved(parsed.saved);
        if (parsed.active) {
          setTurns(parsed.active.turns ?? []);
          conversationState.current = parsed.active.conversation;
        }
      }
    } catch {
      // A corrupted cache must never block the assistant.
    }
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    const active: SavedConversation | null = turns.length
      ? {
          id: "active",
          title: turns[0]?.instruction.slice(0, 60) || "Conversation",
          updatedAt: Date.now(),
          turns,
          conversation: conversationState.current,
        }
      : null;
    try {
      window.localStorage.setItem(
        storageKey,
        serialiseWithinBudget({ saved: saved.slice(0, 20), active }),
      );
    } catch {
      // Storage full or blocked: the conversation still works in memory.
    }
  }, [turns, saved, loaded, storageKey]);

  useEffect(() => {
    // Scroll with the conversation — but never yank the welcome screen down.
    if (turns.length === 0) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns.length, pending]);

  /* ── Submit ──────────────────────────────────────────────────────── */
  const run = useCallback(
    (textOverride?: string, overrideMode?: "preview" | "execute", approvalId?: string) => {
      const text = (textOverride ?? instruction).trim();
      // Any non-empty message ("Hi", "OK", "?") and any attachment-only
      // message can be sent — length three was never a meaningful threshold.
      // Never send while a file is still being read: that would silently drop it.
      if ((!text && !attachments.length) || attachments.some((a) => a.status === "reading")) return;
      if (lastText.current !== text || !requestId.current) {
        requestId.current = crypto.randomUUID();
        lastText.current = text;
      }
      const id = requestId.current;
      stopRequested.current = false;
      const snapshot = attachments
        .filter((a) => a.status === "ready" && (a.dataUri || a.dataBase64))
        .map((a) => ({
          name: a.name,
          kind: a.kind,
          mime: a.mime,
          ...(a.sizeLabel ? { sizeLabel: a.sizeLabel } : {}),
          ...(a.dataUri ? { dataUri: a.dataUri } : {}),
          ...(a.dataBase64 ? { dataBase64: a.dataBase64 } : {}),
        }));
      startTransition(async () => {
        // Live execution progress: poll the real progress row for this
        // submission while the action runs — stages come from the server's
        // execution points, never from a client-side animation.
        setProgress({ status: "running", stage: "connecting" });
        const stopProgress = startExecutionProgressPoll(id, setProgress);
        // How long the conversation is BEFORE this message: a reply that
        // comes back no longer is one signal that the server really read the
        // files (the other is the instruction match inside the builder).
        const previousTurnCount =
          (conversationState.current as SerializedConversation | undefined)?.turns?.length ?? 0;
        let turn: AssistantTurn;
        try {
          turn = await submitAction({
            instruction: text,
            mode: overrideMode ?? mode,
            requestId: id,
            approvalId,
            pagePath,
            conversation: conversationState.current,
            attachments: snapshot.length ? snapshot : undefined,
          });
        } catch {
          // A send that never reached the server is a real error turn: the
          // honest bubble, the labelled chip, and — because `error` is set —
          // the composer keeps the text, the files and the request id, so
          // retrying resends the same message instead of losing it.
          turn = {
            instruction: text,
            reply: "",
            strategy: "rules",
            executed: [],
            error: "The request could not reach the assistant. Nothing was changed — try again.",
            errorKind: "transmission",
          };
        }
        // The submission settled (success or error): stop polling and clear
        // the live stage — the turn's own content (including its file links)
        // is now the source of truth.
        stopProgress();
        setProgress(null);
        if (stopRequested.current) {
          // Honest stop: server execution runs at its own boundaries; anything
          // already finished stays, the composer keeps the text and files for
          // an immediate retry with a FRESH requestId.
          stopRequested.current = false;
          requestId.current = null;
          setTurns((prev) => [
            ...prev,
            {
              instruction: text,
              reply: "",
              strategy: "rules",
              executed: [],
              error:
                "Stopped. The server may still finish the current operation before it reaches its next stop point — check your workspace before sending this again.",
              errorKind: "operation",
            },
          ]);
          return;
        }
        // The files this message carried become cards in the thread — with the
        // server's truthful note when it really read them, and without one
        // when it refused (nothing was extracted, so nothing is claimed). An
        // errored turn never annotates: its conversation is the input state.
        if (snapshot.length) {
          turn = {
            ...turn,
            attachments: buildTurnAttachmentCards(
              snapshot,
              turn.error ? null : (turn.conversation as SerializedConversation | undefined),
              text,
              previousTurnCount,
            ),
          };
        }
        conversationState.current = turn.conversation ?? conversationState.current;
        setTurns((prev) => [...prev, turn]);
        if (turn.error) {
          // Keep the text and the files: a retry must be able to resend the
          // same request (same id) after the user fixes or removes something.
          return;
        }
        setAttachments([]);
        if (!textOverride) setInstruction("");
        requestId.current = null;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [instruction, attachments, mode, submitAction, pagePath],
  );

  /**
   * Cooperative stop. Marks this submission's real progress row `cancelled`
   * so the server stops before its next operation, stops polling immediately,
   * and keeps the composer's text and files ready for a relaunch.
   */
  const stopRun = useCallback(() => {
    const id = requestId.current;
    stopRequested.current = true;
    setProgress({ status: "cancelled", stage: "cancelled", detail: "Stopping…" });
    if (id) {
      fetch(`/api/ai/cancel/${id}`, { method: "POST", cache: "no-store" }).catch(() => undefined);
    }
  }, []);

  /** Relaunch the last failed/stopped instruction with the exact same files. */
  const retryLast = useCallback(() => {
    const last = turns.at(-1);
    if (!last || pending) return;
    setInstruction(last.instruction);
    requestId.current = null;
    lastText.current = "";
    run(last.instruction);
  }, [turns, pending, run]);

  /**
   * "Approve and run for real": decide FIRST (server-side, authority
   * checked), then re-run the very same instruction in execute mode with the
   * approval id — the engine's claim step consumes it. A refusal becomes an
   * honest error turn on the thread; a dropped connection keeps the same
   * contract as any other send.
   */
  const approveVia = useCallback(
    (approvalId: string, instruction: string) => {
      if (!approveAction) return;
      startTransition(async () => {
        let decision: { ok: boolean; message?: string };
        try {
          decision = await approveAction(approvalId);
        } catch {
          decision = {
            ok: false,
            message: "The approval could not reach the server. Nothing was changed — try again.",
          };
        }
        if (!decision.ok) {
          setTurns((prev) => [
            ...prev,
            {
              instruction,
              reply: "",
              strategy: "rules",
              executed: [],
              error: decision.message ?? "The approval was refused. Nothing was executed.",
            },
          ]);
          return;
        }
        run(instruction, "execute", approvalId);
      });
    },
    [approveAction, run],
  );

  /* ── Voice input (Web Speech API, feature-detected) ──────────────── */
  const toggleListening = useCallback(() => {
    const Ctor = speechRecognitionCtor();
    if (!Ctor) {
      // Safari has provided (prefixed) speech recognition since iOS 14.5 and
      // macOS Safari 14.1; on an iPhone this branch means an app's built-in
      // browser or a home-screen shortcut, so say where it does work.
      setVoiceNote(
        "Speech input is not available in this browser. On iPhone or iPad, open this page in Safari (iOS 14.5 or later): apps' built-in browsers and home-screen shortcuts may not provide it. On a computer, Chrome, Edge and Safari do. Your text is safe: type or paste instead.",
      );
      return;
    }
    if (micPermission === "denied") {
      setVoiceNote(
        "Microphone access is blocked for this site. Allow it in your browser's address bar or site settings, then press the microphone again. You can still type or paste your instruction.",
      );
      return;
    }
    if (listening) {
      // Second click stops immediately. The safety net below guarantees the
      // "Listening…" state ends even if the browser never fires onend.
      recognition.current?.stop();
      return;
    }
    setVoiceNote(null);
    heardSpeech.current = false;
    preSpeechText.current = textareaRef.current?.value ?? "";
    baseTranscript.current = textareaRef.current?.value ? `${textareaRef.current.value.trim()} ` : "";
    const rec = new Ctor();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let interim = "";
      let final = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript ?? "";
        if (result.isFinal) final += piece;
        else interim += piece;
      }
      if (final) baseTranscript.current += `${final.trim()} `;
      if (final || interim.trim()) heardSpeech.current = true;
      setInstruction(`${baseTranscript.current}${interim}`);
    };
    rec.onend = () => {
      setListening(false);
      if (!heardSpeech.current) {
        setVoiceNote("No speech was detected. Check that your microphone is connected, then press the microphone to try again.");
      }
    };
    rec.onerror = (event) => {
      setListening(false);
      const cause = event?.error ?? "";
      if (cause === "not-allowed") {
        setVoiceNote(
          "Microphone access was blocked. Allow the microphone for this site (the icon in the address bar, or Settings → Privacy → Microphone), then press the microphone again.",
        );
      } else if (cause === "service-not-allowed") {
        // Not the microphone permission: the browser's recognition service
        // refused. Safari's recognizer is Siri's engine — with Siri or
        // Dictation turned off it fails here even when the mic is allowed, so
        // "allow the microphone" would send the teacher to the wrong setting.
        setVoiceNote(
          "The browser's speech recognition service is turned off or not allowed here. On iPhone, iPad or Mac, turn on Siri and Dictation in Settings, then press the microphone again. Your text is safe.",
        );
      } else if (cause === "no-speech") {
        setVoiceNote("No speech was detected. Check your microphone and press the microphone to try again.");
      } else if (cause === "audio-capture") {
        setVoiceNote("No microphone was found. Connect one (or select it in your browser's input settings) and try again.");
      } else if (cause === "network") {
        setVoiceNote("The browser's speech service reported a network problem — nothing was transcribed. Try again when the connection is back.");
      } else if (cause === "aborted") {
        // Cancelled on purpose: no alarming message.
        setVoiceNote("Listening cancelled — nothing new was added.");
      } else {
        setVoiceNote(`Listening stopped (${cause || "the browser microphone did not respond"}). Edit the transcript or try again.`);
      }
    };
    recognition.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch (error) {
      // start() can throw synchronously (permission state, double-start):
      // never leave the interface stuck on "Listening…".
      setListening(false);
      setVoiceNote(
        `Listening could not start (${error instanceof Error ? error.message : "the browser refused"}). Press the microphone to try again.`,
      );
    }
  }, [listening, speechLang, micPermission]);

  const cancelListening = useCallback(() => {
    heardSpeech.current = true; // no "no speech" note — this is deliberate
    try {
      recognition.current?.abort?.() ?? recognition.current?.stop();
    } catch {
      // A dead instance must not block the UI reset below.
    }
    setListening(false);
    // Restore exactly what was typed before this listening session began.
    setInstruction(preSpeechText.current);
    setVoiceNote("Listening cancelled — the dictation was discarded.");
  }, []);

  // Everything below ends the "Listening…" state. onend normally does it; the
  // timer covers browsers that swallow the end event; unmount cleans up.
  useEffect(() => {
    if (!listening) return;
    const t = window.setTimeout(() => {
      try {
        recognition.current?.abort?.() ?? recognition.current?.stop();
      } catch {
        // ignore — force the UI back regardless
      }
      setListening(false);
      setVoiceNote("Listening stopped (the browser kept the session open with no result). Press the microphone to try again.");
    }, 90_000);
    stopSafety.current = t;
    return () => window.clearTimeout(t);
  }, [listening]);

  useEffect(
    () => () => {
      try {
        recognition.current?.abort?.() ?? recognition.current?.stop();
      } catch {
        // unmount must never throw
      }
    },
    [],
  );

  /* ── Voice output (browser speech synthesis) ─────────────────────── */
  const speak = useCallback((text: string, index: number) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setVoiceNote("This browser cannot read replies aloud.");
      return;
    }
    if (speakingIndex === index) {
      window.speechSynthesis.cancel();
      setSpeakingIndex(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 4000));
    utterance.lang = speechLang;
    utterance.onend = () => setSpeakingIndex(null);
    window.speechSynthesis.speak(utterance);
    setSpeakingIndex(index);
  }, [speakingIndex, speechLang]);

  /* ── Attachments: real files, honest limits ──────────────────────── */
  const attachmentsRef = useRef<PendingAttachment[]>([]);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);

  const ingestFiles = useCallback((incoming: File[]) => {
    if (!incoming.length) return;
    const { accepted, rejected } = classifyFiles(incoming, attachmentsRef.current.length);
    if (rejected.length) {
      setAttachmentNotice(
        rejected.map((r) => `«${r.name}»: ${r.reason}`).join(" · "),
      );
    }
    const placeholders: PendingAttachment[] = accepted.map(({ file, kind }) => ({
      id: crypto.randomUUID(),
      name: file.name,
      kind,
      mime: file.type,
      sizeLabel: formatFileSize(file.size),
      status: "reading",
    }));
    if (!placeholders.length) return;
    attachmentsRef.current = [...attachmentsRef.current, ...placeholders].slice(0, MAX_ATTACHMENTS);
    setAttachments(attachmentsRef.current);

    accepted.forEach(({ file, kind }, index) => {
      const id = placeholders[index].id;
      const work: Promise<Partial<PendingAttachment>> =
        kind === "image"
          ? downscaleImageToBudget(file).then((dataUri) => {
              const sentMime = /^data:([^;,]+)[;,]/.exec(dataUri)?.[1] ?? "image/jpeg";
              return { dataUri, mime: sentMime, sizeLabel: base64SizeLabel(dataUri.slice(dataUri.indexOf(",") + 1)) };
            })
          : readFileAsBase64(file).then((dataBase64) => ({
              dataBase64,
              preview: textPreviewOf(file.name, dataBase64),
            }));
      work
        .then((patch) => {
          setAttachments((prev) =>
            prev.map((a) => (a.id === id ? { ...a, ...patch, status: "ready" as const } : a)),
          );
        })
        .catch((error: unknown) => {
          const reason = error instanceof Error ? error.message : "could not be read";
          setAttachments((prev) =>
            prev.map((a) => (a.id === id ? { ...a, status: "error" as const, error: reason } : a)),
          );
        });
    });
  }, []);

  const addImages = useCallback(
    (files: FileList | null) => ingestFiles(Array.from(files ?? [])),
    [ingestFiles],
  );
  const addDocuments = useCallback(
    (files: FileList | null) => ingestFiles(Array.from(files ?? [])),
    [ingestFiles],
  );

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      dragDepth.current = 0;
      setDragOver(false);
      ingestFiles(Array.from(event.dataTransfer?.files ?? []));
    },
    [ingestFiles],
  );

  const handleDragEnter = useCallback((event: React.DragEvent) => {
    if (!Array.from(event.dataTransfer?.types ?? []).includes("Files")) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragOver(false);
  }, []);

  const startNew = () => {
    if (turns.length) {
      setSaved((prev) =>
        [
          {
            id: crypto.randomUUID(),
            title: turns[0]?.instruction.slice(0, 60) || "Conversation",
            updatedAt: Date.now(),
            turns,
            conversation: conversationState.current,
          },
          ...prev,
        ].slice(0, 20),
      );
    }
    setTurns([]);
    setAttachments([]);
    conversationState.current = undefined;
    lastText.current = "";
    requestId.current = null;
    try {
      window.localStorage.setItem(storageKey, serialiseWithinBudget({ saved, active: null }));
    } catch {
      /* ignore */
    }
  };

  const restoreConversation = (item: SavedConversation) => {
    setTurns(item.turns ?? []);
    conversationState.current = item.conversation;
    recentRef.current?.removeAttribute("open");
  };

  // Computed after mount: a server-rendered "Good evening" would hydrate into
  // the browser's own time-of-day greeting and trip a mismatch warning.
  const [greeting, setGreeting] = useState("Welcome");
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
  }, []);
  const canSend =
    (instruction.trim().length > 0 || attachments.length > 0) &&
    !attachments.some((a) => a.status === "reading") &&
    !pending;

  return (
    <div
      className="relative min-h-[calc(100vh-4.5rem)]"
      onDragEnter={handleDragEnter}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer?.types ?? []).includes("Files")) e.preventDefault();
      }}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragOver && (
        <div
          data-testid="ai-drop-overlay"
          className="pointer-events-none absolute inset-4 z-40 flex items-center justify-center rounded-3xl border-2 border-dashed border-emerald-600 bg-white/90 text-center shadow-2xl backdrop-blur"
        >
          <div className="px-6">
            <p className="font-serif text-xl text-evergreen-950">Drop your files here</p>
            <p className="mt-1 text-sm text-evergreen-800/80">
              PDF, Word, Excel, PowerPoint, images or text · up to {MAX_ATTACHMENTS} files (2 MB per document)
            </p>
          </div>
        </div>
      )}
      {/* Soft aurora backdrop — CSS only, no images. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 right-[-10%] h-[32rem] w-[32rem] rounded-full bg-gradient-to-br from-emerald-200/50 via-amber-100/40 to-sky-200/40 blur-3xl" />
        <div className="absolute bottom-[-15%] left-[-10%] h-[28rem] w-[28rem] rounded-full bg-gradient-to-tr from-amber-200/40 via-rose-100/30 to-emerald-100/40 blur-3xl" />
      </div>

      <div className="relative mx-auto flex h-[calc(100vh-4.5rem)] max-w-5xl flex-col px-4 sm:px-6">
        {/* ── Header row ─────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800/70">{hero.eyebrow}</p>
            <h1 className="font-serif text-2xl text-evergreen-950 sm:text-3xl">
              {surface === "saas" ? "Assistant" : "AI Assistant"}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {headerExtra}
            {saved.length > 0 && (
              <details ref={recentRef} className="relative">
                <summary className={buttonClass("ghost", "cursor-pointer list-none text-sm")}>Recent</summary>
                <Card className="absolute right-0 z-20 mt-2 max-h-80 w-72 max-w-[85vw] overflow-auto p-2 shadow-xl">
                  {saved.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => restoreConversation(item)}
                      className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50"
                    >
                      <span className="block truncate font-medium text-evergreen-900">{item.title}</span>
                      <span className="text-xs text-evergreen-700/70">{fmtDate(new Date(item.updatedAt))}</span>
                    </button>
                  ))}
                </Card>
              </details>
            )}
            <Button variant="outline" onClick={startNew} disabled={pending}>
              New conversation
            </Button>
          </div>
        </div>

        {/* ── Grounding strip (server-rendered truth) ───────────── */}
        {grounding}

        {/* ── Conversation / welcome ────────────────────────────── */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto pb-4">
          {turns.length === 0 ? (
            <Welcome
              greeting={greeting}
              userName={userName}
              hero={hero}
              chipGroups={chipGroups}
              quickActions={quickActions}
              onPick={(text) => {
                setInstruction(text);
                run(text);
              }}
            />
          ) : (
            <div className="space-y-5 py-2">
              {turns.map((turn, index) => (
                <AssistantTurnCard
                  key={index}
                  turn={turn}
                  index={index}
                  speaking={speakingIndex === index}
                  onSpeak={() => speak(turn.reply, index)}
                  onApprove={
                    approveAction
                      ? (approvalId) => approveVia(approvalId, turn.instruction)
                      : undefined
                  }
                  onRetry={turn.error ? retryLast : undefined}
                />
              ))}
              {pending && (
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white">E</div>
                  <div className="rounded-2xl rounded-bl-md bg-white/80 px-4 py-3 shadow-sm">
                    <span className="inline-flex items-center gap-2 text-sm text-evergreen-900/80">
                      <span className="inline-flex gap-1">
                        <Dot /> <Dot delay={150} /> <Dot delay={300} />
                      </span>
                      {/* Real stage from the server's execution points. */}
                      <span>
                        {stageLine(progress)}
                        {progress?.executionId ? ` · Exec ${String(progress.executionId).slice(0, 8)}` : ""}
                      </span>
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Composer ──────────────────────────────────────────── */}
        <div className="sticky bottom-0 pb-4">
          {attachmentNotice && (
            <div className="mb-2 rounded-xl border border-rose-300/60 bg-rose-50 px-4 py-2 text-sm text-rose-900">
              <span data-testid="ai-attachment-notice">{attachmentNotice}</span>
              <button type="button" className="ml-2 font-semibold underline" onClick={() => setAttachmentNotice(null)}>
                Dismiss
              </button>
            </div>
          )}

          {voiceNote && (
            <div className="mb-2 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-2 text-sm text-amber-900">
              {voiceNote}
              <button type="button" className="ml-2 font-semibold underline" onClick={() => setVoiceNote(null)}>
                Dismiss
              </button>
            </div>
          )}

          {listening && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-rose-300/60 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-800">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
              Listening — speak now ({speechLang === "fr-FR" ? "Français" : "English"}, browser speech recognition). Your words appear in the composer and stay editable.
            </div>
          )}

          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((a) => (
                <div
                  key={a.id}
                  className={`relative flex items-center gap-2 overflow-hidden rounded-xl border px-3 py-1.5 text-sm shadow-sm ${
                    a.status === "error"
                      ? "border-rose-300 bg-rose-50 text-rose-800"
                      : "border-emerald-200 bg-white/90 text-evergreen-900"
                  }`}
                >
                  {a.status === "reading" && (
                    <span
                      aria-hidden
                      data-testid="ai-file-progress"
                      className="absolute inset-x-0 bottom-0 h-0.5 animate-pulse bg-emerald-600"
                    />
                  )}
                  {a.kind === "image" && a.dataUri ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.dataUri} alt="" className="h-8 w-8 rounded-lg object-cover" />
                  ) : (
                    <span aria-hidden className="text-evergreen-700">{a.kind === "image" ? <ImageGlyph /> : <DocGlyph />}</span>
                  )}
                  <span className="max-w-[10rem] truncate">{a.name}</span>
                  <span className="text-xs text-evergreen-700/70">
                    {a.status === "reading" ? "Reading…" : a.error ?? a.sizeLabel}
                  </span>
                  {a.status === "ready" && (
                    <button
                      type="button"
                      onClick={() => setPreviewAttachment(a)}
                      title={`Preview ${a.name}`}
                      className="text-xs font-semibold text-emerald-800 underline-offset-2 hover:underline"
                    >
                      Preview
                    </button>
                  )}
                  <button type="button" onClick={() => removeAttachment(a.id)} aria-label={`Remove ${a.name}`} className="text-evergreen-700/60 hover:text-rose-600">
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-evergreen-900/10 bg-white/90 p-2 shadow-[0_8px_30px_rgba(11,47,38,0.10)] backdrop-blur">
            <textarea
              ref={textareaRef}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run();
              }}
              rows={2}
              placeholder={
                listening
                  ? "Listening… speak now (the transcript is editable)"
                  : surface === "saas"
                    ? "Ask about institutions, subscriptions, plans, usage or issues…"
                    : "Write an instruction, attach files or drop them here…"
              }
              className="w-full resize-none border-0 bg-transparent px-3 py-2 text-[15px] text-evergreen-950 outline-none placeholder:text-evergreen-700/50"
            />
            <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  addImages(e.target.files);
                  e.target.value = "";
                }}
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain"
                multiple
                hidden
                onChange={(e) => {
                  addDocuments(e.target.files);
                  e.target.value = "";
                }}
              />
              <ComposerButton
                onClick={toggleListening}
                active={listening}
                title={
                  speechSupported === false
                    ? "Speech input is not available in this browser"
                    : micPermission === "denied"
                      ? "Microphone blocked — allow it in your browser settings"
                      : listening
                        ? "Stop listening (keeps the transcript)"
                        : `Speak in ${speechLang === "fr-FR" ? "French" : "English"} (browser speech recognition)`
                }
              >
                <MicGlyph pulsing={listening} />
              </ComposerButton>
              {/* Explicit French/English dictation choice: the browser's
                  recognizer is language-bound, and this deployment cannot
                  guess the language from the operating system alone. */}
              <div
                role="group"
                aria-label="Dictation language"
                title="Dictation language (French / English)"
                className="flex rounded-full bg-evergreen-900/5 p-0.5 text-xs font-medium"
              >
                {(["fr-FR", "en-US"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      setSpeechLang(lang);
                      try {
                        window.localStorage.setItem(`${storageKey}.voice`, lang);
                      } catch {
                        /* storage unavailable */
                      }
                    }}
                    aria-pressed={speechLang === lang}
                    title={lang === "fr-FR" ? "Dictation in French" : "Dictation in English"}
                    className={`rounded-full px-2 py-1 transition ${speechLang === lang ? "bg-white text-evergreen-900 shadow" : "text-evergreen-700"}`}
                  >
                    {lang === "fr-FR" ? "FR" : "EN"}
                  </button>
                ))}
              </div>
              {listening && (
                <>
                  <button
                    type="button"
                    onClick={toggleListening}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/40 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                    title="Stop listening and keep what was said"
                  >
                    Stop &amp; keep
                  </button>
                  <button
                    type="button"
                    onClick={cancelListening}
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                    title="Cancel listening and discard the dictation"
                  >
                    Cancel
                  </button>
                </>
              )}
              <ComposerButton
                onClick={() => fileInputRef.current?.click()}
                title="Attach an image (sent to the model as vision input)"
              >
                <ImageGlyph />
              </ComposerButton>
              <ComposerButton
                onClick={() => docInputRef.current?.click()}
                title="Attach a document (PDF, DOCX, XLSX, PPTX, TXT — read server-side)"
              >
                <DocGlyph />
              </ComposerButton>

              <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                {pending && (
                  <button
                    type="button"
                    onClick={stopRun}
                    data-testid="ai-stop-button"
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-800 transition hover:bg-rose-100"
                    title="Stop before the next operation runs"
                  >
                    Stop
                  </button>
                )}
                {showModeToggle ? (
                  <div className="flex rounded-full bg-evergreen-900/5 p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setMode("preview")}
                      className={`rounded-full px-3 py-1.5 transition ${mode === "preview" ? "bg-white text-evergreen-900 shadow" : "text-evergreen-700"}`}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("execute")}
                      className={`rounded-full px-3 py-1.5 transition ${mode === "execute" ? "bg-emerald-700 text-white shadow" : "text-evergreen-700"}`}
                    >
                      Run for real
                    </button>
                  </div>
                ) : (
                  <Badge tone="gray">Read-only platform view</Badge>
                )}
                <button
                  type="button"
                  onClick={() => run()}
                  disabled={!canSend}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-900 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition enabled:hover:from-emerald-800 enabled:hover:to-emerald-950 disabled:opacity-40"
                >
                  {pending
                    ? progress?.stage && progress.stage !== "connecting"
                      ? stageLabel(progress.stage)
                      : "Working…"
                    : "Send"}
                  <SendGlyph />
                </button>
              </div>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-evergreen-700/60">
            Enter inserts a line · ⌘/Ctrl + Enter sends · drag &amp; drop files · replies can be read aloud · voice and files stay in your browser
          </p>
        </div>
      </div>

      {/* Honest local preview of the file about to be sent. */}
      {previewAttachment && (
        <div
          role="dialog"
          aria-label={`Preview ${previewAttachment.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/60 p-4"
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl border border-evergreen-900/10 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-evergreen-950">{previewAttachment.name}</p>
                <p className="text-xs text-evergreen-700/70">
                  {previewAttachment.sizeLabel} · {previewAttachment.kind === "image" ? "image" : "document"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="rounded-full border border-evergreen-900/10 px-3 py-1 text-sm text-evergreen-800 hover:bg-evergreen-50"
              >
                Close
              </button>
            </div>
            {previewAttachment.kind === "image" && previewAttachment.dataUri ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewAttachment.dataUri}
                alt={previewAttachment.name}
                className="mx-auto max-h-[65vh] max-w-full rounded-xl object-contain"
              />
            ) : previewAttachment.preview ? (
              <pre className="whitespace-pre-wrap break-words rounded-xl bg-evergreen-50 p-4 font-mono text-xs leading-relaxed text-evergreen-900">
                {previewAttachment.preview}
              </pre>
            ) : (
              <p className="rounded-xl bg-evergreen-50 p-4 text-sm text-evergreen-800">
                Ready to send. This format is parsed on the server — the assistant will read its content and report what it found.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Welcome ─────────────────────────────────────────────────────────── */

function Welcome({
  greeting,
  userName,
  hero,
  chipGroups,
  quickActions,
  onPick,
}: {
  greeting: string;
  userName: string;
  hero: { eyebrow: string; title: string; subtitle: string };
  chipGroups: ChipGroup[];
  quickActions: QuickAction[];
  onPick: (instruction: string) => void;
}) {
  return (
    <div className="flex flex-col items-center pt-6 text-center">
      <div className="mb-4 h-20 w-20 rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-emerald-950 p-[3px] shadow-xl">
        <div className="flex h-full w-full items-center justify-center rounded-[1.15rem] bg-white/95">
          <span className="font-serif text-3xl font-bold text-emerald-800">E</span>
        </div>
      </div>
      <p className="text-sm font-medium text-emerald-800/80">
        {greeting}, {userName}
      </p>
      <h2 className="mt-1 max-w-2xl font-serif text-2xl leading-snug text-evergreen-950 sm:text-3xl">
        {hero.title.split(" ").slice(0, -1).join(" ")}{" "}
        <span className="bg-gradient-to-r from-emerald-700 to-amber-600 bg-clip-text text-transparent">
          {hero.title.split(" ").slice(-1)}
        </span>
      </h2>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-evergreen-800/80">{hero.subtitle}</p>

      {chipGroups.map((group) => (
        <div key={group.label} className="mt-6 w-full">
          <p className="mb-2 text-left text-xs font-semibold uppercase tracking-[0.14em] text-emerald-800/60">{group.label}</p>
          <div className="flex flex-wrap gap-2">
            {group.chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => onPick(chip.instruction)}
                className="rounded-full border border-evergreen-900/10 bg-white/80 px-4 py-2 text-sm text-evergreen-900 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-600/40 hover:shadow-md"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      ))}

      {quickActions.length > 0 && (
        <div className="mt-8 w-full">
          <p className="mb-2 text-left text-xs font-semibold uppercase tracking-[0.14em] text-emerald-800/60">Start a task</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {quickActions.map((action) => (
              <button
                key={action.title}
                type="button"
                onClick={() => onPick(action.instruction)}
                className="group rounded-2xl border border-evergreen-900/10 bg-white/85 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-600/40 hover:shadow-lg"
              >
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-950 text-white shadow-sm">
                  {action.icon}
                </div>
                <p className="font-semibold text-evergreen-950">{action.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-evergreen-800/75">{action.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Composer building blocks ───────────────────────────────────────── */

function ComposerButton({
  children,
  onClick,
  title,
  active,
}: {
  children: ReactNode;
  onClick: () => void;
  title: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
        active
          ? "border-rose-300 bg-rose-50 text-rose-600"
          : "border-evergreen-900/10 bg-white text-evergreen-800 hover:border-emerald-600/40 hover:text-emerald-800"
      }`}
    >
      {children}
    </button>
  );
}

function Dot({ delay = 0 }: { delay?: number }) {
  return (
    <span
      className="inline-block h-2 w-2 animate-bounce rounded-full bg-emerald-700/70"
      style={{ animationDelay: `${delay}ms` }}
    />
  );
}

/* ── Small inline glyphs (no icon library) ──────────────────────────── */

function MicGlyph({ pulsing }: { pulsing?: boolean }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={pulsing ? "animate-pulse" : ""}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function ImageGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M3 17l5-5 4 4 3-3 6 6" />
    </svg>
  );
}

function DocGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </svg>
  );
}

function SendGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M4 12h14M12 5l7 7-7 7" />
    </svg>
  );
}

export { SendGlyph };
