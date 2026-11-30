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

const GEMINI_KEY = 'AI_CORE_GEMINI_API_KEY';
const OPENAI_KEY = 'AI_CORE_OPENAI_API_KEY';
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
const geminiOk = (text) => json(200, { candidates: [{ content: { parts: [{ text }] } }] });
// The OpenAI wire format is still exercised (OpenAI and the self-hosted
// endpoint use it), so these helpers stay. `groqOk` was renamed with the
// provider that owned it.
const openaiWireOk = (text) => json(200, { choices: [{ message: { content: text } }] });
const openaiOk = (text) => json(200, { choices: [{ message: { content: text } }] });

const baseRequest = (over = {}) => ({
  system: 'sys', user: 'usr', sleep: async () => {}, now: () => 1_000_000,
  // Explicitly synthetic. The manager defaults to "contains student data", so
  // every provider-mechanics test must opt in to Gemini being eligible.
  containsStudentData: false,
  ...over,
});

// Hostnames are referenced by several suites below, so they are declared before
// the first test rather than beside the block that happens to use them most.
const GEMINI_HOST = 'generativelanguage.googleapis.com';

/**
 * A second OpenAI-wire provider, for the multi-provider mechanics this suite
 * exists to pin (fallback order, breakers, usage accounting).
 *
 * The registry used to carry two free providers (Gemini and Groq). Groq was
 * retired on 2026-11-30 so EVALORA has one supported AI provider, which means
 * `resolveOrder` no longer has a second free entry to fall back to. These tests
 * are about the MECHANISM, not about Gemini's credentials, so a stub spec is
 * installed into the registry for the duration of the suite. It is a real
 * `ProviderSpec` consumed by the real manager: if the chain logic regressed,
 * these still fail.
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
providersMod.PROVIDER_ENDPOINTS[STUB_ID] = 'https://api.groq.com/openai/v1/chat/completions';

/** The stub's model list, in try-order. */
const STUB_IDS = [stubProvider.models.planner, ...(stubProvider.fallbackModels ?? [])];
// Second OpenAI-wire provider used to prove the multi-provider mechanics
// (fallback, breakers, usage). Groq's registry entry was retired, so the tests
// that need "another provider in the chain" use OpenAI-wire ids directly with
// `only`, which does not require the provider to be in the free registry.
const SECOND_HOST = 'api.groq.com';

/* ── Selection and the paid gate ───────────────────────────────────── */

await test('no credential anywhere: structured failure, deterministic path implied', async () => {
  resetBreakers(); clearCache();
  const r = await generateWithProviders(baseRequest(), {});
  eq(r.ok, false);
  eq(r.failure.kind, 'no_credential');
  ok(/deterministic router/i.test(r.failure.message), 'must point at the deterministic path');
});

await test('a free key alone is used without asking anybody', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => geminiOk('{"steps":[]}') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), { [GEMINI_KEY]: 'k' });
  eq(r.ok, true);
  eq(r.provider, 'gemini');
  eq(f.calls.length, 1);
});

await test('a paid key alone is REFUSED, not used', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.openai.com': () => openaiOk('should never happen') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), { [OPENAI_KEY]: 'sk-paid' });
  eq(r.ok, false);
  eq(r.failure.kind, 'paid_not_approved');
  eq(f.calls.length, 0, 'no request may leave the process');
  ok(/AI_CORE_ALLOW_PAID/.test(r.failure.message), 'must name the switch that would allow it');
});

await test('paid is used only when the administrator sets AI_CORE_ALLOW_PAID=1', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.openai.com': () => openaiOk('paid answer') });
  const env = { [OPENAI_KEY]: 'sk-paid', AI_CORE_ALLOW_PAID: '1' };
  eq(paidAllowed(env), true);
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  eq(r.ok, true);
  eq(r.provider, 'openai');
});

await test('free wins over paid even when both are configured', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => geminiOk('free answer'),
    'api.openai.com': () => openaiOk('paid answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [OPENAI_KEY]: 'sk', AI_CORE_ALLOW_PAID: '1' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  eq(r.provider, 'gemini');
  eq(f.calls.filter((c) => c.host === 'api.openai.com').length, 0, 'paid must not be touched');
});

await test('priority is configurable and honoured', async () => {
  resetBreakers(); clearCache();
  const env = { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q', AI_CORE_PROVIDER_PRIORITY: `${STUB_ID},gemini` };
  eq(resolveOrder(env).order.map((s) => s.id), [STUB_ID, 'gemini']);
  eq(resolveOrder({ ...env, AI_CORE_PROVIDER_PRIORITY: `gemini,${STUB_ID}` }).order.map((s) => s.id), ['gemini', STUB_ID]);
});

/* ── Fallback ──────────────────────────────────────────────────────── */

await test('gemini 429 (transient) falls back to groq and succeeds', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => json(429, { error: 'rate limited, try again' }),
    'api.groq.com': () => openaiWireOk('second answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' };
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
    'generativelanguage.googleapis.com': () => json(429, { error: 'You exceeded your current quota: per day limit' }),
    'api.groq.com': () => openaiWireOk('second answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), env);
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(f.calls.filter((c) => c.host === 'generativelanguage.googleapis.com').length, 1, 'quota must not be retried');
  eq(r.attempts[0].failure.kind, 'quota_exhausted');
});

await test('transient failures are retried with backoff before moving on', async () => {
  resetBreakers(); clearCache();
  const waits = [];
  const f = fakeFetch({
    'generativelanguage.googleapis.com': (_e, n) => (n === 1 ? json(503, 'busy') : geminiOk('after retry')),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 1, sleep: async (ms) => waits.push(ms) }),
    { [GEMINI_KEY]: 'g' },
  );
  eq(r.ok, true);
  eq(r.provider, 'gemini');
  eq(f.calls.length, 2);
  ok(waits.length === 1 && waits[0] > 0, 'must have waited once');
});

await test('Retry-After is respected when the provider sends it', async () => {
  resetBreakers(); clearCache();
  const waits = [];
  const f = fakeFetch({
    'generativelanguage.googleapis.com': (_e, n) =>
      n === 1 ? json(429, { error: 'slow down' }, { 'retry-after': '7' }) : geminiOk('ok'),
  });
  await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 1, sleep: async (ms) => waits.push(ms) }),
    { [GEMINI_KEY]: 'g' },
  );
  eq(waits, [7000]);
});

await test('every provider failing returns a structured failure, never throws', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => json(500, 'down'),
    'api.groq.com': () => json(500, 'down'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' });
  eq(r.ok, false);
  eq(r.text, '');
  // One Gemini attempt, then every model id the second provider offers: a 5xx
  // is a capacity failure, and the manager is right to try a sibling model
  // before declaring the whole chain dead.
  eq(r.attempts.length, 1 + STUB_IDS.length);
  ok(r.failure.message.length > 0, 'a failure must explain itself');
});

await test('a timeout is reported as a timeout and falls back', async () => {
  resetBreakers(); clearCache();
  const f = async (url) => {
    if (url.includes('googleapis')) {
      const e = new Error('aborted'); e.name = 'AbortError'; throw e;
    }
    return openaiWireOk('groq answer');
  };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' });
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.attempts[0].failure.kind, 'timeout');
});

/* ── Circuit breakers ──────────────────────────────────────────────── */

await test('three consecutive transient failures open the breaker', async () => {
  resetBreakers(); clearCache();
  let clock = 1_000_000;
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => json(500, 'down') });
  for (let i = 0; i < 3; i++) {
    await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0, now: () => clock }), { [GEMINI_KEY]: 'g' });
  }
  const status = providerStatus({ [GEMINI_KEY]: 'g' });
  const gem = status.providers.find((p) => p.id === 'gemini');
  eq(gem.breaker.open, true);
  eq(gem.breaker.failures, 3);
});

await test('an open breaker is skipped without a request', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => json(500, 'down') });
  const env = { [GEMINI_KEY]: 'g' };
  for (let i = 0; i < 3; i++) {
    await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), env);
  }
  const before = f.calls.length;
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), env);
  eq(f.calls.length, before, 'no request may be made while the breaker is open');
  eq(r.ok, false);
  eq(r.failure.kind, 'circuit_open');
});

await test('the breaker closes again after the cool-down', async () => {
  resetBreakers(); clearCache();
  let clock = 1_000_000;
  const down = fakeFetch({ 'generativelanguage.googleapis.com': () => json(500, 'down') });
  const env = { [GEMINI_KEY]: 'g' };
  for (let i = 0; i < 3; i++) {
    await generateWithProviders(baseRequest({ fetchImpl: down, retries: 0, now: () => clock }), env);
  }
  clock += 61_000;
  const up = fakeFetch({ 'generativelanguage.googleapis.com': () => geminiOk('recovered') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: up, retries: 0, now: () => clock }), env);
  eq(r.ok, true);
  eq(r.provider, 'gemini');
});

/* ── Usage, cache, and secret hygiene ──────────────────────────────── */

await test('usage is recorded per call, with the provider that actually answered', async () => {
  resetBreakers(); resetUsage(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => json(429, { error: 'quota per day exceeded' }),
    'api.groq.com': () => openaiWireOk('ok'),
  });
  await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' });
  const usage = recentUsage();
  eq(usage.length, 2);
  eq(usage[0].provider, 'gemini');
  eq(usage[0].ok, false);
  eq(usage[1].provider, STUB_ID);
  eq(usage[1].ok, true);
  ok(usage[1].approxOutputTokens > 0, 'output tokens must be estimated');
});

await test('an identical request is served from cache without a second call', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => geminiOk('cached answer') });
  const env = { [GEMINI_KEY]: 'g' };
  const a = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  const b = await generateWithProviders(baseRequest({ fetchImpl: f }), env);
  eq(a.text, 'cached answer');
  eq(b.text, 'cached answer');
  eq(f.calls.length, 1, 'the second call must come from cache');
});

await test('an auth failure (401) ends the request: it is not retried and not handed to another vendor', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => json(401, { error: 'API key not valid' }),
    'api.groq.com': () => openaiWireOk('second answer'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), { [GEMINI_KEY]: 'bad', [STUB_KEY]: 'q' });
  eq(f.calls.filter((c) => c.host === 'generativelanguage.googleapis.com').length, 1, 'a bad key must not be retried');
  eq(f.calls.filter((c) => c.host === 'api.groq.com').length, 0, 'a bad key must not be laundered through the fallback');
  eq(r.ok, false);
  eq(r.provider, null);
  eq(r.failure.kind, 'auth');
  eq(r.attempts.length, 1);
});

await test('no key material appears in any failure message', async () => {
  resetBreakers(); clearCache();
  const SECRET = 'AIzaSy-SECRET-VALUE-1234567890';
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => json(500, `upstream error for key ${SECRET}`) });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: SECRET });
  eq(r.ok, false);
  const all = JSON.stringify(r);
  ok(!all.includes(SECRET), 'the key must not appear in the result or its messages');
});

await test('the key is never placed in the logged message, only in the request', async () => {
  // The Gemini wire sends the key as a query parameter by design. The guard is
  // that no *report* contains it, which the previous test asserts. Here we
  // assert the failure shape does not echo the URL.
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => json(404, { error: 'model not found' }) });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: 'k' });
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
    ok(typeof spec.source === 'string' && spec.source.startsWith('http'), `${spec.id} must cite a source`);
  }
});

await test('free providers are exactly the ones with a permanent free tier permitting commercial use', async () => {
  // Groq and OpenRouter were removed on 2026-11-30: EVALORA runs Gemini as its
  // single supported AI provider. The stub exists only inside this suite.
  const free = providersMod.FREE_PROVIDERS.filter((id) => id !== STUB_ID).sort();
  eq(free, ['gemini', 'ollama']);
  for (const id of free) ok(providersMod.PROVIDERS[id].free, `${id} must be free`);
  ok(!free.includes('arena'), 'Arena bills per request and must not be classified free');
  ok(!free.includes('openai'), 'OpenAI has no permanent free tier');
});

await test('providerStatus reports configuration separately from activation', async () => {
  resetBreakers();
  const env = { [OPENAI_KEY]: 'sk' }; // paid, unapproved
  const status = providerStatus(env);
  const openai = status.providers.find((p) => p.id === 'openai');
  eq(openai.configured, true, 'a key is present');
  eq(openai.active, false, 'but it must not be active');
  eq(status.skippedPaid, ['openai']);
  eq(status.allowPaid, false);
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
    'generativelanguage.googleapis.com': () => geminiOk('should never be called'),
    'api.groq.com': () => openaiWireOk('second answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: true }), env);
  eq(f.calls.length, 0, 'no request may leave the process for student data');
  eq(r.ok, false);
  eq(r.failure.kind, 'privacy_blocked');
  ok(r.failure.message.includes('authorized'), 'the refusal names authorization, not training');
  ok(!/groq answer/.test(r.text), 'no provider text may be returned');
});

await test('non-student data still falls back to the second provider normally', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => json(503, { error: { message: 'unavailable' } }),
    'api.groq.com': () => openaiWireOk('fallback answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: false }), env);
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.text, 'fallback answer');
});

await test('with only a training provider, student data is refused and nothing is sent', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => geminiOk('leak') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: true }), { [GEMINI_KEY]: 'g' });
  eq(f.calls.length, 0, 'no request may leave the process');
  eq(r.ok, false);
  eq(r.failure.kind, 'privacy_blocked');
  ok(/Nothing was sent/i.test(r.failure.message), 'the refusal must say nothing was sent');
});

await test('synthetic data may use Gemini freely', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => geminiOk('{"ok":true}') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: false }), { [GEMINI_KEY]: 'g' });
  eq(r.ok, true);
  eq(r.provider, 'gemini');
});

await test('a named attestation authorizes that provider alone, and only when it does not train', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.groq.com': () => openaiWireOk('attested answer') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, containsStudentData: true }),
    { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q', AI_CORE_STUB2_STUDENT_DATA: '1' },
  );
  eq(r.ok, true);
  eq(r.provider, STUB_ID, 'the attested provider may answer');
  eq(f.calls.filter((c) => c.host === 'generativelanguage.googleapis.com').length, 0,
     'the attestation must not authorize the provider it does not name');
});

await test('an attestation cannot authorize a provider that trains on free-tier traffic', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'generativelanguage.googleapis.com': () => geminiOk('leak') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, containsStudentData: true }),
    { [GEMINI_KEY]: 'g', AI_CORE_GEMINI_STUDENT_DATA: '1' },
  );
  eq(f.calls.length, 0, 'no request may leave the process');
  eq(r.failure.kind, 'privacy_blocked');
});

await test('a value other than "1" authorizes nothing', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ 'api.groq.com': () => openaiWireOk('nope') });
  for (const value of ['0', 'true', 'yes', '', ' 1x']) {
    const r = await generateWithProviders(
      baseRequest({ fetchImpl: f, containsStudentData: true }),
      { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q', AI_CORE_GROQ_STUDENT_DATA: value },
    );
    eq(r.failure?.kind, 'privacy_blocked', `value ${JSON.stringify(value)} must not authorize Groq`);
  }
  eq(f.calls.length, 0);
});

await test('the flag fails closed: omitting it is treated as student data', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => geminiOk('leak'),
    'api.groq.com': () => openaiWireOk('ok'),
  });
  // Deliberately NOT via baseRequest: this asserts the behaviour when a caller
  // simply forgets the flag.
  const r = await generateWithProviders(
    { system: 'sys', user: 'usr', sleep: async () => {}, now: () => 1_000_000, fetchImpl: f },
    { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(f.calls.filter((c) => c.host === 'generativelanguage.googleapis.com').length, 0,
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

await test('the chain resolves gemini first, then the second provider', async () => {
  resetBreakers(); clearCache();
  const order = mgr.resolveOrder({ [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' }, {});
  eq(order.order.map((s) => s.id).slice(0, 2), ['gemini', STUB_ID]);
});

await test('gemini -> second provider: an eligible failure walks the chain', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('{"status":"CHAIN"}'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.fallback.from, 'gemini');
  eq(r.fallback.to, STUB_ID);
  eq(r.attempts.length, 2);
  eq(f.calls.filter((c) => c.host === SECOND_HOST).length, 1, 'the last provider is called once');
});

await test('a permanent error at the first hop stops the chain', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(401, { error: 'bad key' }),
    [SECOND_HOST]: () => openaiWireOk('no'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' },
  );
  eq(r.failure.kind, 'auth');
  eq(f.calls.length, 1, 'only the failing provider may be contacted');
});

await test('neither provider receives student data when neither is attested', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('should never be called'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, containsStudentData: true, retries: 0 }),
    { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' },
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

/* ── The JSON-mode precondition on OpenAI-compatible providers ─────── */

// Groq answers 400 — "'messages' must contain the word 'json'" — when
// `response_format: json_object` is sent without the word in the messages. The
// planner's prompt happens to contain it, so this never showed up in
// production; a caller with different wording would have failed on fallback and
// looked like an outage. The manager now satisfies the precondition itself.

await test('a OpenAI-compatible request always mentions JSON, whatever the prompt', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => openaiWireOk('{"ok":true}') });
  await generateWithProviders(
    { system: 'sys', user: 'no magic word here', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [STUB_KEY]: 'q' },
  );
  const body = f.calls[0].body;
  eq(body.response_format.type, 'json_object');
  const mentioned = body.messages.some((m) => /\bjson\b/i.test(String(m.content)));
  ok(mentioned, 'the messages must mention JSON or the provider rejects the request');
});

await test('a prompt that already mentions JSON is left byte-identical', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [SECOND_HOST]: () => openaiWireOk('{"ok":true}') });
  const system = 'Return JSON only: {"steps":[]}.';
  await generateWithProviders(
    { system, user: 'go', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [STUB_KEY]: 'q' },
  );
  eq(f.calls[0].body.messages[0].content, system, 'no instruction may be appended when it is not needed');
});

/* ── Fallback discipline ───────────────────────────────────────────── */

const bothKeys = () => ({ [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' });
const hostCalls = (f, host) => f.calls.filter((c) => c.host === host).length;

await test('a 503 on the primary falls back and records why', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'overloaded'),
    [SECOND_HOST]: () => openaiWireOk('secondary answer'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.ok, true);
  eq(r.provider, STUB_ID);
  eq(r.fallback.from, 'gemini');
  eq(r.fallback.to, STUB_ID);
  eq(r.fallback.reason, 'provider_error');
  ok(!/secondary answer/.test(r.fallback.message), 'the record must not carry provider output');
});

await test('a timeout falls back and is recorded as a timeout', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; },
    [SECOND_HOST]: () => openaiWireOk('after timeout'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, STUB_ID);
  eq(r.fallback.reason, 'timeout');
});

await test('a network failure falls back', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => { throw new TypeError('fetch failed'); },
    [SECOND_HOST]: () => openaiWireOk('after network error'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, STUB_ID);
});

await test('no fallback record when the primary answers', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [GEMINI_HOST]: () => geminiOk('primary') });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, 'gemini');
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
      [GEMINI_HOST]: () => json(status, body),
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
    [GEMINI_HOST]: () => json(429, { error: 'You exceeded your current quota: per day limit' }),
    [SECOND_HOST]: () => openaiWireOk('secondary'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), bothKeys());
  eq(r.provider, STUB_ID);
  eq(r.fallback.reason, 'quota_exhausted');
  eq(hostCalls(f, GEMINI_HOST), 1, 'a daily quota must not be retried');
});

await test('one request is never answered twice: the secondary is called once at most', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('once'),
  });
  await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(hostCalls(f, SECOND_HOST), 1);
});

await test('when both providers fail the result is a controlled failure, not a throw', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => json(502, 'bad gateway'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.ok, false);
  eq(r.text, '');
  eq(r.provider, null);
  // Gemini once, then every model id on the second provider (see above).
  eq(r.attempts.length, 1 + STUB_IDS.length);
  eq(r.attempts[0].provider, 'gemini');
  eq(r.attempts[1].provider, STUB_ID);
  ok(r.failure.message.length > 0);
});

await test('the fallback record never carries a key, a prompt or student text', async () => {
  resetBreakers(); clearCache();
  const SECRET = 'gsk_TESTONLY_do_not_log_1234567890';
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => openaiWireOk('answer'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, containsStudentData: false, user: 'STUDENT-NAME-AMINA' }),
    { [GEMINI_KEY]: 'g', [STUB_KEY]: SECRET },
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
    // Gemini is down so the request actually reaches the second provider.
    [GEMINI_HOST]: () => json(503, 'busy'),
    [SECOND_HOST]: () => json(429, 'temporarily rate-limited upstream'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [GEMINI_KEY]: 'g', [STUB_KEY]: 'q' },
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
  // With OpenRouter gone there is no free-only pricing rule to test, but the
  // property it protected still has to hold: a provider that bills is not
  // reachable by configuration alone, whatever model is named.
  const { order } = resolveOrder({ [OPENAI_KEY]: 'sk', AI_CORE_OPENAI_MODEL: 'gpt-expensive' });
  eq(order.map((sp) => sp.id), [], 'a paid key with no approval stays out of the order');
});

await test('modelsFor deduplicates and keeps the primary first', async () => {
  const all = modelsFor(stubProvider, {});
  eq(all[0], stubProvider.models.planner, 'primary first');
  eq(new Set(all).size, all.length, 'no duplicates');
});

console.log(`\n(privacy) ${count} provider-manager checks passed in total.`);
