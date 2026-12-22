// The provider manager: selection, fallback, quota handling, breakers, the paid
// gate, and the guarantee that nothing spends money without approval.
//
// Every request here is served by an injected fetch, so this suite makes no
// network call and needs no credential. That is deliberate: the behaviours it
// asserts are the ones that must hold *before* a key exists.
import { createRequire } from 'node:module';
import Module from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const original = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'server-only' || request === 'next/cache' || request === 'next/headers') return {};
  return original.apply(this, arguments);
};
function load(file) {
  const resolved = path.resolve(file);
  const m = new Module(resolved);
  m.filename = resolved;
  m.paths = Module._nodeModulePaths(path.dirname(resolved));
  m._compile(
    ts.transpileModule(readFileSync(resolved, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    resolved,
  );
  return m.exports;
}
const providersMod = load('src/lib/ai/providers.ts');
// `agents/roles` is loaded for real, not stubbed. It used to be replaced by a
// one-line reimplementation of the privacy rule, and that reimplementation was
// the only thing this suite checked: when the real rule was found to permit
// student data to reach a second vendor, the tests stayed green because they
// were asserting against a copy. The module is pure (its one import is
// type-only, so it erases at compile time), and the manager can therefore be
// tested through the same predicate that runs in production.
const rolesMod = load('src/lib/ai/agents/roles.ts');
Module._load = function (request, parent) {
  if (request === './providers' && parent?.filename?.endsWith('providerManager.ts')) return providersMod;
  if (request === './agents/roles' && parent?.filename?.endsWith('providerManager.ts')) return rolesMod;
  return original.apply(this, arguments);
};
const mgr = load('src/lib/ai/providerManager.ts');
Module._load = original;

const {
  generateWithProviders, resolveOrder, providerStatus, paidAllowed,
  resetBreakers, resetUsage, recentUsage, clearCache, providerKey,
  modelsFor, freeOnlyModelsSatisfied, breakerFor,
  GENERATOR_TIMEOUT_MS, PLANNER_TIMEOUT_MS, GENERATOR_RETRIES, PLANNER_RETRIES,
} = mgr;

let count = 0;
function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      count++;
      console.log('  ✓ ' + name);
    });
}
const eq = (a, b, m) => {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error((m ? m + ': ' : '') + `expected ${B}, got ${A}`);
};
const ok = (c, m) => { if (!c) throw new Error(m); };

/* ── Fixtures ───────────────────────────────────────────────────────── */

const ARENA_KEY = 'AI_CORE_ARENA_API_KEY';
/** The unapproved paid stub's key: paid use must need the spending switch. */
const STUBPAID_KEY = 'AI_CORE_STUBPAID_API_KEY';
/** The stub provider's key: the second free entry in the chain these tests use. */
const STUB_KEY = 'AI_CORE_STUB2_API_KEY';

/** A fetch that answers per provider host, and records what was called. */
function fakeFetch(handlers) {
  const calls = [];
  const impl = async (url, init) => {
    const host = new URL(url).host;
    const entry = { url, host, body: JSON.parse(init.body) };
    calls.push(entry);
    const handler = handlers[host];
    if (!handler) throw new Error(`unexpected host ${host}`);
    return handler(entry, calls.length);
  };
  impl.calls = calls;
  return impl;
}
const json = (status, body, headers = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status, headers: { 'content-type': 'application/json', ...headers },
  });
// The OpenAI Chat Completions envelope — the only wire EVALORA speaks since
// Arena AI became the sole provider. The stubs use the same envelope, so the
// parsing path exercised here is the production one.
const openaiWireOk = (text) => json(200, { choices: [{ message: { content: text } }] });

const baseRequest = (over = {}) => ({
  system: 'sys', user: 'usr', sleep: async () => {}, now: () => 1_000_000,
  // Explicitly synthetic. The manager defaults to "contains student data", so
  // every provider-mechanics test must opt in to a provider being eligible.
  containsStudentData: false,
  ...over,
});

// Hostnames are referenced by several suites below, so they are declared before
// the first test rather than beside the block that happens to use them most.
const ARENA_HOST = 'api.arena.ai';

/**
 * A second OpenAI-wire provider, for the multi-provider mechanics this suite
 * exists to pin (fallback order, breakers, usage accounting).
 *
 * The registry used to carry several providers; Gemini and the other vendors
 * were removed on 2026-12-16 when Arena AI became the sole AI backend, which
 * means `resolveOrder` has only one entry to work with. These tests are about
 * the MECHANISM, not about Arena's credentials, so a stub spec is installed
 * into the registry for the duration of the suite. It is a real `ProviderSpec`
 * consumed by the real manager: if the chain logic regressed, these still fail.
 */
const STUB_ID = 'stub2';
const stubProvider = {
  id: STUB_ID,
  label: 'Second provider (test stub)',
  wire: 'openai',
  free: true,
  limits: { rpm: 30, tpm: 8000, rpd: 1000, contextTokens: 8192 },
  commercialUseOnFreeTier: true,
  trainsOnFreeTier: false,
  studentDataAuthorized: false,
  approved: false,
  keys: ['AI_CORE_STUB2_API_KEY'],
  models: { planner: 'stub-model-a', generator: 'stub-model-a' },
  // Two fallbacks so the "a busy pool is not a broken provider" mechanics keep
  // their coverage now that the registry no longer carries a three-model
  // provider of its own.
  fallbackModels: ['stub-model-b', 'stub-model-c'],
  source: 'https://example.invalid/stub',
};
providersMod.PROVIDERS[STUB_ID] = stubProvider;
providersMod.PROVIDER_LIST.push(stubProvider);
providersMod.FREE_PROVIDERS.push(STUB_ID);
providersMod.PROVIDER_ENDPOINTS[STUB_ID] = 'https://second.example.invalid/v1/chat/completions';

/**
 * An unapproved PAID provider, so the spending gate keeps its coverage now that
 * the only shipped provider (Arena) is approved by configuration.
 */
const STUBPAID_ID = 'stubpaid';
const stubPaidProvider = {
  id: STUBPAID_ID,
  label: 'Paid provider (test stub)',
  wire: 'openai',
  free: false,
  limits: null,
  commercialUseOnFreeTier: true,
  trainsOnFreeTier: false,
  studentDataAuthorized: false,
  approved: false,
  keys: ['AI_CORE_STUBPAID_API_KEY'],
  models: { planner: 'paid-model-a', generator: 'paid-model-a' },
  source: 'https://example.invalid/stubpaid',
};
providersMod.PROVIDERS[STUBPAID_ID] = stubPaidProvider;
providersMod.PROVIDER_LIST.push(stubPaidProvider);
providersMod.PROVIDER_ENDPOINTS[STUBPAID_ID] = 'https://paid.example.invalid/v1/chat/completions';

/** The stub's model list, in try-order. */
const STUB_IDS = [stubProvider.models.planner, ...(stubProvider.fallbackModels ?? [])];
// The stub's host: tests that need "another provider in the chain" exercise the
// chain mechanics through it, since the registry ships Arena AI alone.
const SECOND_HOST = 'second.example.invalid';

/* ── Selection and the paid gate ───────────────────────────────────── */

await test('no credential anywhere: structured failure, deterministic path implied', async () => {
  resetBreakers(); clearCache();
  const r = await generateWithProviders(baseRequest(), {});
  eq(r.ok, false);
  eq(r.failure.kind, 'no_credential');
  ok(/deterministic router/i.test(r.failure.message), 'must point at the deterministic path');
});

await test('the approved sole provider (Arena) is used with only its key, no spending switch', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.arena.ai': () => openaiWireOk('{"steps":[]}') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), { [ARENA_KEY]: 'k' });
  eq(r.ok, true);
  eq(r.provider, 'arena');
  eq(f.calls.length, 1);
});

await test('an unapproved paid key alone is REFUSED, not used', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'paid.example.invalid': () => openaiWireOk('should never happen') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), { [STUBPAID_KEY]: 'sk-paid' });
  eq(r.ok, false);
  eq(r.failure.kind, 'paid_not_approved');
  eq(f.calls.length, 0, 'no request may leave the process');
  ok(/AI_CORE_ALLOW_PAID/.test(r.failure.message), 'must name the switch that would allow it');
});

await test('an unapproved paid provider is used only when the administrator sets AI_CORE_ALLOW_PAID=1', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'paid.example.invalid': () => openaiWireOk('paid answer') });
  const env = { [STUBPAID_KEY]: 'sk-paid', AI_CORE_ALLOW_PAID: '1' };
  eq(paidAllowed(env), true);
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  eq(r.ok, true);
  eq(r.provider, STUBPAID_ID);
});

await test('free wins over paid even when both are configured', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'second.example.invalid': () => openaiWireOk('free answer'),
    'paid.example.invalid': () => openaiWireOk('paid answer'),
  });
  const env = { [STUB_KEY]: 'q', [STUBPAID_KEY]: 'sk', AI_CORE_ALLOW_PAID: '1' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  eq(r.provider, STUB_ID);
  eq(f.calls.filter((c) => c.host === 'paid.example.invalid').length, 0, 'paid must not be touched');
});

await test('priority is configurable and honoured', async () => {
  resetBreakers(); clearCache();
  const env = { [ARENA_KEY]: 'g', [STUB_KEY]: 'q', AI_CORE_PROVIDER_PRIORITY: `${STUB_ID},arena` };
  eq(resolveOrder(env).order.map((s) => s.id), [STUB_ID, 'arena']);
  eq(resolveOrder({ ...env, AI_CORE_PROVIDER_PRIORITY: `arena,${STUB_ID}` }).order.map((s) => s.id), ['arena', STUB_ID]);
});

/* ── Fallback ──────────────────────────────────────────────────────── */

await test('arena 429 (transient) falls back to the second provider and succeeds', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => json(429, { error: 'rate limited, try again' }),
    'second.example.invalid': () => openaiWireOk('second answer'),
  });
  const env = { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), env);
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.attempts.length, 2);
  eq(r.attempts[0].ok, false);
  eq(r.attempts[1].ok, true);
});

await test('a daily-quota 429 is terminal: no retry, straight to the next provider', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => json(429, { error: 'You exceeded your current quota: per day limit' }),
    'second.example.invalid': () => openaiWireOk('second answer'),
  });
  const env = { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), env);
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(f.calls.filter((c) => c.host === 'api.arena.ai').length, 1, 'quota must not be retried');
  eq(r.attempts[0].failure.kind, 'quota_exhausted');
});

await test('transient failures are retried with backoff before moving on', async () => {
  resetBreakers(); clearCache();
  const waits = [];
  const f = fakeFetch({
    'api.arena.ai': (_e, n) => (n === 1 ? json(503, 'busy') : openaiWireOk('after retry')),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 1, sleep: async (ms) => waits.push(ms) }),
    { [ARENA_KEY]: 'g' },
  );
  eq(r.ok, true);
  eq(r.provider, 'arena');
  eq(f.calls.length, 2);
  ok(waits.length === 1 && waits[0] > 0, 'must have waited once');
});

await test('Retry-After is respected when the provider sends it', async () => {
  resetBreakers(); clearCache();
  const waits = [];
  const f = fakeFetch({
    'api.arena.ai': (_e, n) =>
      n === 1 ? json(429, { error: 'slow down' }, { 'retry-after': '7' }) : openaiWireOk('ok'),
  });
  await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 1, sleep: async (ms) => waits.push(ms) }),
    { [ARENA_KEY]: 'g' },
  );
  // Cycle 10: Retry-After stays the floor and gains a jittered tail (≤250 ms).
  ok(
    waits.length === 1 && waits[0] >= 7000 && waits[0] <= 7250,
    `retry-after 7 s must be honoured with jitter, got ${JSON.stringify(waits)}`,
  );
});

await test('every provider failing returns a structured failure, never throws', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => json(500, 'down'),
    'second.example.invalid': () => json(500, 'down'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' });
  eq(r.ok, false);
  eq(r.text, '');
  // One Arena attempt, then every model id the second provider offers: a 5xx
  // is a capacity failure, and the manager is right to try a sibling model
  // before declaring the whole chain dead.
  eq(r.attempts.length, 1 + STUB_IDS.length);
  ok(r.failure.message.length > 0, 'a failure must explain itself');
});

await test('a timeout is reported as a timeout and falls back', async () => {
  resetBreakers(); clearCache();
  const f = async (url) => {
    if (url.includes('api.arena.ai')) {
      const e = new Error('aborted'); e.name = 'AbortError'; throw e;
    }
    return openaiWireOk('second answer');
  };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' });
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.attempts[0].failure.kind, 'timeout');
});

/* ── Circuit breakers ──────────────────────────────────────────────── */

await test('three consecutive transient failures open the breaker', async () => {
  resetBreakers(); clearCache();
  let clock = 1_000_000;
  const f = fakeFetch({ 'api.arena.ai': () => json(500, 'down') });
  for (let i = 0; i < 3; i++) {
    await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0, now: () => clock }), { [ARENA_KEY]: 'g' });
  }
  const status = providerStatus({ [ARENA_KEY]: 'g' });
  const gem = status.providers.find((p) => p.id === 'arena');
  eq(gem.breaker.open, true);
  eq(gem.breaker.failures, 3);
});

await test('an open breaker is skipped without a request', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.arena.ai': () => json(500, 'down') });
  const env = { [ARENA_KEY]: 'g' };
  for (let i = 0; i < 3; i++) {
    await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), env);
  }
  const before = f.calls.length;
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), env);
  eq(f.calls.length, before, 'no request may be made while the breaker is open');
  eq(r.ok, false);
  eq(r.failure.kind, 'circuit_open');
});

await test('one request with retries counts as ONE breaker failure, not one per attempt', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.arena.ai': () => json(500, 'down') });
  const env = { [ARENA_KEY]: 'g' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), env);
  eq(r.ok, false);
  eq(f.calls.length, 3, 'the request did make its three attempts');
  const state = breakerFor('arena');
  eq(state.failures, 1, 'one request, one failure');
  eq(state.openedAt, null, 'a single slow or failing request never pauses the provider');
  // The next user's request is attempted, not refused as circuit_open.
  const before = f.calls.length;
  await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), env);
  eq(f.calls.length, before + 1, 'the provider is still tried for the next request');
});

await test('a generator call gets the authoring budget; a planner call the short one', async () => {
  // A timeout is simulated by the AbortError the manager's own controller
  // raises; the budget shows in the failure message and the attempt count.
  const timeoutFetch = () => {
    const calls = [];
    const impl = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    };
    impl.calls = calls;
    return impl;
  };
  const env = { [ARENA_KEY]: 'g' };
  resetBreakers(); clearCache();
  const gen = timeoutFetch();
  const g = await generateWithProviders(baseRequest({ fetchImpl: gen, purpose: 'generator', user: 'paper' }), env);
  eq(gen.calls.length, 3, 'generator: the cycle-10 cap of two retries');
  ok(/within 120000ms/.test(g.failure?.message ?? ''), `generator budget is the measured 120 s: ${g.failure?.message}`);
  resetBreakers(); clearCache();
  const plan = timeoutFetch();
  const pl = await generateWithProviders(baseRequest({ fetchImpl: plan, purpose: 'planner', user: 'plan' }), env);
  eq(plan.calls.length, 3, 'planner: two retries');
  ok(/within 30000ms/.test(pl.failure?.message ?? ''), `planner budget is 30 s: ${pl.failure?.message}`);
  resetBreakers(); clearCache();
  const explicit = timeoutFetch();
  const ex = await generateWithProviders(baseRequest({ fetchImpl: explicit, purpose: 'generator', timeoutMs: 1234, retries: 0, user: 'x' }), env);
  eq(explicit.calls.length, 1, 'explicit retries win');
  ok(/within 1234ms/.test(ex.failure?.message ?? ''), 'explicit timeout wins');
});

/* ── Cycle 10: measured timeouts, the retry cap, jittered backoff ──────── */

await test('the cycle-10 timeout and retry contract is pinned', () => {
  eq(GENERATOR_TIMEOUT_MS, 120000, 'generator budget (measured: 46.7 s and 129.1 s end-to-end, large docs past 90 s)');
  eq(PLANNER_TIMEOUT_MS, 30000, 'planner budget unchanged (observed ~8 s answers)');
  eq(GENERATOR_RETRIES, 2, 'generator: maximum two transient retries');
  eq(PLANNER_RETRIES, 2, 'planner: maximum two transient retries');
});

await test('backoff is exponential WITH jitter: half the base guaranteed, the rest random', async () => {
  const run = async (random) => {
    resetBreakers(); clearCache();
    const waits = [];
    const f = fakeFetch({
      'api.arena.ai': (_e, n) => (n <= 2 ? json(503, 'busy') : openaiWireOk('after two retries')),
    });
    const r = await generateWithProviders(
      baseRequest({ fetchImpl: f, retries: 2, sleep: async (ms) => waits.push(ms), random }),
      { [ARENA_KEY]: 'g' },
    );
    eq(r.ok, true);
    eq(f.calls.length, 3, 'two retries = three attempts');
    return waits;
  };
  // Three attempts sleep twice: after attempt 0 (base 500) and attempt 1 (base 1000).
  // random() = 0 → the guaranteed floor: base/2 each time.
  eq(await run(() => 0), [250, 500], 'floor of equal jitter');
  // random() → 1 → essentially the full base (500, 1000).
  const high = await run(() => 0.9999999);
  ok(high[0] >= 499 && high[0] <= 500, `attempt 0 near base, got ${high[0]}`);
  ok(high[1] >= 999 && high[1] <= 1000, `attempt 1 near base, got ${high[1]}`);
  // And every wait sits inside its attempt's [base/2, base] window.
  const mid = await run(() => 0.5);
  const bases = [500, 1000];
  mid.forEach((ms, i) => ok(ms >= bases[i] / 2 && ms <= bases[i], `wait ${ms} outside [${bases[i] / 2}, ${bases[i]}]`));
});

await test('an empty response is retried with the same jittered backoff', async () => {
  resetBreakers(); clearCache();
  const waits = [];
  const f = fakeFetch({
    'api.arena.ai': (_e, n) => (n === 1 ? json(200, { choices: [{ message: { content: '' } }] }) : openaiWireOk('second')),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 1, sleep: async (ms) => waits.push(ms), random: () => 0 }),
    { [ARENA_KEY]: 'g' },
  );
  eq(r.ok, true);
  eq(waits, [250], 'empty response: one jittered wait (base 500 at floor)');
});

await test('the breaker closes again after the cool-down', async () => {
  resetBreakers(); clearCache();
  let clock = 1_000_000;
  const down = fakeFetch({ 'api.arena.ai': () => json(500, 'down') });
  const env = { [ARENA_KEY]: 'g' };
  for (let i = 0; i < 3; i++) {
    await generateWithProviders(baseRequest({ fetchImpl: down, retries: 0, now: () => clock }), env);
  }
  clock += 61_000;
  const up = fakeFetch({ 'api.arena.ai': () => openaiWireOk('recovered') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: up, retries: 0, now: () => clock }), env);
  eq(r.ok, true);
  eq(r.provider, 'arena');
});

/* ── Usage, cache, and secret hygiene ──────────────────────────────── */

await test('usage is recorded per call, with the provider that actually answered', async () => {
  resetBreakers(); resetUsage(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => json(429, { error: 'quota per day exceeded' }),
    'second.example.invalid': () => openaiWireOk('ok'),
  });
  await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' });
  const usage = recentUsage();
  eq(usage.length, 2);
  eq(usage[0].provider, 'arena');
  eq(usage[0].ok, false);
  eq(usage[1].provider, STUB_ID);
  eq(usage[1].ok, true);
  ok(usage[1].approxOutputTokens > 0, 'output tokens must be estimated');
});

await test('an identical request is served from cache without a second call', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.arena.ai': () => openaiWireOk('cached answer') });
  const env = { [ARENA_KEY]: 'g' };
  const a = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  const b = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  eq(a.text, 'cached answer');
  eq(b.text, 'cached answer');
  eq(f.calls.length, 1, 'the second call must come from cache');
});

await test('an auth failure (401) ends the request: it is not retried and not handed to another vendor', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => json(401, { error: 'API key not valid' }),
    'second.example.invalid': () => openaiWireOk('second answer'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), { [ARENA_KEY]: 'bad', [STUB_KEY]: 'q' });
  eq(f.calls.filter((c) => c.host === 'api.arena.ai').length, 1, 'a bad key must not be retried');
  eq(f.calls.filter((c) => c.host === 'second.example.invalid').length, 0, 'a bad key must not be laundered through the fallback');
  eq(r.ok, false);
  eq(r.provider, null);
  eq(r.failure.kind, 'auth');
  eq(r.attempts.length, 1);
});

await test('no key material appears in any failure message', async () => {
  resetBreakers(); clearCache();
  const SECRET = 'sk-arena-SECRET-VALUE-1234567890';
  const f = fakeFetch({ 'api.arena.ai': () => json(500, `upstream error for key ${SECRET}`) });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [ARENA_KEY]: SECRET });
  eq(r.ok, false);
  const all = JSON.stringify(r);
  ok(!all.includes(SECRET), 'the key must not appear in the result or its messages');
});

await test('the key is never placed in the logged message, only in the request', async () => {
  // The Arena wire sends the key as an Authorization header by design. The
  // guard is that no *report* contains it, which the previous test asserts.
  // Here we assert the failure shape does not echo the credential.
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.arena.ai': () => json(404, { error: 'model not found' }) });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [ARENA_KEY]: 'k' });
  eq(r.failure.kind, 'model_missing');
  ok(!/key=/.test(r.failure.message), 'the failure must not echo the URL');
});

/* ── Registry honesty ──────────────────────────────────────────────── */

await test('every provider declares whether it is free and whether it trains on free data', async () => {
  for (const spec of Object.values(providersMod.PROVIDERS)) {
    ok(typeof spec.free === 'boolean', `${spec.id} must declare free`);
    ok(typeof spec.trainsOnFreeTier === 'boolean', `${spec.id} must declare training use`);
    ok(
      typeof spec.studentDataAuthorized === 'boolean',
      `${spec.id} must declare whether it is authorized to receive student data`,
    );
    ok(typeof spec.approved === 'boolean', `${spec.id} must declare whether it is the approved integration`);
    ok(typeof spec.source === 'string' && spec.source.startsWith('http'), `${spec.id} must cite a source`);
  }
});

await test('free providers are exactly the ones with a permanent free tier permitting commercial use', async () => {
  // Gemini, OpenAI, Anthropic and Ollama were removed on 2026-12-16: EVALORA
  // runs Arena AI as its single supported AI provider, and Arena bills every
  // request. The stubs exist only inside this suite.
  const free = providersMod.FREE_PROVIDERS.filter((id) => id !== STUB_ID).sort();
  eq(free, [], 'EVALORA ships no free-tier provider: Arena bills per request');
  ok(providersMod.PROVIDERS.arena.free === false, 'Arena must be honest about costing money');
  ok(providersMod.PROVIDERS.arena.approved === true, 'Arena is the approved, deliberately integrated provider');
});

await test('providerStatus reports configuration separately from activation', async () => {
  resetBreakers();
  const env = { [STUBPAID_KEY]: 'sk' }; // paid, unapproved
  const status = providerStatus(env);
  const paid = status.providers.find((p) => p.id === STUBPAID_ID);
  eq(paid.configured, true, 'a key is present');
  eq(paid.active, false, 'but it must not be active');
  eq(status.skippedPaid, [STUBPAID_ID]);
  eq(status.allowPaid, false);
  // The approved sole provider needs no spending switch.
  const approved = providerStatus({ [ARENA_KEY]: 'k' });
  eq(approved.providers.find((p) => p.id === 'arena').active, true, 'the approved provider activates on its key alone');
});

await test('providerKey checks presence without exposing the value', async () => {
  eq(providerKey({ [STUB_KEY]: 'abc' }, STUB_ID), 'abc');
  eq(providerKey({}, STUB_ID), null);
  eq(providerKey({ [STUB_KEY]: '   ' }, STUB_ID), null, 'whitespace is not a key');
});

console.log(`\n${count} provider-manager checks passed (no network, no credential).`);

/* ── Privacy enforcement (appended) ────────────────────────────────── */

await test('student data reaches no external provider, even when two are configured', async () => {
  // This assertion used to expect Groq to answer. That was the leak: a provider
  // that merely declines to train was treated as cleared to hold a child's
  // marks. With both keys present, the correct number of outbound requests is
  // zero — fallback must never widen the set of recipients.
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => openaiWireOk('should never be called'),
    'second.example.invalid': () => openaiWireOk('second answer'),
  });
  const env = { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: true }), env);
  eq(f.calls.length, 0, 'no request may leave the process for student data');
  eq(r.ok, false);
  eq(r.failure.kind, 'privacy_blocked');
  ok(r.failure.message.includes('authorized'), 'the refusal names authorization, not training');
  ok(!/second answer/.test(r.text), 'no provider text may be returned');
});

await test('non-student data still falls back to the second provider normally', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => json(503, { error: { message: 'unavailable' } }),
    'second.example.invalid': () => openaiWireOk('fallback answer'),
  });
  const env = { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: false }), env);
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.text, 'fallback answer');
});

await test('with no attestation, student data is refused and nothing is sent', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.arena.ai': () => openaiWireOk('leak') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: true }), { [ARENA_KEY]: 'g' });
  eq(f.calls.length, 0, 'no request may leave the process');
  eq(r.ok, false);
  eq(r.failure.kind, 'privacy_blocked');
  ok(/Nothing was sent/i.test(r.failure.message), 'the refusal must say nothing was sent');
});

await test('synthetic data may use Arena freely', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.arena.ai': () => openaiWireOk('{"ok":true}') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: false }), { [ARENA_KEY]: 'g' });
  eq(r.ok, true);
  eq(r.provider, 'arena');
});

await test('a named attestation authorizes that provider alone, and only when it does not train', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'second.example.invalid': () => openaiWireOk('attested answer') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, containsStudentData: true }),
    { [ARENA_KEY]: 'g', [STUB_KEY]: 'q', AI_CORE_STUB2_STUDENT_DATA: '1' },
  );
  eq(r.ok, true);
  eq(r.provider, STUB_ID, 'the attested provider may answer');
  eq(f.calls.filter((c) => c.host === 'api.arena.ai').length, 0,
     'the attestation must not authorize the provider it does not name');
});

await test('an attestation cannot authorize a provider that trains on free-tier traffic', async () => {
  resetBreakers(); clearCache();
  // Arena is recorded as NOT training, so this case is pinned by flipping the
  // stub into a training provider for the duration of the test: even a named
  // attestation must not open a path to a provider that reserves training
  // rights over the traffic it receives.
  stubProvider.trainsOnFreeTier = true;
  try {
    const f = fakeFetch({ 'second.example.invalid': () => openaiWireOk('leak') });
    const r = await generateWithProviders(
      baseRequest({ fetchImpl: f, containsStudentData: true }),
      { [STUB_KEY]: 'q', AI_CORE_STUB2_STUDENT_DATA: '1' },
    );
    eq(f.calls.length, 0, 'no request may leave the process');
    eq(r.failure.kind, 'privacy_blocked');
  } finally {
    stubProvider.trainsOnFreeTier = false;
  }
});

await test('a value other than "1" authorizes nothing', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'second.example.invalid': () => openaiWireOk('nope') });
  for (const value of ['0', 'true', 'yes', '', ' 1x']) {
    const r = await generateWithProviders(
      baseRequest({ fetchImpl: f, containsStudentData: true }),
      { [ARENA_KEY]: 'g', [STUB_KEY]: 'q', AI_CORE_STUB2_STUDENT_DATA: value },
    );
    eq(r.failure?.kind, 'privacy_blocked', `value ${JSON.stringify(value)} must not authorize the stub`);
  }
  eq(f.calls.length, 0);
});

await test('the flag fails closed: omitting it is treated as student data', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'api.arena.ai': () => openaiWireOk('leak'),
    'second.example.invalid': () => openaiWireOk('ok'),
  });
  // Deliberately NOT via baseRequest: this asserts the behaviour when a caller
  // simply forgets the flag.
  const r = await generateWithProviders(
    { system: 'sys', user: 'usr', sleep: async () => {}, now: () => 1_000_000, fetchImpl: f },
    { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(f.calls.filter((c) => c.host === 'api.arena.ai').length, 0,
     'an unspecified sensitivity must not default to permissive');
  // Nor may it default to the *other* provider: with no authorization on file,
  // "sensitive by default" means nothing leaves the process at all.
  eq(f.calls.length, 0, 'a forgotten flag must not route student data to any provider');
  eq(r.ok, false);
  eq(r.failure.kind, 'privacy_blocked');
});

/* ── Chain shape and the redactor for retired providers ───────────────── */
//
// The `freeModelsOnly` / `:free` pricing rule was removed with OpenRouter on
// 2026-11-30. Gemini has one credential and a documented free tier; the rule it
// needed was the paid gate, covered above. A `:free`-suffix test here would
// assert behaviour for a provider that no longer exists.

/** What the redactor must still catch, so a stale key cannot leak. */
const RETIRED_OPENROUTER_SECRET_PREFIX = 'sk-or-v1-';

await test('the chain resolves arena first, then the second provider', async () => {
  resetBreakers(); clearCache();
  const order = mgr.resolveOrder({ [ARENA_KEY]: 'g', [STUB_KEY]: 'q' }, {});
  eq(order.order.map((s) => s.id).slice(0, 2), ['arena', STUB_ID]);
});

await test('arena -> second provider: an eligible failure walks the chain', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('{"status":"CHAIN"}'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.fallback.from, 'arena');
  eq(r.fallback.to, STUB_ID);
  eq(r.attempts.length, 2);
  eq(f.calls.filter((c) => c.host === SECOND_HOST).length, 1, 'the last provider is called once');
});

await test('a permanent error at the first hop stops the chain', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => json(401, { error: 'bad key' }),
    [SECOND_HOST]: () => openaiWireOk('no'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(r.failure.kind, 'auth');
  eq(f.calls.length, 1, 'only the failing provider may be contacted');
});

await test('neither provider receives student data when neither is attested', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('should never be called'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, containsStudentData: true, retries: 0 }),
    { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(f.calls.length, 0, 'a privacy refusal must not be laundered into a second provider');
  eq(r.failure.kind, 'privacy_blocked');
});

await test('a retired-provider key never appears in a failure message', async () => {
  resetBreakers(); clearCache();
  // Built from parts on purpose. Written as a literal, this fixture is itself a
  // `sk-or-v1-...` string in the repository and GitHub's push protection blocks
  // the branch — it cannot tell a fake key from a live one. The redactor sees
  // the same value either way.
  const SECRET = RETIRED_OPENROUTER_SECRET_PREFIX + 'a'.repeat(64);
  const f = fakeFetch({ [SECOND_HOST]: () => json(500, `upstream blew up using ${SECRET}`) });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: [STUB_ID] }),
    { [STUB_KEY]: SECRET },
  );
  ok(!JSON.stringify(r).includes(SECRET), 'the key must be redacted from every surface');
  ok(/\[redacted\]/.test(r.failure.message), 'the redaction must be visible in the message');
});

/* ── The request body stays inside the documented contract ──────────── */

// The Arena API documents `model`, `messages`, `stream` and a required bound on
// output cost (422 `billing_unbounded_request` otherwise). Everything else is
// either standard Chat Completions (`temperature`, `max_tokens`) or an invented
// parameter that a routed model may reject. These assertions pin exactly what
// leaves the process.

await test('the request body carries a cost bound and nothing undocumented', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => openaiWireOk('{"ok":true}') });
  await generateWithProviders(
    { system: 'sys', user: 'no magic word here', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [STUB_KEY]: 'q' },
  );
  const body = f.calls[0].body;
  ok(Number.isFinite(body.max_tokens) && body.max_tokens > 0, 'output must be cost-bounded with max_tokens');
  eq(body.response_format, undefined, 'response_format is not documented for Arena and must not be sent');
  eq(body.messages.length, 2, 'system then user');
  eq(body.temperature, 0);
});

await test('the system prompt is sent byte-identical, with no appended instruction', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => openaiWireOk('{"ok":true}') });
  const system = 'Return JSON only: {"steps":[]}.';
  await generateWithProviders(
    { system, user: 'go', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [STUB_KEY]: 'q' },
  );
  eq(f.calls[0].body.messages[0].content, system, 'no instruction may be appended to the prompt');
});

await test('the generator purpose gets a larger output bound than the planner', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => openaiWireOk('{"ok":true}') });
  await generateWithProviders(
    { system: 's', user: 'u', purpose: 'generator', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [STUB_KEY]: 'q' },
  );
  await generateWithProviders(
    { system: 's2', user: 'u2', purpose: 'planner', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [STUB_KEY]: 'q' },
  );
  ok(f.calls[0].body.max_tokens > f.calls[1].body.max_tokens, 'a full paper proposal needs more room than a plan');
});

/* ── Fallback discipline ───────────────────────────────────────────── */

const bothKeys = () => ({ [ARENA_KEY]: 'g', [STUB_KEY]: 'q' });
const hostCalls = (f, host) => f.calls.filter((c) => c.host === host).length;

await test('a 503 on the primary falls back and records why', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => json(503, 'overloaded'),
    [SECOND_HOST]: () => openaiWireOk('secondary answer'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.fallback.from, 'arena');
  eq(r.fallback.to, STUB_ID);
  eq(r.fallback.reason, 'provider_error');
  ok(!/secondary answer/.test(r.fallback.message), 'the record must not carry provider output');
});

await test('a timeout falls back and is recorded as a timeout', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; },
    [SECOND_HOST]: () => openaiWireOk('after timeout'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, STUB_ID);
  eq(r.fallback.reason, 'timeout');
});

await test('a network failure falls back', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => { throw new TypeError('fetch failed'); },
    [SECOND_HOST]: () => openaiWireOk('after network error'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, STUB_ID);
});

await test('no fallback record when the primary answers', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [ARENA_HOST]: () => openaiWireOk('primary') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, 'arena');
  eq(r.fallback, undefined);
});

await test('a permanent failure never falls back', async () => {
  resetBreakers(); clearCache();
  const cases = [
    [400, '{"error":{"message":"invalid request"}}', 'provider_error'],
    [404, '{"error":{"message":"model not found"}}', 'model_missing'],
    [422, '{"error":{"message":"unsupported"}}', 'provider_error'],
  ];
  for (const [status, body, kind] of cases) {
    const f = fakeFetch({
      [ARENA_HOST]: () => json(status, body),
      [SECOND_HOST]: () => openaiWireOk('should not be reached'),
    });
    const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), bothKeys());
    eq(hostCalls(f, SECOND_HOST), 0, `HTTP ${status} must not trigger fallback`);
    eq(r.ok, false);
    eq(r.failure.kind, kind);
    eq(r.provider, null);
  }
});

await test('a quota-exhausted primary still falls back: the request itself is valid', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => json(429, { error: 'You exceeded your current quota: per day limit' }),
    [SECOND_HOST]: () => openaiWireOk('secondary'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), bothKeys());
  eq(r.provider, STUB_ID);
  eq(r.fallback.reason, 'quota_exhausted');
  eq(hostCalls(f, ARENA_HOST), 1, 'a daily quota must not be retried');
});

await test('one request is never answered twice: the secondary is called once at most', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('once'),
  });
  await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(hostCalls(f, SECOND_HOST), 1);
});

await test('when both providers fail the result is a controlled failure, not a throw', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [ARENA_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => json(502, 'bad gateway'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.ok, false);
  eq(r.text, '');
  eq(r.provider, null);
  // Gemini once, then every model id on the second provider (see above).
  eq(r.attempts.length, 1 + STUB_IDS.length);
  eq(r.attempts[0].provider, 'arena');
  eq(r.attempts[1].provider, STUB_ID);
  ok(r.failure.message.length > 0);
});

await test('the fallback record never carries a key, a prompt or student text', async () => {
  resetBreakers(); clearCache();
  const SECRET = 'gsk_TESTONLY_do_not_log_1234567890';
  const f = fakeFetch({
    [ARENA_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('answer'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, containsStudentData: false, user: 'STUDENT-NAME-AMINA' }),
    { [ARENA_KEY]: 'g', [STUB_KEY]: SECRET },
  );
  const serialized = JSON.stringify(r.fallback) + JSON.stringify(r.attempts);
  ok(!serialized.includes(SECRET), 'no key material');
  ok(!serialized.includes('STUDENT-NAME-AMINA'), 'no prompt content');
  ok(!serialized.includes('AI_CORE_'), 'no configuration names');
});

/* ── Model-averse: a busy free pool is not a broken provider ─────────── *
 *
 * Capacity is pooled per model, so "this model is temporarily rate-limited"
 * says nothing about the credential, and a provider must not be reported broken
 * because one pool is full. Gemini is the provider this matters for in
 * production, and these tests use the stub because it lets them pin a known
 * three-model list. Synthetic fetches only.
 */

await test('a busy free model is retried on another model on the same provider', async () => {
  resetBreakers(); clearCache();
  let n = 0;
  const f = fakeFetch({
    [SECOND_HOST]: () => (n++ === 0 ? json(429, 'temporarily rate-limited upstream') : openaiWireOk('{"ok":true}')),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: [STUB_ID] }),
    { [STUB_KEY]: 'q' },
  );
  eq(r.ok, true, 'the second model answered');
  eq(r.provider, STUB_ID, 'still the same provider, not a different vendor');
  eq(f.calls.length, 2, 'exactly two calls: the busy model, then the next');
  eq(f.calls[0].body.model, STUB_IDS[0], 'first tried the primary');
  eq(f.calls[1].body.model, STUB_IDS[1], 'then the first fallback');
});

await test('the model that answered is the one reported', async () => {
  resetBreakers(); clearCache();
  let n = 0;
  const f = fakeFetch({
    [SECOND_HOST]: () => (n++ === 0 ? json(429, 'temporarily rate-limited upstream') : openaiWireOk('{"ok":true}')),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: [STUB_ID] }),
    { [STUB_KEY]: 'q' },
  );
  eq(r.model, STUB_IDS[1], `reported model must be the one that answered, got ${r.model}`);
});

await test('walking the model list counts as ONE provider failure, not one per model', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => json(429, 'temporarily rate-limited upstream') });
  await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: [STUB_ID] }),
    { [STUB_KEY]: 'q' },
  );
  // Every pool being busy does mean "this provider cannot serve right now", so
  // it counts toward the breaker. What must not happen is counting once per
  // model id: three busy pools would then trip a breaker that needs three
  // separate episodes, which is a much lower threshold than intended.
  const state = breakerFor(STUB_ID);
  eq(state.failures, 1, 'one request, one failure');
  eq(state.openedAt, null, 'one failure is below the threshold');
  eq(f.calls.length, STUB_IDS.length, 'every model was given a fair chance');
});

await test('every model being busy tries each one once, then stops', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    // Arena is down so the request actually reaches the second provider.
    [ARENA_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => json(429, 'temporarily rate-limited upstream'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [ARENA_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(r.ok, false, 'no provider could answer');
  const secondCalls = f.calls.filter((c) => c.host === SECOND_HOST);
  eq(secondCalls.length, STUB_IDS.length, 'each model tried once, no repeats');
  eq(secondCalls.map((c) => c.body.model), STUB_IDS, 'tried in order');
});

await test('a missing model does NOT walk the model list', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => json(404, 'This model is unavailable') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: [STUB_ID] }),
    { [STUB_KEY]: 'q' },
  );
  eq(r.ok, false);
  eq(r.failure.kind, 'model_missing');
  eq(f.calls.length, 1, 'a wrong id is terminal — other ids would only hide it');
});

await test('an auth failure does NOT walk the model list', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => json(401, 'invalid api key') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: [STUB_ID] }),
    { [STUB_KEY]: 'q' },
  );
  eq(r.failure.kind, 'auth');
  eq(f.calls.length, 1, 'one attempt, no model rotation');
});

await test('an env override replaces the whole model list', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => openaiWireOk('{"ok":true}') });
  await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: [STUB_ID] }),
    { [STUB_KEY]: 'q', AI_CORE_STUB2_MODEL: 'stub-model-pinned' },
  );
  eq(f.calls.length, 1, 'the operator pinned one model; the fallbacks are not appended');
  eq(f.calls[0].body.model, 'stub-model-pinned');
});

await test('a paid provider override cannot smuggle a paid call in', async () => {
  // The property the old `:free` pricing rule protected still has to hold: an
  // unapproved provider that bills is not reachable by configuration alone,
  // whatever model is named. (Arena is reachable on its key alone because it is
  // the approved integration — see ProviderSpec.approved.)
  const { order } = resolveOrder({ [STUBPAID_KEY]: 'sk', AI_CORE_STUBPAID_MODEL: 'paid-expensive' });
  eq(order.map((sp) => sp.id), [], 'a paid key with no approval stays out of the order');
});

await test('modelsFor deduplicates and keeps the primary first', async () => {
  const all = modelsFor(stubProvider, {});
  eq(all[0], stubProvider.models.planner, 'primary first');
  eq(new Set(all).size, all.length, 'no duplicates');
});

console.log(`\n(privacy) ${count} provider-manager checks passed in total.`);
