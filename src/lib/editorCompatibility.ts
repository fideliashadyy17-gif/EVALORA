import type { RichDoc, RichNode } from "./content";

// Match the installed Tiptap schema, not the renderer: some imported content
// (notably assessDiagramBlock) can be displayed but cannot be edited here.
const nodes = new Set(["doc", "paragraph", "text", "heading", "bulletList", "orderedList", "listItem", "blockquote", "codeBlock", "horizontalRule", "hardBreak", "image", "table", "tableRow", "tableCell", "tableHeader", "mathInline", "mathBlock", "graphBlock", "geometryBlock", "statsBlock", "dataTableBlock"]);
const marks = new Set(["bold", "italic", "underline", "strike", "code", "link", "textStyle", "highlight"]);

export function unsupportedRichContent(doc: RichDoc | null | undefined): string[] {
  const found = new Set<string>();
  function visit(node: RichNode) {
    if (!nodes.has(node.type)) found.add(node.type);
    for (const mark of node.marks ?? []) if (!marks.has(mark.type)) found.add(mark.type);
    for (const child of node.content ?? []) visit(child);
  }
  if (doc) visit(doc);
  return [...found];
}
