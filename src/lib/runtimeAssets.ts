import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";

/**
 * Read a file that ships in `public/` (fonts, launcher scripts, PDF images)
 * on both hosts this app runs on:
 *
 *  - Vercel / `next start`: the file is read from disk under `public/`.
 *  - Cloudflare Workers (OpenNext): there is no disk. Static files are served
 *    by the Workers Static Assets binding (`ASSETS`), which OpenNext exposes on
 *    the global Cloudflare request context.
 *
 * Returns null when the file cannot be found on either host. Callers decide
 * what a missing asset means for them; nothing here silently substitutes data.
 */

type AssetsBinding = { fetch(request: Request): Promise<Response> };

const CLOUDFLARE_CONTEXT = Symbol.for("__cloudflare-context__");

function cloudflareAssets(): AssetsBinding | null {
  const context = (globalThis as Record<symbol, unknown>)[CLOUDFLARE_CONTEXT] as
    | { env?: { ASSETS?: AssetsBinding } }
    | undefined;
  const assets = context?.env?.ASSETS;
  return assets && typeof assets.fetch === "function" ? assets : null;
}

/** A public-relative path with no traversal, NUL bytes or empty segments. */
export function safePublicPath(relPath: string): string | null {
  const clean = relPath.replace(/^\/+/, "");
  if (!clean || clean.includes("\0")) return null;
  if (clean.split("/").some((segment) => segment === ".." || segment === "")) return null;
  return clean;
}

export async function readPublicAsset(relPath: string): Promise<Uint8Array | null> {
  const clean = safePublicPath(relPath);
  if (!clean) return null;

  try {
    const root = resolve(process.cwd(), "public");
    const full = resolve(root, clean);
    if (full.startsWith(root + sep)) {
      return new Uint8Array(await readFile(full));
    }
  } catch {
    // Not on disk (Workers, or a file that is simply absent): try the assets binding.
  }

  const assets = cloudflareAssets();
  if (!assets) return null;
  try {
    // The host is ignored by the assets binding; only the path selects the file.
    const response = await assets.fetch(new Request(`https://assets.evalora.internal/${clean}`));
    if (!response.ok) return null;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return null;
  }
}
