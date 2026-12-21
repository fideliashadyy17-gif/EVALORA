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
  "download route retrieves the PDF from storage BEFORE consuming the allowance",
  downloadRoute.indexOf('storage.from(DOC_BUCKET).download') < downloadRoute.indexOf('admin.rpc("consume_certificate_public_download"'),
);
check(
  // The order that matters is in the handler: the consume RPC runs, then the
  // main path calls `servePdf(bytes, …)`. The helper's own `new NextResponse`
  // sits near the top of the file, so matching on it would compare the helper
  // definition against the RPC instead of the two calls.
  "download route serves bytes only AFTER a successful consume",
  downloadRoute.indexOf('admin.rpc("consume_certificate_public_download"') < downloadRoute.indexOf("return servePdf(bytes,"),
);
check(
  "storage failures return a JSON error before any consume call",
  downloadRoute.indexOf("The certificate file is temporarily unavailable") < downloadRoute.indexOf('admin.rpc("consume_certificate_public_download"'),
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
check("successes are not counted as abuse (no recordAuthFailure between consume and serve)", (() => {
  const consumeAt = downloadRoute.indexOf('admin.rpc("consume_certificate_public_download"');
  const serveAt = downloadRoute.indexOf("return servePdf(bytes,");
  return consumeAt >= 0 && serveAt > consumeAt && !downloadRoute.slice(consumeAt, serveAt).includes("recordAuthFailure");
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


// ── Behavioral: retrieve-before-consume against a stubbed Supabase ───────
// The real route handlers run in-process; every network call is intercepted
// so storage failures, successful downloads, second attempts, and two
// simultaneous requests can be driven deterministically.
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test-key";

{
  const { registerHooks } = await import("node:module");
  const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "next/server") {
        return {
          url: stub(
            'export class NextResponse extends Response { static json(body, init = {}) { const headers = new Headers(init.headers); if (!headers.has("content-type")) headers.set("content-type", "application/json"); return new NextResponse(JSON.stringify(body), { ...init, headers }); } }',
          ),
          shortCircuit: true,
        };
      }
      if (specifier === "next/headers") {
        return {
          url: stub(
            'export async function cookies() { throw new Error("cookies() unavailable in unit tests"); }' +
              'export async function headers() { throw new Error("headers() unavailable in unit tests"); }',
          ),
          shortCircuit: true,
        };
      }
      // The route's import chain reaches src/lib/auth.ts, which imports
      // next/navigation — a subpath Node's ESM resolver cannot load on its own
      // (only the Next bundler maps it). The download handler never redirects;
      // the stub throws so an accidental redirect fails loudly instead of
      // being swallowed.
      if (specifier === "next/navigation") {
        return {
          url: stub(
            'export function redirect(url) { const err = new Error("NEXT_REDIRECT: " + url); err.digest = url; throw err; }' +
              'export function notFound() { const err = new Error("NEXT_NOT_FOUND"); err.digest = "NEXT_NOT_FOUND"; throw err; }' +
              'export function permanentRedirect(url) { return redirect(url); }' +
              'export function useRouter() { throw new Error("useRouter unavailable in unit tests"); }' +
              'export function usePathname() { throw new Error("usePathname unavailable in unit tests"); }' +
              'export function useSearchParams() { throw new Error("useSearchParams unavailable in unit tests"); }',
          ),
          shortCircuit: true,
        };
      }
      return nextResolve(specifier, context);
    },
  });

  const { POST: downloadPOST } = await import("../src/app/api/public/certificates/download/route.ts");
  const { POST: verifyPOST } = await import("../src/app/api/public/certificates/verify/route.ts");

  const NUM = "EVAL-OAK-2027-COMP-000001";
  const ORG = "11111111-1111-1111-1111-111111111111";
  const scenario = { used: false, storageFails: false, consumeCalls: 0, consumeOk: 0 };
  const row = () => ({
    id: "cert-1",
    organization_id: ORG,
    certificate_number: NUM,
    student_name: "Ama Mensah",
    competition_name: "Science Quiz",
    phase_title: "Grand Final",
    distinction: "Champion",
    score: 92,
    rank: 1,
    issued_at: "2027-01-05T00:00:00Z",
    status: scenario.used ? "publicly_downloaded" : "issued",
    public_download_used_at: scenario.used ? "2027-01-06T00:00:00Z" : null,
    pdf_path: "org/file.pdf",
  });
  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const objectMode = (init) =>
    String(new Headers(init?.headers).get("accept") ?? "").includes("vnd.pgrst.object");

  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/rpc/security_rate_limit")) return json({ code: "PGRST202", message: "not found" }, 404);
    if (url.includes("/rpc/consume_certificate_public_download")) {
      scenario.consumeCalls++;
      if (scenario.used) {
        return json([{ certificate_id: "cert-1", organization_id: ORG, number: NUM, result: "already_used", pdf_path: null }]);
      }
      scenario.used = true;
      scenario.consumeOk++;
      return json([{ certificate_id: "cert-1", organization_id: ORG, number: NUM, result: "ok", pdf_path: "org/file.pdf" }]);
    }
    if (url.includes("/rest/v1/certificates?")) {
      const r = row();
      if (objectMode(init)) return r ? json(r) : json({ message: "no rows" }, 406);
      return json(r ? [r] : []);
    }
    if (url.includes("/rest/v1/certificate_settings?")) {
      const s = { public_download_enabled: true };
      return objectMode(init) ? json(s) : json([s]);
    }
    if (url.includes("/storage/v1/object/")) {
      if (scenario.storageFails) return new Response("NoSuchKey", { status: 404 });
      return new Response("%PDF-1.4 test-certificate", { status: 200 });
    }
    if (url.includes("/rest/v1/certificate_audit_events")) return json({}, 201);
    return json({}, 200);
  };

  let ipCounter = 0;
  const post = (handler, body) =>
    handler(
      new Request("http://local/api/x", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": `203.0.113.${++ipCounter}` },
        body: JSON.stringify(body),
      }),
    );

  try {
    // 1) Storage failure must NOT consume the allowance.
    scenario.storageFails = true;
    const failRes = await post(downloadPOST, { number: NUM });
    const failBody = await failRes.json();
    check(
      "storage failure → JSON error with a message (never an empty 500)",
      failRes.status === 500 && typeof failBody.error === "string" && failBody.error.length > 0,
    );
    check(
      "storage failure does NOT consume the one-time allowance",
      scenario.consumeCalls === 0 && scenario.used === false,
    );
    scenario.storageFails = false;

    // 2) Successful download consumes the allowance exactly once.
    const okRes = await post(downloadPOST, { number: NUM });
    const okText = await okRes.text();
    check("successful download → 200 with the actual PDF bytes", okRes.status === 200 && okText.startsWith("%PDF"));
    check(
      "successful download consumes the allowance exactly once",
      scenario.consumeCalls === 1 && scenario.consumeOk === 1 && scenario.used === true,
    );
    check(
      "PDF response carries attachment + no-store headers",
      (okRes.headers.get("content-disposition") ?? "").includes("attachment") &&
        (okRes.headers.get("cache-control") ?? "").includes("no-store") &&
        (okRes.headers.get("content-type") ?? "").includes("application/pdf"),
    );

    // 3) Second download is rejected without re-consuming.
    const again = await post(downloadPOST, { number: NUM });
    const againBody = await again.json();
    check("second download → 409 already_used", again.status === 409 && againBody.reason === "already_used");
    check("second download does not re-consume", scenario.consumeCalls === 1);

    // 4) Two simultaneous requests must not both succeed.
    scenario.used = false;
    scenario.consumeCalls = 0;
    scenario.consumeOk = 0;
    const [r1, r2] = await Promise.all([
      post(downloadPOST, { number: NUM }),
      post(downloadPOST, { number: NUM }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    check(
      "two simultaneous requests → exactly one 200 and one 409",
      statuses[0] === 200 && statuses[1] === 409,
    );
    check(
      "concurrent winner consumes the allowance exactly once",
      scenario.consumeOk === 1 && scenario.consumeCalls >= 1 && scenario.consumeCalls <= 2,
    );

    // 5) Verification remains available after the allowance is consumed.
    scenario.used = true;
    const vRes = await post(verifyPOST, { number: NUM });
    const vBody = await vRes.json();
    check(
      "verification still works after the allowance is consumed",
      vRes.status === 200 && vBody.found === true,
    );
    check(
      "verify after download reports download_used without leaking the storage path",
      vBody.certificate?.download_used === true && !JSON.stringify(vBody).includes("org/file.pdf"),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
}

console.log(`certificates public portal: ${results.filter((r) => r.passed).length}/${results.length} checks passed`);
for (const r of results.filter((r) => !r.passed)) console.error(`  ✗ ${r.name}`);
