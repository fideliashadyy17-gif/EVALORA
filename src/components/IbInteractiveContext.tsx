"use client";

import { createContext, useContext, type DragEvent } from "react";
import type { IbAnswer, PublicIbInteractive, PublicIbSlot, PublicIbToken } from "@/lib/ibInteractive";

/**
 * Shared candidate-side state for interactive slots embedded anywhere inside a
 * rich document — prose, table cells, image captions, diagram captions.
 *
 * `RichContent` reads this context to turn `ibBlank` / `ibDrop` nodes into
 * live inputs and drop targets. Outside a candidate surface (admin preview,
 * PDFs, exported documents) the context is null and the nodes render as
 * static, labelled placeholders.
 */
export interface IbInteractiveContextValue {
  config: PublicIbInteractive;
  answer: IbAnswer;
  /** Selected token, set by tapping a token on a touch device. */
  selectedToken: string | null;
  disabled: boolean;
  onBlankChange: (slotId: string, value: string) => void;
  onTokenDrop: (slotId: string, tokenId: string) => void;
  onTokenRemove: (slotId: string, tokenId: string) => void;
  onSelectToken?: (tokenId: string | null) => void;
}

export const IbInteractiveContext = createContext<IbInteractiveContextValue | null>(null);

export function useIbInteractive(): IbInteractiveContextValue | null {
  return useContext(IbInteractiveContext);
}

/** Render one `ibBlank` or `ibDrop` node inside RichContent. */
export function IbSlotField({ attrs }: { attrs: Record<string, unknown> | PublicIbSlot }) {
  const ctx = useIbInteractive();
  const raw = attrs as Record<string, unknown>;
  const id = typeof raw.id === "string" ? raw.id : "";
  const label = typeof raw.label === "string" ? raw.label : "";
  const slot: PublicIbSlot | undefined = ctx?.config.slots.find((s) => s.id === id);
  const width = slot?.width ?? (typeof raw.width === "number" ? raw.width : 8);

  if (!ctx || !slot) {
    return (
      <span className="ib-slot ib-slot--static" data-ib-slot={id}>
        {slot?.kind === "drop" ? `▢ ${label || id}` : `[ ${label || "______"} ]`}
      </span>
    );
  }

  if (slot.kind === "blank") {
    return (
      <input
        type="text"
        className="ib-slot ib-slot--blank"
        data-ib-slot={id}
        aria-label={label || `Answer box ${id}`}
        placeholder={label || "Answer"}
        size={Math.min(24, Math.max(4, width))}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        disabled={ctx.disabled}
        value={ctx.answer.blanks?.[id] ?? ""}
        onChange={(event) => ctx.onBlankChange(id, event.target.value)}
      />
    );
  }

  const placed = (ctx.answer.placements ?? []).filter((p) => p.target === id).map((p) => p.item);
  const tokenById = (tokenId: string): PublicIbToken | undefined => ctx.config.tokens.find((t) => t.id === tokenId);
  const onDrop = (event: DragEvent<HTMLSpanElement>) => {
    event.preventDefault();
    const tokenId = event.dataTransfer.getData("text/ib-token") || ctx.selectedToken;
    if (tokenId) ctx.onTokenDrop(id, tokenId);
  };

  return (
    <span
      className={`ib-slot ib-slot--drop${placed.length ? " is-filled" : ""}`}
      data-ib-slot={id}
      role="group"
      aria-label={label || `Drop zone ${id}`}
      onDragOver={(event) => { if (!ctx.disabled) event.preventDefault(); }}
      onDrop={ctx.disabled ? undefined : onDrop}
      onClick={() => {
        if (!ctx.disabled && ctx.selectedToken) ctx.onTokenDrop(id, ctx.selectedToken);
      }}
    >
      {placed.length ? (
        placed.map((tokenId) => (
          <button
            key={tokenId}
            type="button"
            className="ib-chip ib-chip--placed"
            disabled={ctx.disabled}
            onClick={(event) => { event.stopPropagation(); ctx.onTokenRemove(id, tokenId); }}
            aria-label={`Remove ${tokenById(tokenId)?.label ?? tokenId}`}
          >
            {tokenById(tokenId)?.label ?? tokenId} <span aria-hidden="true">×</span>
          </button>
        ))
      ) : (
        <span className="ib-slot-placeholder">{label || "Drop here"}</span>
      )}
    </span>
  );
}
