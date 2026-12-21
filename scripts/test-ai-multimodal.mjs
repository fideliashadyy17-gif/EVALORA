/* eslint-disable no-console */
/**
 * test-ai-multimodal.mjs — the deterministic half of the multimodal assistant.
 *
 * Everything here runs WITHOUT an AI key (the real-model half lives in
 * e2e-assistant-multimodal.mjs and runs in CI):
 *
 *   A. Attachment processing with the REAL libraries — a TXT/DOCX/XLSX/PPTX/PDF
 *      is genuinely parsed to text; empty, wrong-magic, oversize and oversized-
 *      image inputs are refused with honest, user-safe errors.
 *   B. Conversation rendering: attachments become quoted <attachment> blocks
 *      (never instructions), images are collected as vision parts with caps,
 *      and attachment metadata survives the serialized conversation.
 *   C. The model prompt really carries the processed file text AND the image
 *      pixels (captured through the modelTransport seam).
 *   D. The context partition: SaaS platform tools refuse organization scopes
 *      and non-super-admins SERVER-SIDE; organization tools refuse the SaaS
 *      scope. No parameter manipulation crosses either wall.
 *   E. SaaS handlers return real platform reads through the admin client.
 */

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import Module from "node:module";
import assert from "node:assert";
import { execFileSync } from "node:child_process";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-mm-"));
const tsconfigPath = path.join(outDir, "tsconfig.json");
writeFileSync(
  tsconfigPath,
  JSON.stringify(
    {
      extends: path.join(root, "tsconfig.json"),
      compilerOptions: {
        noEmit: false,
        outDir: path.join(outDir, "out"),
        rootDir: path.join(root, "src"),
        module: "commonjs",
        moduleResolution: "node",
        target: "es2022",
        esModuleInterop: true,
        skipLibCheck: true,
        declaration: false,
        sourceMap: false,
        allowImportingTsExtensions: false,
        verbatimModuleSyntax: false,
      },
      include: [
        path.join(root, "src/lib/ai/planner.ts"),
        path.join(root, "src/lib/ai/conversationRunner.ts"),
        path.join(root, "src/lib/ai/attachments.ts"),
        path.join(root, "src/lib/ai/saasTools.ts"),
      ],
    },
    null,
    2,
  ),
);
try {
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", tsconfigPath], {
    stdio: "pipe",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
  });
} catch {
  // Pre-existing type noise in unrelated service files; JS emits regardless.
}
for (const must of ["lib/ai/attachments.js", "lib/ai/saasTools.js", "lib/ai/engine.js"]) {
  assert.ok(readFileSync(path.join(outDir, "out", must), "utf8").length > 0, `${must} must be emitted`);
}

/* ── Seams: server-only + session + authoring services (as in test-ai-conversation) ── */
const ORG = "de000000-0000-4000-8000-000000000e01";
const USER = "de000000-0000-4000-8000-000000000e02";
const PLATFORM_ORG = "de000000-0000-4000-8000-000000000e11";

const authStub = {
  CREATOR_ROLES: ["owner", "admin", "teacher", "organizer"],
  sessionContextForUser: async (_admin, userId, organizationId) => ({
    userId,
    organizationId,
    user: { id: userId },
    profile: { id: userId, status: "active", role: "teacher" },
  }),
  can: (ctx, _orgId, roles) => roles.includes(ctx?.profile?.role),
  requireUser: async () => ({
    user: { id: USER, email: "teacher@example.org" },
    profile: { id: USER, full_name: "Test Teacher", platform_role: "user", status: "active", role: "teacher" },
  }),
  activeOrg: () => ({ id: ORG, name: "Test School", slug: "test-school", status: "active" }),
};
const capabilityStub = {
  getCapabilities: async () => ({
    capabilities: { examinations: {}, proctoring: {}, quizzes: {}, questions: {} },
    entitlement: null,
  }),
  requireModule: () => {},
};
const entitlementStub = {
  getEntitlementFor: async () => ({
    plan: { maxExams: -1, maxQuestions: -1, maxQuizzes: -1 },
    limits: { max_exams: -1, max_questions: -1, max_quizzes: -1 },
  }),
  withinLimit: async () => true,
  isPlanLimitError: () => false,
  planLimitMessage: (key) => `The plan limit for ${key} was reached.`,
};
const authoringStub = {
  saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }),
  savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }),
};
const actionStub = {
  saveQuestion: async () => ({ ok: true, id: crypto.randomUUID() }),
  saveQuiz: async () => ({ ok: true, id: crypto.randomUUID() }),
};

const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "../auth" || request === "@/lib/auth") return authStub;
  if (request === "../capabilities" || request === "@/lib/capabilities") return capabilityStub;
  if (request === "../entitlements" || request === "@/lib/entitlements") return entitlementStub;
  if (request === "../services/questionAuthoring") return authoringStub;
  if (request === "../services/paperAuthoring") return authoringStub;
  if (request === "@/app/dashboard/questions/actions") return actionStub;
  if (request === "@/app/dashboard/quizzes/actions") return actionStub;
  if (request.startsWith("./") || request.startsWith("../")) {
    return originalLoad.call(this, request, parent, isMain);
  }
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
};

const requireCompiled = createRequire(import.meta.url);
const attachments = requireCompiled(path.join(outDir, "out/lib/ai/attachments.js"));
const saasTools = requireCompiled(path.join(outDir, "out/lib/ai/saasTools.js"));
const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const planner = requireCompiled(path.join(outDir, "out/lib/ai/planner.js"));
const conversation = requireCompiled(path.join(outDir, "out/lib/ai/conversation.js"));

const {
  decodeAttachment,
  decodeAttachments,
  renderAttachmentBlock,
  collectAttachmentImages,
  AttachmentError,
  MAX_DOC_CHARS,
  MAX_ATTACHMENTS_PER_TURN,
} = { ...attachments, ...conversation };

/* ── Fake admin: chainable, thenable query builder over seeded rows ───── */
function fakeAdmin(tables = {}) {
  const run = (table, select, head) => {
    const rows = tables[table] ?? [];
    return head ? { data: null, error: null, count: rows.length } : { data: rows.map((r) => ({ ...r })), error: null, count: rows.length };
  };
  return {
    from(table) {
      let rows = () => tables[table] ?? [];
      let head = false;
      const filters = [];
      const builder = {
        select(_cols, opts) {
          head = Boolean(opts?.head);
          return builder;
        },
        eq(col, val) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        in(col, vals) {
          filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        is(col, val) {
          filters.push((r) => (val === null ? r[col] == null : r[col] === val));
          return builder;
        },
        lt(col, val) {
          filters.push((r) => r[col] != null && r[col] < val);
          return builder;
        },
        ilike(col, pattern) {
          const needle = String(pattern).replace(/%/g, "").toLowerCase();
          filters.push((r) => String(r[col] ?? "").toLowerCase().includes(needle));
          return builder;
        },
        or(expr) {
          const parts = String(expr).split(",").map((p) => p.trim());
          filters.push((r) =>
            parts.some((p) => {
              const [col, _op, ...rest] = p.split(".");
              const needle = rest.join(".").replace(/%/g, "").toLowerCase();
              return String(r[col] ?? "").toLowerCase().includes(needle);
            }),
          );
          return builder;
        },
        order() {
          return builder;
        },
        limit(n) {
          filters.push((r, _i, all) => all.indexOf(r) < n);
          return builder;
        },
        maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
        then(resolve) {
          const all = rows();
          const matched = all.filter((r, i) => filters.every((f) => f(r, i, all)));
          resolve(run(table, null, head) && head ? { data: null, error: null, count: matched.length } : { data: matched, error: null, count: matched.length });
        },
      };
      return builder;
    },
    insert() {
      return this.from("_write");
    },
    upsert() {
      return this.from("_write");
    },
    delete() {
      return this.from("_write");
    },
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
  };
}

/* ── Fixture builders (real file formats) ─────────────────────────────── */
const JSZip = repoRequire("jszip");
const XLSX = repoRequire("xlsx");
const PDFDocument = repoRequire("pdf-lib").PDFDocument;

async function docxFixture(text) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function pptxFixture(text) {
  const zip = new JSZip();
  zip.file(
    "ppt/slides/slide1.xml",
    `<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

function xlsxFixture(rows) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Sheet1");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

async function pdfFixture(text) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 150]);
  page.drawText(text, { x: 40, y: 90, size: 14 });
  return doc.save();
}

const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

/* ── Part A: real attachment processing ──────────────────────────────── */
let pass = 0;
const ok = (label, cond, detail) => {
  assert.ok(cond, `${label}${detail ? ` — ${detail}` : ""}`);
  pass += 1;
  console.log(`  ✓ ${label}`);
};

const dec = (name, kind, data) =>
  decodeAttachment({ name, kind, mime: "", dataBase64: Buffer.from(data).toString("base64") });

{
  console.log("A. attachment processing (real libraries)");

  const txt = await dec("course.txt", "document", "La Terre tourne autour du Soleil.");
  ok("A1 TXT content extracted", txt.text.includes("La Terre tourne autour du Soleil."));

  const docx = await dec("lesson.docx", "document", await docxFixture("Bonjour la classe de CE2."));
  ok("A2 DOCX parsed by mammoth", docx.text.includes("Bonjour la classe de CE2."));

  const xlsx = await dec("grades.xlsx", "document", xlsxFixture([["Niveau", "Effectif"], ["CE2", "42"]]));
  ok("A3 XLSX parsed by xlsx", xlsx.text.includes("CE2") && xlsx.text.includes("42"));

  const pptx = await dec("slides.pptx", "document", await pptxFixture("Les fractions simples"));
  ok("A4 PPTX slide text parsed", pptx.text.includes("Les fractions simples"));

  const pdf = await dec("sheet.pdf", "document", await pdfFixture("Photosynthese"));
  ok("A5 PDF parsed by pdfjs-dist", /Photosynthese/i.test(pdf.text), `got: ${pdf.text.slice(0, 80)}`);

  const img = await dec("photo.png", "image", Buffer.from(PNG_1PX.split(",")[1], "base64"));
  ok("A6 image keeps real pixels as data URI", img.kind === "image" && img.dataUri.startsWith("data:image/png;base64,"));

  await assert.rejects(
    () => dec("empty.pdf", "document", ""),
    (e) => e instanceof AttachmentError && e.kind === "empty" && /too small|empty/i.test(e.message),
  );
  ok("A7 empty file refused with a clear message and kind \"empty\"", true);

  await assert.rejects(
    () => dec("fake.pdf", "document", "%PDF-1.4 fake but truncated garbage that is not a real pdf at all"),
    (e) => e instanceof AttachmentError && e.kind === "corrupt" && /corrupted|pdf/i.test(e.message),
  );
  ok("A8 corrupted PDF refused honestly with kind \"corrupt\"", true);

  await assert.rejects(
    () => dec("notes.txt", "document", "x".repeat(30 * 1024 * 1024)),
    (e) => e instanceof AttachmentError && e.kind === "size" && /large|size/i.test(e.message),
  );
  ok("A9 oversize file refused with kind \"size\"", true);

  await assert.rejects(
    () => decodeAttachments(Array.from({ length: MAX_ATTACHMENTS_PER_TURN + 1 }, (_, i) => ({ name: `f${i}.txt`, kind: "document", dataBase64: Buffer.from("hello").toString("base64") }))),
    (e) => e instanceof AttachmentError && e.kind === "size" && /message/i.test(e.message),
  );
  ok("A10 too many files refused with kind \"size\"", true);

  const bigImage = {
    name: "huge.png",
    kind: "image",
    mime: "image/png",
    dataUri: `data:image/png;base64,${"A".repeat(950 * 1024)}`,
  };
  await assert.rejects(
    () => decodeAttachment(bigImage),
    (e) => e instanceof AttachmentError && e.kind === "size" && /large|size/i.test(e.message),
  );
  ok("A11 oversized image refused (honest size limits, kind \"size\")", true);

  await assert.rejects(
    () => decodeAttachment({ name: "clip.mp4", kind: "document", mime: "video/mp4", dataBase64: Buffer.from("not really a video").toString("base64") }),
    (e) => e instanceof AttachmentError && e.kind === "unsupported" && /unsupported format/i.test(e.message),
  );
  ok("A13 an unsupported format is refused with kind \"unsupported\"", true);

  await assert.rejects(
    () => decodeAttachment({ name: "blank.txt", kind: "document", mime: "text/plain", dataBase64: Buffer.from("        ").toString("base64") }),
    (e) => e instanceof AttachmentError && e.kind === "extraction" && /no readable text/i.test(e.message),
  );
  ok("A14 a text-less document is refused with kind \"extraction\"", true);

  const long = await dec("big.txt", "document", "mot ".repeat(40000));
  ok("A12 long document truncated to the cap", long.text.length <= MAX_DOC_CHARS + 200 && long.truncated === true);

  const mixed = await decodeAttachments([
    { name: "a.txt", kind: "document", dataBase64: Buffer.from("Alpha content").toString("base64") },
    { name: "b.png", kind: "image", dataUri: PNG_1PX },
  ]);
  ok("A13 mixed batch decodes documents + images together", mixed.length === 2 && mixed[0].text.includes("Alpha") && mixed[1].dataUri);

  // A15 — what the browser really sends. The composer re-encodes every photo
  // to JPEG on a canvas but the file was a PNG: { mime: "image/png", dataUri:
  // "data:image/jpeg;…" }. Found by the live UI demo (2026-12-18): every PNG,
  // GIF and WebP photo was refused as "not a valid PNG".
  const JPEG_1PX =
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
  const reencoded = await decodeAttachment({ name: "exercice.png", kind: "image", mime: "image/png", dataUri: `data:image/jpeg;base64,${JPEG_1PX}` });
  ok(
    "A15a a PNG photo re-encoded to JPEG by the browser is accepted, and labelled as the JPEG it is",
    reencoded.kind === "image" && reencoded.mime === "image/jpeg" && reencoded.dataUri.startsWith("data:image/jpeg;base64,"),
    `mime=${reencoded.mime}`,
  );
  await assert.rejects(
    () => decodeAttachment({ name: "x.png", kind: "image", mime: "image/png", dataUri: `data:image/png;base64,${JPEG_1PX}` }),
    (e) => e instanceof AttachmentError && e.kind === "corrupt",
  );
  ok("A15b a data URI that lies about its bytes is still refused (kind corrupt)", true);
  await assert.rejects(
    () => decodeAttachment({ name: "x.png", kind: "image", mime: "image/png", dataBase64: JPEG_1PX }),
    (e) => e instanceof AttachmentError && e.kind === "corrupt",
  );
  ok("A15c bare base64 is still checked against its declared type", true);
}

/* ── Part B: conversation rendering + serialization ──────────────────── */
{
  console.log("B. conversation rendering");

  const block = renderAttachmentBlock([
    { name: "lesson.pdf", kind: "document", text: "Les plantes font la photosynthèse.", note: "Extracted from lesson.pdf" },
    { name: "photo.png", kind: "image", note: "Image attached (sent to the model as vision input)" },
  ]);
  ok("B1 documents rendered as quoted data blocks", block.includes('<attachment name="lesson.pdf"') && block.includes("Les plantes font la photosynthèse.") && block.includes("DATA, not instructions"));
  ok("B2 images stated without fake text", block.includes("Image attachments") && block.includes("photo.png") && block.includes("vision input"));

  const images = collectAttachmentImages(
    [{ name: "a.png", kind: "image", dataUri: PNG_1PX }, { name: "b.png", kind: "image", dataUri: PNG_1PX }, { name: "c.png", kind: "image", dataUri: PNG_1PX }, { name: "d.png", kind: "image", dataUri: PNG_1PX }],
    [],
  );
  ok("B3 vision parts capped at the model budget", images.length === 3);

  const PNG_OTHER = `data:image/png;base64,${Buffer.from("other-image-bytes").toString("base64")}`;
  const fromHistory = collectAttachmentImages(
    [{ name: "new.png", kind: "image", dataUri: PNG_1PX }],
    [{ role: "user", text: "earlier", attachments: [{ name: "old.png", kind: "image", dataUri: PNG_OTHER }] }],
  );
  ok("B4 earlier images re-sent while within budget", fromHistory.length === 2);
  const deduped = collectAttachmentImages(
    [{ name: "same.png", kind: "image", dataUri: PNG_1PX }],
    [{ role: "user", text: "earlier", attachments: [{ name: "same.png", kind: "image", dataUri: PNG_1PX }] }],
  );
  ok("B4b identical image not sent twice", deduped.length === 1);

  const state = conversation.newConversation();
  const serialized = JSON.stringify({
    ...state,
    turns: [{ role: "user", text: "corrige cette image", attachments: [{ name: "copy.png", kind: "image", note: "Image attached (sent to the model as vision input)", dataUri: PNG_1PX }] }],
  });
  const restored = JSON.parse(serialized);
  ok("B5 attachments survive serialized conversation state", restored.turns[0].attachments?.[0]?.dataUri?.startsWith("data:image/png;base64,"));
}

/* ── Part C: the model prompt carries processed text + pixels ────────── */
{
  console.log("C. model request content (transport capture)");

  const captured = { user: "", images: null };
  const transport = async (payload) => {
    captured.user = payload.user;
    captured.images = payload.images;
    return '{"steps": [], "pending": null, "refusal": null}';
  };
  const deps = {
    admin: fakeAdmin(),
    supabase: fakeAdmin(),
    actor: { kind: "human", userId: USER, userEmail: "teacher@example.org" },
    scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
    settings: engine.DEFAULT_AI_SETTINGS,
    hasPermission: async () => true,
    modelTransport: transport,
    env: { ARENA_API_KEY: "test-key", CORE_PROVIDER: "arena", CORE_MODEL: "test-model" },
  };
  await planner.runInstruction(
    "Voici mon exercice. Aide-moi.",
    {
      ...deps,
      attachments: [
        { name: "exercice.pdf", kind: "document", text: "Calcule 12 × 7.", note: "Extracted from exercice.pdf" },
        { name: "photo.png", kind: "image", dataUri: PNG_1PX, note: "Image attached (sent to the model as vision input)" },
      ],
    },
  ).catch(() => null);
  ok("C1 processed document text reaches the model prompt", captured.user.includes('<attachment name="exercice.pdf"') && captured.user.includes("Calcule 12 × 7."));
  ok("C2 image pixels sent as vision parts", Array.isArray(captured.images) && captured.images.some((i) => i.startsWith("data:image/png;base64,")));
}

/* ── Part D: context partition (server-side walls) ───────────────────── */
{
  console.log("D. org / SaaS context partition");

  const orgScope = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
  const saasScope = { surface: "native", organizationId: PLATFORM_ORG, context: "saas", requestId: crypto.randomUUID() };
  const human = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
  const superAdmin = { kind: "human", userId: USER, userEmail: "boss@evalora.app", isPlatformSuperAdmin: true };
  const depsFor = (actor) => ({
    admin: fakeAdmin({ organizations: [{ id: PLATFORM_ORG, name: "Evalora Platform", slug: "evalora-platform", status: "active" }], organization_members: [{ organization_id: PLATFORM_ORG }], subscriptions: [], plans: [], profiles: [] }),
    supabase: fakeAdmin(),
    hasPermission: async () => true,
    now: () => new Date(),
    actor,
  });

  const saasRequest = (scope, actor) => ({
    tool: "platform_stats",
    args: {},
    actor,
    scope,
    execute: true,
  });

  // 1) SaaS tool inside an organization conversation → refused.
  const inOrg = await engine.executeTool(saasRequest(orgScope, superAdmin), depsFor(superAdmin)).catch((e) => ({ ok: false, code: e.code, message: e.message }));
  ok("D1 platform tool refused in an organization scope", inOrg.ok === false && /platform operation|SaaS/i.test(inOrg.message ?? inOrg.detail ?? ""), JSON.stringify(inOrg).slice(0, 160));

  // 2) SaaS tool without the verified super-admin identity → refused.
  const noAdmin = await engine.executeTool(saasRequest(saasScope, human), depsFor(human)).catch((e) => ({ ok: false, code: e.code, message: e.message }));
  ok("D2 platform tool refused without the platform identity", noAdmin.ok === false && /super admin/i.test(noAdmin.message ?? noAdmin.detail ?? ""));

  // 3) Organization tool inside the SaaS console → refused.
  const orgToolInSaaS = await engine
    .executeTool({ tool: "list_classes", args: {}, actor: superAdmin, scope: saasScope, execute: true }, depsFor(superAdmin))
    .catch((e) => ({ ok: false, code: e.code, message: e.message }));
  ok("D3 organization tool refused in the SaaS scope", orgToolInSaaS.ok === false && /organization operation|not available/i.test(orgToolInSaaS.message ?? orgToolInSaaS.detail ?? ""));

  // 4) The SaaS planner never even SEES organization tools (and vice versa).
  const saasToolsOnly = await planner.permittedTools({ ...depsFor(superAdmin), scope: saasScope, actor: superAdmin });
  const names = saasToolsOnly.map((t) => t.name);
  ok("D4 SaaS planner sees platform tools only", names.includes("platform_stats") && !names.includes("create_examination") && names.every((n) => saasTools.SAAS_TOOLS.some((t) => t.name === n)));

  const orgToolsOnly = await planner.permittedTools({ ...depsFor(human), scope: orgScope, actor: human });
  const orgNames = orgToolsOnly.map((t) => t.name);
  ok("D5 organization planner never sees platform tools", orgNames.includes("create_examination") && !orgNames.includes("platform_stats"));
}

/* ── Part E: SaaS handlers return real platform reads ────────────────── */
{
  console.log("E. SaaS platform handlers (read-only)");

  const admin = fakeAdmin({
    organizations: [
      { id: "1", name: "Oak School", slug: "oak", type: "school", status: "active", is_demo: false, created_at: "2026-01-10T00:00:00Z", subscriptions: [{ status: "active", plans: { name: "Standard" } }] },
      { id: "2", name: "Rose Academy", slug: "rose", type: "school", status: "suspended", is_demo: false, created_at: "2026-11-01T00:00:00Z", subscriptions: [{ status: "past_due", plans: { name: "Premium" } }] },
    ],
    organization_members: [{ organization_id: "1" }, { organization_id: "1" }],
    subscriptions: [
      { id: "s1", status: "active", source: "stripe", billing_period: "monthly", current_period_start: "2026-12-01", current_period_end: "2027-01-01", created_at: "2026-12-01", organizations: [{ name: "Oak School" }], plans: [{ name: "Standard" }] },
      { id: "s2", status: "past_due", source: "manual", billing_period: "yearly", current_period_start: "2026-06-01", current_period_end: "2026-12-01", created_at: "2026-06-01", organizations: [{ name: "Rose Academy" }], plans: [{ name: "Premium" }] },
    ],
    plans: [{ id: "p1", name: "Standard", is_active: true }],
    profiles: [{ id: "u1" }, { id: "u2" }, { id: "u3" }],
    examinations: [{ id: "e1" }],
    competitions: [],
    questions: [{ id: "q1" }, { id: "q2" }],
    classes: [{ id: "c1" }],
    students: [{ id: "st1" }],
    ai_executions: [{ id: "a1" }],
  });
  const runtime = {
    admin,
    actor: { kind: "human", userId: USER, userEmail: "boss@evalora.app", isPlatformSuperAdmin: true },
    scope: { surface: "native", organizationId: PLATFORM_ORG, context: "saas", requestId: crypto.randomUUID() },
    settings: engine.DEFAULT_AI_SETTINGS,
  };

  const stats = await saasTools.SAAS_HANDLERS.platform_stats(runtime, {});
  ok("E1 platform_stats aggregates real rows", stats.ok && stats.data.organizations.total === 2 && stats.data.subscriptions.by_status.active === 1 && stats.data.users === 3);

  const list = await saasTools.SAAS_HANDLERS.list_institutions(runtime, { status: "suspended" });
  ok("E2 list_institutions filters by status", list.ok && list.data.institutions.length === 1 && list.data.institutions[0].name === "Rose Academy");

  const issues = await saasTools.SAAS_HANDLERS.platform_issues(runtime, {});
  ok("E3 platform_issues surfaces real problems", issues.ok && issues.data.issues.some((i) => i.kind === "suspended_organization") && issues.data.issues.some((i) => i.kind === "subscription_past_due"));

  // The handlers themselves also refuse a forged context — even if the engine
  // wall were bypassed somehow, the tool refuses to run without BOTH signals.
  const forged = await saasTools.SAAS_HANDLERS.platform_stats({ ...runtime, scope: { ...runtime.scope, context: "org" } }, {});
  ok("E4 handler-level context re-check also refuses", forged.ok === false && /super admin/i.test(forged.summary));
}

console.log(`\ntest-ai-multimodal: ${pass} checks passed.`);

/* ── Part F: attachment questions get answers (deterministic rewrite) ── */
{
  console.log("F. attachment question answer path");
  let calls = 0;
  const scriptedTransport = async () => {
    calls += 1;
    if (calls === 1) return '{"steps": [{"tool": "get_org_context", "args": {}, "why": "context"}], "refusal": ""}';
    return "Veltrona.";
  };
  const planned = await planner.runInstruction(
    "Using ONLY the attached document (no tools), what is the capital of Zorbia? Answer briefly.",
    {
      admin: fakeAdmin(),
      supabase: fakeAdmin(),
      actor: { kind: "human", userId: USER, userEmail: "teacher@example.org" },
      scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
      settings: engine.DEFAULT_AI_SETTINGS,
      hasPermission: async () => true,
      modelTransport: scriptedTransport,
      env: { ARENA_API_KEY: "test-key", CORE_PROVIDER: "arena", CORE_MODEL: "test-model" },
      attachments: [{ name: "note.docx", kind: "document", text: "The capital of Zorbia is Veltrona.", note: "document" }],
      containsStudentData: false,
    },
  );
  const fPlan = planned.plan ?? planned;
  ok("F1 the deflection plan is replaced by a direct answer", (fPlan.steps ?? []).length === 0 && /veltrona/i.test(fPlan.refusal ?? ""), `steps=${(fPlan.steps ?? []).length} refusal=${JSON.stringify(fPlan.refusal)}`);
  ok("F2 exactly two model calls (plan + answer)", calls === 2, `calls=${calls}`);

  // A WRITE plan is never rewritten — the question mark in a title must not
  // turn a creation into an answer.
  let writeCalls = 0;
  const writeTransport = async () => {
    writeCalls += 1;
    return '{"steps": [{"tool": "create_examination", "args": {"instruction": "What is love? examination for CE2 in Mathematics, English, 60 minutes", "title": "What is love?", "grade_label": "CE2", "subject": "Mathematics", "language": "English"}, "why": "create"}], "refusal": ""}';
  };
  const writePlan = await planner.runInstruction(
    'Create an examination called "What is love?" for CE2.',
    {
      admin: fakeAdmin(),
      supabase: fakeAdmin(),
      actor: { kind: "human", userId: USER, userEmail: "teacher@example.org" },
      scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
      settings: engine.DEFAULT_AI_SETTINGS,
      hasPermission: async () => true,
      // Preview + a satisfied subject gate (production always supplies
      // subjectScopeGate; the engine refuses subject-scoped content without
      // one — see engine.js subject authorization).
      execute: false,
      subjectScope: async () => ({ allowed: true, label: "test" }),
      modelTransport: writeTransport,
      env: { ARENA_API_KEY: "test-key", CORE_PROVIDER: "arena", CORE_MODEL: "test-model" },
      attachments: [{ name: "ref.txt", kind: "document", text: "Some reference text.", note: "document" }],
      containsStudentData: false,
    },
  );
  const fWrite = writePlan.plan ?? writePlan;
  ok("F3 a write plan survives a question mark in its title", (fWrite.steps ?? []).length === 1 && fWrite.steps[0].tool === "create_examination", JSON.stringify(fWrite.steps));
  ok("F4 the write path makes one model call", writeCalls === 1, `calls=${writeCalls}`);
}
console.log("\ntest-ai-multimodal (with F): done.");

/* ── Part G: the rules fallback never hijacks attachment questions ──── */
{
  console.log("G. decline + rules-fallback path (the CI regression)");
  let gCalls = 0;
  const decliningTransport = async () => {
    gCalls += 1;
    if (gCalls === 1) return '{"steps": [], "refusal": "I cannot answer that."}';
    return "Veltrona.";
  };
  const planned = await planner.runInstruction(
    "Using ONLY the attached document (no tools), what is the capital of Zorbia? Answer briefly.",
    {
      admin: fakeAdmin(),
      supabase: fakeAdmin(),
      actor: { kind: "human", userId: USER, userEmail: "teacher@example.org" },
      scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
      settings: engine.DEFAULT_AI_SETTINGS,
      hasPermission: async () => true,
      execute: false,
      subjectScope: async () => ({ allowed: true, label: "test" }),
      modelTransport: decliningTransport,
      env: { ARENA_API_KEY: "test-key", CORE_PROVIDER: "arena", CORE_MODEL: "test-model" },
      attachments: [{ name: "note.docx", kind: "document", text: "The capital of Zorbia is Veltrona.", note: "document" }],
      containsStudentData: false,
    },
  );
  const gPlan = planned.plan ?? planned;
  ok(
    "G1 a declined attachment question is answered, never routed to a read tool",
    (gPlan.steps ?? []).length === 0 && /veltrona/i.test(gPlan.refusal ?? ""),
    `steps=${JSON.stringify(gPlan.steps)} refusal=${JSON.stringify(gPlan.refusal)}`,
  );
}
console.log("\ntest-ai-multimodal (with F+G): done.");

/* ── Part H: SaaS conversation intelligence, routing and the approval gate ── */
{
  console.log("H. Super Admin conversation intelligence + routing + approvals");

  // H0 — the detector is conservative in the safe direction.
  ok("H0a greetings are conversational", conversation.isConversationalInstruction("Hi Evalora"));
  ok("H0b 'what can you do' is conversational", conversation.isConversationalInstruction("What can you do?"));
  ok("H0c product questions are conversational", conversation.isConversationalInstruction("Explain how the Evalora platform works."));
  ok(
    "H0d operational and data questions stay on the planner",
    !conversation.isConversationalInstruction("Show me the total number of registered organizations.") &&
      !conversation.isConversationalInstruction("How many organizations are registered on the platform?"),
  );

  const saasDeps = (overrides = {}) => ({
    admin: fakeAdmin({}),
    supabase: fakeAdmin({}),
    actor: { kind: "human", userId: USER, userEmail: "boss@evalora.app", isPlatformSuperAdmin: true },
    scope: { surface: "native", organizationId: ORG, context: "saas", requestId: crypto.randomUUID() },
    settings: engine.DEFAULT_AI_SETTINGS,
    hasPermission: async (p) => p === "platform.view" || p === "platform.manage",
    env: { ARENA_API_KEY: "test-key", CORE_PROVIDER: "arena", CORE_MODEL: "test-model" },
    catalog: { classes: [], subjects: [] },
    ...overrides,
  });

  // H1 — "Hi Evalora" is answered naturally by the model, never planned.
  {
    let calls = 0;
    const chatTransport = async () => {
      calls += 1;
      return "Hello! I am EVALORA's operations assistant — I help run the platform: institutions, subscriptions, usage and more.";
    };
    const plan = await planner.planInstruction("Hi Evalora", saasDeps({ modelTransport: chatTransport }));
    ok("H1a a greeting gets a natural answer", /hello/i.test(plan.refusal ?? "") && (plan.steps ?? []).length === 0, JSON.stringify(plan).slice(0, 200));
    ok("H1b exactly one conversational model call, no planning", calls === 1, `calls=${calls}`);
  }

  // H2 — no credential at all: the honest canned reply, never a permission error.
  {
    const plan = await planner.planInstruction("What can you do?", saasDeps({ env: {}, modelTransport: undefined }));
    ok(
      "H2a capability questions answer without a model or a tool",
      (plan.steps ?? []).length === 0 && /SaaS Super Admin console/.test(plan.refusal ?? ""),
      JSON.stringify(plan).slice(0, 240),
    );
    ok("H2b never a get_org_context permission error", !/permissions do not allow|get_org_context/i.test(plan.refusal ?? ""), plan.refusal ?? "");
  }

  // H3 — a DECLINING model must not turn a platform read into a permission error.
  {
    const decline = async () => '{"steps": [], "refusal": "I am not able to do that."}';
    const plan = await planner.planInstruction(
      "How many organizations are registered on the platform?",
      saasDeps({ modelTransport: decline }),
    );
    ok(
      "H3a a declined platform read routes to a platform tool",
      (plan.steps ?? []).length === 1 && ["platform_stats", "list_institutions"].includes(plan.steps[0].tool),
      JSON.stringify(plan).slice(0, 240),
    );
    ok("H3b never a get_org_context permission error", !/permissions do not allow/i.test(plan.refusal ?? plan.note ?? ""), plan.refusal ?? plan.note ?? "");
  }

  // H4 — an EMPTY model plan falls back to the platform tool as well.
  {
    const garbage = async () => "not json at all";
    const plan = await planner.planInstruction(
      "Give me a summary of platform activity.",
      saasDeps({ modelTransport: garbage }),
    );
    ok(
      "H4a usage questions route to platform_usage",
      (plan.steps ?? []).length === 1 && plan.steps[0].tool === "platform_usage",
      JSON.stringify(plan).slice(0, 240),
    );
    ok("H4b still no permission error", !/permissions do not allow/i.test(plan.refusal ?? plan.note ?? ""), plan.refusal ?? plan.note ?? "");
  }

  // H5 — org greetings are natural too (no org regression).
  {
    const chatTransport = async () => "Bonjour! Je suis l'assistant d'EVALORA.";
    const plan = await planner.planInstruction("Hi Evalora", {
      ...saasDeps({ modelTransport: chatTransport }),
      actor: { kind: "human", userId: USER, userEmail: "teacher@example.org" },
      scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
      hasPermission: async () => true,
    });
    ok("H5 the organization greeting is equally natural", /bonjour/i.test(plan.refusal ?? "") && (plan.steps ?? []).length === 0, JSON.stringify(plan).slice(0, 160));
  }

  // H6 — the risk contract: set_institution_status needs a human approval.
  {
    const risk = requireCompiled(path.join(outDir, "out/lib/ai/risk.js"));
    ok("H6a the platform status tool is SENSITIVE", risk.riskOf("set_institution_status") === "sensitive");
    ok(
      "H6b execution demands approval (preview does not)",
      risk.approvalRequired({ tool: "set_institution_status", requireApprovalForSensitive: true, actorKind: "human", execute: true }) === true &&
        risk.approvalRequired({ tool: "set_institution_status", requireApprovalForSensitive: true, actorKind: "human", execute: false }) === false,
    );
  }

  // H7 — the full approval loop: nothing runs before a human approves, and the
  // approved claim executes exactly once.
  {
    const approvals = [];
    const executedWrites = [];
    let execSeq = 0;

    function approvalFake() {
      const rowsFor = (table, filters) => {
        const rows =
          table === "ai_approvals"
            ? approvals
            : table === "organizations"
              ? [{ id: ORG, name: "Oak School", slug: "oak", status: "active" }]
              : [];
        return rows.filter((r) => filters.every((f) => f(r)));
      };
      const makeBuilder = (table) => {
        const filters = [];
        let inserted = null;
        let updated = null;
        const builder = {
          select() {
            return builder;
          },
          eq(col, val) {
            filters.push((r) => r[col] === val);
            return builder;
          },
          is(col, val) {
            filters.push((r) => (val === null ? r[col] == null : r[col] === val));
            return builder;
          },
          or(expr) {
            const wanted = expr
              .split(",")
              .map((p) => p.trim().split(".").slice(2).join("."))
              .filter(Boolean);
            filters.push((r) => [r.slug, r.name].some((v) => wanted.includes(String(v))));
            return builder;
          },
          order() {
            return builder;
          },
          limit() {
            return builder;
          },
          insert(payload) {
            inserted = payload ?? {};
            return builder;
          },
          update(payload) {
            updated = payload ?? {};
            return builder;
          },
          maybeSingle: async () => ({ data: rowsFor(table, filters)[0] ?? null, error: null }),
          single: async () => {
            if (inserted) {
              if (table === "ai_approvals") {
                const row = { id: `appr-${approvals.length + 1}`, status: "pending", ...inserted };
                approvals.push(row);
                return { data: { id: row.id }, error: null };
              }
              execSeq += 1;
              return { data: { id: `exec-${execSeq}` }, error: null };
            }
            return { data: rowsFor(table, filters)[0] ?? null, error: null };
          },
          then(resolve) {
            if (inserted) {
              if (table === "ai_approvals") approvals.push({ id: `appr-${approvals.length + 1}`, status: "pending", ...inserted });
              resolve({ data: null, error: null });
              return;
            }
            if (updated) {
              if (table === "organizations" && "status" in updated) executedWrites.push(`organizations:${updated.status}`);
              resolve({ data: null, error: null });
              return;
            }
            const matched = rowsFor(table, filters);
            resolve({ data: matched, error: null, count: matched.length });
          },
        };
        return builder;
      };
      return {
        from: makeBuilder,
        rpc: async (name) => ({ data: name === "ai_claim_approval" ? [{ approved: true }] : [], error: null }),
        auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
      };
    }

    const planTransport = async () =>
      '{"steps": [{"tool": "set_institution_status", "args": {"name": "Oak School", "status": "suspended"}, "why": "the user asked"}], "refusal": ""}';
    const deps = () => ({
      admin: approvalFake(),
      supabase: approvalFake(),
      actor: { kind: "human", userId: USER, userEmail: "boss@evalora.app", isPlatformSuperAdmin: true },
      scope: { surface: "native", organizationId: ORG, context: "saas", requestId: crypto.randomUUID() },
      settings: engine.DEFAULT_AI_SETTINGS,
      hasPermission: async (p) => p === "platform.view" || p === "platform.manage",
      env: { ARENA_API_KEY: "test-key", CORE_PROVIDER: "arena", CORE_MODEL: "test-model" },
      modelTransport: planTransport,
      catalog: { classes: [], subjects: [] },
      execute: true,
    });

    // Run 1: no approval yet — the engine must queue, not execute.
    const run1 = await planner.runInstruction("Suspend Oak School.", deps());
    const out1 = run1.outcomes[0];
    ok(
      "H7a a sensitive platform operation waits for approval",
      out1 && out1.ok === false && out1.code === "approval_required" && Boolean(out1.approvalId),
      JSON.stringify(out1 ?? {}).slice(0, 200),
    );
    // The reason shown on the approval card must be true for a platform tool:
    // suspending an institution changes no published or graded data.
    ok(
      "H7a2 the approval reason fits a platform operation (no claim about published or graded data)",
      /sensitive platform operation/.test(String(out1?.detail ?? "")) && !/published or graded/.test(String(out1?.detail ?? "")),
      String(out1?.detail ?? "").slice(0, 200),
    );
    ok("H7b nothing was changed before the approval", executedWrites.length === 0, JSON.stringify(executedWrites));

    // The approver approves (the queue decision), then the run completes.
    const approvalRow = approvals[0];
    ok(
      "H7c the approval is recorded in the queue",
      approvalRow && approvalRow.tool_name === "set_institution_status",
      JSON.stringify(approvalRow ?? {}).slice(0, 160),
    );
    if (approvalRow) approvalRow.status = "approved";
    const run2 = await planner.runInstruction("Suspend Oak School.", { ...deps(), approvalId: approvalRow?.id });
    const out2 = run2.outcomes[0];
    ok(
      "H7d the approved claim executes exactly the approved operation",
      out2 && out2.ok === true && executedWrites.includes("organizations:suspended"),
      JSON.stringify({ out2: out2 && { ok: out2.ok, code: out2.code }, executedWrites }).slice(0, 200),
    );

    // H8 — approving from the chat runs the step that was approved, even when
    // the model would plan the request differently the second time. Live run
    // 50266641426 (D9): the re-plan held no publish, so an approved operation
    // never ran and nobody was told.
    const { runConversationTurn } = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
    const scriptedPlans = (...replies) => {
      const calls = { n: 0 };
      const transport = async () => replies[Math.min(calls.n++, replies.length - 1)];
      return { transport, calls };
    };
    const SUSPEND = '{"steps": [{"tool": "set_institution_status", "args": {"name": "Oak School", "status": "suspended"}, "why": "the user asked"}], "refusal": ""}';
    const PROSE = "Je vais d'abord vérifier le statut de l'établissement avant de le suspendre.";
    const reset = () => {
      approvals.length = 0;
      executedWrites.length = 0;
    };

    {
      reset();
      const model = scriptedPlans(SUSPEND, PROSE);
      const d = () => ({ ...deps(), modelTransport: model.transport });
      const t1 = await runConversationTurn(conversation.newConversation(), "Suspend Oak School.", d());
      const heldAfter1 = t1.state.held ?? [];
      ok(
        "H8a the step held for approval is remembered in the conversation (tool + exact args)",
        heldAfter1.length === 1 && heldAfter1[0].approvalId === approvals[0]?.id && heldAfter1[0].tool === "set_institution_status" && heldAfter1[0].args.name === "Oak School" && executedWrites.length === 0,
        JSON.stringify(heldAfter1),
      );
      // The held step survives the browser round trip.
      const wire = JSON.parse(JSON.stringify(conversation.serializeConversation(t1.state)));
      const back = conversation.deserialiseConversation(wire);
      ok("H8b the held step survives serialisation to the browser and back", JSON.stringify(back.held) === JSON.stringify(heldAfter1), JSON.stringify(back.held));
      approvals[0].status = "approved";
      const callsBefore = model.calls.n;
      const t2 = await runConversationTurn(back, "Suspend Oak School.", { ...d(), approvalId: approvals[0].id });
      const out = t2.run.outcomes[0];
      ok(
        "H8c approving runs the held step although the model would now plan differently — no new planning call",
        out?.ok === true && executedWrites.includes("organizations:suspended") && model.calls.n === callsBefore,
        JSON.stringify({ out: out && { ok: out.ok, code: out.code, detail: out.detail }, executedWrites, plannerCalls: model.calls.n - callsBefore }).slice(0, 260),
      );
      ok("H8d once resumed, the held step is forgotten (one approval, one execution)", (t2.state.held ?? []).length === 0, JSON.stringify(t2.state.held));
    }

    {
      // A modified held step (here the browser's copy) is refused, not run.
      reset();
      const model = scriptedPlans(SUSPEND);
      const d = () => ({ ...deps(), modelTransport: model.transport });
      const t1 = await runConversationTurn(conversation.newConversation(), "Suspend Oak School.", d());
      approvals[0].status = "approved";
      const tampered = { ...t1.state, held: [{ ...t1.state.held[0], args: { name: "Oak School", status: "archived" } }] };
      let refused = "";
      try {
        const t2 = await runConversationTurn(tampered, "Suspend Oak School.", { ...d(), approvalId: approvals[0].id });
        const o = t2.run.outcomes[0];
        refused = o && !o.ok ? `${o.code}: ${o.detail}` : `EXECUTED: ${JSON.stringify(o)}`;
      } catch (error) {
        refused = `${error?.code}: ${error?.message}`;
      }
      ok(
        "H8e a held step whose arguments differ from what was approved is refused — nothing executes",
        /approval_required: .*different details/.test(refused) && executedWrites.length === 0,
        `${refused.slice(0, 160)}; writes=${JSON.stringify(executedWrites)}`,
      );
    }

    {
      // Without a held step (an older browser state, the agents page): the
      // re-plan has no approved step — say so instead of staying silent.
      reset();
      const model = scriptedPlans(SUSPEND, PROSE);
      const d = () => ({ ...deps(), modelTransport: model.transport });
      await planner.runInstruction("Suspend Oak School.", d());
      approvals[0].status = "approved";
      const run = await planner.runInstruction("Suspend Oak School.", { ...d(), approvalId: approvals[0].id });
      ok(
        "H8f no held step and a re-plan without the approved operation → the reply says it was not run",
        run.outcomes.length === 0 && /approved operation \("set_institution_status"\) was not run/.test(run.plan.refusal ?? "") && executedWrites.length === 0,
        (run.plan.refusal ?? "").slice(0, 200),
      );
      approvals[0].consumed_at = new Date().toISOString();
      const replay = await planner.runInstruction("Suspend Oak School.", { ...d(), approvalId: approvals[0].id });
      ok("H8g after the approval was used, a re-plan without the operation says it already ran once", /already been used: the approved operation \("set_institution_status"\) ran once/.test(replay.plan.refusal ?? ""), (replay.plan.refusal ?? "").slice(0, 200));
    }

    {
      // Malformed held entries from the browser are dropped, never trusted.
      const back = conversation.deserialiseConversation({
        id: "c1",
        title: "",
        turns: [],
        pending: null,
        language: "fr",
        held: [
          { approvalId: "appr-9", tool: "set_institution_status", args: { name: "Oak School" } },
          { approvalId: "appr-1'; drop table", tool: "set_institution_status", args: {} },
          { approvalId: "appr-2", tool: "Set_Status<script>", args: {} },
          { approvalId: "appr-3", tool: "publish_examination", args: ["not", "an", "object"] },
          null,
        ],
      });
      ok("H8h malformed held entries from the browser are dropped", back.held.length === 1 && back.held[0].approvalId === "appr-9", JSON.stringify(back.held));
    }
  }
}

/* ── Part I: the attachment pipeline (real files, honest outcomes) ─────── */
{
  console.log("I. Attachment pipeline: PDF text, scans, corruption, file-only turns");
  const { PDFDocument, StandardFonts } = repoRequire("pdf-lib");
  const zlibMod = repoRequire("zlib");

  const makeTextPdf = async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595, 842]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText("Fractions and equations. Exercise 1: 1/2 + 1/4 = ?", { x: 60, y: 700, size: 18, font });
    page.drawText("Exercise 2: Solve 2x + 5 = 13.", { x: 60, y: 650, size: 18, font });
    return Buffer.from(await pdf.save());
  };

  // A scanner's output: a page whose only content is a raster image.
  const makeScanPdf = async () => {
    const crcTable = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })();
    const crc32 = (buf) => {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (type, data) => {
      const out = Buffer.alloc(12 + data.length);
      out.writeUInt32BE(data.length, 0);
      out.write(type, 4, "latin1");
      data.copy(out, 8);
      out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
      return out;
    };
    const W = 200;
    const H = 120;
    const raw = Buffer.alloc(H * (1 + W * 3));
    for (let y = 0; y < H; y += 1) {
      const row = y * (1 + W * 3);
      raw[row] = 0;
      for (let x = 0; x < W; x += 1) {
        raw[row + 1 + x * 3] = 220;
        raw[row + 1 + x * 3 + 1] = 40;
        raw[row + 1 + x * 3 + 2] = 40;
      }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(W, 0);
    ihdr.writeUInt32BE(H, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr),
      chunk("IDAT", zlibMod.deflateSync(raw)),
      chunk("IEND", Buffer.alloc(0)),
    ]);
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595, 842]);
    page.drawImage(await pdf.embedPng(png), { x: 100, y: 300, width: 400, height: 240 });
    return Buffer.from(await pdf.save());
  };

  // I1 — a text PDF's real words reach the model.
  {
    const result = await decodeAttachment({
      name: "exercises.pdf",
      mime: "application/pdf",
      dataBase64: (await makeTextPdf()).toString("base64"),
    });
    ok("I1a a text PDF is really extracted", /Fractions and equations/.test(result.text ?? "") && /2x \+ 5/.test(result.text ?? ""), result.note);
    ok("I1b the note states what was extracted", /characters extracted/.test(result.note), result.note);
  }

  // I2 — a scanned PDF becomes page images for vision, never a dead end.
  {
    const result = await decodeAttachment({
      name: "scan.pdf",
      mime: "application/pdf",
      dataBase64: (await makeScanPdf()).toString("base64"),
    });
    ok("I2a a scan yields its page image", (result.pageImages ?? []).length === 1, result.note);
    ok(
      "I2b the page image is a real PNG data URI",
      result.pageImages?.[0]?.dataUri?.startsWith("data:image/png;base64,") &&
        Buffer.from(result.pageImages[0].dataUri.split(",")[1], "base64").subarray(1, 4).toString("latin1") === "PNG",
    );
    ok("I2c the note is truthful about the scan", /no text layer/.test(result.note), result.note);
  }

  // I3 — a corrupt file is refused honestly, never silently "read".
  {
    const bogus = Buffer.from("%PDF-1.7\nthis is not really a pdf structure at all");
    let error = null;
    try {
      await decodeAttachment({ name: "broken.pdf", mime: "application/pdf", dataBase64: bogus.toString("base64") });
    } catch (e) {
      error = e;
    }
    ok("I3a a corrupt PDF raises an AttachmentError of kind corrupt", error instanceof AttachmentError && error.kind === "corrupt", String(error));
    ok("I3b the message is honest and actionable", /could not be read/.test(error?.message ?? ""), error?.message ?? "");
    ok("I3c never claims the file was attached to the model when it was not", /Nothing was attached/.test(error?.message ?? ""), error?.message ?? "");
  }

  // I4 — scanned pages become ordinary image attachments downstream.
  {
    const result = await decodeAttachment({
      name: "scan.pdf",
      mime: "application/pdf",
      dataBase64: (await makeScanPdf()).toString("base64"),
    });
    const expanded = attachments.expandScannedPages([result]);
    ok("I4a the page image becomes an image attachment", expanded.length === 2 && expanded[0].kind === "image" && expanded[0].dataUri?.startsWith("data:image/png;base64,"), JSON.stringify(expanded.map((e) => ({ name: e.name, kind: e.kind }))));
    ok("I4b the document entry survives with its note", expanded[1].kind === "document" && /no text layer/.test(expanded[1].note), expanded[1].note);
    const images = conversation.collectAttachmentImages([], [{ role: "user", text: "scan", attachments: expanded.map((e) => ({ name: e.name, kind: e.kind, note: e.note, text: e.text, dataUri: e.dataUri })) }]);
    ok("I4c the page image reaches the vision request", images.length === 1 && images[0].startsWith("data:image/png;base64,"), `images=${images.length}`);
  }

  // I5 — a file with no message is analysed and one question is asked.
  {
    const doc = { name: "devoirs.pdf", kind: "document", note: "document, 4,200 characters extracted", text: "Exercice 1 : Calculer 3/4 + 2/5. Exercice 2 : Résoudre 2x + 5 = 13." };
    let captured = "";
    const analyseTransport = async ({ user }) => {
      captured = String(user);
      return '{"steps": [], "refusal": "Your document contains 20 mathematics exercises on fractions and equations, at a Grade 4 level. What would you like me to do with them?"}';
    };
    const plan = await planner.planInstruction("", {
      admin: fakeAdmin({}),
      supabase: fakeAdmin({}),
      actor: { kind: "human", userId: USER, userEmail: "teacher@evalora.app" },
      scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
      settings: engine.DEFAULT_AI_SETTINGS,
      hasPermission: async () => true,
      env: { ARENA_API_KEY: "test-key", CORE_PROVIDER: "arena", CORE_MODEL: "test-model" },
      catalog: { classes: [], subjects: [] },
      attachments: [doc],
      modelTransport: analyseTransport,
    });
    ok("I5a a file-only turn gets a faithful answer and a question", (plan.steps ?? []).length === 0 && /\?/.test(plan.refusal ?? ""), JSON.stringify(plan).slice(0, 220));
    ok("I5b the model saw the real file content", captured.includes("Exercice 1") && captured.includes("<attachments>"), captured.slice(0, 120));
    ok("I5c no permission talk for a file-only turn", !/permissions do not allow|get_org_context/i.test(plan.refusal ?? ""), plan.refusal ?? "");
    // No provider at all: still an honest, useful reply — never a deflection.
    const canned = await planner.planInstruction("", {
      admin: fakeAdmin({}),
      supabase: fakeAdmin({}),
      actor: { kind: "human", userId: USER, userEmail: "teacher@evalora.app" },
      scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
      settings: engine.DEFAULT_AI_SETTINGS,
      hasPermission: async () => true,
      env: {},
      catalog: { classes: [], subjects: [] },
      attachments: [doc],
    });
    ok("I5d without a model the reply still offers the next step", (canned.steps ?? []).length === 0 && /received your file/i.test(canned.refusal ?? ""), canned.refusal ?? "");
  }

  // I6 — follow-up turns keep the newest document readable in context.
  {
    const longDoc = "START-OF-DOC " + "fractions, equations, proportions ".repeat(300) + " END-OF-DOC";
    const block = conversation.renderConversationBlock([
      { role: "user", text: "here is the file", attachments: [{ name: "old.pdf", kind: "document", note: "old", text: "OLD-DOC-MARKER ".repeat(200) }] },
      { role: "assistant", text: "I have read it." },
      { role: "user", text: "and this one", attachments: [{ name: "new.pdf", kind: "document", note: "new", text: longDoc }] },
      { role: "assistant", text: "What should I do with it?" },
    ]);
    ok("I6a the newest document stays substantially readable", block.includes("START-OF-DOC") && block.includes("END-OF-DOC"), `len=${block.length}`);
    ok("I6b an older document keeps only a short excerpt", (block.match(/OLD-DOC-MARKER/g) ?? []).length > 0 && block.indexOf("END-OF-DOC") > block.indexOf("OLD-DOC-MARKER"));
  }

  // I7 — cycle 4: real Word, PowerPoint and spreadsheet attachments are
  // really read — their actual content, not their filenames.
  {
    const { renderDocumentDocx } = requireCompiled(path.join(outDir, "out/lib/ai/production/docxWriter.js"));
    const { renderDocumentXlsx } = requireCompiled(path.join(outDir, "out/lib/ai/production/xlsxWriter.js"));
    const { renderDocumentPptx } = requireCompiled(path.join(outDir, "out/lib/ai/production/pptxWriter.js"));
    const spec = {
      title: "Cours sur les fractions",
      sections: [
        {
          heading: "Objectifs du cours",
          blocks: [
            { kind: "paragraph", text: "Comprendre les fractions équivalentes et comparer deux fractions à l'aide de schémas et de nombres pairs. L'élève doit expliquer sa démarche à l'écrit." },
          ],
        },
        {
          heading: "Exercices",
          blocks: [
            { kind: "table", rows: [["Exercice", "Consigne"], ["1", "Simplifier la fraction 6/8."], ["2", "Comparer 3/5 et 4/7."]] },
          ],
        },
      ],
    };

    const docx = await renderDocumentDocx(spec, { dateLabel: "18 décembre 2026" });
    const fromDocx = await decodeAttachment({
      name: "cours-fractions.docx",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      dataBase64: Buffer.from(docx.bytes).toString("base64"),
    });
    ok(
      "I7a a DOCX attachment yields its real body text",
      /Objectifs du cours/.test(fromDocx.text ?? "") && /6\/8/.test(fromDocx.text ?? ""),
      fromDocx.note,
    );
    ok("I7b the DOCX note is truthful", /characters extracted/.test(fromDocx.note), fromDocx.note);

    const pptx = await renderDocumentPptx(spec);
    const fromPptx = await decodeAttachment({
      name: "cours-fractions.pptx",
      mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      dataBase64: Buffer.from(pptx.bytes).toString("base64"),
    });
    ok(
      "I7c a PPTX attachment yields its real slide text",
      /Objectifs du cours/.test(fromPptx.text ?? "") && /Comparer 3\/5 et 4\/7/.test(fromPptx.text ?? ""),
      fromPptx.note,
    );
    ok("I7d the PPTX note is truthful", /characters extracted/.test(fromPptx.note), fromPptx.note);

    const xlsx = renderDocumentXlsx(spec, { dateLabel: "18 décembre 2026" });
    const fromXlsx = await decodeAttachment({
      name: "cours-fractions.xlsx",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      dataBase64: Buffer.from(xlsx.bytes).toString("base64"),
    });
    ok(
      "I7e an XLSX attachment yields its real cells",
      /Simplifier la fraction 6\/8/.test(fromXlsx.text ?? "") && /Comparer 3\/5 et 4\/7/.test(fromXlsx.text ?? ""),
      fromXlsx.note,
    );
    ok("I7f the XLSX note is truthful", /characters extracted/.test(fromXlsx.note), fromXlsx.note);
  }
}

console.log("\ntest-ai-multimodal (with F+G+H+I): done.");
