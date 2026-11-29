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
const GROQ_KEY = 'AI_CORE_GROQ_API_KEY';
const OPENAI_KEY = 'AI_CORE_OPENAI_API_KEY';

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
const groqOk = (text) => json(200, { choices: [{ message: { content: text } }] });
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
const GROQ_HOST = 'api.groq.com';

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
  const env = { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q', AI_CORE_PROVIDER_PRIORITY: 'groq,gemini' };
  eq(resolveOrder(env).order.map((s) => s.id), ['groq', 'gemini']);
  eq(resolveOrder({ ...env, AI_CORE_PROVIDER_PRIORITY: 'gemini,groq' }).order.map((s) => s.id), ['gemini', 'groq']);
});

/* ── Fallback ──────────────────────────────────────────────────────── */

await test('gemini 429 (transient) falls back to groq and succeeds', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => json(429, { error: 'rate limited, try again' }),
    'api.groq.com': () => groqOk('groq answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), env);
  eq(r.ok, true);
  eq(r.provider, 'groq');
  eq(r.attempts.length, 2);
  eq(r.attempts[0].ok, false);
  eq(r.attempts[1].ok, true);
});

await test('a daily-quota 429 is terminal: no retry, straight to the next provider', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => json(429, { error: 'You exceeded your current quota: per day limit' }),
    'api.groq.com': () => groqOk('groq answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), env);
  eq(r.ok, true);
  eq(r.provider, 'groq');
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
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' });
  eq(r.ok, false);
  eq(r.text, '');
  eq(r.attempts.length, 2);
  ok(r.failure.message.length > 0, 'a failure must explain itself');
});

await test('a timeout is reported as a timeout and falls back', async () => {
  resetBreakers(); clearCache();
  const f = async (url) => {
    if (url.includes('googleapis')) {
      const e = new Error('aborted'); e.name = 'AbortError'; throw e;
    }
    return groqOk('groq answer');
  };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' });
  eq(r.ok, true);
  eq(r.provider, 'groq');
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
    'api.groq.com': () => groqOk('ok'),
  });
  await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' });
  const usage = recentUsage();
  eq(usage.length, 2);
  eq(usage[0].provider, 'gemini');
  eq(usage[0].ok, false);
  eq(usage[1].provider, 'groq');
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
    'api.groq.com': () => groqOk('groq answer'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), { [GEMINI_KEY]: 'bad', [GROQ_KEY]: 'q' });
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
  const free = providersMod.FREE_PROVIDERS.slice().sort();
  eq(free, ['gemini', 'groq', 'ollama', 'openrouter']);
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
  eq(providerKey({ [GROQ_KEY]: 'abc' }, 'groq'), 'abc');
  eq(providerKey({}, 'groq'), null);
  eq(providerKey({ [GROQ_KEY]: '   ' }, 'groq'), null, 'whitespace is not a key');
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
    'api.groq.com': () => groqOk('groq answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' };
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
    'api.groq.com': () => groqOk('fallback answer'),
  });
  const env = { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' };
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, containsStudentData: false }), env);
  eq(r.ok, true);
  eq(r.provider, 'groq');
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
  const f = fakeFetch({ 'api.groq.com': () => groqOk('attested answer') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, containsStudentData: true }),
    { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q', AI_CORE_GROQ_STUDENT_DATA: '1' },
  );
  eq(r.ok, true);
  eq(r.provider, 'groq', 'the attested provider may answer');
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
  const f = fakeFetch({ 'api.groq.com': () => groqOk('nope') });
  for (const value of ['0', 'true', 'yes', '', ' 1x']) {
    const r = await generateWithProviders(
      baseRequest({ fetchImpl: f, containsStudentData: true }),
      { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q', AI_CORE_GROQ_STUDENT_DATA: value },
    );
    eq(r.failure?.kind, 'privacy_blocked', `value ${JSON.stringify(value)} must not authorize Groq`);
  }
  eq(f.calls.length, 0);
});

await test('the flag fails closed: omitting it is treated as student data', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    'generativelanguage.googleapis.com': () => geminiOk('leak'),
    'api.groq.com': () => groqOk('ok'),
  });
  // Deliberately NOT via baseRequest: this asserts the behaviour when a caller
  // simply forgets the flag.
  const r = await generateWithProviders(
    { system: 'sys', user: 'usr', sleep: async () => {}, now: () => 1_000_000, fetchImpl: f },
    { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' },
  );
  eq(f.calls.filter((c) => c.host === 'generativelanguage.googleapis.com').length, 0,
     'an unspecified sensitivity must not default to permissive');
  // Nor may it default to the *other* provider: with no authorization on file,
  // "sensitive by default" means nothing leaves the process at all.
  eq(f.calls.length, 0, 'a forgotten flag must not route student data to any provider');
  eq(r.ok, false);
  eq(r.failure.kind, 'privacy_blocked');
});

/* ── The free-only rule (OpenRouter) ───────────────────────────────── */

const OPENROUTER_KEY = 'OPENROUTER_API_KEY';
const OPENROUTER_HOST = 'openrouter.ai';

const openrouterOk = (text) => json(200, { choices: [{ message: { content: text } }] });

await test('a free-only provider with a :free model is reachable', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [OPENROUTER_HOST]: () => openrouterOk('{"ok":true}') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or' },
  );
  eq(r.ok, true);
  eq(r.provider, 'openrouter');
  ok(/:free$/.test(f.calls[0].body.model), `model must be a free one, got ${f.calls[0].body.model}`);
});

await test('a paid model override DISABLES the provider rather than spending money', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [OPENROUTER_HOST]: () => openrouterOk('should never be called') });
  // A plausible mistake: someone drops the :free suffix to "get the better model".
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or', AI_CORE_OPENROUTER_MODEL: 'openai/gpt-oss-20b' },
  );
  eq(f.calls.length, 0, 'no request may be sent with a paid model');
  eq(r.ok, false);
});

await test('a free override is honoured', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [OPENROUTER_HOST]: () => openrouterOk('{"ok":true}') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or', AI_CORE_OPENROUTER_MODEL: 'google/gemma-4-31b-it:free' },
  );
  eq(r.ok, true);
  eq(f.calls[0].body.model, 'google/gemma-4-31b-it:free');
});

await test('the free-only rule never constrains a provider that does not set it', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [GROQ_HOST]: () => groqOk('ok') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [GROQ_KEY]: 'q', AI_CORE_GROQ_MODEL: 'openai/gpt-oss-120b' },
  );
  eq(r.ok, true, 'Groq has a permanent free tier and needs no :free suffix');
});

await test('three providers resolve in the intended order', async () => {
  resetBreakers(); clearCache();
  const order = mgr.resolveOrder({ [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q', [OPENROUTER_KEY]: 'o' }, {});
  eq(order.order.map((s) => s.id).slice(0, 3), ['gemini', 'groq', 'openrouter']);
});

await test('gemini -> groq -> openrouter: two eligible failures walk the whole chain', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [GROQ_HOST]: () => json(502, 'bad gateway'),
    [OPENROUTER_HOST]: () => openrouterOk('{"status":"CHAIN"}'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q', [OPENROUTER_KEY]: 'o' },
  );
  eq(r.ok, true);
  eq(r.provider, 'openrouter');
  eq(r.fallback.from, 'gemini');
  eq(r.fallback.to, 'openrouter');
  eq(r.attempts.length, 3);
  eq(f.calls.filter((c) => c.host === OPENROUTER_HOST).length, 1, 'the last provider is called once');
});

await test('a permanent error at the first hop stops the chain', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(401, { error: 'bad key' }),
    [GROQ_HOST]: () => groqOk('no'),
    [OPENROUTER_HOST]: () => openrouterOk('no'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q', [OPENROUTER_KEY]: 'o' },
  );
  eq(r.failure.kind, 'auth');
  eq(f.calls.length, 1, 'only the failing provider may be contacted');
});

await test('OpenRouter never receives student data, even as the last resort', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [GROQ_HOST]: () => json(502, 'bad gateway'),
    [OPENROUTER_HOST]: () => openrouterOk('should never be called'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, containsStudentData: true, retries: 0 }),
    { [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q', [OPENROUTER_KEY]: 'o' },
  );
  eq(f.calls.length, 0, 'a privacy refusal must not be laundered into a third provider');
  eq(r.failure.kind, 'privacy_blocked');
});

await test('an OpenRouter key never appears in a failure message', async () => {
  resetBreakers(); clearCache();
  // Built from parts on purpose. Written as a literal, this fixture is itself a
  // `sk-or-v1-...` string in the repository and GitHub's push protection blocks
  // the branch — it cannot tell a fake key from a live one, and it should not
  // have to. The redaction code under test sees the same value either way.
  const SECRET = 'sk-or-v1-' + 'a'.repeat(64);
  const f = fakeFetch({ [OPENROUTER_HOST]: () => json(500, `upstream blew up using ${SECRET}`) });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: SECRET },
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
  const f = fakeFetch({ [GROQ_HOST]: () => groqOk('{"ok":true}') });
  await generateWithProviders(
    { system: 'sys', user: 'no magic word here', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [GROQ_KEY]: 'q' },
  );
  const body = f.calls[0].body;
  eq(body.response_format.type, 'json_object');
  const mentioned = body.messages.some((m) => /\bjson\b/i.test(String(m.content)));
  ok(mentioned, 'the messages must mention JSON or the provider rejects the request');
});

await test('a prompt that already mentions JSON is left byte-identical', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [GROQ_HOST]: () => groqOk('{"ok":true}') });
  const system = 'Return JSON only: {"steps":[]}.';
  await generateWithProviders(
    { system, user: 'go', sleep: async () => {}, now: () => 1_000_000, containsStudentData: false, fetchImpl: f, retries: 0 },
    { [GROQ_KEY]: 'q' },
  );
  eq(f.calls[0].body.messages[0].content, system, 'no instruction may be appended when it is not needed');
});

/* ── Fallback discipline ───────────────────────────────────────────── */

const bothKeys = () => ({ [GEMINI_KEY]: 'g', [GROQ_KEY]: 'q' });
const hostCalls = (f, host) => f.calls.filter((c) => c.host === host).length;

await test('a 503 on the primary falls back and records why', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'overloaded'),
    [GROQ_HOST]: () => groqOk('secondary answer'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.ok, true);
  eq(r.provider, 'groq');
  eq(r.fallback.from, 'gemini');
  eq(r.fallback.to, 'groq');
  eq(r.fallback.reason, 'provider_error');
  ok(!/secondary answer/.test(r.fallback.message), 'the record must not carry provider output');
});

await test('a timeout falls back and is recorded as a timeout', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; },
    [GROQ_HOST]: () => groqOk('after timeout'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, 'groq');
  eq(r.fallback.reason, 'timeout');
});

await test('a network failure falls back', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => { throw new TypeError('fetch failed'); },
    [GROQ_HOST]: () => groqOk('after network error'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.provider, 'groq');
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
      [GROQ_HOST]: () => groqOk('should not be reached'),
    });
    const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), bothKeys());
    eq(hostCalls(f, GROQ_HOST), 0, `HTTP ${status} must not trigger fallback`);
    eq(r.ok, false);
    eq(r.failure.kind, kind);
    eq(r.provider, null);
  }
});

await test('a quota-exhausted primary still falls back: the request itself is valid', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(429, { error: 'You exceeded your current quota: per day limit' }),
    [GROQ_HOST]: () => groqOk('secondary'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 2 }), bothKeys());
  eq(r.provider, 'groq');
  eq(r.fallback.reason, 'quota_exhausted');
  eq(hostCalls(f, GEMINI_HOST), 1, 'a daily quota must not be retried');
});

await test('one request is never answered twice: the secondary is called once at most', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [GROQ_HOST]: () => groqOk('once'),
  });
  await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(hostCalls(f, GROQ_HOST), 1);
});

await test('when both providers fail the result is a controlled failure, not a throw', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [GROQ_HOST]: () => json(502, 'bad gateway'),
  });
  const r = await generateWithProviders(baseRequest({ fetchImpl: f, retries: 0 }), bothKeys());
  eq(r.ok, false);
  eq(r.text, '');
  eq(r.provider, null);
  eq(r.attempts.length, 2);
  eq(r.attempts[0].provider, 'gemini');
  eq(r.attempts[1].provider, 'groq');
  ok(r.failure.message.length > 0);
});

await test('the fallback record never carries a key, a prompt or student text', async () => {
  resetBreakers(); clearCache();
  const SECRET = 'gsk_TESTONLY_do_not_log_1234567890';
  const f = fakeFetch({
    [GEMINI_HOST]: () => json(503, 'busy'),
    [GROQ_HOST]: () => groqOk('answer'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, containsStudentData: false, user: 'STUDENT-NAME-AMINA' }),
    { [GEMINI_KEY]: 'g', [GROQ_KEY]: SECRET },
  );
  const serialized = JSON.stringify(r.fallback) + JSON.stringify(r.attempts);
  ok(!serialized.includes(SECRET), 'no key material');
  ok(!serialized.includes('STUDENT-NAME-AMINA'), 'no prompt content');
  ok(!serialized.includes('AI_CORE_'), 'no configuration names');
});

/* ── Model-averse: a busy free pool is not a broken provider ─────────── *
 *
 * Two production builds failed on the same sentence:
 *
 *   google/gemma-4-31b-it:free is temporarily rate-limited upstream.
 *   Please retry shortly.
 *
 * Capacity on a free model is pooled per model, so that says nothing about the
 * credential — and the third provider in the chain must not be reported broken
 * because one free pool is full. These tests use synthetic fetches only.
 */

const OPENROUTER_IDS = [providersMod.PROVIDERS.openrouter.models.planner, ...(providersMod.PROVIDERS.openrouter.fallbackModels ?? [])];

await test('a busy free model is retried on another free model on the same provider', async () => {
  resetBreakers(); clearCache();
  let n = 0;
  const f = fakeFetch({
    [OPENROUTER_HOST]: () => (n++ === 0 ? json(429, 'temporarily rate-limited upstream') : openrouterOk('{"ok":true}')),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or' },
  );
  eq(r.ok, true, 'the second model answered');
  eq(r.provider, 'openrouter', 'still OpenRouter, not a different vendor');
  eq(f.calls.length, 2, 'exactly two calls: the busy model, then the next');
  eq(f.calls[0].body.model, OPENROUTER_IDS[0], 'first tried the primary');
  eq(f.calls[1].body.model, OPENROUTER_IDS[1], 'then the first fallback');
});

await test('the model that answered is the one reported', async () => {
  resetBreakers(); clearCache();
  let n = 0;
  const f = fakeFetch({
    [OPENROUTER_HOST]: () => (n++ === 0 ? json(429, 'temporarily rate-limited upstream') : openrouterOk('{"ok":true}')),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or' },
  );
  eq(r.model, OPENROUTER_IDS[1], `reported model must be the one that answered, got ${r.model}`);
});

await test('walking the model list counts as ONE provider failure, not one per model', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [OPENROUTER_HOST]: () => json(429, 'temporarily rate-limited upstream') });
  await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or' },
  );
  // Every free pool being busy does mean "this provider cannot serve right now",
  // so it is fair for it to count toward the breaker and stop the next request
  // from paying the same latency. What must not happen is counting once per
  // model id: three busy pools would then trip a breaker that needs three
  // separate episodes, which would be a different and much lower threshold.
  const state = breakerFor('openrouter');
  eq(state.failures, 1, 'one request, one failure');
  eq(state.openedAt, null, 'one failure is below the threshold');
  eq(f.calls.length, OPENROUTER_IDS.length, 'every model was given a fair chance');
});

await test('every free model being busy tries each one once, then stops', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({
    // Gemini is down so the request actually reaches the third provider.
    [GEMINI_HOST]: () => json(503, 'busy'),
    [OPENROUTER_HOST]: () => json(429, 'temporarily rate-limited upstream'),
  });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0 }),
    { [GEMINI_KEY]: 'g', [OPENROUTER_KEY]: 'or' },
  );
  eq(r.ok, false, 'no provider could answer');
  const orCalls = f.calls.filter((c) => c.host === OPENROUTER_HOST);
  eq(orCalls.length, OPENROUTER_IDS.length, 'each free model tried once, no repeats');
  eq(orCalls.map((c) => c.body.model), OPENROUTER_IDS, 'tried in order, and only free ids');
});

await test('a missing model does NOT walk the model list', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [OPENROUTER_HOST]: () => json(404, 'This model is unavailable') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or' },
  );
  eq(r.ok, false);
  eq(r.failure.kind, 'model_missing');
  eq(f.calls.length, 1, 'a wrong id is terminal — other ids would only hide it');
});

await test('an auth failure does NOT walk the model list', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [OPENROUTER_HOST]: () => json(401, 'invalid api key') });
  const r = await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or' },
  );
  eq(r.failure.kind, 'auth');
  eq(f.calls.length, 1, 'one attempt, no model rotation');
});

await test('an env override replaces the whole model list', async () => {
  resetBreakers(); clearCache();
  const f = fakeFetch({ [OPENROUTER_HOST]: () => openrouterOk('{"ok":true}') });
  await generateWithProviders(
    baseRequest({ fetchImpl: f, retries: 0, only: ['openrouter'] }),
    { [OPENROUTER_KEY]: 'or', AI_CORE_OPENROUTER_MODEL: 'google/gemma-4-26b-a4b-it:free' },
  );
  eq(f.calls.length, 1, 'the operator pinned one model; the fallbacks are not appended');
  eq(f.calls[0].body.model, 'google/gemma-4-26b-a4b-it:free');
});

await test('a paid model override removes the provider from the order', async () => {
  // The dangerous shape: a free primary with a paid fallback would spend money
  // exactly when the free pool is busy, which is when nobody is watching.
  const { order } = resolveOrder({ [OPENROUTER_KEY]: 'o', AI_CORE_OPENROUTER_MODEL: 'openai/gpt-oss-20b' });
  eq(order.map((sp) => sp.id), [], 'a paid override removes the provider from the order');
});

await test('a paid GENERATOR override also removes it — the order filter is not planner-only', async () => {
  // Found by this test: freeOnlyModelsSatisfied defaulted to the planner model,
  // so a paid id on the other purpose kept the provider in the order and only
  // failed once a generator request arrived.
  const { order } = resolveOrder({ [OPENROUTER_KEY]: 'o', AI_CORE_OPENROUTER_MODEL: 'openai/gpt-oss-20b' });
  eq(order.map((sp) => sp.id), []);
  eq(freeOnlyModelsSatisfied(providersMod.PROVIDERS.openrouter, { AI_CORE_OPENROUTER_MODEL: 'x/y' }, 'generator'), false);
  eq(freeOnlyModelsSatisfied(providersMod.PROVIDERS.openrouter, {}, 'generator'), true);
});

await test('every configured OpenRouter model is a :free one', async () => {
  const all = modelsFor(providersMod.PROVIDERS.openrouter, {});
  eq(all.length >= 2, true, 'more than one model so a busy pool is survivable');
  for (const id of all) ok(/:free$/.test(id), `${id} must be :free`);
  eq(freeOnlyModelsSatisfied(providersMod.PROVIDERS.openrouter, {}), true);
});

await test('modelsFor deduplicates and keeps the primary first', async () => {
  const all = modelsFor(providersMod.PROVIDERS.openrouter, {});
  eq(all[0], providersMod.PROVIDERS.openrouter.models.planner, 'primary first');
  eq(new Set(all).size, all.length, 'no duplicates');
});

console.log(`\n(privacy) ${count} provider-manager checks passed in total.`);
