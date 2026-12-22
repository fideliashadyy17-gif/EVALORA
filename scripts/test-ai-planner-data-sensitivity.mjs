// Every planner entry point declares whether its prompt carries student data.
//
// The provider manager treats an undeclared request as carrying student data
// (`containsStudentData ?? true`) and then refuses every provider an operator
// has not attested for it (AI_CORE_<PROVIDER>_STUDENT_DATA=1). That default is
// right — but an entry point that simply forgot the flag lost the model
// entirely. The Super Admin console (runSaaSAssistant) and the platform AI
// Agent task runner never declared it, so Arena AI was refused for EVERY
// request and the deterministic router answered instead: observed live in run
// 50339598233, zero model calls from /admin/ai. Round 2's end-to-end harness
// built its own SaaS deps with the flag set, which is why it never noticed.
//
// This suite pins:
//   1. an explicit declaration at every planner call site in src/app;
//   2. the literal `false` in both SaaS console entry points, and the page
//      context (not a blanket `false`) in the organization assistant;
//   3. the facts that make `false` true for the console: the transcript keeps
//      a tool's summary and never its rows, and the one platform tool that
//      reads personal data (list_platform_users) keeps names and emails out of
//      its summary — they stay in the console UI, never in a model prompt.
// The provider manager's own privacy rule is covered by
// test-ai-provider-manager.mjs (privacy_blocked for true, sent for false).
import Module from 'node:module';
import path from 'node:path';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import ts from 'typescript';

let count = 0;
async function test(name, fn) {
  await fn();
  count++;
  console.log('  ✓ ' + name);
}
const ok = (c, m) => {
  if (!c) throw new Error(m);
};

// ---------------------------------------------------------------------------
// 1–2. Call sites (AST, so formatting and comments cannot fool it).
// ---------------------------------------------------------------------------
// Entry point → index of its deps argument.
const ENTRY = new Map([
  ['runConversationTurn', 2],
  ['runInstruction', 1],
  ['planInstruction', 1],
]);

function sourceFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

const sites = [];
for (const file of sourceFiles('src/app')) {
  const src = readFileSync(file, 'utf8');
  if (![...ENTRY.keys()].some((name) => src.includes(`${name}(`))) continue;
  const sf = ts.createSourceFile(
    file,
    src,
    ts.ScriptTarget.ES2022,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = ts.isIdentifier(node.expression)
        ? node.expression.text
        : ts.isPropertyAccessExpression(node.expression)
          ? node.expression.name.text
          : null;
      if (callee && ENTRY.has(callee)) {
        const deps = node.arguments[ENTRY.get(callee)];
        const literal = Boolean(deps && ts.isObjectLiteralExpression(deps));
        const named = (key) =>
          literal ? deps.properties.find((p) => p.name && p.name.getText(sf) === key) : undefined;
        const flag = named('containsStudentData');
        const context = named('context');
        sites.push({
          where: `${file}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`,
          file,
          callee,
          literal,
          declared: Boolean(flag),
          value: flag ? (ts.isPropertyAssignment(flag) ? flag.initializer.getText(sf) : '(shorthand)') : null,
          saas: Boolean(context && context.getText(sf).includes('SaaS Super Admin console')),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

console.log('Planner data sensitivity: every entry point declares containsStudentData');

await test('the scan finds the three planner entry points in src/app (never passes vacuously)', () => {
  const at = (suffix) => sites.filter((s) => s.file.split(path.sep).join('/').endsWith(suffix)).length;
  ok(at('src/app/dashboard/ai/actions.ts') === 2, `dashboard/ai/actions.ts: expected 2 calls, found ${at('src/app/dashboard/ai/actions.ts')}`);
  ok(at('src/app/admin/ai/agents/actions.ts') === 1, `admin/ai/agents/actions.ts: expected 1 call, found ${at('src/app/admin/ai/agents/actions.ts')}`);
});

await test('every planner call in src/app passes its deps inline and declares containsStudentData', () => {
  const missing = sites.filter((s) => !s.literal || !s.declared).map((s) => `${s.callee} at ${s.where}`);
  ok(
    !missing.length,
    `undeclared (the provider manager would assume student data and refuse Arena AI): ${missing.join('; ')}`,
  );
});

await test('both SaaS console entry points declare containsStudentData: false', () => {
  const saas = sites.filter((s) => s.saas);
  ok(saas.length === 2, `expected the console assistant and the AI Agent task runner, found ${saas.length}`);
  for (const s of saas) ok(s.value === 'false', `${s.where} declares ${s.value}, expected the literal false`);
});

await test('the organization assistant declares it from its page context, not a blanket false', () => {
  const org = sites.filter((s) => !s.saas);
  ok(org.length === 1, `expected one organization entry point, found ${org.length}`);
  ok(
    org[0].value === 'pageContext?.containsStudentData',
    `${org[0].where} declares ${org[0].value}: a page can resolve a student's record, so the page context decides`,
  );
});

// ---------------------------------------------------------------------------
// 3. Why `false` is true for the console — run the real code.
// ---------------------------------------------------------------------------
const original = Module._load;
function load(file, stubs = {}) {
  const resolved = path.resolve(file);
  const m = new Module(resolved);
  m.filename = resolved;
  m.paths = Module._nodeModulePaths(path.dirname(resolved));
  Module._load = function (request) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
    return original.apply(this, arguments);
  };
  try {
    m._compile(
      ts.transpileModule(readFileSync(resolved, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText,
      resolved,
    );
  } finally {
    Module._load = original;
  }
  return m.exports;
}

const platformIdentity = load('src/lib/ai/platformIdentity.ts');
const conversation = load('src/lib/ai/conversation.ts', { './platformIdentity': platformIdentity });
const types = load('src/lib/ai/types.ts');
const { SAAS_HANDLERS } = load('src/lib/ai/saasTools.ts', { './types': types });
// composeTranscriptReply is pure; the planner is only needed to run a turn.
const { composeTranscriptReply } = load('src/lib/ai/conversationRunner.ts', {
  './planner': {
    runInstruction: () => {
      throw new Error('not used by composeTranscriptReply');
    },
  },
  './conversation': conversation,
});

// Accounts as the profiles table returns them: personal data.
const ROWS = [
  { id: 'u1', full_name: 'Nadège Kpossou', email: 'nadege.kpossou@eleves.example', platform_role: 'user', status: 'active', created_at: '2026-12-10T09:00:00Z' },
  { id: 'u2', full_name: 'Rodrigue Agbo', email: 'rodrigue.agbo@eleves.example', platform_role: 'user', status: 'active', created_at: '2026-12-09T09:00:00Z' },
  { id: 'u3', full_name: 'Awa Mensah', email: 'awa.mensah@evalora.example', platform_role: 'super_admin', status: 'active', created_at: '2026-12-01T09:00:00Z' },
];
const PERSONAL = ROWS.flatMap((r) => [r.full_name, r.email]);

// The smallest PostgREST-shaped client listPlatformUsers needs.
function fakeAdmin(rows) {
  return {
    from(table) {
      if (table !== 'profiles') throw new Error(`unexpected table ${table}`);
      let head = false;
      const builder = {
        select(_columns, options) {
          head = Boolean(options && options.head);
          return builder;
        },
        order: () => builder,
        limit: () => builder,
        gte: () => builder,
        then(resolve, reject) {
          return Promise.resolve(
            head ? { data: null, count: rows.length, error: null } : { data: rows, count: rows.length, error: null },
          ).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

const runtime = {
  admin: fakeAdmin(ROWS),
  actor: { kind: 'human', userId: 'u3', userEmail: 'awa.mensah@evalora.example', isPlatformSuperAdmin: true },
  scope: { surface: 'native', organizationId: 'platform-org', context: 'saas', requestId: '00000000-0000-4000-8000-000000000000' },
};
const users = await SAAS_HANDLERS.list_platform_users(runtime, { limit: 20 });

await test('list_platform_users returns the accounts to the console UI (the rows are real)', () => {
  ok(users.ok === true, `the tool failed: ${users.summary}`);
  const shown = JSON.stringify([users.data, users.preview]);
  for (const value of PERSONAL) ok(shown.includes(value), `the console should show ${value}`);
});

await test('…but keeps every name and email out of its summary', () => {
  ok(/3 account\(s\)/.test(users.summary), `unexpected summary: ${users.summary}`);
  for (const value of PERSONAL) ok(!users.summary.includes(value), `the summary leaks ${value}: ${users.summary}`);
});

const run = {
  plan: { steps: [{ tool: 'list_platform_users', args: { limit: 20 } }], strategy: 'model' },
  outcomes: [{ tool: 'list_platform_users', ok: true, summary: users.summary, data: users.data, preview: users.preview }],
};
const transcriptReply = composeTranscriptReply(run);

await test("the transcript keeps the tool's summary, never its rows", () => {
  ok(transcriptReply === users.summary, `expected the summary, got: ${transcriptReply}`);
  for (const value of PERSONAL) ok(!transcriptReply.includes(value), `the transcript leaks ${value}`);
});

await test('the conversation block the model reads on the next turn carries no account row', () => {
  const block = conversation.renderConversationBlock([
    { role: 'user', text: 'Liste les comptes inscrits sur la plateforme.' },
    { role: 'assistant', text: transcriptReply },
  ]);
  ok(block.includes(users.summary), 'the summary should be in the block');
  for (const value of PERSONAL) ok(!block.includes(value), `the next prompt would carry ${value}`);
});

console.log(`\n${count} planner data-sensitivity checks passed (no network, no credential).`);
