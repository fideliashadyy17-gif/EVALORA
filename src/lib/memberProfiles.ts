/**
 * Resolve display names for the members of ONE organization.
 *
 * Why this exists
 * ---------------
 * `profiles` carries the row policy `prof_select: (id = auth.uid()) OR
 * is_super_admin()`. The session client therefore returns exactly one profile —
 * the caller's own — and nothing else. Any dashboard that read colleagues'
 * profiles with the session client silently got an empty result, and every
 * symptom downstream looked like a *creation* bug even though the membership
 * row was written correctly:
 *
 *   - `/dashboard/teachers` listed the new teacher with a blank name;
 *   - `/dashboard/teachers/assignments` rendered teachers with no name, so the
 *     class and subject selectors appeared to have nobody to offer;
 *   - `/dashboard/academics/classes` fell back to a bare email;
 *   - `/dashboard/students` did the same, and to the label "Member".
 *
 * An embedded `profiles(...)` join is subject to the same policy, so joining
 * does not help — it returns null for every colleague.
 *
 * The fix belongs at the source: take the member ids from an
 * `organization_members` row that is already tenant-scoped, and only then read
 * the profiles with the service client. The caller can never widen the tenant
 * because the id list came from one organization's memberships. This is a read,
 * and it exposes only `id`, `full_name` and `email` — the same three fields the
 * team and accounts pages already resolve this way.
 */
import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

export interface MemberProfile {
  id: string;
  full_name: string | null;
  email: string | null;
}

const EMPTY: MemberProfile[] = [];

/**
 * Load `{ id, full_name, email }` for the given user ids.
 *
 * `ids` must come from a tenant-scoped query (e.g. this organization's
 * `organization_members`). Passing ids from arbitrary input would be a tenant
 * escape, so callers are expected to derive them from the organization.
 */
export async function loadMemberProfiles(ids: readonly string[]): Promise<MemberProfile[]> {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return EMPTY;
  const admin = createAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("id, full_name, email")
    .in("id", unique);
  return (data ?? []) as MemberProfile[];
}

/** Convenience: the same load, keyed by profile id. */
export async function loadMemberProfileMap(ids: readonly string[]): Promise<Map<string, MemberProfile>> {
  return new Map((await loadMemberProfiles(ids)).map((p) => [p.id, p]));
}

/**
 * The label a selector or table should show for a member. Falls back through
 * full name → email → a neutral label, so a member is never rendered blank even
 * if their profile row is missing entirely.
 */
export function memberDisplayName(profile: Pick<MemberProfile, "full_name" | "email"> | null | undefined, fallback = "Unnamed member"): string {
  const name = profile?.full_name?.trim();
  if (name) return name;
  const email = profile?.email?.trim();
  if (email) return email;
  return fallback;
}
