"use client";

/**
 * The SaaS console adapter of the shared premium AssistantWorkspace.
 *
 * Everything here is platform-scoped and read-only: the server action re-checks
 * the super-admin identity on every call and the engine refuses organization
 * tools in this context. Conversation state persists under its OWN key so an
 * organization conversation and a platform conversation can never mix.
 */

import {
  AssistantWorkspace,
  type AssistantSubmitInput,
  type ChipGroup,
  type QuickAction,
} from "@/components/assistant/AssistantWorkspace";
import { approveSaaSAssistantAction, runSaaSAssistant, type AssistantTurn } from "@/app/dashboard/ai/actions";

const SAAS_STORAGE_KEY = "evalora.assistant.saas.v1";

const QUICK_ACTIONS: QuickAction[] = [
  {
    title: "Platform health check",
    description: "Organizations, subscriptions, users and recent growth in one grounded summary.",
    instruction: "Give me a platform-wide health check: institutions, subscriptions and recent growth.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M3 12h4l2 6 4-14 2 8h6" />
      </svg>
    ),
  },
  {
    title: "Operational issues",
    description: "Suspended organizations, overdue subscriptions and trials ending soon.",
    instruction: "What needs my attention on the platform today?",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M12 3l9 16H3l9-16zM12 9v5M12 17h.01" />
      </svg>
    ),
  },
  {
    title: "Institution lookup",
    description: "Inspect one school: status, plan, subscription window and members.",
    instruction: "Show me the institution list with their plans and subscription statuses.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />
      </svg>
    ),
  },
  {
    title: "Subscription overview",
    description: "Plans, billing periods and the current subscription window across the platform.",
    instruction: "List the current subscriptions by status and plan.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <rect x="3" y="6" width="18" height="13" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </svg>
    ),
  },
];

const CHIP_GROUPS: ChipGroup[] = [
  {
    label: "Platform",
    chips: [
      { label: "How many institutions are registered?", instruction: "How many institutions are registered on the platform, and what are their statuses?" },
      { label: "Subscriptions needing attention", instruction: "Which subscriptions need attention right now?" },
      { label: "Platform usage summary", instruction: "Summarise platform usage: examinations, competitions, questions, classes and students." },
    ],
  },
  {
    label: "Growth & issues",
    chips: [
      { label: "Recent growth (30 days)", instruction: "How many new organizations and subscriptions joined in the last 30 days?" },
      { label: "Trials ending soon", instruction: "Which trials are ending within seven days?" },
    ],
  },
];

export function AdminSaaSClient({
  userName,
  providerLabel,
  modelConfigured,
}: {
  userName: string;
  providerLabel: string;
  modelConfigured: boolean;
}) {
  const submitAction = (input: AssistantSubmitInput) =>
    runSaaSAssistant({
      instruction: input.instruction,
      mode: input.mode,
      approvalId: input.approvalId,
      requestId: input.requestId,
      conversation: input.conversation as AssistantTurn["conversation"],
      attachments: input.attachments,
    });

  return (
    <AssistantWorkspace
      surface="saas"
      // Reaching this surface already means super admin — the platform's
      // only approver — so the chat's approve button is always on here.
      approveAction={approveSaaSAssistantAction}
      userName={userName}
      storageKey={SAAS_STORAGE_KEY}
      submitAction={submitAction}
      quickActions={QUICK_ACTIONS}
      chipGroups={CHIP_GROUPS}
      grounding={
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-evergreen-800/80">
          <span className="rounded-full border border-emerald-600/25 bg-emerald-50/80 px-3 py-1">
            Grounded in live platform data
          </span>
          <span className="rounded-full border border-evergreen-900/10 bg-white/70 px-3 py-1">
            Provider: {modelConfigured ? providerLabel : "not configured — platform tools still run"}
          </span>
          <span className="rounded-full border border-evergreen-900/10 bg-white/70 px-3 py-1">
            Platform context only · organization tools are refused server-side
          </span>
        </div>
      }
      // Parity with the organization workspace: preview by default, and
      // "Run for real" only executes through the approval queue.
      showModeToggle={true}
      hero={{
        eyebrow: "EVALORA AI · SaaS Super Admin console",
        title: "How can I help run the platform today?",
        subtitle:
          "Institutions, subscriptions, plans, global usage and operational issues — answered from real platform data. Sensitive platform operations run only through the human approval queue, and organization content stays out of reach.",
      }}
    />
  );
}
