"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { normaliseVideoEmbed } from "@/lib/videoEmbed";

/**
 * `videoEmbed` — a video inside the question body.
 *
 * The node stores a provider and a video id, never HTML. The player URL is
 * rebuilt from those two values by `normaliseVideoEmbed()`, so a document that
 * was hand-edited, imported or tampered with cannot produce an iframe pointing
 * anywhere except an allowlisted provider's own player.
 *
 * In the editor the player is rendered inside the document, which is what a
 * teacher needs to confirm the right video was inserted. In the candidate paper
 * `RichContent` renders the same component.
 */

export type VideoEditRequest = (pos: number) => void;

function VideoEmbedView({ node, getPos, extension, selected }: NodeViewProps) {
  const embed = normaliseVideoEmbed(node.attrs);
  const requestEdit = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const pos = typeof getPos === "function" ? getPos() : null;
    const handler = (extension.storage as { onEditRequest?: VideoEditRequest }).onEditRequest;
    if (typeof pos === "number") handler?.(pos);
  };

  if (!embed) {
    return (
      <NodeViewWrapper className="rce-video-node rce-video-node--invalid" data-video-embed="invalid">
        <p className="rce-video-error">
          This video link is not one EVALORA can embed. Remove it and paste the video&apos;s own link again.
        </p>
        <div className="rce-diagram-actions">
          <button type="button" className="rce-diagram-edit" onClick={requestEdit}>Replace video</button>
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      className={`rce-video-node${selected ? " is-selected" : ""}`}
      data-video-embed={embed.provider}
      data-video-id={embed.videoId}
    >
      <figure className="rce-video-figure">
        <div className="rce-video-frame">
          <iframe
            src={embed.embedUrl}
            title={embed.title || "Question video"}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        </div>
        <figcaption className="rce-video-caption">
          <span>{embed.title || `${embed.provider === "youtube" ? "YouTube" : "Vimeo"} video`}</span>
          <span className="rce-video-actions">
            <button type="button" className="rce-diagram-edit" onClick={requestEdit}>Edit video</button>
          </span>
        </figcaption>
      </figure>
    </NodeViewWrapper>
  );
}

export const VideoEmbed = Node.create({
  name: "videoEmbed",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      provider: {
        default: "youtube",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-video-provider") ?? "youtube",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-video-provider": String(attributes.provider ?? "youtube") }),
      },
      videoId: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-video-id") ?? "",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-video-id": String(attributes.videoId ?? "") }),
      },
      start: {
        default: 0,
        parseHTML: (element: HTMLElement) => Number(element.getAttribute("data-video-start") ?? 0) || 0,
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-video-start": String(Number(attributes.start ?? 0) || 0) }),
      },
      end: {
        default: 0,
        parseHTML: (element: HTMLElement) => Number(element.getAttribute("data-video-end") ?? 0) || 0,
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-video-end": String(Number(attributes.end ?? 0) || 0) }),
      },
      title: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-video-title") ?? "",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-video-title": String(attributes.title ?? "") }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-video-embed]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-video-embed": "true" })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(VideoEmbedView);
  },
  addStorage() {
    return { onEditRequest: undefined as VideoEditRequest | undefined };
  },
});
