"use client";

import { useState } from "react";
import { AssistantClient, type QuickRights } from "@/app/dashboard/ai/AssistantClient";
import type { AssistantTurn } from "@/app/dashboard/ai/actions";
import type { SerializedConversation } from "@/lib/ai/conversation";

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
      conversation: conversation([u1, a1, u2, a2, u3, a3], null, "en"),
    },
  ];
};

function seedStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as unknown[]) : [];
    if (Array.isArray(existing) && existing.length > 0) return;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: "harness-thread-1",
          title: "Examen de mathématiques et compétition",
          updatedAt: Date.now(),
          turns: seededTurns(),
        },
      ]),
    );
  } catch {
    /* storage unavailable — the welcome screen alone is still verifiable */
  }
}

export function AssistantHarness({ limited }: { limited: boolean }) {
  useState(() => {
    if (typeof window !== "undefined") seedStorage();
    return 0;
  });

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
      canApproveSensitive={true}
      modelConfigured={true}
      providerLabel="Arena AI"
      userName="Mme Adjovi"
      quickRights={quickRights}
    />
  );
}
