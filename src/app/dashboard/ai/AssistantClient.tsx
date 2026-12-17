"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { ReactElement, ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Badge, Button, Card } from "@/components/ui";
import { runAssistant, type AssistantTurn } from "./actions";
import type { SerializedConversation } from "@/lib/ai/conversation";

/**
 * The assistant conversation — premium workspace UI.
 *
 * Everything rendered here comes from a real tool result. There is no simulated
 * typing, no invented "thinking" text and no placeholder success: if a tool did
 * not run, the transcript says so, and a sanitised error is shown instead of a
 * cheerful confirmation.
 *
 * The composer is a preview by default. "Run for real" is a separate, explicit
 * action, because an instruction like "publish the exam" must not be one Enter
 * key away from going live.
 *
 * Conversations persist in the browser (localStorage) and travel through the
 * pipeline as explicit state — transcript, open clarification, language — so
 * consecutive messages are one conversation and a NEW conversation can never
 * inherit another one's details. No server schema is involved.
 */

/* ── Icons (inline, one coherent stroke set) ───────────────────────────── */

function IconBase({ children, className = "h-5 w-5" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}
const IconExams = (p: { className?: string }) => (
  <IconBase {...p}><path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h6" /></IconBase>
);
const IconQuiz = (p: { className?: string }) => (
  <IconBase {...p}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.3c-.8.4-1.4 1-1.4 1.9v.3" /><path d="M12 17h.01" /></IconBase>
);
const IconTrophy = (p: { className?: string }) => (
  <IconBase {...p}><path d="M8 4h8v5a4 4 0 1 1-8 0V4z" /><path d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4" /><path d="M12 13v3M9 20h6M10 17h4l.5 3h-5z" /></IconBase>
);
const IconSpark = (p: { className?: string }) => (
  <IconBase {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" /><path d="M19 15l.9 2.6L22.5 18.5l-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9L19 15z" /></IconBase>
);
const IconClipboard = (p: { className?: string }) => (
  <IconBase {...p}><rect x="6" y="4" width="12" height="17" rx="2" /><path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" /><path d="M9 10h6M9 14h6M9 18h3" /></IconBase>
);
const IconChart = (p: { className?: string }) => (
  <IconBase {...p}><path d="M4 20V4M4 20h16" /><path d="M8 16v-5M12 16V8M16 16v-3" /></IconBase>
);
const IconSearch = (p: { className?: string }) => (
  <IconBase {...p}><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.3-4.3" /></IconBase>
);
const IconCog = (p: { className?: string }) => (
  <IconBase {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8" /></IconBase>
);
const IconSend = (p: { className?: string }) => (
  <IconBase {...p}><path d="M4 12l16-8-6 16-2.5-6.5L4 12z" /></IconBase>
);
const IconPlay = (p: { className?: string }) => (
  <IconBase {...p}><path d="M7 5l12 7-12 7V5z" /></IconBase>
);
const IconPlus = (p: { className?: string }) => (
  <IconBase {...p}><path d="M12 5v14M5 12h14" /></IconBase>
);
const IconTrash = (p: { className?: string }) => (
  <IconBase className={p.className ?? "h-3.5 w-3.5"}><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" /></IconBase>
);
const IconSparkMark = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2L12 19.5l-2.2-6.3L3.5 11l6.3-2.2L12 2.5z" />
  </svg>
);

/* ── Quick actions: real supported capabilities only ───────────────────── */

type QuickRight = "exams" | "quizzes" | "competitions" | "questions" | "assessments" | "reports" | "students" | "dashboard";

export interface QuickRights {
  exams: boolean;
  quizzes: boolean;
  competitions: boolean;
  questions: boolean;
  assessments: boolean;
  reports: boolean;
  students: boolean;
  dashboard: boolean;
}

const QUICK_ACTIONS: {
  right: QuickRight;
  title: string;
  description: string;
  instruction: string;
  icon: (p: { className?: string }) => ReactElement;
}[] = [
  {
    right: "exams",
    title: "Create an Examination",
    description: "Draft an examination with duration, sections and questions — saved as a draft.",
    instruction: "Create a draft examination.",
    icon: IconExams,
  },
  {
    right: "quizzes",
    title: "Create a Quiz",
    description: "Build a quiz for a class from the question bank.",
    instruction: "Create a quiz for the class.",
    icon: IconQuiz,
  },
  {
    right: "competitions",
    title: "Create a Competition",
    description: "Set up a competition with phases and generated questions.",
    instruction: "Create a competition.",
    icon: IconTrophy,
  },
  {
    right: "questions",
    title: "Generate Questions",
    description: "Author or generate questions for the question bank.",
    instruction: "Generate questions for the question bank.",
    icon: IconSpark,
  },
  {
    right: "assessments",
    title: "Create an Assignment",
    description: "Homework, class tests and assessments, with a deadline when needed.",
    instruction: "Create a homework for the class.",
    icon: IconClipboard,
  },
  {
    right: "reports",
    title: "Analyse Student Results",
    description: "Class performance, question quality and grade previews on real data.",
    instruction: "Analyse how the class did on the most recent examination.",
    icon: IconChart,
  },
  {
    right: "students",
    title: "Find Students or Classes",
    description: "Look up students, classes and teachers in this school.",
    instruction: "Show me my classes and how many students are in each.",
    icon: IconSearch,
  },
  {
    right: "dashboard",
    title: "Manage Educational Activities",
    description: "Run a school health check across classes, staff and examinations.",
    instruction: "Run a school health check.",
    icon: IconCog,
  },
];

const EXAMPLES = [
  "Create a Grade 9 MYP Mathematics examination on algebraic expressions, linear equations and sequences, 90 minutes, 2 sections, 100 marks",
  "Show me my workspace context",
  "List my most recent examinations",
  "Generate a hard question on trigonometry",
];

function outcomeTone(code?: string): "green" | "amber" | "red" | "gray" {
  if (!code) return "green";
  if (code === "approval_required") return "amber";
  if (code === "permission_denied" || code === "unauthenticated") return "red";
  return "gray";
}

/* ── Conversation persistence (browser-side; no server schema) ────────── */

interface SavedConversation {
  id: string;
  title: string;
  updatedAt: number;
  turns: AssistantTurn[];
}

const STORAGE_KEY = "evalora.assistant.conversations.v2";

function loadSavedConversations(): SavedConversation[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedConversation[];
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveConversations(items: SavedConversation[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    /* storage full or unavailable — the conversation continues in memory */
  }
}

/* ── Main component ───────────────────────────────────────────────────── */

export function AssistantClient({
  canApproveSensitive,
  modelConfigured,
  providerLabel,
  userName,
  quickRights,
  embedded = false,
}: {
  canApproveSensitive: boolean;
  modelConfigured: boolean;
  providerLabel: string;
  /** For the welcome greeting. */
  userName?: string;
  /** Which quick actions this user may actually run. */
  quickRights?: QuickRights;
  /**
   * Compact layout for a panel on another workspace page. Same component, same
   * server action, same rules — a context panel that called a different code
   * path would be a second assistant that happens to agree today.
   */
  embedded?: boolean;
}) {
  const [instruction, setInstruction] = useState("");
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [saved, setSaved] = useState<SavedConversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pending, startTransition] = useTransition();

  // One id per submitted instruction, held until that instruction succeeds.
  // A retry after a dropped response therefore carries the SAME id, and the
  // engine returns the first result instead of creating a second examination or
  // question batch. Changing the text starts a new request.
  const requestId = useRef<string | null>(null);
  const lastText = useRef<string>("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // The page the teacher is on. Sent so "make this harder" has a referent; the
  // server resolves the ids itself and the value grants no access on its own.
  const pathname = usePathname();

  // Restore saved conversations once on mount (client-only storage).
  useEffect(() => {
    setSaved(loadSavedConversations());
    setLoaded(true);
  }, []);

  // Persist the active thread into the saved list whenever it changes.
  useEffect(() => {
    if (!loaded || embedded || turns.length === 0) return;
    const current = turns[0];
    const entry: SavedConversation = {
      id: current.conversation.id,
      title: current.conversation.title || "Conversation",
      updatedAt: Date.now(),
      turns: turns.slice(0, 60),
    };
    setSaved((existing) => {
      const next = [entry, ...existing.filter((c) => c.id !== entry.id)].slice(0, 20);
      saveConversations(next);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns, loaded]);

  // Keep the newest exchange in view.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, pending]);

  const firstName = (userName ?? "").trim().split(/\s+/)[0] || "there";
  const activeId = turns[0]?.conversation.id ?? null;
  const latestConversation: SerializedConversation | undefined = turns[0]?.conversation;

  const submit = (mode: "preview" | "execute", textOverride?: string) => {
    const text = (textOverride ?? instruction).trim();
    if (text.length < 3 || pending) return;
    if (lastText.current !== text || !requestId.current) {
      requestId.current = crypto.randomUUID();
      lastText.current = text;
    }
    const id = requestId.current;
    startTransition(async () => {
      const turn = await runAssistant({
        instruction: text,
        mode,
        requestId: id,
        pagePath: pathname,
        // Continuity: the transcript, the open clarification and its collected
        // arguments, and the conversation language. A new conversation sends
        // nothing and starts clean.
        conversation: latestConversation,
      });
      setTurns((current) => [turn, ...current]);
      if (!turn.error) {
        // The turn produced a real reply (an answer, a question or a result):
        // the composer clears for the next message. On error the text stays so
        // a retry reuses the same request id.
        setInstruction("");
        requestId.current = null;
        lastText.current = "";
      }
    });
  };

  const startNewConversation = () => {
    setTurns([]);
    setInstruction("");
    requestId.current = null;
    lastText.current = "";
  };

  const reopenConversation = (entry: SavedConversation) => {
    setTurns(entry.turns);
    setInstruction("");
    requestId.current = null;
    lastText.current = "";
  };

  const deleteConversation = (id: string) => {
    setSaved((existing) => {
      const next = existing.filter((c) => c.id !== id);
      saveConversations(next);
      return next;
    });
    if (activeId === id) startNewConversation();
  };

  /* ── Embedded (panel on another page): unchanged behaviour ─────────── */

  if (embedded) {
    return (
      <div className="space-y-4">
        <div>
          <label htmlFor="ai-instruction-embedded" className="block text-sm font-medium text-evergreen-900">
            Ask the assistant about this page
          </label>
          <textarea
            id="ai-instruction-embedded"
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") submit("preview");
            }}
            rows={3}
            maxLength={4000}
            placeholder="e.g. Which students in this class are missing an enrollment? Draft a note to the guardians."
            className="mt-2 w-full resize-y rounded-xl border border-evergreen-900/25 bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-evergreen-700"
            disabled={pending}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => submit("preview")} disabled={pending || instruction.trim().length < 3}>
              {pending ? "Working…" : "Preview"}
            </Button>
            <Button
              type="button"
              onClick={() => submit("execute")}
              disabled={pending || instruction.trim().length < 3}
              className="bg-gold-600 text-evergreen-950 hover:bg-gold-500"
            >
              Run for real
            </Button>
            <span className="text-[11px] text-ink-soft">
              Nothing is created or changed by “Preview”.
            </span>
          </div>
        </div>
        {turns.map((turn, index) => (
          <EmbeddedTurn key={`${turn.instruction}-${index}`} turn={turn} canApproveSensitive={canApproveSensitive} />
        ))}
      </div>
    );
  }

  const availableActions = QUICK_ACTIONS.filter((action) => !quickRights || quickRights[action.right]);
  const chronological = [...turns].reverse();

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      {/* ── Conversation column ───────────────────────────────────────── */}
      <div className="min-w-0">
        {/* Composer */}
        <Card className="p-4">
          <label htmlFor="ai-instruction" className="sr-only">
            Ask EVALORA to do something
          </label>
          <textarea
            id="ai-instruction"
            ref={textareaRef}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit("preview");
              }
            }}
            rows={3}
            maxLength={4000}
            placeholder={
              turns.length
                ? "Answer, refine, or ask for the next step…"
                : "Ask EVALORA to create, find, or analyse something…"
            }
            className="w-full resize-none rounded-2xl border border-evergreen-900/20 bg-paper px-4 py-3 text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-soft/70 focus:border-evergreen-700 focus:ring-2 focus:ring-evergreen-700/15"
            disabled={pending}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => submit("preview")} disabled={pending || instruction.trim().length < 3}>
              <span className="inline-flex items-center gap-1.5">
                {pending ? (
                  "Working…"
                ) : (
                  <>
                    <IconSend className="h-4 w-4" /> Preview
                  </>
                )}
              </span>
            </Button>
            <Button
              type="button"
              onClick={() => submit("execute")}
              disabled={pending || instruction.trim().length < 3}
              className="bg-gold-600 text-evergreen-950 hover:bg-gold-500"
            >
              <span className="inline-flex items-center gap-1.5">
                <IconPlay className="h-4 w-4" /> Run for real
              </span>
            </Button>
            <span className="text-xs text-ink-soft">
              <kbd className="rounded border border-evergreen-900/20 px-1 py-0.5 font-mono text-[10px]">Enter</kbd> to preview ·{" "}
              <kbd className="rounded border border-evergreen-900/20 px-1 py-0.5 font-mono text-[10px]">Shift</kbd>+<kbd className="rounded border border-evergreen-900/20 px-1 py-0.5 font-mono text-[10px]">Enter</kbd> for a new line
            </span>
            <span className="ml-auto text-[11px] text-ink-soft">{instruction.length > 3600 ? `${instruction.length}/4000` : ""}</span>
          </div>
          <p className="mt-2 text-[11px] text-ink-soft">
            Preview runs read-only work on real data and describes any change without making it. “Run for real” may draft or
            change data; sensitive changes still need an approval.{" "}
            {modelConfigured
              ? `Model provider: ${providerLabel}. Every answer says whether the model or EVALORA's deterministic engine produced it.`
              : "No model credential is configured on this deployment, so EVALORA uses its own deterministic planner and content generator."}
          </p>
        </Card>

        {/* Welcome / thread */}
        {turns.length === 0 ? (
          <div className="mt-6 space-y-6">
            {/* Identity + intro */}
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-evergreen-900 text-gold-300">
                  <IconSparkMark className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-semibold text-evergreen-950">EVALORA Assistant</h2>
                  <p className="text-xs text-ink-soft">Workspace intelligence · grounded in your school&apos;s real data</p>
                </div>
              </div>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink">
                Welcome, {firstName}. I draft examinations, author and generate questions, build quizzes and competitions,
                create assignments, analyse results and answer questions about your school — using only the modules and
                permissions you actually hold. Tell me what you need in French or English; when a detail is missing I ask
                one precise question at a time and remember everything you already said.
              </p>
            </div>

            {/* Quick actions — real, permission-filtered, real workflow */}
            {availableActions.length > 0 && (
              <div>
                <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-evergreen-800">
                  Start with an action
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {availableActions.map((action) => (
                    <button
                      key={action.title}
                      type="button"
                      onClick={() => submit("preview", action.instruction)}
                      disabled={pending}
                      className="group flex flex-col items-start gap-2 rounded-2xl border border-evergreen-900/15 bg-paper p-4 text-left transition-all hover:-translate-y-0.5 hover:border-evergreen-700/40 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-evergreen-700/25 disabled:opacity-60"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-evergreen-900/8 text-evergreen-800 transition-colors group-hover:bg-evergreen-900 group-hover:text-gold-300">
                        <action.icon className="h-5 w-5" />
                      </span>
                      <span className="font-display text-sm font-semibold text-evergreen-950">{action.title}</span>
                      <span className="text-xs leading-relaxed text-ink-soft">{action.description}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-[11px] text-ink-soft">
                  Each card starts the real workflow as a preview — review what would happen, then “Run for real”. Actions
                  you cannot perform are never shown.
                </p>
              </div>
            )}

            {/* Example prompts */}
            <div>
              <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-evergreen-800">Or ask for something specific</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setInstruction(example)}
                    className="rounded-full border border-evergreen-900/15 px-3.5 py-2 text-left text-xs text-evergreen-900 transition-colors hover:border-evergreen-700/40 hover:bg-evergreen-900/5 focus:outline-none focus:ring-2 focus:ring-evergreen-700/25"
                  >
                    {example.length > 64 ? `${example.slice(0, 61)}…` : example}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {/* Thread header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-evergreen-900/10 pb-3">
              <h2 className="font-display text-base font-semibold text-evergreen-950">
                {latestConversation?.title || "Conversation"}
              </h2>
              <div className="flex items-center gap-2">
                {latestConversation?.pending ? (
                  <Badge tone="amber">One detail needed</Badge>
                ) : (
                  <Badge tone="gray">{latestConversation?.language === "fr" ? "Conversation en français" : "English conversation"}</Badge>
                )}
                <Button type="button" variant="outline" className="text-xs" onClick={startNewConversation}>
                  <span className="inline-flex items-center gap-1">
                    <IconPlus className="h-3.5 w-3.5" /> New conversation
                  </span>
                </Button>
              </div>
            </div>

            {chronological.map((turn, index) => (
              <TurnBubble key={`${turn.instruction}-${index}`} turn={turn} canApproveSensitive={canApproveSensitive} />
            ))}

            {/* Processing feedback */}
            {pending && (
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-evergreen-900 text-gold-300">
                  <IconSparkMark className="h-4 w-4" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-evergreen-900/15 bg-paper px-4 py-3">
                  <div className="flex items-center gap-2 text-sm text-ink-soft">
                    <span className="flex gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-evergreen-700/70 [animation-delay:0ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-evergreen-700/70 [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-evergreen-700/70 [animation-delay:300ms]" />
                    </span>
                    Planning and checking permissions…
                  </div>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* ── Sidebar: conversations + how it works ─────────────────────── */}
      <aside className="space-y-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-evergreen-900">Conversations</h3>
            <button
              type="button"
              onClick={startNewConversation}
              className="inline-flex items-center gap-1 rounded-lg border border-evergreen-900/15 px-2 py-1 text-[11px] font-medium text-evergreen-800 transition-colors hover:bg-evergreen-900/5 focus:outline-none focus:ring-2 focus:ring-evergreen-700/25"
            >
              <IconPlus className="h-3.5 w-3.5" /> New
            </button>
          </div>
          <ul className="mt-2 space-y-1">
            {saved.length === 0 && <li className="py-2 text-xs text-ink-soft">No previous conversations yet.</li>}
            {saved.map((entry) => (
              <li key={entry.id} className={`group flex items-start gap-1 rounded-lg px-2 py-1.5 transition-colors ${entry.id === activeId ? "bg-evergreen-900/8" : "hover:bg-evergreen-900/5"}`}>
                <button
                  type="button"
                  onClick={() => reopenConversation(entry)}
                  className="min-w-0 flex-1 text-left focus:outline-none"
                >
                  <span className="block truncate text-xs font-medium text-evergreen-950">{entry.title || "Conversation"}</span>
                  <span className="block text-[10px] text-ink-soft">
                    {new Date(entry.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })} ·{" "}
                    {entry.turns.length} turns{entry.turns[0]?.conversation.pending ? " · open question" : ""}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteConversation(entry.id)}
                  aria-label={`Delete conversation: ${entry.title}`}
                  className="mt-0.5 rounded p-1 text-ink-soft opacity-0 transition-opacity hover:text-red-700 focus:opacity-100 group-hover:opacity-100 focus:outline-none"
                >
                  <IconTrash />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4">
          <h3 className="font-display text-sm font-semibold text-evergreen-900">How this works</h3>
          <ul className="mt-2 space-y-2 text-xs text-ink-soft">
            <li>
              The assistant uses <strong>your</strong> permissions. A tool you cannot use is not offered to it.
            </li>
            <li>It remembers this conversation — details you gave earlier are never asked twice.</li>
            <li>French or English: it replies in the language you write in, whatever language the content uses.</li>
            <li>Every call is journaled: who, when, which tool, and what happened.</li>
            <li>Publishing, marking and score changes need a recorded human approval.</li>
            <li>Generated examinations are always saved as drafts.</li>
          </ul>
        </Card>

        <Card className="p-4">
          <h3 className="font-display text-sm font-semibold text-evergreen-900">What it can do</h3>
          <p className="mt-1 text-xs text-ink-soft">
            Draft examinations, generate questions, build quizzes and competitions, create assignments, validate papers,
            analyse results, preview grade adjustments, propose marks, list agents — depending on your role.
          </p>
          <Link href="/dashboard/ai/activity" className="mt-2 inline-block text-xs font-medium text-evergreen-800 underline">
            View the operation log →
          </Link>
        </Card>
      </aside>
    </div>
  );
}

/* ── One turn in the conversation ─────────────────────────────────────── */

function TurnBubble({ turn, canApproveSensitive }: { turn: AssistantTurn; canApproveSensitive: boolean }) {
  const isClarification = /\?\s*$/.test(turn.reply.trim());
  return (
    <div className="space-y-3">
      {/* The teacher's message */}
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-evergreen-900 px-4 py-2.5 text-sm leading-relaxed text-paper">
          {turn.instruction}
        </div>
      </div>

      {/* The assistant's reply */}
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-evergreen-900 text-gold-300">
          <IconSparkMark className="h-4 w-4" />
        </div>
        <div
          className={`min-w-0 max-w-[92%] flex-1 rounded-2xl rounded-tl-sm border bg-paper px-4 py-3 ${
            turn.error
              ? "border-red-200"
              : isClarification
                ? "border-amber-300/70"
                : "border-evergreen-900/15"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={turn.strategy === "model" ? "gold" : "gray"}>
              {turn.strategy === "model" ? "Planned by model" : "Deterministic planner"}
            </Badge>
            {turn.grounding.questions >= 0 && <Badge tone="green">Live data</Badge>}
            {isClarification && !turn.error && <Badge tone="amber">One detail needed</Badge>}
          </div>

          {turn.error ? (
            <p className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{turn.error}</p>
          ) : (
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-ink">{turn.reply}</p>
          )}

          {turn.note && <p className="mt-2 text-xs text-ink-soft">{turn.note}</p>}

          {turn.executed.length > 0 && (
            <div className="mt-3 space-y-3">
              {turn.executed.map((step, stepIndex) => (
                <div key={`${step.tool}-${stepIndex}`} className="rounded-xl border border-evergreen-900/15 bg-stone-50/70 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-evergreen-800">{step.tool}</span>
                    <Badge tone={outcomeTone(step.code)}>{step.ok ? "succeeded" : step.code ?? "failed"}</Badge>
                    <span className="text-xs text-ink-soft">{step.title}</span>
                  </div>

                  {step.code === "approval_required" && (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      This operation needs a human approval before it can run.{" "}
                      {step.approvalId && <span className="font-mono">{step.approvalId}</span>}
                      {canApproveSensitive ? (
                        <>
                          {" "}
                          Open <Link className="underline" href="/dashboard/ai/approvals">Agents &amp; approvals</Link> to
                          review and approve it.
                        </>
                      ) : (
                        " Ask an administrator to review it in Agents & approvals."
                      )}
                    </div>
                  )}

                  {step.warnings?.map((warning) => (
                    <p key={warning} className="mt-2 text-xs text-ink-soft">
                      {warning}
                    </p>
                  ))}

                  {step.preview && (
                    <div className="mt-3 space-y-3">
                      {step.preview.sections.map((section, sectionIndex) => (
                        <div key={`${section.heading}-${sectionIndex}`}>
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">
                            {section.heading}
                          </h4>
                          {section.rows && (
                            <dl className="mt-1 divide-y divide-evergreen-900/10 text-sm">
                              {section.rows.map((row, rowIndex) => (
                                <div key={`${row.label}-${rowIndex}`} className="flex flex-wrap justify-between gap-2 py-1">
                                  <dt className="text-ink">{row.label}</dt>
                                  <dd className="text-ink-soft">{row.value}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                          {section.bullets && (
                            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink">
                              {section.bullets.map((bullet, bulletIndex) => (
                                <li key={`${bulletIndex}-${bullet.slice(0, 20)}`}>{bullet}</li>
                              ))}
                            </ul>
                          )}
                          {section.paragraphs?.map((paragraph, paragraphIndex) => (
                            <p key={`${paragraphIndex}-${paragraph.slice(0, 20)}`} className="mt-1 text-sm text-ink">
                              {paragraph}
                            </p>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {step.issuedToken && (
                    <div className="mt-2 rounded-lg border border-gold-500/60 bg-gold-50 px-3 py-2">
                      <p className="text-xs font-medium text-evergreen-950">
                        Copy this credential now — it is shown once and cannot be retrieved again.
                      </p>
                      <code className="mt-1 block break-all rounded bg-paper px-2 py-1 font-mono text-[11px] text-ink">
                        {step.issuedToken}
                      </code>
                      <p className="mt-1 text-[11px] text-ink-soft">
                        Send it as <code className="font-mono">Authorization: Bearer …</code>. Agent
                        Management will only ever show its prefix.
                      </p>
                    </div>
                  )}

                  {step.links?.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="mt-2 inline-block text-sm font-medium text-evergreen-800 underline underline-offset-2"
                    >
                      {link.label} →
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          )}

          <p className="mt-3 text-[11px] text-ink-soft">
            Grounding: {turn.grounding.classes} classes · {turn.grounding.subjects} subjects ·{" "}
            {turn.grounding.questions} questions · {turn.grounding.examinations} examinations ·{" "}
            {turn.grounding.modules.length} modules enabled
            {turn.grounding.notes.length > 0 && ` · ${turn.grounding.notes.join(" ")}`}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * One assistant turn, compact.
 *
 * Shows the page the assistant understood, the reply, and each tool step with
 * its real outcome. It does not show a preview tree: in a panel beside a form,
 * the teacher wants the answer and the state, not a second copy of the form.
 * A failed or refused step says so — the same rule as the full view.
 */
function EmbeddedTurn({ turn, canApproveSensitive }: { turn: AssistantTurn; canApproveSensitive: boolean }) {
  return (
    <div className="rounded-xl border border-evergreen-900/15 bg-stone-50/70 p-3 text-sm">
      <p className="text-xs text-ink-soft">“{turn.instruction}”</p>
      {turn.pageContext && (
        <p className="mt-1 text-[11px] text-ink-soft">
          Context: {turn.pageContext.class?.name ?? turn.pageContext.subject?.name ?? turn.pageContext.surface}
        </p>
      )}
      {turn.error ? (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-800">{turn.error}</p>
      ) : (
        <p className="mt-2 whitespace-pre-line text-ink">{turn.reply}</p>
      )}
      {turn.executed.map((step, index) => (
        <div key={`${step.tool}-${index}`} className="mt-2 border-t border-evergreen-900/10 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-evergreen-800">{step.tool}</span>
            <Badge tone={outcomeTone(step.code)}>{step.ok ? "succeeded" : step.code ?? "failed"}</Badge>
          </div>
          {step.code === "approval_required" && (
            <p className="mt-1 text-[11px] text-amber-900">
              Needs a human approval before it can run.{" "}
              {canApproveSensitive ? (
                <Link className="underline" href="/dashboard/ai/approvals">
                  Review it
                </Link>
              ) : (
                "Ask an administrator to review it in Agents & approvals."
              )}
            </p>
          )}
          {step.links?.map((link) => (
            <Link key={link.href} href={link.href} className="mt-1 block text-[11px] text-evergreen-800 underline">
              {link.label}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
