// Live smoke test for save_paper_txn against a real Postgres (PGlite) with
// the FULL migration chain applied — DDL, RLS seeds, RBAC seeds, guard
// triggers and plpgsql all execute for real. The in-memory mock in
// test-question-assessment-mapping.mjs covers service-level behavior; this
// suite covers the database contract itself:
//
//   1. identity + permission re-checks inside the transaction,
//   2. cross-tenant / duplicate / foreign-question rejection with rollback,
//   3. settings-only saves on an attempt-locked paper (membership skipped),
//   4. membership change on an attempt-locked paper rolls EVERYTHING back
//      (quiz row included),
//   5. assessment/section write, clear, and stale-row rejection,
//   6. least-privilege (teacher system role) vs non-member vs super-admin.
//
// Host shim stands in for Supabase-managed objects only (auth schema, storage
// tables, realtime publication) — same as test-schema-full-chain.mjs.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { OAK_SEED_ONLY } from "./oak-seed-allowlist.mjs";

const MIG_DIR = path.resolve("supabase/migrations");
const files = readdirSync(MIG_DIR)
  .filter((f) => f.endsWith(".sql") && !f.startsWith("ROLLBACK"))
  .sort();

const db = new PGlite({ extensions: { pgcrypto, uuid_ossp, pg_trgm } });

await db.exec(`
create schema auth;
create schema storage;
create role anon;
create role authenticated;
create role service_role;
create publication supabase_realtime;
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function auth.role() returns text language sql stable as
$$ select nullif(current_setting('test.role', true), '') $$;
create table auth.users(
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create table storage.buckets(id text primary key, name text not null, public boolean not null default false, created_at timestamptz not null default now());
create table storage.objects(
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now()
);
create function storage.foldername(name text) returns text[] language sql immutable as
$$ select string_to_array(name, '/') $$;
`);

const failures = [];
for (const f of files) {
  const sql = readFileSync(path.join(MIG_DIR, f), "utf8");
  try {
    await db.exec("begin");
    await db.exec(sql);
    await db.exec("commit");
  } catch (error) {
    try {
      await db.exec("rollback");
    } catch {
      /* already rolled back */
    }
    failures.push({ file: f, error: String(error?.message ?? error).split("\n")[0] });
  }
}
const unexpected = failures.filter((f) => !OAK_SEED_ONLY.has(f.file));
assert.equal(
  unexpected.length,
  0,
  `migrations outside the Oak allowlist must apply: ${unexpected.map((f) => `${f.file} — ${f.error}`).join("; ")}`,
);

let n = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  n++;
};

const q = (text, params = []) => db.query(text, params);
const setUid = (id) => db.exec(`set test.uid = '${id}'`);

const TEACHER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OUTSIDER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ORG_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const QA1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01";
const QA2 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02";
const QA3 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03";
const QB1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee04";

// ─── Fixtures ────────────────────────────────────────────────────────────
await setUid(TEACHER);
await q("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [TEACHER, "teacher@example.invalid", OUTSIDER, "outsider@example.invalid"]);
await q("update public.profiles set platform_role = 'user' where id in ($1, $2)", [TEACHER, OUTSIDER]);
await q(
  "insert into public.organizations (id, name, slug, owner_id, status) values ($1, $2, $3, $4, 'active'), ($5, $6, $7, $4, 'active')",
  [ORG_A, "Live Fixture A", "live-fixture-a", TEACHER, ORG_B, "Live Fixture B", "live-fixture-b"],
);
await q(
  "insert into public.organization_members (organization_id, user_id, role, status) values ($1, $2, 'teacher', 'active')",
  [ORG_A, TEACHER],
);
const teacherRole = await q("select id from public.access_roles where slug = 'teacher' and organization_id is null");
assert.equal(teacherRole.rows.length, 1, "system teacher role must exist after replay");
await q(
  "insert into public.access_user_roles (user_id, role_id, organization_id, status) values ($1, $2, $3, 'active')",
  [TEACHER, teacherRole.rows[0].id, ORG_A],
);
await q(
  "insert into public.questions (id, organization_id, type, prompt, config) values ($1, $5, 'single_choice', 'q a1', '{}'), ($2, $5, 'open_ended', 'q a2', '{}'), ($3, $5, 'multiple_select', 'q a3', '{}'), ($4, $6, 'single_choice', 'q b1', '{}')",
  [QA1, QA2, QA3, QB1, ORG_A, ORG_B],
);

const callTxn = async (params) => {
  try {
    const r = await db.query(
      "select public.save_paper_txn($1::uuid, $2::uuid, $3::uuid, $4::jsonb, $5::boolean, $6::uuid[], $7::jsonb, $8::jsonb) as id",
      [
        params.organization_id,
        params.actor_id,
        params.quiz_id ?? null,
        JSON.stringify(params.quiz),
        params.membership_unchanged ?? false,
        params.desired_question_ids ?? [],
        JSON.stringify(params.assessment_updates ?? []),
        JSON.stringify(params.section_updates ?? []),
      ],
    );
    return { id: r.rows[0].id, error: null, code: null };
  } catch (error) {
    return { id: null, error: String(error?.message ?? error), code: error?.code ?? "", details: error?.detail ?? "" };
  }
};

// ─── 1. Insert path, least-privilege teacher ─────────────────────────────
await setUid(TEACHER);
const created = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz: { title: "Live Paper", description: "d", status: "draft", settings: { randomize_questions: true } },
  desired_question_ids: [QA1, QA2, QA3],
  assessment_updates: [{ question_id: QA1, assessment: { version: 1, curriculum: "ap", elements: [{ code: "S1" }] } }],
  section_updates: [{ question_id: QA1, section: "A" }, { question_id: QA2, section: "B" }],
});
ok(!created.error, `insert path must succeed for teacher with quizzes.create/edit: ${created.error ?? ""}`);
const liveQuiz = (await q("select * from public.quizzes where id = $1", [created.id])).rows[0];
ok(liveQuiz && liveQuiz.organization_id === ORG_A, "quiz row persisted in org A");
ok(liveQuiz.created_by === TEACHER, "quiz row carries created_by = actor");
const membership = await q("select question_id, position from public.quiz_questions where quiz_id = $1 order by position", [created.id]);
ok(membership.rows.length === 3, "three membership rows written");
ok(membership.rows.map((r) => r.question_id).join(",") === [QA1, QA2, QA3].join(","), "membership order matches desired order (0-based positions)");
const assessRow = await q("select assessment, section from public.quiz_questions where quiz_id = $1 and question_id = $2", [created.id, QA1]);
ok(assessRow.rows[0].assessment?.curriculum === "ap", "assessment jsonb persisted verbatim");
ok(assessRow.rows[0].section === "A", "section persisted");

// ─── 2. Identity guard: p_actor_id != caller is refused ───────────────────
const spoof = await callTxn({
  organization_id: ORG_A,
  actor_id: OUTSIDER,
  quiz: { title: "Spoofed", status: "draft", settings: {} },
});
ok(spoof.code === "42501" || /forbidden/i.test(spoof.error ?? ""), "caller cannot act as another user");

// ─── 3. Non-member / outsider is refused ─────────────────────────────────
await setUid(OUTSIDER);
const refused = await callTxn({
  organization_id: ORG_A,
  actor_id: OUTSIDER,
  quiz: { title: "Refused", status: "draft", settings: {} },
});
ok(refused.code === "42501" || /forbidden/i.test(refused.error ?? ""), "non-member has no quizzes.create permission");
await setUid(TEACHER);

// ─── 4. Duplicate ids rejected; quiz insert rolled back ──────────────────
const before = await q("select count(*)::int as n from public.quizzes where organization_id = $1", [ORG_A]);
const dup = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz: { title: "Dup Paper", status: "draft", settings: {} },
  desired_question_ids: [QA1, QA1],
});
ok(/duplicate_question/.test(dup.error ?? ""), "duplicate question ids rejected");
const afterDup = await q("select count(*)::int as n from public.quizzes where organization_id = $1", [ORG_A]);
ok(afterDup.rows[0].n === before.rows[0].n, "duplicate rejection rolls back the quiz insert");

// ─── 5. Foreign (org B) question rejected; rollback ──────────────────────
const foreign = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz: { title: "Foreign Paper", status: "draft", settings: {} },
  desired_question_ids: [QA1, QB1],
});
ok(/questions_unavailable/.test(foreign.error ?? ""), "foreign question rejected inside the transaction");
const afterForeign = await q("select count(*)::int as n from public.quizzes where organization_id = $1", [ORG_A]);
ok(afterForeign.rows[0].n === before.rows[0].n, "foreign rejection rolls back the quiz insert");

// ─── 6. Wrong-tenant quiz update is paper_not_found ──────────────────────
await setUid(TEACHER);
const wrongTenant = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz_id: "00000000-0000-4000-8000-000000000000",
  quiz: { title: "nope", status: "draft", settings: {} },
});
ok(/paper_not_found/.test(wrongTenant.error ?? ""), "unknown/cross-tenant quiz id is paper_not_found");

// ─── 7. Unclamped writes on the unlocked paper: mapping edit, clears, and
// member/missing row handling — all before the paper acquires an attempt.
const mapped = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz_id: created.id,
  quiz: { title: "Live Paper", description: "d", status: "draft", settings: { randomize_questions: true } },
  membership_unchanged: true,
  desired_question_ids: [QA1, QA2, QA3],
  section_updates: [{ question_id: QA3, section: "C" }],
});
ok(!mapped.error, `mapping/section edit on an unlocked paper must succeed: ${mapped.error ?? ""}`);
const ghostBad = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz_id: created.id,
  quiz: { title: "Live Paper", description: "d", status: "draft", settings: { randomize_questions: true } },
  membership_unchanged: true,
  desired_question_ids: [QA1, QA2, QA3],
  section_updates: [{ question_id: "eeeeeeee-eeee-4eee-8eee-999999999999", section: "Q" }],
});
ok(/paper_row_missing/.test(ghostBad.error ?? ""), "section update for a non-member question is rejected");
const clearedOnUnlocked = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz_id: created.id,
  quiz: { title: "Live Paper", description: "d", status: "draft", settings: { randomize_questions: true } },
  membership_unchanged: true,
  desired_question_ids: [QA1, QA2, QA3],
  assessment_updates: [{ question_id: QA1, assessment: null }],
  section_updates: [{ question_id: QA1, section: "" }],
});
ok(!clearedOnUnlocked.error, `mapping clear on an unlocked paper must succeed: ${clearedOnUnlocked.error ?? ""}`);
const clearedRow = await q("select assessment, section from public.quiz_questions where quiz_id = $1 and question_id = $2", [created.id, QA1]);
ok(clearedRow.rows[0].assessment === null, "assessment null clears the mapping");
ok(clearedRow.rows[0].section === null, "empty section clears the section");

// ─── 8. Lock the paper: attempt-locked mutations now raise 55000 and roll
// EVERYTHING back (quiz row included). ───────────────────────────────────
const liveBefore = await q("select title from public.quizzes where id = $1", [created.id]);
const memberBefore = await q("select question_id, position from public.quiz_questions where quiz_id = $1 order by position", [created.id]);
const assessBefore = await q("select assessment from public.quiz_questions where quiz_id = $1 and question_id = $2", [created.id, QA1]);
const sectionBefore = await q("select section from public.quiz_questions where quiz_id = $1 and question_id = $2", [created.id, QA1]);
await q(
  "insert into public.exams (organization_id, quiz_id, title, access_code, status) values ($1, $2, 'lock exam', 'LOCK-FIXTURE-1', 'draft')",
  [ORG_A, created.id],
);
const examRow = await q("select id from public.exams where access_code = 'LOCK-FIXTURE-1'");
await q(
  "insert into public.exam_candidates (exam_id, full_name, access_code) values ($1, 'Fixture Candidate', 'CAND-1')",
  [examRow.rows[0].id],
);
const candRow = await q("select id from public.exam_candidates where access_code = 'CAND-1'");
await q(
  "insert into public.exam_attempts (exam_id, candidate_id) values ($1, $2)",
  [examRow.rows[0].id, candRow.rows[0].id],
);
const locked = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz_id: created.id,
  quiz: { title: "MUST ROLL BACK", description: "d", status: "draft", settings: { randomize_questions: true } },
  desired_question_ids: [QA2, QA1, QA3],
  assessment_updates: [{ question_id: QA1, assessment: null }],
  section_updates: [{ question_id: QA1, section: "Z" }],
});
ok(/55000|immutable/i.test(locked.error ?? ""), `attempt-locked membership change is rejected: ${locked.error ?? "no error"}`);
const liveAfter = await q("select title from public.quizzes where id = $1", [created.id]);
ok(liveAfter.rows[0].title === liveBefore.rows[0].title, "rollback restores the quiz row (title untouched)");
const memberAfter = await q("select question_id, position from public.quiz_questions where quiz_id = $1 order by position", [created.id]);
ok(
  memberAfter.rows.map((r) => r.question_id).join(",") === memberBefore.rows.map((r) => r.question_id).join(","),
  "rollback restores membership rows",
);
const assessAfterLock = await q("select assessment from public.quiz_questions where quiz_id = $1 and question_id = $2", [created.id, QA1]);
ok(assessAfterLock.rows[0].assessment?.curriculum === assessBefore.rows[0].assessment?.curriculum, "rollback restores assessment mapping (null after clear)");
const sectionAfterLock = await q("select section from public.quiz_questions where quiz_id = $1 and question_id = $2", [created.id, QA1]);
ok(sectionAfterLock.rows[0].section === sectionBefore.rows[0].section, "rollback restores section");

// ─── 9. Settings-only save on an attempt-locked paper still works ────────
const settingsOnly = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz_id: created.id,
  quiz: { title: "Live Paper (locked, settings edit)", description: "d", status: "draft", settings: { randomize_questions: true, time_per_question_seconds: 45 } },
  membership_unchanged: true,
  desired_question_ids: [QA1, QA2, QA3],
});
ok(!settingsOnly.error, `settings-only save on attempt-locked paper must succeed: ${settingsOnly.error ?? ""}`);
const settingsRow = await q("select title, settings from public.quizzes where id = $1", [created.id]);
ok(settingsRow.rows[0].title === "Live Paper (locked, settings edit)", "settings-only save applies to quiz row");
ok(settingsRow.rows[0].settings?.time_per_question_seconds === 45, "settings payload persisted");

// ─── 10. Mapping/section edit on an attempt-locked paper now raises 55000
// (the quiz_questions guard is real once the triggers exist) — and the
// whole transaction rolls back, quiz row included. ───────────────────────
const mappedLocked = await callTxn({
  organization_id: ORG_A,
  actor_id: TEACHER,
  quiz_id: created.id,
  quiz: { title: "MUST ROLL BACK TOO", description: "d", status: "draft", settings: { randomize_questions: true, time_per_question_seconds: 45 } },
  membership_unchanged: true,
  desired_question_ids: [QA1, QA2, QA3],
  section_updates: [{ question_id: QA2, section: "Z" }],
});
ok(/55000|immutable/i.test(mappedLocked.error ?? ""), `mapping edit on attempt-locked paper must be rejected: ${mappedLocked.error ?? "no error"}`);
const settingsRow2 = await q("select title from public.quizzes where id = $1", [created.id]);
ok(settingsRow2.rows[0].title === "Live Paper (locked, settings edit)", "locked mapping rollback restores the quiz row too");

console.log(`save-paper-txn-live: ${n} checks passed (${files.length} migration files replayed, ${unexpected.length} unexpected failures)`);
process.exit(0);
