// Guard the client/server module boundary across `src/`.
//
//   node scripts/test-client-server-boundary.mjs
//
// WHY THIS EXISTS
//
// A Next.js client module (`"use client"`) only forwards COMPONENTS and server
// actions to the server. A plain function, a constant or a type-only helper that
// a server file imports from it is `undefined` at run time — and TypeScript
// happily accepts the import, because the type exists.
//
// That is not hypothetical: `languageFromCookie` lived in a `"use client"` file,
// four server pages imported it, and every one of them crashed on first render
// with `languageFromCookie is not a function`. The build was green, the type
// check was green, the unit suites were green, and the dashboard showed a
// generic error page to the school administrator. This suite is the check that
// would have caught it.
//
// WHAT IT ASSERTS
//
//   · a server file (no "use client") may not import a non-component value from
//     a client module;
//   · a client file may import anything it likes;
//   · `import type` / `import { type X }` is exempt — types are erased, and
//     importing a type from a client module is the normal, correct pattern.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

let checks = 0;
let failures = 0;
function check(label, fn) {
  try {
    fn();
    console.log(`  ✓ ${label}`);
    checks += 1;
  } catch (err) {
    failures += 1;
    console.log(`  ✗ ${label}\n    ${err.message}`);
  }
}

const ROOT = "src";

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    // Absolute, because `resolveSpecifier` returns absolute paths. Comparing a
    // relative key against an absolute one silently matched nothing — which is
    // how the first version of this very check reported "no violations" on the
    // bug it was written to catch.
    else if (/\.(tsx|ts)$/.test(full)) out.push(path.resolve(full));
  }
  return out;
}

/** A directive is only a directive in the first few lines, before any code. */
function isClientModule(file) {
  const head = readFileSync(file, "utf8").split("\n").slice(0, 6).join("\n");
  return /^\s*["']use client["'];?/m.test(head);
}

function resolveSpecifier(fromFile, spec) {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    `${base}.tsx`,
    `${base}.ts`,
    path.join(base, "index.tsx"),
    path.join(base, "index.ts"),
  ];
  for (const candidate of candidates) {
    try {
      statSync(candidate);
      return candidate;
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

/**
 * PascalCase means a component. `MAX_LEN`, `AOC_GRADES` and `languageCookie` are
 * values, and values do not cross the boundary.
 */
function isComponentName(name) {
  return /^[A-Z]/.test(name) && !/^[A-Z0-9_]+$/.test(name);
}

function collectImports(source) {
  const found = [];
  // `import X, { a, b } from "..."` / `import { a } from "..."` / `import * as ns`.
  const re = /^\s*import\s+(type\s+)?([^;]*?)\s+from\s+["']([^"']+)["']/gm;
  let match;
  while ((match = re.exec(source))) {
    const [, typeOnly, clause, spec] = match;
    if (typeOnly) continue; // whole statement is types
    const names = [];
    const braces = clause.match(/\{([\s\S]*)\}/);
    if (braces) {
      for (const raw of braces[1].split(",")) {
        const item = raw.trim();
        if (!item || /^type\s/.test(item)) continue; // inline type import
        const local = item.split(/\s+as\s+/)[0].trim();
        if (local) names.push(local);
      }
    }
    // Default import: `import Thing from "..."` — a component in practice.
    const defaultName = clause.replace(/\{[\s\S]*\}/, "").replace(/,/g, "").trim();
    if (defaultName && !defaultName.startsWith("*")) names.push(defaultName);
    found.push({ spec, names, line: source.slice(0, match.index).split("\n").length });
  }
  // Namespace imports give no callable guarantee either; report them separately
  // when the target is a client module.
  return found;
}

const allFiles = walk(ROOT);
const clientFiles = new Set(allFiles.filter(isClientModule));

// A guard that never matches anything passes forever. These two calibrations
// fail loudly if the detector stops seeing reality, instead of going quietly
// green:
//   · there must be a realistic number of client modules;
//   · the resolver must actually link a server file to a client module — the
//     path-form bug above produced "0 violations" while proving nothing.
const boundaryPairs = [];
for (const file of allFiles) {
  if (clientFiles.has(file)) continue;
  for (const { spec } of collectImports(readFileSync(file, "utf8"))) {
    const target = resolveSpecifier(file, spec);
    if (target && clientFiles.has(target)) boundaryPairs.push({ file, target });
  }
}

check("the scan actually sees client modules (a green run must not be vacuous)", () => {
  if (clientFiles.size < 10) {
    throw new Error(`only ${clientFiles.size} client modules found under ${ROOT} — the detector is broken`);
  }
});

check("the resolver actually links server files to client modules", () => {
  if (boundaryPairs.length < 5) {
    throw new Error(
      `only ${boundaryPairs.length} server→client import(s) resolved. Either the codebase changed ` +
        "shape or the resolver is broken; a boundary guard that resolves nothing never fails.",
    );
  }
});

const violations = [];

for (const file of allFiles) {
  if (clientFiles.has(file)) continue; // client → client is fine
  const source = readFileSync(file, "utf8");
  for (const { spec, names, line } of collectImports(source)) {
    const target = resolveSpecifier(file, spec);
    if (!target || !clientFiles.has(target)) continue;
    for (const name of names) {
      if (isComponentName(name)) continue;
      violations.push({ file, line, name, target });
    }
  }
}

check("no server module imports a plain value from a client module", () => {
  if (violations.length) {
    const detail = violations
      .map((v) => `  ${v.file}:${v.line} imports "${v.name}" from client module ${v.target}`)
      .join("\n");
    throw new Error(
      `Non-component import across the client/server boundary:\n${detail}\n\n` +
        "A server component receives `undefined` for a plain function or constant imported " +
        "from a \"use client\" module. Move the value into a module without the directive " +
        "(see src/lib/competitions/aocLang.ts for the pattern).",
    );
  }
});

check("the known regression is fixed: languageFromCookie lives in a server-safe module", () => {
  const langModule = "src/lib/competitions/aocLang.ts";
  const src = readFileSync(langModule, "utf8");
  if (isClientModule(langModule)) {
    throw new Error(`${langModule} must not carry "use client" — server pages import it`);
  }
  if (!src.includes("export function languageFromCookie")) {
    throw new Error(`${langModule} no longer exports languageFromCookie`);
  }
  if (clientFiles.has("src/app/dashboard/competitions/areas-of-concentration/console.tsx")) {
    const consoleSrc = readFileSync(
      "src/app/dashboard/competitions/areas-of-concentration/console.tsx",
      "utf8",
    );
    if (/export function languageFromCookie/.test(consoleSrc)) {
      throw new Error(
        "console.tsx is a client module and must not export languageFromCookie again — " +
          "that is exactly what crashed the organization console.",
      );
    }
  }
});

check("every Areas of Concentration page imports the language reader from the shared module", () => {
  const pages = [
    "src/app/dashboard/competitions/areas-of-concentration/page.tsx",
    "src/app/dashboard/competitions/areas-of-concentration/new/page.tsx",
    "src/app/dashboard/competitions/areas-of-concentration/[id]/page.tsx",
    "src/app/dashboard/competitions/areas-of-concentration/[id]/submissions/[submissionId]/page.tsx",
  ];
  for (const page of pages) {
    const src = readFileSync(page, "utf8");
    const fromConsole = /import\s*\{[^}]*languageFromCookie[^}]*\}\s*from\s*["'][^"']*console["']/.test(src);
    if (fromConsole) {
      throw new Error(`${page} imports languageFromCookie from the client console module again`);
    }
    if (!/languageFromCookie\s*\}\s*from\s*["']@\/lib\/competitions\/aocLang["']/.test(src)) {
      throw new Error(`${page} does not import languageFromCookie from the shared server-safe module`);
    }
  }
});

console.log(
  failures
    ? `\nclient/server boundary: ${failures} failure(s), ${checks} checks`
    : `\nclient/server boundary: ${checks} checks passed`,
);
process.exit(failures ? 1 : 0);
