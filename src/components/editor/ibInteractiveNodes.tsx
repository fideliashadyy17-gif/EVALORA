"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";

/**
 * Inline interactive slots for the IB visual editor.
 *
 * A teacher places a blank box or a drop zone exactly where it belongs — inside
 * a sentence, a table cell or a figure caption — by clicking one toolbar button.
 * The nodes carry only an id, a short label and a size; the answer key lives in
 * `questions.config.ib.slots` and never in the document that reaches a student.
 */

function SlotNodeView({ node, selected, extension }: NodeViewProps) {
  const id = String(node.attrs.id ?? "");
  const label = String(node.attrs.label ?? "");
  const kind = node.type.name === "ibBlank" ? "blank" : "drop";
  const requestEdit = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const handler = (extension.storage as { onSlotEdit?: (id: string, kind: "blank" | "drop") => void }).onSlotEdit;
    handler?.(id, kind);
  };
  return (
    <NodeViewWrapper as="span" className={`ib-editor-slot ib-editor-slot--${kind}${selected ? " is-selected" : ""}`}>
      <button type="button" onClick={requestEdit} title="Edit this slot's answer key in the Interactive panel">
        {kind === "blank" ? `[ ${label || id} ]` : `▢ ${label || id}`}
      </button>
    </NodeViewWrapper>
  );
}

function makeSlotNode(name: "ibBlank" | "ibDrop", defaults: { width: number; capacity: number }) {
  return Node.create({
    name,
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,
    draggable: false,
    addAttributes() {
      return {
        id: {
          default: "",
          parseHTML: (el) => el.getAttribute("data-ib-id") ?? "",
          renderHTML: (attrs) => ({ "data-ib-id": String(attrs.id ?? "") }),
        },
        label: {
          default: "",
          parseHTML: (el) => el.getAttribute("data-ib-label") ?? "",
          renderHTML: (attrs) => ({ "data-ib-label": String(attrs.label ?? "") }),
        },
        width: {
          default: defaults.width,
          parseHTML: (el) => Number(el.getAttribute("data-ib-width") ?? defaults.width) || defaults.width,
          renderHTML: (attrs) => ({ "data-ib-width": String(Number(attrs.width ?? defaults.width) || defaults.width) }),
        },
        capacity: {
          default: defaults.capacity,
          parseHTML: (el) => Number(el.getAttribute("data-ib-capacity") ?? defaults.capacity) || defaults.capacity,
          renderHTML: (attrs) => ({ "data-ib-capacity": String(Number(attrs.capacity ?? defaults.capacity) || defaults.capacity) }),
        },
      };
    },
    parseHTML() {
      return [{ tag: `span[data-ib-node="${name}"]` }];
    },
    renderHTML({ HTMLAttributes }) {
      return ["span", mergeAttributes(HTMLAttributes, { "data-ib-node": name })];
    },
    addNodeView() {
      return ReactNodeViewRenderer(SlotNodeView);
    },
    addStorage() {
      return { onSlotEdit: undefined as ((id: string, kind: "blank" | "drop") => void) | undefined };
    },
  });
}

export const IbBlank = makeSlotNode("ibBlank", { width: 8, capacity: 1 });
export const IbDrop = makeSlotNode("ibDrop", { width: 8, capacity: 1 });
