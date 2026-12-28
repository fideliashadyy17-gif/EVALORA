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
import { QuestionRunner } from "@/components/QuestionRunner";
import { DiagramEditorDialog } from "@/components/editor/DiagramEditorDialog";
import { CalculatorLauncher } from "@/components/Calculator";
import { FormulaPanel } from "@/app/take-exam/[attemptId]/FormulaPanel";
import { publicIbInteractive, type IbInteractiveConfig } from "@/lib/ibInteractive";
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
import { AiPhrasing } from "@/app/dashboard/exams/[id]/insights/AiPhrasing";
import { buildMarkingQueue } from "@/lib/markingQueue";
import { GradingScriptView } from "@/components/grading/GradingScriptView";
import { GradebookTable, StudentRecordView, ClassOverview } from "@/components/academic/GradebookView";
import { buildGradebook } from "@/lib/gradebook";
import { HandinPanel } from "@/components/assessments/HandinPanel";
import { buildHandins } from "@/lib/assessmentHandins";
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
      <div data-harness="video-clip">
        <VideoEmbedPlayer
          attrs={{ provider: "youtube", videoId: "aqz-KE-bpKQ", start: 30, end: 90, title: "Clipped clip" }}
        />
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

export function GradingScriptHarness() {
  // Synthetic but realistic: three scripts, the second one half-marked, so the
  // suite can assert the "needs a first mark" badge, the auto-scored label, the
  // next-script link and the empty-tail message all at once.
  const attempts = [
    {
      id: "attempt-1",
      status: "submitted",
      submittedAt: "2026-12-01T09:00:00Z",
      startedAt: "2026-12-01T08:00:00Z",
      candidateName: "Awa Diallo",
      paperOrder: new Map([["q1", 0], ["q2", 1]]),
      answers: [
        { id: "a1", questionId: "q1", questionType: "open_ended", prompt: "Explain why the mean is affected by an outlier.", maxPoints: 6, isCorrect: null, pointsAwarded: null, markerNote: null },
        { id: "a2", questionId: "q2", questionType: "assess_parts", prompt: "Estimate the median from the curve.", maxPoints: 4, isCorrect: true, pointsAwarded: 3, markerNote: null },
      ],
    },
    {
      id: "attempt-2",
      status: "submitted",
      submittedAt: "2026-12-01T09:30:00Z",
      startedAt: "2026-12-01T08:30:00Z",
      candidateName: "Kwame Mensah",
      paperOrder: new Map([["q1", 0], ["q2", 1], ["q3", 2]]),
      answers: [
        { id: "b1", questionId: "q1", questionType: "open_ended", prompt: "Explain why the mean is affected by an outlier.", maxPoints: 6, isCorrect: true, pointsAwarded: 5, markerNote: "Good use of an example." },
        // Auto-scored from its typed parts: reviewable, never owed.
        { id: "b2", questionId: "q2", questionType: "assess_parts", prompt: "Estimate the median from the curve.", maxPoints: 4, isCorrect: true, pointsAwarded: 3, markerNote: null },
        { id: "b3", questionId: "q3", questionType: "open_ended", prompt: "Describe the spread of the two classes.", maxPoints: 4, isCorrect: null, pointsAwarded: null, markerNote: null },
      ],
    },
    {
      id: "attempt-3",
      status: "submitted",
      submittedAt: "2026-12-01T10:00:00Z",
      startedAt: "2026-12-01T09:00:00Z",
      candidateName: "Fatou Ndiaye",
      paperOrder: new Map([["q1", 0]]),
      answers: [
        { id: "c1", questionId: "q1", questionType: "open_ended", prompt: "Explain why the mean is affected by an outlier.", maxPoints: 6, isCorrect: null, pointsAwarded: null, markerNote: null },
      ],
    },
  ];
  const queue = buildMarkingQueue(attempts);
  const script = queue.scripts[1];
  const details = new Map(
    [
      ["b1", "The mean adds every value, so a single very large value pulls it upwards."],
      ["b2", "Class A has the wider interquartile range, so its marks are less consistent."],
      ["b3", "Class B's marks are more consistent because its range is smaller."],
    ].map(([id, text]) => [id, { answer: { text }, promptDoc: null, config: null }]),
  );
  return (
    <div data-harness="grading-script">
      <GradingScriptView
        exam={{ id: "exam-1", title: "Mathematics — Statistics", subjectName: "Mathematics", className: "Grade 9" }}
        queue={queue}
        script={script}
        index={1}
        submittedLabel="1 Dec 2026"
        details={details}
        canMark
        truncated={false}
        previous={queue.scripts[0]}
        nextOwed={queue.scripts[2]}
        feedback={{}}
        markAction={async () => {
          // The harness never posts; the real route binds the server action.
        }}
      />
    </div>
  );
}

export function GradingScriptCompleteHarness() {
  const attempts = [
    {
      id: "attempt-1",
      status: "submitted",
      submittedAt: "2026-12-01T09:00:00Z",
      startedAt: "2026-12-01T08:00:00Z",
      candidateName: "Awa Diallo",
      paperOrder: new Map([["q1", 0]]),
      answers: [
        { id: "a1", questionId: "q1", questionType: "open_ended", prompt: "Explain the effect of an outlier on the mean.", maxPoints: 6, isCorrect: true, pointsAwarded: 6, markerNote: null },
      ],
    },
  ];
  const queue = buildMarkingQueue(attempts);
  return (
    <div data-harness="grading-script-complete">
      <GradingScriptView
        exam={{ id: "exam-1", title: "Mathematics — Statistics", subjectName: "Mathematics", className: "Grade 9" }}
        queue={queue}
        script={queue.scripts[0]}
        index={0}
        submittedLabel="1 Dec 2026"
        details={new Map([["a1", { answer: { text: "It pulls the mean towards itself." }, promptDoc: null, config: null }]])}
        canMark
        truncated={false}
        previous={null}
        nextOwed={null}
        feedback={{}}
        markAction={async () => {
          // The harness never posts.
        }}
      />
    </div>
  );
}


const GB_ASSESSMENT = (over: Record<string, unknown> = {}) => ({
  id: "a1",
  title: "Homework 3",
  categoryKey: "homework",
  categoryLabel: "Homework",
  assessedOn: "2026-11-04",
  dueOn: "2026-11-08",
  submissionState: "returned",
  maxScore: 20,
  status: "published",
  subjectId: "s1",
  subjectName: "Mathematics",
  classId: "c1",
  className: "Grade 9",
  termLabel: "Term 1",
  contributionMethod: "direct_points",
  contributesToResult: true,
  contributionWeight: 0,
  ...over,
});

export function GradebookHarness() {
  // Three students, four assessments: one fully marked, one half marked, one draft
  // that a naive implementation would average, and one record-only mark. Every
  // rule the gradebook encodes is visible in this one grid.
  const gradebook = buildGradebook(
    [
      GB_ASSESSMENT({ id: "a1", title: "Homework 3", assessedOn: "2026-11-04" }),
      GB_ASSESSMENT({ id: "a2", title: "Class Test 1", categoryKey: "class_test", categoryLabel: "Class Test", assessedOn: "2026-11-12" }),
      GB_ASSESSMENT({ id: "a3", title: "Unit Project", categoryKey: "project", categoryLabel: "Project", assessedOn: "2026-11-20", status: "draft" }),
      GB_ASSESSMENT({ id: "a4", title: "Participation", categoryKey: "participation", categoryLabel: "Participation", assessedOn: "2026-11-25", contributionMethod: "record_only", contributesToResult: false }),
    ],
    [
      { assessmentId: "a1", studentId: "st1", score: 18, maxScore: 20, status: "recorded", comment: "Neat working.", criterionCode: null },
      { assessmentId: "a1", studentId: "st2", score: 11, maxScore: 20, status: "recorded", comment: null, criterionCode: null },
      { assessmentId: "a2", studentId: "st1", score: 14, maxScore: 20, status: "recorded", comment: null, criterionCode: null },
      { assessmentId: "a3", studentId: "st1", score: 20, maxScore: 20, status: "recorded", comment: null, criterionCode: null },
      { assessmentId: "a4", studentId: "st3", score: 2, maxScore: 20, status: "recorded", comment: null, criterionCode: null },
    ],
    [
      { id: "st1", name: "Awa Diallo", className: "Grade 9" },
      { id: "st2", name: "Kwame Mensah", className: "Grade 9" },
      { id: "st3", name: "Fatou Ndiaye", className: "Grade 9" },
    ],
  );
  return (
    <div data-harness="gradebook">
      <GradebookTable gradebook={gradebook} studentHref={(id) => `/dashboard/students/${id}`} />
    </div>
  );
}

export function StudentRecordHarness() {
  const gradebook = buildGradebook(
    [
      GB_ASSESSMENT({ id: "a1", title: "Homework 3", assessedOn: "2026-11-04" }),
      GB_ASSESSMENT({ id: "a2", title: "Class Test 1", categoryKey: "class_test", categoryLabel: "Class Test", assessedOn: "2026-11-12" }),
      GB_ASSESSMENT({ id: "a3", title: "Unit Project", categoryKey: "project", categoryLabel: "Project", assessedOn: "2026-11-20", status: "draft" }),
    ],
    [
      { assessmentId: "a1", studentId: "st1", score: 18, maxScore: 20, status: "recorded", comment: "Neat working.", criterionCode: null },
      { assessmentId: "a2", studentId: "st1", score: 13, maxScore: 20, status: "recorded", comment: "Show the method next time.", criterionCode: null },
    ],
    [{ id: "st1", name: "Awa Diallo", className: "Grade 9" }],
  );
  return (
    <div data-harness="student-record">
      <StudentRecordView record={gradebook.students[0]} gradebook={gradebook} assessmentHref={(id) => `/dashboard/assessments/${id}`} />
    </div>
  );
}

export function ClassOverviewHarness() {
  const gradebook = buildGradebook(
    [
      GB_ASSESSMENT({ id: "a1", title: "Homework 3", assessedOn: "2026-11-04" }),
      GB_ASSESSMENT({ id: "a2", title: "Class Test 1", categoryKey: "class_test", categoryLabel: "Class Test", assessedOn: "2026-11-12" }),
      GB_ASSESSMENT({ id: "a3", title: "Nothing marked", assessedOn: "2026-11-22" }),
    ],
    [
      { assessmentId: "a1", studentId: "st1", score: 18, maxScore: 20, status: "recorded", comment: null, criterionCode: null },
      { assessmentId: "a2", studentId: "st1", score: 14, maxScore: 20, status: "recorded", comment: null, criterionCode: null },
    ],
    [
      { id: "st1", name: "Awa Diallo", className: "Grade 9" },
      { id: "st2", name: "Kwame Mensah", className: "Grade 9" },
    ],
  );
  return (
    <div data-harness="class-overview">
      <ClassOverview
        gradebook={gradebook}
        className="Grade 9"
        classHref={(id) => `/dashboard/students/${id}`}
        marking={{ awaiting: 12, examCount: 3, firstHref: "/dashboard/exams/ex1/grade/at1", firstExamTitle: "Term 1 Paper" }}
      />
    </div>
  );
}

export function HandinPanelHarness() {
  // Five students and every state a teacher records. Awa handed in on time, Bruno
  // is late, Chloé has nothing recorded at all (which must read "expected", not
  // "missed"), Davi never handed in, and Esi's paper has been returned.
  const summary = buildHandins({
    students: [
      { id: "s1", name: "Awa Diallo" },
      { id: "s2", name: "Bruno Mensah" },
      { id: "s3", name: "Chloé Dossou" },
      { id: "s4", name: "Davi Sossou" },
      { id: "s5", name: "Esi Kponou" },
    ],
    records: [
      { studentId: "s1", studentName: "Awa Diallo", state: "submitted", handedInAt: "2026-11-24T16:00:00Z", returnedAt: null, note: null, updatedAt: null },
      { studentId: "s2", studentName: "Bruno Mensah", state: "late", handedInAt: "2026-11-27T09:12:00Z", returnedAt: null, note: "Bus late", updatedAt: null },
      { studentId: "s4", studentName: "Davi Sossou", state: "missed", handedInAt: null, returnedAt: null, note: null, updatedAt: null },
      { studentId: "s5", studentName: "Esi Kponou", state: "returned", handedInAt: "2026-11-23T10:00:00Z", returnedAt: "2026-11-30T10:00:00Z", note: null, updatedAt: null },
    ],
    dueOn: "2026-11-25",
    today: new Date("2026-12-01T09:00:00Z"),
  });
  return (
    <div data-harness="handin-panel">
      <HandinPanel assessmentId="a1" summary={summary} dueOn="2026-11-25" published={false} canEdit />
    </div>
  );
}

/**
 * The AI phrasing control, beside the computed plan it may re-word.
 *
 * What is being measured is what does NOT happen on render: no provider call, no
 * generated sentence, and no AI text anywhere near the computed plan until a
 * teacher asks for it.
 */
export function AiPhrasingHarness() {
  return (
    <div data-harness="ai-phrasing" className="p-6">
      <div data-testid="computed-plan" className="rounded-lg bg-cream p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Computed from the marks</p>
        <p className="text-sm text-evergreen-950">
          Re-teach &ldquo;Fractions&rdquo; from the questions the class actually got wrong.
        </p>
        <p className="text-xs text-evergreen-800">
          <strong>Check:</strong> Set a short topic check (3 questions) and target 40% correct.
        </p>
      </div>
      <AiPhrasing examId="harness-exam" planKeys={["remediate:topic:Fractions"]} />
    </div>
  );
}

/* ── M13: Premium IB MYP interactive layer ────────────────────────────────── */

export function IbPremiumHarness() {
  const [payload, setPayload] = useState<Record<string, unknown>>({});
  const config = publicIbInteractive(DEMO_IB_CONFIG)!;
  return (
    <div data-harness="ib-premium" data-harness-payload={JSON.stringify(payload)}>
      <QuestionRunner
        question={{
          quiz_question_id: "ib-premium",
          question_id: "ib-premium",
          type: "single_choice",
          prompt: "Solve 3x + 6 = 21 and choose the correct option.",
          prompt_doc: {
            type: "doc",
            content: [
              { type: "paragraph", content: [
                { type: "text", text: "x = " },
                { type: "ibBlank", attrs: { id: "b1", label: "x", width: 8, capacity: 1 } },
              ] },
            ],
          },
          points: 2,
          media_url: null,
          media_type: null,
          options: [
            { id: "o1", label: "x = 5" },
            { id: "o2", label: "x = 7" },
          ],
          ib: config,
        }}
        onAnswer={(next) => setPayload(next)}
      />
    </div>
  );
}

const DEMO_IB_CONFIG: IbInteractiveConfig = {
  version: 1,
  instructions: "Try the blank and the tile bank.",
  criterion: "A",
  autoMark: false,
  backgroundUrl: "",
  tokens: [
    { id: "t1", label: "5", kind: "number" },
    { id: "t2", label: "3", kind: "number" },
    { id: "t3", label: "÷", kind: "symbol" },
  ],
  slots: [
    { id: "b1", kind: "blank", label: "x", width: 8, capacity: 1, answer: "5" },
    { id: "d1", kind: "drop", label: "coefficient", width: 10, capacity: 1, token: "t1" },
    { id: "d2", kind: "drop", label: "reuse box", width: 10, capacity: 1, token: "t1" },
  ],
  hotspots: [],
  connections: [],
  settings: { allowReuse: true, distractors: true, partialCredit: true, showUndo: true, showReset: true },
};

export function FloatingToolsHarness() {
  const [calcOpen, setCalcOpen] = useState(false);
  const [formulasOpen, setFormulasOpen] = useState(false);
  const sheet = {
    version: 1 as const,
    exam_id: "ib-premium-harness",
    title: "IB MYP Formula Sheet",
    groups: [{ title: "Algebra", items: [{ latex: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}", note: "Quadratic formula" }] }],
  };
  return (
    <div className={calcOpen || formulasOpen ? "exam-tools-open" : ""}>
      <CalculatorLauncher
        draggable
        storageKey="harness-calculator"
        onVisibilityChange={setCalcOpen}
        kind="graphing"
      />
      <FormulaPanel
        sheet={sheet}
        storageKey="harness-formulas"
        draggable
        onVisibilityChange={setFormulasOpen}
      />
      <div className="exam-question-card mx-auto mt-4 max-w-3xl rounded-xl border bg-white p-6">
        <h2 className="font-semibold">Question workspace</h2>
        <p>The question text and answer area stay visible while the tools are open.</p>
      </div>
    </div>
  );
}

/**
 * Floating diagram editor + post-warning recovery harness.
 * Drives the real DiagramEditorDialog and QuestionRunner numeric interface.
 */
export function FloatingEditorHarness() {
  const [spec, setSpec] = useState<unknown>(null);
  const [answer, setAnswer] = useState<Record<string, unknown> | null>(null);
  const [warningOpen, setWarningOpen] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const question = {
    question_id: "harness-q5",
    quiz_question_id: "harness-q5",
    type: "numeric",
    points: 2,
    prompt: "Q5 — Enter the value of x (try 3,5, spaces or signs).",
    config: { numeric_answer: 7, tolerance: 0.01 },
    options: [],
    media_url: null,
    media_type: null,
  };
  return (
    <div
      data-harness="floating-editor"
      data-harness-payload={JSON.stringify({ spec, answer, warningOpen, savedCount })}
      className="min-h-screen bg-cream p-4"
    >
      <div className="exam-question-card mx-auto max-w-3xl rounded-xl border bg-white p-6">
        <h2 className="font-semibold">Question 5 — visible while the graph editor is open</h2>
        <p className="mb-4 text-xs text-ink-soft">The graph tool is a small movable window, never a full-screen blocker.</p>
        {warningOpen && (
          <div role="alert" data-testid="integrity-warning" className="mb-4 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm">
            <p>The assessment window lost focus.</p>
            <p className="text-xs">Your answers are safe and saved. This notice does not lock your paper.</p>
            <button
              type="button"
              data-testid="integrity-warning-continue"
              onClick={() => setWarningOpen(false)}
              className="mt-2 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-bold text-white"
            >
              Continue answering
            </button>
          </div>
        )}
        <button
          type="button"
          data-testid="harness-show-warning"
          onClick={() => setWarningOpen(true)}
          className="mb-4 rounded-lg border px-3 py-1.5 text-xs font-semibold"
        >
          Simulate integrity warning
        </button>
        <QuestionRunner
          question={question}
          initial={answer}
          autosave
          onAnswer={(payload) => { setAnswer(payload); setSavedCount((n) => n + 1); }}
          submitLabel="Save answer"
        />
      </div>
      <DiagramEditorDialog
        kind="graph"
        initial={spec}
        onSave={setSpec}
        onClose={() => { /* close keeps the draft in the floating window */ }}
      />
    </div>
  );
}
