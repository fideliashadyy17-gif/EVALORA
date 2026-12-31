/**
 * Server-side environment snapshot.
 *
 * Next.js replaces `process.env.NEXT_PUBLIC_*` with its build-time value only where the
 * expression is written literally. Code that reads `process.env[name]`, or receives
 * `process.env` as a parameter, sees no replaced value. On the Cloudflare build the public
 * values are build-time defaults (scripts/build.mjs), so such reads reported them as missing
 * even though they were set. Listing the public names literally here keeps them visible
 * everywhere this snapshot is used. Secrets are never listed here: they stay runtime-only.
 */
export function runtimeEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NEXT_PUBLIC_LIVEKIT_URL: process.env.NEXT_PUBLIC_LIVEKIT_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_ROOT_DOMAIN: process.env.NEXT_PUBLIC_ROOT_DOMAIN,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  };
}
