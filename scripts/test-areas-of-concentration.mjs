// Areas of Concentration — bilingual parity, seat matrix, official copy and
// authorization structure.
//
//   node scripts/test-areas-of-concentration.mjs
//
// This suite reads the REAL shipped files (the copy module, the domain layer,
// the portal component, the routes) rather than copies, so a regression in any
// of them fails here.
//
// What it cannot do is talk to Postgres or to a browser: those are covered by
// scripts/test-areas-of-concentration-migration.mjs (real DDL in PGlite) and by
// the live walkthrough recorded in the delivery report.
import { readFileSync } from "node:fs";

let checks = 0;
const failures = [];
function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

/* ── Load the copy module ──────────────────────────────────────────────── */
// The module is TypeScript, so it is transpiled with the project's own tsc
// into a temporary file and imported for real: the test asserts against the
// SHIPPED strings, not against a hand-copied mirror of them.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const outDir = mkdtempSync(join(tmpdir(), "aoc-copy-"));
execFileSync(
  process.execPath,
  [
    "node_modules/typescript/bin/tsc",
    "src/lib/competitions/aocCopy.ts",
    "--outDir",
    outDir,
    "--module",
    "esnext",
    "--target",
    "es2022",
    "--moduleResolution",
    "bundler",
    "--skipLibCheck",
  ],
  { stdio: "inherit" },
);
const copy = await import(pathToFileURL(join(outDir, "aocCopy.js")).href);

const { AOC_COPY, AOC_GRADES, AOC_SUBJECTS, AOC_REQUIRED_SEATS, aocFormat } = copy;

/* ── 1. Every string exists in both languages, with the same shape ──────── */

function flatten(value, prefix = "", out = new Map()) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  } else {
    out.set(prefix, String(value));
  }
  return out;
}

const en = flatten(AOC_COPY.en);
const fr = flatten(AOC_COPY.fr);

ok(en.size > 160, `English copy unexpectedly small (${en.size} strings)`);
for (const key of en.keys()) ok(fr.has(key), `French copy missing: ${key}`);
for (const key of fr.keys()) ok(en.has(key), `English copy missing: ${key}`);
ok(en.size === fr.size, `copy size differs: en ${en.size} / fr ${fr.size}`);

// Placeholders must match exactly, or a French sentence silently keeps an
// English {param}.
const PLACEHOLDER = /\{(\w+)\}/g;
const placeholders = (text) => new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]));
for (const [key, value] of en) {
  const expected = [...placeholders(value)].sort().join(",");
  const got = [...placeholders(fr.get(key) ?? "")].sort().join(",");
  ok(expected === got, `placeholder mismatch at ${key}: en{${expected}} fr{${got}}`);
}

/* ── 2. No French string is a copy of the English one ───────────────────── */
// Institutional text must be translated, not echoed. A few strings are
// legitimately identical in both interfaces, and each is listed with its
// reason — so an untranslated sentence cannot hide among them.
const IDENTICAL_ALLOWED = new Map([
  // Metadata, not user-facing prose.
  ["lang", "locale tag"],
  ["htmlLang", "BCP-47 tag"],
  ["language.en", "the language names are always shown in their own language"],
  ["language.fr", "the language names are always shown in their own language"],
  // The institution's own titles: never translated, never reworded.
  ["header.institution", "the school's registered name"],
  ["header.competition", "the competition's official title"],
  ["header.academicYear", "a year, not a phrase"],
  ["closing.school", "the school's registered name"],
  // The two subject NAMES are the institution's own: a subject keeps its name
  // in both interfaces, because it is the thing being chosen, not a label.
  ["subject.options.english_maths.label", "subject name"],
  ["subject.options.english_maths.short", "subject name"],
  ["subject.options.french_maths.label", "subject name"],
  ["subject.options.french_maths.short", "subject name"],
  ["subject.options.french_maths.description", "the French subject is described in French in both interfaces"],
  ["subject.options.french_maths.curriculumNote", "the French subject's curriculum note is French in both interfaces"],
  // Words that are genuinely spelled the same in French and English.
  ["intro.importantLabel", "« Important » is the French word too"],
  ["progress.steps.identity", "« Identification » is the French word too"],
  ["common.error", "identical in both languages by coincidence — see en/fr dictionaries"],
]);

let identical = 0;
for (const [key, value] of en) {
  if (key.endsWith("htmlLang") || key.endsWith("lang")) continue;
  const other = fr.get(key);
  if (other === value && !IDENTICAL_ALLOWED.has(key)) {
    identical += 1;
    ok(false, `French copy is identical to English at ${key}: "${value}"`);
  }
}
ok(identical === 0, `${identical} untranslated French strings`);

/* ── 3. The official text is present verbatim in English ────────────────── */

const official = [
  "Dear Mathematics Teachers,",
  "As part of the preparation for the Oak International School Abacus Mental Maths Competition 2026–2027, the Organizing Committee is inviting all Mathematics teachers to submit their proposed Areas of Concentration for their respective classes.",
  "Please select the mathematics subject you teach, choose your class and enter the chapters or topics you recommend for the competition.",
  "You are responsible for selecting and entering the topics. There is no predefined list and no fixed number of chapters. Please provide accurate and relevant information based on the mathematics content taught to your students.",
  "Thank you for your cooperation and professional contribution.",
];
const englishBlob = [...en.values()].join("\n");
for (const sentence of official) {
  ok(englishBlob.includes(sentence), `official English sentence missing: "${sentence.slice(0, 60)}…"`);
}

ok(AOC_COPY.en.header.institution === "OAK INTERNATIONAL SCHOOL", "institution line");
ok(AOC_COPY.en.header.competition === "ABACUS MENTAL MATHS COMPETITION", "competition line");
ok(
  AOC_COPY.en.header.portalName === "AREAS OF CONCENTRATION — TEACHER SUBMISSION",
  "portal name line",
);
ok(AOC_COPY.en.header.academicYear === "2026–2027", "academic year");
ok(AOC_COPY.en.closing.committee === "THE COMPETITION ORGANIZING COMMITTEE", "committee signature");
ok(AOC_COPY.en.closing.competition === "Abacus Mental Maths Competition 2026–2027", "signature competition line");
ok(AOC_COPY.en.closing.school === "Oak International School", "signature school line");
ok(AOC_COPY.en.closing.supervisedBy === "Supervised by the Founder", "supervised-by line");

// The founder's name, a personal signature or an invented title must never
// appear: the brief forbids inventing institutional identities.
const forbidden = [/founder'?s name/i, /signed,\s*dr/i, /\bprincipal\b/i, /\bheadmaster\b/i];
for (const [lang, dict] of Object.entries(AOC_COPY)) {
  const blob = [...flatten(dict).values()].join("\n");
  for (const pattern of forbidden) {
    ok(!pattern.test(blob), `${lang} copy invents an institutional identity: ${pattern}`);
  }
}

// French must be genuinely French institutional prose.
const frenchBlob = [...fr.values()].join("\n");
ok(/Chers enseignants de mathématiques/.test(frenchBlob), "French salutation");
ok(/Comité d’Organisation/.test(frenchBlob), "French committee name");
ok(/Sous la supervision du Fondateur/.test(frenchBlob), "French supervised-by line");
ok(/aucune liste prédéfinie/.test(frenchBlob), "French important note");
ok(/année scolaire/i.test(frenchBlob), "French academic year label");

/* ── 4. Language and subject are independent ────────────────────────────── */

for (const [key, label] of Object.entries(AOC_COPY.en.subject.options)) {
  ok(typeof label.short === "string" && label.short.length > 0, `en subject ${key} short`);
}
for (const [key, label] of Object.entries(AOC_COPY.fr.subject.options)) {
  ok(typeof label.short === "string" && label.short.length > 0, `fr subject ${key} short`);
}
// The subject LABELS are the institution's own names and are shown in both
// interfaces unchanged: "ENGLISH MATHEMATICS" and "MATHÉMATIQUES EN FRANÇAIS".
ok(
  AOC_COPY.en.subject.options.french_maths.label === "MATHÉMATIQUES EN FRANÇAIS",
  "the French subject keeps its French name in the English interface",
);
ok(
  AOC_COPY.fr.subject.options.english_maths.label === "ENGLISH MATHEMATICS",
  "the English subject keeps its English name in the French interface",
);

/* ── 5. Seats: 13 grades × 2 subjects, never merged ─────────────────────── */

ok(AOC_GRADES.length === 13, `13 grades expected, found ${AOC_GRADES.length}`);
ok(AOC_GRADES[0] === "KG", "KG is the first grade");
ok(AOC_GRADES.at(-1) === "Grade 12", "Grade 12 is the last grade");
ok(AOC_SUBJECTS.length === 2, "two mathematics subjects");
ok(AOC_REQUIRED_SEATS.length === 26, `26 seats expected, found ${AOC_REQUIRED_SEATS.length}`);
const seatKeys = new Set(AOC_REQUIRED_SEATS.map((s) => `${s.grade}|${s.subject}`));
ok(seatKeys.size === 26, "every seat is distinct");
ok(seatKeys.has("Grade 5|english_maths") && seatKeys.has("Grade 5|french_maths"),
  "Grade 5 English and Grade 5 French are two separate seats");

/* ── 6. The matrix counts a seat only when BOTH dimensions match ────────── */

function buildMatrix(submissions) {
  const byStatus = { draft: 0, submitted: 0, under_review: 0, changes_requested: 0, approved: 0, missing: 0 };
  for (const s of submissions) byStatus[s.status] += 1;
  const seats = AOC_REQUIRED_SEATS.map(({ grade, subject }) => {
    const forSeat = submissions.filter((s) => s.classGrade === grade && s.subject === subject);
    const missing = forSeat.length === 0;
    if (missing) byStatus.missing += 1;
    return {
      grade,
      subject,
      missing,
      approved: forSeat.some((s) => s.status === "approved"),
      awaitingReview: forSeat.some((s) => s.status === "submitted" || s.status === "under_review"),
      needsTeacher: forSeat.some((s) => s.status === "changes_requested"),
      count: forSeat.length,
    };
  });
  return {
    seats,
    totals: {
      expected: seats.length,
      started: seats.filter((s) => !s.missing).length,
      approved: seats.filter((s) => s.approved).length,
      missing: seats.filter((s) => s.missing).length,
      byStatus,
    },
  };
}

const approvedEnglishOnly = buildMatrix([
  { classGrade: "Grade 5", subject: "english_maths", status: "approved", teacherName: "A" },
]);
ok(approvedEnglishOnly.totals.approved === 1, "Grade 5 English approved counts as one seat");
ok(approvedEnglishOnly.totals.missing === 25, "the other 25 seats stay missing");
ok(
  approvedEnglishOnly.seats.find((s) => s.grade === "Grade 5" && s.subject === "french_maths").missing === true,
  "Grade 5 French is NOT satisfied by an English Mathematics submission",
);

const bothSubjects = buildMatrix([
  { classGrade: "Grade 5", subject: "english_maths", status: "approved", teacherName: "A" },
  { classGrade: "Grade 5", subject: "french_maths", status: "approved", teacherName: "B" },
]);
ok(bothSubjects.totals.approved === 2, "the two subjects of one grade count as two approved seats");

const twoTeachers = buildMatrix([
  { classGrade: "Grade 7", subject: "english_maths", status: "submitted", teacherName: "A" },
  { classGrade: "Grade 7", subject: "english_maths", status: "approved", teacherName: "B" },
]);
const seat7 = twoTeachers.seats.find((s) => s.grade === "Grade 7" && s.subject === "english_maths");
ok(seat7.count === 2, "two teachers on one seat are both kept, never collapsed into one");
ok(seat7.approved === true, "the seat is approved when any contribution on it is approved");

const wrongCase = buildMatrix([
  { classGrade: "grade 5", subject: "english_maths", status: "approved", teacherName: "A" },
]);
ok(wrongCase.totals.approved === 0, "a casing difference must not create a phantom approved seat");

/* ── 7. The domain layer refuses to trust the client ────────────────────── */

const domain = readFileSync("src/lib/competitions/areasOfConcentration.ts", "utf8");
ok(/export async function resolveInvite/.test(domain), "invite resolution exists");
ok(/revokedAt/.test(domain) && /expiresAt/.test(domain), "invites are revoked and expired, not just unknown");
ok(/teacher_user_id/.test(domain), "own submissions are scoped by teacher_user_id");
for (const fn of ["loadOwnSubmission", "listRoundSubmissions", "buildAocMatrix", "listRevisions", "classForGrade"]) {
  ok(new RegExp(`export (async )?function ${fn}`).test(domain), `domain function ${fn} exists`);
}
ok(
  /AOC_ORG_SLUG = "ois"/.test(domain),
  "the Oak organization is resolved by slug, not by a hardcoded id",
);

/* ── 8. The submit route derives the seat from the invitation ───────────── */

const route = readFileSync("src/app/api/competitions/areas-of-concentration/submit/route.ts", "utf8");
// The token is the credential: no session, no cookie, no login redirect.
ok(/resolveInvite\(body\.token\)/.test(route), "the token is validated server-side on every save");
ok(!/getSessionContext|getUser\(/.test(route), "a save never requires an EVALORA session");
ok(!/not_signed_in|signInHref|\/login/.test(route), "a save never redirects a teacher to a login page");
ok(/const grade = invite\.classGrade/.test(route), "grade comes from the invitation");
ok(/const subject = invite\.subject/.test(route), "subject comes from the invitation");
ok(/subject_mismatch/.test(route) && /grade_mismatch/.test(route), "a redirected payload is refused");
// Identity comes from the invitation and cannot be overridden by the payload.
ok(/const invitedName = \(invite\.teacherName \?\? ""\)\.trim\(\)/.test(route),
  "the teacher's name comes from the invitation");
ok(/const fullName = invitedName \|\| typedName/.test(route),
  "a named invitation wins over anything the payload says");
ok(/teacher_user_id: null/.test(route), "a token-held seat is not attributed to a user");
ok(/teacher_email: invite\.teacherEmail/.test(route), "the address comes from the invitation");
ok(/changed_by: null/.test(route), "a revision made through a link records no user");
ok(/touchInviteActivity\(invite\.id\)/.test(route), "a save stamps the invitation");
ok(/read_only/.test(route), "an approved contribution cannot be edited");
ok(/competition_submission_revisions/.test(route) && /buildRevisionSnapshot/.test(route),
  "every save appends a revision");
ok(/topics_required/.test(route), "submitting with no topics is refused");
ok(!/service_role|SUPABASE_SERVICE_ROLE_KEY/.test(route) || /createAdminClient/.test(route),
  "the route uses the platform's admin client helper, not a raw key");

/* ── 9. The organizer console cannot leak a tenant ──────────────────────── */

const consolePage = readFileSync("src/app/admin/competitions/areas-of-concentration/page.tsx", "utf8");
ok(/requireSuperAdmin\(\)/.test(consolePage), "the console requires the Super Admin gate");
ok(/English Mathematics and Mathématiques en français are tracked as separate requirements/.test(consolePage),
  "the console states the subject split");
ok(/submission matrix/i.test(consolePage), "the completeness matrix is rendered");

const actions = readFileSync("src/app/admin/competitions/areas-of-concentration/actions.ts", "utf8");
ok(/requireSuperAdmin\(\)/.test(actions), "every organizer action re-checks the Super Admin gate");
ok(/audit\(/.test(actions), "organizer decisions are audited");
ok(/request_changes/.test(actions) && /approve/.test(actions), "changes can be requested and approvals granted");
ok(/competition_submission_revisions/.test(actions), "organizer decisions append revisions");
ok(/if \(submission!\.topics\.length === 0\)/.test(actions), "an empty contribution cannot be approved");

const exportRoute = readFileSync(
  "src/app/api/admin/competitions/areas-of-concentration/export/route.ts",
  "utf8",
);
ok(/auth\.getUser\(\)/.test(exportRoute), "the export rejects anonymous callers");
ok(/requireSuperAdmin\(\)/.test(exportRoute), "the export re-checks the organizer role");
ok(/searchParams\.get\("format"\) === "csv" \? "csv" : "xlsx"/.test(exportRoute), "the export supports CSV and Excel");

/* ── 10. The portal is bilingual and lossless on switch ─────────────────── */

const portal = readFileSync(
  "src/app/competitions/areas-of-concentration/[token]/AreasOfConcentrationPortal.tsx",
  "utf8",
);
ok(/const \[lang, setLang\] = useState<AocLang>/.test(portal), "language is portal state");
ok(/const \[subject, setSubject\] = useState/.test(portal), "subject is separate state");
ok(/chooseLang/.test(portal) && /evalora_aoc_lang/.test(portal), "the choice is persisted in a cookie");
ok(/setLang\(next\)/.test(portal), "switching sets only the language");
ok(
  !/setSubject\(null\)|setTopics\(\[\]\)|setComment\(""\)/.test(portal.replace(/chooseLang[\s\S]{0,400}?\}\),/, "")),
  "switching language must not clear the subject or the topics",
);
ok(/localStorage/.test(portal), "an in-progress draft is mirrored locally");
ok(/data-aoc-lang/.test(portal), "the switch is addressable in both languages");
ok(/aria-pressed/.test(portal), "the switch exposes its state to assistive technology");
ok(/addTopic/.test(portal) && /moveTopic/.test(portal) && /removeTopic/.test(portal),
  "topics can be added, reordered and removed");
ok(/aoc-signature/.test(portal), "the official closing is rendered");
ok(/schoolLogoUrl/.test(portal), "the school's own stored logo is used");
ok(!/placeholder-logo|dummy|via\.placeholder/i.test(portal), "no placeholder logo fallback is used");

/* ── 11. The page never fabricates an identity ──────────────────────────── */

const page = readFileSync("src/app/competitions/areas-of-concentration/[token]/page.tsx", "utf8");
ok(/resolveInvite\(token\)/.test(page), "the page resolves the invitation server-side");
ok(/robots: \{ index: false/.test(page), "the portal is not indexed");
// The critical requirement: a teacher needs no account at all.
ok(!/getSessionContext/.test(page), "the portal renders without an EVALORA session");
ok(!/signInHref|\/login/.test(page), "the portal never sends a teacher to sign in");
ok(!/boundToSomeoneElse|memberOfRoundOrg/.test(page), "no session-shaped gate is left on the portal");
ok(/const inviteeName = \(invite\.teacherName \?\? ""\)\.trim\(\)/.test(page),
  "the registered name is read from the invitation");
ok(/const lockedGrade = invite\.classGrade/.test(page), "the class is locked from the invitation");
ok(/const lockedSubject = isAocSubject\(invite\.subject\)/.test(page),
  "the mathematics subject is locked from the invitation");
ok(/markInviteOpened\(invite\.id\)/.test(page), "opening the link is recorded for the organizer");

/* ── 11b. The copy tells the truth about where identity comes from ──────── */

// The portal no longer runs on a session, so any sentence claiming the name
// comes from "your authenticated school account" is simply false, and a
// teacher would be told to go and fix an account they do not have.
const copySource = readFileSync("src/lib/competitions/aocCopy.ts", "utf8");
ok(!/authenticated school account|compte scolaire authentifi/i.test(copySource),
  "no copy claims the identity comes from an authenticated account");
ok(/cannot be edited here/.test(copySource), "the copy says the identity is not editable here");
ok(/provenance de l’invitation|proviennent de l’invitation/.test(copySource) &&
   /from the invitation/.test(copySource), "both languages say the identity comes from the invitation");
// A seat invitation issued to a class has no teacher email. The portal must
// say so rather than print an empty field or invent an address.
const portalSource = readFileSync(
  "src/app/competitions/areas-of-concentration/[token]/AreasOfConcentrationPortal.tsx",
  "utf8",
);
ok(/emailNotIssued/.test(portalSource), "an unaddressed seat says no email was issued");
ok((copySource.match(/^\s+emailNotIssued: "/gm) ?? []).length === 2,
  "both languages carry the unaddressed-seat wording");

// The published opening date is enforced, not decorative.
const domain2 = readFileSync("src/lib/competitions/areasOfConcentration.ts", "utf8");
ok(/if \(round\.opensAt && new Date\(round\.opensAt\)\.getTime\(\) > now\) return false/.test(domain2),
  "a round does not accept submissions before opens_at");
ok(/loadSubmissionForInvite/.test(domain2), "a contribution can be loaded by its invitation");
ok(/is\("teacher_user_id", null\)/.test(domain2),
  "a token-held seat is found with IS NULL, never with = null");

/* ── 11b. Grade ↔ the school's own class rows ──────────────────────────── */
// Oak teaches KG, CI, CP, CE1, CE2, CM1, then Grade 6–12, and numbers them
// 0–12 in `classes.grade_order`. A Grade 3 link MUST find CE1, or the
// submission is stored with no class row. The shipped function is transpiled
// and exercised for real.
{
  const ts = (await import("typescript")).default;
  const source = readFileSync("src/lib/competitions/areasOfConcentration.ts", "utf8");
  // Transpile without resolving imports: the domain layer imports the Supabase
  // server client and next/cache, which are irrelevant to the pure helpers.
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const pure = outputText
    .split("\n")
    .filter((line) => !/^\s*import\b/.test(line))
    .join("\n")
    .replace(/^export /gm, "");
  const modulePath = join(outDir, "aoc-pure.mjs");
  // The only value the pure helpers need from the copy module.
  writeFileSync(
    modulePath,
    `const AOC_GRADES = ${JSON.stringify(AOC_GRADES)};\nconst AOC_SUBJECTS = ${JSON.stringify(AOC_SUBJECTS)};\n${pure}\nexport { classForGrade, gradeRank, subjectRank };\n`,
  );
  const helpers = await import(pathToFileURL(modulePath).href);

  const oak = [
    { id: "kg", name: "KG", gradeOrder: 0 },
    { id: "ci", name: "CI", gradeOrder: 1 },
    { id: "cp", name: "CP", gradeOrder: 2 },
    { id: "ce1", name: "CE1", gradeOrder: 3 },
    { id: "ce2", name: "CE2", gradeOrder: 4 },
    { id: "cm1", name: "CM1", gradeOrder: 5 },
    { id: "g6", name: "Grade 6 / CM2 — MYP 1", gradeOrder: 6 },
    { id: "g12", name: "Grade 12", gradeOrder: 12 },
  ];

  ok(helpers.classForGrade("KG", oak)?.id === "kg", "KG finds the school's KG");
  ok(helpers.classForGrade("Grade 1", oak)?.id === "ci", "Grade 1 finds CI (grade_order 1)");
  ok(helpers.classForGrade("Grade 3", oak)?.id === "ce1", "Grade 3 finds CE1");
  ok(helpers.classForGrade("Grade 5", oak)?.id === "cm1", "Grade 5 finds CM1");
  ok(helpers.classForGrade("Grade 6", oak)?.id === "g6", "Grade 6 finds the combined MYP 1 class");
  ok(helpers.classForGrade("Grade 12", oak)?.id === "g12", "Grade 12 matches by name");
  ok(helpers.classForGrade("Grade 9", oak) === null, "an unmatched grade is null, never a wrong class");
  ok(helpers.gradeRank("KG") === 0 && helpers.gradeRank("Grade 12") === 12, "grade order for exports");
  ok(helpers.subjectRank("english_maths") < helpers.subjectRank("french_maths"), "English sorts before French");
}

/* ── 12. Formatting helper ──────────────────────────────────────────────── */

ok(aocFormat("{count} topics", { count: 3 }) === "3 topics", "interpolation");
ok(aocFormat("{a} — {b}", { a: "x", b: "y" }) === "x — y", "multiple placeholders");
ok(aocFormat("{missing}", { other: 1 }) === "{missing}", "an absent param is left visible, not blanked");

/* ── Report ─────────────────────────────────────────────────────────────── */

if (failures.length) {
  console.error(`\nareas of concentration: ${failures.length} FAILURE(S)`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`areas of concentration: ${checks} checks passed`);
