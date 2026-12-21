// The multi-agent layer: role selection, tool narrowing, and the guarantee that
// a specialist cannot acquire authority it was not given.
import { createRequire } from 'node:module';
import Module from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const original = Module._load;
Module._load = function (request) {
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

// roles.ts imports ./providers for a type only; stub nothing else.
const providersMod = load('src/lib/ai/providers.ts');
Module._load = function (request, parent) {
  if (request === '../providers') return providersMod;
  return original.apply(this, arguments);
};
const roles = load('src/lib/ai/agents/roles.ts');
// The orchestrator needs the real tool registry, which pulls service modules.
Module._load = function (request) {
  if (request === 'server-only' || request === 'next/cache' || request === 'next/headers') return {};
  if (request.startsWith('@/lib/')) return {}; // registry is only read for names here
  return original.apply(this, arguments);
};
const toolsSrc = readFileSync('src/lib/ai/tools.ts', 'utf8');
const orchestrator = (() => {
  // Point the orchestrator's getTool at a stub built from the real source, so
  // this suite tests the classifier rather than re-importing the world.
  const start = toolsSrc.indexOf('export const TOOLS: ToolDefinition[] = [');
  const names = [...toolsSrc.slice(start).matchAll(/^    name: "([a-z_]+)",$/gm)].map((m) => m[1]);
  const risks = {};
  const blocks = toolsSrc.slice(start).split(/\n  \{\n/);
  for (const name of names) {
    const block = blocks.find((b) => b.includes(`name: "${name}"`)) ?? '';
    const helper = /risk: (\w+)\(/.exec(block)?.[1] ?? 'ordinary';
    const writes = helper === 'ordinaryWrite' || helper === 'sensitive';
    const isSensitive = helper === 'sensitive';
    risks[name] = { writes, risk: isSensitive ? 'sensitive' : 'ordinary', mayRequireApproval: isSensitive };
  }
  const resolved = path.resolve('src/lib/ai/agents/orchestrator.ts');
  const m = new Module(resolved);
  m.filename = resolved;
  m.paths = Module._nodeModulePaths(path.dirname(resolved));
  const origLoad = Module._load;
  Module._load = function (request, parent) {
    if (request === '../tools') return { getTool: (n) => (risks[n] ? { name: n, risk: risks[n] } : null) };
    if (request === './roles') return roles;
    if (request === '../intent') return {};
    return origLoad.apply(this, arguments);
  };
  m._compile(
    ts.transpileModule(readFileSync(resolved, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    resolved,
  );
  Module._load = origLoad;
  return m.exports;
})();
Module._load = original;

const { AGENT_ROLES, AGENT_ROLE_LIST, SHARED_CONTRACT, providerMayReceive } = roles;
const { selectRole, classifyProposal, roleToolFilter, roleMayWrite, rolePrompt, describeProposalKind } = orchestrator;

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('  ✓ ' + name);
}
const eq = (a, b, m) => {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error((m ? m + ': ' : '') + `expected ${B}, got ${A}`);
};
const ok = (c, m) => { if (!c) throw new Error(m); };

/* ── The eight specified roles exist ───────────────────────────────── */

test('all eight mission roles exist, plus the general assistant', () => {
  const ids = AGENT_ROLE_LIST.map((r) => r.id).sort();
  eq(ids, ['academic', 'assessment', 'assistant', 'diagnostic', 'examination', 'language', 'mathematics', 'operations', 'science']);
});

test('each role declares a prompt, a purpose and a write policy', () => {
  for (const role of AGENT_ROLE_LIST) {
    ok(role.label.length > 0, `${role.id} needs a label`);
    ok(role.guidance.length > 20, `${role.id} needs real guidance`);
    ok(role.purpose === 'planner' || role.purpose === 'generator', `${role.id} purpose invalid`);
    ok(typeof role.mayWrite === 'boolean', `${role.id} must declare mayWrite`);
  }
});

test('the shared contract forbids invented ids and false success claims', () => {
  ok(/never invent a record identifier/i.test(SHARED_CONTRACT), 'must forbid invented ids');
  ok(/never claim an action succeeded/i.test(SHARED_CONTRACT), 'must forbid false success');
});

/* ── Role selection ────────────────────────────────────────────────── */

test('subject words select the right specialist', () => {
  eq(selectRole('generate 10 algebra questions on linear equations').role, 'mathematics');
  eq(selectRole('make a physics paper on circuits').role, 'science');
  eq(selectRole('create a French comprehension test').role, 'language');
});

test('examination and assessment are distinguished', () => {
  eq(selectRole('create an examination for JSS 2').role, 'examination');
  eq(selectRole('set a homework on fractions').role, 'assessment');
});

test('operational and diagnostic requests go to their own agents', () => {
  eq(selectRole('enrol this student into JSS 2B').role, 'operations');
  eq(selectRole('run a school health check').role, 'diagnostic');
  eq(selectRole("what's wrong with the data").role, 'diagnostic');
});

test('an unmatched request falls back to the general assistant', () => {
  const sel = selectRole('hello there');
  eq(sel.role, 'assistant');
  eq(sel.confidence, 0);
});

test('an explicit role choice always wins', () => {
  eq(selectRole('create a physics paper', 'mathematics').role, 'mathematics');
});

test('selection is deterministic: the same sentence always picks the same role', () => {
  const sentence = 'create a mathematics test on fractions';
  const first = selectRole(sentence).role;
  for (let i = 0; i < 5; i++) eq(selectRole(sentence).role, first);
});

test('every selection explains itself', () => {
  for (const s of ['algebra', 'physics', 'french', 'homework', 'attendance', 'diagnose', 'hello']) {
    ok(selectRole(s).reason.length > 10, `${s} must produce a reason`);
  }
});

/* ── Tool narrowing never grants authority ─────────────────────────── */

test('the general assistant imposes no tool restriction', () => {
  eq(roleToolFilter('assistant'), null);
});

test('read-only roles are flagged as such', () => {
  eq(roleMayWrite('academic'), false);
  eq(roleMayWrite('diagnostic'), false);
  eq(roleMayWrite('operations'), true);
});

test('no role lists a tool that does not exist in the registry', () => {
  const start = toolsSrc.indexOf('export const TOOLS: ToolDefinition[] = [');
  const real = new Set([...toolsSrc.slice(start).matchAll(/^    name: "([a-z_]+)",$/gm)].map((m) => m[1]));
  // 75 since cycles 5–8 added operations the roles can reference (certificate
  // eligibility/preparation, competition rankings, marking/attendance reads, …);
  // the pin exists so a registry change is a conscious edit, not silent drift.
  eq(real.size, 75, 'registry must still hold 75 organization tools');
  const missing = [];
  for (const role of AGENT_ROLE_LIST) {
    for (const tool of role.tools) if (!real.has(tool)) missing.push(`${role.id}:${tool}`);
  }
  eq(missing, [], 'roles must reference real tools only');
});

test('a read-only role lists no writing tool', () => {
  const start = toolsSrc.indexOf('export const TOOLS: ToolDefinition[] = [');
  const blocks = toolsSrc.slice(start).split(/\n  \{\n/);
  const writes = new Set();
  for (const b of blocks) {
    const name = /name: "([a-z_]+)"/.exec(b)?.[1];
    const helper = /risk: (\w+)\(/.exec(b)?.[1];
    if (name && (helper === 'ordinaryWrite' || helper === 'sensitive')) writes.add(name);
  }
  for (const role of AGENT_ROLE_LIST.filter((r) => !r.mayWrite)) {
    const bad = role.tools.filter((t) => writes.has(t));
    eq(bad, [], `${role.id} is read-only but lists writers`);
  }
});

test('the role prompt states its restrictions', () => {
  const p = rolePrompt('academic');
  ok(/read-only/i.test(p), 'a read-only role must say so in its prompt');
  ok(/Academic Assistant/.test(p), 'the prompt must name the specialist');
});

/* ── Proposal classification ───────────────────────────────────────── */

test('an empty plan is a recommendation, not an action', () => {
  eq(classifyProposal([]).kind, 'recommendation');
  ok(/nothing was changed/i.test(describeProposalKind('recommendation', [])), 'must say nothing changed');
});

test('read-only steps classify as a read', () => {
  const c = classifyProposal([{ tool: 'list_students', args: {}, why: '' }]);
  eq(c.kind, 'read');
  eq(c.writes, []);
  ok(/nothing is changed/i.test(describeProposalKind('read', ['list_students'])));
});

test('an ordinary write classifies as a write', () => {
  // create_student is a *sensitive* tool in the registry (it needs recorded
  // approval), so this must use a genuinely ordinary write instead.
  // create_examination is an ordinaryWrite in the registry.
  const c = classifyProposal([{ tool: 'create_examination', args: {}, why: '' }]);
  eq(c.kind, 'write');
});

test('a registry-sensitive write is classified as needing confirmation', () => {
  const c = classifyProposal([{ tool: 'create_student', args: {}, why: '' }]);
  eq(c.kind, 'write_confirm');
  ok(c.sensitive.includes('create_student'));
});

test('a sensitive tool classifies as needing confirmation', () => {
  // record_assessment_scores is `sensitive(...)` in the registry: writing grades
  // is the case the confirmation path exists for.
  const c = classifyProposal([{ tool: 'record_assessment_scores', args: {}, why: '' }]);
  eq(c.kind, 'write_confirm');
  ok(c.sensitive.includes('record_assessment_scores'));
  ok(/confirmation/i.test(describeProposalKind('write_confirm', c.sensitive)));
});

test('a mixed plan is dominated by its most sensitive step', () => {
  const c = classifyProposal([
    { tool: 'list_students', args: {}, why: '' },
    { tool: 'record_assessment_scores', args: {}, why: '' },
  ]);
  eq(c.kind, 'write_confirm');
});

/* ── Data protection ───────────────────────────────────────────────── */

test('student data may not go to a provider that trains on free-tier traffic', () => {
  eq(providerMayReceive({ free: true, trainsOnFreeTier: true, studentDataAuthorized: true }, { containsStudentData: true }), false);
});

test('student data may not go to a provider that is not authorized to receive it, even if it does not train', () => {
  // This case is the regression that mattered: "does not train" was being read
  // as "is authorized", so adding Groq silently opened a path for student data
  // to a second vendor with no DPA on file and no zero-retention setting.
  eq(providerMayReceive({ free: true, trainsOnFreeTier: false, studentDataAuthorized: false }, { containsStudentData: true }), false);
  eq(providerMayReceive({ free: true, trainsOnFreeTier: false, studentDataAuthorized: true }, { containsStudentData: true }), true);
});

test('the shipped registry authorizes no external provider for student data', () => {
  for (const spec of Object.values(providersMod.PROVIDERS)) {
    eq(spec.studentDataAuthorized, false, `${spec.id} must not be pre-authorized for student data`);
  }
});

test('non-student data may go anywhere on the free tier', () => {
  eq(providerMayReceive({ free: true, trainsOnFreeTier: true, studentDataAuthorized: false }, { containsStudentData: false }), true);
});

test('Arena is recorded as not training on traffic, but still needs an attestation for student data', () => {
  eq(providersMod.PROVIDERS.arena.trainsOnFreeTier, false);
  eq(providersMod.PROVIDERS.arena.studentDataAuthorized, false,
     'no training reservation is not authorization: a student-data attestation is still required');
});

test('Arena AI is the only AI provider EVALORA ships, and it is not free', () => {
  eq(Object.keys(providersMod.PROVIDERS), ['arena']);
  eq(providersMod.FREE_PROVIDERS, [], 'Arena bills per request; EVALORA ships no free-tier provider');
  eq(providersMod.PROVIDERS.arena.approved, true, 'it is the approved, deliberately integrated provider');
});

console.log(`\n${count} multi-agent checks passed (no network, no credential).`);
