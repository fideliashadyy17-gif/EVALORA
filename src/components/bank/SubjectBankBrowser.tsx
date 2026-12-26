"use client";

import { RichContent } from "@/components/RichContent";
import { Badge, Button, Input, Select } from "@/components/ui";
import { useSubjectBank, type SubjectBankFilters } from "./useSubjectBank";
import {
  DIFFICULTIES, QUESTION_TYPES, UNCLASSIFIED_SUBJECT_ID,
  type BankBrowseResult, type BankQuestionRow,
} from "@/lib/questionBankBrowse";
import { deleteQuestion, setQuestionStatus } from "@/app/dashboard/questions/actions";
import { adminDeleteQuestion, adminSetQuestionStatus } from "@/app/admin/actions";
import { duplicateQuestionAsAdmin, setQuestionReview } from "@/app/admin/questions/actions";
import { enterOrgWorkspace } from "@/app/admin/actions/orgs";
import Link from "next/link";
import { useState } from "react";

function relName(rel: { name: string } | { name: string }[] | null | undefined): string | null {
  return Array.isArray(rel) ? (rel[0]?.name ?? null) : (rel?.name ?? null);
}

const LANGUAGE_LABEL: Record<string, string> = { en: "English", fr: "Français", es: "Español", pt: "Português" };

export function SubjectBankBrowser({
  scope,
  organizationId,
  initial,
  defaultSubjectId = "",
  defaultStatus = "",
  pageSize = 20,
  includeIds,
  mode = "explorer",
  selectedIds,
  onPick,
  permissions,
  addLabel = "Add",
  refreshToken = 0,
}: {
  scope: "org" | "platform";
  organizationId?: string;
  initial: BankBrowseResult;
  defaultSubjectId?: string;
  defaultStatus?: string;
  pageSize?: number;
  includeIds?: string[];
  mode?: "explorer" | "picker";
  selectedIds?: string[];
  onPick?: (q: BankQuestionRow) => void;
  permissions?: { canCreate?: boolean; canEdit?: boolean; canDelete?: boolean; canPublish?: boolean };
  addLabel?: string;
  refreshToken?: number;
}) {
  const bank = useSubjectBank({
    initial, scope, organizationId, defaultSubjectId, defaultStatus, pageSize, includeIds, refreshToken,
  });
  const [showFilters, setShowFilters] = useState(mode === "explorer");
  const { filters, result, loading, error, page, totalPages } = bank;
  const compact = mode === "picker";

  const set = <K extends keyof SubjectBankFilters>(k: K, v: SubjectBankFilters[K]) => bank.setFilter(k, v);
  const currentSubject = result.subjects.find((s) => s.id === filters.subjectId);
  const totalSubjects = result.subjects.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className={compact ? "space-y-3" : "space-y-5"}>
      {/* 1. Subjects first, with question counts; click filters to that subject only. */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className={compact ? "text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft" : "font-display text-base font-semibold text-evergreen-950"}>
            Subjects
          </h2>
          <span className="tabular-nums text-xs text-ink-soft">
            {currentSubject
              ? `${currentSubject.name} · ${currentSubject.count} question${currentSubject.count === 1 ? "" : "s"}`
              : `All subjects · ${totalSubjects} questions`}
          </span>
        </div>
        <div className={compact ? "flex gap-1.5 overflow-x-auto pb-1 scroll-slim" : "flex flex-wrap gap-2"}>
          <button
            type="button"
            onClick={() => bank.setSubject("")}
            aria-pressed={!filters.subjectId}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              !filters.subjectId
                ? "border-evergreen-700 bg-evergreen-700 text-white"
                : "border-evergreen-950/15 bg-white text-evergreen-900 hover:border-evergreen-600/50"
            }`}
          >
            All <span className="ml-1 opacity-75 tabular-nums">{totalSubjects}</span>
          </button>
          {result.subjects.map((s) => {
            const active = filters.subjectId === s.id;
            const isUnclassified = s.id === UNCLASSIFIED_SUBJECT_ID;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => bank.setSubject(s.id)}
                aria-pressed={active}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-evergreen-700 bg-evergreen-700 text-white"
                    : isUnclassified
                      ? "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500"
                      : "border-evergreen-950/15 bg-white text-evergreen-900 hover:border-evergreen-600/50"
                }`}
              >
                {s.name} <span className="ml-1 opacity-75 tabular-nums">{s.count}</span>
              </button>
            );
          })}
        </div>
        {filters.subjectId === UNCLASSIFIED_SUBJECT_ID && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            These questions have no subject yet. They are only classified when the topic or tags make it certain; anything ambiguous stays here.
          </p>
        )}
      </div>

      {/* 2. Filters: class, chapter, type, difficulty, language, status, search */}
      <div className="rounded-xl border border-evergreen-950/10 bg-[#f8f9f6] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={filters.q}
            onChange={(e) => set("q", e.target.value)}
            placeholder={compact ? "Search questions…" : "Search prompts, chapters…"}
            aria-label="Search questions"
            className={compact ? "h-8 min-w-[150px] flex-1 py-1 text-xs" : "h-9 min-w-[200px] flex-1 py-1 text-xs"}
          />
          {compact && (
            <Button type="button" variant="outline" className="h-8 px-2.5 py-1 text-xs" onClick={() => setShowFilters((v) => !v)}>
              {showFilters ? "Hide filters" : "Filters"}
              {bank.activeFilterCount > 0 ? ` (${bank.activeFilterCount})` : ""}
            </Button>
          )}
          {!compact && bank.activeFilterCount > 0 && (
            <button type="button" onClick={bank.resetFilters} className="text-xs font-medium text-evergreen-800 underline underline-offset-2">
              Clear filters
            </button>
          )}
        </div>
        {(showFilters || bank.activeFilterCount > 0) && (
          <div className={`mt-2.5 grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"}`}>
            <Select value={filters.classId} onChange={(e) => set("classId", e.target.value)} aria-label="Filter by class" className="h-8 min-w-0 py-1 text-xs">
              <option value="">Class</option>
              {result.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select value={filters.chapter} onChange={(e) => set("chapter", e.target.value)} aria-label="Filter by chapter" className="h-8 min-w-0 py-1 text-xs">
              <option value="">Chapter</option>
              {result.chapters.map((ch) => <option key={ch} value={ch}>{ch}</option>)}
            </Select>
            <Select value={filters.type} onChange={(e) => set("type", e.target.value)} aria-label="Filter by type" className="h-8 min-w-0 py-1 text-xs">
              <option value="">Type</option>
              {QUESTION_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            <Select value={filters.difficulty} onChange={(e) => set("difficulty", e.target.value)} aria-label="Filter by difficulty" className="h-8 min-w-0 py-1 text-xs">
              <option value="">Difficulty</option>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
            <Select value={filters.language} onChange={(e) => set("language", e.target.value)} aria-label="Filter by language" className="h-8 min-w-0 py-1 text-xs">
              <option value="">Language</option>
              {result.languages.map((l) => <option key={l} value={l}>{LANGUAGE_LABEL[l] ?? l}</option>)}
            </Select>
            {mode === "explorer" && (
              <Select value={filters.status} onChange={(e) => set("status", e.target.value)} aria-label="Filter by status" className="h-8 min-w-0 py-1 text-xs">
                <option value="">Status</option>
                <option value="published">Published</option>
                <option value="pending_review">Pending review</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </Select>
            )}
          </div>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}

      <div className="flex items-center justify-between text-xs text-ink-soft">
        <span className="tabular-nums">
          {loading ? "Loading…" : `${result.total} question${result.total === 1 ? "" : "s"}${filters.subjectId ? ` in ${currentSubject?.name ?? "subject"}` : ""}`}
        </span>
        <span className="tabular-nums">Page {page} / {totalPages}</span>
      </div>

      {result.rows.length === 0 ? (
        <p className="rounded-lg border border-evergreen-950/10 bg-white px-4 py-6 text-center text-sm text-ink-soft">
          No questions match these filters.
        </p>
      ) : compact ? (
        <div className="max-h-[420px] space-y-2 overflow-y-auto scroll-slim">
          {result.rows.map((q) => {
            const isSelected = (selectedIds ?? []).includes(q.id);
            const subjectName = relName(q.subjects);
            const className = relName(q.classes);
            return (
              <div key={q.id} className="rounded-xl border border-evergreen-900/10 bg-white p-3">
                <div className="line-clamp-2 text-sm font-medium text-ink">
                  <RichContent doc={q.prompt_doc ?? null} text={q.prompt} />
                </div>
                <p className="mt-1 text-[11px] text-ink-soft">
                  {[subjectName ?? "Non classées", className, q.topic, q.type.replace(/_/g, " "), `${Number(q.points)} marks`].filter(Boolean).join(" · ")}
                </p>
                <button
                  type="button"
                  disabled={isSelected || !onPick}
                  onClick={() => onPick?.(q)}
                  className="mt-2 rounded-lg border border-evergreen-700/30 bg-evergreen-50 px-2.5 py-1 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-100 disabled:cursor-default disabled:opacity-55"
                >
                  {isSelected ? "In paper" : addLabel}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <ul className="divide-y divide-evergreen-950/[0.07] rounded-xl border border-evergreen-950/10 bg-white">
          {result.rows.map((q) => {
            const subjectName = relName(q.subjects) ?? "Non classées";
            const className = relName(q.classes);
            const orgName = relName(q.organizations);
            const optionCount = q.question_options?.[0]?.count ?? 0;
            return (
              <li key={q.id} className="px-4 py-3.5 transition-colors hover:bg-[#f7faf8]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={q.status === "published" ? "green" : q.status === "pending_review" ? "amber" : "gray"}>
                        {q.status.replace(/_/g, " ")}
                      </Badge>
                      <Badge tone="gray">{q.type.replace(/_/g, " ")}</Badge>
                      <span className="rounded-md bg-evergreen-50 px-2 py-0.5 text-[11px] font-medium text-evergreen-900">{subjectName}</span>
                      {q.topic && <span className="text-[11px] text-ink-soft">{q.topic}</span>}
                      <span className="ml-auto tabular-nums text-xs font-semibold text-evergreen-900 sm:ml-1">
                        {Number(q.points)} pt{Number(q.points) !== 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-[#062518]">
                      <RichContent doc={q.prompt_doc ?? null} text={q.prompt} />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-soft">
                      {className && <span>{className}</span>}
                      {orgName && <span>{orgName}</span>}
                      {q.difficulty && <span className="capitalize">{q.difficulty}</span>}
                      {q.language && <span>{LANGUAGE_LABEL[q.language] ?? q.language}</span>}
                      {optionCount > 0 && <span className="tabular-nums">{optionCount} options</span>}
                      {scope === "platform" && (
                        <span>Review: {q.review_status ?? "draft"}</span>
                      )}
                      {subjectName === "Non classées" && <span className="font-medium text-amber-800">Needs classification</span>}
                    </p>
                    {scope === "platform" && (
                      <div className="mt-1.5 flex flex-wrap gap-x-2 text-xs">
                        {q.review_status !== "approved" && (
                          <form action={setQuestionReview} className="inline">
                            <input type="hidden" name="id" value={q.id} />
                            <input type="hidden" name="review" value="approved" />
                            <input type="hidden" name="back" value="/admin/questions" />
                            <button className="font-semibold text-emerald-800 underline-offset-2 hover:underline">Approve</button>
                          </form>
                        )}
                        {q.review_status !== "rejected" && (
                          <form action={setQuestionReview} className="inline">
                            <input type="hidden" name="id" value={q.id} />
                            <input type="hidden" name="review" value="rejected" />
                            <input type="hidden" name="back" value="/admin/questions" />
                            <button className="font-medium text-red-700 underline-offset-2 hover:underline">Reject</button>
                          </form>
                        )}
                        {q.review_status !== "archived" && (
                          <form action={setQuestionReview} className="inline">
                            <input type="hidden" name="id" value={q.id} />
                            <input type="hidden" name="review" value="archived" />
                            <input type="hidden" name="back" value="/admin/questions" />
                            <button className="font-medium text-ink-soft underline-offset-2 hover:underline">Archive</button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-3 pt-0.5 text-xs font-medium">
                    {scope === "org" ? (
                      <>
                        {permissions?.canEdit && (
                          <Link href={`/dashboard/questions/${q.id}`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">
                            Edit
                          </Link>
                        )}
                        {permissions?.canPublish && q.status !== "published" && (
                          <form action={setQuestionStatus}>
                            <input type="hidden" name="id" value={q.id} />
                            <input type="hidden" name="status" value="published" />
                            <button className="text-amber-800 underline-offset-2 hover:underline">Publish</button>
                          </form>
                        )}
                        {permissions?.canDelete && (
                          <form action={deleteQuestion}>
                            <input type="hidden" name="id" value={q.id} />
                            <button className="text-red-700 underline-offset-2 hover:underline">Delete</button>
                          </form>
                        )}
                      </>
                    ) : (
                      <>
                        <Link href={`/admin/questions/${q.id}`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">
                          Edit with math editor →
                        </Link>
                        <form action={duplicateQuestionAsAdmin} className="inline">
                          <input type="hidden" name="id" value={q.id} />
                          <input type="hidden" name="back" value="/admin/questions" />
                          <button className="text-evergreen-700 underline-offset-2 hover:underline">Duplicate</button>
                        </form>
                        <form action={enterOrgWorkspace} className="inline">
                          <input type="hidden" name="organization_id" value={q.organization_id} />
                          <input type="hidden" name="next" value={`/dashboard/questions/${q.id}`} />
                          <button className="text-gold-800 underline-offset-2 hover:underline">Workspace</button>
                        </form>
                        <form action={adminSetQuestionStatus} className="flex items-center gap-1">
                          <input type="hidden" name="id" value={q.id} />
                          <select name="status" defaultValue={q.status} aria-label={`Status for question ${q.id.slice(0, 8)}`} className="rounded-lg border border-evergreen-900/55 bg-white px-2 py-1 text-xs">
                            <option value="draft">draft</option>
                            <option value="pending_review">pending review</option>
                            <option value="published">published</option>
                            <option value="archived">archived</option>
                          </select>
                          <button className="text-xs font-medium text-evergreen-700 underline-offset-2 hover:underline">Apply</button>
                        </form>
                        <form action={adminDeleteQuestion} className="flex items-center gap-1.5">
                          <input type="hidden" name="id" value={q.id} />
                          <label className="flex items-center gap-1 text-xs text-ink-soft">
                            <input type="checkbox" name="confirm" required className="h-4 w-4 accent-red-700" /> sure?
                          </label>
                          <button className="text-sm font-medium text-red-700 underline-offset-2 hover:underline">Delete</button>
                        </form>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 text-xs">
          <Button type="button" variant="outline" disabled={page <= 1 || loading} onClick={() => bank.goToPage(page - 1)} className="h-8 px-3 py-1 text-xs">
            Previous
          </Button>
          <span className="tabular-nums text-ink-soft">Page {page} of {totalPages}</span>
          <Button type="button" variant="outline" disabled={page >= totalPages || loading} onClick={() => bank.goToPage(page + 1)} className="h-8 px-3 py-1 text-xs">
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
