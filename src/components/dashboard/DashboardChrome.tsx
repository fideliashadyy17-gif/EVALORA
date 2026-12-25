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
  Medal,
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
  Video,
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
    title: "Assessment",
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
      { href: "/dashboard/certificates", label: "Certificates", icon: Medal, audience: "operational" },
    ],
  },
  {
    id: "classroom",
    title: "Classroom",
    icon: Video,
    items: [
      { href: "/live-class", label: "Live Class", icon: Video, exact: true, audience: "operational" },
      { href: "/live-class/recordings", label: "Recordings", icon: Video, audience: "operational" },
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

  const [tooltip, setTooltip] = useState<{ label: string; sub?: string; top: number; left: number } | null>(null);

  function showTooltip(el: HTMLElement, label: string, sub?: string) {
    const rect = el.getBoundingClientRect();
    setTooltip({ label, sub, top: rect.top + rect.height / 2, left: rect.right + 10 });
  }

  function hideTooltip() {
    setTooltip(null);
  }

  function toggleCollapsed() {
    setTooltip(null);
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
  const overviewLabel = OVERVIEW_ITEM.labelKey ? t(OVERVIEW_ITEM.labelKey) : OVERVIEW_ITEM.label;
  const userInitials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "U";

  function renderNav(isCompact: boolean) {
    return (
      <nav className="flex flex-col gap-1" aria-label="Organization workspace">
        {/* Overview */}
        <Link
          href={OVERVIEW_ITEM.href}
          prefetch
          title={isCompact ? overviewLabel : undefined}
          aria-label={isCompact ? overviewLabel : undefined}
          aria-current={overviewActive ? "page" : undefined}
          onMouseEnter={isCompact ? (e) => showTooltip(e.currentTarget, overviewLabel) : undefined}
          onMouseLeave={isCompact ? hideTooltip : undefined}
          onFocus={isCompact ? (e) => showTooltip(e.currentTarget, overviewLabel) : undefined}
          onBlur={isCompact ? hideTooltip : undefined}
          onClick={() => {
            setOptimisticHref(OVERVIEW_ITEM.href);
            setMobileOpen(false);
          }}
          className={cn(
            "dashboard-nav-link group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium leading-5 transition-colors",
            isCompact && "dashboard-nav-link-compact justify-center px-0",
          )}
        >
          <OVERVIEW_ITEM.icon className="h-[17px] w-[17px] shrink-0" />
          {!isCompact && (
            <>
              <span className="truncate">{overviewLabel}</span>
              <NavPendingIndicator />
            </>
          )}
        </Link>

        <div className="my-2 border-t border-white/[0.08]" />

        {/* Collapsible Module Groups */}
        <div className={cn("flex flex-col", isCompact ? "gap-2" : "gap-1.5")}>
          {groups.map((group, groupIdx) => {
            const isExpanded = Boolean(expandedGroups[group.id]);
            const hasActiveChild = group.items.some((item) => isItemActive(item, activePath));
            const groupLabel = group.titleKey ? t(group.titleKey) : group.title;

            if (isCompact) {
              return (
                <div
                  key={group.id}
                  className={cn(
                    "flex flex-col gap-0.5",
                    groupIdx > 0 && "border-t border-white/[0.08] pt-2",
                  )}
                >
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
                        onMouseEnter={(e) => showTooltip(e.currentTarget, label, groupLabel)}
                        onMouseLeave={hideTooltip}
                        onFocus={(e) => showTooltip(e.currentTarget, label, groupLabel)}
                        onBlur={hideTooltip}
                        onClick={() => setOptimisticHref(item.href)}
                        className="dashboard-nav-link dashboard-nav-link-compact flex items-center justify-center rounded-lg transition-colors"
                      >
                        <item.icon className="h-[17px] w-[17px] shrink-0" />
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
                  data-has-active={hasActiveChild ? "true" : undefined}
                  className="dashboard-nav-group-btn flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.09em] transition-colors"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{groupLabel}</span>
                    {hasActiveChild && (
                      <span
                        aria-hidden
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#dfc46c]"
                      />
                    )}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-200",
                      isExpanded ? "rotate-0" : "-rotate-90",
                    )}
                  />
                </button>

                {isExpanded && (
                  <div
                    id={`nav-group-${group.id}`}
                    className="ml-3 mt-1 flex flex-col gap-0.5 border-l border-white/[0.1] pl-2.5 pb-1"
                  >
                    {group.items.map((item) => {
                      const active = isItemActive(item, activePath);
                      const label = item.labelKey ? t(item.labelKey) : item.label;
                      return (
                        <Link
                          key={item.href + item.label}
                          href={item.href}
                          prefetch
                          title={label}
                          aria-current={active ? "page" : undefined}
                          onClick={() => {
                            setOptimisticHref(item.href);
                            setMobileOpen(false);
                          }}
                          className="dashboard-nav-link flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium leading-[1.35] transition-colors"
                        >
                          <item.icon className="h-[15px] w-[15px] shrink-0" />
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
        </div>

        <div className="mt-3 flex flex-col gap-0.5 border-t border-white/[0.08] pt-2.5">
          {canSwitchWorkspace && (
            <Link
              href="/workspaces"
              title={isCompact ? t("nav.switchWorkspace") : undefined}
              aria-label={isCompact ? t("nav.switchWorkspace") : undefined}
              onMouseEnter={isCompact ? (e) => showTooltip(e.currentTarget, t("nav.switchWorkspace")) : undefined}
              onMouseLeave={isCompact ? hideTooltip : undefined}
              className={cn(
                "dashboard-nav-link flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                isCompact && "dashboard-nav-link-compact justify-center px-0",
              )}
            >
              <School className="h-[15px] w-[15px] shrink-0" />
              {!isCompact && <span className="truncate">{t("nav.switchWorkspace")}</span>}
            </Link>
          )}
          <Link
            href="/"
            title={isCompact ? t("nav.publicWebsite") : undefined}
            aria-label={isCompact ? t("nav.publicWebsite") : undefined}
            onMouseEnter={isCompact ? (e) => showTooltip(e.currentTarget, t("nav.publicWebsite")) : undefined}
            onMouseLeave={isCompact ? hideTooltip : undefined}
            className={cn(
              "dashboard-nav-link flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors",
              isCompact && "dashboard-nav-link-compact justify-center px-0",
            )}
          >
            <BookOpenCheck className="h-[15px] w-[15px] shrink-0" />
            {!isCompact && <span className="truncate">{t("nav.publicWebsite")}</span>}
          </Link>
        </div>
      </nav>
    );
  }

  return (
    <div
      className={cn(
        "dashboard-chrome min-h-screen overflow-x-clip transition-[grid-template-columns] duration-200 lg:grid",
        collapsed ? "lg:grid-cols-[72px_minmax(0,1fr)]" : "lg:grid-cols-[276px_minmax(0,1fr)]",
      )}
    >
      <a href="#workspace-main" className="skip-link">
        {t("common.skipToContent")}
      </a>

      {/* Floating Tooltip for Collapsed Desktop Sidebar */}
      {collapsed && tooltip && (
        <div
          role="tooltip"
          className="dashboard-nav-tooltip hidden -translate-y-1/2 lg:block"
          style={{ top: tooltip.top, left: tooltip.left }}
        >
          {tooltip.sub && (
            <span className="mr-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9eb9a9]">
              {tooltip.sub} ·
            </span>
          )}
          <span>{tooltip.label}</span>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "dashboard-sidebar sticky top-0 hidden h-screen flex-col border-r lg:flex",
          collapsed ? "px-2 py-4" : "px-3.5 py-4",
        )}
        aria-label="Organization workspace navigation"
      >
        {/* Brand + Collapse Toggle */}
        <div
          className={cn(
            "flex items-center gap-2",
            collapsed ? "flex-col justify-center gap-2.5" : "justify-between px-1",
          )}
        >
          {collapsed ? (
            <Logo variant="light" iconOnly href="/dashboard" className="[&_img]:h-8 [&_img]:w-8" />
          ) : (
            <div className="dashboard-brand">
              <Logo
                variant="light"
                href="/dashboard"
                className="gap-2 [&_img]:h-8 [&_img]:w-8 [&>span>span:first-child]:text-[1.125rem] [&>span>span:first-child]:tracking-[0.14em] [&>span>span:last-child]:mt-0.5 [&>span>span:last-child]:text-[7.5px] [&>span>span:last-child]:tracking-[0.2em] [&>span>span:last-child]:text-[#dfc46c]"
              />
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onMouseEnter={collapsed ? (e) => showTooltip(e.currentTarget, "Expand sidebar") : undefined}
            onMouseLeave={collapsed ? hideTooltip : undefined}
            className="dashboard-sidebar-toggle shrink-0 rounded-lg p-1.5 transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Organization Identity Card */}
        {!collapsed ? (
          <div className="dashboard-org-card mt-4 rounded-xl border p-3">
            <div className="flex items-start gap-2.5">
              {orgLogoUrl ? (
                <div className="mt-0.5 flex h-9 min-w-9 max-w-[44px] shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-sm ring-1 ring-white/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={orgLogoUrl}
                    alt=""
                    className="h-7 w-auto max-w-[36px] object-contain"
                  />
                </div>
              ) : (
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-xs font-bold text-white ring-1 ring-white/15">
                  {orgName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p
                  title={orgName}
                  className="line-clamp-2 text-[13px] font-semibold leading-tight text-white"
                >
                  {orgName}
                </p>
                <p className="mt-1 truncate text-[11px] font-medium text-[#b5ccbe]">
                  {workspaceLabel(orgRole)}
                </p>
              </div>
            </div>
            {(orgSlug || isDemo) && (
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2">
                {orgSlug ? (
                  <p
                    title={tenantPortalLabel(orgSlug)}
                    className="truncate text-[11px] font-medium text-[#9eb9a9]"
                  >
                    {tenantPortalLabel(orgSlug)}
                  </p>
                ) : (
                  <span />
                )}
                {isDemo && (
                  <span className="shrink-0 rounded-full bg-[#dfc46c] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-[#0a2217]">
                    DEMO
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            className="mt-3 flex justify-center"
            title={`${orgName} · ${workspaceLabel(orgRole)}`}
            onMouseEnter={(e) => showTooltip(e.currentTarget, orgName, workspaceLabel(orgRole))}
            onMouseLeave={hideTooltip}
          >
            {orgLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={orgLogoUrl}
                alt={orgName}
                className="h-9 w-9 rounded-lg bg-white object-contain p-1 shadow-sm ring-1 ring-white/20"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/12 text-xs font-bold text-white ring-1 ring-white/15">
                {orgName.slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>
        )}

        {/* Scrollable Navigation */}
        <div
          className="dashboard-sidebar-scroll mt-3.5 flex-1 overflow-y-auto pr-0.5"
          onScroll={collapsed ? hideTooltip : undefined}
        >
          {renderNav(collapsed)}
        </div>

        {/* Notifications, Account & Attribution Footer */}
        <div className="mt-3 flex flex-col gap-2 border-t border-white/[0.1] pt-3">
          {notificationsEnabled && (
            <div className={cn("dashboard-notification", collapsed && "flex justify-center")}>
              {collapsed ? (
                <NotificationBell variant="icon" />
              ) : (
                <NotificationBell />
              )}
            </div>
          )}

          {!collapsed ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.1] bg-[#0d2f21] px-2.5 py-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#dfc46c]/18 text-[11px] font-semibold text-[#f1df9f] ring-1 ring-[#dfc46c]/30">
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <p title={userName} className="truncate text-[12.5px] font-semibold leading-tight text-[#f4f8f5]">
                  {userName}
                </p>
                <p className="mt-0.5 truncate text-[10.5px] capitalize text-[#9eb9a9]">
                  {orgRole || "member"}
                </p>
              </div>
              <button
                type="button"
                onClick={signOut}
                title={t("nav.signOut")}
                aria-label={t("nav.signOut")}
                className="shrink-0 rounded-md p-1.5 text-[#b5ccbe] transition-colors hover:bg-white/[0.1] hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={signOut}
              title={`${userName} · ${t("nav.signOut")}`}
              aria-label={t("nav.signOut")}
              onMouseEnter={(e) => showTooltip(e.currentTarget, t("nav.signOut"), userName)}
              onMouseLeave={hideTooltip}
              className="dashboard-nav-link dashboard-nav-link-compact flex items-center justify-center rounded-lg transition-colors"
            >
              <LogOut className="h-[17px] w-[17px] shrink-0" />
            </button>
          )}

          {!collapsed && <PlatformCredit tone="inverse" className="px-1 pt-0.5 text-[#8ea999]" />}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-col">
        {/* Desktop Top Utility Header */}
        <header className="dashboard-org-topbar sticky top-0 z-30 hidden h-14 items-center justify-between border-b border-evergreen-950/[0.08] bg-white/92 px-6 backdrop-blur-md lg:flex">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
            <span className="dashboard-org-topbar__identity" title={orgName}>
              {orgLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={orgLogoUrl} alt="" className="dashboard-org-topbar__logo" />
              ) : (
                <span className="dashboard-org-topbar__monogram">
                  {orgName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </span>
            <Link
              href="/dashboard"
              className="truncate font-semibold text-evergreen-950 transition-colors hover:text-evergreen-800"
            >
              {orgName}
            </Link>
            {activeContext.groupTitle && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-soft/45" />
                <span className="truncate text-ink-soft">{activeContext.groupTitle}</span>
              </>
            )}
            {activeContext.itemLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-soft/45" />
                <span className="truncate font-semibold text-evergreen-950">{activeContext.itemLabel}</span>
              </>
            )}
          </nav>
          <div className="flex shrink-0 items-center gap-3">
            <LanguageSwitcher compact />
          </div>
        </header>

        {/* Mobile Topbar */}
        <header className="dashboard-mobile-header sticky top-0 z-40 flex h-[60px] items-center justify-between gap-2 border-b px-3.5 lg:hidden">
          <Link href="/dashboard" className="dashboard-mobile-identity flex min-w-0 items-center gap-2">
            <span className="dashboard-mobile-identity__logo" title={orgName}>
              {orgLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={orgLogoUrl} alt="" className="dashboard-mobile-identity__img" />
              ) : (
                <span className="dashboard-mobile-identity__monogram">
                  {orgName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="dashboard-mobile-identity__name block truncate">{orgName}</span>
              <span className="dashboard-mobile-identity__sub block truncate">
                {workspaceLabel(orgRole)}
              </span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5">
            <LanguageSwitcher compact variant="dark" />
            {notificationsEnabled && (
              <div className="dashboard-mobile-bell">
                <NotificationBell variant="icon" />
              </div>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="dashboard-mobile-menu-btn rounded-lg p-2 transition-colors"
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
            "dashboard-mobile-navigation max-h-[calc(100vh-60px)] overflow-y-auto border-b p-4 shadow-xl lg:hidden",
            !mobileOpen && "hidden",
          )}
        >
          <div className="dashboard-org-card mb-3 flex items-center gap-3 rounded-xl border px-3 py-2.5">
            {orgLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={orgLogoUrl}
                alt=""
                className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-1"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12 text-xs font-bold text-white">
                {orgName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{orgName}</p>
              <p className="truncate text-xs text-[#b5ccbe]">
                {workspaceLabel(orgRole)} · {userName}
              </p>
            </div>
            {isDemo && (
              <span className="shrink-0 rounded-full bg-[#dfc46c] px-2 py-0.5 text-[10px] font-bold text-[#0a2217]">
                DEMO
              </span>
            )}
          </div>
          {renderNav(false)}
          <div className="mt-3 border-t border-white/[0.1] pt-3">
            <button
              type="button"
              onClick={signOut}
              className="dashboard-nav-link flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span>{t("nav.signOut")}</span>
            </button>
            <PlatformCredit tone="inverse" className="mt-2.5 px-2 pb-1 text-[#8ea999]" />
          </div>
        </div>

        <main
          id="workspace-main"
          className="workspace-content mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
