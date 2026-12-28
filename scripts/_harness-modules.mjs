/**
 * Module resolution for the in-memory test harnesses.
 *
 * Several suites compile a single TypeScript module with `ts.transpileModule`
 * and load it from a synthetic filename (e.g. `scripts/__version_c_scoring.cjs`).
 * That works while a module's imports are either stubbed by the suite or resolve
 * to a real file from *that* directory — but a synthetic parent cannot resolve
 * its own `./sibling` imports, and the sibling lives in `src/lib`, not in
 * `scripts`. When a library module gains a new import, every such suite dies with
 * `Cannot find module './dragDrop.ts'` before a single check runs.
 *
 * Importing this file installs a resolver that fills exactly that gap: a relative
 * or `@/` import coming from a harness module is compiled from the real source
 * file and returned. Suites therefore keep testing the real library code rather
 * than a stub, and adding a module to the library no longer breaks them.
 *
 * Not a test suite: the runner only picks up `test-*.mjs`.
 */
import { existsSync, readFileSync } from "node:fs";
import { Module, createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const root = process.cwd();
const ts = require("typescript");

/** Candidate source files for one import request, in priority order. */
const EXTENSIONS = [".ts", ".tsx", ".js"];

function candidatesFor(request, parent) {
  const clean = request.replace(/\.(ts|tsx|js|jsx)$/, "");
  if (clean.startsWith("@/")) {
    const base = path.join(root, "src", clean.slice(2));
    return EXTENSIONS.map((extension) => base + extension);
  }
  if (!clean.startsWith(".")) return [];
  if (!parent?.filename) return [];
  // Only synthetic harness modules need help. A real library file resolves its
  // own relative imports from disk, and a package resolves from `node_modules`;
  // intercepting those would hide genuine broken imports.
  // Modules compiled by this helper live under `src/…` with a `.cjs`
  // extension, which is not a file on disk — they need the same help. A module
  // that really exists on disk resolves its own imports and is left alone.
  const parentOnDisk = existsSync(parent.filename) && !parent.filename.endsWith(".cjs");
  const parentInModules = parent.filename.includes(`${path.sep}node_modules${path.sep}`);
  if (parentOnDisk || parentInModules) return [];
  const name = path.basename(clean);
  return [
    // Preserve subpath layout for a library file compiled to a synthetic
    // scripts/__x.cjs parent: `./security/foo` in src/lib/auth.ts lives at
    // src/lib/security/foo.ts, not at the basename alone.
    path.join(root, "src/lib", clean),
    path.join(root, "src/lib", name),
    path.join(root, "src/components", name),
    path.join(root, "src/components/editor", name),
  ].flatMap((base) => EXTENSIONS.map((extension) => base + extension));
}

/** Compile `source` and return its exports, caching by resolved path. */
function loadSource(source) {
  const file = source.replace(/\.tsx?$/, ".cjs");
  if (require.cache[file]) return require.cache[file].exports;
  const mod = new Module(file);
  mod.filename = file;
  mod.id = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod._compile(
    ts.transpileModule(readFileSync(source, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
      },
      fileName: path.basename(source),
    }).outputText,
    file,
  );
  require.cache[file] = mod;
  return mod.exports;
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  for (const candidate of candidatesFor(request, parent)) {
    if (existsSync(candidate)) return loadSource(candidate);
  }
  return originalLoad.call(this, request, parent, isMain);
};

/**
 * Explicitly load one library module.
 *
 * For suites that want to name their dependencies rather than rely on the
 * resolver above (or that must stub a sibling and would otherwise swallow it).
 *
 * @param {string} name library module name without extension, e.g. "dragDrop"
 */
export function libDependency(name) {
  const source = path.join(root, "src/lib", `${name}.ts`);
  if (!existsSync(source)) throw new Error(`No library module ${name} at ${source}`);
  return loadSource(source);
}

export { loadSource as harnessModule };

/**
 * Let Node itself load the TypeScript library, for suites that import a
 * `.ts` source directly (`await import("../src/lib/mypReference.ts")`).
 *
 * Node's ESM loader does not know about `.ts`, and the library uses the
 * extensionless form of relative imports everywhere. This hook teaches the
 * loader three things and nothing else:
 *
 *   · a `.ts`/`.tsx` file is loaded by stripping its types (Node's own
 *     `module.stripTypeScriptTypes`, so no extra dependency decides semantics);
 *   · `./sibling` from `src/lib` resolves to `src/lib/sibling.ts`;
 *   · `@/…` resolves to `src/…`.
 *
 * Without it, adding one import to a library module breaks every suite that
 * imports the library directly — even though the application itself compiles.
 */
export async function installTypeScriptLoader() {
  const { stripTypeScriptTypes } = await import("node:module");
  const { registerHooks } = await import("node:module");
  registerHooks({
    resolve(specifier, context, nextResolve) {
      // `server-only` is a Next.js compile-time marker (not a runtime package
      // with usable exports). Stub it to an empty module so offline suites can
      // import server libraries directly and unit-test their real logic.
      if (specifier === "server-only") {
        return { url: "data:text/javascript,export%20default%20%7B%7D%3B", shortCircuit: true };
      }
      // `next/headers` is a real file inside the next package but Node's bare
      // specifier resolution needs the extension (and package exports can hide
      // it); server libraries import it at module scope and only call
      // headers()/cookies() inside a request, which suites never do.
      if (specifier === "next/headers") {
        const target = path.join(root, "node_modules", "next", "headers.js");
        if (existsSync(target)) {
          return { url: new URL(`file://${target}`).href, shortCircuit: true };
        }
      }
      if (specifier.startsWith("@/") || (specifier.startsWith(".") && context.parentURL?.includes("/src/"))) {
        const base = specifier.startsWith("@/")
          ? path.join(root, "src", specifier.slice(2))
          : path.resolve(path.dirname(new URL(context.parentURL).pathname), specifier);
        for (const extension of EXTENSIONS) {
          const candidate = new URL(`file://${base}${extension}`).href;
          if (existsSync(base + extension)) return { url: candidate, shortCircuit: true };
        }
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.includes("/src/") && url.endsWith(".ts")) {
        const source = stripTypeScriptTypes(readFileSync(new URL(url), "utf8"), { mode: "transform" });
        return { format: "module", source, shortCircuit: true };
      }
      // Node 22 requires `with { type: "json" }` for ESM JSON imports from
      // TypeScript's `import raw from "*.json"`; resolve them identically to
      // the Next.js bundler so offline suites can exercise real modules.
      if (url.startsWith("file:") && url.endsWith(".json")) {
        return { format: "json", source: readFileSync(new URL(url), "utf8"), shortCircuit: true };
      }
      return nextLoad(url, context);
    },
  });
}
