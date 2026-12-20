import "server-only";

/**
 * EVALORA AI CORE — audio-to-text capability.
 *
 * A deliberately small, optional backend capability: an audio recording
 * becomes text so the Arena-orchestrated assistant (and its MCP/REST agents)
 * can use spoken content. This is NOT a second chat provider — planning,
 * reasoning and authoring stay on Arena (see `providers.ts`); this endpoint
 * only transcribes speech, like a hearing aid for the existing tools.
 *
 * Configuration lives only in the server environment (never in the browser):
 *
 *   AI_TRANSCRIPTION_API_KEY        — provider key; absent ⇒ capability off
 *   AI_TRANSCRIPTION_BASE_URL       — OpenAI-compatible base URL
 *                                     (default: the free-tier Groq endpoint
 *                                     from mnfst/awesome-free-llm-apis)
 *   AI_TRANSCRIPTION_MODEL          — model id (default whisper-large-v3-turbo)
 *   AI_TRANSCRIPTION_STUDENT_DATA=1 — operator attestation that audio (which
 *                                     may contain student speech) may be sent
 *                                     for transcription. Without it the call
 *                                     refuses before any socket opens — the
 *                                     same fail-closed pattern as
 *                                     AI_CORE_ARENA_STUDENT_DATA.
 *
 * Every failure is a typed error with a user-safe sentence: never a stack,
 * never the key, never provider credentials in a message.
 */

export type TranscriptionErrorCode =
  | "not_configured"
  | "attestation_required"
  | "unsupported"
  | "too_large"
  | "rate_limited"
  | "provider";

export class TranscriptionError extends Error {
  readonly code: TranscriptionErrorCode;
  constructor(code: TranscriptionErrorCode, message: string) {
    super(message);
    this.name = "TranscriptionError";
    this.code = code;
  }
}

/** ~2 MB of base64 ≈ 1.5 MB of audio — a short recording, planner-sized. */
export const MAX_TRANSCRIPTION_BASE64 = 2_000_000;

const AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/webm",
  "audio/aac",
  "audio/flac",
]);

const EXT_BY_MIME: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
  "audio/aac": "aac",
  "audio/flac": "flac",
};

export interface TranscriptionInput {
  /** Base64 audio, with or without a data-URI prefix. */
  dataBase64: string;
  mime?: string;
  fileName?: string;
}

export interface TranscriptionResult {
  text: string;
  model: string;
  /** Provider host only — never the key. */
  provider: string;
}

function safeFileName(name: string | undefined, ext: string): string {
  const base = (name ?? "").replace(/[\\/:"*?<>|]+/g, " ").trim().slice(0, 80);
  return base || `recording.${ext}`;
}

/**
 * Transcribes one audio recording. Throws `TranscriptionError` — typed,
 * user-safe — for every failure path; never throws a raw fetch error.
 */
export async function transcribeAudio(input: TranscriptionInput): Promise<TranscriptionResult> {
  const key = process.env.AI_TRANSCRIPTION_API_KEY?.trim();
  if (!key) {
    throw new TranscriptionError(
      "not_configured",
      "Audio transcription is not configured on this deployment (AI_TRANSCRIPTION_API_KEY is not set), so the recording was not sent anywhere.",
    );
  }
  if (process.env.AI_TRANSCRIPTION_STUDENT_DATA !== "1") {
    throw new TranscriptionError(
      "attestation_required",
      "Audio may contain student speech, and this deployment has not attested that it may be processed by an external transcription service (set AI_TRANSCRIPTION_STUDENT_DATA=1 to enable). The audio was not sent.",
    );
  }

  const raw = String(input.dataBase64 ?? "")
    .replace(/^data:[^;,]+;base64,/i, "")
    .replace(/\s+/g, "");
  if (!raw) throw new TranscriptionError("unsupported", "The recording is empty, so there is nothing to transcribe.");
  if (raw.length > MAX_TRANSCRIPTION_BASE64) {
    throw new TranscriptionError(
      "too_large",
      `The recording is too large (limit ${MAX_TRANSCRIPTION_BASE64} base64 characters). Trim it or split it into a shorter clip.`,
    );
  }

  const mime = String(input.mime ?? "")
    .toLowerCase()
    .split(";")[0]
    .trim();
  if (!AUDIO_MIMES.has(mime)) {
    throw new TranscriptionError(
      "unsupported",
      `Audio type «${mime || "unknown"}» is not supported. Use mp3, m4a, wav, ogg, webm, aac or flac.`,
    );
  }

  const bytes = Buffer.from(raw, "base64");
  if (!bytes.length) throw new TranscriptionError("unsupported", "The audio data could not be decoded, so nothing was sent.");

  const base = (process.env.AI_TRANSCRIPTION_BASE_URL?.trim() || "https://api.groq.com/openai/v1").replace(/\/+$/, "");
  const model = process.env.AI_TRANSCRIPTION_MODEL?.trim() || "whisper-large-v3-turbo";
  const ext = EXT_BY_MIME[mime] ?? "bin";

  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mime }), safeFileName(input.fileName, ext));
  form.append("model", model);
  form.append("response_format", "json");

  let res: Response;
  try {
    res = await fetch(`${base}/audio/transcriptions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    throw new TranscriptionError(
      "provider",
      `The transcription provider could not be reached (${error instanceof Error ? error.message : "network error"}). Nothing was transcribed.`,
    );
  }

  if (res.status === 429) {
    throw new TranscriptionError("rate_limited", "The transcription provider rate-limited the request. Try again in a moment; nothing was transcribed.");
  }
  if (!res.ok) {
    throw new TranscriptionError("provider", `The transcription provider answered HTTP ${res.status}. Nothing was transcribed.`);
  }

  let payload: { text?: unknown };
  try {
    payload = (await res.json()) as { text?: unknown };
  } catch {
    throw new TranscriptionError("provider", "The transcription provider returned a non-JSON answer. Nothing was transcribed.");
  }
  const text = typeof payload.text === "string" ? payload.text.trim() : "";
  if (!text) throw new TranscriptionError("provider", "The transcription provider returned no text for this recording.");

  let provider = base;
  try {
    provider = new URL(base).host;
  } catch { /* keep the raw base if it is not a URL */ }
  return { text, model, provider };
}
