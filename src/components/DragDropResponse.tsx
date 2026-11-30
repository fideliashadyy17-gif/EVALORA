"use client";

import { useMemo, useState, type DragEvent, type KeyboardEvent } from "react";
import { MathText } from "./MathText";
import { cn } from "@/lib/utils";
import {
  bankItems,
  dragDropGuidance,
  dragDropStateToAnswer,
  normaliseDragDropAnswer,
  placeItem,
  removeItem,
  returnItemToBank,
  type DragDropAnswer,
  type PublicDragDrop,
} from "@/lib/dragDrop";

/**
 * The candidate's drag-and-drop response.
 *
 * Three input methods, all writing the same `placements` payload:
 *
 *   1. **Drag** an item onto a target (HTML5 drag and drop).
 *   2. **Tap** an item to pick it up, then tap a target. This is the primary
 *      method on a phone, where HTML5 drag is unreliable.
 *   3. **Keyboard**: each item is a button; Enter/Space picks it up, then the
 *      targets are reachable with Tab and Enter/Space drops it. Escape cancels.
 *      Every target announces how many items it holds.
 *
 * `mode: "order"` renders a single ordered column of slots instead of the
 * bank-plus-targets layout, because "put these in order" is one sequence, not a
 * distribution. It saves the same payload.
 *
 * The component is controlled: it owns only the transient "picked up" item and
 * a status message; the placement state lives in the parent so the paper can
 * autosave it exactly like any other answer.
 */

const isSameItem = (a: string, b: string) => a === b;

/**
 * What a label says, in words.
 *
 * Every user-visible message built from an item or target label goes through
 * this, because the label is authored text that may carry mathematics
 * (`$\frac{1}{2}$`). A status line that announced "Placed $\frac{1}{2}$" was
 * read out as a stream of LaTeX commands by a screen reader, and shown as raw
 * source to everyone. The mathematics is already visible in the target itself;
 * the sentence only has to say what moved.
 */
const spokenLabel = (text: string): string =>
  text
    // A formula becomes its own word, so "the value" is still a sentence.
    .replace(/\$\$[^$]*\$\$/g, "the formula")
    .replace(/\$[^$]*\$/g, "the value")
    .replace(/\\\([^)]*\\\)/g, "the value")
    .replace(/\\\[[^\]]*\\\]/g, "the formula")
    .replace(/\s+/g, " ")
    .trim();

export function DragDropResponse({
  view,
  questionId,
  fieldId,
  value,
  disabled = false,
  onChange,
}: {
  view: PublicDragDrop;
  questionId: string;
  fieldId: string;
  value: unknown;
  disabled?: boolean;
  onChange: (answer: DragDropAnswer) => void;
}) {
  const targetIds = useMemo(() => view.targets.map((target) => target.id), [view.targets]);
  const knownItems = useMemo(() => new Set(view.items.map((item) => item.id)), [view.items]);
  const state = useMemo(
    () => normaliseDragDropAnswer(value, new Set(targetIds), knownItems),
    // The saved value is the only external input; `targetIds`/`knownItems` are
    // derived from the immutable question view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [value, view],
  );

  const [picked, setPicked] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");

  const labelOf = useMemo(() => new Map(view.items.map((item) => [item.id, item.label])), [view.items]);
  const targetLabel = useMemo(() => new Map(view.targets.map((target) => [target.id, target.label])), [view.targets]);
  const reuse = view.settings.reuseItems;

  const commit = (next: Record<string, string[]>) => {
    onChange(dragDropStateToAnswer(next, targetIds));
  };

  const drop = (targetId: string, itemId: string) => {
    const capacity = view.targets.find((target) => target.id === targetId)?.capacity ?? null;
    const result = placeItem(state, targetId, itemId, { capacity, reuse });
    if (result.refused === "full") {
      setStatus(`${spokenLabel(targetLabel.get(targetId) ?? "That target")} is full. Remove something first.`);
      return;
    }
    if (result.refused === "duplicate") {
      setStatus(`“${spokenLabel(labelOf.get(itemId) ?? itemId)}” is already there.`);
      return;
    }
    commit(result.state);
    setStatus(`Placed “${spokenLabel(labelOf.get(itemId) ?? itemId)}” in ${spokenLabel(targetLabel.get(targetId) ?? "the target")}.`);
    setPicked(null);
  };

  const putBack = (targetId: string, itemId: string) => {
    commit(removeItem(state, targetId, itemId));
    setStatus(`“${spokenLabel(labelOf.get(itemId) ?? itemId)}” returned to the list.`);
    setPicked(null);
  };

  /** Picks up (or puts down) an item — the shared gesture behind tap and keyboard. */
  const togglePicked = (itemId: string) => {
    if (disabled) return;
    setPicked((current) => {
      const next = isSameItem(current ?? "", itemId) ? null : itemId;
      setStatus(next ? `Picked up “${spokenLabel(labelOf.get(itemId) ?? itemId)}”. Choose a target.` : "");
      return next;
    });
  };

  const onTargetActivate = (targetId: string) => {
    if (disabled) return;
    if (picked) drop(targetId, picked);
  };

  const onTargetKeyDown = (event: KeyboardEvent<HTMLDivElement>, targetId: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onTargetActivate(targetId);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setPicked(null);
      setStatus("");
    }
  };

  // The authored instruction is the teacher's own sentence and comes first. The
  // derived guidance (which explains drag *and* tap *and* keyboard) is only
  // added when the teacher has not already said it: printing both produced the
  // same sentence twice on the candidate's paper.
  const instructions = view.instructions.trim();
  const guidance = dragDropGuidance(view.mode, view.settings);
  const showGuidance = !instructions || !/\b(drag|tap|touch|keyboard)\b/i.test(instructions);

  const bank = bankItems(state, view.items, reuse);
  const remainingTargets = view.targets.length - Object.keys(state).length;

  const itemChip = (itemId: string, compact = false) => {
    const label = labelOf.get(itemId) ?? itemId;
    const isPicked = picked === itemId;
    return (
      <button
        type="button"
        key={`${itemId}-${compact ? "c" : "b"}`}
        className={cn("dd-chip", isPicked && "dd-chip--picked", compact && "dd-chip--compact")}
        aria-pressed={isPicked}
        aria-label={`${spokenLabel(label)}${isPicked ? " — picked up, choose a target" : ""}`}
        draggable={!disabled}
        disabled={disabled}
        onDragStart={(event: DragEvent<HTMLButtonElement>) => {
          event.dataTransfer.setData("text/plain", itemId);
          event.dataTransfer.effectAllowed = "move";
          setDragging(itemId);
        }}
        onDragEnd={() => setDragging(null)}
        onKeyDown={(event) => {
          // Escape puts the item down wherever the focus is: a candidate who
          // picked something up by mistake should not have to find a target to
          // cancel it.
          if (event.key === "Escape" && isPicked) {
            event.preventDefault();
            setPicked(null);
            setStatus("");
          }
        }}
        onClick={() => togglePicked(itemId)}
      >
        <span className="dd-chip-text"><MathText text={label} /></span>
        {isPicked && <span className="dd-chip-cue" aria-hidden="true">→</span>}
      </button>
    );
  };

  /* ── Ordering: one ordered column of slots ─────────────────────────────── */
  if (view.mode === "order") {
    return (
      <div className="dd-root" data-dragdrop-mode="order" data-question-id={questionId} data-field-id={fieldId}>
        {instructions ? <p className="dd-instructions"><MathText text={instructions} /></p> : null}
        {showGuidance ? <p className="dd-guidance">{guidance}</p> : null}
        <p className="dd-status" role="status" aria-live="polite">{status}</p>
        <div className="dd-bank" aria-label="Items to order">
          {bank.length ? bank.map((item) => itemChip(item.id)) : (
            <span className="dd-bank-empty">Every item is placed. Tap one below to take it out again.</span>
          )}
        </div>
        <ol className="dd-order-list">
          {view.targets.map((target, index) => {
            const held = state[target.id] ?? [];
            return (
              <li key={target.id}>
                <div
                  className={cn("dd-target dd-target--order", picked && !disabled && "dd-target--ready")}
                  role="group"
                  aria-label={`Position ${index + 1}${held.length ? `: ${held.map((id) => spokenLabel(labelOf.get(id) ?? id)).join(", ")}` : ", empty"}`}
                  tabIndex={disabled ? -1 : 0}
                  onKeyDown={(event) => onTargetKeyDown(event, target.id)}
                  onClick={() => onTargetActivate(target.id)}
                  onDragOver={(event) => { if (!disabled) event.preventDefault(); }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (disabled) return;
                    const itemId = event.dataTransfer.getData("text/plain");
                    if (itemId) drop(target.id, itemId);
                  }}
                >
                  <span className="dd-order-index" aria-hidden="true">{index + 1}</span>
                  <span className="dd-target-label">{index + 1}. {target.label}</span>
                  <span className="dd-target-contents">
                    {held.length ? held.map((itemId) => (
                      <span key={itemId} className="dd-placed">
                        <span><MathText text={labelOf.get(itemId) ?? itemId} /></span>
                        {!disabled && (
                          <button
                            type="button"
                            className="dd-placed-remove"
                            aria-label={`Remove ${spokenLabel(labelOf.get(itemId) ?? itemId)} from position ${index + 1}`}
                            onClick={(event) => { event.stopPropagation(); putBack(target.id, itemId); }}
                          >×</button>
                        )}
                      </span>
                    )) : <span className="dd-target-empty">{picked ? "Tap to place here" : "Empty"}</span>}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  /* ── Zones / categories / matching: a bank and labelled targets ────────── */
  return (
    <div className="dd-root" data-dragdrop-mode={view.mode} data-question-id={questionId} data-field-id={fieldId}>
      {instructions ? <p className="dd-instructions"><MathText text={instructions} /></p> : null}
      {showGuidance ? <p className="dd-guidance">{guidance}</p> : null}
      <p className="dd-status" role="status" aria-live="polite">{status}</p>

      <div
        className="dd-bank"
        aria-label="Items to place"
        onDragOver={(event) => { if (!disabled) event.preventDefault(); }}
        onDrop={(event) => {
          event.preventDefault();
          if (disabled) return;
          const itemId = event.dataTransfer.getData("text/plain");
          if (itemId) {
            commit(returnItemToBank(state, itemId));
            setStatus(`“${spokenLabel(labelOf.get(itemId) ?? itemId)}” returned to the list.`);
            setPicked(null);
          }
        }}
      >
        {bank.length ? bank.map((item) => itemChip(item.id)) : (
          <span className="dd-bank-empty">
            {reuse ? "All items are placed." : "Everything is placed. Drag an item back here to take it out."}
          </span>
        )}
      </div>

      <div className={cn("dd-target-grid", view.targets.length === 1 && "dd-target-grid--single")}>
        {view.targets.map((target) => {
          const held = state[target.id] ?? [];
          const full = target.capacity != null && held.length >= target.capacity;
          return (
            <div
              key={target.id}
              className={cn(
                "dd-target",
                picked && !disabled && "dd-target--ready",
                dragging && !disabled && "dd-target--hoverable",
                full && "dd-target--full",
              )}
              role="group"
              aria-label={`${spokenLabel(target.label)}: ${held.length ? held.map((id) => spokenLabel(labelOf.get(id) ?? id)).join(", ") : "empty"}${target.capacity ? ` (holds ${target.capacity})` : ""}`}
              tabIndex={disabled ? -1 : 0}
              data-target-id={target.id}
              onKeyDown={(event) => onTargetKeyDown(event, target.id)}
              onClick={() => onTargetActivate(target.id)}
              onDragOver={(event) => { if (!disabled && !full) event.preventDefault(); }}
              onDrop={(event) => {
                event.preventDefault();
                if (disabled) return;
                const itemId = event.dataTransfer.getData("text/plain");
                if (itemId) drop(target.id, itemId);
                setDragging(null);
              }}
            >
              <span className="dd-target-label"><MathText text={target.label} /></span>
              {target.capacity ? (
                <span className="dd-target-capacity" aria-hidden="true">{held.length}/{target.capacity}</span>
              ) : null}
              <span className="dd-target-contents">
                {held.length ? held.map((itemId) => (
                  <span key={itemId} className="dd-placed">
                    <span><MathText text={labelOf.get(itemId) ?? itemId} /></span>
                    {!disabled && (
                      <button
                        type="button"
                        className="dd-placed-remove"
                        aria-label={`Remove ${spokenLabel(labelOf.get(itemId) ?? itemId)} from ${spokenLabel(target.label)}`}
                        onClick={(event) => { event.stopPropagation(); putBack(target.id, itemId); }}
                      >×</button>
                    )}
                  </span>
                )) : (
                  <span className="dd-target-empty">{picked ? "Tap to place here" : "Drop or tap an item here"}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <p className="dd-progress" aria-live="polite">
        {remainingTargets > 0
          ? `${view.targets.length - remainingTargets} of ${view.targets.length} targets filled.`
          : "Every target has something in it."}
        {" "}Your placements save automatically.
      </p>
    </div>
  );
}
