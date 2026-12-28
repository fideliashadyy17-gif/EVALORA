/**
 * Video embedding for questions — a closed provider allowlist.
 *
 * A teacher pastes a link; EVALORA recognises it, validates it, and stores a
 * **normalised player URL**, never the raw string. Nothing a teacher types is
 * ever inserted as iframe HTML: the renderer only ever emits an `<iframe src>`
 * built here, per provider, with fixed attributes.
 *
 * YouTube is the primary provider. The other entries exist because they are
 * cheap to support safely and are common in schools; every one of them is
 * implemented from a canonical URL template rather than by passing the input
 * through.
 *
 * Persistence is one rich-document node:
 *
 *   { type: "videoEmbed", attrs: { provider, videoId, title, start, end } }
 *
 * which is also projectable to plain text (`[Video: title]`) and to the PDF
 * (`[Video available in the online paper: URL]`), so print and screen agree.
 *
 * YouTube always uses the privacy-enhanced `youtube-nocookie.com/embed/...`
 * player with related videos, annotations and external links switched off.
 */

export const VIDEO_PROVIDERS = ["youtube", "vimeo"] as const;
export type VideoProvider = (typeof VIDEO_PROVIDERS)[number];

export interface VideoEmbed {
  provider: VideoProvider;
  /** Provider-specific id — the only part of the URL that is ever trusted. */
  videoId: string;
  /** Player URL, built here from the id; never from the teacher's string. */
  embedUrl: string;
  /** Canonical watch URL, for the print/PDF footnote and for "open in a tab". */
  watchUrl: string;
  /** Optional in-video start offset, in whole seconds. */
  start: number;
  /** Optional in-video end offset, in whole seconds (0 = play to the end). */
  end: number;
  /** Provider-supplied title, when the link carries one. */
  title: string;
}

export interface VideoParseResult {
  ok: boolean;
  /** Present when ok. */
  embed?: VideoEmbed;
  /** A precise, teacher-facing explanation when the link is unusable. */
  error?: string;
  /** True when the URL is a provider link that uses a form we cannot embed. */
  unembeddable?: boolean;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

/** Parse a `t=`/`start=` offset (e.g. "90", "1m30s", "90s") into seconds. */
export function parseStartOffset(raw: string | null): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) return Math.min(86_400, Number(trimmed));
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!match || !match[0]) return 0;
  const [, h, m, s] = match;
  if (!h && !m && !s) return 0;
  const seconds = Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
  return Math.max(0, Math.min(86_400, seconds));
}

/**
 * Recognise and normalise a video link.
 *
 * Accepted YouTube forms (https only; `http` is upgraded, not rejected, because
 * teachers paste what their browser shows):
 *   youtube.com/watch?v=ID           youtu.be/ID
 *   youtube.com/embed/ID             youtube.com/shorts/ID
 *   youtube.com/live/ID              m.youtube.com, music.youtube.com, www.
 *   youtube-nocookie.com/embed/ID
 *   plus a `t=`/`start=` offset on any of them.
 *
 * Accepted Vimeo forms: vimeo.com/ID, player.vimeo.com/video/ID,
 * vimeo.com/channels/x/ID.
 *
 * Anything else is refused with an explanation. A YouTube link whose id is not
 * a valid 11-character id is refused rather than "cleaned", because guessing an
 * id would bind a question to some other person's video.
 */
export function parseVideoUrl(input: string): VideoParseResult {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, error: "Paste a video link." };
  if (raw.length > 2048) return { ok: false, error: "That link is too long to be a video address." };

  let url: URL;
  try {
    // A link without a scheme is almost always a pasted "youtu.be/…".
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: "That is not a link EVALORA can read." };
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "Only http(s) video links can be embedded." };
  }
  if (url.username || url.password) {
    return { ok: false, error: "A link that carries a username or password cannot be embedded." };
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const path = url.pathname.replace(/\/+$/, "");
  const start = parseStartOffset(url.searchParams.get("t") ?? url.searchParams.get("start") ?? url.searchParams.get("time_continue"));
  const end = parseStartOffset(url.searchParams.get("end"));

  const youtubeHosts = new Set([
    "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
    "youtube-nocookie.com", "www.youtube-nocookie.com",
  ]);
  if (youtubeHosts.has(host) || host === "youtu.be") {
    let id = "";
    if (host === "youtu.be") {
      id = path.split("/").filter(Boolean)[0] ?? "";
    } else if (path === "/watch" || path === "/watch/") {
      id = url.searchParams.get("v") ?? "";
    } else {
      const segments = path.split("/").filter(Boolean);
      // /embed/ID, /shorts/ID, /live/ID, /v/ID
      if (["embed", "shorts", "live", "v", "e"].includes(segments[0] ?? "")) id = segments[1] ?? "";
    }
    if (!id) {
      // A channel, playlist or search page is a valid YouTube URL but not a
      // single embeddable video. Say so instead of storing a broken player.
      return {
        ok: false,
        unembeddable: true,
        error: "That YouTube page is not a single video. Open the video itself and paste its link (it contains v=… or youtu.be/…).",
      };
    }
    if (!YOUTUBE_ID.test(id)) {
      return { ok: false, error: "That YouTube video id is not valid — check the link was copied whole." };
    }
    // Always use the privacy-enhanced player; never the watch page.
    const safeEnd = end > start ? end : 0;
    return {
      ok: true,
      embed: {
        provider: "youtube",
        videoId: id,
        embedUrl: youtubeEmbedUrl(id, start, safeEnd),
        watchUrl: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}` : ""}`,
        start,
        end: safeEnd,
        title: "",
      },
    };
  }

  const vimeoHosts = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);
  if (vimeoHosts.has(host)) {
    const segments = path.split("/").filter(Boolean);
    const id = [...segments].reverse().find((segment) => VIMEO_ID.test(segment) && segment !== "video") ?? "";
    if (!id) {
      return {
        ok: false,
        unembeddable: true,
        error: "That Vimeo page is not a single video. Open the video itself and paste its link.",
      };
    }
    return {
      ok: true,
      embed: {
        provider: "vimeo",
        videoId: id,
        embedUrl: `https://player.vimeo.com/video/${id}${start ? `#t=${start}s` : ""}`,
        watchUrl: `https://vimeo.com/${id}`,
        start,
        end: end > start ? end : 0,
        title: "",
      },
    };
  }

  const readableHost = host.replace(/^www\./, "");
  return {
    ok: false,
    error: readableHost
      ? `${readableHost} is not a supported video provider. EVALORA embeds YouTube and Vimeo; convert or re-upload the video there and paste that link.`
      : "That link has no host name.",
  };
}

/** Build the locked-down, privacy-enhanced YouTube player URL. */
export function youtubeEmbedUrl(videoId: string, start = 0, end = 0): string {
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
    iv_load_policy: "3",
    disablekb: "1",
  });
  if (start > 0) params.set("start", String(Math.floor(start)));
  if (end > start) params.set("end", String(Math.floor(end)));
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

/** Deterministic thumbnail used for the teacher's link preview. */
export function videoThumbnailUrl(embed: VideoEmbed): string | null {
  if (embed.provider !== "youtube") return null;
  return `https://i.ytimg.com/vi/${embed.videoId}/hqdefault.jpg`;
}

/** Format seconds as mm:ss or hh:mm:ss for the editor's range controls. */
export function formatVideoTime(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`
    : `${m}:${String(rem).padStart(2, "0")}`;
}

/** Validate an already-stored embed node's attributes. */
export function normaliseVideoEmbed(raw: unknown): VideoEmbed | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const provider = String(record.provider ?? "");
  const videoId = String(record.videoId ?? "");
  const safeOffset = (value: unknown): number => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.min(86_400, Math.floor(n)) : 0;
  };
  if (provider === "youtube" && YOUTUBE_ID.test(videoId)) {
    const start = safeOffset(record.start);
    const end = safeOffset(record.end);
    return {
      provider: "youtube",
      videoId,
      embedUrl: youtubeEmbedUrl(videoId, start, end > start ? end : 0),
      watchUrl: `https://www.youtube.com/watch?v=${videoId}${start ? `&t=${start}` : ""}`,
      start,
      end: end > start ? end : 0,
      title: typeof record.title === "string" ? record.title.slice(0, 200) : "",
    };
  }
  if (provider === "vimeo" && VIMEO_ID.test(videoId)) {
    const start = safeOffset(record.start);
    const end = safeOffset(record.end);
    return {
      provider: "vimeo",
      videoId,
      embedUrl: `https://player.vimeo.com/video/${videoId}${start ? `#t=${start}s` : ""}`,
      watchUrl: `https://vimeo.com/${videoId}`,
      start,
      end: end > start ? end : 0,
      title: typeof record.title === "string" ? record.title.slice(0, 200) : "",
    };
  }
  return null;
}

/** Rebuild an embed with a validated start/end clip range. */
export function withVideoRange(embed: VideoEmbed, start: number, end: number): VideoEmbed {
  const safeStart = Number.isFinite(start) && start > 0 ? Math.min(86_400, Math.floor(start)) : 0;
  const safeEnd = Number.isFinite(end) && end > safeStart ? Math.min(86_400, Math.floor(end)) : 0;
  return {
    ...embed,
    start: safeStart,
    end: safeEnd,
    embedUrl: embed.provider === "youtube"
      ? youtubeEmbedUrl(embed.videoId, safeStart, safeEnd)
      : embed.embedUrl,
    watchUrl: embed.provider === "youtube"
      ? `https://www.youtube.com/watch?v=${embed.videoId}${safeStart ? `&t=${safeStart}` : ""}`
      : embed.watchUrl,
  };
}

/** Plain-text stand-in used where an iframe cannot exist (PDF, exports, exports of exports). */
export function videoEmbedSummary(embed: VideoEmbed): string {
  const label = embed.title || `Video (${embed.provider})`;
  return `${label} — watch at ${embed.watchUrl}`;
}

/** The node a rich document stores. */
export function videoEmbedNode(embed: VideoEmbed, title = ""): { type: "videoEmbed"; attrs: Record<string, unknown> } {
  return {
    type: "videoEmbed",
    attrs: {
      provider: embed.provider,
      videoId: embed.videoId,
      start: embed.start,
      end: embed.end,
      title: (title || embed.title || "").slice(0, 200),
    },
  };
}
