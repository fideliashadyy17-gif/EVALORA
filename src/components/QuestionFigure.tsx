"use client";

import { useState } from "react";

/**
 * A question's figure, with an honest failure state.
 *
 * Question media is referenced by path (`/exam-figures/...`,
 * `/abacus-figures/...`) or by an uploaded public URL. When the referenced
 * asset is missing from the deployment, a bare `<img>` renders nothing at all:
 * the candidate sees a question that refers to "the diagram below" with no
 * diagram, and no error anywhere. That is indistinguishable from a rendering
 * bug and silently invalidates the question.
 *
 * This component keeps the exact same markup when the image loads, and replaces
 * it with a visible, accessible message when it does not. It never invents
 * artwork and never hides the problem: the path stays on screen so an
 * invigilator, teacher or administrator can report precisely which asset is
 * missing.
 *
 * Server components may render this directly; only the failure state needs the
 * browser, so the client boundary starts here.
 */
export function QuestionFigure({
  src,
  alt,
  caption,
  width = 100,
  className = "rich-figure",
  eager = false,
}: {
  src: string;
  alt?: string;
  caption?: string;
  /** Percentage of the column width, clamped exactly like the authored value. */
  width?: number;
  className?: string;
  /** Load immediately instead of lazily (the figure is above the fold). */
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const maxWidth = `${Math.min(Math.max(width, 10), 100)}%`;

  if (failed) {
    return (
      <figure className={`${className} question-figure-missing`} style={{ maxWidth }}>
        <div role="alert" className="question-figure-missing__notice">
          <p className="font-semibold">This figure could not be loaded.</p>
          <p className="mt-1">
            The examination is missing an image that belongs to this question. Do not guess at the figure — tell
            your invigilator or teacher, who can restore it.
          </p>
          <code className="mt-2 block break-all text-[0.72rem] opacity-80">{src}</code>
        </div>
        {caption ? <figcaption>{caption}</figcaption> : null}
      </figure>
    );
  }

  return (
    <figure className={className} style={{ maxWidth }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt ?? ""}
        loading={eager ? "eager" : "lazy"}
        onError={() => setFailed(true)}
      />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
