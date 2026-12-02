#!/usr/bin/env node
/**
 * Auth entry points must never fail silently.
 *
 * When the browser Supabase client cannot be constructed (env vars not inlined
 * at build time), `createClient()` throws on call. Login, register, forgot
 * password and reset password used to call it unguarded inside an async submit
 * handler, so the throw escaped the handler: the button stayed dead, no message
 * was rendered, and the user had no way to understand what happened. These are
 * exactly the pages a user reaches when they cannot get in.
 *
 * Structural assertions (the behaviour is exercised in the browser suite).
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

let checks = 0;
let failed = 0;
function check(name, condition, detail = "") {
  checks += 1;
  if (!condition) {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** Extract one function body by name using brace matching. */
function fnBody(src, name) {
  const start = src.indexOf(name);
  if (start < 0) throw new Error(`function ${name} not found`);
  const open = src.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") {
      depth -= 1;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  throw new Error(`unbalanced braces in ${name}`);
}

const files = {
  login: join(root, "src/components/LoginForm.tsx"),
  register: join(root, "src/app/register/page.tsx"),
  forgot: join(root, "src/app/forgot-password/page.tsx"),
  reset: join(root, "src/app/reset-password/page.tsx"),
};

const src = Object.fromEntries(
  await Promise.all(Object.entries(files).map(async ([k, p]) => [k, await readFile(p, "utf8")])),
);

for (const [name, text] of Object.entries(src)) {
  check(`${name}: constructs the client inside a guarded call`, /try\s*\{[\s\S]*?createClient\(\)/.test(text), "createClient() must be inside try");
  check(`${name}: has a catch that recovers`, /catch\s*(\([^)]*\))?\s*\{/.test(text));
  check(`${name}: busy flag is cleared in finally`, /finally\s*\{[\s\S]*?setBusy\(false\)/.test(text));
}

// Login: the recovered error must be turned into a message the user can read.
const loginSubmit = fnBody(src.login, "async function submit");
check("login: assigns the sign-in error inside try", /signInError\s*=\s*await[\s\S]*signInWithPassword/.test(loginSubmit) || /signInError\s*\}/.test(loginSubmit));
check("login: catch fabricates an error instead of swallowing it", /catch[\s\S]{0,220}signInError\s*=/.test(loginSubmit));
check("login: maps the unavailable case to a human message", /unavailable/i.test(src.login));

// Register: the recovered error reaches the rendered error state.
check("register: catch sets error state", /catch[\s\S]{0,260}error\s*=\s*\{/.test(src.register));
check("register: renders a human message for that case", /sign-up is temporarily unavailable/i.test(src.register));
check("reset: catch sets error state", /catch[\s\S]{0,260}error\s*=\s*\{/.test(src.reset));
check("reset: does not push to /login when an error was caught", /if\s*\(error\)\s*return\s*setError/.test(src.reset));

// Guard against regressions: no unguarded createClient() in these submit paths.
for (const key of ["register", "forgot", "reset"]) {
  const text = src[key];
  const unguarded = [...text.matchAll(/createClient\(\)/g)].filter((m) => {
    const before = text.slice(0, m.index);
    const lastTry = before.lastIndexOf("try");
    const lastCatch = before.lastIndexOf("catch");
    return !(lastTry > lastCatch);
  });
  check(`${key}: no createClient() outside a try block`, unguarded.length === 0, `${unguarded.length} unguarded call(s)`);
}

if (failed > 0) {
  console.error(`\n✗ auth entry resilience: ${failed}/${checks} checks failed`);
  process.exit(1);
}
console.log(`✓ auth entry resilience: ${checks} checks passed`);
