// test-security-migrations.mjs
//
// Static security gates for the 2026-12-12 hardening migrations and for the
// credential routes they protect. These assertions fail CI if a future change
// re-opens the anonymous AI-agent actor-spoofing chain, drops the actor
// binding, disables RLS on the new security tables, or unwires rate limiting.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let checks = 0;
const pass = (m) => { checks += 1; console.log(`  ✓ ${m}`); };

const hardening = readFileSync("supabase/migrations/20261212120000_security_hardening_2026_12_12.sql", "utf8");
const monitoring = readFileSync("supabase/migrations/20261212123000_security_privilege_monitoring.sql", "utf8");
const viewIsolation = readFileSync("supabase/migrations/20261212130000_security_view_invoker_isolation.sql", "utf8");

// 1. AI agent credential functions must be service_role-only AND actor-bound.
for (const fn of ["ai_agent_can_manage", "ai_revoke_agent", "ai_rotate_agent_token"]) {
  assert(
    new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated`).test(hardening),
    `${fn} EXECUTE revoked from PUBLIC/anon/authenticated`,
  );
  assert(
    new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO service_role`).test(hardening),
    `${fn} EXECUTE restricted to service_role`,
  );
}
assert(
  !/v_actor\s+uuid\s*:=\s*coalesce\(p_actor_id,\s*auth\.uid\(\)\)/.test(hardening),
  "no SECURITY DEFINER AI function may blindly trust coalesce(p_actor_id, auth.uid())",
);
assert(
  (hardening.match(/p_actor_id IS NOT NULL AND p_actor_id <> auth\.uid\(\)/g) ?? []).length === 2,
  "both write functions reject a forged p_actor_id",
);
assert(
  /session_user IN \('postgres', 'supabase_admin', 'service_role'\)/.test(hardening) &&
    !/IF current_user IN \('service_role'/.test(hardening),
  "service-role detection uses signed JWT claims + session_user, never current_user inside SECURITY DEFINER",
);
pass("AI-agent actor-spoofing chain is closed at both ACL and function-body layers");

// 2. Exposed archive / arbitrary-SQL helper / TRUNCATE privilege.
assert(/g5_test_residue_archive ENABLE ROW LEVEL SECURITY/.test(hardening));
assert(/REVOKE ALL ON TABLE public\.g5_test_residue_archive FROM PUBLIC, anon, authenticated/.test(hardening));
assert(/DROP FUNCTION public\.test_as_user\(uuid, text\)/.test(hardening));
assert(/REVOKE TRUNCATE, TRIGGER ON TABLE public\.%I FROM PUBLIC, anon, authenticated/.test(hardening));
assert(/ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, TRIGGER ON TABLES FROM authenticated/.test(hardening));
pass("archive RLS, test_as_user removal and TRUNCATE/TRIGGER revocation are codified");

// 3. Rate-limit infrastructure is locked down.
assert(/CREATE TABLE IF NOT EXISTS public\.security_rate_limits/.test(hardening));
assert(/security_rate_limits ENABLE ROW LEVEL SECURITY/.test(hardening));
assert(/REVOKE ALL ON FUNCTION public\.security_rate_limit\(text, integer, integer, boolean\) FROM PUBLIC, anon, authenticated/.test(hardening));
assert(!/CREATE POLICY.*security_rate_limits/i.test(hardening), "no client-facing RLS policy on raw counters");
pass("security_rate_limits is service-role only with RLS and no client policy");

// 4. Privilege-change monitoring trigger & append-only audit trail.
assert(/AFTER UPDATE OF platform_role, is_primary, status ON public\.profiles/.test(monitoring));
assert(/'security\.privilege_changed'/.test(monitoring));
assert(/REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public\.audit_logs FROM PUBLIC, anon, authenticated/.test(monitoring));
assert(!/password|access_token|refresh_token|email/i.test(monitoring.match(/jsonb_build_object\([\s\S]*?\)\s*\);/)?.[0] ?? ""), "privilege alert payload carries no PII/secrets");
pass("out-of-band privilege changes raise a tamper-evident, secret-free alert");

// 5. Every credential route enforces burst + distributed throttling and
//    records failures without logging credential material.
const guardedRoutes = [
  "src/app/api/exam/access/route.ts",
  "src/app/api/exam/link-access/route.ts",
  "src/app/api/live/join/route.ts",
  "src/app/api/retake/access/route.ts",
];
for (const route of guardedRoutes) {
  const source = readFileSync(route, "utf8");
  assert(source.includes('from "@/lib/security/rateLimit"'), `${route} imports the abuse guard`);
  assert(/protocolFloodCheck\(/.test(source), `${route} applies the read-only protocol flood gate`);
  assert(/noteProtocolRejection\(/.test(source), `${route} counts malformed/pre-auth rejections`);
  assert(!/burstAllowed\(/.test(source), `${route} never caps legitimate per-IP request volume`);
  assert(/getUserAgent\(request\)/.test(source), `${route} reads User-Agent defensively`);
  assert(/isThrottled\(/.test(source), `${route} checks distributed throttle before verification`);
  assert(/recordAuthFailure\(/.test(source), `${route} records credential failures`);
  assert(!/console\.(log|error|warn)\([^)]*(candidate_code|access_code|retake_code|qualification_token)/.test(source), `${route} never logs credentials`);
}
pass(`${guardedRoutes.length} credential routes are wired to distributed rate limiting`);

// 6. The XSS sink must not regress to partial escaping.
const mathRender = readFileSync("src/lib/mathRender.ts", "utf8");
assert(!/s\.replace\(\/<\(\?!\[a-zA-Z\/\]\)\/g/.test(mathRender), "partial '<' escaping must not return");
assert(/s = escapeHtml\(s\);/.test(mathRender), "prose is entity-encoded before markup generation");
assert(/catch \{\s*return escapeHtml\(tex\);\s*\}/.test(mathRender), "KaTeX fallback escapes raw TeX");
assert(/trust: false/.test(mathRender), "KaTeX trust stays disabled");
pass("math rendering output-encoding invariants are enforced");

// 7. Reporting views must run with the caller's RLS and carry no profile PII.
//    The pre-fix assignment_coverage ran as postgres and leaked every active
//    teacher's full_name + email to the anonymous role across all tenants.
assert(/create view public\.assignment_coverage\s+with \(security_invoker = true\)/i.test(viewIsolation), "assignment_coverage uses security_invoker");
assert(/alter view public\.exam_presence_summary set \(security_invoker = true\)/i.test(viewIsolation), "exam_presence_summary uses security_invoker");
const coverageDef = viewIsolation.slice(
  viewIsolation.toLowerCase().indexOf("create view public.assignment_coverage"),
  viewIsolation.toLowerCase().indexOf("comment on view public.assignment_coverage"),
);
assert(!/\bfull_name\b|\bemail\b|public\.profiles/i.test(coverageDef), "assignment_coverage no longer selects or joins profile PII");
for (const view of ["assignment_coverage", "attendance_totals", "exam_presence_summary"]) {
  assert(new RegExp(`revoke all on public\\.${view} from public, anon, authenticated, service_role`, "i").test(viewIsolation), `${view} broad grants revoked`);
}
assert(!/grant select on public\.assignment_coverage to[^;]*\banon\b/i.test(viewIsolation), "anon never regains SELECT on assignment_coverage");
assert(!/grant select on public\.attendance_totals to[^;]*\banon\b/i.test(viewIsolation), "anon never regains SELECT on attendance_totals");
const diagnostics = readFileSync("src/lib/services/schoolDiagnostics.ts", "utf8");
assert(/loadMemberProfileMap/.test(diagnostics), "diagnostics resolves teacher names from org-scoped ids via the server resolver");
assert(!/\.select\([^)]*full_name[^)]*\)[\s\S]{0,120}\.eq\("organization_id", organizationId\)/.test(diagnostics.split("checkUnassignedTeachers")[1]?.slice(0, 900) ?? ""), "diagnostics does not re-request PII columns from the view");
assert(/if \(coverageError\) throw/.test(diagnostics), "a failed coverage query reports unknown, never a vacuous ok");
pass("postgres-owned reporting views cannot bypass RLS or leak cross-tenant PII");

// 8. The public logo bucket enforces size and raster MIME limits at the storage layer.
const bucketLimits = readFileSync("supabase/migrations/20261212133000_security_org_logo_bucket_limits.sql", "utf8");
assert(/file_size_limit = 2097152/.test(bucketLimits), "org-logos is capped at 2 MiB");
assert(/allowed_mime_types = array\['image\/png', 'image\/jpeg', 'image\/webp'\]/.test(bucketLimits), "org-logos rejects SVG/HTML/arbitrary MIME types");
assert(/where id = 'org-logos'/.test(bucketLimits), "the update is scoped to org-logos only");
assert(!/drop\s+|delete\s+from\s+storage\.objects/i.test(bucketLimits), "no stored object is deleted");
pass("public org-logos bucket enforces 2 MiB PNG/JPEG/WebP at the storage layer");

console.log(`\n✓ Security migration & wiring gates passed (${checks} checks)`);
