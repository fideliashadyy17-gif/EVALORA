"use client";

/**
 * Per-examination formula sheet composer.
 *
 * Teachers pick EXACTLY which library formulas (or custom entries) appear on
 * this paper, grouped under their own headings, and switch sheet access on or
 * off independently of every other examination. Saving stores a validated
 * snapshot in exams.settings.formula_sheet bound to this exam's id — the
 * candidate receives it in-page (FormulaPanel) without leaving the question
 * or disturbing saved answers.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { validateSheetDraft } from "@/lib/formulaLibrary";
import { MathText } from "@/components/MathText";
import { FormulaSheetBuilder } from "./FormulaSheetBuilder";
import { FormulaSheetContents } from "./FormulaSheetContents";
import { Badge, Button, Field, Input } from "@/components/ui";
import { updateExamFormulaSheet } from "@/app/dashboard/exams/actions";
import { Plus, Trash2, X } from "lucide-react";

interface SheetItem {
  latex: string;
  note?: string;
  source?: string;
}
interface SheetGroup {
  title: string;
  items: SheetItem[];
}
interface LibraryEntry {
  id: string;
  topic: string;
  chapter: string | null;
  title: string;
  latex: string;
  note: string | null;
}

export function ExamFormulaSheetCard({
  examId,
  library,
  sheet,
  canEdit,
}: {
  examId: string;
  library: LibraryEntry[];
  sheet: { title: string; enabled: boolean; groups: SheetGroup[] } | null;
  canEdit: boolean;
}) {
  const [enabled, setEnabled] = useState(sheet?.enabled ?? false);
  const [title, setTitle] = useState(sheet?.title ?? "Formulas for this paper");
  const [groups, setGroups] = useState<SheetGroup[]>(
    () => (sheet?.groups ?? []).map((g) => ({ title: g.title, items: [...g.items] })),
  );
  const [subjectFilter, setSubjectFilter] = useState("");
  const [editing, setEditing] = useState<{ group: number; item: number | null; latex: string } | null>(null);
  const [targetGroup, setTargetGroup] = useState(0);
  const [formError, setFormError] = useState("");
  const savedSnapshot = useRef(JSON.stringify({ enabled: sheet?.enabled ?? false, title: sheet?.title ?? "Formulas for this paper", groups: sheet?.groups ?? [] }));
  const submitting = useRef(false);
  const dirty = editing !== null || JSON.stringify({ enabled, title, groups }) !== savedSnapshot.current;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (submitting.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const itemCount = useMemo(() => groups.reduce((n, g) => n + g.items.length, 0), [groups]);

  const visibleLibrary = useMemo(() => {
    const needle = subjectFilter.trim().toLowerCase();
    if (!needle) return library;
    return library.filter((e) => [e.topic, e.chapter ?? "", e.title, e.latex].join(" ").toLowerCase().includes(needle));
  }, [library, subjectFilter]);

  const addToGroup = (entry: LibraryEntry, groupIndex: number) => {
    setGroups((prev) => {
      const next = prev.map((g) => ({ ...g, items: [...g.items] }));
      if (!next[groupIndex]) return prev;
      if (next[groupIndex].items.length >= 12 || next[groupIndex].items.some((i) => i.latex === entry.latex)) return prev;
      next[groupIndex].items.push({ latex: entry.latex, ...(entry.note ? { note: entry.note } : {}), source: entry.id });
      return next;
    });
  };

  const addGroup = () =>
    setGroups((prev) => prev.length < 8 ? [...prev, { title: `Group ${prev.length + 1}`, items: [] }] : prev);

  const removeItem = (g: number, i: number) =>
    setGroups((prev) => prev.map((group, gi) => (gi === g ? { ...group, items: group.items.filter((_, ix) => ix !== i) } : group)));

  const applyFormula = (latex: string) => {
    if (editing) {
      // Update the formula being edited (a modified library formula becomes custom).
      setGroups((prev) => prev.map((group, gi) => {
        if (gi !== editing.group) return group;
        const items = [...group.items];
        if (editing.item === null) {
          if (items.length < 12) items.push({ latex });
        } else if (items[editing.item]) {
          items[editing.item] = { ...items[editing.item], latex, source: undefined };
        }
        return { ...group, items };
      }));
      setEditing(null);
      return;
    }
    // Append to the group the teacher chose on the builder.
    setGroups((prev) => {
      const index = Math.min(Math.max(targetGroup, 0), Math.max(prev.length - 1, 0));
      if (prev.length === 0) {
        return [{ title: "Group 1", items: [{ latex }] }];
      }
      return prev.map((group, gi) => {
        if (gi !== index || group.items.length >= 12) return group;
        return { ...group, items: [...group.items, { latex }] };
      });
    });
  };

  const moveItem = (gi: number, ii: number, direction: -1 | 1) => setGroups((prev) => prev.map((group, index) => {
    if (index !== gi || ii + direction < 0 || ii + direction >= group.items.length) return group;
    const items = [...group.items];
    [items[ii], items[ii + direction]] = [items[ii + direction], items[ii]];
    return { ...group, items };
  }));

  return (
    <div className="space-y-4" data-testid="exam-formula-card">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-evergreen-900/10 pb-4">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Formula Sheet</h2>
        <Badge tone={sheet && sheet.enabled ? "green" : "gray"}>
          {sheet ? (sheet.enabled ? "Available to candidates" : "Saved but hidden") : "Not configured"}
        </Badge>
        <span className="ml-auto text-xs font-medium text-ink-soft">{itemCount} formula(s) selected</span>
      </div>

      {!canEdit ? (
        <p className="text-sm text-ink-soft">
          {sheet && sheet.enabled
            ? `Candidates see "${sheet.title}" inside the paper.`
            : "No formula sheet is available to candidates for this examination."}
        </p>
      ) : (
        <form
          action={updateExamFormulaSheet}
          className="space-y-4"
          onSubmit={(event) => {
            const result = validateSheetDraft(groups);
            if (editing || !result.ok) {
              event.preventDefault();
              setFormError(editing ? "Apply or cancel the formula you are editing first." : "Each group needs a title and at least one formula. Check group and formula limits, then try again.");
              return;
            }
            setFormError("");
            submitting.current = true;
          }}
        >
          <input type="hidden" name="exam_id" value={examId} />
          <input type="hidden" name="mode" value="save" />
          <input type="hidden" name="enabled" value={enabled ? "1" : "0"} />
          <input type="hidden" name="title" value={title} />
          <input type="hidden" name="groups_json" value={JSON.stringify(groups)} />

          <p role="status" className="text-xs text-ink-soft">{dirty ? "Unsaved changes" : sheet ? "No unsaved changes" : "Not saved yet"}</p>
          {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <label className="flex items-center gap-2 text-sm font-medium text-evergreen-900">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-5 w-5 accent-evergreen-700"
              data-testid="formula-enabled-toggle"
            />
            Show this formula sheet to candidates in the examination interface
          </label>

          <Field label="Sheet title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </Field>

          {/* The visual formula keyboard — directly on the page, always visible. */}
          <FormulaSheetBuilder
            initialLatex={editing?.latex ?? ""}
            mode={editing ? "edit" : "add"}
            groupOptions={groups.map((group, id) => ({ id, label: group.title }))}
            targetGroup={Math.min(targetGroup, Math.max(groups.length - 1, 0))}
            onTargetGroupChange={setTargetGroup}
            groupFull={!editing && (groups[Math.min(targetGroup, Math.max(groups.length - 1, 0))]?.items.length ?? 0) >= 12}
            onSubmit={applyFormula}
            onCancel={() => setEditing(null)}
          />

          {/* Group composer */}
          <div className="space-y-3">
            {groups.map((group, gi) => (
              <div key={gi} className="rounded-xl border border-evergreen-900/15 bg-cream/50 p-3" data-testid={`formula-group-${gi}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={group.title}
                    onChange={(e) =>
                      setGroups((prev) => prev.map((g, i) => (i === gi ? { ...g, title: e.target.value } : g)))
                    }
                    maxLength={80}
                    className="max-w-xs"
                    aria-label={`Group ${gi + 1} title`}
                  />
                  <div className="ml-auto flex gap-1">
                    <button type="button" className="rounded border border-evergreen-900/20 px-2 py-1 text-sm disabled:opacity-30" aria-label={`Move group ${gi + 1} up`} disabled={editing !== null || gi === 0} onClick={() => setGroups((prev) => { const next = [...prev]; [next[gi - 1], next[gi]] = [next[gi], next[gi - 1]]; return next; })}>↑</button>
                    <button type="button" className="rounded border border-evergreen-900/20 px-2 py-1 text-sm disabled:opacity-30" aria-label={`Move group ${gi + 1} down`} disabled={editing !== null || gi === groups.length - 1} onClick={() => setGroups((prev) => { const next = [...prev]; [next[gi + 1], next[gi]] = [next[gi], next[gi + 1]]; return next; })}>↓</button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="text-xs"
                    onClick={() => { if (editing) return; setGroups((prev) => prev.filter((_, i) => i !== gi)); }}
                    disabled={editing !== null}
                  >
                    <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Remove group
                  </Button>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {group.items.map((item, ii) => (
                    <li key={`${item.latex}-${ii}`} className="flex items-start gap-2 rounded-lg bg-white px-2.5 py-1.5">
                      <div className="min-w-0 flex-1 overflow-x-auto text-sm text-evergreen-950">
                        <MathText text={`$${item.latex}$`} />
                        <Input value={item.note ?? ""} maxLength={240} aria-label={`Formula ${ii + 1} explanatory note`} placeholder="Explanatory note (optional)" onChange={(e) => setGroups((prev) => prev.map((g, index) => index !== gi ? g : { ...g, items: g.items.map((entry, j) => j === ii ? { ...entry, note: e.target.value } : entry) }))} className="mt-1" />
                      </div>
                      <button type="button" disabled={editing !== null} onClick={() => setEditing({ group: gi, item: ii, latex: item.latex })} className="text-xs font-semibold text-evergreen-700">Edit</button>
                      <button type="button" disabled={editing !== null || ii === 0} onClick={() => moveItem(gi, ii, -1)} aria-label={`Move formula ${ii + 1} up`} className="px-1 disabled:opacity-30">↑</button>
                      <button type="button" disabled={editing !== null || ii === group.items.length - 1} onClick={() => moveItem(gi, ii, 1)} aria-label={`Move formula ${ii + 1} down`} className="px-1 disabled:opacity-30">↓</button>
                      <button
                        type="button"
                        disabled={editing !== null}
                        aria-label="Remove formula from this sheet"
                        className="rounded p-1 text-red-700 hover:bg-red-50"
                        onClick={() => removeItem(gi, ii)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                  {group.items.length === 0 && (
                    <li className="text-xs italic text-ink-soft">No formulas in this group yet.</li>
                  )}
                </ul>
                <Button type="button" variant="outline" className="mt-2 text-xs" disabled={editing !== null || group.items.length >= 12} onClick={() => setTargetGroup(gi)}>
                  <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Build formula for this group
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" className="text-xs" onClick={addGroup} disabled={editing !== null || groups.length >= 8}>
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Add group
            </Button>
          </div>

          <section aria-label="Candidate formula sheet preview" className="rounded-xl border border-evergreen-900/15 bg-cream/50 p-4">
            <h3 className="font-display font-semibold text-evergreen-950">Candidate preview: {title || "Formulas for this paper"}</h3>
            <p className="mb-3 text-xs text-ink-soft">This uses the same layout and formula rendering as the candidate panel.</p>
            <FormulaSheetContents groups={groups} />
          </section>

          {/* Library picker */}
          <div className="rounded-xl border border-evergreen-900/15 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-evergreen-950">Add from the formula library</p>
              <Input
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                placeholder="Filter by topic or chapter…"
                aria-label="Filter library"
                className="ml-auto max-w-[14rem]"
              />
            </div>
            {groups.length === 0 && (
              <p className="mt-2 text-xs text-ink-soft">Create a group first — selected formulas are added to it.</p>
            )}
            <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {visibleLibrary.length === 0 && (
                <p className="text-xs text-ink-soft">
                  The library is empty. Create formulas in the Formula Library first.
                </p>
              )}
              {visibleLibrary.map((entry) => (
                <div key={entry.id} className="flex items-center gap-2 rounded-lg bg-cream/60 px-2.5 py-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-evergreen-950">
                      {entry.title} <span className="font-normal text-ink-soft">· {entry.topic}</span>
                    </p>
                    <div className="overflow-x-auto text-xs text-evergreen-900">
                      <MathText text={`$${entry.latex}$`} />
                    </div>
                  </div>
                  <select
                    className="rounded-md border border-evergreen-900/20 bg-white px-1.5 py-1 text-xs"
                    value=""
                    onChange={(e) => {
                      const gi = Number(e.target.value);
                      if (Number.isFinite(gi)) addToGroup(entry, gi);
                    }}
                    aria-label={`Add ${entry.title} to group`}
                    disabled={groups.length === 0 || editing !== null}
                  >
                    <option value="">Add to…</option>
                    {groups.map((g, gi) => (
                      <option key={gi} value={gi}>{g.title}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" className="text-xs" disabled={editing !== null}>
              Save formula sheet
            </Button>
          </div>
        </form>
      )}

      {canEdit && sheet && (
        <form action={updateExamFormulaSheet}>
          <input type="hidden" name="exam_id" value={examId} />
          <input type="hidden" name="mode" value="clear" />
          <button
            type="submit"
            className="text-xs font-medium text-red-700 underline-offset-2 hover:underline"
            onClick={(e) => {
              if (!window.confirm("Remove the formula sheet from this examination entirely?")) e.preventDefault();
            }}
          >
            Remove sheet from this examination
          </button>
        </form>
      )}
    </div>
  );
}
