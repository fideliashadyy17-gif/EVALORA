import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";
import { Badge, Button, Card } from "@/components/ui";
import { activeOrg, MEMBER_ORG_COOKIE, requireUser } from "@/lib/auth";
import { isLearnerRole, postAuthDestination } from "@/lib/roleRouting";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  GraduationCap,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
} from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Choose a workspace" };
export const dynamic = "force-dynamic";

const ROLE_DISPLAY: Record<string, string> = {
  owner: "Owner",
  admin: "Administrator",
  school_founder: "School Founder",
  director_demo: "Director (Demo)",
  teacher: "Teacher",
  supervisor: "Supervisor",
  corrector: "Corrector",
  organizer: "Organizer",
  parent: "Guardian",
  student: "Student",
  candidate: "Candidate",
  participant: "Participant",
};

function formatRoleLabel(role: string): string {
  return ROLE_DISPLAY[role] ?? role.replace(/_/g, " ");
}

function roleDescription(role: string): string {
  switch (role) {
    case "owner":
      return "Full institution administration, billing, roles, and academics.";
    case "admin":
      return "Organization operations, accounts, exams, and settings.";
    case "school_founder":
    case "director_demo":
      return "Read-only executive oversight across examinations and results.";
    case "teacher":
      return "Classes, exams, quizzes, homework, grading, and reports.";
    case "supervisor":
      return "Live exam monitoring, integrity incidents, and retakes.";
    case "corrector":
      return "Script marking, grading queues, and MYP criterion scoring.";
    case "organizer":
      return "Competitions, live quiz sessions, and question bank.";
    case "parent":
      return "Guardian view of linked student progress and released results.";
    case "student":
    case "candidate":
    case "participant":
      return "Personal exam access, live activities, homework, and results.";
    default:
      return "Organization workspace.";
  }
}

function RoleIcon({ role }: { role: string }) {
  if (role === "owner" || role === "admin") return <Shield className="h-4.5 w-4.5" aria-hidden="true" />;
  if (role === "school_founder" || role === "director_demo") return <Eye className="h-4.5 w-4.5" aria-hidden="true" />;
  if (role === "organizer") return <Trophy className="h-4.5 w-4.5" aria-hidden="true" />;
  if (role === "supervisor" || role === "corrector") return <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />;
  if (isLearnerRole(role)) return <GraduationCap className="h-4.5 w-4.5" aria-hidden="true" />;
  return <Building2 className="h-4.5 w-4.5" aria-hidden="true" />;
}

async function selectWorkspace(formData: FormData) {
  "use server";
  const ctx = await requireUser();
  if (ctx.profile.platform_role === "super_admin") redirect("/admin");
  if (ctx.tenantSlug || ctx.tenantDenied) redirect("/dashboard");
  const id = String(formData.get("organization_id") ?? "");
  const member = ctx.memberships.find((m) => m.organization_id === id && m.organizations?.status === "active");
  if (!member) redirect("/workspaces?error=selection");
  const store = await cookies();
  store.set(MEMBER_ORG_COOKIE, member.organization_id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(postAuthDestination({ platformRole: ctx.profile.platform_role, role: member.role, hasOrg: true }, null));
}

export default async function WorkspacesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const ctx = await requireUser();
  if (ctx.profile.platform_role === "super_admin") redirect("/admin");
  if (ctx.tenantSlug || ctx.tenantDenied) redirect("/dashboard");
  if (!ctx.memberships.length) redirect("/onboarding");
  const selected = ctx.workspaceSelected ? activeOrg(ctx)?.id : null;
  const sp = await searchParams;

  return (
    <div className="student-hub flex min-h-screen flex-col">
      <header className="student-topbar border-b">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Logo href={null} />
          <div className="flex items-center gap-3">
            {ctx.profile.full_name && (
              <span className="hidden text-xs font-medium text-ink-soft sm:inline">{ctx.profile.full_name}</span>
            )}
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="mb-7 max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-evergreen-800/15 bg-evergreen-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-evergreen-800">
            <Sparkles className="h-3.5 w-3.5 text-gold-700" aria-hidden="true" />
            Workspace Switcher · Multi-Organization Access
          </span>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-evergreen-950 sm:text-4xl">
            Choose your workspace
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Your account belongs to {ctx.memberships.length} organization{ctx.memberships.length === 1 ? "" : "s"}.
            Select the institution and role view you want to open now.
          </p>
        </div>

        {sp?.error === "selection" && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
          >
            That workspace is not available for your account or is currently inactive. Choose another active workspace.
          </p>
        )}

        <div className="grid gap-3.5 sm:grid-cols-2">
          {ctx.memberships.map((m) => {
            const org = m.organizations;
            const status = org?.status ?? "inactive";
            const active = status === "active";
            const current = Boolean(selected && selected === m.organization_id);
            const learner = isLearnerRole(m.role);
            return (
              <Card
                key={m.organization_id}
                className={`student-entry-card flex flex-col justify-between p-5 ${
                  current ? "border-evergreen-700/45 ring-2 ring-evergreen-700/15" : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        learner
                          ? "border-gold-600/25 bg-gold-50 text-gold-800"
                          : "border-evergreen-800/15 bg-evergreen-50 text-evergreen-800"
                      }`}
                    >
                      <RoleIcon role={m.role} />
                    </span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Badge tone={learner ? "gold" : "green"}>{formatRoleLabel(m.role)}</Badge>
                      {!active && <Badge tone="amber">{status}</Badge>}
                      {current && (
                        <Badge tone="gray">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Current
                          </span>
                        </Badge>
                      )}
                    </div>
                  </div>
                  <h2 className="mt-3.5 font-display text-lg font-semibold text-evergreen-950">
                    {org?.name ?? "Organization"}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">{roleDescription(m.role)}</p>
                </div>

                <form action={selectWorkspace} className="mt-5 border-t border-evergreen-900/[0.06] pt-3.5">
                  <input type="hidden" name="organization_id" value={m.organization_id} />
                  <Button
                    type="submit"
                    disabled={!active}
                    variant={current ? "primary" : "outline"}
                    className="w-full justify-between"
                  >
                    <span>
                      {!active
                        ? `Workspace ${status}`
                        : current
                          ? "Continue to workspace"
                          : "Open workspace"}
                    </span>
                    {active && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  </Button>
                </form>
              </Card>
            );
          })}
        </div>
      </main>
    </div>
  );
}
