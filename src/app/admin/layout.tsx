import { requireSuperAdmin } from "@/lib/auth";
import type { ReactNode } from "react";
import { AdminShell } from "./AdminShell";
import { loadAdminShellData } from "./shellData";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await requireSuperAdmin();
  const { counts, platformOrg } = await loadAdminShellData(ctx.user.id);

  return (
    <AdminShell
      email={ctx.profile.email}
      isPrimary={Boolean(ctx.profile.is_primary)}
      counts={counts}
      platformOrgId={platformOrg?.id ?? null}
    >
      {children}
    </AdminShell>
  );
}
