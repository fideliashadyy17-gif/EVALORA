// Public verification portal contracts: one-time download enforcement,
// reprint never resets the counter, minimal PII, rate limiting, and
// tenant-scoped admin routes.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const results = [];
const root = new URL("../", import.meta.url);
const file = (p) => readFile(new URL(p, root), "utf8");
function check(name, condition) {
  results.push({ name, passed: Boolean(condition) });
  assert.ok(condition, name);
}

const downloadRoute = await file("src/app/api/public/certificates/download/route.ts");
const verifyRoute = await file("src/app/api/public/certificates/verify/route.ts");
const reprintRoute = await file("src/app/api/certificates/[id]/reprint/route.ts");
const assetRoute = await file("src/app/api/certificates/asset/route.ts");
const verifyClient = await file("src/components/certificates/VerifyCertificateClient.tsx");
const landing = await file("src/app/page.tsx");
const migration = await file("supabase/migrations/20261218220000_competition_certificates.sql");

const { verifyCertificatePublic } = await import("../src/lib/certificates/store.ts");

// ── One-time download: server-side atomic gate ───────────────────────────
check("download route calls the consume RPC", downloadRoute.includes("consume_certificate_public_download"));
check(
  "download route consumes BEFORE streaming the PDF (allow then serve)",
  downloadRoute.indexOf("consume_certificate_public_download") < downloadRoute.indexOf("storage.from(DOC_BUCKET).download"),
);
check(
  "download route never writes used_at itself (only Postgres flips it)",
  !/public_download_used_at\s*=/.test(downloadRoute),
);
check("already_used → 409 with explanation", downloadRoute.includes('"already_used"') && downloadRoute.includes("409"));
check("revoked → 410", downloadRoute.includes('"revoked"') && downloadRoute.includes("410"));
check("denied attempts are audited", downloadRoute.includes("public_download_denied"));
check("denied attempts feed the distributed rate budgets", downloadRoute.includes("recordAuthFailure"));
check("malformed numbers rejected before DB work", downloadRoute.includes("noteProtocolRejection") && downloadRoute.includes("normalizeCertificateNumber"));
check("route is rate-limited via isThrottled", downloadRoute.includes("isThrottled"));
check("rate limits are fail-closed (throttled → 429)", downloadRoute.includes("tooManyRequests"));
check("successes are not counted as abuse (no recordAuthFailure on ok path)", (() => {
  const okPath = downloadRoute.slice(downloadRoute.indexOf('result.result !== "ok"'));
  const streamPath = okPath.slice(okPath.indexOf("const { data: blob"));
  return !streamPath.includes("recordAuthFailure");
})());
check("public download sets attachment disposition", downloadRoute.includes("attachment; filename"));
check("public download response is no-store", downloadRoute.includes("no-store"));

// ── Verify ≠ download ────────────────────────────────────────────────────
check("verify route never touches the consume RPC", !verifyRoute.includes("consume_certificate_public_download"));
check("verify route never streams a PDF", !verifyRoute.includes("DOC_BUCKET"));
check("verify route is rate-limited", verifyRoute.includes("isThrottled") && verifyRoute.includes("tooManyRequests"));
check("verify counts exactly one failure path (not-found)", (verifyRoute.match(/await recordAuthFailure/g) ?? []).length === 1);
check("verify not-found probes are counted", verifyRoute.includes("recordAuthFailure"));

// ── Minimal PII exposure ─────────────────────────────────────────────────
function fakeAdminFor(row) {
  return {
    from(table) {
      const chain = {
        select() { return chain; },
        eq() { return chain; },
        maybeSingle() {
          if (table === "certificates") return Promise.resolve({ data: row });
          if (table === "certificate_settings") return Promise.resolve({ data: { public_download_enabled: true } });
          return Promise.resolve({ data: null });
        },
      };
      return chain;
    },
  };
}

const sample = {
  certificate_number: "EVAL-OAK-2027-COMP-000001",
  organization_id: "11111111-1111-1111-1111-111111111111",
  student_name: "Ama Mensah",
  competition_name: "Science Quiz",
  phase_title: "Grand Final",
  distinction: "Champion",
  score: 92,
  rank: 1,
  issued_at: "2027-01-05T00:00:00Z",
  status: "issued",
  public_download_used_at: null,
  pdf_path: "org/file.pdf",
};

const publicView = await verifyCertificatePublic(fakeAdminFor(sample), "EVAL-OAK-2027-COMP-000001");
check("public verify returns authenticity fields", publicView.found && publicView.competition === "Science Quiz" && publicView.distinction === "Champion");
check("student name is masked (first name + bullets)", publicView.student_masked === "Ama M" + "•".repeat(5));
check("public view does not expose raw storage path", !JSON.stringify(publicView).includes("org/file.pdf"));
check("public view exposes download availability", publicView.download_enabled === true && publicView.download_used === false);

const revokedView = await verifyCertificatePublic(fakeAdminFor({ ...sample, status: "revoked" }), "EVAL-OAK-2027-COMP-000001");
check("revoked certificate is flagged on the public view", revokedView.revoced === true || revokedView.status === "revoked");
check("revoked certificate disables public download", revokedView.download_enabled === false);

const usedView = await verifyCertificatePublic(fakeAdminFor({ ...sample, public_download_used_at: "2027-01-06T00:00:00Z" }), "X");
check("used download reported without blocking verification", usedView.found && usedView.download_used === true);

// ── Admin reprint: logged, never resets the counter ──────────────────────
check("reprint route writes a reprint audit event", reprintRoute.includes('"reprint"'));
check("reprint route never touches public_download_used_at", !/public_download_used_at\s*=/.test(reprintRoute));
check("reprint route never touches public_download_count", !/public_download_count\s*=/.test(reprintRoute));
check("reprint is allowed regardless of download state", !reprintRoute.includes("already_used"));

// ── Tenant scoping on admin routes ───────────────────────────────────────
check("asset route enforces org path prefix", assetRoute.includes("startsWith(`${auth.value.org.id}/`)"));
check("asset route issues short-lived signed URLs", assetRoute.includes("createSignedUrl"));

const registryRoute = await file("src/app/api/certificates/registry/route.ts");
check("registry filters by organization_id", registryRoute.includes('eq("organization_id", auth.value.org.id)'));
const templatesRoute = await file("src/app/api/certificates/templates/route.ts");
check("templates list filters by organization_id", templatesRoute.includes('eq("organization_id", auth.value.org.id)'));

// ── RBAC on every certificate API route ──────────────────────────────────
const routeFiles = [
  "src/app/api/certificates/settings/route.ts",
  "src/app/api/certificates/sources/route.ts",
  "src/app/api/certificates/leaderboard/route.ts",
  "src/app/api/certificates/templates/route.ts",
  "src/app/api/certificates/templates/[id]/route.ts",
  "src/app/api/certificates/templates/[id]/duplicate/route.ts",
  "src/app/api/certificates/batches/route.ts",
  "src/app/api/certificates/batches/[id]/route.ts",
  "src/app/api/certificates/batches/[id]/preprint/route.ts",
  "src/app/api/certificates/batches/[id]/complete/route.ts",
  "src/app/api/certificates/batches/[id]/overlay/route.ts",
  "src/app/api/certificates/live/route.ts",
  "src/app/api/certificates/registry/route.ts",
  "src/app/api/certificates/asset/route.ts",
  "src/app/api/certificates/[id]/route.ts",
  "src/app/api/certificates/[id]/pdf/route.ts",
  "src/app/api/certificates/[id]/overlay/route.ts",
  "src/app/api/certificates/[id]/print/route.ts",
  "src/app/api/certificates/[id]/reprint/route.ts",
  "src/app/api/certificates/[id]/revoke/route.ts",
  "src/app/api/certificates/[id]/photo/route.ts",
  "src/app/api/certificates/settings/signature/route.ts",
];
for (const route of routeFiles) {
  const source = await file(route);
  check(`${route.replace("src/app/api/", "")} requires certificate RBAC`, source.includes("requireCertificateAccess"));
}

// ── Public surfaces exist and are linked ─────────────────────────────────
check("verify page exists", (await file("src/app/verify-certificate/page.tsx")).includes("VerifyCertificateClient"));
check("landing hero links to verification", landing.includes('href="/verify-certificate"'));
check("landing footer links to verification", /links: \[[\s\S]*?verify-certificate/.test(landing));
check("client download is one-shot aware", verifyClient.includes("one-time") || verifyClient.includes("one public download"));
check("client verify masks nothing locally (server masks)", !verifyClient.includes("student_name"));

// ── Migration: counter semantics ─────────────────────────────────────────
check("public_download_count only increments", /public_download_count\s*=\s*public_download_count\s*\+\s*1/i.test(migration));
check("consume never decrements or resets the counter", !/public_download_count\s*=/i.test(migration.replace(/public_download_count\s*=\s*public_download_count\s*\+\s*1/gi, "")));

console.log(`certificates public portal: ${results.filter((r) => r.passed).length}/${results.length} checks passed`);
for (const r of results.filter((r) => !r.passed)) console.error(`  ✗ ${r.name}`);
