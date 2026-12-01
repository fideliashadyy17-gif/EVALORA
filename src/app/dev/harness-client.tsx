"use client";

/**
 * Client shells for the authoring harness.
 *
 * These are the real components with the same props the pages pass, so what the
 * browser check drives is the shipping UI. The only synthetic part is the
 * persistence boundary: `updateExamFormulaSheet` is a server action, and the
 * harness renders the card's form fields so the serialised payload can be
 * inspected exactly as a save would send it.
 */

import { useEffect, useState } from "react";
import { MathInputEditor } from "@/components/math/MathInputEditor";
import { FormulaLibraryClient } from "@/components/formulas/FormulaLibraryClient";
import { ExamFormulaSheetCard } from "@/components/formulas/ExamFormulaSheetCard";
import { RichContentEditor } from "@/components/editor/RichContentEditor";
import { QuestionForm } from "@/components/QuestionForm";
import { DashboardChrome } from "@/components/dashboard/DashboardChrome";
import { Card } from "@/components/ui";
import { emptyDoc, type RichDoc } from "@/lib/content";
import { DragDropResponse } from "@/components/DragDropResponse";
import { DragDropEditor, dragDropToConfig, emptyDragDrop } from "@/components/DragDropEditor";
import { VideoEmbedPlayer } from "@/components/VideoEmbedPlayer";
import { publicDragDrop, type DragDropQuestion } from "@/lib/dragDrop";
import { MathWorkspaceSheet } from "@/components/response/MathWorkspaceSheet";
import { MathWorkspaceEditor, mathWorkspaceToConfig } from "@/components/MathWorkspaceEditor";
import { normaliseMathWorkspace, templateDefinition, type MathWorkspaceDefinition } from "@/lib/mathWorkspace";
import type { MathNode } from "@/lib/mathInput";
import { deriveWorkspace } from "@/lib/teacherWorkspace";
import {
  WorkspaceActions,
  WorkspaceLive,
  WorkspaceQueue,
  WorkspaceUpcoming,
} from "@/components/dashboard/TeacherWorkspace";

export function MathEditorHarness() {
  const [nodes, setNodes] = useState<MathNode[]>([]);
  return (
    <Card className="p-4">
      <MathInputEditor value={nodes} onChange={setNodes} />
    </Card>
  );
}

export function FormulaLibraryHarness() {
  return (
    <FormulaLibraryClient
      subjects={[]}
      grouped={[]}
      canEdit
    />
  );
}

export function FormulaSheetHarness() {
  return (
    <Card className="p-6">
      <ExamFormulaSheetCard
        examId="00000000-0000-4000-8000-00000000d3m0"
        library={[
          { id: "1", topic: "Algebra", chapter: "Quadratics", title: "Quadratic formula", latex: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}", note: null },
          { id: "2", topic: "Mechanics", chapter: null, title: "Newton's second law", latex: "F=ma", note: "Force in newtons" },
        ]}
        sheet={{ title: "Formulas for this paper", enabled: true, groups: [{ title: "Algebra", items: [] }] }}
        canEdit
      />
    </Card>
  );
}

export function QuestionEditorHarness() {
  const [doc, setDoc] = useState<RichDoc>(() => emptyDoc());
  return (
    <Card className="p-4">
      <RichContentEditor value={doc} onChange={setDoc} ariaLabel="Question prompt" />
    </Card>
  );
}

/**
 * The REAL Question Editor page body: the shipping `QuestionForm` (prompt,
 * options, explanation, design panel) inside the shipping dashboard chrome, so
 * a browser check measures the same box model a teacher gets — including the
 * 264px sidebar grid, the `min-w-0` content column and the `xl:` two-column
 * form. The save action is a stub: nothing is persisted and no database is
 * touched.
 */
export function QuestionFormHarness() {
  return (
    <DashboardChrome
      orgName="Harness School"
      orgSlug="harness"
      orgRole="teacher"
      userName="Teacher Harness"
      notificationsEnabled={false}
      isDemo
    >
      <QuestionForm
        categories={[]}
        save={async () => ({ ok: true, id: "harness" })}
        successHref="/dev/question-editor"
      />
    </DashboardChrome>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
 * Drag and drop
 *
 * The shipping `DragDropResponse`/`DragDropEditor`, with the persistence
 * boundary replaced by a JSON attribute. `data-harness-payload` is exactly what
 * the examination page would autosave — so a browser check can assert the wire
 * format and the restore path without a database.
 * ───────────────────────────────────────────────────────────────────────── */

const ZONES_QUESTION: DragDropQuestion = {
  version: 1,
  mode: "zones",
  instructions: "Place each value in the box it belongs to.",
  items: [
    { id: "i1", label: "$\\frac{1}{2}$" },
    { id: "i2", label: "$\\sqrt{2}$" },
    { id: "i3", label: "$\\pi$" },
  ],
  targets: [
    { id: "t1", label: "Rational", capacity: 2 },
    { id: "t2", label: "Irrational", capacity: 2 },
  ],
  key: { t1: ["i1"], t2: ["i2", "i3"] },
  settings: { scoring: "per_item", partialCredit: true, reuseItems: false, distractors: false },
};

const ORDER_QUESTION: DragDropQuestion = {
  version: 1,
  mode: "order",
  instructions: "",
  items: [
    { id: "i1", label: "First" },
    { id: "i2", label: "Second" },
    { id: "i3", label: "Third" },
  ],
  targets: [
    { id: "t1", label: "1" },
    { id: "t2", label: "2" },
    { id: "t3", label: "3" },
  ],
  key: { t1: ["i1"], t2: ["i2"], t3: ["i3"] },
  settings: { scoring: "all_or_nothing", partialCredit: false, reuseItems: false, distractors: false },
};

/**
 * A saved answer arrives as a query parameter (`?saved={"placements":[…]}`) —
 * the harness's stand-in for the row the server sends back on a reload. It is
 * read after mount, because the server render has no location.
 */
function useSavedAnswer() {
  const [saved, setSaved] = useState<unknown>(null);
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("saved");
    if (!raw) return;
    try {
      setSaved(JSON.parse(raw));
    } catch {
      setSaved(null);
    }
  }, []);
  return saved;
}

function CandidateDragDrop({ question, harness }: { question: DragDropQuestion; harness: string }) {
  const view = publicDragDrop(question, "harness");
  const saved = useSavedAnswer();
  const [answer, setAnswer] = useState<unknown>({ placements: [] });
  // A restored answer replaces the empty one exactly once, the way the paper
  // seeds its state from the server on first paint.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (saved && !restored) {
      setAnswer(saved);
      setRestored(true);
    }
  }, [saved, restored]);
  if (!view) return <p role="alert">The harness question is not valid.</p>;
  return (
    <div data-harness={harness} data-harness-payload={JSON.stringify(answer)}>
      <DragDropResponse
        view={view}
        questionId={`harness-${harness}`}
        fieldId={`harness-${harness}`}
        value={answer}
        onChange={setAnswer}
      />
    </div>
  );
}

export function DragDropHarness() {
  return <CandidateDragDrop question={ZONES_QUESTION} harness="dragdrop" />;
}

export function DragDropOrderHarness() {
  return <CandidateDragDrop question={ORDER_QUESTION} harness="dragdrop-order" />;
}

export function DragDropEditorHarness() {
  // One item and no targets: an unfinished question, so the panel must report it
  // as not publishable while the rest of the controls stay usable.
  const [question, setQuestion] = useState<DragDropQuestion>(() => ({
    ...emptyDragDrop(),
    items: [{ id: "i1", label: "$\\frac{1}{2}$" }],
  }));
  return (
    <div data-harness="dragdrop-editor" data-harness-config={JSON.stringify(dragDropToConfig(question))}>
      <DragDropEditor value={question} onChange={setQuestion} />
    </div>
  );
}

/* ── Inline video ─────────────────────────────────────────────────────────── */

export function VideoEmbedHarness() {
  return (
    <div className="space-y-4">
      <div data-harness="video-ok">
        <VideoEmbedPlayer
          attrs={{ provider: "youtube", videoId: "dQw4w9WgXcQ", title: "A worked example" }}
        />
      </div>
      <div data-harness="video-invalid">
        <VideoEmbedPlayer attrs={{ provider: "youtube", videoId: "not a video id" }} />
      </div>
      <div data-harness="video-unembeddable">
        <VideoEmbedPlayer attrs={{ provider: "dailymotion", videoId: "x7tgad0" }} />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
 * Mathematical problem solving
 *
 * The shipping sheet and the shipping authoring panel. `data-harness-payload`
 * is the exact `{ sections }` payload the examination page would autosave, so a
 * browser check can assert the wire format, the restore path and the column
 * layout without a database.
 * ───────────────────────────────────────────────────────────────────────── */

function CandidateSheet({ definition, harness }: { definition: MathWorkspaceDefinition; harness: string }) {
  const saved = useSavedAnswer();
  const [answer, setAnswer] = useState<unknown>(null);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (saved && !restored) {
      setAnswer(saved);
      setRestored(true);
    }
  }, [saved, restored]);
  return (
    <div data-harness={harness} data-harness-payload={JSON.stringify(answer)}>
      <MathWorkspaceSheet
        definition={definition}
        value={answer}
        questionId={`harness-${harness}`}
        fieldId="workspace"
        onChange={setAnswer}
        autosave
      />
    </div>
  );
}

export function MathWorkspacePrimaryHarness() {
  return <CandidateSheet definition={normaliseMathWorkspace(templateDefinition("primary"))} harness="mw-primary" />;
}

export function MathWorkspaceSecondaryHarness() {
  return <CandidateSheet definition={normaliseMathWorkspace(templateDefinition("secondary"))} harness="mw-secondary" />;
}

export function MathWorkspaceEditorHarness() {
  const [value, setValue] = useState<Record<string, unknown>>(() => mathWorkspaceToConfig(normaliseMathWorkspace(templateDefinition("primary"))));
  return (
    <div data-harness="mw-editor" data-harness-config={JSON.stringify(value)}>
      <MathWorkspaceEditor value={value} onChange={setValue} />
    </div>
  );
}

// ── Teacher workspace harness ───────────────────────────────────────────────
// The dashboard's new panels are pure components driven by a pure module, so
// the harness mounts the SHIPPING component with synthetic examinations and
// lets the browser suite measure layout, contrast, keyboard order and the
// real text a teacher would read. Nothing here re-implements the dashboard.

/** Three shapes of a teacher's Monday: marking, a live sitting, a draft. */
const WORKSPACE_FIXTURE = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Mathematics — Term 2 Examination",
    status: "closed",
    created_at: "2026-11-20T08:00:00Z",
    ends_at: "2026-11-28T10:00:00Z",
    classes: { name: "Grade 10 — MYP 5" },
    attempts: [
      { id: "a1", status: "submitted", score: 12, max_score: 20, writtenAwaitingMark: 3 },
      { id: "a2", status: "auto_submitted", score: null, max_score: 20, writtenAwaitingMark: 2 },
      { id: "a3", status: "marked", score: 18, max_score: 20, writtenMarked: 4 },
    ],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Physics — Waves Quiz",
    status: "open",
    created_at: "2026-11-30T09:00:00Z",
    ends_at: "2026-12-01T10:25:00Z",
    classes: { name: "Grade 11" },
    attempts: [
      { id: "b1", status: "in_progress" },
      { id: "b2", status: "in_progress" },
      { id: "b3", status: "submitted", score: 15, max_score: 20 },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    title: "Chemistry — Atomic Structure",
    status: "closed",
    created_at: "2026-11-01T08:00:00Z",
    classes: { name: "Grade 12" },
    attempts: [{ id: "c1", status: "marked", score: 18, max_score: 20, writtenMarked: 4 }],
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    title: "Biology — Cells (draft)",
    status: "draft",
    created_at: "2026-11-29T08:00:00Z",
    classes: { name: "Grade 10 — MYP 5" },
    attempts: [],
  },
];

export function TeacherWorkspaceHarness() {
  // Fixed clock so the suite asserts words, not "3 hours ago" drifting.
  const model = deriveWorkspace(WORKSPACE_FIXTURE as never, new Date("2026-12-01T10:00:00Z"));
  return (
    <div data-harness="teacher-workspace" className="grid gap-4 lg:grid-cols-2">
      <WorkspaceQueue model={model} />
      <div className="grid gap-4">
        <WorkspaceLive model={model} />
        <WorkspaceUpcoming model={model} />
        <WorkspaceActions
          actions={[
            { label: "New examination", href: "/dashboard/exams/new", hint: "Schedule a timed, server-owned sitting" },
            { label: "New question", href: "/dashboard/questions/new", hint: "Author into the subject bank" },
            { label: "Question bank", href: "/dashboard/questions", hint: "Find and reuse existing questions" },
            { label: "Results & grading", href: "/dashboard/results", hint: "Mark, validate and publish" },
          ]}
        />
      </div>
    </div>
  );
}

export function TeacherWorkspaceEmptyHarness() {
  const model = deriveWorkspace([], new Date("2026-12-01T10:00:00Z"));
  return (
    <div data-harness="teacher-workspace-empty" className="grid gap-4 lg:grid-cols-2">
      <WorkspaceQueue model={model} />
      <WorkspaceLive model={model} />
    </div>
  );
}
