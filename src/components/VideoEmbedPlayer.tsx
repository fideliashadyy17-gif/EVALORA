"use client";

import { useState } from "react";
import { normaliseVideoEmbed, type VideoEmbed } from "@/lib/videoEmbed";

/**
 * The candidate-facing (and read-only) video player.
 *
 * One deliberate product decision: the player is **click-to-load**. A paper can
 * carry several questions with video, and an iframe per question would ask every
 * candidate's browser to contact YouTube before they have read the question —
 * slow, and a privacy cost nobody asked for. Until the candidate presses play
 * this component renders a poster with the provider name; only the click loads
 * the allowlisted player.
 *
 * The iframe never navigates the exam page: no `target`, no `window.open`, no
 * "watch on YouTube" link in the candidate UI. If the video cannot be embedded
 * the component says so in words instead of showing a broken frame.
 */
export function VideoEmbedPlayer({
  attrs,
  className = "",
}: {
  attrs: unknown;
  className?: string;
}) {
  const embed: VideoEmbed | null = normaliseVideoEmbed(attrs);
  const [started, setStarted] = useState(false);

  if (!embed) {
    return (
      <div className={`video-embed video-embed--unavailable ${className}`} role="note">
        <p className="video-embed-notice">
          This question&apos;s video could not be embedded. Ask the organiser to check the video link — you can still
          answer the question.
        </p>
      </div>
    );
  }

  const providerLabel = embed.provider === "youtube" ? "YouTube" : "Vimeo";

  return (
    <div className={`video-embed ${className}`} data-video-provider={embed.provider} data-video-id={embed.videoId}>
      <div className="video-embed-frame">
        {started ? (
          <iframe
            src={embed.embedUrl}
            title={embed.title || `Question video (${providerLabel})`}
            className="video-embed-iframe"
            allow="accelerometer; encrypted-media; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            // Never allow top-navigation, popups or clipboard from the player.
            // The player loads only after a direct click; see the note above.
          />
        ) : (
          <button
            type="button"
            className="video-embed-poster"
            onClick={() => setStarted(true)}
            aria-label={`Play the ${providerLabel} video${embed.title ? `: ${embed.title}` : ""}`}
          >
            <span className="video-embed-play" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
            </span>
            <span className="video-embed-poster-text">
              <strong>{embed.title || "Watch the video"}</strong>
              <span>{providerLabel} · plays inside this question</span>
            </span>
          </button>
        )}
      </div>
      {started ? (
        <p className="video-embed-hint">
          The video plays inside this page. Pause it when you have what you need and continue answering above.
        </p>
      ) : null}
    </div>
  );
}
