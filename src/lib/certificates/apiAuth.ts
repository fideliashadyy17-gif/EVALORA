/** Shared authorization for certificate API routes. */
import { activeOrg, getSessionContext, type SessionContext } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";

export type CertificatePermission =
  | "certificates.view"
  | "certificates.edit"
  | "certificates.issue"
  | "certificates.revoke";

type ActiveOrg = NonNullable<ReturnType<typeof activeOrg>>;

export interface CertificateRequestContext {
  ctx: SessionContext;
  org: ActiveOrg;
}

export type CertAuthResult =
  | { ok: true; value: CertificateRequestContext }
  | { ok: false; status: 401 | 403; error: string };

/**
 * Resolve the caller's active organization and intersect RBAC with the
 * competitions module entitlement — certificates are a competitions-only
 * feature and fail closed when either check denies or is unavailable.
 */
export async function requireCertificateAccess(
  permission: CertificatePermission,
): Promise<CertAuthResult> {
  const ctx = await getSessionContext();
  if (!ctx || ctx.profile.status !== "active") {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  const org = activeOrg(ctx);
  if (!org) {
    return { ok: false, status: 403, error: "No active organization." };
  }
  const allowed = await canOperate(ctx, org.id, permission, "competitions").catch(() => false);
  if (!allowed) {
    return { ok: false, status: 403, error: "You do not have permission to manage certificates." };
  }
  return { ok: true, value: { ctx, org } };
}

/**
 * Super Admins get unlimited successful certificate downloads: organization
 * Super Admins (owner/admin membership on the certificate's org) and the
 * SaaS Super Admin (platform super_admin), regardless of the one-time
 * public-download rule that governs everyone else.
 *
 * Used by the public download route (repeated downloads) and by the verify
 * response (download affordance). Public verification itself — number
 * checks, revocation, enable-gate and tenant isolation — stays intact for
 * every other caller.
 */
export function hasSuperAdminDownloadAccess(
  ctx: SessionContext | null,
  organizationId: string | null | undefined,
): boolean {
  if (!ctx || !organizationId) return false;
  if (ctx.profile.status !== "active") return false;
  if (ctx.profile.platform_role === "super_admin") return true;
  return ctx.memberships.some(
    (m) => m.organization_id === organizationId && (m.role === "owner" || m.role === "admin"),
  );
}
