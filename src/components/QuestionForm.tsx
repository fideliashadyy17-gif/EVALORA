"use client";

import { RichContentEditor, type UploadResult } from "@/components/editor/RichContentEditor";
import { RichContent } from "@/components/RichContent";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { QUESTION_TYPES } from "@/lib/brand";
import {
  DragDropEditor, ImageLabelingEditor, HotspotEditor, TableCompletionEditor,
  DocumentBasedEditor, StructuredMarksEditor,
  type DragZoneState, type DragItemState, type MarkerState, type RegionState,
  type TableCellEditor, type StructuredMarkRuleState,
} from "@/components/interactive/editors";
import { normaliseStructuredRules } from "@/lib/scoring";
import { presetForSubject, SUBJECT_PRESETS } from "@/lib/subjectToolPresets";
import { QuestionDesignPanel } from "@/components/QuestionDesignPanel";
import {
  DEFAULT_STUDIO_CONFIG,
  SUPPORTED_DIFFICULTY_LEVELS,
  isTypeStillEnabled,
  type QuestionStudioClientConfig,
} from "@/lib/questionStudioClient";
import {
  designClassNames,
  designCssVariables,
  designToStorage,
  effectiveDesign,
  formatQuestionNumber,
  type QuestionDesign,
} from "@/lib/questionDesign";
import { RESPONSE_TOOLS } from "@/lib/responseTools";
import { emptyGraphSpec } from "@/lib/graphSpec";
import { emptyGeometrySpec } from "@/lib/geometrySpec";
import { STATS_CHART_LABELS, STATS_CHART_TYPES, emptyStatsSpec, type StatsChartType } from "@/lib/statsSpec";
import { emptyDataTableSpec, normaliseDataTableSpec } from "@/lib/dataTableSpec";
import { emptyVennSpec, normaliseVennSpec } from "@/lib/vennSpec";
import { emptyProbabilityTreeSpec, normaliseProbabilityTreeSpec } from "@/lib/probabilityTreeSpec";
import { emptyStemLeafSpec, normaliseStemLeafSpec } from "@/lib/stemLeafSpec";
import { docIsEmpty, docToLabel, docToPlainText, emptyDoc, textToDoc, type RichDoc } from "@/lib/content";
import { unsupportedRichContent } from "@/lib/editorCompatibility";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { withQueryParam } from "@/lib/returnTo";

export interface QuestionFormOption {
  label: string;
  is_correct: boolean;
  content_doc?: RichDoc | null;
}

export interface QuestionFormValues {
  id?: string;
  organization_id?: string;
  type: string;
  prompt: string;
  prompt_doc?: RichDoc | null;
  explanation?: string;
  explanation_doc?: RichDoc | null;
  points: number;
  difficulty: string;
  topic?: string;
  status: string;
  category_id?: string | null;
  class_id?: string | null;
  subject_id?: string | null;
  curriculum?: string | null;
  curriculum_course?: string | null;
  subtopic?: string | null;
  source_reference?: string | null;
  source_url?: string | null;
  config?: Record<string, unknown>;
  options: QuestionFormOption[];
  /**
   * Set only when this NEW question was started from a Question Studio template.
   * The save action uses it to count one real use; editing an existing question
   * never carries it, so a template's usage count reflects creations only.
   */
  template_id?: string | null;
}

export type QuestionSaveFn = (
  input: QuestionFormValues,
) => Promise<{ ok?: boolean; id?: string; error?: string }>;

interface OptState {
  doc: RichDoc;
  label: string;
  is_correct: boolean;
}

type AssessPartKind = "numeric" | "text" | "expression";

/** Draft-friendly form state for a typed, auto-marked multi-part question. */
interface AssessPartState {
  clientKey: string;
  id: string;
  label: string;
  prompt: string;
  kind: AssessPartKind;
  points: string;
  unit: string;
  placeholder: string;
  numericAnswer: string;
  tolerance: string;
  accepted: string;
  hintOne: string;
  hintTwo: string;
  strand: string;
  keywordGroups: string;
  minKeywordGroups: string;
}

const CHOICE_TYPES = ["single_choice", "multiple_select", "true_false", "poll"];
const LABEL_TYPES = ["short_answer", "ordering"];
const PART_ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz";

function partIdFor(index: number) {
  return PART_ID_ALPHABET[index] ?? `part-${index + 1}`;
}

function initialAssessPart(raw: unknown, index: number): AssessPartState {
  const part = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const kind: AssessPartKind = part.kind === "numeric" || part.kind === "expression" ? part.kind : "text";
  const hints = Array.isArray(part.hints) ? part.hints : [];
  const accepted = Array.isArray(part.accepted)
    ? part.accepted.filter((item): item is string => typeof item === "string").join("\n")
    : "";
  const keywordGroups = Array.isArray(part.keywords)
    ? part.keywords
      .filter((group): group is unknown[] => Array.isArray(group))
      .map((group) => group.filter((word): word is string => typeof word === "string").join(" | "))
      .join("\n")
    : "";
  const id = typeof part.id === "string" && part.id.trim() ? part.id.trim() : partIdFor(index);
  return {
    clientKey: typeof part.clientKey === "string" && part.clientKey ? part.clientKey : `part-key-${index}-${id}`,
    id,
    label: typeof part.label === "string" && part.label.trim() ? part.label : `(${id})`,
    prompt: typeof part.prompt === "string" ? part.prompt : "",
    kind,
    points: part.points == null ? "1" : String(part.points),
    unit: typeof part.unit === "string" ? part.unit : "",
    placeholder: typeof part.placeholder === "string" ? part.placeholder : "",
    numericAnswer: part.answer == null ? "" : String(part.answer),
    tolerance: part.tolerance == null ? "0" : String(part.tolerance),
    accepted,
    hintOne: typeof hints[0] === "string" ? hints[0] : "",
    hintTwo: typeof hints[1] === "string" ? hints[1] : "",
    strand: typeof part.strand === "string" ? part.strand : "",
    keywordGroups,
    minKeywordGroups: part.minKeywordGroups == null ? "" : String(part.minKeywordGroups),
  };
}

/**
 * One unified question authoring form used by the Question Bank (workspace),
 * the Super Admin console, and — through quizzes — live competitions and
 * examinations. Prompt, every choice option and the explanation use the full
 * three-mode mathematical editor; short-answer/ordering keep exact-text
 * fields because their scoring compares canonical strings.
 */
/** Numbered section heading inside the authoring card — quiet, structural, cheap to scan. */
function SectionHeading({ index, title, hint }: { index: string; title: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-evergreen-900/10 pb-2">
      <span className="font-display text-[11px] font-bold tracking-[0.2em] text-evergreen-700">{index}</span>
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-evergreen-900">{title}</h3>
      {hint && <span className="text-[11px] text-ink-soft">{hint}</span>}
    </div>
  );
}

export function QuestionForm({
  initial,
  categories,
  save,
  uploadImage,
  successHref,
  returnTo = null,
  organizationId,
  classOptions,
  subjectOptions,
  curriculumOptions,
  studio = DEFAULT_STUDIO_CONFIG,
}: {
  initial?: Partial<QuestionFormValues> & { id?: string };
  categories: { id: string; name: string }[];
  save: QuestionSaveFn;
  uploadImage?: (formData: FormData) => Promise<UploadResult>;
  successHref: string;
  /**
   * Optional validated internal path to return to after a successful save
   * (e.g. the paper builder the teacher authorised from). The question id is
   * appended as `?authored=<id>`. Ignored when "Save & add another" is used —
   * that flow stays in the editor by design. Callers must validate with
   * safeReturnTo; this component trusts it only for routing, never for data.
   */
  returnTo?: string | null;
  organizationId?: string;
  classOptions?: { id: string; name: string }[];
  subjectOptions?: { id: string; name: string }[];
  curriculumOptions?: { key: string; name: string }[];
  /**
   * Question Studio configuration resolved on the server from the Platform
   * Control Center (question_studio namespace): which types authors may create,
   * the difficulty vocabulary, and the design defaults applied to a newly
   * authored question. Defaults to the shipped configuration so the editor
   * still works when a caller has not resolved it.
   */
  studio?: QuestionStudioClientConfig;
}) {
  const router = useRouter();
  const [type, setType] = useState<string>(initial?.type ?? "single_choice");
  const [promptDoc, setPromptDoc] = useState<RichDoc>(
    () => initial?.prompt_doc ?? textToDoc(initial?.prompt ?? ""),
  );
  const [explanationDoc, setExplanationDoc] = useState<RichDoc>(
    () => initial?.explanation_doc ?? textToDoc(initial?.explanation ?? ""),
  );
  const [points, setPoints] = useState<number>(initial?.points ?? 1);
  const [difficulty, setDifficulty] = useState<string>(initial?.difficulty ?? "medium");
  const [topic, setTopic] = useState(initial?.topic ?? "");
  const [status, setStatus] = useState<string>(initial?.status ?? "draft");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [classId, setClassId] = useState(initial?.class_id ?? "");
  const [subjectId, setSubjectId] = useState(initial?.subject_id ?? "");
  const [curriculum, setCurriculum] = useState(initial?.curriculum ?? "");
  const [curriculumCourse, setCurriculumCourse] = useState(initial?.curriculum_course ?? "");
  const [subtopic, setSubtopic] = useState(initial?.subtopic ?? "");
  const [sourceReference, setSourceReference] = useState(initial?.source_reference ?? "");
  const [sourceUrl, setSourceUrl] = useState(initial?.source_url ?? "");
  const cfg = (initial?.config ?? {}) as Record<string, unknown>;
  /**
   * Appearance for this question. A question that already carries a `config.design`
   * snapshot keeps it (so editing a platform default can never restyle published
   * content); a new question starts from the Question Studio defaults resolved on
   * the server, which is what makes those settings real.
   */
  const [design, setDesign] = useState<QuestionDesign>(() => effectiveDesign(cfg.design, studio.design));
  const [numericAnswer, setNumericAnswer] = useState(String(cfg.numeric_answer ?? ""));
  const [tolerance, setTolerance] = useState(String(cfg.tolerance ?? "0"));
  const [mediaUrl, setMediaUrl] = useState(String(cfg.media_url ?? ""));
  const [mediaType, setMediaType] = useState(String(cfg.media_type ?? "image"));
  const [markingCriteria, setMarkingCriteria] = useState(String(cfg.marking_criteria ?? ""));
  const [assessParts, setAssessParts] = useState<AssessPartState[]>(() => (
    Array.isArray(cfg.parts) ? cfg.parts.slice(0, 12).map(initialAssessPart) : []
  ));
  const interactiveCfg = (key: string) => (cfg[key] && typeof cfg[key] === "object" && !Array.isArray(cfg[key]) ? cfg[key] as Record<string, unknown> : {});
  const dragDropCfg = interactiveCfg("drag_drop");
  const imageLabelingCfg = interactiveCfg("image_labeling");
  const hotspotCfg = interactiveCfg("hotspot");
  const tableCompletionCfg = interactiveCfg("table_completion");
  const documentBasedCfg = interactiveCfg("document_based");
  const [dragZones, setDragZones] = useState<DragZoneState[]>(() => (
    Array.isArray(dragDropCfg.zones)
      ? (dragDropCfg.zones as Record<string, unknown>[]).slice(0, 8).map((zone, index) => ({
          clientKey: `zone-${index}-${String(zone.id ?? index)}`,
          id: typeof zone.id === "string" ? zone.id : `zone-${index + 1}`,
          label: typeof zone.label === "string" ? zone.label : "",
        }))
      : [{ clientKey: "zone-0", id: "zone-1", label: "" }]
  ));
  const [dragItems, setDragItems] = useState<DragItemState[]>(() => (
    Array.isArray(dragDropCfg.items)
      ? (dragDropCfg.items as Record<string, unknown>[]).slice(0, 24).map((item, index) => ({
          clientKey: `item-${index}-${String(item.id ?? index)}`,
          id: typeof item.id === "string" ? item.id : `item-${index + 1}`,
          label: typeof item.label === "string" ? item.label : "",
          zone: typeof item.zone === "string" ? item.zone : "",
        }))
      : [{ clientKey: "item-0", id: "item-1", label: "", zone: "" }]
  ));
  const [labelImageUrl, setLabelImageUrl] = useState(String(imageLabelingCfg.image_url ?? ""));
  const [markers, setMarkers] = useState<MarkerState[]>(() => (
    Array.isArray(imageLabelingCfg.markers)
      ? (imageLabelingCfg.markers as Record<string, unknown>[]).slice(0, 30).map((marker, index) => ({
          clientKey: `marker-${index}-${String(marker.id ?? index)}`,
          id: typeof marker.id === "string" ? marker.id : `marker-${index + 1}`,
          x: Number.isFinite(Number(marker.x)) ? Number(marker.x) : 50,
          y: Number.isFinite(Number(marker.y)) ? Number(marker.y) : 50,
          answer: typeof marker.answer === "string" ? marker.answer : "",
        }))
      : []
  ));
  const [hotspotImageUrl, setHotspotImageUrl] = useState(String(hotspotCfg.image_url ?? ""));
  const [regions, setRegions] = useState<RegionState[]>(() => (
    Array.isArray(hotspotCfg.regions)
      ? (hotspotCfg.regions as Record<string, unknown>[]).slice(0, 20).map((region, index) => ({
          clientKey: `region-${index}-${String(region.id ?? index)}`,
          id: typeof region.id === "string" ? region.id : `region-${index + 1}`,
          x: Number.isFinite(Number(region.x)) ? Number(region.x) : 50,
          y: Number.isFinite(Number(region.y)) ? Number(region.y) : 50,
          r: Number.isFinite(Number(region.r)) ? Number(region.r) : 8,
        }))
      : []
  ));
  const [hotspotCorrect, setHotspotCorrect] = useState<string[]>(
    Array.isArray(hotspotCfg.correct) ? (hotspotCfg.correct as unknown[]).filter((v): v is string => typeof v === "string") : [],
  );
  const [hotspotMultiple, setHotspotMultiple] = useState(hotspotCfg.multiple === true);
  const [hotspotRadius, setHotspotRadius] = useState(10);
  const [tableHeaders, setTableHeaders] = useState<string[]>(() => (
    Array.isArray(tableCompletionCfg.headers) && tableCompletionCfg.headers.length
      ? (tableCompletionCfg.headers as unknown[]).slice(0, 10).map((header) => String(header ?? ""))
      : ["Column 1", "Column 2"]
  ));
  const [completionRows, setCompletionRows] = useState<TableCellEditor[][]>(() => (
    Array.isArray(tableCompletionCfg.rows) && tableCompletionCfg.rows.length
      ? (tableCompletionCfg.rows as Record<string, unknown>[][]).slice(0, 30).map((row) =>
          (Array.isArray(row) ? row : []).slice(0, 10).map((cell) => {
            if (cell && typeof cell === "object" && (cell as Record<string, unknown>).kind === "blank") {
              const answers = Array.isArray((cell as Record<string, unknown>).answers)
                ? ((cell as Record<string, unknown>).answers as unknown[]).filter((a): a is string => typeof a === "string").join("\n")
                : "";
              return { kind: "blank" as const, text: "", answers };
            }
            return { kind: "text" as const, text: cell && typeof cell === "object" ? String((cell as Record<string, unknown>).text ?? "") : "", answers: "" };
          }))
      : [
          [{ kind: "text" as const, text: "", answers: "" }, { kind: "blank" as const, text: "", answers: "" }],
        ]
  ));
  const [docText, setDocText] = useState(String(documentBasedCfg.document ?? ""));
  const [docImageUrl, setDocImageUrl] = useState(String(documentBasedCfg.image_url ?? ""));
  const [structuredMarks, setStructuredMarks] = useState<StructuredMarkRuleState[]>(() => (
    normaliseStructuredRules(cfg.structured_marks).map((rule) => ({
      id: rule.id,
      label: rule.label,
      tool: rule.tool,
      mode: rule.mode,
      points: String(rule.points),
      tolerance: rule.tolerance == null ? "" : String(rule.tolerance),
      pointsList: Array.isArray(rule.expected?.points)
        ? (rule.expected.points as Record<string, unknown>[]).map((point) => ({ x: String(point?.x ?? ""), y: String(point?.y ?? "") }))
        : [],
      segmentsList: Array.isArray(rule.expected?.segments)
        ? (rule.expected.segments as Record<string, unknown>[]).map((segment) => ({ x1: String(segment?.x1 ?? ""), y1: String(segment?.y1 ?? ""), x2: String(segment?.x2 ?? ""), y2: String(segment?.y2 ?? "") }))
        : [],
    }))
  ));
  const rawTools = cfg.response_tools;
  const [toolMode, setToolMode] = useState<"auto" | "custom">(Array.isArray(rawTools) && rawTools.length ? "custom" : "auto");
  const [responseTools, setResponseTools] = useState<string[]>(
    Array.isArray(rawTools) && rawTools.length ? rawTools.filter((v): v is string => typeof v === "string") : ["rich_text", "math", "table"],
  );
  const rawGraph = (cfg.response_graph ?? {}) as Record<string, unknown>;
  const graphDomain = (rawGraph.starter as { domain?: Record<string, unknown> } | undefined)?.domain ?? {};
  const [graphTitle, setGraphTitle] = useState(String(rawGraph.title ?? "Your graph"));
  const [graphInstructions, setGraphInstructions] = useState(String(rawGraph.instructions ?? ""));
  const [graphAllowFunctions, setGraphAllowFunctions] = useState(rawGraph.allow_functions !== false);
  const [graphXMin, setGraphXMin] = useState(String(graphDomain.xMin ?? -10));
  const [graphXMax, setGraphXMax] = useState(String(graphDomain.xMax ?? 10));
  const [graphYMin, setGraphYMin] = useState(String(graphDomain.yMin ?? -8));
  const [graphYMax, setGraphYMax] = useState(String(graphDomain.yMax ?? 8));
  const rawGeometry = (cfg.response_geometry ?? {}) as Record<string, unknown>;
  const geometryDomain = (rawGeometry.starter as { domain?: Record<string, unknown> } | undefined)?.domain ?? {};
  const [geometryTitle, setGeometryTitle] = useState(String(rawGeometry.title ?? "Your construction"));
  const [geometryInstructions, setGeometryInstructions] = useState(String(rawGeometry.instructions ?? ""));
  const [geometryXMin, setGeometryXMin] = useState(String(geometryDomain.xMin ?? -6));
  const [geometryXMax, setGeometryXMax] = useState(String(geometryDomain.xMax ?? 6));
  const [geometryYMin, setGeometryYMin] = useState(String(geometryDomain.yMin ?? -4));
  const [geometryYMax, setGeometryYMax] = useState(String(geometryDomain.yMax ?? 4));
  const rawVenn = (cfg.response_venn ?? {}) as Record<string, unknown>;
  const vennStarter = (rawVenn.starter ?? {}) as Record<string, unknown>;
  const [vennTitle, setVennTitle] = useState(String(rawVenn.title ?? "Your Venn diagram"));
  const [vennInstructions, setVennInstructions] = useState(
    String(rawVenn.instructions ?? "Write each region's count inside the region."),
  );
  const [vennSets, setVennSets] = useState<"2" | "3">(Number(vennStarter.sets) === 3 ? "3" : "2");
  const [vennLabels, setVennLabels] = useState(
    Array.isArray(vennStarter.labels) ? (vennStarter.labels as unknown[]).map(String).slice(0, 3) : ["A", "B", "C"],
  );
  const [vennUniversalLabel, setVennUniversalLabel] = useState(String(vennStarter.universalLabel ?? "ξ"));
  const [vennFixSets, setVennFixSets] = useState(rawVenn.allow_set_change === false);
  const [vennItems, setVennItems] = useState(() => Array.isArray(vennStarter.items)
    ? (vennStarter.items as unknown[]).flatMap((item) => item && typeof item === "object" && typeof (item as { label?: unknown }).label === "string"
      ? [(item as { label: string }).label] : []).join("\n")
    : "");
  const rawProbabilityTree = (cfg.response_probability_tree ?? {}) as Record<string, unknown>;
  const rawProbabilityTreeStarter = (rawProbabilityTree.starter ?? {}) as Record<string, unknown>;
  const [probabilityTreeTitle, setProbabilityTreeTitle] = useState(String(rawProbabilityTree.title ?? "Your probability tree"));
  const [probabilityTreeInstructions, setProbabilityTreeInstructions] = useState(String(rawProbabilityTree.instructions ?? ""));
  const [probabilityTreeRootLabel, setProbabilityTreeRootLabel] = useState(String(rawProbabilityTreeStarter.rootLabel ?? "Start"));
  const [probabilityTreeAllowStructure, setProbabilityTreeAllowStructure] = useState(rawProbabilityTree.allow_structure !== false);
  const rawStemLeaf = (cfg.response_stem_leaf ?? {}) as Record<string, unknown>;
  const rawStemLeafStarter = (rawStemLeaf.starter ?? {}) as Record<string, unknown>;
  const [stemLeafTitle, setStemLeafTitle] = useState(String(rawStemLeaf.title ?? "Your stem-and-leaf diagram"));
  const [stemLeafInstructions, setStemLeafInstructions] = useState(String(rawStemLeaf.instructions ?? ""));
  const [stemLeafLayout, setStemLeafLayout] = useState<"standard" | "back_to_back">(rawStemLeafStarter.layout === "back_to_back" ? "back_to_back" : "standard");
  const [stemLeafStemLabel, setStemLeafStemLabel] = useState(String(rawStemLeafStarter.stemLabel ?? "Stem"));
  const [stemLeafLeafLabel, setStemLeafLeafLabel] = useState(String(rawStemLeafStarter.leafLabel ?? "Leaf"));
  const [stemLeafLeftLeafLabel, setStemLeafLeftLeafLabel] = useState(String(rawStemLeafStarter.leftLeafLabel ?? "Left leaves"));
  const [stemLeafRightLeafLabel, setStemLeafRightLeafLabel] = useState(String(rawStemLeafStarter.rightLeafLabel ?? "Right leaves"));
  const [stemLeafKey, setStemLeafKey] = useState(String(rawStemLeafStarter.key ?? "Key: 4 | 7 means 47"));
  const [nextTimeHint, setNextTimeHint] = useState(String(cfg.next_time_hint ?? ""));
  const rawStats = (cfg.response_stats ?? {}) as Record<string, unknown>;
  const rawStatsStarter = (rawStats.starter ?? {}) as { values?: unknown; chart?: unknown };
  const [statsTitle, setStatsTitle] = useState(String(rawStats.title ?? "Your statistics chart"));
  const [statsInstructions, setStatsInstructions] = useState(String(rawStats.instructions ?? ""));
  const [statsChart, setStatsChart] = useState(String(rawStats.chart ?? "any"));
  const [statsValues, setStatsValues] = useState(
    Array.isArray(rawStatsStarter.values) ? rawStatsStarter.values.join(", ") : "",
  );
  const rawTable = (cfg.response_data_table ?? {}) as Record<string, unknown>;
  const rawTableStarter = (rawTable.starter ?? {}) as {
    columns?: unknown;
    rows?: unknown;
    rowHeaders?: unknown;
  };
  const [tableTitle, setTableTitle] = useState(String(rawTable.title ?? "Your data table"));
  const [tableInstructions, setTableInstructions] = useState(String(rawTable.instructions ?? ""));
  const [tableColumns, setTableColumns] = useState(
    Array.isArray(rawTableStarter.columns) ? rawTableStarter.columns.join(", ") : "Item, Value",
  );
  const [tableRows, setTableRows] = useState(
    Array.isArray(rawTableStarter.rows)
      ? (rawTableStarter.rows as unknown[][]).map((row) => row.map((cell) => String(cell ?? "")).join(" | ")).join("\n")
      : "\n\n\n",
  );
  const [tableRowHeaders, setTableRowHeaders] = useState(Boolean(rawTableStarter.rowHeaders));
  const [responseRequirement, setResponseRequirement] = useState(String(cfg.response_requirement ?? "any"));
  const [responseGuidance, setResponseGuidance] = useState(String(cfg.response_guidance ?? ""));
  const [pairs, setPairs] = useState<{ left: string; right: string }[]>(
    (cfg.pairs as { left: string; right: string }[]) ?? [{ left: "", right: "" }, { left: "", right: "" }],
  );
  const [options, setOptions] = useState<OptState[]>(() =>
    initial?.options?.length
      ? initial.options.map((o) => ({
          doc: o.content_doc ?? textToDoc(o.label),
          label: o.label,
          is_correct: o.is_correct,
        }))
      : [
          { doc: emptyDoc(), label: "", is_correct: true },
          { doc: emptyDoc(), label: "", is_correct: false },
          { doc: emptyDoc(), label: "", is_correct: false },
          { doc: emptyDoc(), label: "", is_correct: false },
        ],
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Preview width: candidates take examinations on laptops and phones. */
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "phone">("desktop");
  const [busy, setBusy] = useState(false);
  /** Template usage is consumed by the first successful save; "Save & add another" must not count again. */
  const templateIdRef = useRef<string | null>(initial?.template_id ?? null);

  const upload = uploadImage
    ? async (file: File): Promise<UploadResult> => {
        const fd = new FormData();
        fd.set("file", file);
        if (organizationId) fd.set("organization_id", organizationId);
        return uploadImage(fd);
      }
    : undefined;

  /**
   * Clear only the content of the question, keeping the classification an
   * author sets once for a batch (type, status, marks, difficulty, subject,
   * class, curriculum, topic metadata, media-independent sourcing, design).
   */
  function resetToBlankForNext() {
    setPromptDoc(emptyDoc());
    setExplanationDoc(emptyDoc());
    setNumericAnswer("");
    setTolerance("0");
    setMediaUrl("");
    setMediaType("image");
    setMarkingCriteria("");
    setAssessParts([]);
    setDragZones([{ clientKey: "zone-0", id: "zone-1", label: "" }]);
    setDragItems([{ clientKey: "item-0", id: "item-1", label: "", zone: "" }]);
    setLabelImageUrl("");
    setMarkers([]);
    setHotspotImageUrl("");
    setRegions([]);
    setHotspotCorrect([]);
    setHotspotMultiple(false);
    setHotspotRadius(10);
    setTableHeaders(["Column 1", "Column 2"]);
    setCompletionRows([[{ kind: "text", text: "", answers: "" }, { kind: "blank", text: "", answers: "" }]]);
    setDocText("");
    setDocImageUrl("");
    setStructuredMarks([]);
    setToolMode("auto");
    setResponseTools(["rich_text", "math", "table"]);
    setGraphTitle("Your graph");
    setGraphInstructions("");
    setGraphAllowFunctions(true);
    setGraphXMin("-10"); setGraphXMax("10"); setGraphYMin("-8"); setGraphYMax("8");
    setGeometryTitle("Your construction");
    setGeometryInstructions("");
    setGeometryXMin("-6"); setGeometryXMax("6"); setGeometryYMin("-4"); setGeometryYMax("4");
    setVennTitle("Your Venn diagram");
    setVennInstructions("Write each region's count inside the region.");
    setVennSets("2"); setVennLabels(["A", "B", "C"]); setVennUniversalLabel("ξ");
    setVennFixSets(false); setVennItems("");
    setProbabilityTreeTitle("Your probability tree");
    setProbabilityTreeInstructions("");
    setProbabilityTreeRootLabel("Start");
    setProbabilityTreeAllowStructure(true);
    setStemLeafTitle("Your stem-and-leaf diagram");
    setStemLeafInstructions("");
    setStemLeafLayout("standard");
    setStemLeafStemLabel("Stem"); setStemLeafLeafLabel("Leaf");
    setStemLeafLeftLeafLabel("Left leaves"); setStemLeafRightLeafLabel("Right leaves");
    setStemLeafKey("Key: 4 | 7 means 47");
    setNextTimeHint("");
    setStatsTitle("Your statistics chart");
    setStatsInstructions(""); setStatsChart("any"); setStatsValues("");
    setTableTitle("Your data table");
    setTableInstructions(""); setTableColumns("Item, Value"); setTableRows("\n\n\n"); setTableRowHeaders(false);
    setResponseRequirement("any");
    setResponseGuidance("");
    setPairs([{ left: "", right: "" }, { left: "", right: "" }]);
    setOptions([
      { doc: emptyDoc(), label: "", is_correct: true },
      { doc: emptyDoc(), label: "", is_correct: false },
      { doc: emptyDoc(), label: "", is_correct: false },
      { doc: emptyDoc(), label: "", is_correct: false },
    ]);
  }

  // Cmd/Ctrl+Enter saves; Cmd/Ctrl+Shift+Enter saves and starts the next question.
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== "Enter") return;
      event.preventDefault();
      void submitRef.current(event.shiftKey);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  function setOpt(i: number, patch: Partial<OptState>) {
    setOptions((prev) => prev.map((o, idx) => (idx === i ? { ...o, ...patch } : o)));
  }

  function setAssessPart(index: number, patch: Partial<AssessPartState>) {
    setAssessParts((previous) => previous.map((part, current) => current === index ? { ...part, ...patch } : part));
  }

  function addAssessPart() {
    setAssessParts((previous) => [...previous, initialAssessPart({}, previous.length)]);
  }

  async function submit(addAnother = false) {
    const originalDocs = [initial?.prompt_doc, initial?.explanation_doc, ...(initial?.options ?? []).map((option) => option.content_doc)];
    const unsupported = originalDocs.flatMap((doc) => unsupportedRichContent(doc));
    if (unsupported.length) {
      setError(`This question contains content this editor cannot safely edit (${[...new Set(unsupported)].join(", ")}). Saving is blocked to protect the original; use its original authoring workflow.`);
      return;
    }
    setNotice(null);
    setBusy(true);
    setError(null);
    const prompt = docToPlainText(promptDoc);
    if (!prompt && docIsEmpty(promptDoc)) {
      setError("Write the question first.");
      setBusy(false);
      return;
    }
    // Retain settings owned by other authoring flows (including imported or
    // published question data). Only replace fields this form actually edits.
    const config: Record<string, unknown> = { ...cfg };
    delete config.media_url;
    delete config.media_type;
    delete config.marking_criteria;
    delete config.next_time_hint;
    if (type === "open_ended" || type === "assess_parts" || type === "graph_based" || type === "document_based") {
      delete config.response_tools;
      delete config.response_requirement;
      delete config.response_guidance;
    }
    // Interactive formats: drop stale configuration whenever it does not
    // belong to the current type, then re-assemble from the editors.
    delete config.drag_drop;
    delete config.image_labeling;
    delete config.hotspot;
    delete config.table_completion;
    delete config.document_based;
    if (type !== "open_ended" && type !== "assess_parts" && type !== "graph_based" && type !== "document_based") {
      delete config.structured_marks;
    }
    if (mediaUrl.trim()) {
      config.media_url = mediaUrl.trim();
      config.media_type = mediaType;
    }
    if (type === "numeric") {
      config.numeric_answer = parseFloat(numericAnswer);
      config.tolerance = parseFloat(tolerance) || 0;
      if (Number.isNaN(config.numeric_answer as number)) {
        setError("Enter the correct numeric answer.");
        setBusy(false);
        return;
      }
    }
    if (type === "drag_and_drop") {
      const zones = dragZones.map((zone) => ({ ...zone, label: zone.label.trim() })).filter((zone) => zone.label);
      const items = dragItems
        .map((item) => ({ ...item, label: item.label.trim() }))
        .filter((item) => item.label);
      const zoneIds = new Set(zones.map((zone) => zone.id));
      if (zones.length < 2) { setError("Drag-and-drop needs at least two named zones."); setBusy(false); return; }
      if (items.length < 2) { setError("Drag-and-drop needs at least two items."); setBusy(false); return; }
      if (items.some((item) => !item.zone || !zoneIds.has(item.zone))) { setError("Every item needs a correct zone."); setBusy(false); return; }
      config.drag_drop = {
        zones: zones.map(({ id: zid, label }) => ({ id: zid, label })),
        items: items.map(({ id: iid, label, zone }) => ({ id: iid, label, zone })),
      };
    }
    if (type === "image_labeling") {
      const url = labelImageUrl.trim();
      const cleanMarkers = markers
        .map((marker) => ({ ...marker, answer: marker.answer.trim(), x: Math.min(100, Math.max(0, marker.x)), y: Math.min(100, Math.max(0, marker.y)) }))
        .filter((marker) => Number.isFinite(marker.x) && Number.isFinite(marker.y));
      if (!/^https?:\/\//i.test(url)) { setError("Enter an http(s) image URL for image labeling."); setBusy(false); return; }
      if (!cleanMarkers.length) { setError("Click the image to place at least one marker."); setBusy(false); return; }
      if (cleanMarkers.some((marker) => !marker.answer)) { setError("Every marker needs an accepted label."); setBusy(false); return; }
      config.image_labeling = {
        image_url: url,
        markers: cleanMarkers.map(({ id: mid, x, y, answer }) => ({ id: mid, x, y, answer })),
      };
    }
    if (type === "hotspot") {
      const url = hotspotImageUrl.trim();
      const cleanRegions = regions
        .map((region) => ({ ...region, x: Math.min(100, Math.max(0, region.x)), y: Math.min(100, Math.max(0, region.y)), r: Math.min(45, Math.max(2, region.r)) }))
        .filter((region) => Number.isFinite(region.x) && Number.isFinite(region.y) && Number.isFinite(region.r));
      if (!/^https?:\/\//i.test(url)) { setError("Enter an http(s) image URL for the hotspot."); setBusy(false); return; }
      if (!cleanRegions.length) { setError("Click the image to place at least one region."); setBusy(false); return; }
      const correctIds = hotspotCorrect.filter((id) => cleanRegions.some((region) => region.id === id));
      if (hotspotMultiple ? correctIds.length < 1 : correctIds.length !== 1) { setError(hotspotMultiple ? "Mark at least one correct region." : "Mark exactly one correct region."); setBusy(false); return; }
      config.hotspot = {
        image_url: url,
        regions: cleanRegions.map(({ id: rid, x, y, r }) => ({ id: rid, x, y, r })),
        correct: correctIds,
        multiple: hotspotMultiple,
      };
    }
    if (type === "table_completion") {
      const headers = tableHeaders.map((header) => header.trim());
      if (!headers.length || headers.some((header) => !header)) { setError("Every column needs a heading."); setBusy(false); return; }
      if (!completionRows.length) { setError("Add at least one row."); setBusy(false); return; }
      let blanks = 0;
      const rows = completionRows.map((row) => headers.map((_, c) => {
        const cell = row[c] ?? { kind: "text" as const, text: "", answers: "" };
        if (cell.kind === "blank") {
          blanks++;
          return { kind: "blank" as const, answers: cell.answers.split("\n").map((value) => value.trim()).filter(Boolean).slice(0, 8) };
        }
        return { kind: "text" as const, text: cell.text.slice(0, 200) };
      }));
      if (!blanks) { setError("Make at least one cell a fillable blank."); setBusy(false); return; }
      if (rows.some((row) => row.some((cell) => cell.kind === "blank" && cell.answers.length === 0))) { setError("Every blank needs at least one accepted answer."); setBusy(false); return; }
      config.table_completion = { headers: headers.map((header) => header.slice(0, 200)), rows };
    }
    if (type === "document_based") {
      const document = docText.trim().slice(0, 20000);
      const image = docImageUrl.trim();
      if (image && !/^https?:\/\//i.test(image)) { setError("The source image must be an http(s) URL."); setBusy(false); return; }
      if (!document && !image) { setError("Paste a source passage or provide a source image URL."); setBusy(false); return; }
      config.document_based = { document, image_url: image || null };
    }
    if (type === "open_ended" || type === "assess_parts" || type === "graph_based" || type === "document_based") {
      const rules = structuredMarks
        .map((rule) => {
          const points = Number(rule.points);
          const tolerance = rule.tolerance.trim() === "" ? undefined : Number(rule.tolerance);
          if (rule.mode === "graph_points") {
            const pointsList = rule.pointsList
              .map((point) => ({ x: Number(point.x), y: Number(point.y) }))
              .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
            return { id: rule.id, label: rule.label.trim() || "Expected points", tool: "graph", mode: "graph_points", points: Number.isFinite(points) && points > 0 ? points : 1, ...(tolerance !== undefined && Number.isFinite(tolerance) && tolerance >= 0 ? { tolerance } : {}), expected: { points: pointsList } };
          }
          if (rule.mode === "graph_segments") {
            const segments = rule.segmentsList
              .map((segment) => ({ x1: Number(segment.x1), y1: Number(segment.y1), x2: Number(segment.x2), y2: Number(segment.y2) }))
              .filter((segment) => Object.values(segment).every(Number.isFinite));
            return { id: rule.id, label: rule.label.trim() || "Expected line segments", tool: "graph", mode: "graph_segments", points: Number.isFinite(points) && points > 0 ? points : 1, ...(tolerance !== undefined && Number.isFinite(tolerance) && tolerance >= 0 ? { tolerance } : {}), expected: { segments } };
          }
          // Statistics / stem-leaf / data-table rules are preserved verbatim,
          // not re-derived from the simplified graph editor.
          const original = normaliseStructuredRules(cfg.structured_marks).find((candidate) => candidate.id === rule.id);
          return original ?? null;
        })
        .filter((rule): rule is NonNullable<typeof rule> => Boolean(rule));
      if (rules.length) config.structured_marks = rules;
      else delete config.structured_marks;
    }
    if (type === "matching") {
      config.pairs = pairs.filter((p) => p.left.trim() && p.right.trim());
      if ((config.pairs as unknown[]).length < 2) {
        setError("Matching questions need at least two complete pairs.");
        setBusy(false);
        return;
      }
    }
    if (type === "assess_parts") {
      const usedIds = new Set<string>();
      config.parts = assessParts.slice(0, 12).map((part, index) => {
        const requestedId = part.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
        let id = requestedId || partIdFor(index);
        while (usedIds.has(id)) id = `${id}-${index + 1}`;
        usedIds.add(id);
        const parsedPoints = Number(part.points);
        const parsedAnswer = Number(part.numericAnswer);
        const parsedTolerance = Number(part.tolerance);
        const accepted = part.accepted.split("\n").map((value) => value.trim()).filter(Boolean).slice(0, 24);
        const keywordGroups = part.keywordGroups.split("\n")
          .map((group) => group.split("|").map((word) => word.trim()).filter(Boolean).slice(0, 8))
          .filter((group) => group.length)
          .slice(0, 6);
        const minKeywordGroups = Number(part.minKeywordGroups);
        return {
          id,
          label: part.label.trim() || `(${id})`,
          prompt: part.prompt.trim(),
          kind: part.kind,
          points: Number.isFinite(parsedPoints) ? parsedPoints : 0,
          ...(part.unit.trim() ? { unit: part.unit.trim().slice(0, 24) } : {}),
          ...(part.placeholder.trim() ? { placeholder: part.placeholder.trim().slice(0, 60) } : {}),
          hints: [part.hintOne.trim(), part.hintTwo.trim()],
          ...(part.strand.trim() ? { strand: part.strand.trim().slice(0, 16) } : {}),
          ...(part.kind === "numeric"
            ? {
                ...(Number.isFinite(parsedAnswer) ? { answer: parsedAnswer } : {}),
                ...(Number.isFinite(parsedTolerance) && parsedTolerance >= 0 ? { tolerance: parsedTolerance } : {}),
              }
            : { accepted }),
          ...(keywordGroups.length ? {
            keywords: keywordGroups,
            minKeywordGroups: Number.isFinite(minKeywordGroups) && minKeywordGroups >= 1
              ? Math.min(keywordGroups.length, Math.floor(minKeywordGroups))
              : keywordGroups.length,
          } : {}),
        };
      });
    }
    if (type === "open_ended" || type === "assess_parts" || type === "graph_based" || type === "document_based") {
      if ((type === "open_ended" || type === "graph_based" || type === "document_based") && markingCriteria.trim()) config.marking_criteria = markingCriteria.trim();
      // Automatic mode leaves the configuration absent, so the platform derives
      // tools from the question wording (graph language, geometry language…).
      if (toolMode === "custom") config.response_tools = responseTools;
      if (responseRequirement !== "any") config.response_requirement = responseRequirement;
      if (responseGuidance.trim()) config.response_guidance = responseGuidance.trim();
      if (toolMode === "custom" && responseTools.includes("graph")) {
        config.response_graph = {
          ...rawGraph,
          title: graphTitle.trim() || "Your graph",
          instructions: graphInstructions.trim(),
          allow_functions: graphAllowFunctions,
          starter: {
            ...emptyGraphSpec(),
            ...((rawGraph.starter ?? {}) as Record<string, unknown>),
            domain: {
              ...emptyGraphSpec().domain,
              xMin: graphXMin.trim() && Number.isFinite(Number(graphXMin)) ? Number(graphXMin) : -10,
              xMax: graphXMax.trim() && Number.isFinite(Number(graphXMax)) ? Number(graphXMax) : 10,
              yMin: graphYMin.trim() && Number.isFinite(Number(graphYMin)) ? Number(graphYMin) : -8,
              yMax: graphYMax.trim() && Number.isFinite(Number(graphYMax)) ? Number(graphYMax) : 8,
            },
          },
        };
      }
      if (toolMode === "custom" && responseTools.includes("geometry")) {
        config.response_geometry = {
          ...rawGeometry,
          title: geometryTitle.trim() || "Your construction",
          instructions: geometryInstructions.trim(),
          starter: {
            ...emptyGeometrySpec(),
            ...((rawGeometry.starter ?? {}) as Record<string, unknown>),
            domain: {
              ...emptyGeometrySpec().domain,
              xMin: geometryXMin.trim() && Number.isFinite(Number(geometryXMin)) ? Number(geometryXMin) : -6,
              xMax: geometryXMax.trim() && Number.isFinite(Number(geometryXMax)) ? Number(geometryXMax) : 6,
              yMin: geometryYMin.trim() && Number.isFinite(Number(geometryYMin)) ? Number(geometryYMin) : -4,
              yMax: geometryYMax.trim() && Number.isFinite(Number(geometryYMax)) ? Number(geometryYMax) : 4,
            },
          },
        };
      }
      if (toolMode === "custom" && responseTools.includes("statistics")) {
        const values = statsValues
          .split(/[\s,;]+/)
          .map((token) => Number(token))
          .filter((value) => Number.isFinite(value))
          .slice(0, 400);
        const chart = STATS_CHART_TYPES.includes(statsChart as StatsChartType)
          ? (statsChart as StatsChartType)
          : "dot_plot";
        config.response_stats = {
          title: statsTitle.trim() || "Your statistics chart",
          instructions: statsInstructions.trim(),
          chart: statsChart === "any" ? "any" : chart,
          starter: emptyStatsSpec({ chart, values }),
        };
      }
      if (toolMode === "custom" && responseTools.includes("data_table")) {
        const columns = tableColumns.split(",").map((column) => column.trim()).filter(Boolean);
        const rows = tableRows
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => line.split("|").map((cell) => cell.trim()));
        config.response_data_table = {
          title: tableTitle.trim() || "Your data table",
          instructions: tableInstructions.trim(),
          starter: normaliseDataTableSpec(
            { columns, rows, rowHeaders: tableRowHeaders },
            emptyDataTableSpec(),
          ),
        };
      }
      if (toolMode === "custom" && responseTools.includes("probability_tree")) {
        config.response_probability_tree = {
          title: probabilityTreeTitle.trim() || "Your probability tree",
          instructions: probabilityTreeInstructions.trim(),
          allow_structure: probabilityTreeAllowStructure,
          starter: normaliseProbabilityTreeSpec({ rootLabel: probabilityTreeRootLabel.trim() || "Start" }, emptyProbabilityTreeSpec()),
        };
      }
      if (toolMode === "custom" && responseTools.includes("stem_leaf")) {
        config.response_stem_leaf = {
          title: stemLeafTitle.trim() || "Your stem-and-leaf diagram",
          instructions: stemLeafInstructions.trim(),
          starter: normaliseStemLeafSpec({
            layout: stemLeafLayout,
            stemLabel: stemLeafStemLabel.trim() || "Stem",
            leafLabel: stemLeafLeafLabel.trim() || "Leaf",
            leftLeafLabel: stemLeafLeftLeafLabel.trim() || "Left leaves",
            rightLeafLabel: stemLeafRightLeafLabel.trim() || "Right leaves",
            key: stemLeafKey.trim() || "Key: 4 | 7 means 47",
          }, emptyStemLeafSpec({ layout: stemLeafLayout })),
        };
      }
      if (toolMode === "custom" && responseTools.includes("venn")) {
        const sets = vennSets === "3" ? 3 : 2;
        const labels = vennLabels.slice(0, sets).map((label, i) => label.trim() || ["A", "B", "C"][i]);
        const items = vennItems.split(/\n+/).map((label) => label.trim()).filter(Boolean).slice(0, 60)
          .map((label, index) => ({ id: `given-${index + 1}`, label, region: "bank" }));
        config.response_venn = {
          title: vennTitle.trim() || "Your Venn diagram",
          instructions: vennInstructions.trim(),
          allow_set_change: !vennFixSets,
          starter: normaliseVennSpec(
            { sets, labels, universalLabel: vennUniversalLabel.trim() || "ξ", items },
            emptyVennSpec({ sets, labels }),
          ),
        };
      }
    }

    // The transferable takeaway shown to the candidate once results are
    // published: what to do differently next time. Never shown mid-paper, and
    // available on every type that can be marked, not just open answers.
    // Stored with the question: this snapshot is what renders later, on screen
    // and in print, so a later change to the studio defaults cannot alter it.
    config.design = designToStorage(design);
    if (nextTimeHint.trim()) config.next_time_hint = nextTimeHint.trim();
    if (markingCriteria.trim() && config.marking_criteria === undefined) {
      config.marking_criteria = markingCriteria.trim();
    }

    let finalOptions: QuestionFormOption[] = [];
    if (CHOICE_TYPES.includes(type)) {
      finalOptions = options
        .filter((o) => !docIsEmpty(o.doc))
        .map((o) => ({ label: docToLabel(o.doc), content_doc: o.doc, is_correct: o.is_correct }));
      if (type === "true_false" && finalOptions.length === 0) {
        finalOptions = [
          { label: "True", content_doc: textToDoc("True"), is_correct: true },
          { label: "False", content_doc: textToDoc("False"), is_correct: false },
        ];
      }
      if (type !== "poll" && finalOptions.length > 0 && !finalOptions.some((o) => o.is_correct)) {
        setError("Mark at least one option as correct.");
        setBusy(false);
        return;
      }
      if (type === "poll") finalOptions = finalOptions.map((o) => ({ ...o, is_correct: false }));
    } else if (LABEL_TYPES.includes(type)) {
      finalOptions = options
        .map((o) => ({ label: o.label.trim(), is_correct: type === "short_answer" ? true : false }))
        .filter((o) => o.label.length > 0);
    }

    let res: Awaited<ReturnType<QuestionSaveFn>>;
    try {
      res = await save({
      id: initial?.id,
      organization_id: organizationId,
      type,
      prompt: prompt || docToLabel(promptDoc),
      prompt_doc: promptDoc,
      explanation: docToPlainText(explanationDoc),
      explanation_doc: docIsEmpty(explanationDoc) ? null : explanationDoc,
      points,
      difficulty,
      topic,
      status,
      category_id: categoryId || null,
      class_id: classId || null,
      subject_id: subjectId || null,
      curriculum: curriculum || null,
      curriculum_course: curriculumCourse || null,
      subtopic: subtopic || null,
      source_reference: sourceReference || null,
      source_url: sourceUrl || null,
      config,
      options: finalOptions,
      // Only a first save from a template counts as one use of it; the ref is
      // consumed (nulled) on the first successful save.
      template_id: initial?.id ? null : templateIdRef.current,
      });
    } catch {
      setBusy(false);
      setError("The save could not be confirmed. Check the question bank before retrying to avoid a duplicate.");
      return;
    }
    setBusy(false);
    if (res.error) return setError(res.error);
    templateIdRef.current = null;
    if (addAnother && !initial?.id) {
      resetToBlankForNext();
      setNotice("Question saved. The next one starts blank — class, subject, topic, marks, difficulty and design are kept.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
      return;
    }
    if (returnTo) {
      router.push(withQueryParam(returnTo, "authored", res.id ?? ""));
    } else {
      router.push(successHref);
    }
    router.refresh();
  }

  const isChoice = CHOICE_TYPES.includes(type);
  const supportsResponseWorkspace = type === "open_ended" || type === "assess_parts" || type === "graph_based" || type === "document_based";
  const supportsStructuredMarks = supportsResponseWorkspace;
  const letters = ["A", "B", "C", "D", "E", "F", "G", "H"];

  // Question Studio configuration (Control Center → Question Studio). The
  // picker shows the configured types; a question already stored with a
  // withdrawn type keeps that type selectable so a save cannot silently change
  // what the question is.
  const pickerTypes = studio.questionTypes;
  const withdrawnCurrent =
    !isTypeStillEnabled(studio, type)
      ? QUESTION_TYPES.find((t) => t.value === type) ?? null
      : null;
  const difficultyChoices = studio.difficultyLevels.length
    ? studio.difficultyLevels
    : [...SUPPORTED_DIFFICULTY_LEVELS];

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <Card className="space-y-5 p-6">
        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="rounded-lg border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
        <SectionHeading index="01" title="Question type & status" hint="Offered types come from Question Studio configuration." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Question type"
            hint={
              studio.withdrawnTypes.length
                ? `${studio.withdrawnTypes.length} type${studio.withdrawnTypes.length === 1 ? "" : "s"} withdrawn from authoring by configuration; existing questions of those types still open and save normally.`
                : "Offered types come from Question Studio configuration."
            }
          >
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              {(pickerTypes.length ? pickerTypes : QUESTION_TYPES).map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
              {/* An existing question whose type has been withdrawn must remain
                  selectable, otherwise saving it would silently change its type. */}
              {withdrawnCurrent && (
                <option value={withdrawnCurrent.value}>
                  {withdrawnCurrent.label} (withdrawn — kept for this question)
                </option>
              )}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="draft">Draft</option>
              <option value="pending_review">Pending review</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
        </div>

        <SectionHeading index="02" title="The question" hint="Prose, math and images — candidates see exactly this." />
        <Field as="div" label="Question" hint="Text / Word mode for prose, Math mode for visual equations, LaTeX mode for source. Content can mix all three.">
          <RichContentEditor
            value={promptDoc}
            onChange={setPromptDoc}
            uploadImage={upload}
            ariaLabel="Question prompt"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Media URL (optional)" hint="External image/audio/video shown with the question — or insert images directly in the editor above.">
            <Input value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Media type">
            <Select value={mediaType} onChange={(e) => setMediaType(e.target.value)}>
              <option value="image">Image</option>
              <option value="audio">Audio</option>
              <option value="video">Video</option>
            </Select>
          </Field>
        </div>

        <SectionHeading index="03" title="Answer & marking" hint="The block below changes with the question type." />
        {type === "numeric" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Correct answer">
              <Input type="number" step="any" value={numericAnswer} onChange={(e) => setNumericAnswer(e.target.value)} placeholder="42" />
            </Field>
            <Field label="Tolerance (±)">
              <Input type="number" step="any" value={tolerance} onChange={(e) => setTolerance(e.target.value)} />
            </Field>
          </div>
        )}

        {type === "assess_parts" && (
          <div className="space-y-4 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-evergreen-950">Typed, auto-marked parts</h3>
                <p className="mt-1 text-xs text-ink-soft">
                  Each part is a real candidate input with its own marks, accepted answer and two progressive hints. Optional construction tools below save separate working for every part without changing typed-part marks.
                </p>
              </div>
              <span className="rounded-full bg-evergreen-100 px-2.5 py-1 text-xs font-semibold text-evergreen-900">
                {assessParts.reduce((total, part) => total + (Number(part.points) || 0), 0)} / {points} marks
              </span>
            </div>
            {assessParts.length === 0 && (
              <p className="rounded-lg border border-dashed border-evergreen-900/20 bg-white p-3 text-sm text-ink-soft">
                Add a part to make this a genuine multi-part question. A published question needs at least one complete part and matching total marks.
              </p>
            )}
            <div className="space-y-4">
              {assessParts.map((part, index) => (
                <div key={part.clientKey} className="space-y-3 rounded-xl border border-evergreen-900/15 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-evergreen-950">Part {index + 1}</p>
                    <button type="button" className="text-sm font-medium text-red-700 hover:underline" onClick={() => setAssessParts((previous) => previous.filter((_, current) => current !== index))}>Remove part</button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Field label="Stable ID" hint="Used to restore saved work.">
                      <Input value={part.id} onChange={(e) => setAssessPart(index, { id: e.target.value })} placeholder={partIdFor(index)} />
                    </Field>
                    <Field label="Candidate label">
                      <Input value={part.label} onChange={(e) => setAssessPart(index, { label: e.target.value })} placeholder={`(${partIdFor(index)})`} />
                    </Field>
                    <Field label="Answer type">
                      <Select value={part.kind} onChange={(e) => setAssessPart(index, { kind: e.target.value === "numeric" || e.target.value === "expression" ? e.target.value : "text" })}>
                        <option value="numeric">Number</option>
                        <option value="expression">Expression / formula</option>
                        <option value="text">Text / explanation</option>
                      </Select>
                    </Field>
                    <Field label="Marks">
                      <Input type="number" min="0" step="any" value={part.points} onChange={(e) => setAssessPart(index, { points: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Prompt for this part">
                    <Textarea rows={2} value={part.prompt} onChange={(e) => setAssessPart(index, { prompt: e.target.value })} placeholder="Calculate the estimated mean, showing your method." />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Unit (optional)"><Input value={part.unit} onChange={(e) => setAssessPart(index, { unit: e.target.value })} placeholder="km/h" /></Field>
                    <Field label="Input placeholder (optional)"><Input value={part.placeholder} onChange={(e) => setAssessPart(index, { placeholder: e.target.value })} placeholder="Type a value…" /></Field>
                    <Field label="MYP strand (optional)"><Input value={part.strand} onChange={(e) => setAssessPart(index, { strand: e.target.value })} placeholder="C(ii)" /></Field>
                  </div>
                  {part.kind === "numeric" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Correct numeric answer"><Input type="number" step="any" value={part.numericAnswer} onChange={(e) => setAssessPart(index, { numericAnswer: e.target.value })} placeholder="42" /></Field>
                      <Field label="Tolerance (±)"><Input type="number" min="0" step="any" value={part.tolerance} onChange={(e) => setAssessPart(index, { tolerance: e.target.value })} /></Field>
                    </div>
                  ) : (
                    <Field label="Accepted answer variants" hint="One exact accepted answer per line. Expressions are canonicalised before matching.">
                      <Textarea rows={3} value={part.accepted} onChange={(e) => setAssessPart(index, { accepted: e.target.value })} placeholder={part.kind === "expression" ? "a_n = 3n + 2\n3n + 2" : "A clear mathematical explanation"} />
                    </Field>
                  )}
                  {part.kind === "text" && (
                    <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
                      <Field label="Keyword groups for partial text credit (optional)" hint="One group per line; separate acceptable phrases with | .">
                        <Textarea rows={3} value={part.keywordGroups} onChange={(e) => setAssessPart(index, { keywordGroups: e.target.value })} placeholder={"mean | average\nspread | range"} />
                      </Field>
                      <Field label="Groups needed"><Input type="number" min="1" step="1" value={part.minKeywordGroups} onChange={(e) => setAssessPart(index, { minKeywordGroups: e.target.value })} placeholder="2" /></Field>
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Hint 1 — nudge" hint="At least 8 characters; never give the answer."><Textarea rows={2} value={part.hintOne} onChange={(e) => setAssessPart(index, { hintOne: e.target.value })} placeholder="Identify the quantities that change together." /></Field>
                    <Field label="Hint 2 — first step" hint="At least 8 characters; never give the answer."><Textarea rows={2} value={part.hintTwo} onChange={(e) => setAssessPart(index, { hintTwo: e.target.value })} placeholder="Start by writing the ratio in its simplest form." /></Field>
                  </div>
                </div>
              ))}
            </div>
            <Button type="button" variant="outline" disabled={assessParts.length >= 12} onClick={addAssessPart}>+ Add typed part</Button>
          </div>
        )}

        <SectionHeading index="04" title="Student composition tools" hint="Automatic reads the question itself — usually the right answer." />
        {supportsResponseWorkspace && (
          <div className="space-y-4 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4">
            <div>
              <h3 className="text-sm font-semibold text-evergreen-950">
                {type === "assess_parts" ? "Optional saved working workspace" : "Student composition environment"}
              </h3>
              <p className="mt-1 text-xs text-ink-soft">
                {type === "assess_parts"
                  ? <>Choose the construction tools a candidate may use to show working for each typed part. The working is saved, restored and visible to markers, while typed-part scoring remains deterministic.</>
                  : <>Choose <strong>Automatic</strong> and the platform supplies the right tools from the question itself: prose and mathematics for a constructed response, plus a graph workspace for graph/plot/sketch questions, a geometry workspace for construction questions and the science palette for science questions. Existing questions need no editing.</>}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <label className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${toolMode === "auto" ? "border-evergreen-700 bg-evergreen-50" : "border-evergreen-900/20 bg-white"}`}>
                  <input type="radio" name="tool_mode" checked={toolMode === "auto"} onChange={() => setToolMode("auto")} /> {type === "assess_parts" ? "No separate working workspace" : "Automatic (recommended)"}
                </label>
                <label className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${toolMode === "custom" ? "border-evergreen-700 bg-evergreen-50" : "border-evergreen-900/20 bg-white"}`}>
                  <input type="radio" name="tool_mode" checked={toolMode === "custom"} onChange={() => setToolMode("custom")} /> Choose tools for this question
                </label>
              </div>
            </div>

            {toolMode === "custom" && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-evergreen-800">Response tools</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {RESPONSE_TOOLS.map((tool) => (
                    <label key={tool.id} className="flex items-start gap-2 rounded-lg border border-evergreen-900/15 bg-white p-2.5 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={responseTools.includes(tool.id)}
                        onChange={(e) => setResponseTools((previous) => e.target.checked
                          ? [...new Set([...previous, tool.id])]
                          : previous.filter((id) => id !== tool.id))}
                      />
                      <span>
                        <span className="font-medium text-evergreen-950">{tool.label}</span>
                        <span className="block text-[11px] leading-snug text-ink-soft">{tool.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
                {responseTools.length === 0 && <p className="mt-2 text-xs text-red-700">Select at least one response tool, or use Automatic.</p>}
              </div>
            )}

            {toolMode === "custom" && responseTools.includes("graph") && (
              <div className="grid gap-3 rounded-lg border border-evergreen-900/15 bg-white p-3 sm:grid-cols-2">
                <Field label="Graph workspace title">
                  <Input value={graphTitle} onChange={(e) => setGraphTitle(e.target.value)} placeholder="Your graph" />
                </Field>
                <Field label="Graph instructions">
                  <Input value={graphInstructions} onChange={(e) => setGraphInstructions(e.target.value)} placeholder="Plot the first six terms…" />
                </Field>
                <div className="grid grid-cols-4 gap-2 sm:col-span-2">
                  {([["xMin", "x min", graphXMin, setGraphXMin], ["xMax", "x max", graphXMax, setGraphXMax], ["yMin", "y min", graphYMin, setGraphYMin], ["yMax", "y max", graphYMax, setGraphYMax]] as const).map(([key, label, value, setter]) => (
                    <Field key={key} label={label}>
                      <Input type="number" step="any" value={value} onChange={(e) => setter(e.target.value)} />
                    </Field>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={graphAllowFunctions} onChange={(e) => setGraphAllowFunctions(e.target.checked)} />
                  Allow students to plot functions by equation (as well as drawing points and segments)
                </label>
              </div>
            )}

            {toolMode === "custom" && responseTools.includes("geometry") && (
              <div className="grid gap-3 rounded-lg border border-evergreen-900/15 bg-white p-3 sm:grid-cols-2">
                <Field label="Geometry workspace title">
                  <Input value={geometryTitle} onChange={(e) => setGeometryTitle(e.target.value)} placeholder="Your construction" />
                </Field>
                <Field label="Geometry instructions">
                  <Input value={geometryInstructions} onChange={(e) => setGeometryInstructions(e.target.value)} placeholder="Construct triangle ABC with AB = 4 units…" />
                </Field>
                <div className="grid grid-cols-4 gap-2 sm:col-span-2">
                  {([["xMin", "x min", geometryXMin, setGeometryXMin], ["xMax", "x max", geometryXMax, setGeometryXMax], ["yMin", "y min", geometryYMin, setGeometryYMin], ["yMax", "y max", geometryYMax, setGeometryYMax]] as const).map(([key, label, value, setter]) => (
                    <Field key={key} label={label}>
                      <Input type="number" step="any" value={value} onChange={(e) => setter(e.target.value)} />
                    </Field>
                  ))}
                </div>
              </div>
            )}

            {toolMode === "custom" && responseTools.includes("statistics") && (
              <div className="grid gap-3 rounded-lg border border-evergreen-900/15 bg-white p-3 sm:grid-cols-2">
                <Field label="Statistics workspace title">
                  <Input value={statsTitle} onChange={(e) => setStatsTitle(e.target.value)} placeholder="Your statistics chart" />
                </Field>
                <Field label="Statistics instructions">
                  <Input value={statsInstructions} onChange={(e) => setStatsInstructions(e.target.value)} placeholder="Draw a histogram of the data…" />
                </Field>
                <Field label="Representation">
                  <Select value={statsChart} onChange={(e) => setStatsChart(e.target.value)}>
                    <option value="any">Let the student choose</option>
                    {STATS_CHART_TYPES.map((chart) => (
                      <option key={chart} value={chart}>{STATS_CHART_LABELS[chart]}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Starting data (optional)" hint="Comma-separated values the candidate can edit.">
                  <Input value={statsValues} onChange={(e) => setStatsValues(e.target.value)} placeholder="4, 7, 7, 8, 10, 12" />
                </Field>
              </div>
            )}

            {toolMode === "custom" && responseTools.includes("data_table") && (
              <div className="grid gap-3 rounded-lg border border-evergreen-900/15 bg-white p-3 sm:grid-cols-2">
                <Field label="Data table title">
                  <Input value={tableTitle} onChange={(e) => setTableTitle(e.target.value)} placeholder="Your data table" />
                </Field>
                <Field label="Table instructions">
                  <Input value={tableInstructions} onChange={(e) => setTableInstructions(e.target.value)} placeholder="Complete the frequency table…" />
                </Field>
                <Field label="Column headings" hint="Comma-separated, e.g. Interval, Tally, Frequency.">
                  <Input value={tableColumns} onChange={(e) => setTableColumns(e.target.value)} />
                </Field>
                <Field label="Rows" hint="One row per line; separate cells with | .">
                  <Textarea rows={3} value={tableRows} onChange={(e) => setTableRows(e.target.value)} placeholder="0–9 |   |" />
                </Field>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={tableRowHeaders} onChange={(e) => setTableRowHeaders(e.target.checked)} />
                  Treat the first column as row labels
                </label>
              </div>
            )}

            {toolMode === "custom" && responseTools.includes("probability_tree") && (
              <div className="grid gap-3 rounded-lg border border-evergreen-900/15 bg-white p-3 sm:grid-cols-2">
                <Field label="Probability-tree title"><Input value={probabilityTreeTitle} onChange={(e) => setProbabilityTreeTitle(e.target.value)} placeholder="Your probability tree" /></Field>
                <Field label="Tree instructions"><Input value={probabilityTreeInstructions} onChange={(e) => setProbabilityTreeInstructions(e.target.value)} placeholder="Label each branch and write its probability." /></Field>
                <Field label="Starting-node label"><Input value={probabilityTreeRootLabel} onChange={(e) => setProbabilityTreeRootLabel(e.target.value)} placeholder="Start" /></Field>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={probabilityTreeAllowStructure} onChange={(e) => setProbabilityTreeAllowStructure(e.target.checked)} /> Let students add and remove branches</label>
              </div>
            )}

            {toolMode === "custom" && responseTools.includes("stem_leaf") && (
              <div className="grid gap-3 rounded-lg border border-evergreen-900/15 bg-white p-3 sm:grid-cols-2">
                <Field label="Stem-and-leaf title"><Input value={stemLeafTitle} onChange={(e) => setStemLeafTitle(e.target.value)} placeholder="Your stem-and-leaf diagram" /></Field>
                <Field label="Diagram instructions"><Input value={stemLeafInstructions} onChange={(e) => setStemLeafInstructions(e.target.value)} placeholder="Complete the ordered leaves and show a clear key." /></Field>
                <Field label="Diagram layout"><Select value={stemLeafLayout} onChange={(e) => setStemLeafLayout(e.target.value === "back_to_back" ? "back_to_back" : "standard")}><option value="standard">Standard</option><option value="back_to_back">Back-to-back</option></Select></Field>
                <Field label="Stem heading"><Input value={stemLeafStemLabel} onChange={(e) => setStemLeafStemLabel(e.target.value)} placeholder="Stem" /></Field>
                {stemLeafLayout === "standard" ? <Field label="Leaf heading"><Input value={stemLeafLeafLabel} onChange={(e) => setStemLeafLeafLabel(e.target.value)} placeholder="Leaf" /></Field> : <>
                  <Field label="Left-leaf heading"><Input value={stemLeafLeftLeafLabel} onChange={(e) => setStemLeafLeftLeafLabel(e.target.value)} placeholder="Class A leaves" /></Field>
                  <Field label="Right-leaf heading"><Input value={stemLeafRightLeafLabel} onChange={(e) => setStemLeafRightLeafLabel(e.target.value)} placeholder="Class B leaves" /></Field>
                </>}
                <Field label="Starting key" hint="Students can edit it if needed."><Input value={stemLeafKey} onChange={(e) => setStemLeafKey(e.target.value)} placeholder="Key: 4 | 7 means 47" /></Field>
              </div>
            )}

            {toolMode === "custom" && responseTools.includes("venn") && (
              <div className="grid gap-3 rounded-lg border border-evergreen-900/15 bg-white p-3 sm:grid-cols-2">
                <Field label="Venn diagram title">
                  <Input value={vennTitle} onChange={(e) => setVennTitle(e.target.value)} placeholder="Your Venn diagram" />
                </Field>
                <Field label="Diagram instructions">
                  <Input value={vennInstructions} onChange={(e) => setVennInstructions(e.target.value)} placeholder="Write each region's count inside the region." />
                </Field>
                <Field label="Number of sets">
                  <Select value={vennSets} onChange={(e) => setVennSets(e.target.value === "3" ? "3" : "2")}>
                    <option value="2">Two sets</option>
                    <option value="3">Three sets</option>
                  </Select>
                </Field>
                <Field label="Universal set label">
                  <Input value={vennUniversalLabel} onChange={(e) => setVennUniversalLabel(e.target.value)} placeholder="ξ" />
                </Field>
                <Field label="Given elements to place (optional)" hint="One element per line. Students drag these into Venn regions.">
                  <Textarea rows={3} value={vennItems} onChange={(e) => setVennItems(e.target.value)} placeholder={"e.g. 2\n3\n4"} />
                </Field>
                {Array.from({ length: vennSets === "3" ? 3 : 2 }, (_, i) => (
                  <Field key={i} label={`Set ${i + 1} name`} hint={i === 0 ? "E.g. Football, or A." : undefined}>
                    <Input
                      value={vennLabels[i] ?? ["A", "B", "C"][i]}
                      onChange={(e) => {
                        const next = [...vennLabels];
                        next[i] = e.target.value;
                        setVennLabels(next);
                      }}
                      placeholder={["A", "B", "C"][i]}
                    />
                  </Field>
                ))}
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={vennFixSets} onChange={(e) => setVennFixSets(e.target.checked)} />
                  Fix the number of sets (students cannot switch between two and three circles)
                </label>
                <p className="text-xs text-ink-soft sm:col-span-2">
                  Regions are never filled in for the student: the editor opens empty so the diagram is the candidate&apos;s own work.
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="What must the response contain?" hint="Shown as guidance; it never changes marking.">
                <Select value={responseRequirement} onChange={(e) => setResponseRequirement(e.target.value)}>
                  <option value="any">Any appropriate response</option>
                  <option value="text">A written explanation</option>
                  <option value="graph">A graph</option>
                  <option value="geometry">A geometric construction</option>
                  <option value="statistics">A statistics chart</option>
                  <option value="data_table">A completed data table</option>
                  <option value="venn">A Venn diagram</option>
                  <option value="probability_tree">A probability tree</option>
                  <option value="stem_leaf">A stem-and-leaf diagram</option>
                </Select>
              </Field>
              <Field label="Response guidance for students">
                <Input value={responseGuidance} onChange={(e) => setResponseGuidance(e.target.value)} placeholder="Show your method and explain each step." />
              </Field>
            </div>

            {(type === "open_ended" || type === "graph_based" || type === "document_based") && (
              <Field label="Marking criteria (for markers — never shown to candidates before marking)" hint="Working steps and mark allocation. Required unless at least one structured marking rule below covers the response.">
                <Textarea rows={3} value={markingCriteria} onChange={(e) => setMarkingCriteria(e.target.value)} placeholder="1 mark: correct substitution… 2 marks: valid method… 1 mark: final answer with units." />
              </Field>
            )}

            <Field label="Next-time hint (shown after results are published)" hint="The transferable takeaway, not the answer. Never shown during the paper.">
              <Textarea rows={2} value={nextTimeHint} onChange={(e) => setNextTimeHint(e.target.value)} placeholder="When two quantities scale together, find the factor from the value you know…" />
            </Field>
          </div>
        )}

        {supportsStructuredMarks && (
          <div className="space-y-2">
            {type === "graph_based" && (
              <p className="rounded-lg border border-evergreen-900/15 bg-evergreen-50/60 px-3 py-2 text-sm text-evergreen-950">
                This question expects a constructed graph. Candidates see the axes automatically; you can pre-set them under “Student composition environment” above, and mark the construction automatically below.
              </p>
            )}
            <StructuredMarksEditor rules={structuredMarks} onChange={setStructuredMarks} />
          </div>
        )}

        {type === "drag_and_drop" && (
          <DragDropEditor zones={dragZones} items={dragItems} onZones={setDragZones} onItems={setDragItems} />
        )}
        {type === "image_labeling" && (
          <ImageLabelingEditor imageUrl={labelImageUrl} markers={markers} onImageUrl={setLabelImageUrl} onMarkers={setMarkers} />
        )}
        {type === "hotspot" && (
          <HotspotEditor
            imageUrl={hotspotImageUrl}
            regions={regions}
            correct={hotspotCorrect}
            multiple={hotspotMultiple}
            radius={hotspotRadius}
            onImageUrl={setHotspotImageUrl}
            onRegions={setRegions}
            onCorrect={setHotspotCorrect}
            onMultiple={setHotspotMultiple}
            onRadius={setHotspotRadius}
          />
        )}
        {type === "table_completion" && (
          <TableCompletionEditor headers={tableHeaders} rows={completionRows} onHeaders={setTableHeaders} onRows={setCompletionRows} />
        )}
        {type === "document_based" && (
          <DocumentBasedEditor document={docText} imageUrl={docImageUrl} onDocument={setDocText} onImageUrl={setDocImageUrl} />
        )}

        {type === "matching" && (
          <div>
            <p className="mb-2 text-sm font-medium text-evergreen-900">Correct pairs (shown shuffled to participants)</p>
            <div className="space-y-2">
              {pairs.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={p.left} onChange={(e) => setPairs((prev) => prev.map((x, idx) => (idx === i ? { ...x, left: e.target.value } : x)))} placeholder="Left item (e.g. $\sin 30^\circ$)" />
                  <span className="text-ink-soft">→</span>
                  <Input value={p.right} onChange={(e) => setPairs((prev) => prev.map((x, idx) => (idx === i ? { ...x, right: e.target.value } : x)))} placeholder="Right match" />
                  <button type="button" className="text-sm text-red-700" onClick={() => setPairs((prev) => prev.filter((_, idx) => idx !== i))}>✕</button>
                </div>
              ))}
            </div>
            <Button type="button" variant="ghost" className="mt-2" onClick={() => setPairs((p) => [...p, { left: "", right: "" }])}>+ Add pair</Button>
          </div>
        )}

        {isChoice && (
          <div>
            <p className="mb-1 text-sm font-medium text-evergreen-900">Answer options — tick the correct one{type === "multiple_select" ? "(s)" : ""}</p>
            <p className="mb-3 text-xs text-ink-soft">Each option has its own editor: text, equations and images are independent per option (image-based options included).</p>
            <div className="space-y-4">
              {options.map((o, i) => (
                <div key={i} className="rounded-xl border border-evergreen-900/10 bg-cream/40 p-3">
                  <div className="mb-2 flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-evergreen-700 text-xs font-bold text-white">{letters[i] ?? i + 1}</span>
                    {type !== "poll" && (
                      <label className="flex items-center gap-2 text-sm text-evergreen-900">
                        <input
                          type={type === "multiple_select" ? "checkbox" : "radio"}
                          name="correct"
                          checked={o.is_correct}
                          onChange={(e) => {
                            if (type === "multiple_select") setOpt(i, { is_correct: e.target.checked });
                            else setOptions((prev) => prev.map((x, idx) => ({ ...x, is_correct: idx === i })));
                          }}
                          className="h-5 w-5 accent-evergreen-700"
                        />
                        Correct answer
                      </label>
                    )}
                    <button type="button" className="ml-auto text-sm text-red-700" onClick={() => setOptions((prev) => prev.filter((_, idx) => idx !== i))}>Remove</button>
                  </div>
                  <RichContentEditor
                    value={o.doc}
                    onChange={(doc) => setOpt(i, { doc })}
                    compact
                    uploadImage={upload}
                    ariaLabel={`Option ${letters[i] ?? i + 1}`}
                  />
                </div>
              ))}
            </div>
            <Button type="button" variant="ghost" className="mt-2" onClick={() => setOptions((p) => [...p, { doc: emptyDoc(), label: "", is_correct: false }])}>+ Add option</Button>
          </div>
        )}

        {LABEL_TYPES.includes(type) && (
          <div>
            <p className="mb-2 text-sm font-medium text-evergreen-900">
              {type === "short_answer"
                ? "Accepted answers (exact text; any of these counts as correct)"
                : "Items in the CORRECT order (participants see them shuffled)"}
            </p>
            <div className="space-y-2">
              {options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={o.label} onChange={(e) => setOpt(i, { label: e.target.value })} placeholder={`Item ${i + 1}`} />
                  <button type="button" className="text-sm text-red-700" onClick={() => setOptions((prev) => prev.filter((_, idx) => idx !== i))}>✕</button>
                </div>
              ))}
            </div>
            <Button type="button" variant="ghost" className="mt-2" onClick={() => setOptions((p) => [...p, { doc: emptyDoc(), label: "", is_correct: false }])}>+ Add item</Button>
          </div>
        )}

        <SectionHeading index="05" title="Explanation, marks & classification" hint="What a candidate sees after answering — and how the bank files this question." />
        <Field as="div" label="Worked solution / explanation" hint="Shown after answering (live feedback) and in examination review where enabled. Full mathematical editor available.">
          <RichContentEditor
            value={explanationDoc}
            onChange={setExplanationDoc}
            uploadImage={upload}
            ariaLabel="Explanation"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Points">
            <Input type="number" step="any" min={0} value={points} onChange={(e) => setPoints(parseFloat(e.target.value) || 0)} />
          </Field>
          <Field label="Difficulty">
            <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {difficultyChoices.map((level) => (
                <option key={level} value={level}>
                  {level.charAt(0).toUpperCase() + level.slice(1)}
                </option>
              ))}
              {/* A stored label no longer in the vocabulary is preserved rather
                  than dropped, so editing cannot erase existing metadata. */}
              {difficulty && !difficultyChoices.includes(difficulty) && (
                <option value={difficulty}>
                  {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} (retired label)
                </option>
              )}
            </Select>
          </Field>
          <Field label="Topic">
            <Input value={topic ?? ""} onChange={(e) => setTopic(e.target.value)} placeholder="Fractions" />
          </Field>
          <Field label="Category">
            <Select value={categoryId ?? ""} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
        </div>

        {(classOptions || subjectOptions || curriculumOptions) && (
          <div className="grid gap-4 rounded-xl border border-evergreen-900/15 bg-cream p-4 sm:grid-cols-4">
            {classOptions && (
              <Field label="Class (Question Bank)">
                <Select value={classId ?? ""} onChange={(e) => setClassId(e.target.value)}>
                  <option value="">No class</option>
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </Field>
            )}
            {subjectOptions && (
              <Field label="Subject">
                <Select value={subjectId ?? ""} onChange={(e) => setSubjectId(e.target.value)}>
                  <option value="">Not specified</option>
                  {subjectOptions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </Field>
            )}
            {curriculumOptions && (
              <Field label="Curriculum">
                <Select value={curriculum ?? ""} onChange={(e) => setCurriculum(e.target.value)}>
                  <option value="">Not specified</option>
                  {curriculumOptions.map((c) => (
                    <option key={c.key} value={c.key}>{c.name}</option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Curriculum course">
              <Input value={curriculumCourse} onChange={(e) => setCurriculumCourse(e.target.value)} placeholder="MYP 3 Mathematics" />
            </Field>
            <Field label="Subtopic">
              <Input value={subtopic} onChange={(e) => setSubtopic(e.target.value)} placeholder="Fraction of a quantity" />
            </Field>
            <Field label="Source / reference">
              <Input value={sourceReference} onChange={(e) => setSourceReference(e.target.value)} placeholder="Original — guided by MYP mathematics framework" />
            </Field>
            <Field label="Source URL">
              <Input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://example.org/reference" />
            </Field>
          </div>
        )}

        <SectionHeading index="06" title="Presentation" hint="Appearance travels with this question, never the platform default." />
        <QuestionDesignPanel design={design} onChange={setDesign} studioDefault={studio.design} />

        {/* Sticky action bar: the primary action and the time-saving path stay
            on screen no matter how far down a long form the author has scrolled. */}
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-evergreen-900/10 bg-white/95 p-3 shadow-[0_8px_30px_-12px_rgba(6,58,41,0.45)] backdrop-blur">
          <Button onClick={() => void submit()} disabled={busy} variant="gold" className="px-6">
            {busy ? "Saving…" : initial?.id ? "Save changes" : "Save question"}
          </Button>
          {!initial?.id && (
            <Button variant="outline" disabled={busy} onClick={() => void submit(true)} title="Save this question and keep class, subject, topic, marks, difficulty and design — for building a themed batch fast.">
              Save & add another
            </Button>
          )}
          <Button variant="ghost" onClick={() => router.back()}>Cancel</Button>
          <span className="ml-auto hidden text-[11px] leading-snug text-ink-soft lg:inline">
            ⌘/Ctrl + Enter saves{!initial?.id && <> · ⌘/Ctrl + ⇧ + Enter saves &amp; adds another</>}
          </span>
        </div>
      </Card>

      <Card className="h-fit p-6">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Subject workspace</h2>
        <p className="mt-1 text-xs text-ink-soft">Tools and formats surface for the discipline you picked. Everything stays available — this is guidance, not a cage.</p>
        <div className="mt-3 space-y-3">
          {(() => {
            const activePreset = presetForSubject(subjectOptions?.find((s) => s.id === subjectId)?.name ?? null);
            const chosen = subjectId ? activePreset : null;
            const shown = chosen ? [activePreset] : SUBJECT_PRESETS;
            return shown.map((preset) => {
              const active = chosen?.id === preset.id;
              return (
                <div
                  key={preset.id}
                  data-testid={`subject-preset-${preset.id}`}
                  data-active={active ? "true" : "false"}
                  className={`rounded-xl border p-3 ${active ? "border-evergreen-700 bg-evergreen-50/60 ring-1 ring-evergreen-600/40" : "border-evergreen-900/15 bg-cream/40"}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-evergreen-950">{preset.label}{active ? " — for this question" : ""}</p>
                    {!active && !subjectId && (
                      <span className="text-[11px] font-medium uppercase tracking-wide text-ink-soft">discipline preset</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">{preset.note}</p>
                  <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-evergreen-800">Formats that fit</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {preset.formats.map((format) => {
                      const meta = QUESTION_TYPES.find((item) => item.value === format);
                      if (!meta) return null;
                      return (
                        <button
                          key={format}
                          type="button"
                          onClick={() => setType(format)}
                          title={`Switch this question to ${meta.label}`}
                          aria-label={`Switch to ${meta.label}`}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${type === format ? "border-evergreen-700 bg-evergreen-700 text-white" : "border-evergreen-900/20 bg-white text-evergreen-900 hover:bg-evergreen-50"}`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-evergreen-800">Candidate tools</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {preset.tools.map((tool) => (
                      <span key={tool} className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-medium text-evergreen-900">
                        {tool.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="mt-2 text-xs font-semibold text-evergreen-800 underline underline-offset-2 hover:text-evergreen-950"
                    onClick={() => {
                      setToolMode("custom");
                      setResponseTools((current) => [...new Set([...current, ...preset.tools])]);
                    }}
                  >
                    Enable these tools for this question
                  </button>
                </div>
              );
            });
          })()}
        </div>
      </Card>

      <Card className="h-fit p-6 xl:sticky xl:top-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Participant preview</h2>
          <div className="flex rounded-lg border border-evergreen-900/15 bg-cream/60 p-0.5" role="group" aria-label="Preview width">
            {([["desktop", "Exam screen"], ["phone", "Candidate phone"]] as const).map(([device, label]) => (
              <button
                key={device}
                type="button"
                aria-pressed={previewDevice === device}
                onClick={() => setPreviewDevice(device)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${previewDevice === device ? "bg-evergreen-700 text-white shadow-sm" : "text-evergreen-900 hover:bg-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-[11px] text-ink-soft">Rendered with the same renderer candidates receive in a live examination — narrow widths included.</p>
        <div className={previewDevice === "phone" ? "mx-auto mt-4 max-w-[21rem]" : "mt-4"}>
        <div
          className={`qs-card transition-all duration-200 ${designClassNames(design).card}`}
          style={{ ...designCssVariables(design), textAlign: design.textAlign } as React.CSSProperties}
        >
          {design.showInstructionPanel && (
            <p className="qs-text mb-2 text-[11px] font-semibold uppercase tracking-wide text-evergreen-800">
              Question {formatQuestionNumber(1, design.numberingStyle)} · {points || 0} {Number(points) === 1 ? "mark" : "marks"}
            </p>
          )}
          {mediaUrl && mediaType === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl} alt="" className={`mb-3 max-h-48 w-full rounded-lg object-cover ${designClassNames(design).media}`} />
          )}
          <div className="qs-text font-medium text-ink" style={{ textAlign: design.textAlign }}>
            <span className="mr-1 font-semibold">{formatQuestionNumber(1, design.numberingStyle)}.</span>
            <RichContent doc={docIsEmpty(promptDoc) ? null : promptDoc} text="Your question will appear here…" />
          </div>
          {isChoice && (
            <div className={`qs-options mt-3 ${designClassNames(design).options}`}>
              {options.filter((o) => !docIsEmpty(o.doc)).map((o, i) => (
                <div key={i} className="flex items-start gap-2 rounded-lg border border-evergreen-900/10 bg-white px-3 py-2 text-sm">
                  <span className="font-bold text-evergreen-700">{letters[i]}.</span>
                  <RichContent doc={o.doc} />
                </div>
              ))}
            </div>
          )}
          {LABEL_TYPES.includes(type) && type === "short_answer" && (
            <div className="mt-3 rounded-lg border border-dashed border-evergreen-900/20 bg-white px-3 py-2 text-sm text-ink-soft">Type your answer…</div>
          )}
          {type === "assess_parts" && (
            <div className="mt-3 space-y-2">
              {assessParts.map((part, index) => (
                <div key={`${part.id}-preview-${index}`} className="rounded-lg border border-evergreen-900/15 bg-white px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-2"><span className="font-semibold text-evergreen-900">{part.label || `(${partIdFor(index)})`}</span><span className="text-xs text-ink-soft">{part.points || "0"} marks</span></div>
                  {part.prompt && <p className="mt-1 text-xs text-ink-soft">{part.prompt}</p>}
                  <div className="mt-2 rounded border border-dashed border-evergreen-900/20 px-2 py-1.5 text-xs text-ink-soft">{part.placeholder || "Type your answer…"}{part.unit ? ` ${part.unit}` : ""}</div>
                </div>
              ))}
            </div>
          )}
          {(type === "open_ended" || type === "graph_based" || type === "document_based") && (
            <div className="mt-3 rounded-lg border border-dashed border-evergreen-900/20 bg-white px-3 py-2 text-sm text-ink-soft">
              {type === "document_based" && (docText.trim() || docImageUrl.trim()) && (
                <div className="mb-2 max-h-32 overflow-y-auto whitespace-pre-wrap rounded border border-evergreen-900/10 bg-cream/60 p-2 text-xs text-ink">
                  {docText.trim() || "Source image attached"}
                </div>
              )}
              <p>{type === "graph_based" ? "Construct the answer on the graph workspace…" : "Write your full answer with the mathematics editor…"}</p>
              {((toolMode === "custom" && responseTools.includes("graph")) || type === "graph_based") && <p className="mt-1 text-xs">📈 Graph workspace{type === "graph_based" ? " (required for this question type)" : " included"}</p>}
              {toolMode === "custom" && responseTools.includes("geometry") && <p className="mt-1 text-xs">△ Geometry workspace included</p>}
            </div>
          )}
          {type === "drag_and_drop" && (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {dragItems.filter((item) => item.label.trim()).map((item) => (
                  <span key={item.clientKey} className="rounded-md border border-evergreen-900/20 bg-white px-2 py-1 text-xs">{item.label}</span>
                ))}
              </div>
              {dragZones.filter((zone) => zone.label.trim()).map((zone) => (
                <div key={zone.clientKey} className="rounded-lg border border-dashed border-evergreen-900/25 bg-cream/60 px-2 py-1.5 text-xs text-ink-soft">{zone.label} — students drop items here</div>
              ))}
            </div>
          )}
          {type === "image_labeling" && labelImageUrl.trim() && (
            <div className="relative mt-3 inline-block max-w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={labelImageUrl.trim()} alt="Diagram preview" className="max-h-40 max-w-full rounded border border-evergreen-900/15 object-contain" />
              {markers.map((marker, index) => (
                <span key={marker.clientKey} className="absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gold-400 text-[10px] font-extrabold" style={{ left: `${marker.x}%`, top: `${marker.y}%` }}>{index + 1}</span>
              ))}
            </div>
          )}
          {type === "hotspot" && hotspotImageUrl.trim() && (
            <div className="relative mt-3 inline-block max-w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hotspotImageUrl.trim()} alt="Hotspot preview" className="max-h-40 max-w-full rounded border border-evergreen-900/15 object-contain" />
              {regions.map((region, index) => (
                <span key={region.clientKey} className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] font-bold ${hotspotCorrect.includes(region.id) ? "border-evergreen-700 bg-evergreen-500/30" : "border-evergreen-900/40 bg-white/30"}`} style={{ left: `${region.x}%`, top: `${region.y}%`, width: `${region.r * 2}%`, minWidth: "1.25rem", aspectRatio: "1 / 1" }}>{index + 1}</span>
              ))}
            </div>
          )}
          {type === "table_completion" && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead><tr>{tableHeaders.map((header, index) => <th key={index} className="border border-evergreen-900/30 bg-evergreen-50 px-2 py-1 text-left">{header || `Column ${index + 1}`}</th>)}</tr></thead>
                <tbody>{completionRows.slice(0, 4).map((row, r) => (
                  <tr key={r}>{row.map((cell, c) => cell.kind === "text"
                    ? <td key={c} className="border border-evergreen-900/30 px-2 py-1">{cell.text || "…"}</td>
                    : <td key={c} className="border border-evergreen-900/30 bg-gold-100/40 px-2 py-1 text-center text-ink-soft">…</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {type === "numeric" && (
            <div className="mt-3 rounded-lg border border-dashed border-evergreen-900/20 bg-white px-3 py-2 text-sm text-ink-soft">Enter a number…</div>
          )}
          {!docIsEmpty(explanationDoc) && (
            <div className="mt-4 rounded-lg border border-gold-300 bg-gold-50 px-3 py-2 text-sm">
              <p className="mb-1 font-semibold text-gold-900">Worked solution (after answering)</p>
              <RichContent doc={explanationDoc} />
            </div>
          )}
        </div>
        </div>
        <p className="mt-3 text-xs text-ink-soft">
          Correctness is never shown in previews or sent to participant devices during live events or examinations.
          The appearance above is saved with this question.
        </p>
      </Card>
    </div>
  );
}
