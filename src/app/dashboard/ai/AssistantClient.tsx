"use client";

/**
 * The organization workspace assistant — a thin adapter around the shared
 * premium AssistantWorkspace (one product identity with the SaaS console).
 *
 * This file supplies what is organization-specific: the real server action,
 * the workspace path ("this page" context), the rights-filtered quick actions
 * and the persistent conversation key. All the multimodal behaviour (voice
 * input, voice output, image and document attachments) lives in the shared
 * workspace so both surfaces ship it consistently.
 */

import { usePathname } from "next/navigation";
import { useRef, useState, useTransition, type ReactElement } from "react";
import { Button, Card } from "@/components/ui";
import {
  AssistantWorkspace,
  type AssistantSubmitInput,
  type AssistantTurn as WorkspaceTurn,
  type ChipGroup,
  type QuickAction,
} from "@/components/assistant/AssistantWorkspace";
import { AssistantMarkdown } from "@/components/assistant/AssistantMarkdown";
import { approveAssistantAction, runAssistant, type AssistantTurn } from "./actions";
import {
  stageLine,
  startExecutionProgressPoll,
  type ExecutionProgressView,
} from "@/components/assistant/executionProgress";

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

type QuickRight = keyof QuickRights;

const STORAGE_KEY = "evalora.assistant.conversations.v2";

/* ── Icons (inline, no icon library) ─────────────────────────────────── */

function Glyph({ children }: { children: ReactElement }) {
  return <span className="[&>svg]:h-5 [&>svg]:w-5">{children}</span>;
}

const IconExams = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  </Glyph>
);
const IconQuiz = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7M12 17h.01" />
    </svg>
  </Glyph>
);
const IconTrophy = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4zM5 5h3M16 5h3M12 13v4M9 20h6" />
    </svg>
  </Glyph>
);
const IconSpark = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM18 15l.9 2.6L21.5 18.5l-2.6.9L18 22l-.9-2.6-2.6-.9 2.6-.9L18 15z" />
    </svg>
  </Glyph>
);
const IconClipboard = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="6" y="4" width="12" height="17" rx="2" />
      <path d="M9 4V3h6v1M9 10h6M9 14h6" />
    </svg>
  </Glyph>
);
const IconChart = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  </Glyph>
);
const IconStudents = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M3 20c0-3 2.7-5 6-5s6 2 6 5M15.5 14c2.5.2 4.5 2 4.5 4.5" />
    </svg>
  </Glyph>
);
const IconGrid = () => (
  <Glyph>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  </Glyph>
);

/* ── Quick actions, only for what this user can actually run ─────────── */

const QUICK_ACTIONS: { right: QuickRight; title: string; description: string; instruction: string; icon: ReactElement }[] = [
  {
    right: "exams",
    title: "Create an Examination",
    description: "Draft an examination with duration, sections and questions — saved as a draft.",
    instruction: "Create a draft examination.",
    icon: <IconExams />,
  },
  {
    right: "quizzes",
    title: "Create a Quiz",
    description: "Build a quiz for a class from the question bank.",
    instruction: "Create a quiz for the class.",
    icon: <IconQuiz />,
  },
  {
    right: "competitions",
    title: "Create a Competition",
    description: "Set up a competition with phases and generated questions.",
    instruction: "Create a competition.",
    icon: <IconTrophy />,
  },
  {
    right: "questions",
    title: "Generate Questions",
    description: "Author or generate questions for the question bank — or send a photo of an exercise to adapt.",
    instruction: "Generate questions for the question bank.",
    icon: <IconSpark />,
  },
  {
    right: "assessments",
    title: "Create an Assignment",
    description: "Homework, class tests and assessments, with a deadline when needed.",
    instruction: "Create a homework for the class.",
    icon: <IconClipboard />,
  },
  {
    right: "reports",
    title: "Analyse Student Results",
    description: "Class performance, question quality and grade previews on real data.",
    instruction: "Analyse the results of the latest examination.",
    icon: <IconChart />,
  },
  {
    right: "students",
    title: "Prepare a Marking Scheme",
    description: "Rubrics and marks for an assessment, grounded in the paper's questions.",
    instruction: "Prepare a marking scheme for the latest assessment.",
    icon: <IconStudents />,
  },
  {
    right: "dashboard",
    title: "Summarise the Workspace",
    description: "A grounded overview of classes, questions and recent examinations.",
    instruction: "Summarise my workspace.",
    icon: <IconGrid />,
  },
];

const CHIP_GROUPS: ChipGroup[] = [
  {
    label: "Exams & questions",
    chips: [
      { label: "Draft a Science exam for CE2", instruction: "Create a draft Science examination for CE2." },
      { label: "Generate 5 Mathematics questions", instruction: "Generate 5 Mathematics questions for Grade 4." },
      { label: "Audit my last paper", instruction: "Audit the latest examination for unclear wording and missing marks." },
    ],
  },
  {
    label: "Competitions",
    chips: [
      { label: "Set up a competition", instruction: "Create a competition with registration and one phase." },
      { label: "Explain competition phases", instruction: "Explain how competition phases and scoring work." },
    ],
  },
  {
    label: "Analysis",
    chips: [
      { label: "Analyse latest results", instruction: "Analyse the results of the latest examination and suggest review topics." },
      { label: "What can I do here?", instruction: "What can you do in this workspace?" },
    ],
  },
];

/* ── The adapter ─────────────────────────────────────────────────────── */

export function AssistantClient({
  canApproveSensitive,
  modelConfigured,
  providerLabel,
  userName,
  quickRights,
  embedded = false,
  actions,
  scopeKey,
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
  /**
   * Test seam for the gated dev harness only (/dev/ai-assistant?live=1): the
   * two server actions this workspace calls. Production pages never pass it,
   * so they always use runAssistant and approveAssistantAction.
   */
  actions?: { run: typeof runAssistant; approve: typeof approveAssistantAction };
  /**
   * Tenant + user partition for browser-persisted conversations and voice
   * preference. Production pages pass `${org.id}.${user.id}` so switching
   * organization (or user) in the same browser never replays another
   * institution's saved threads. The gated dev harness omits it.
   */
  scopeKey?: string;
}) {
  const pathname = usePathname();
  const quickActions: QuickAction[] = QUICK_ACTIONS.filter((a) => !quickRights || quickRights[a.right]).map((a) => ({
    title: a.title,
    description: a.description,
    instruction: a.instruction,
    icon: a.icon,
  }));

  // ── The embedded panel (context sidebar on the workspace pages) ─────
  // Same component, same server action as the full page — a panel that called
  // a different code path would be a second assistant that happens to agree
  // today. Its composer keeps preview and execute as separate, explicit
  // buttons: nothing is created or changed by a preview.
  const [instruction, setInstruction] = useState("");
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [pending, startTransition] = useTransition();
  const requestId = useRef<string | null>(null);
  // Live stage + real execution id while this turn runs (cycle 11).
  const [progress, setProgress] = useState<ExecutionProgressView | null>(null);
  const latestConversation = turns.at(-1)?.conversation;

  const submit = (mode: "preview" | "execute", textOverride?: string) => {
    const text = (textOverride ?? instruction).trim();
    if (text.length < 3 || pending) return;
    if (!requestId.current) requestId.current = crypto.randomUUID();
    const id = requestId.current;
    startTransition(async () => {
      setProgress({ status: "running", stage: "connecting" });
      const stopProgress = startExecutionProgressPoll(id, setProgress);
      let turn: AssistantTurn;
      try {
        turn = await runAssistant({
          instruction: text,
          mode,
          requestId: id,
          pagePath: pathname,
          conversation: latestConversation as AssistantTurn["conversation"],
        });
      } catch {
        // Same contract as the full workspace: a send that never reached the
        // server becomes an honest, labelled error turn — the composer keeps
        // the text so the teacher can retry.
        turn = {
          instruction: text,
          reply: "",
          strategy: "rules",
          executed: [],
          grounding: { classes: 0, subjects: 0, questions: 0, examinations: 0, modules: [], notes: [] },
          // Nothing advanced: the conversation this turn would carry is the
          // one the teacher already had.
          conversation: latestConversation as AssistantTurn["conversation"],
          error: "The request could not reach the assistant. Nothing was changed — try again.",
          errorKind: "transmission",
        };
      }
      stopProgress();
      setProgress(null);
      setTurns((current) => [turn, ...current]);
      if (!turn.error) {
        setInstruction("");
        requestId.current = null;
      }
    });
  };

  const submitAction = async (input: AssistantSubmitInput) => {
    const turn = await (actions?.run ?? runAssistant)({
      instruction: input.instruction,
      mode: input.mode,
      approvalId: input.approvalId,
      requestId: input.requestId,
      pagePath: input.pagePath ?? pathname,
      conversation: input.conversation as AssistantTurn["conversation"],
      attachments: input.attachments,
    });
    return turn;
  };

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
          {pending && progress && (
            <p className="mt-2 text-[11px] text-ink-soft">
              {stageLine(progress)}
              {progress.executionId ? ` · Exec ${String(progress.executionId).slice(0, 8)}` : ""}
            </p>
          )}
        </div>
        {turns.map((turn, index) => (
          <EmbeddedTurn key={`${turn.instruction}-${index}`} turn={turn} canApproveSensitive={canApproveSensitive} />
        ))}
      </div>
    );
  }

  return (
    <div className={embedded ? "[&_.sticky]:static" : undefined}>
      <AssistantWorkspace
        surface="org"
        userName={userName || "there"}
        storageKey={scopeKey ? `${STORAGE_KEY}.${scopeKey}` : STORAGE_KEY}
        submitAction={submitAction}
        // Only a user who may approve (ai.manage_agents) gets the chat's
        // approve button; everyone else keeps the advisory text.
        approveAction={canApproveSensitive ? (actions?.approve ?? approveAssistantAction) : undefined}
        quickActions={quickActions}
        chipGroups={CHIP_GROUPS}
        grounding={
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-evergreen-800/80">
            <span className="rounded-full border border-emerald-600/25 bg-emerald-50/80 px-3 py-1">
              Grounded in your live workspace data
            </span>
            <span className="rounded-full border border-evergreen-900/10 bg-white/70 px-3 py-1">
              Provider: {modelConfigured ? providerLabel : "not configured — tool workflows still run"}
            </span>
            <span className="rounded-full border border-evergreen-900/10 bg-white/70 px-3 py-1">
              Preview first · “Run for real” executes
            </span>
          </div>
        }
        pagePath={pathname}
        showModeToggle
        hero={{
          eyebrow: "EVALORA AI · Organization workspace",
          title: "What would you like to get done today?",
          subtitle:
            "Draft, author, review and analyse — grounded strictly in your institution’s data and your permissions. Attach a photo of an exercise or a document, dictate an instruction, or just type.",
        }}
      />
    </div>
  );
}


/**
 * One turn in the embedded panel: the page context the assistant understood,
 * the reply and the real tool outcomes — including the honest approval card
 * ("Needs a human approval before it can run."), which is the only place a
 * sensitive operation may start from a panel.
 */
function EmbeddedTurn({ turn, canApproveSensitive }: { turn: AssistantTurn; canApproveSensitive: boolean }) {
  return (
    <Card className="p-3">
      <p className="text-xs font-medium text-evergreen-800">{turn.instruction}</p>
      {turn.pageContext && (
        <p className="mt-1 text-[11px] text-ink-soft">
          Context: {turn.pageContext.class?.name ?? turn.pageContext.subject?.name ?? turn.pageContext.surface}
        </p>
      )}
      {turn.error ? (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-800">{turn.error}</p>
      ) : (
        <AssistantMarkdown text={turn.reply} className="mt-2 text-ink" />
      )}
      {turn.executed.map((step, index) => (
        <div key={`${step.tool}-${index}`} className="mt-2 border-t border-evergreen-900/10 pt-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={step.ok ? "text-emerald-800" : "text-red-800"}>{step.ok ? "✓" : "✕"}</span>
            <span className="font-medium text-evergreen-900">{step.title}</span>
          </div>
          {step.summary && <p className="mt-1 text-xs text-ink-soft">{step.summary}</p>}
          {step.code === "approval_required" && (
            <p className="mt-1 text-xs text-gold-800">
              Needs a human approval before it can run.{" "}
              {canApproveSensitive ? "Open Agents & approvals to review it." : "An administrator must approve it in Agents & approvals."}
            </p>
          )}
        </div>
      ))}
    </Card>
  );
}
