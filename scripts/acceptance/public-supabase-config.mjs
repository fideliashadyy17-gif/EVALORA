/**
 * public-supabase-config.mjs — discover the PUBLIC Supabase URL + anon key
 * from a deployed Next.js site when no CI secret provides them.
 *
 * These are NEXT_PUBLIC_* values already inlined into the JavaScript served to
 * every anonymous browser; reading them back is not a secret disclosure. The
 * anon JWT is verified to belong to the SAME project ref as the URL, and the
 * pair is validated against GoTrue's public `/auth/v1/settings` endpoint before
 * being returned. Nothing is logged beyond the project ref prefix.
 */

const decodePayload = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));

/** Extracts chunk URLs from HTML and from the Turbopack/webpack chunk tables inside JS. */
export function extractChunkUrls(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/(?:\/_next\/)?static\/chunks\/[A-Za-z0-9_.-]+\.js/g)) {
    const p = m[0];
    out.add(p.startsWith("/_next/") ? p : `/_next/${p.replace(/^\/?/, "")}`);
  }
  for (const m of String(text).matchAll(/\/_next\/static\/[A-Za-z0-9_./-]+\.js/g)) out.add(m[0]);
  return [...out];
}

export async function discoverPublicSupabaseConfig({ base, fetchImpl = fetch, log = () => {}, maxChunks = 80 }) {
  const origin = base.replace(/\/$/, "");
  const queue = [];
  const seen = new Set();
  // LoginForm (password + AAL2 check) creates the browser Supabase client, so
  // /login necessarily loads the configuration; the other pages add coverage
  // if code splitting moves the shared chunk into a lazy table.
  for (const page of ["/login", "/", "/exam-access"]) {
    try {
      const res = await fetchImpl(`${origin}${page}`);
      const html = await res.text();
      for (const p of extractChunkUrls(html)) if (!seen.has(p)) { seen.add(p); queue.push(p); }
    } catch { /* try the next entry page */ }
  }

  const consider = (body) => {
    // Depth-2 crawl: Turbopack lists lazily-loaded chunk filenames inside the
    // runtime chunk itself ("static/chunks/<hash>.js").
    for (const p of extractChunkUrls(body)) {
      if (!seen.has(p) && seen.size < maxChunks) { seen.add(p); queue.push(p); }
    }
    const urlMatch = body.match(/https:\/\/([a-z0-9]{20})\.supabase\.co/);
    if (!urlMatch) return null;
    const url = urlMatch[0];
    const ref = urlMatch[1];
    const candidates = [];
    for (const m of body.matchAll(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)) {
      try {
        const payload = decodePayload(m[0]);
        if (payload.ref === ref && (payload.role === "anon" || payload.role === "authenticated")) candidates.push(m[0]);
      } catch { /* ignore non-JWT strings */ }
    }
    for (const m of body.matchAll(/sb_publishable_[A-Za-z0-9_-]+/g)) candidates.push(m[0]);
    return candidates.length ? { url, ref, candidates } : null;
  };

  for (let i = 0; i < queue.length && i < maxChunks; i += 1) {
    let body = "";
    try {
      const res = await fetchImpl(`${origin}${queue[i]}`);
      if (!res.ok) continue;
      body = await res.text();
    } catch { continue; }
    const found = consider(body);
    if (!found) continue;
    for (const key of found.candidates) {
      const settings = await fetchImpl(`${found.url}/auth/v1/settings`, { headers: { apikey: key } }).catch(() => null);
      if (settings && settings.status === 200) {
        log(`public Supabase config discovered and validated against /auth/v1/settings (project ${found.ref.slice(0, 6)}…)`);
        return { url: found.url, key };
      }
    }
  }
  throw new Error(`no validated public Supabase config found across ${Math.min(queue.length, maxChunks)} JS chunks on ${origin}`);
}
