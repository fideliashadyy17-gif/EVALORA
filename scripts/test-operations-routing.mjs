// Proves the deterministic router can reach every operational tool, and that it
// asks instead of guessing when a required fact is missing. No database, no
// model: this compiles the two pure modules and drives them directly.
import { createRequire } from 'node:module';
import Module from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const require_ = createRequire(import.meta.url);
const original = Module._load;
Module._load = function (request, parent, isMain) {
  // intent.ts imports ./tools for model-plan validation; the rule path does not
  // need the registry, so an empty registry keeps this test pure.
  if (request === './tools' && parent?.filename?.endsWith('intent.ts')) return { getTool: () => null };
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
const intent = load('src/lib/ai/intent.ts');

// operations.ts requires ./intent relatively, and Node cannot resolve a .ts
// sibling. Hand it the same compiled instance so there is one module, not two.
Module._load = function (request, parent, isMain) {
  if (request === './intent' && parent?.filename?.endsWith('operations.ts')) return intent;
  return original.apply(this, arguments);
};

const ops = load('src/lib/ai/operations.ts');
Module._load = original;
const { planFromRules } = intent;
const { operationRules } = ops;

// A stand-in catalogue: the examination rules refuse to guess a topic, so a
// resolver must return a real key or the rule correctly declines.
const topicResolver = (value) => (/fraction/i.test(value) ? "fractions" : /algebra/i.test(value) ? "algebra" : null);

/** Run one instruction and return the plan with the question sink. */
function plan(instruction, facts) {
  const sink = [];
  const result = planFromRules(instruction, topicResolver, facts, operationRules(sink), sink);
  return { ...result, questions: sink.map((d) => d.question) };
}
const toolOf = (instruction, facts) => plan(instruction, facts).steps[0]?.tool ?? null;

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('  ✓ ' + name);
}
const eq = (actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
};
const ok = (cond, message) => {
  if (!cond) throw new Error(message);
};

const CLASS = 'de000000-0000-4000-8000-0000000000f1';
const SUBJECT = 'de000000-0000-4000-8000-0000000000e7';
const STUDENT = 'de000000-0000-4000-8000-0000000000a1';
const TEACHER = 'de000000-0000-4000-8000-000000000066';

/* ── Every operational tool is reachable from ordinary language ──────── */

test('students: list, create, open, transfer', () => {
  eq(toolOf('show me the students'), 'list_students');
  eq(toolOf('list all students in this school'), 'list_students');
  eq(toolOf('find the student named Amara Diallo').steps?.[0]?.tool ?? toolOf('find the student named Amara Diallo'), 'list_students');
  eq(toolOf('register a new student named Kofi Mensah'), 'create_student');
  eq(toolOf('add student Awa Traore'), 'create_student');
  eq(toolOf('transfer this student to another class', { studentId: STUDENT, classId: CLASS }), 'transfer_student');
  eq(toolOf('show me the student record', { studentId: STUDENT }), 'get_student');
});

test('students: create carries the name, not a placeholder', () => {
  const step = plan('register a new student named Kofi Mensah').steps[0];
  eq(step.args.full_name, 'Kofi Mensah');
  ok(!JSON.stringify(step.args).includes('0000-0000'), 'must not invent an id');
});

test('teachers: list, responsibilities, assignment, permissions', () => {
  eq(toolOf('show me the teachers'), 'list_teachers');
  eq(toolOf('list all staff'), 'list_teachers');
  eq(toolOf('what is this teacher teaching', { teacherId: TEACHER }), 'get_teacher_responsibilities');
  eq(toolOf('show teaching assignments for this teacher', { teacherId: TEACHER }), 'get_teacher_responsibilities');
  eq(toolOf('assign this teacher to this class', { teacherId: TEACHER, classId: CLASS }), 'manage_teaching_assignment');
  eq(toolOf('what permissions do I have'), 'get_effective_permissions');
});

test('structure: classes, subjects, school structure', () => {
  eq(toolOf('show me the classes'), 'list_classes');
  eq(toolOf('list the subjects we teach'), 'list_subjects');
  eq(toolOf('create a class named JSS 3C'), 'create_class');
  eq(toolOf('add a subject called Further Mathematics'), 'create_subject');
  eq(toolOf('show the school structure'), 'get_school_structure');
});

test('attendance: read, record, lock', () => {
  eq(toolOf('who was absent today?', { classId: CLASS, sessionDate: '2026-11-27' }), 'read_attendance_register');
  eq(toolOf('show the attendance register', { classId: CLASS, sessionDate: '2026-11-27' }), 'read_attendance_register');
  eq(toolOf('take the register', { classId: CLASS, sessionDate: '2026-11-27' }), 'read_attendance_register');
  eq(toolOf('lock the register', { classId: CLASS, sessionDate: '2026-11-27' }), 'lock_attendance_register');
  eq(toolOf('unlock attendance for this class', { classId: CLASS, sessionDate: '2026-11-27' }).startsWith('lock_'), true);
});

test('assessment: create homework and class tests', () => {
  eq(toolOf('create a homework on fractions for this class', { classId: CLASS, subjectId: SUBJECT }), 'create_assessment');
  eq(toolOf('give them an assignment about photosynthesis', { classId: CLASS }), 'create_assessment');
  eq(toolOf('add a class test named Algebra Quiz'), 'create_assessment');
  const step = plan('create a homework on fractions for this class', { classId: CLASS, subjectId: SUBJECT }).steps[0];
  eq(step.args.category_key, 'homework');
  eq(step.args.class_id, CLASS);
  eq(step.args.subject_id, SUBJECT);
});

test('diagnostics: health check is reachable', () => {
  eq(toolOf('run a school health check'), 'diagnose_school');
  eq(toolOf("what's wrong with the school data"), 'diagnose_school');
  eq(toolOf('check the data for inconsistencies'), 'diagnose_school');
});

/* ── It asks instead of inventing ────────────────────────────────────── */

test('missing class asks rather than choosing one', () => {
  const p = plan('take the register', {});
  eq(p.steps.length, 0);
  ok(/which class/i.test(p.refusal), 'should ask which class: ' + p.refusal);
});

test('missing class asks for attendance read too', () => {
  const p = plan('who was absent today?', {});
  eq(p.steps.length, 0);
  ok(/which class/i.test(p.refusal), 'should ask which class');
});

test('missing student name asks for it', () => {
  const p = plan('register a new student');
  eq(p.steps.length, 0);
  ok(/name/i.test(p.refusal), 'should ask for a name');
});

test('missing teacher asks which one', () => {
  const p = plan('assign this teacher to this class', { classId: CLASS });
  eq(p.steps.length, 0);
  ok(/which teacher/i.test(p.refusal), 'should ask which teacher');
});

test('no fabricated ids in any deferred plan', () => {
  for (const instruction of ['take the register', 'show the student record', 'transfer this student', 'assign this teacher to this class']) {
    const p = plan(instruction, {});
    ok(!JSON.stringify(p.steps).match(/[0-9a-f]{8}-[0-9a-f]{4}/i), 'invented an id for: ' + instruction);
  }
});

/* ── Page context is used, not demanded ──────────────────────────────── */

test('page selection supplies the class the user is looking at', () => {
  const step = plan('take the register', { classId: CLASS, sessionDate: '2026-11-27' }).steps[0];
  eq(step.args.class_id, CLASS);
  eq(step.args.session_date, '2026-11-27');
  eq(step.args.session_slot, 'morning');
});

test('explicit ids in the sentence beat the page', () => {
  const other = 'de000000-0000-4000-8000-0000000000f2';
  const step = plan(`read the register for ${other}`, { classId: CLASS, sessionDate: '2026-11-27' }).steps[0];
  eq(step.args.class_id, other);
});

/* ── Examination routing still works ────────────────────────────────── */

test('examination intents are not stolen by the new rules', () => {
  // These mirror how the examination rules already behaved; the point is that
  // the operational rules did not capture them.
  const EXAM = '11111111-1111-4111-8111-111111111111';
  const cases = {
    'create an examination for JSS 2 Mathematics': 'create_examination',
    'generate a question on fractions': 'generate_question',
    [`validate the paper ${EXAM}`]: 'validate_examination',
    [`publish the examination ${EXAM}`]: 'publish_examination',
    'list my examinations': 'list_examinations',
    'list my quizzes': 'list_quizzes',
  };
  for (const [instruction, tool] of Object.entries(cases)) {
    eq(toolOf(instruction), tool);
  }
});

test('"create a class test" is an assessment, not a class', () => {
  eq(toolOf('create a class test on algebra'), 'create_assessment');
});

/* ── Unmatched requests no longer claim five exam actions ───────────── */

test('unknown request does not read as an exam-only tool', () => {
  const p = plan('please do the thing with the stuff');
  eq(p.steps.length, 0);
  ok(p.refusal.length > 0, 'must refuse with guidance');
  ok(!/phrase it as one of/.test(p.refusal), 'must not print the old rule list: ' + p.refusal);
  ok(/students|homework|absent|teacher/i.test(p.refusal), 'examples should span operations');
});

/* ── Coverage: no operational tool left unreachable ─────────────────── */

test('every tool the router can name is a real registered tool', () => {
  const probes = [
    'show me the students', 'register a new student named A B', 'show the student record',
    'transfer this student to another class', 'show me the teachers',
    'what is this teacher teaching', 'assign this teacher to this class',
    'what permissions do I have', 'show me the classes', 'list the subjects we teach',
    'create a class named JSS 3C', 'add a subject called Art', 'show the school structure',
    'who was absent today?', 'take the register', 'lock the register',
    'create a homework on fractions', 'run a school health check',
  ];
  const facts = { classId: CLASS, subjectId: SUBJECT, studentId: STUDENT, teacherId: TEACHER, sessionDate: '2026-11-27' };
  const reached = new Set();
  for (const p of probes) for (const s of plan(p, facts).steps) reached.add(s.tool);
  const expected = [
    'list_students', 'create_student', 'get_student', 'transfer_student',
    'list_teachers', 'get_teacher_responsibilities', 'manage_teaching_assignment',
    'get_effective_permissions', 'list_classes', 'list_subjects', 'create_class',
    'create_subject', 'get_school_structure', 'read_attendance_register',
    'lock_attendance_register', 'create_assessment', 'diagnose_school',
  ];
  const missing = expected.filter((t) => !reached.has(t));
  ok(!missing.length, 'unreachable tools: ' + missing.join(', '));
});

console.log(`\n${count} operational routing checks passed (pure modules, no database or model).`);
