"use client";

/**
 * Formula Library browser + editor.
 *
 * Subject → topic → chapter organization on the left; a VISUAL mathematical
 * editor on the right. The editor is the shared `MathInputEditor`: the author
 * clicks structures (fraction, root, integral, matrix …) and types into real
 * slots, and the composed formula is stored as LaTeX so candidates, printed
 * papers and PDFs render it through the same KaTeX pipeline.
 *
 * The previous version offered a LaTeX textarea plus 24 shortcut chips that
 * appended raw source to the end of the field. That is what the screenshot in
 * the report shows, and it required the teacher to understand LaTeX. The
 * source view still exists, one click away, for anyone who prefers it.
 */

import { useEffect, useMemo, useState } from "react";
import { MathText } from "@/components/MathText";
import { MathInputEditor } from "@/components/math/MathInputEditor";
import { toLatex, type MathNode } from "@/lib/mathInput";
import { latexToNodes } from "@/lib/mathReopen";
import { FORMULA_LIMITS, type FormulaLibraryEntry } from "@/lib/formulaLibrary";

/** Schema cap for `formula_library.latex` (see FORMULA_LIMITS). */
const FORMULA_LATEX_LIMIT = FORMULA_LIMITS.latex;
import { Button, Field, Input, Select } from "@/components/ui";
import { saveFormula as saveFormulaAction, deleteFormula as deleteFormulaAction } from "@/app/dashboard/formulas/actions";
import { Pencil, Plus, Search, Sigma, Trash2, X } from "lucide-react";

/** Initial KaTeX cards rendered so large libraries (e.g. 229 formulas) open smoothly. */
const INITIAL_VISIBLE_ENTRIES = 24;
const LOAD_MORE_STEP = 32;

export function FormulaLibraryClient({
  subjects,
  grouped,
  canEdit,
}: {
  subjects: { id: string; name: string }[];
  grouped: { topic: string; chapters: { chapter: string | null; entries: FormulaLibraryEntry[] }[] }[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<Partial<FormulaLibraryEntry> | null>(null);
  const [nodes, setNodes] = useState<MathNode[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("");
  const [renderLimit, setRenderLimit] = useState(INITIAL_VISIBLE_ENTRIES);

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);

  const activeSubjects = useMemo(() => {
    const used = new Set<string>();
    for (const g of grouped) {
      for (const c of g.chapters) {
        for (const e of c.entries) {
          if (e.subject_id) used.add(e.subject_id);
        }
      }
    }
    return subjects.filter((s) => used.has(s.id));
  }, [grouped, subjects]);

  const latex = useMemo(() => toLatex(nodes), [nodes]);

  // Seed the editor whenever a different formula is opened.
  useEffect(() => {
    setNodes(latexToNodes(editing?.latex ?? ""));
    setProblems([]);
  }, [editing]);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return grouped
      .map((g) => ({
        ...g,
        chapters: g.chapters
          .map((c) => ({
            ...c,
            entries: c.entries.filter((e) => {
              if (subjectFilter && e.subject_id !== subjectFilter) return false;
              if (!needle) return true;
              const subjName = e.subject_id ? subjectById.get(e.subject_id) ?? "" : "";
              return [e.title, e.latex, e.note ?? "", e.topic, e.chapter ?? "", subjName]
                .join(" ")
                .toLowerCase()
                .includes(needle);
            }),
          }))
          .filter((c) => c.entries.length > 0),
      }))
      .filter((g) => g.chapters.length > 0);
  }, [grouped, filter, subjectFilter, subjectById]);

  const visibleCount = useMemo(
    () => visible.reduce((sum, g) => sum + g.chapters.reduce((s, c) => s + c.entries.length, 0), 0),
    [visible],
  );

  // Reset the KaTeX render window whenever the user filters or switches subject.
  useEffect(() => {
    setRenderLimit(INITIAL_VISIBLE_ENTRIES);
  }, [filter, subjectFilter]);

  // Slice rendered entries across topic → chapter hierarchy so only visible
  // cards run synchronous KaTeX compilation on initial SSR/hydration while
  // search and subject filters still scan 100% of formulas instantaneously.
  const windowedGroups = useMemo(() => {
    if (visibleCount <= renderLimit) return visible;
    let remaining = renderLimit;
    const out: typeof visible = [];
    for (const g of visible) {
      if (remaining <= 0) break;
      const chapters: typeof g.chapters = [];
      for (const c of g.chapters) {
        if (remaining <= 0) break;
        if (c.entries.length <= remaining) {
          chapters.push(c);
          remaining -= c.entries.length;
        } else {
          chapters.push({ ...c, entries: c.entries.slice(0, remaining) });
          remaining = 0;
        }
      }
      if (chapters.length > 0) out.push({ ...g, chapters });
    }
    return out;
  }, [visible, visibleCount, renderLimit]);

  const renderedCount = Math.min(visibleCount, renderLimit);
  const hiddenCount = Math.max(0, visibleCount - renderedCount);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_23rem]">
      <div className="min-w-0 space-y-5">
        {/* Search & Subject Filter Toolbar */}
        <div className="rounded-xl border border-evergreen-950/[0.08] bg-white p-4 shadow-[0_1px_2px_rgba(6,37,24,0.03)]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft/70" aria-hidden="true" />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search by title, topic, chapter, or LaTeX…"
                aria-label="Search formulas"
                className="h-9 pl-9 text-xs"
              />
            </div>
            <span className="tabular-nums text-xs font-medium text-ink-soft">
              {hiddenCount > 0 ? `${renderedCount} of ${visibleCount} shown` : `${visibleCount} shown`}
            </span>
            {canEdit && (
              <Button
                type="button"
                variant="primary"
                className="h-9 px-3.5 text-xs"
                onClick={() => {
                  setEditing({ topic: "", chapter: "", title: "", latex: "", note: "", subject_id: subjectFilter || null });
                }}
              >
                <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> New formula
              </Button>
            )}
          </div>

          {activeSubjects.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-evergreen-950/[0.06] pt-3">
              <button
                type="button"
                onClick={() => setSubjectFilter("")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  !subjectFilter
                    ? "bg-[#0b2b1e] text-white"
                    : "bg-[#f4f6f2] text-ink-soft hover:text-[#062518]"
                }`}
              >
                All subjects
              </button>
              {activeSubjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSubjectFilter(subjectFilter === s.id ? "" : s.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    subjectFilter === s.id
                      ? "bg-[#0b2b1e] text-white"
                      : "bg-[#f4f6f2] text-ink-soft hover:text-[#062518]"
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-evergreen-950/15 bg-[#f9faf8] px-6 py-12 text-center">
            <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-evergreen-800 shadow-sm ring-1 ring-evergreen-950/[0.08]">
              <Sigma className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="font-display text-sm font-semibold text-[#062518]">
              {filter || subjectFilter ? "No matching formulas" : "No formulas yet"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-soft">
              {filter || subjectFilter
                ? "Try clearing the search query or switching subject filters."
                : "Create a formula with the button above — group by topic and chapter so papers can attach exact reference sheets later."}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {windowedGroups.map((group) => {
              const topicCount = visible
                .find((g) => g.topic === group.topic)
                ?.chapters.reduce((s, c) => s + c.entries.length, 0) ?? group.chapters.reduce((s, c) => s + c.entries.length, 0);
              return (
                <section
                  key={group.topic}
                  data-testid={`formula-topic-${group.topic}`}
                  className="space-y-3"
                >
                  <div className="flex items-baseline justify-between gap-2 border-b border-evergreen-950/[0.09] pb-1.5">
                    <h3 className="font-display text-[15px] font-semibold tracking-tight text-[#062518]">
                      {group.topic}
                    </h3>
                    <span className="tabular-nums text-[11px] font-medium uppercase tracking-wider text-ink-soft">
                      {topicCount} {topicCount === 1 ? "entry" : "entries"}
                    </span>
                  </div>
                  {group.chapters.map((chapter) => (
                    <div key={chapter.chapter ?? "__none__"} className="space-y-2">
                      {chapter.chapter && (
                        <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-evergreen-800/80">
                          {chapter.chapter}
                        </p>
                      )}
                      <div className="grid gap-3 sm:grid-cols-2">
                        {chapter.entries.map((entry) => {
                          const subjLabel = entry.subject_id ? subjectById.get(entry.subject_id) : null;
                          const isSelected = editing?.id === entry.id;
                          return (
                            <article
                              key={entry.id}
                              className={`group flex flex-col rounded-xl border bg-white p-4 shadow-[0_1px_2px_rgba(6,37,24,0.03)] transition-all ${
                                isSelected
                                  ? "border-evergreen-700 ring-1 ring-evergreen-700/20"
                                  : "border-evergreen-950/[0.09] hover:border-evergreen-700/30"
                              }`}
                              data-testid="formula-entry"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-[13.5px] font-semibold text-[#062518]">
                                    {entry.title}
                                  </p>
                                  {subjLabel && (
                                    <p className="mt-0.5 text-[11px] font-medium text-ink-soft">
                                      {subjLabel}
                                    </p>
                                  )}
                                </div>
                                {canEdit && (
                                  <div className="flex shrink-0 items-center gap-0.5">
                                    <button
                                      type="button"
                                      aria-label={`Edit ${entry.title}`}
                                      className="rounded-md p-1.5 text-ink-soft transition-colors hover:bg-[#f2f5f1] hover:text-[#062518]"
                                      onClick={() => setEditing(entry)}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <form action={deleteFormulaAction}>
                                      <input type="hidden" name="id" value={entry.id} />
                                      <button
                                        type="submit"
                                        aria-label={`Remove ${entry.title}`}
                                        className="rounded-md p-1.5 text-ink-soft transition-colors hover:bg-red-50 hover:text-red-700"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </form>
                                  </div>
                                )}
                              </div>
                              <div className="mt-3 flex min-h-[3.25rem] items-center justify-center overflow-x-auto rounded-lg border border-evergreen-950/[0.06] bg-[#f6f8f5] px-3 py-2.5 text-[15px] text-[#062518]">
                                <MathText text={`$${entry.latex}$`} />
                              </div>
                              {entry.note && (
                                <p className="mt-2.5 text-xs leading-relaxed text-ink-soft">{entry.note}</p>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </section>
              );
            })}
            {hiddenCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-evergreen-950/[0.08] bg-[#f8f9f6] px-4 py-3 text-xs text-ink-soft">
                <span className="tabular-nums">
                  Showing {renderedCount} of {visibleCount} matching formulas
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 px-3 text-xs"
                    onClick={() => setRenderLimit((n) => n + LOAD_MORE_STEP)}
                  >
                    Show {Math.min(LOAD_MORE_STEP, hiddenCount)} more
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-3 text-xs"
                    onClick={() => setRenderLimit(visibleCount)}
                  >
                    Show all ({visibleCount})
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scientific editor */}
      <aside className="xl:sticky xl:top-20 xl:h-fit">
        <div className="rounded-xl border border-evergreen-950/[0.09] bg-white p-5 shadow-[0_1px_2px_rgba(6,37,24,0.03)]">
          <div className="flex items-center gap-2 border-b border-evergreen-950/[0.06] pb-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-evergreen-50 text-evergreen-800">
              <Sigma className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="font-display text-[15px] font-semibold text-[#062518]">
              {editing?.id ? "Edit formula" : editing ? "New formula" : "Scientific editor"}
            </h3>
          </div>
          {!editing ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">
              Select a formula to edit, or create a new one. Supports equations, fractions, powers, roots, integrals,
              derivatives, symbols and units through LaTeX with live preview.
            </p>
          ) : (
            <form action={saveFormulaAction} className="mt-3 space-y-3">
              {editing.id && <input type="hidden" name="id" value={editing.id} />}
              <Field label="Title">
                <Input name="title" defaultValue={editing.title ?? ""} required maxLength={160} placeholder="Quadratic formula" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Topic">
                  <Input name="topic" defaultValue={editing.topic ?? ""} required maxLength={120} placeholder="Algebra" />
                </Field>
                <Field label="Chapter (optional)">
                  <Input name="chapter" defaultValue={editing.chapter ?? ""} maxLength={120} placeholder="Equations" />
                </Field>
              </div>
              <Field label="Subject">
                <Select name="subject_id" defaultValue={editing.subject_id ?? ""}>
                  <option value="">All subjects</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </Field>
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-evergreen-900" id="formula-editor-label">
                  Formula
                </p>
                <div className="overflow-hidden rounded-xl border border-evergreen-900/20 bg-white">
                  <MathInputEditor
                    value={nodes}
                    onChange={setNodes}
                    onProblemsChange={setProblems}
                    ariaLabel="Formula editor"
                    maxLatex={FORMULA_LATEX_LIMIT}
                    suggested={["frac", "sqrt", "nthroot", "power", "pi", "int"]}
                  />
                </div>
                <input type="hidden" name="latex" value={latex} />
                <p className="text-[11px] text-ink-soft">
                  {nodes.length === 0
                    ? "Build the formula by clicking structures — nothing has to be typed as LaTeX."
                    : problems.length
                      ? "Complete every slot before saving."
                      : "Ready to save."}
                </p>
              </div>
              <Field label="Note (optional)">
                <Input name="note" defaultValue={editing.note ?? ""} maxLength={240} placeholder="Shown under the formula" />
              </Field>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  className="text-xs"
                  disabled={nodes.length === 0 || problems.length > 0}
                >Save formula</Button>
                <Button type="button" variant="outline" className="text-xs" onClick={() => setEditing(null)}>
                  <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Cancel
                </Button>
              </div>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
