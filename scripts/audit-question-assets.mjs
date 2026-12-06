#!/usr/bin/env node
/**
 * Audit every question-media path against the files that actually ship.
 *
 * Root cause this guards (2026-12-05 Abacus competition): questions referenced
 * `/abacus-figures/*.png` and `/exam-figures/myp4|myp5/*` that were never
 * committed to `public/`. Nothing failed at build time, the app deployed
 * cleanly, and every affected question rendered with a missing diagram.
 *
 * Two modes:
 *
 *   node scripts/audit-question-assets.mjs
 *       Scans repository-authored content (SQL migrations, seeds, source) for
 *       figure references and verifies each one exists in `public/`.
 *
 *   node scripts/audit-question-assets.mjs --db
 *       Additionally reads the live Question Bank and lists every referenced
 *       asset that is not in `public/`, grouped by exam. Needs
 *       NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (read-only
 *       SELECTs only; nothing is written).
 *
 * Exit code 0 when everything resolves, 1 when something is missing, 2 when the
 * audit could not run. `--json` prints machine-readable output.
 */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const ROOT = process.cwd();
const PUBLIC_DIR = join(ROOT, "public");
const args = new Set(process.argv.slice(2));
const DB_MODE = args.has("--db");
const JSON_MODE = args.has("--json");

/** Extensions that could be a served asset. */
const ASSET_EXT = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".mp4", ".mp3", ".wav", ".ogg", ".webm"]);

/** Every path under public/, as it would be requested. */
function publicAssetIndex() {
  const found = new Set();
  const walk = (dir, prefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      const url = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) walk(full, url);
      else if (ASSET_EXT.has(extname(entry.name).toLowerCase())) found.add(url);
    }
  };
  walk(PUBLIC_DIR, "");
  return found;
}

function readText(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function walkFiles(dir, exts, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".next") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, exts, out);
    else if (exts.has(extname(entry.name))) out.push(full);
  }
  return out;
}

/** Asset paths referenced by repository-authored content. */
function repositoryReferences() {
  const refs = new Map(); // path -> Set(source)
  const pattern = /\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.(?:png|jpe?g|gif|webp|svg|mp4|mp3|wav|ogg|webm)/g;
  // Negative controls. A test that proves the missing-asset diagnostic works
  // must reference a path that is absent on purpose, so it is exempt from the
  // "must exist" rule — nothing else is. Keep this list named and explicit so
  // the exemption can never quietly cover real content.
  const INTENTIONAL_ABSENT = new Set([
    "/abacus-figures/__purposely-absent__.png", // scripts/verify-exam-autosave-e2e.mjs
  ]);
  // Only content that a deployment must be able to serve: applied migrations,
  // source that seeds or authors questions, and seed scripts. Documentation and
  // incident reports quote paths as examples and are deliberately excluded —
  // they describe what is missing rather than requiring it.
  const dirs = [
    ["supabase/migrations", new Set([".sql"])],
    ["src", new Set([".ts", ".tsx"])],
    ["scripts", new Set([".mjs", ".js", ".ts"])],
  ];
  for (const [rel, exts] of dirs) {
    for (const file of walkFiles(join(ROOT, rel), exts)) {
      // Test suites assert about arbitrary path strings (validator fixtures);
      // they are not content that must ship with an asset.
      if (/(^|\/)test-[^/]*\.(mjs|js|ts)$/.test(file.slice(ROOT.length + 1))) continue;
      const body = readText(file);
      if (!body) continue;
      for (const match of body.matchAll(pattern)) {
        const path = match[0];
        // Only deployment-served paths, not arbitrary URLs or node_modules refs.
        if (!/^\/(?:exam-figures|abacus-figures|brand|downloads|figures|mathlive|media|uploads)\//.test(path)) continue;
        if (INTENTIONAL_ABSENT.has(path)) continue;
        if (!refs.has(path)) refs.set(path, new Set());
        refs.get(path).add(rel === "src" ? file.slice(ROOT.length + 1) : file.slice(ROOT.length + 1));
      }
    }
  }
  return refs;
}

/** Read every figure path referenced by the live Question Bank. */
async function databaseReferences() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !key) {
    return { skipped: "NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set" };
  }
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  // Page through questions so a large bank does not hit the row cap.
  const PAGE = 1000;
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const res = await fetch(`${url}/rest/v1/questions?select=id,prompt,config&order=id&offset=${from}&limit=${PAGE}`, {
      headers: { ...headers, "Range-Unit": "items", Range: `${from}-${from + PAGE - 1}` },
    });
    if (!res.ok) return { skipped: `Question Bank read failed (HTTP ${res.status})` };
    const page = await res.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    if (page.length < PAGE) break;
  }

  const pattern = /\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.(?:png|jpe?g|gif|webp|svg|mp4|mp3|wav|ogg|webm)/g;
  const refs = new Map();
  for (const row of rows) {
    const haystack = `${JSON.stringify(row.prompt ?? "")}${JSON.stringify(row.config ?? {})}`;
    for (const match of haystack.matchAll(pattern)) {
      const path = match[0];
      if (!/^\/(?:exam-figures|abacus-figures|brand|downloads|figures|mathlive|media|uploads)\//.test(path)) continue;
      if (!refs.has(path)) refs.set(path, new Set());
      refs.get(path).add(row.id);
    }
  }
  return { refs, scanned: rows.length };
}

function groupByFolder(paths) {
  const groups = new Map();
  for (const path of paths) {
    const parts = path.split("/").filter(Boolean);
    const folder = parts.length > 1 ? parts.slice(0, -1).join("/") : "(root)";
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(path);
  }
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
}

function report(title, missing) {
  if (missing.length === 0) {
    console.log(`✓ ${title}: every referenced asset exists`);
    return;
  }
  console.log(`✗ ${title}: ${missing.length} referenced asset(s) are not in public/`);
  for (const [folder, paths] of groupByFolder(missing)) {
    console.log(`    ${folder} — ${paths.length} missing`);
    for (const path of paths.slice(0, 6)) console.log(`      ${path}`);
    if (paths.length > 6) console.log(`      … and ${paths.length - 6} more`);
  }
}

async function main() {
  if (!existsSync(PUBLIC_DIR) || !statSync(PUBLIC_DIR).isDirectory()) {
    console.error("public/ not found — run this from the repository root.");
    process.exit(2);
  }

  const available = publicAssetIndex();
  const result = { repository: [], database: [] };

  const repoRefs = repositoryReferences();
  const repoMissing = [...repoRefs.keys()].filter((path) => !available.has(path)).sort();
  result.repository = repoMissing;

  console.log(`public/ contains ${available.size} servable asset(s).`);
  console.log(`Repository-authored content references ${repoRefs.size} distinct asset path(s).`);
  report("repository content", repoMissing);

  let dbSummary = null;
  if (DB_MODE) {
    const db = await databaseReferences();
    if (db.skipped) {
      console.log(`– Question Bank audit skipped: ${db.skipped}`);
    } else {
      const dbMissing = [...db.refs.keys()].filter((path) => !available.has(path)).sort();
      result.database = dbMissing;
      console.log(`Question Bank: scanned ${db.scanned} question(s), ${db.refs.size} distinct asset path(s).`);
      report("live Question Bank", dbMissing);
      dbSummary = { scanned: db.scanned, referenced: db.refs.size, missing: dbMissing.length };
    }
  } else {
    console.log("– Live Question Bank not audited (pass --db with Supabase credentials to include it).");
  }

  if (JSON_MODE) console.log(JSON.stringify({ ...result, databaseSummary: dbSummary }, null, 2));

  const failed = result.repository.length > 0 || result.database.length > 0;
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(`Asset audit failed to run: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
});
