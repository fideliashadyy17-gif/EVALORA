"use client";

import { useState } from "react";
import { AssistantClient, type QuickRights } from "@/app/dashboard/ai/AssistantClient";
import { AdminSaaSClient } from "@/app/admin/ai/AdminSaaSClient";
import type { AssistantTurn } from "@/app/dashboard/ai/actions";
import type { SerializedConversation } from "@/lib/ai/conversation";
import { approveLiveHarnessAction, runLiveHarnessTurn } from "./live-actions";

/**
 * Harness mount for the assistant workspace. The component under test is the
 * SHIPPING AssistantClient — this file only supplies the props the page passes
 * (session, quick-action permissions) and seeds the browser storage with a
 * representative saved conversation so the headless browser can reopen a real
 * thread (examination result, clarification in progress, an error turn) without
 * needing a session or a model.
 */

const STORAGE_KEY = "evalora.assistant.conversations.v2";

const grounding = {
  classes: 3,
  subjects: 8,
  questions: 42,
  examinations: 5,
  modules: ["examinations", "questions", "quizzes"],
  notes: ["1 academic year"],
};

const seededTurns = (): AssistantTurn[] => {
  const conversation = (
    turns: { role: "user" | "assistant"; text: string }[],
    pending: SerializedConversation["pending"],
    language: SerializedConversation["language"],
  ): SerializedConversation => ({
    id: "harness-thread-1",
    title: "Examen de mathématiques et compétition",
    turns,
    pending,
    language,
  });

  const u1 = { role: "user" as const, text: "Crée un examen de mathématiques en anglais pour CE2." };
  const a1 = {
    role: "assistant" as const,
    text: "Examination created and ready to use. It was set up for CE2 with 10 questions in English, as requested.",
  };
  const u2 = { role: "user" as const, text: "Create a competition for CE2 students." };
  const a2 = { role: "assistant" as const, text: "What would you like to call the competition for CE2 students?" };
  const u3 = { role: "user" as const, text: "Analyse the results of Class A." };
  const a3 = {
    role: "assistant" as const,
    text: "Analysis failed: the marks for Class A could not be read from the database. Nothing was changed — try again.",
  };
  const u4 = { role: "user" as const, text: "Read my attached lesson brief and the class photo." };
  const a4 = {
    role: "assistant" as const,
    text: "I read both files. The brief describes a fractions lesson with four exercises, and the photo shows a classroom whiteboard.",
  };
  const u5 = { role: "user" as const, text: "Summarise the fractions lesson in Markdown." };
  const u6 = { role: "user" as const, text: "Adjust the published CE2 mathematics grades by one point." };
  const a6 = {
    role: "assistant" as const,
    text: '"Apply grade adjustments" changes published marks, so it needs a human approval first. The request is in the approval queue; nothing has changed.',
  };
  const a5 = {
    role: "assistant" as const,
    // Real Markdown + LaTeX + the two injection hazards a reply may carry:
    // the browser test asserts the first renders as elements and the second
    // never becomes one.
    text: [
      "## Fractions recap",
      "",
      "- **Numerator** — parts taken",
      "- Denominator — parts in all",
      "",
      "| Step | Action |",
      "| --- | --- |",
      "| 1 | Simplify |",
      "",
      "Use $\\frac{a}{b}$ for a ratio; `code` stays literal; math $\\href{javascript:alert(1)}{click}$ must not link.",
      "",
      "<img src=x onerror=alert(1)> must stay text.",
    ].join("\n"),
  };

  return [
    {
      instruction: u1.text,
      reply: a1.text,
      strategy: "model",
      executed: [
        {
          tool: "create_examination",
          title: "Create the examination",
          ok: true,
          summary: "Mathematics examination for CE2 (English) — 10 questions generated and linked.",
          code: "created",
          links: [{ label: "Open the examination", href: "/dashboard/examinations" }],
          preview: {
            kind: "analysis",
            title: "What will be created",
            sections: [
              { heading: "Examination", bullets: ["Mathematics · CE2 · English · 10 questions"] },
              {
                heading: "Questions",
                bullets: ["10 questions generated on the requested subject, saved to the question bank."],
              },
            ],
          },
        },
      ],
      grounding,
      conversation: conversation([u1, a1], null, "fr"),
    },
    {
      instruction: u2.text,
      reply: a2.text,
      strategy: "model",
      executed: [],
      grounding,
      conversation: conversation(
        [u1, a1, u2, a2],
        {
          tool: "create_competition",
          args: { grade_label: "CE2" },
          question: a2.text,
          missing: ["title"],
          original: u2.text,
        },
        "en",
      ),
    },
    {
      instruction: u3.text,
      reply: a3.text,
      strategy: "rules",
      executed: [],
      grounding,
      error: a3.text,
      errorKind: "operation",
      conversation: conversation([u1, a1, u2, a2, u3, a3], null, "en"),
    },
    {
      instruction: u4.text,
      reply: a4.text,
      strategy: "model",
      executed: [],
      grounding,
      conversation: conversation([u1, a1, u2, a2, u3, a3, u4, a4], null, "en"),
      // Real bytes: a 32×32 PNG and a one-page PDF, so the browser test can
      // assert a rendered thumbnail and an "Open" link that survives reload.
      attachments: [
        {
          name: "class-photo.png",
          kind: "image",
          mime: "image/png",
          sizeLabel: "145 bytes",
          note: "image, 145 bytes",
          dataUri:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAWElEQVR4nO2TsQ0AIAgEGcH5HMWlqYglhkghtb7VG6ov7hpP2ujQEwoooOCDYJpOUz/eXl7tAqWHAEovAgTd3QVKTwGOHgIovQgQ9Pym7IAdsAN2wA5u9wWhDSaIdJlLmwAAAABJRU5ErkJggg==",
        },
        {
          name: "lesson-brief.pdf",
          kind: "document",
          mime: "application/pdf",
          sizeLabel: "408 bytes",
          note: "document, 78 characters extracted",
          excerpt: "Fractions warm-up: four exercises, twenty points, marking scheme attached…",
          dataUri:
            "data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgMzAwIDE0NF0+L0NvbnRlbnRzIDQgMCBSL1Jlc291cmNlczw8L0ZvbnQ8PC9GMSA1IDAgUj4+Pj4+PmVuZG9iago0IDAgb2JqPDwvTGVuZ3RoIDc4Pj5zdHJlYW0KQlQgL0YxIDEyIFRmIDIwIDEwMCBUZCAoRXZhbG9yYSBoYXJuZXNzIHNlZWQgZG9jdW1lbnQpIFRqIEVUCmVuZHN0cmVhbSBlbmRvYmoKNSAwIG9iajw8L1R5cGUvRm9udC9TdWJ0eXBlL1R5cGUxL0Jhc2VGb250L0hlbHZldGljYT4+ZW5kb2JqCnRyYWlsZXI8PC9Sb290IDEgMCBSPj4KJSVFT0YK",
        },
      ],
    },
    {
      instruction: u5.text,
      reply: a5.text,
      strategy: "model",
      executed: [],
      grounding,
      conversation: conversation([u1, a1, u2, a2, u3, a3, u4, a4, u5, a5], null, "en"),
    },
    // The approval queue in chat: the step stays queued (no fake success)
    // and the turn carries the real pending id — the browser test asserts
    // the "Approve and run for real" button renders for an approver and
    // never clicks it (a click would leave the harness for /login).
    {
      instruction: u6.text,
      reply: a6.text,
      strategy: "rules",
      executed: [
        {
          tool: "apply_grade_adjustments",
          title: "Apply grade adjustments",
          ok: false,
          summary: "Queued for human approval — no mark has changed.",
          code: "approval_required",
          approvalId: "11111111-2222-4333-8444-555555555555",
          detail:
            '"Apply grade adjustments" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed.',
        },
      ],
      grounding,
      conversation: conversation([u1, a1, u2, a2, u3, a3, u4, a4, u5, a5, u6, a6], null, "en"),
    },
  ];
};

const SAAS_STORAGE_KEY = "evalora.assistant.saas.v1";

const seededSaasTurns = (): AssistantTurn[] => [
  {
    instruction: "Give me a platform health check.",
    reply:
      "Platform summary: 3 registered institutions (2 active, 1 suspended), 3 subscriptions (2 active, 1 past due) and 2 registered users. One subscription needs attention today.",
    strategy: "model",
    executed: [
      {
        tool: "platform_stats",
        title: "Platform-wide statistics",
        ok: true,
        summary: "Platform: 3 organization(s), 3 subscription(s), 2 registered user(s).",
        code: "ok",
        preview: {
          kind: "analysis",
          title: "Platform-wide statistics",
          sections: [
            {
              heading: "Organizations",
              rows: [
                { label: "Total", value: "3" },
                { label: "Status: active", value: "2" },
                { label: "Status: suspended", value: "1" },
              ],
            },
            {
              heading: "Subscriptions",
              rows: [
                { label: "Total", value: "3" },
                { label: "Status: active", value: "2" },
                { label: "Status: past_due", value: "1" },
              ],
            },
          ],
        },
      },
    ],
    grounding: { classes: 0, subjects: 0, questions: 0, examinations: 0, modules: ["saas"], notes: ["SaaS Super Admin console"] },
    conversation: {
      id: "harness-saas-1",
      title: "Platform health check",
      turns: [
        { role: "user" as const, text: "Give me a platform health check." },
        {
          role: "assistant" as const,
          text: "Platform summary: 3 registered institutions (2 active, 1 suspended), 3 subscriptions (2 active, 1 past due) and 2 registered users. One subscription needs attention today.",
        },
      ],
      pending: null,
      language: "en",
    },
  },
  // The platform approval queue in chat — same contract as the org seed:
  // queued, honest, with the real pending id; the browser test asserts the
  // button and never clicks it.
  {
    instruction: "Cancel the past-due subscription for Greenfield Academy.",
    reply:
      '"Cancel subscription" ends a paying plan, so it needs a human approval first. The request is in the approval queue; nothing has changed.',
    strategy: "rules",
    executed: [
      {
        tool: "platform_subscription_update",
        title: "Cancel a subscription",
        ok: false,
        summary: "Queued for human approval — the subscription is untouched.",
        code: "approval_required",
        approvalId: "99999999-8888-4777-8666-555555555555",
        detail:
          '"Cancel subscription" ends a paying plan, so it needs a human approval. The request is in the approval queue; nothing has been changed.',
      },
    ],
    grounding: { classes: 0, subjects: 0, questions: 0, examinations: 0, modules: ["saas"], notes: ["SaaS Super Admin console"] },
    conversation: {
      id: "harness-saas-1",
      title: "Platform health check",
      turns: [
        { role: "user" as const, text: "Give me a platform health check." },
        {
          role: "assistant" as const,
          text: "Platform summary: 3 registered institutions (2 active, 1 suspended), 3 subscriptions (2 active, 1 past due) and 2 registered users. One subscription needs attention today.",
        },
        { role: "user" as const, text: "Cancel the past-due subscription for Greenfield Academy." },
        {
          role: "assistant" as const,
          text: '"Cancel subscription" ends a paying plan, so it needs a human approval first. The request is in the approval queue; nothing has changed.',
        },
      ],
      pending: null,
      language: "en",
    },
  },
];

function seedStorage(key: string, threads: { id: string; title: string; turns: AssistantTurn[] }[]) {
  try {
    const raw = window.localStorage.getItem(key);
    const existing = raw ? (JSON.parse(raw) as { saved?: unknown[] }) : {};
    if (Array.isArray(existing?.saved) && existing.saved.length > 0) return;
    window.localStorage.setItem(
      key,
      JSON.stringify({
        saved: threads.map((t) => ({ ...t, updatedAt: Date.now(), conversation: t.turns.at(-1)?.conversation })),
        active: null,
      }),
    );
  } catch {
    /* storage unavailable — the welcome screen alone is still verifiable */
  }
}

export function AssistantHarness({
  limited,
  surface,
  live = false,
  scopeKey,
}: {
  limited: boolean;
  surface: "org" | "saas";
  live?: boolean;
  scopeKey?: string;
}) {
  const orgStorageKey = scopeKey ? `${STORAGE_KEY}.${scopeKey}` : STORAGE_KEY;
  useState(() => {
    // Live mode starts from an empty workspace: every turn on screen is real.
    if (typeof window !== "undefined" && !live) {
      if (surface === "saas") {
        seedStorage(SAAS_STORAGE_KEY, [{ id: "harness-saas-1", title: "Platform health check", turns: seededSaasTurns() }]);
      } else {
        seedStorage(orgStorageKey, [{
          id: "harness-thread-1",
          title: scopeKey
            ? `Tenant ${scopeKey} — Examen de mathématiques et compétition`
            : "Examen de mathématiques et compétition",
          turns: seededTurns(),
        }]);
      }
    }
    return 0;
  });

  if (surface === "saas") {
    return (
      <div className="min-h-screen bg-[#f7f5ef] px-4 py-6">
        <AdminSaaSClient userName="Super Admin" providerLabel="Arena AI" modelConfigured />
      </div>
    );
  }

  const quickRights: QuickRights = limited
    ? {
        exams: true,
        quizzes: false,
        competitions: false,
        questions: true,
        assessments: false,
        reports: false,
        students: false,
        dashboard: true,
      }
    : {
        exams: true,
        quizzes: true,
        competitions: true,
        questions: true,
        assessments: true,
        reports: true,
        students: true,
        dashboard: true,
      };

  return (
    <AssistantClient
      scopeKey={scopeKey}
      canApproveSensitive={true}
      modelConfigured={true}
      providerLabel="Arena AI"
      userName="Mme Adjovi"
      quickRights={quickRights}
      actions={live ? { run: runLiveHarnessTurn, approve: approveLiveHarnessAction } : undefined}
    />
  );
}
