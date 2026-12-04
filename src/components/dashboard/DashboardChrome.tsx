"use client";

import { Logo } from "@/components/Logo";
import { PlatformCredit } from "@/components/PlatformCredit";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { useI18n } from "@/components/i18n/I18nProvider";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import { createClient } from "@/lib/supabase/client";
import { workspaceLabel, type NavAudience } from "@/lib/navAccess";
import { isNavVisible } from "@/lib/navModules";
import { tenantPortalLabel } from "@/lib/tenant";
import { cn } from "@/lib/utils";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Crown,
  Eye,
  FileCheck2,
  FileText,
  GraduationCap,
  KeyRound,
  Layers3,
  LayoutDashboard,
  Library,
  Link2,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenSquare,
  Percent,
  School,
  Settings,
  ShieldCheck,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  TableProperties,
  Target,
  Trophy,
  Users,
  X,
} from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

interface NavItem {
  href: string;
  label: string;
  /** Dictionary key for the interface locale; falls back to `label`. */
  labelKey?: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  /** Defaults to "all"; administration entries are managers-only. */
  audience?: NavAudience;
  /**
   * Extra entitlement flag resolved server-side from the organization's REAL
   * plan (never an owner bypass). Used for features whose gate is a plan
   * capability rather than a module key, e.g. Score Adjustment (Institution).
   */
  requiresFlag?: "scoreAdjustment";
}

interface NavGroup {
  id: string;
  title: string;
  titleKey?: string;
  icon: typeof LayoutDashboard;
  items: NavItem[];
}

const OVERVIEW_ITEM: NavItem = {
  href: "/dashboard",
  label: "Overview",
  labelKey: "nav.overview",
  icon: LayoutDashboard,
  exact: true,
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: "academics",
    title: "Academics",
    icon: GraduationCap,
    items: [
      { href: "/dashboard/students", label: "Students", labelKey: "nav.students", icon: GraduationCap, audience: "operational" },
      { href: "/dashboard/teachers", label: "Teachers", labelKey: "nav.teachers", icon: BookOpenCheck, audience: "staff" },
      { href: "/dashboard/academics/classes", label: "Classes", labelKey: "nav.classes", icon: School, audience: "operational" },
      { href: "/dashboard/attendance", label: "Attendance", labelKey: "nav.attendance", icon: ClipboardCheck, audience: "operational" },
      { href: "/dashboard/academics", label: "Academic Structure", labelKey: "nav.academicStructure", icon: Layers3, exact: true, audience: "operational" },
      { href: "/dashboard/academic", label: "Academic Workspace", icon: BookOpen, audience: "operational" },
      { href: "/dashboard/homework", label: "Homework", icon: CalendarClock, audience: "operational" },
    ],
  },
  {
    id: "assessments",
    title: "Assessments & Exams",
    titleKey: "nav.assessments",
    icon: FileCheck2,
    items: [
      { href: "/dashboard/exams", label: "Examinations", labelKey: "nav.examinations", icon: FileCheck2, audience: "operational" },
      { href: "/dashboard/quizzes", label: "Quizzes", labelKey: "nav.quizzes", icon: PenSquare, audience: "operational" },
      { href: "/dashboard/paper-builder", label: "Question Paper Builder", labelKey: "nav.paperBuilder", icon: FileText, audience: "operational" },
      { href: "/dashboard/questions", label: "Question Bank", labelKey: "nav.questionBank", icon: Library, audience: "operational" },
      { href: "/dashboard/formulas", label: "Formula Library", labelKey: "nav.formulas", icon: Sigma, audience: "operational" },
      { href: "/dashboard/rubrics", label: "Rubrics", labelKey: "nav.rubrics", icon: ListChecks, audience: "operational" },
      { href: "/dashboard/monitoring", label: "Live Monitoring", labelKey: "nav.liveMonitoring", icon: Activity, audience: "operational" },
      { href: "/dashboard/proctoring", label: "Proctoring", labelKey: "nav.proctoring", icon: ShieldCheck, audience: "operational" },
    ],
  },
  {
    id: "grading",
    title: "Grading & Results",
    icon: BarChart3,
    items: [
      { href: "/dashboard/gradebook", label: "Gradebook", icon: TableProperties, audience: "operational" },
      { href: "/dashboard/assessments", label: "Assessment Contributions", icon: ClipboardCheck, audience: "operational" },
      { href: "/dashboard/score-adjustments", label: "Score Adjustment", icon: SlidersHorizontal, audience: "operational", requiresFlag: "scoreAdjustment" },
      { href: "/dashboard/results", label: "Results Management & Candidate Links", labelKey: "nav.resultsManagement", icon: Award, audience: "operational" },
      { href: "/dashboard/reports", label: "Results & Reports", labelKey: "nav.resultsReports", icon: BarChart3, audience: "operational" },
      { href: "/dashboard/myp-results", label: "MYP Results", labelKey: "nav.mypResults", icon: GraduationCap, audience: "operational" },
      { href: "/dashboard/grading", label: "Grading Systems", labelKey: "nav.gradingSystems", icon: Percent, audience: "managers" },
    ],
  },
  {
    id: "competitions",
    title: "Competitions",
    icon: Trophy,
    items: [
      { href: "/dashboard/competitions", label: "Live Competitions", labelKey: "nav.competitions", icon: Trophy, exact: true, audience: "operational" },
      { href: "/dashboard/competitions/areas-of-concentration", label: "Areas of Concentration", labelKey: "nav.areasOfConcentration", icon: Target, audience: "managers" },
      { href: "/dashboard/competitions/rankings", label: "Rankings & Results", labelKey: "nav.rankingsResults", icon: Trophy, audience: "operational" },
    ],
  },
  {
    id: "ai",
    title: "AI Workspace",
    icon: Sparkles,
    items: [
      { href: "/dashboard/ai", label: "AI Assistant", labelKey: "nav.aiAssistant", icon: Sparkles, exact: true, audience: "operational" },
      { href: "/dashboard/ai/agents", label: "AI Agents", labelKey: "nav.aiAgents", icon: Sparkles, audience: "managers" },
      { href: "/dashboard/ai/approvals", label: "AI Approvals", labelKey: "nav.aiApprovals", icon: ShieldCheck, audience: "managers" },
      { href: "/dashboard/ai/activity", label: "AI Operation Log", labelKey: "nav.aiActivity", icon: Activity, audience: "managers" },
    ],
  },
  {
    id: "administration",
    title: "Administration",
    titleKey: "nav.organization",
    icon: Settings,
    items: [
      { href: "/dashboard/team", label: "Staff & Members", labelKey: "nav.team", icon: Users, audience: "staff" },
      { href: "/dashboard/accounts", label: "Accounts & Permissions", labelKey: "nav.accountsPermissions", icon: KeyRound, audience: "managers" },
      { href: "/dashboard/rbac", label: "Role & Access Management", labelKey: "nav.rbac", icon: ShieldCheck, audience: "managers" },
      { href: "/dashboard/leadership", label: "Leadership", icon: Crown, audience: "managers" },
      { href: "/supervision", label: "Institutional Supervision", labelKey: "nav.supervision", icon: Eye, audience: "operational" },
      { href: "/dashboard/settings/campuses", label: "Campuses", icon: Building2, audience: "managers" },
      { href: "/dashboard/settings", label: "Organization Settings", labelKey: "nav.organizationSettings", icon: Settings, exact: true, audience: "managers" },
      { href: "/dashboard/settings/configuration", label: "Configuration", labelKey: "nav.orgConfiguration", icon: SlidersHorizontal, audience: "managers" },
      { href: "/dashboard/settings/notifications", label: "Notification Wording", labelKey: "nav.orgNotificationWording", icon: PenSquare, audience: "managers" },
      { href: "/dashboard/settings/reports", label: "Saved Reports", labelKey: "nav.orgSavedReports", icon: TableProperties, audience: "managers" },
      { href: "/dashboard/platform", label: "My Platform", labelKey: "nav.myPlatform", icon: Link2, audience: "managers" },
      { href: "/dashboard/billing", label: "Billing & Plan", labelKey: "nav.billingPlan", icon: CreditCard, audience: "managers" },
    ],
  },
];

const STORAGE_COLLAPSED_KEY = "evalora.org.sidebarCollapsed";
const STORAGE_GROUPS_KEY = "evalora.org.navGroups";

function NavPendingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className="ml-auto h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70"
    />
  );
}

function isItemActive(item: NavItem, activePath: string): boolean {
  if (item.exact) return activePath === item.href;
  return activePath === item.href || activePath.startsWith(`${item.href}/`);
}

export function DashboardChrome({
  orgName,
  orgSlug,
  orgLogoUrl,
  isDemo,
  orgRole,
  canSwitchWorkspace,
  userName,
  modules,
  scoreAdjustmentEligible = false,
  notificationsEnabled = true,
  children,
}: {
  orgName: string;
  orgSlug?: string;
  orgLogoUrl?: string | null;
  isDemo?: boolean;
  orgRole?: string;
  canSwitchWorkspace?: boolean;
  userName: string;
  /** Effective plan modules; missing = all-true (pre-module fallback). */
  modules?: Record<string, boolean>;
  /** Institution-plan score adjustment eligibility (real entitlement). */
  scoreAdjustmentEligible?: boolean;
  /**
   * Whether in-app notifications are enabled for this organization.
   */
  notificationsEnabled?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    academics: true,
    assessments: true,
  });

  const [optimisticHref, setOptimisticHref] = useState<string | null>(null);
  useEffect(() => {
    setOptimisticHref(null);
  }, [pathname]);
  useEffect(() => {
    if (!optimisticHref) return;
    const timer = setTimeout(() => setOptimisticHref(null), 5_000);
    return () => clearTimeout(timer);
  }, [optimisticHref]);
  const activePath = optimisticHref ?? pathname;

  // Filter groups by role audience + module entitlement + plan flags
  const groups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            isNavVisible(item, modules, orgRole) &&
            (!item.requiresFlag ||
              (item.requiresFlag === "scoreAdjustment" && scoreAdjustmentEligible)),
        ),
      })).filter((group) => group.items.length > 0),
    [modules, orgRole, scoreAdjustmentEligible],
  );

  // Restore sidebar collapsed state & expanded groups from localStorage
  useEffect(() => {
    try {
      const savedCollapsed = localStorage.getItem(STORAGE_COLLAPSED_KEY);
      if (savedCollapsed === "true") setCollapsed(true);
      const savedGroups = localStorage.getItem(STORAGE_GROUPS_KEY);
      if (savedGroups) {
        const parsed = JSON.parse(savedGroups) as Record<string, boolean>;
        if (parsed && typeof parsed === "object") {
          setExpandedGroups((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Automatically expand the parent group of the active route
  useEffect(() => {
    const activeGroup = groups.find((g) => g.items.some((item) => isItemActive(item, activePath)));
    if (activeGroup) {
      setExpandedGroups((prev) => {
        if (prev[activeGroup.id]) return prev;
        const next = { ...prev, [activeGroup.id]: true };
        try {
          localStorage.setItem(STORAGE_GROUPS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  }, [activePath, groups]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_COLLAPSED_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function toggleGroup(groupId: string) {
    setExpandedGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem(STORAGE_GROUPS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  // Resolve current breadcrumb context
  const activeContext = useMemo(() => {
    if (isItemActive(OVERVIEW_ITEM, activePath)) {
      return { groupTitle: null, itemLabel: OVERVIEW_ITEM.labelKey ? t(OVERVIEW_ITEM.labelKey) : OVERVIEW_ITEM.label };
    }
    for (const group of groups) {
      const match = group.items.find((item) => isItemActive(item, activePath));
      if (match) {
        return {
          groupTitle: group.titleKey ? t(group.titleKey) : group.title,
          itemLabel: match.labelKey ? t(match.labelKey) : match.label,
        };
      }
    }
    return { groupTitle: null, itemLabel: null };
  }, [activePath, groups, t]);

  const overviewActive = isItemActive(OVERVIEW_ITEM, activePath);

  function renderNav(isCompact: boolean) {
    return (
      <nav className="flex flex-col gap-1" aria-label="Organization workspace">
        {/* Overview */}
        <Link
          href={OVERVIEW_ITEM.href}
          prefetch
          title={isCompact ? (OVERVIEW_ITEM.labelKey ? t(OVERVIEW_ITEM.labelKey) : OVERVIEW_ITEM.label) : undefined}
          aria-current={overviewActive ? "page" : undefined}
          onClick={() => {
            setOptimisticHref(OVERVIEW_ITEM.href);
            setMobileOpen(false);
          }}
          className={cn(
            "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            isCompact && "justify-center px-2",
            overviewActive
              ? "bg-evergreen-700 text-white shadow-sm"
              : "text-ink-soft hover:bg-evergreen-50 hover:text-evergreen-900",
          )}
        >
          <OVERVIEW_ITEM.icon className="h-[18px] w-[18px] shrink-0" />
          {!isCompact && (
            <>
              <span className="truncate">{OVERVIEW_ITEM.labelKey ? t(OVERVIEW_ITEM.labelKey) : OVERVIEW_ITEM.label}</span>
              <NavPendingIndicator />
            </>
          )}
        </Link>

        <div className="my-1.5 border-t border-evergreen-900/10" />

        {/* Collapsible Module Groups */}
        {groups.map((group) => {
          const isExpanded = Boolean(expandedGroups[group.id]);
          const hasActiveChild = group.items.some((item) => isItemActive(item, activePath));
          const groupLabel = group.titleKey ? t(group.titleKey) : group.title;

          if (isCompact) {
            // In collapsed desktop mode, show group items as compact icon links
            return (
              <div key={group.id} className="flex flex-col gap-0.5 py-1">
                {group.items.map((item) => {
                  const active = isItemActive(item, activePath);
                  const label = item.labelKey ? t(item.labelKey) : item.label;
                  return (
                    <Link
                      key={item.href + item.label}
                      href={item.href}
                      prefetch
                      title={`${groupLabel} · ${label}`}
                      aria-label={label}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOptimisticHref(item.href)}
                      className={cn(
                        "flex items-center justify-center rounded-lg p-2 transition-colors",
                        active
                          ? "bg-evergreen-700 text-white shadow-sm"
                          : "text-ink-soft hover:bg-evergreen-50 hover:text-evergreen-900",
                      )}
                    >
                      <item.icon className="h-[18px] w-[18px] shrink-0" />
                    </Link>
                  );
                })}
              </div>
            );
          }

          return (
            <div key={group.id} className="flex flex-col">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={isExpanded}
                aria-controls={`nav-group-${group.id}`}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold uppercase tracking-wider transition-colors",
                  hasActiveChild
                    ? "text-evergreen-900 bg-evergreen-50/70"
                    : "text-evergreen-800/75 hover:bg-evergreen-50/60 hover:text-evergreen-950",
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <group.icon className="h-3.5 w-3.5 shrink-0 text-evergreen-700/80" />
                  <span className="truncate">{groupLabel}</span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 text-evergreen-700/60 transition-transform duration-200",
                    isExpanded ? "rotate-0" : "-rotate-90",
                  )}
                />
              </button>

              {isExpanded && (
                <div
                  id={`nav-group-${group.id}`}
                  className="ml-2.5 mt-0.5 flex flex-col gap-0.5 border-l border-evergreen-900/10 pl-2.5 pb-1.5"
                >
                  {group.items.map((item) => {
                    const active = isItemActive(item, activePath);
                    const label = item.labelKey ? t(item.labelKey) : item.label;
                    return (
                      <Link
                        key={item.href + item.label}
                        href={item.href}
                        prefetch
                        aria-current={active ? "page" : undefined}
                        onClick={() => {
                          setOptimisticHref(item.href);
                          setMobileOpen(false);
                        }}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                          active
                            ? "bg-evergreen-700 text-white shadow-sm"
                            : "text-ink-soft hover:bg-evergreen-50 hover:text-evergreen-900",
                        )}
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{label}</span>
                        <NavPendingIndicator />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <div className="mt-2 border-t border-evergreen-900/10 pt-2 flex flex-col gap-0.5">
          {canSwitchWorkspace && (
            <Link
              href="/workspaces"
              title={isCompact ? t("nav.switchWorkspace") : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-ink-soft transition-colors hover:bg-evergreen-50 hover:text-evergreen-900",
                isCompact && "justify-center px-2",
              )}
            >
              <School className="h-4 w-4 shrink-0" />
              {!isCompact && <span className="truncate">{t("nav.switchWorkspace")}</span>}
            </Link>
          )}
          <Link
            href="/"
            title={isCompact ? t("nav.publicWebsite") : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-ink-soft transition-colors hover:bg-evergreen-50 hover:text-evergreen-900",
              isCompact && "justify-center px-2",
            )}
          >
            <BookOpenCheck className="h-4 w-4 shrink-0" />
            {!isCompact && <span className="truncate">{t("nav.publicWebsite")}</span>}
          </Link>
        </div>
      </nav>
    );
  }

  return (
    <div
      className={cn(
        "dashboard-chrome min-h-screen lg:grid",
        collapsed ? "lg:grid-cols-[72px_1fr]" : "lg:grid-cols-[276px_1fr]",
      )}
    >
      <a href="#workspace-main" className="skip-link">
        {t("common.skipToContent")}
      </a>

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "dashboard-sidebar sticky top-0 hidden h-screen flex-col border-r border-evergreen-900/12 bg-paper lg:flex",
          collapsed ? "px-2.5 py-4" : "px-4 py-4",
        )}
        aria-label="Organization workspace navigation"
      >
        {/* Brand + Collapse Toggle */}
        <div className={cn("flex items-center", collapsed ? "justify-center" : "justify-between px-1")}>
          {!collapsed && (
            <div className="dashboard-brand">
              <Logo variant="light" href="/dashboard" />
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-lg p-1.5 text-ink-soft transition-colors hover:bg-evergreen-50 hover:text-evergreen-900"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Organization Identity Card */}
        {!collapsed ? (
          <div className="dashboard-org-card mt-4 rounded-xl border border-evergreen-900/10 bg-cream/80 p-3">
            <div className="flex items-center gap-2.5">
              {orgLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={orgLogoUrl}
                  alt=""
                  className="h-8 w-auto max-w-[5.5rem] shrink-0 rounded-md bg-white object-contain p-0.5 ring-1 ring-evergreen-900/10"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-evergreen-800 text-xs font-bold text-white">
                  {orgName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-evergreen-950">{orgName}</p>
                <p className="truncate text-[11px] font-medium text-ink-soft">{workspaceLabel(orgRole)}</p>
              </div>
            </div>
            {orgSlug && (
              <p className="mt-1.5 truncate text-[11px] text-evergreen-700">{tenantPortalLabel(orgSlug)}</p>
            )}
            {isDemo && (
              <p className="mt-1.5 inline-block rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-evergreen-950">
                DEMO — SAMPLE DATA
              </p>
            )}
          </div>
        ) : (
          <div
            className="mt-4 flex justify-center"
            title={`${orgName} · ${workspaceLabel(orgRole)}`}
          >
            {orgLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={orgLogoUrl}
                alt={orgName}
                className="h-8 w-8 rounded-lg bg-white object-contain p-0.5 ring-1 ring-evergreen-900/15"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-evergreen-800 text-xs font-bold text-white">
                {orgName.slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>
        )}

        {/* Scrollable Navigation */}
        <div className="mt-3 flex-1 overflow-y-auto scroll-slim pr-0.5">
          {renderNav(collapsed)}
        </div>

        {/* User & Footer */}
        <div className="mt-3 border-t border-evergreen-900/10 pt-3">
          {!collapsed && (
            <div className="mb-2 flex items-center gap-2.5 px-1.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-evergreen-100 text-xs font-bold text-evergreen-800">
                {userName.slice(0, 1).toUpperCase()}
              </div>
              <p className="truncate text-xs font-semibold text-ink">{userName}</p>
            </div>
          )}
          <button
            onClick={signOut}
            title={collapsed ? t("nav.signOut") : undefined}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-ink-soft transition-colors hover:bg-red-50 hover:text-red-700",
              collapsed && "justify-center px-2",
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t("nav.signOut")}</span>}
          </button>
          {!collapsed && <PlatformCredit className="mt-2.5 px-1.5 pb-0.5" />}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-col">
        {/* Desktop Top Utility Header */}
        <header className="sticky top-0 z-30 hidden h-14 items-center justify-between border-b border-evergreen-900/10 bg-paper/90 px-6 backdrop-blur lg:flex">
          <div className="flex items-center gap-2 text-sm">
            <Link href="/dashboard" className="font-medium text-ink-soft hover:text-evergreen-900">
              {orgName}
            </Link>
            {activeContext.groupTitle && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-ink-soft/50" />
                <span className="text-ink-soft">{activeContext.groupTitle}</span>
              </>
            )}
            {activeContext.itemLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-ink-soft/50" />
                <span className="font-semibold text-evergreen-950">{activeContext.itemLabel}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher compact />
            {notificationsEnabled && <NotificationBell variant="icon" />}
          </div>
        </header>

        {/* Mobile Topbar */}
        <header className="dashboard-mobile-header sticky top-0 z-40 flex h-[60px] items-center justify-between border-b border-evergreen-900/12 bg-paper/95 px-4 backdrop-blur lg:hidden">
          <Logo variant="light" href="/dashboard" />
          <div className="flex items-center gap-1.5">
            <LanguageSwitcher compact />
            {notificationsEnabled && <NotificationBell variant="icon" />}
            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-lg p-2 text-evergreen-900 hover:bg-evergreen-50"
              aria-label="Toggle menu"
              aria-expanded={mobileOpen}
              aria-controls="workspace-mobile-navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        <div
          id="workspace-mobile-navigation"
          className={cn(
            "dashboard-mobile-navigation border-b border-evergreen-900/15 bg-paper p-4 lg:hidden",
            !mobileOpen && "hidden",
          )}
        >
          <div className="mb-3 flex items-center justify-between rounded-xl border border-evergreen-900/10 bg-cream/80 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-evergreen-950">{orgName}</p>
              <p className="text-xs text-ink-soft">{workspaceLabel(orgRole)} · {userName}</p>
            </div>
            {isDemo && (
              <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-evergreen-950">
                DEMO
              </span>
            )}
          </div>
          {renderNav(false)}
          <button
            onClick={signOut}
            className="mt-3 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-ink-soft hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-4 w-4" />
            <span>{t("nav.signOut")}</span>
          </button>
          <PlatformCredit className="mt-3 px-2 pb-1" />
        </div>

        <main
          id="workspace-main"
          className="workspace-content mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
