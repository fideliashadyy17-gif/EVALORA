#!/usr/bin/env node
// Read-only Supabase Management API bridge for scheduled CI monitoring.
//
// Uses a dedicated SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF stored on the
// protected `security-monitoring` GitHub environment. It executes ONLY
// scripts/monitoring/sql/security-baseline.sql (a single SELECT) and never a
// mutation. The GoTrue Auth endpoint returns secret-bearing fields, so the
// raw Auth response is REDUCED IN MEMORY to the non-secret allowlist plus
// presence booleans (extractAuthConfig) and is NEVER written to disk or logs.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { extractAuthConfig } from "./supabase-baseline.mjs";

const API = "https://api.supabase.com/v1";

export async function fetchSupabaseBaseline({ projectRef, accessToken, sql, fetchImpl = fetch }) {
  const query = sql ?? readFileSync(new URL("./sql/security-baseline.sql", import.meta.url), "utf8");
  const res = await fetchImpl(`${API}/projects/${encodeURIComponent(projectRef)}/database/query`, {
    method: "POST",
    signal: AbortSignal.timeout(90_000),
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Management API database/query failed: HTTP ${res.status} — ${text.slice(0, 240)}`);
  return JSON.parse(text);
}

export async function fetchReducedAuthConfig({ projectRef, accessToken, fetchImpl = fetch }) {
  const res = await fetchImpl(`${API}/projects/${encodeURIComponent(projectRef)}/config/auth`, {
    signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Management API config/auth failed: HTTP ${res.status}`);
  // Reduce immediately; the raw payload (which may contain SMTP credentials)
  // is never returned to callers, logged, or persisted.
  return extractAuthConfig(JSON.parse(text));
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const arg = (flag, fallback = null) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
  const out = arg("--out", "logs/supabase-current.json");
  const authOut = arg("--auth-out", "logs/auth-config-reduced.json");
  const projectRef = process.env.SUPABASE_PROJECT_REF ?? "";
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN ?? "";
  if (!projectRef || !accessToken) {
    console.error("::error::SUPABASE_ACCESS_TOKEN / SUPABASE_PROJECT_REF are not configured on the security-monitoring environment; refusing a silent skip.");
    process.exit(1);
  }
  try {
    const [raw, authReduced] = await Promise.all([
      fetchSupabaseBaseline({ projectRef, accessToken }),
      fetchReducedAuthConfig({ projectRef, accessToken }),
    ]);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(raw));
    writeFileSync(authOut, JSON.stringify(authReduced));
    console.log(`SUPABASE REMOTE SNAPSHOT captured (${out}); Auth config reduced to non-secret allowlist (${authOut}).`);
  } catch (error) {
    console.error(`::error::${error?.message ?? error}`);
    process.exit(1);
  }
}
