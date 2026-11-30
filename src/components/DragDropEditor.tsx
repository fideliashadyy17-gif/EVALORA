"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { MathText } from "@/components/MathText";
import {
  DEFAULT_DRAGDROP_SETTINGS,
  DRAGDROP_LIMITS,
  DRAGDROP_MODES,
  DRAGDROP_SCORINGS,
  dragDropProblems,
  normaliseDragDrop,
  publicDragDrop,
  type DragDropMode,
  type DragDropQuestion,
  type DragDropScoring,
  type DragDropSettings,
} from "@/lib/dragDrop";
import { DragDropResponse } from "@/components/DragDropResponse";

/**
 * Teacher authoring for a drag-and-drop question.
 *
 * This is a plain form, not a JSON editor: items and targets are typed into
 * rows, the correct answer is chosen by putting each item where it belongs, and
 * the whole thing is validated before it can be published. Mathematics is
 * preserved because every label is rendered through `MathText` — the same
 * renderer the paper uses — so `$\frac{1}{2}$` looks the same while editing,
 * in the preview and on the candidate's screen.
 *
 * The value it edits is the stored `config.dragdrop` object. Nothing here
 * invents a second schema: `normaliseDragDrop` is the only reader and it is the
 * same function the scorer uses.
 */

type Mode = DragDropMode;

const MODE_LABELS: Record<Mode, { label: string; hint: string; example: string }> = {
  zones: {
    label: "Drop items into answer zones",
    hint: "Each item belongs in one place. Good for number boxes, equation gaps and labelling a diagram with word targets.",
    example: "Place each value in the correct answer box.",
  },
  categories: {
    label: "Sort items into categories",
    hint: "Each category (group) can hold several items. Good for prime vs composite, rational vs irrational, parts of speech.",
    example: "Sort each number into prime or composite.",
  },
  match: {
    label: "Match one item to one target",
    hint: "Exactly like a matching exercise, but with a visual bank. Good for equation → solution, word → definition.",
    example: "Match each equation with its solution.",
  },
  order: {
    label: "Put items in order",
    hint: "One item per position. Good for solution steps, chronological events, a procedure.",
    example: "Arrange the steps in the order you would solve the equation.",
  },
};

/** A literal string the teacher should type, shown in a monospace chip. */
function TypeMe({ children }: { children: ReactNode }) {
  return <code className="dd-typing">{children}</code>;
}

interface ItemRow {
  id: string;
  label: string;
}
interface TargetRow {
  id: string;
  label: string;
  capacity: string;
}

function nextId(prefix: "i" | "t", taken: Set<string>) {
  let index = taken.size + 1;
  let id = `${prefix}${index}`;
  while (taken.has(id)) id = `${prefix}${++index}`;
  taken.add(id);
  return id;
}

/** What the form starts from, for a brand-new question. */
export function emptyDragDrop(): DragDropQuestion {
  return normaliseDragDrop({
    mode: "zones",
    instructions: "",
    items: [
      { id: "i1", label: "" },
      { id: "i2", label: "" },
    ],
    targets: [
      { id: "t1", label: "" },
      { id: "t2", label: "" },
    ],
    key: {},
    settings: DEFAULT_DRAGDROP_SETTINGS,
  }) as DragDropQuestion;
}

export function DragDropEditor({
  value,
  onChange,
}: {
  value: DragDropQuestion;
  onChange: (next: DragDropQuestion) => void;
}) {
  const question = value;
  const [showPreview, setShowPreview] = useState(false);
  const [previewAnswer, setPreviewAnswer] = useState<unknown>(null);

  const itemRows: ItemRow[] = question.items;
  const targetRows: TargetRow[] = question.targets.map((target) => ({
    id: target.id,
    label: target.label,
    capacity: target.capacity ? String(target.capacity) : "",
  }));

  const patch = (next: Partial<DragDropQuestion>) => onChange({ ...question, ...next });
  const patchSettings = (next: Partial<DragDropSettings>) => onChange({ ...question, settings: { ...question.settings, ...next } });

  const itemIds = useMemo(() => new Set(itemRows.map((item) => item.id)), [itemRows]);
  const targetIds = useMemo(() => new Set(targetRows.map((target) => target.id)), [targetRows]);

  /** Which target each item is keyed to (first target that names it). */
  const keyedTargetOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const target of question.targets) {
      for (const itemId of question.key[target.id] ?? []) if (!map.has(itemId)) map.set(itemId, target.id);
    }
    return map;
  }, [question.key, question.targets]);

  const setItemLabel = (id: string, label: string) =>
    patch({ items: itemRows.map((item) => (item.id === id ? { ...item, label } : item)) });

  const setTargetLabel = (id: string, label: string) =>
    patch({ targets: question.targets.map((target) => (target.id === id ? { ...target, label } : target)) });

  const setTargetCapacity = (id: string, capacity: string) =>
    patch({
      targets: question.targets.map((target) => (target.id === id
        ? { ...target, capacity: capacity ? Math.min(DRAGDROP_LIMITS.capacity, Math.max(1, Number(capacity) || 1)) : undefined }
        : target)),
    });

  const addItem = () => {
    if (itemRows.length >= DRAGDROP_LIMITS.items) return;
    patch({ items: [...itemRows, { id: nextId("i", itemIds), label: "" }] });
  };
  const addTarget = () => {
    if (targetRows.length >= DRAGDROP_LIMITS.targets) return;
    patch({ targets: [...question.targets, { id: nextId("t", targetIds), label: "" }] });
  };
  const removeItem = (id: string) => {
    const key: DragDropQuestion["key"] = {};
    for (const [target, list] of Object.entries(question.key)) key[target] = list.filter((entry) => entry !== id);
    patch({ items: itemRows.filter((item) => item.id !== id), key });
  };
  const removeTarget = (id: string) => {
    const key = { ...question.key };
    delete key[id];
    patch({ targets: question.targets.filter((target) => target.id !== id), key });
  };

  /** Put an item on a target (or take it off). */
  const placeKey = (itemId: string, targetId: string | null) => {
    const key: DragDropQuestion["key"] = {};
    for (const [target, list] of Object.entries(question.key)) {
      key[target] = list.filter((entry) => entry !== itemId);
    }
    if (targetId) {
      // Ordering holds exactly one item per position, so placing a new one
      // replaces whatever was there. Every other format accumulates, which is
      // what a category or a zone with several gaps needs.
      key[targetId] = question.mode === "order" ? [itemId] : [...(key[targetId] ?? []), itemId];
    }
    patch({ key });
  };

  const problems = dragDropProblems(question);
  const preview = publicDragDrop(question, "teacher-preview");

  return (
    <div className="dd-editor" data-dragdrop-editor>
      <div className="dd-editor-head">
        <Field label="Drag-and-drop format" hint={MODE_LABELS[question.mode].hint}>
          <Select
            value={question.mode}
            onChange={(event) => patch({ mode: event.target.value as Mode })}
            aria-label="Drag-and-drop format"
          >
            {DRAGDROP_MODES.map((mode) => (
              <option key={mode} value={mode}>{MODE_LABELS[mode].label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Instructions (optional)" hint="Shown above the interaction. Leave empty to use the format's own instruction.">
          <Input
            value={question.instructions}
            maxLength={DRAGDROP_LIMITS.instructions}
            onChange={(event) => patch({ instructions: event.target.value })}
            placeholder={MODE_LABELS[question.mode].example}
            aria-label="Drag-and-drop instructions"
          />
        </Field>
      </div>

      <div className="dd-editor-columns">
        <section className="dd-editor-panel" aria-labelledby="dd-items-heading">
          <div className="dd-editor-panel-head">
            <h4 id="dd-items-heading">Draggable items <span className="dd-count">{itemRows.length}</span></h4>
            <Button type="button" variant="ghost" onClick={addItem} disabled={itemRows.length >= DRAGDROP_LIMITS.items}>+ Add item</Button>
          </div>
          <p className="dd-editor-hint">
            What the candidate drags. Text or mathematics — anything between dollar signs is typeset,
            so a fraction is written <TypeMe>{"$\\frac{1}{2}$"}</TypeMe>.
          </p>
          <div className="dd-editor-list">
            {itemRows.map((item, index) => (
              <div key={item.id} className="dd-editor-row">
                <span className="dd-editor-index" aria-hidden="true">{String.fromCharCode(65 + (index % 26))}</span>
                <Input
                  value={item.label}
                  onChange={(event) => setItemLabel(item.id, event.target.value)}
                  placeholder={index === 0 ? "e.g. $\\frac{1}{2}$ or Mitochondrion" : "Item text"}
                  aria-label={`Draggable item ${index + 1}`}
                />
                <span className="dd-editor-preview" aria-hidden="true">
                  {item.label ? <MathText text={item.label} /> : null}
                </span>
                <button
                  type="button"
                  className="dd-editor-remove"
                  aria-label={`Remove item ${index + 1}`}
                  onClick={() => removeItem(item.id)}
                >✕</button>
              </div>
            ))}
            {itemRows.length === 0 && <p className="dd-editor-empty">Add at least one item.</p>}
          </div>
        </section>

        <section className="dd-editor-panel" aria-labelledby="dd-targets-heading">
          <div className="dd-editor-panel-head">
            <h4 id="dd-targets-heading">Drop targets <span className="dd-count">{targetRows.length}</span></h4>
            <Button type="button" variant="ghost" onClick={addTarget} disabled={targetRows.length >= DRAGDROP_LIMITS.targets}>+ Add target</Button>
          </div>
          <p className="dd-editor-hint">
            Where items go — answer boxes, categories, rows, or numbered positions for ordering.
          </p>
          <div className="dd-editor-list">
            {targetRows.map((target, index) => (
              <div key={target.id} className="dd-editor-row">
                <span className="dd-editor-index" aria-hidden="true">{index + 1}</span>
                <Input
                  value={target.label}
                  onChange={(event) => setTargetLabel(target.id, event.target.value)}
                  placeholder={index === 0 ? "e.g. Prime numbers" : "Target label"}
                  aria-label={`Drop target ${index + 1}`}
                />
                <Input
                  className="dd-editor-capacity"
                  value={target.capacity}
                  onChange={(event) => setTargetCapacity(target.id, event.target.value)}
                  inputMode="numeric"
                  placeholder="Any"
                  aria-label={`Capacity of target ${index + 1}`}
                  title="How many items this target holds. Leave blank for any number."
                />
                <button
                  type="button"
                  className="dd-editor-remove"
                  aria-label={`Remove target ${index + 1}`}
                  onClick={() => removeTarget(target.id)}
                >✕</button>
              </div>
            ))}
            {targetRows.length === 0 && <p className="dd-editor-empty">Add at least one target.</p>}
          </div>
        </section>
      </div>

      <section className="dd-editor-panel" aria-labelledby="dd-key-heading">
        <div className="dd-editor-panel-head">
          <h4 id="dd-key-heading">Correct answer</h4>
          <span className="dd-editor-hint-inline">Choose, for each item, where it belongs. Selected an item twice to move it.</span>
        </div>
        <div className="dd-key-grid">
          {itemRows.map((item) => {
            const placedAt = keyedTargetOf.get(item.id) ?? "";
            return (
              <div key={item.id} className="dd-key-row">
                <span className="dd-key-item"><MathText text={item.label || "—"} /></span>
                <span className="dd-key-arrow" aria-hidden="true">→</span>
                <Select
                  value={placedAt}
                  onChange={(event) => placeKey(item.id, event.target.value || null)}
                  aria-label={`Correct target for ${item.label || `item ${item.id}`}`}
                >
                  <option value="">Not placed (distractor)</option>
                  {targetRows.map((target) => (
                    <option key={target.id} value={target.id}>{target.label || `Target ${target.id}`}</option>
                  ))}
                </Select>
              </div>
            );
          })}
        </div>
      </section>

      <section className="dd-editor-panel" aria-labelledby="dd-settings-heading">
        <h4 id="dd-settings-heading">Marking</h4>
        <div className="dd-settings-grid">
          <Field label="Scoring" hint="How the marks are shared out.">
            <Select
              value={question.settings.scoring}
              onChange={(event) => patchSettings({ scoring: event.target.value as DragDropScoring })}
              aria-label="Scoring rule"
            >
              {DRAGDROP_SCORINGS.map((scoring) => (
                <option key={scoring} value={scoring}>
                  {scoring === "per_item" ? "Per item placed correctly"
                    : scoring === "per_target" ? "Per target (all of its items must be right)"
                      : "All or nothing"}
                </option>
              ))}
            </Select>
          </Field>
          <label className="dd-toggle">
            <input
              type="checkbox"
              checked={question.settings.partialCredit}
              onChange={(event) => patchSettings({ partialCredit: event.target.checked })}
            />
            <span>Allow partial credit</span>
          </label>
          <label className="dd-toggle">
            <input
              type="checkbox"
              checked={question.settings.reuseItems}
              onChange={(event) => patchSettings({ reuseItems: event.target.checked })}
            />
            <span>An item may be used on more than one target</span>
          </label>
          <label className="dd-toggle">
            <input
              type="checkbox"
              checked={question.settings.distractors}
              onChange={(event) => patchSettings({ distractors: event.target.checked })}
            />
            <span>The bank includes distractors (items that belong nowhere)</span>
          </label>
        </div>
      </section>

      <section className="dd-editor-panel" aria-labelledby="dd-preview-heading">
        <div className="dd-editor-panel-head">
          <h4 id="dd-preview-heading">Preview the student experience</h4>
          <Button type="button" variant="ghost" onClick={() => setShowPreview((current) => !current)}>
            {showPreview ? "Hide preview" : "Show preview"}
          </Button>
        </div>
        {showPreview && preview && (
          <div className="dd-preview">
            <DragDropResponse
              view={preview}
              questionId="teacher-preview"
              fieldId="teacher-preview"
              value={previewAnswer}
              onChange={(answer) => setPreviewAnswer(answer)}
            />
            <p className="dd-editor-hint">This preview is not marked and is not saved; it shows exactly what a candidate gets.</p>
          </div>
        )}
      </section>

      {problems.length > 0 && (
        <div role="alert" className="dd-problems">
          <p className="dd-problems-title">Fix these before publishing:</p>
          <ul>
            {problems.map((problem) => <li key={`${problem.code}-${problem.message}`}>{problem.message}</li>)}
          </ul>
        </div>
      )}
      {problems.length === 0 && (
        <p className="dd-ready" role="status">This question is ready to publish.</p>
      )}
    </div>
  );
}

/** The stored form: strip UI-only state and hand back `config.dragdrop`. */
export function dragDropToConfig(question: DragDropQuestion): Record<string, unknown> {
  const normalised = normaliseDragDrop(question);
  if (!normalised) return {};
  return {
    mode: normalised.mode,
    instructions: normalised.instructions,
    items: normalised.items,
    targets: normalised.targets,
    key: normalised.key,
    settings: normalised.settings,
  };
}

/** Re-create the editor's value from stored configuration. */
export function dragDropFromConfig(raw: unknown): DragDropQuestion {
  return normaliseDragDrop(raw) ?? emptyDragDrop();
}

export { DRAGDROP_MODES, DRAGDROP_SCORINGS };
export type { DragDropMode, DragDropScoring, DragDropSettings, DragDropQuestion };
