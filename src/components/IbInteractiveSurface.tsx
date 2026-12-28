"use client";

import { useRef, useState, type DragEvent } from "react";
import { MathText } from "./MathText";
import { IbInteractiveContext, IbSlotField, type IbInteractiveContextValue } from "./IbInteractiveContext";
import type { IbAnswer, PublicIbInteractive, PublicIbToken } from "@/lib/ibInteractive";

/**
 * The candidate-side surface for the additive IB interactive layer.
 *
 * Designed for mouse AND tablet: every token is ≥ 48 px, a token can be dragged
 * OR tapped then dropped, a filled box can be emptied with one tap, and Undo /
 * Reset are always within reach. All interactions also flow into the existing
 * `answer.ib` save queue, so autosave, restore and server validation are shared
 * with every other question type.
 */
export function IbInteractiveSurface({
  config,
  answer,
  onChange,
  disabled = false,
  onUndo,
  onReset,
  children,
}: {
  config: PublicIbInteractive;
  answer: IbAnswer;
  onChange: (next: IbAnswer) => void;
  disabled?: boolean;
  onUndo?: () => void;
  onReset?: () => void;
  /** Question prompt rendered inside the same interactive context. */
  children?: React.ReactNode;
}) {
  const [selectedToken, setSelectedToken] = useState<string | null>(null);
  const [pendingLeft, setPendingLeft] = useState<string | null>(null);

  const update = (next: IbAnswer) => {
    if (!disabled) onChange(next);
  };

  const onBlankChange = (slotId: string, value: string) => {
    update({ ...answer, blanks: { ...(answer.blanks ?? {}), [slotId]: value } });
  };

  const onTokenRemove = (slotId: string, tokenId: string) => {
    update({
      ...answer,
      placements: (answer.placements ?? []).filter((p) => !(p.target === slotId && p.item === tokenId)),
    });
  };

  const onTokenDrop = (slotId: string, tokenId: string) => {
    if (disabled) return;
    const slot = config.slots.find((s) => s.id === slotId);
    if (!slot || slot.kind !== "drop") return;
    const existing = (answer.placements ?? []).filter((p) => p.target === slotId);
    const alreadyHere = existing.some((p) => p.item === tokenId);
    if (alreadyHere) return;
    // Remove the token from any other slot unless reuse is allowed.
    const remaining = config.settings.allowReuse
      ? (answer.placements ?? []).filter((p) => !(p.target === slotId && p.item === tokenId))
      : (answer.placements ?? []).filter((p) => p.item !== tokenId);
    if (existing.length >= slot.capacity) return;
    update({ ...answer, placements: [...remaining, { target: slotId, item: tokenId }] });
    // Clear the armed tile after a successful placement so tapping the same
    // tile again re-arms it (needed for reuse across several boxes).
    setSelectedToken(null);
  };

  const toggleHotspot = (id: string) => {
    const current = answer.hotspots ?? [];
    update({ ...answer, hotspots: current.includes(id) ? current.filter((x) => x !== id) : [...current, id] });
  };

  const connect = (left: string, right: string) => {
    const kept = (answer.connections ?? []).filter((c) => c.left !== left);
    update({ ...answer, connections: [...kept, { left, right }] });
    setPendingLeft(null);
  };

  const ctx: IbInteractiveContextValue = {
    config,
    answer,
    selectedToken,
    disabled,
    onBlankChange,
    onTokenDrop,
    onTokenRemove,
    onSelectToken: setSelectedToken,
  };

  const dropSlots = config.slots.filter((s) => s.kind === "drop");
  const blankSlots = config.slots.filter((s) => s.kind === "blank");
  const hasTokens = config.tokens.length > 0;
  const hasHotspots = config.hotspots.length > 0;
  const hasConnections = config.connections.length > 0;
  const inlineSlotIds = collectInlineSlotIds(children);
  const orphanDrops = dropSlots.filter((s) => !inlineSlotIds.has(s.id));
  const orphanBlanks = blankSlots.filter((s) => !inlineSlotIds.has(s.id));

  return (
    <IbInteractiveContext.Provider value={ctx}>
      <div className="ib-interactive" data-ib-interactive="true" data-ib-criterion={config.criterion}>
        <div className="ib-interactive-header">
          {config.instructions ? <p className="ib-instructions">{config.instructions}</p> : null}
          <span className="ib-criterion" title={`MYP Criterion ${config.criterion}`}>
            MYP {config.criterion}
          </span>
        </div>

        {config.settings.showUndo || config.settings.showReset ? (
          <div className="ib-actions">
            {config.settings.showUndo && onUndo ? (
              <button type="button" className="ib-action" disabled={disabled} onClick={onUndo}>↶ Undo</button>
            ) : null}
            {config.settings.showReset && onReset ? (
              <button type="button" className="ib-action" disabled={disabled} onClick={onReset}>⟲ Reset</button>
            ) : null}
          </div>
        ) : null}

        {children}

        {/* Token bank — visible when there are drop zones or drag-and-drop tokens. */}
        {hasTokens && (dropSlots.length > 0 || config.settings.distractors) ? (
          <div className="ib-bank-wrap">
            <p className="ib-section-title">
              Drag a tile into a box, or tap a tile and then tap the box.
              {config.settings.allowReuse ? " Tiles may be reused." : ""}
            </p>
            <div className="ib-bank" role="list" aria-label="Answer tiles">
              {config.tokens.map((token) => {
                const used = config.settings.allowReuse
                  ? (answer.placements ?? []).filter((p) => p.item === token.id).length > 0
                  : (answer.placements ?? []).some((p) => p.item === token.id);
                return (
                  <TokenChip
                    key={token.id}
                    token={token}
                    selected={selectedToken === token.id}
                    used={used && !config.settings.allowReuse}
                    disabled={disabled}
                    onSelect={() => setSelectedToken(selectedToken === token.id ? null : token.id)}
                  />
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Explicit drop / blank list when the teacher did not place inline nodes. */}
        {orphanDrops.length ? (
          <div className="ib-slot-list">
            {orphanDrops.map((slot) => (
              <span key={slot.id}><IbSlotField attrs={slot} /></span>
            ))}
          </div>
        ) : null}

        {orphanBlanks.length ? (
          <div className="ib-slot-list">
            {orphanBlanks.map((slot) => (
              <label key={slot.id} className="ib-blank-row">
                <span>{slot.label || `Answer ${slot.id}`}</span>
                <IbSlotField attrs={slot} />
              </label>
            ))}
          </div>
        ) : null}

        {hasHotspots ? (
          <ImageHotspots
            config={config}
            selected={answer.hotspots ?? []}
            disabled={disabled}
            onToggle={toggleHotspot}
          />
        ) : null}

        {hasConnections ? (
          <ConnectionsBoard
            config={config}
            connections={answer.connections ?? []}
            pendingLeft={pendingLeft}
            disabled={disabled}
            onChooseLeft={setPendingLeft}
            onConnect={connect}
            onRemove={(left) => update({ ...answer, connections: (answer.connections ?? []).filter((c) => c.left !== left) })}
          />
        ) : null}
      </div>
    </IbInteractiveContext.Provider>
  );
}

function collectInlineSlotIds(children: React.ReactNode): Set<string> {
  // Inline slots may live in a RichContent `doc` prop OR in the `prompt_doc`
  // of a QuestionRunner nested under this provider. Rendering a standalone box
  // as well would duplicate the field and confuse both candidate and marker.
  const ids = new Set<string>();
  const scan = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    const serialised = JSON.stringify(value);
    for (const match of serialised.matchAll(/\{"type":"(?:ibBlank|ibDrop)","attrs":\{"id":"([^"]+)"/g)) {
      ids.add(match[1]);
    }
  };
  const walk = (node: React.ReactNode) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    if ("props" in node && node.props && typeof node.props === "object") {
      const props = node.props as Record<string, unknown>;
      if (typeof props["data-ib-slot"] === "string") ids.add(props["data-ib-slot"] as string);
      scan(props.doc);
      scan(props.question);
      if (props.children) walk(props.children as React.ReactNode);
    }
  };
  walk(children);
  return ids;
}

function TokenChip({
  token,
  selected,
  used,
  disabled,
  onSelect,
}: {
  token: PublicIbToken;
  selected: boolean;
  used: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const onDragStart = (event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.setData("text/ib-token", token.id);
    event.dataTransfer.effectAllowed = "move";
  };
  return (
    <button
      type="button"
      className={`ib-chip ib-chip--bank ib-chip--${token.kind}${selected ? " is-selected" : ""}${used ? " is-used" : ""}`}
      disabled={disabled || used}
      draggable={!disabled && !used}
      onDragStart={onDragStart}
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`Tile ${token.label}${used ? " (already placed)" : ""}`}
    >
      <MathText text={token.label} />
    </button>
  );
}

function ImageHotspots({
  config,
  selected,
  disabled,
  onToggle,
}: {
  config: PublicIbInteractive;
  selected: string[];
  disabled: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="ib-hotspots" data-ib-hotspots="true">
      <p className="ib-section-title">Click or tap each region of the image that answers the question.</p>
      <div className="ib-hotspot-stage">
        {config.backgroundUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={config.backgroundUrl} alt="Interactive diagram for this question" className="ib-hotspot-image" />
        ) : (
          <div className="ib-hotspot-empty">No background image configured</div>
        )}
        {config.hotspots.map((h) => {
          const style = h.shape === "circle"
            ? { left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%`, borderRadius: "9999px" }
            : { left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` };
          const isSelected = selected.includes(h.id);
          return (
            <button
              key={h.id}
              type="button"
              disabled={disabled}
              className={`ib-hotspot${isSelected ? " is-selected" : ""}`}
              style={style}
              onClick={() => onToggle(h.id)}
              aria-pressed={isSelected}
              aria-label={`Region: ${h.label}`}
            >
              <span>{h.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const ROW_H = 52;

function ConnectionsBoard({
  config,
  connections,
  pendingLeft,
  disabled,
  onChooseLeft,
  onConnect,
  onRemove,
}: {
  config: PublicIbInteractive;
  connections: { left: string; right: string }[];
  pendingLeft: string | null;
  disabled: boolean;
  onChooseLeft: (left: string | null) => void;
  onConnect: (left: string, right: string) => void;
  onRemove: (left: string) => void;
}) {
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const leftItems = [...new Set(config.connections.map((c) => c.left))];
  const rightItems = [...new Set(config.connections.map((c) => c.right))];
  const leftIdx = new Map(leftItems.map((item, i) => [item, i]));
  const rightIdx = new Map(rightItems.map((item, i) => [item, i]));

  return (
    <div className="ib-connections" data-ib-connections="true">
      <p className="ib-section-title">
        {pendingLeft ? `Now choose the matching item on the right for “${pendingLeft}”.` : "Tap an item on the left, then its match on the right."}
      </p>
      <div className="ib-connections-grid">
        <div className="ib-connections-col" ref={leftRef}>
          {leftItems.map((item) => {
            const linked = connections.find((c) => c.left === item);
            return (
              <button
                key={item}
                type="button"
                disabled={disabled}
                className={`ib-connection-node${pendingLeft === item ? " is-pending" : ""}${linked ? " is-linked" : ""}`}
                onClick={() => onChooseLeft(pendingLeft === item ? null : item)}
              >
                <MathText text={item} />
              </button>
            );
          })}
        </div>
        <svg
          className="ib-connections-lines"
          viewBox={`0 0 100 ${Math.max(leftItems.length, rightItems.length) * ROW_H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {connections.map((c) => {
            const li = leftIdx.get(c.left);
            const ri = rightIdx.get(c.right);
            if (li === undefined || ri === undefined) return null;
            return (
              <line
                key={`${c.left}-${c.right}`}
                x1="0"
                y1={li * ROW_H + ROW_H / 2}
                x2="100"
                y2={ri * ROW_H + ROW_H / 2}
              />
            );
          })}
        </svg>
        <div className="ib-connections-col" ref={rightRef}>
          {rightItems.map((item) => (
            <button
              key={item}
              type="button"
              disabled={disabled || !pendingLeft}
              className={`ib-connection-node${pendingLeft ? " is-target" : ""}`}
              onClick={() => pendingLeft && onConnect(pendingLeft, item)}
            >
              <MathText text={item} />
            </button>
          ))}
        </div>
      </div>
      {connections.length ? (
        <div className="ib-connection-summary">
          {connections.map((c) => (
            <span key={c.left} className="ib-connection-pair">
              {c.left} → {c.right}
              <button type="button" disabled={disabled} onClick={() => onRemove(c.left)} aria-label={`Remove connection ${c.left} to ${c.right}`}>×</button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
