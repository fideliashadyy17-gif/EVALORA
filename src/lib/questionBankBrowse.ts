import type { SupabaseClient } from "@supabase/supabase-js";
import type { RichDoc } from "./content";

export const UNCLASSIFIED_SUBJECT_ID = "00000000-0000-0000-0000-000000000000";

export interface BankSubject {
  id: string;
  name: string;
  count: number;
}

export interface BankQuestionRow {
  id: string;
  type: string;
  prompt: string;
  prompt_doc: RichDoc | null;
  explanation?: string | null;
  points: number | string;
  status: string;
  review_status?: string | null;
  difficulty?: string | null;
  topic: string | null;
  subtopic?: string | null;
  language?: string | null;
  subject_id: string | null;
  class_id: string | null;
  curriculum?: string | null;
  config?: Record<string, unknown> | null;
  created_at?: string;
  organization_id?: string;
  subjects?: { id: string; name: string } | { id: string; name: string }[] | null;
  classes?: { id: string; name: string } | { id: string; name: string }[] | null;
  question_options?: { count: number }[] | null;
  organizations?: { name: string } | { name: string }[] | null;
}

export interface BankBrowseParams {
  /** `org` is strictly scoped to the caller's active organization. */
  scope: "org" | "platform";
  /** In `org` scope this MUST come from the session, never from request input. */
  organizationId?: string | null;
  /** Only honored in `platform` scope. */
  organizationFilter?: string | null;
  subjectId?: string | null;
  classId?: string | null;
  chapter?: string | null;
  type?: string | null;
  difficulty?: string | null;
  language?: string | null;
  status?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
  /** Selected paper questions the editor must keep visible even if draft/other subject. */
  includeIds?: string[];
}

export interface BankBrowseResult {
  rows: BankQuestionRow[];
  total: number;
  page: number;
  pageSize: number;
  subjects: BankSubject[];
  chapters: string[];
  classes: { id: string; name: string }[];
  languages: string[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNCLASSIFIED = UNCLASSIFIED_SUBJECT_ID;

export const QUESTION_TYPES: [string, string][] = [
  ["single_choice", "Single choice"],
  ["multiple_select", "Multiple select"],
  ["true_false", "True / false"],
  ["short_answer", "Short answer"],
  ["numeric", "Numeric"],
  ["open_ended", "Open ended (written)"],
  ["assess_parts", "Assess parts"],
  ["matching", "Matching"],
  ["ordering", "Ordering"],
  ["dragdrop", "Drag and drop"],
  ["math_workspace", "Maths workspace"],
  ["poll", "Poll"],
  ["slide", "Slide"],
];

export const DIFFICULTIES = ["easy", "medium", "hard", "competition"] as const;

function clean(value: string | null | undefined, max = 120): string | null {
  const v = value?.trim();
  return v ? v.slice(0, max) : null;
}

function isUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_RE.test(value));
}

function escapeIlike(value: string): string {
  return value.replace(/[%,()*\\]/g, " ").trim();
}

export async function loadBankSubjects(
  supabase: SupabaseClient,
  organizationId: string | null,
): Promise<BankSubject[]> {
  const { data, error } = await supabase.rpc("qb_subject_counts", { p_org_id: organizationId });
  if (error || !data) return [];
  return (data as { id: string; name: string; question_count: number | string }[]).map((row) => ({
    id: row.id,
    name: row.name,
    count: Number(row.question_count),
  }));
}

/** Resolve a paper's free-text `settings.subject` to a real subject ID. */
export function matchSubjectByName(subjects: BankSubject[], label: string | null | undefined): string | null {
  const needle = clean(label, 120)?.toLowerCase();
  if (!needle) return null;
  const exact = subjects.find((s) => s.name.toLowerCase() === needle);
  if (exact) return exact.id;
  const words = needle.split(/[^a-zà-ÿ0-9]+/i).filter((w) => w.length >= 3);
  const found = subjects.find((s) => {
    const name = s.name.toLowerCase();
    return words.some((w) => name === w || (name.split(/[^a-zà-ÿ0-9]+/i).includes(w) && s.count > 0));
  });
  return found?.id ?? null;
}

const QUESTION_SELECT =
  "id, type, prompt, prompt_doc, explanation, points, status, review_status, difficulty, topic, subtopic, language, subject_id, class_id, curriculum, config, created_at, organization_id, subjects(id, name), classes(id, name), question_options(count), organizations(name)";

export async function browseQuestionBank(
  supabase: SupabaseClient,
  params: BankBrowseParams,
): Promise<BankBrowseResult> {
  const orgScopeId = params.scope === "org" ? (isUuid(params.organizationId) ? params.organizationId! : null) : null;
  const orgFilter = params.scope === "platform" && isUuid(params.organizationFilter) ? params.organizationFilter! : null;
  const subjectId = isUuid(params.subjectId) ? params.subjectId : params.subjectId === UNCLASSIFIED ? UNCLASSIFIED : null;
  const classId = isUuid(params.classId) ? params.classId : null;
  const chapter = clean(params.chapter, 120);
  const type = clean(params.type, 40);
  const difficulty = clean(params.difficulty, 30);
  const language = clean(params.language, 16);
  const status = clean(params.status, 30);
  const q = clean(params.q, 160);
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(50, Math.max(5, Math.floor(params.pageSize ?? 20)));
  const includeIds = (params.includeIds ?? []).filter(isUuid).slice(0, 200);

  // PostgREST's builder has a deeply generic type per selected column; wrapping
  // the filter chain keeps the four parallel queries identical at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const applyFilters = (query: any): any => {
    let out = query;
    if (orgScopeId) out = out.eq("organization_id", orgScopeId);
    else if (orgFilter) out = out.eq("organization_id", orgFilter);
    if (subjectId === UNCLASSIFIED) out = out.is("subject_id", null);
    else if (subjectId) out = out.eq("subject_id", subjectId);
    if (classId) out = out.eq("class_id", classId);
    if (chapter) out = out.or(`topic.ilike.%${escapeIlike(chapter)}%,subtopic.ilike.%${escapeIlike(chapter)}%`);
    if (type) out = out.eq("type", type);
    if (difficulty) out = out.eq("difficulty", difficulty);
    if (language) out = out.eq("language", language);
    if (status) out = out.eq("status", status);
    if (q) out = out.or(`prompt.ilike.%${escapeIlike(q)}%,topic.ilike.%${escapeIlike(q)}%,subtopic.ilike.%${escapeIlike(q)}%`);
    return out;
  };

  const [pageRes, subjects, classRes, chapterRes, languageRes] = await Promise.all([
    applyFilters(supabase.from("questions").select(QUESTION_SELECT, { count: "exact" }))
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1),
    loadBankSubjects(supabase, orgScopeId ?? orgFilter),
    orgScopeId || orgFilter
      ? supabase.from("classes").select("id, name").eq("organization_id", orgScopeId ?? orgFilter!).order("grade_order").order("name").limit(200)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    applyFilters(supabase.from("questions").select("topic")).limit(3000).then((r: { data: { topic: string | null }[] | null }) => {
      const set = new Set<string>();
      for (const row of (r.data ?? []) as { topic: string | null }[]) if (row.topic) set.add(row.topic);
      return [...set].sort((a, b) => a.localeCompare(b)).slice(0, 200);
    }),
    applyFilters(supabase.from("questions").select("language")).limit(3000).then((r: { data: { language: string | null }[] | null }) => {
      const set = new Set<string>();
      for (const row of (r.data ?? []) as { language: string | null }[]) if (row.language) set.add(row.language);
      return [...set].sort();
    }),
  ]);

  if (pageRes.error) throw new Error(pageRes.error.message);
  let rows = (pageRes.data ?? []) as BankQuestionRow[];
  const total = pageRes.count ?? rows.length;

  // Keep questions already on the paper visible in the QPB right panel even
  // when the current page/subject filter would not include them.
  if (includeIds.length && page === 1 && !q && !chapter && !type && !difficulty && !language && orgScopeId) {
    const missing = includeIds.filter((id) => !rows.some((r) => r.id === id));
    if (missing.length) {
      const { data: extras } = await supabase
        .from("questions")
        .select(QUESTION_SELECT)
        .in("id", missing)
        .eq("organization_id", orgScopeId);
      rows = [...(extras ?? []), ...rows];
    }
  }

  return {
    rows,
    total,
    page,
    pageSize,
    subjects,
    chapters: chapterRes,
    classes: (classRes.data ?? []) as { id: string; name: string }[],
    languages: languageRes,
  };
}
