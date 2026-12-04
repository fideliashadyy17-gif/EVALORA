import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SessionContext } from "./auth";
import {
  resolveCapabilities,
  type CapabilityKey,
  type CapabilitySet,
  type FeatureFlags,
} from "./capability-rules";
import { getEntitlementFor, type Entitlement } from "./entitlements";
import { MODULE_CAPABILITY_GATES, moduleEnabled } from "./modules";
import { getFeatureFlags } from "./platform";
import { redirect } from "next/navigation";

export interface CapabilityResult {
  entitlement: Entitlement;
  featureFlags: FeatureFlags;
  capabilities: CapabilitySet;
  isSuperAdmin: boolean;
}

const requestCapabilityCache = cache(() => new Map<string, Promise<CapabilityResult>>());

async function computeCapabilities(
  supabase: SupabaseClient,
  ctx: SessionContext,
  organizationId: string,
): Promise<CapabilityResult> {
  const [entitlement, featureFlags] = await Promise.all([
    getEntitlementFor(supabase, ctx, organizationId),
    getFeatureFlags(),
  ]);
  const isSuperAdmin = ctx.profile.status === "active" && ctx.profile.platform_role === "super_admin";
  const capabilities = resolveCapabilities({
    isSuperAdmin,
    planSlug: entitlement.planSlug,
    limits: entitlement.limits,
    featureFlags,
  });
  // Explicit per-organization ON overrides for proctoring / advanced reports
  // can grant those capabilities even on a lower base plan (still bounded by
  // platform-wide feature flags and never granting owner/super-admin powers).
  if (!isSuperAdmin && entitlement.moduleOverrides) {
    if (entitlement.moduleOverrides.proctoring === true && featureFlags.proctoring !== false) {
      capabilities.proctoring = true;
    }
    if (entitlement.moduleOverrides.org_reports === true) {
      capabilities.reports_analytics = true;
      capabilities.imports_exports = true;
    }
  }
  // Module entitlements (Plan & Module Management) are ANDed into the same
  // capability set every page and server action already consults — disabling
  // a module therefore takes effect server-side everywhere at once, not just
  // in a menu. Role checks keep applying independently on top.
  for (const [moduleKey, capabilityKey] of Object.entries(MODULE_CAPABILITY_GATES)) {
    if (!moduleEnabled(entitlement.modules, moduleKey)) {
      (capabilities as Record<string, boolean>)[capabilityKey] = false;
    }
  }
  return { entitlement, featureFlags, capabilities, isSuperAdmin };
}

/**
 * Single server-side authorization / entitlement resolution point. It uses
 * the verified session, the single `plans`/subscriptions entitlement source,
 * and platform feature flags. Never rely on a frontend-only bypass.
 *
 * Deduplicated strictly within a single HTTP request via React `cache()` so
 * layout, page, and streamed child Server Components do not issue redundant
 * `subscriptions`, `plans`, and `platform_settings` queries.
 */
export async function getCapabilities(
  supabase: SupabaseClient,
  ctx: SessionContext,
  organizationId: string,
): Promise<CapabilityResult> {
  const store = requestCapabilityCache();
  const key = `${ctx.profile.id}:${ctx.profile.status}:${ctx.profile.platform_role}:${organizationId}`;
  const hit = store.get(key);
  if (hit) return hit;
  const pending = computeCapabilities(supabase, ctx, organizationId).catch((err) => {
    store.delete(key);
    throw err;
  });
  store.set(key, pending);
  return pending;
}

/**
 * Redirect guard for a fine-grained module (validation, publication, links,
 * hints, templates, printable papers, calculator…). Use inside server pages
 * and actions AFTER requireUser/capability checks so roles and entitlements
 * are both enforced.
 */
export function requireModule(
  entitlement: Entitlement,
  moduleKey: string,
  redirectTo: string,
): void {
  if (!moduleEnabled(entitlement.modules, moduleKey)) redirect(redirectTo);
}

/** Redirect-based guard for server actions; returns the resolved result. */
export async function requireCapability(
  supabase: SupabaseClient,
  ctx: SessionContext,
  organizationId: string,
  capability: CapabilityKey,
  redirectTo: string,
): Promise<CapabilityResult> {
  const result = await getCapabilities(supabase, ctx, organizationId);
  if (!result.capabilities[capability]) redirect(redirectTo);
  return result;
}
