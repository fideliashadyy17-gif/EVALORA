/**
 * Student-import archive upload + submission with explicit failure semantics.
 *
 * Previously StudentImportWizard converted EVERY Storage failure into
 * `storagePath = null` and still posted the import, so an import looked
 * successful even when its original file had never been archived. This module
 * makes the archive step authoritative:
 *
 *  - permanent refusals (RLS, MIME, size, plan quota) fail fast, once, with an
 *    actionable message and NO import submission;
 *  - transient failures (offline / dropped connection, 408/429/5xx) are retried
 *    with bounded exponential backoff;
 *  - the object key is deterministic (`<org>/<batch>/<safe name>`) and `upsert`
 *    stays false, so a retry can never create a second copy of the file;
 *  - when an attempt was interrupted AFTER the server stored the bytes (network
 *    drop, or a "Duplicate" answer on our own unguessable batch key), the
 *    existing object is confirmed with `exists()` and REUSED, never re-uploaded.
 */

export const STUDENT_IMPORT_BUCKET = "student-imports";
export const ARCHIVE_MAX_ATTEMPTS = 3;
export const ARCHIVE_BACKOFF_MS = [400, 1200] as const;

export interface StorageErrorLike {
  message?: string;
  error?: string;
  name?: string;
  statusCode?: number | string;
  status?: number | string;
  code?: string;
}

export interface ArchiveStoragePort {
  upload(path: string, options: { upsert: false; contentType: string }): Promise<{ error: unknown }>;
  /** True only when the exact object is readable in this school's archive. */
  exists(path: string): Promise<boolean>;
}

export type ArchiveFailureCode =
  | "permission"
  | "mime"
  | "too_large"
  | "quota"
  | "entitlement"
  | "conflict"
  | "transient"
  | "unknown";

export interface ArchiveFailure {
  code: ArchiveFailureCode;
  /** True when pressing "Retry import" later can plausibly succeed. */
  retryable: boolean;
  message: string;
  detail: string;
}

export type ArchiveResult =
  | { ok: true; storagePath: string; attempts: number; reused: boolean }
  | { ok: false; attempts: number; error: ArchiveFailure };

const TRANSIENT_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export function safeImportFileName(name: string): string {
  const cleaned = name.replace(/[^\w.\-]+/g, "_").replace(/\.{2,}/g, "_").slice(0, 120);
  return cleaned && cleaned !== "." ? cleaned : "register.csv";
}

/** Deterministic, traversal-free archive key for one import batch. */
export function studentImportStoragePath(organizationId: string, batchId: string, fileName: string): string {
  return `${organizationId}/${batchId}/${safeImportFileName(fileName)}`;
}

/** True when a client-supplied archive path belongs to this exact org+batch. */
export function isExpectedImportStoragePath(path: string, organizationId: string, batchId: string): boolean {
  if (!path || path.length > 512 || path.includes("..") || path.includes("//")) return false;
  const prefix = `${organizationId}/${batchId}/`;
  if (!path.startsWith(prefix)) return false;
  const leaf = path.slice(prefix.length);
  return leaf.length > 0 && !leaf.includes("/") && leaf === safeImportFileName(leaf);
}

function statusOf(error: StorageErrorLike | null | undefined): number | null {
  const raw = error?.statusCode ?? error?.status;
  const n = typeof raw === "string" ? Number.parseInt(raw, 10) : raw;
  return typeof n === "number" && Number.isFinite(n) && n >= 100 && n <= 599 ? n : null;
}

function isNetworkThrow(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "AbortError" || error.name === "TimeoutError") return true;
  return error instanceof TypeError || /failed to fetch|networkerror|network request failed|load failed|econnreset|etimedout|socket hang up/i.test(error.message);
}

function isDuplicateAnswer(error: StorageErrorLike, status: number | null): boolean {
  if (status === 409) return true;
  return /duplicate|already exists/i.test(`${error.error ?? ""} ${error.message ?? ""}`);
}

/** Turn any Storage failure into a stable, user-actionable diagnostic. */
export function classifyArchiveError(raw: unknown): ArchiveFailure {
  const error = (raw ?? {}) as StorageErrorLike;
  const status = statusOf(error);
  const rawText = ((error.message ?? (raw instanceof Error ? raw.message : "")) || "Storage error").replace(/\s+/g, " ").trim();
  const detail = rawText.slice(0, 220) || "Unknown storage error";
  const text = `${error.error ?? ""} ${error.message ?? ""} ${(error as { detail?: string }).detail ?? ""}`;
  const base = "No student was imported.";

  if (isNetworkThrow(raw)) {
    return {
      code: "transient", retryable: true, detail,
      message: `The file could not be saved to the school archive because of a temporary network problem. ${base} Check your connection and press “Retry import” — the same archive slot is reused, so no duplicate file will be created.`,
    };
  }
  // Content-specific diagnoses come BEFORE the HTTP-status heuristic:
  // storage-api wraps PostgreSQL RAISE EXCEPTION (quota, entitlement, tenant
  // guard) in an HTTP 500, which must NOT be mistaken for a transient outage.
  if (/FEATURE_DISABLED|Storage is unavailable for this workspace/i.test(text)) {
    return {
      code: "entitlement", retryable: false, detail,
      message: `Storage is not enabled for this workspace or its current plan. ${base} Ask a school owner to enable storage or upgrade the plan, then retry.`,
    };
  }
  if (/PLAN_LIMIT|storage limit|quota/i.test(text)) {
    return {
      code: "quota", retryable: false, detail,
      message: `The school's storage quota is full, so the original file could not be archived. ${base} Free some storage or upgrade the plan, then retry.`,
    };
  }
  if (/mime type|not supported|invalid mime/i.test(text) || status === 415) {
    return {
      code: "mime", retryable: false, detail,
      message: `The school archive refused this file type. ${base} Re-export the register as CSV, XLSX, PDF, DOC or DOCX.`,
    };
  }
  if (status === 413 || /maximum allowed size|too large|entity too large|payload too large/i.test(text)) {
    return {
      code: "too_large", retryable: false, detail,
      message: `The file is larger than the 10 MB archive limit. ${base} Split the register into smaller files.`,
    };
  }
  if (status === 401 || status === 403 || /row-level security|not authorized|unauthorized|permission/i.test(text)) {
    return {
      code: "permission", retryable: false, detail,
      message: `You are not allowed to write to this school's import archive (permission refused). ${base} Ask a school owner or administrator to check your access and your session, then retry.`,
    };
  }
  if (isDuplicateAnswer(error, status)) {
    return {
      code: "conflict", retryable: true, detail,
      message: `The archive reported a conflicting object for this import batch and its existence could not be confirmed. ${base} Start over with a fresh import, or press “Retry import”.`,
    };
  }
  if (status !== null && TRANSIENT_STATUS.has(status)) {
    return {
      code: "transient", retryable: true, detail,
      message: `The file could not be saved to the school archive because of a temporary server problem (HTTP ${status}). ${base} Press “Retry import” in a moment — the same archive slot is reused, so no duplicate file will be created.`,
    };
  }
  return {
    code: "unknown", retryable: false, detail,
    message: `The original file could not be saved to the school archive (${detail}). ${base} Nothing was submitted; fix the problem or start over.`,
  };
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Archive the original file exactly once, retrying only transient failures.
 * `batchId` MUST stay stable across user retries of the same import.
 */
export async function archiveStudentImportFile(options: {
  storage: ArchiveStoragePort;
  organizationId: string;
  batchId: string;
  fileName: string;
  contentType: string;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (attempt: number, delayMs: number) => void;
}): Promise<ArchiveResult> {
  const { storage, organizationId, batchId, fileName, contentType } = options;
  const maxAttempts = Math.max(1, options.maxAttempts ?? ARCHIVE_MAX_ATTEMPTS);
  const sleep = options.sleep ?? defaultSleep;
  const path = studentImportStoragePath(organizationId, batchId, fileName);
  let lastFailure: ArchiveFailure = classifyArchiveError(null);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const { error } = await storage.upload(path, { upsert: false, contentType });
      if (!error) return { ok: true, storagePath: path, attempts: attempt, reused: false };
      const status = statusOf(error as StorageErrorLike);
      if (isDuplicateAnswer(error as StorageErrorLike, status)) {
        // Our key embeds this session's fresh batch UUID: a Duplicate answer on
        // it can only come from OUR OWN earlier attempt whose response was lost.
        if (await storage.exists(path).catch(() => false)) {
          return { ok: true, storagePath: path, attempts: attempt, reused: true };
        }
        lastFailure = classifyArchiveError(error);
        if (attempt < maxAttempts) {
          const delay = ARCHIVE_BACKOFF_MS[Math.min(attempt - 1, ARCHIVE_BACKOFF_MS.length - 1)];
          options.onRetry?.(attempt, delay);
          await sleep(delay);
          continue;
        }
        return { ok: false, attempts: attempt, error: lastFailure };
      }
      lastFailure = classifyArchiveError(error);
    } catch (raw) {
      lastFailure = classifyArchiveError(raw);
      if (lastFailure.code === "transient") {
        // The request may have reached Storage before the connection dropped.
        if (await storage.exists(path).catch(() => false)) {
          return { ok: true, storagePath: path, attempts: attempt, reused: true };
        }
      }
    }
    if (lastFailure.retryable && attempt < maxAttempts) {
      const delay = ARCHIVE_BACKOFF_MS[Math.min(attempt - 1, ARCHIVE_BACKOFF_MS.length - 1)];
      options.onRetry?.(attempt, delay);
      await sleep(delay);
      continue;
    }
    return { ok: false, attempts: attempt, error: lastFailure };
  }
  return { ok: false, attempts: maxAttempts, error: lastFailure };
}

export interface ImportSubmissionResult {
  response: Response;
  data: Record<string, unknown> | null;
}

/**
 * POST the confirmed import, retrying ONLY transport/5xx/429 failures with the
 * identical body (same batch_id + same storage_path). 4xx validation/permission
 * answers are returned immediately, never retried.
 */
export async function submitStudentImport(options: {
  url?: string;
  payload: unknown;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<ImportSubmissionResult> {
  const fetcher = options.fetchImpl ?? fetch;
  const url = options.url ?? "/api/students/import";
  const maxAttempts = Math.max(1, options.maxAttempts ?? ARCHIVE_MAX_ATTEMPTS);
  const sleep = options.sleep ?? defaultSleep;
  const body = JSON.stringify(options.payload);
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response: Response;
    try {
      response = await fetcher(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body,
      });
    } catch (raw) {
      lastError = raw;
      if (attempt < maxAttempts && isNetworkThrow(raw)) {
        await sleep(ARCHIVE_BACKOFF_MS[Math.min(attempt - 1, ARCHIVE_BACKOFF_MS.length - 1)]);
        continue;
      }
      throw raw;
    }
    const retryableStatus = TRANSIENT_STATUS.has(response.status);
    if (retryableStatus && attempt < maxAttempts) {
      await response.arrayBuffer().catch(() => null);
      await sleep(ARCHIVE_BACKOFF_MS[Math.min(attempt - 1, ARCHIVE_BACKOFF_MS.length - 1)]);
      continue;
    }
    let data: Record<string, unknown> | null = null;
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = null;
    }
    if (!data && retryableStatus) {
      // Edge/CDN error page without JSON after the final attempt.
      throw new Error(`The import service is temporarily unavailable (HTTP ${response.status}). Your file is already archived; press “Retry import” to resume the same batch without uploading a second copy.`);
    }
    if (!data) {
      throw new Error(`The import service returned an unreadable answer (HTTP ${response.status}). Your file is archived; press “Retry import” to resume safely.`);
    }
    return { response, data };
  }
  throw lastError instanceof Error ? lastError : new Error("The import failed.");
}
