import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/server";
import type { ShellCounts } from "./AdminShell";

const SHELL_QUERY_TIMEOUT_MS = 4_000;

export interface AdminShellData {
  counts: ShellCounts;
  platformOrg: { id: string; name: string } | null;
}

async function withShellTimeout<T>(query: PromiseLike<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race<T>([
      Promise.resolve(query),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), SHELL_QUERY_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function countWithTimeout(query: PromiseLike<{ count: number | null }>): Promise<number> {
  const result = await withShellTimeout(query, { count: 0 });
  return result.count ?? 0;
}

/**
 * Request-scoped Super Admin sidebar counts and platform-organization lookup.
 * Shared via React `cache()` between `AdminLayout` and `/admin` overview so
 * those four `head: true` count/lookup queries run once per HTTP request.
 */
export const loadAdminShellData = cache(async (userId: string): Promise<AdminShellData> => {
  const admin = createAdminClient();
  const head = { count: "exact" as const, head: true };
  const [payments, tickets, incidents, unread, platformOrg] = await Promise.all([
    countWithTimeout(admin.from("payment_requests").select("id", head).eq("status", "pending")),
    countWithTimeout(admin.from("support_tickets").select("id", head).eq("status", "open")),
    countWithTimeout(admin.from("proctoring_incidents").select("id", head).eq("status", "open")),
    countWithTimeout(admin.from("notifications").select("id", head).eq("user_id", userId).is("read_at", null)),
    withShellTimeout<{ data: { id: string; name: string } | null }>(
      admin.from("organizations").select("id, name").eq("slug", "evalora-platform").maybeSingle(),
      { data: null },
    ),
  ]);

  return {
    counts: { payments, tickets, incidents, unread },
    platformOrg: platformOrg.data ?? null,
  };
});
