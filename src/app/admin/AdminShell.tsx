"use client";

import { Logo } from "@/components/Logo";
import { PlatformCredit } from "@/components/PlatformCredit";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { useI18n } from "@/components/i18n/I18nProvider";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Blocks,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  CreditCard,
  FileCheck2,
  FileStack,
  GraduationCap,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  Library,
  LifeBuoy,
  Lightbulb,
  Link2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenSquare,
  Plus,
  Repeat,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TableProperties,
  Tags,
  Target,
  TrendingUp,
  Trophy,
  Upload,
  UserCog,
  Users,
  Video,
  X,
  Bot,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { enterOrgWorkspace } from "./actions/orgs";

interface NavItem {
  href: string;
  label: string;
  labelKey?: string;
  icon: ComponentType<{ className?: string }>;
  exact?: boolean;
  badgeKey?: keyof ShellCounts;
  secondary?: boolean;
}

interface NavGroup {
  title: string;
  displayLabel: string;
  titleKey?: string;
  icon: ComponentType<{ className?: string }>;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    title: "A. Overview",
    displayLabel: "Executive",
    titleKey: "admin.secA",
    icon: LayoutDashboard,
    items: [
      { href: "/admin", label: "Global Dashboard", labelKey: "admin.globalDashboard", icon: LayoutDashboard, exact: true },
      { href: "/admin/statistics", label: "Platform Statistics", labelKey: "admin.platformStatistics", icon: TrendingUp },
      { href: "/admin/ai", label: "AI Operations Assistant", icon: Bot },
      { href: "/admin/audit", label: "Activity Monitoring", labelKey: "admin.activityMonitoring", icon: Activity },
      { href: "/admin/activity", label: "Recent Operations", labelKey: "admin.recentOperations", icon: ScrollText },
    ],
  },
  {
    title: "B. Organizations & Schools",
    displayLabel: "Organizations",
    titleKey: "admin.secB",
    icon: Building2,
    items: [
      { href: "/admin/organizations", label: "All Organizations", labelKey: "admin.allOrganizations", icon: Building2 },
      { href: "/admin/organizations/access", label: "Organization Platform Access", labelKey: "admin.orgPlatformAccess", icon: Link2 },
      { href: "/admin/classes", label: "Class Management", labelKey: "admin.classManagement", icon: GraduationCap },
      { href: "/admin/organizations/new", label: "Create Organization", labelKey: "admin.createOrganization", icon: Plus, secondary: true },
      { href: "/admin/organizations/admins", label: "Organization Administrators", labelKey: "admin.orgAdministrators", icon: UserCog, secondary: true },
      { href: "/admin/subscriptions", label: "Organization Subscriptions", labelKey: "admin.orgSubscriptions", icon: Repeat, secondary: true },
      { href: "/admin/organizations/settings", label: "Organization Settings", icon: Settings, secondary: true },
      { href: "/admin/demo", label: "DEMO School & Migration", labelKey: "admin.demoSchoolMigration", icon: Sparkles, secondary: true },
    ],
  },
  {
    title: "C. Students & Users",
    displayLabel: "Identity & Users",
    titleKey: "admin.secC",
    icon: Users,
    items: [
      { href: "/admin/users", label: "Platform Users", labelKey: "admin.platformUsers", icon: Users },
      { href: "/admin/students", label: "All Students", labelKey: "admin.allStudents", icon: GraduationCap },
      { href: "/admin/rbac", label: "RBAC & User Role Management", labelKey: "admin.rbacManagement", icon: ShieldCheck },
      { href: "/admin/users/teachers", label: "Teachers", labelKey: "admin.teachers", icon: Users, secondary: true },
      { href: "/admin/users/school-admins", label: "School Administrators", labelKey: "admin.schoolAdministrators", icon: UserCog, secondary: true },
      { href: "/admin/users/roles", label: "Roles & Permissions", labelKey: "admin.rolesPermissions", icon: KeyRound, secondary: true },
      { href: "/admin/students/new", label: "Individual Student Registration", labelKey: "admin.individualStudentRegistration", icon: Plus, secondary: true },
      { href: "/admin/students/bulk", label: "Bulk Student Registration", labelKey: "admin.bulkStudentRegistration", icon: Upload, secondary: true },
      { href: "/admin/students/bulk?mode=import-export", label: "Student Import & Export", labelKey: "admin.studentImportExport", icon: Upload, secondary: true },
      { href: "/admin/students/access", label: "Student Access Management", labelKey: "admin.studentAccessManagement", icon: KeyRound, secondary: true },
    ],
  },
  {
    title: "F. Examinations",
    displayLabel: "Examinations",
    titleKey: "admin.secF",
    icon: FileCheck2,
    items: [
      { href: "/admin/examinations", label: "Examination Dashboard / Manage", labelKey: "admin.manageExams", icon: FileCheck2 },
      { href: "/admin/examinations/monitoring", label: "Monitoring & live supervision", labelKey: "admin.supervision", icon: Activity },
      { href: "/admin/examinations/marking", label: "Marking & Grading", labelKey: "admin.markingGrading", icon: ClipboardList },
      { href: "/admin/examinations/results", label: "Results Management & Candidate Links", labelKey: "admin.resultsManagement", icon: Link2 },
      { href: "/admin/proctoring", label: "Proctoring Oversight", labelKey: "admin.proctoring", icon: Video, badgeKey: "incidents" },
      { href: "/admin/examinations/new", label: "Create Examination", labelKey: "admin.createExam", icon: Plus, secondary: true },
      { href: "/admin/examinations/questions", label: "Examination Questions", labelKey: "admin.examQuestions", icon: Library, secondary: true },
      { href: "/admin/examinations/candidates", label: "Examination Candidates", labelKey: "admin.examCandidates", icon: Users, secondary: true },
      { href: "/admin/examinations/register", label: "Candidate Registration", labelKey: "admin.candidateRegistration", icon: UserCog, secondary: true },
      { href: "/admin/examinations/codes", label: "Candidate Access Codes", labelKey: "admin.candidateAccessCodes", icon: KeyRound, secondary: true },
      { href: "/admin/examinations/invitations", label: "Share Links & Access Codes", labelKey: "admin.shareLinksCodes", icon: Link2, secondary: true },
      { href: "/admin/examinations/links", label: "Exam Link Expiration", labelKey: "admin.examLinkExpiration", icon: CalendarClock, secondary: true },
      { href: "/admin/examinations/retakes", label: "Retake Requests", labelKey: "admin.retakeRequests", icon: ClipboardCheck, secondary: true },
      { href: "/admin/examinations/hints", label: "Examination Hints", labelKey: "admin.examHints", icon: Lightbulb, secondary: true },
      { href: "/admin/examinations/schedule", label: "Schedule", labelKey: "admin.schedule", icon: CalendarClock, secondary: true },
      { href: "/admin/examinations/time-limits", label: "Duration & Time Limits", labelKey: "admin.durationLimits", icon: Clock3, secondary: true },
      { href: "/admin/examinations/score-adjustments", label: "Score Adjustment (Institution)", labelKey: "admin.scoreAdjustments", icon: SlidersHorizontal, secondary: true },
      { href: "/admin/myp-results", label: "MYP Results & Reports", labelKey: "admin.mypResults", icon: GraduationCap, secondary: true },
      { href: "/admin/examinations/reports", label: "Reports & Exports", labelKey: "admin.reportsExports", icon: ScrollText, secondary: true },
    ],
  },
  {
    title: "E. Quiz & Questions",
    displayLabel: "Quizzes & Bank",
    titleKey: "admin.secE",
    icon: Library,
    items: [
      { href: "/admin/questions", label: "Question Bank", labelKey: "admin.questionBank", icon: Library },
      { href: "/admin/quizzes", label: "Quiz Dashboard / Manage Quizzes", labelKey: "admin.manageQuizzes", icon: PenSquare },
      { href: "/dashboard/paper-builder", label: "Question Paper Builder", labelKey: "admin.paperBuilder", icon: FileCheck2 },
      { href: "/admin/questions/new", label: "Create Question", labelKey: "admin.createQuestion", icon: Plus, secondary: true },
      { href: "/admin/quizzes/new", label: "Create Quiz", labelKey: "admin.createQuiz", icon: Plus, secondary: true },
      { href: "/admin/questions/categories", label: "Question Categories", labelKey: "admin.questionCategories", icon: Tags, secondary: true },
      { href: "/admin/questions/types", label: "Question Types", labelKey: "admin.questionTypes", icon: ClipboardList, secondary: true },
      { href: "/admin/questions/templates", label: "Question Templates", labelKey: "admin.questionTemplates", icon: FileStack, secondary: true },
      { href: "/admin/questions/solutions", label: "Answers & Solutions", labelKey: "admin.answersSolutions", icon: FileCheck2, secondary: true },
      { href: "/admin/quizzes/assignments", label: "Quiz Assignments", labelKey: "admin.quizAssignments", icon: Users, secondary: true },
      { href: "/admin/quizzes/results", label: "Quiz Results", labelKey: "admin.quizResults", icon: TrendingUp, secondary: true },
    ],
  },
  {
    title: "D. Live Competition",
    displayLabel: "Competitions",
    titleKey: "admin.secD",
    icon: Trophy,
    items: [
      { href: "/admin/competitions", label: "All Competitions", labelKey: "admin.allCompetitions", icon: Trophy },
      { href: "/admin/competitions/live", label: "Live Monitoring", labelKey: "admin.liveMonitoring", icon: Activity },
      { href: "/admin/competitions/results", label: "Rankings & Results", labelKey: "admin.rankingsResults", icon: Trophy },
      { href: "/admin/competitions/new", label: "Create Competition", labelKey: "admin.createCompetition", icon: Plus, secondary: true },
      { href: "/admin/competitions/configuration", label: "Competition Configuration", labelKey: "admin.competitionConfiguration", icon: Settings, secondary: true },
      { href: "/admin/competitions/participants", label: "Participants", labelKey: "admin.participants", icon: Users, secondary: true },
      { href: "/admin/competitions/register", label: "Participant Registration", labelKey: "admin.participantRegistration", icon: UserCog, secondary: true },
      { href: "/admin/competitions/codes", label: "Access Codes", labelKey: "admin.accessCodes", icon: KeyRound, secondary: true },
      { href: "/admin/competitions/questions", label: "Competition Questions", labelKey: "admin.competitionQuestions", icon: Library, secondary: true },
      { href: "/admin/competitions/events", label: "Event Phases & Monitor", labelKey: "admin.eventPhasesMonitor", icon: Layers, secondary: true },
      { href: "/admin/competitions/pools", label: "Question Pools", labelKey: "admin.questionPools", icon: Tags, secondary: true },
      { href: "/admin/competitions/qualifications", label: "Qualification Review", labelKey: "admin.qualificationReview", icon: ClipboardCheck, secondary: true },
      { href: "/admin/competitions/reports", label: "Competition Reports", labelKey: "admin.competitionReports", icon: TrendingUp, secondary: true },
      // Competitions → Areas of Concentration: academic preparation workflow.
      { href: "/admin/competitions/areas-of-concentration", label: "Areas of Concentration", icon: Target, secondary: true },
    ],
  },
  {
    title: "G. Payments & Subscriptions",
    displayLabel: "Billing & Plans",
    titleKey: "admin.secG",
    icon: CreditCard,
    items: [
      { href: "/admin/payments", label: "Payments", labelKey: "admin.payments", icon: CreditCard, badgeKey: "payments" },
      { href: "/admin/subscriptions", label: "Subscriptions", labelKey: "admin.subscriptions", icon: Repeat },
      { href: "/admin/plans", label: "Subscription Plans", labelKey: "admin.subscriptionPlans", icon: Tags },
      { href: "/admin/plans/modules", label: "Plan & Module Management", labelKey: "nav.planModules", icon: Blocks },
      { href: "/admin/revenue", label: "Billing History & Revenue", labelKey: "admin.billingRevenue", icon: TrendingUp },
      { href: "/admin/payments/new", label: "Manual Payment Management", labelKey: "admin.manualPayments", icon: Plus, secondary: true },
      { href: "/admin/subscriptions#assign", label: "Subscription Overrides", labelKey: "admin.subscriptionOverrides", icon: Settings, secondary: true },
    ],
  },
  {
    title: "H. Platform Administration",
    displayLabel: "Platform & Support",
    titleKey: "admin.secH",
    icon: Settings,
    items: [
      { href: "/admin/support", label: "Support Tickets", labelKey: "admin.supportTickets", icon: LifeBuoy, badgeKey: "tickets" },
      { href: "/admin/control-center", label: "Platform Control Center", labelKey: "admin.controlCenterNav", icon: SlidersHorizontal },
      { href: "/admin/system", label: "System Health", labelKey: "admin.systemHealth", icon: Activity },
      { href: "/admin/settings", label: "Platform Settings", labelKey: "admin.platformSettingsNav", icon: Settings },
      { href: "/admin/notifications", label: "Notifications", labelKey: "admin.notificationsNav", icon: Bell, badgeKey: "unread" },
      { href: "/admin/modules", label: "Modules & Features", labelKey: "admin.modulesFeatures", icon: Blocks, secondary: true },
      { href: "/admin/audit", label: "Audit Logs", labelKey: "admin.auditLogs", icon: ScrollText, secondary: true },
      { href: "/admin/users?role=super_admin", label: "Super Admin Users", labelKey: "admin.superAdminUsers", icon: ShieldCheck, secondary: true },
      { href: "/admin/users/roles", label: "Roles & Permissions", labelKey: "admin.rolesPermissions", icon: ShieldCheck, secondary: true },
      { href: "/admin/control-center/organizations", label: "Organization Configuration", labelKey: "admin.orgConfigNav", icon: Building2, secondary: true },
      { href: "/admin/control-center/history", label: "Configuration History", labelKey: "admin.configHistoryNav", icon: History, secondary: true },
      { href: "/admin/control-center/notifications", label: "Notification Wording", labelKey: "admin.notificationWordingNav", icon: PenSquare, secondary: true },
      { href: "/admin/control-center/reports", label: "Report Templates", labelKey: "admin.reportTemplatesNav", icon: TableProperties, secondary: true },
    ],
  },
  {
    title: "I. Operational Workspace",
    displayLabel: "Workspace Access",
    titleKey: "admin.secI",
    icon: Layers,
    items: [
      { href: "/admin/operations", label: "Full Customer Workspace Access", labelKey: "admin.fullWorkspace", icon: LayoutDashboard },
      { href: "/admin/examinations/results", label: "Results Management & Candidate Links", labelKey: "admin.resultsManagement", icon: Link2, secondary: true },
      { href: "/admin/classes", label: "Class Management (direct)", labelKey: "admin.classManagementDirect", icon: GraduationCap, secondary: true },
      { href: "/admin/examinations/invitations", label: "Exam Links & Codes", labelKey: "admin.examLinksCodes", icon: Link2, secondary: true },
    ],
  },
];

const PINNED_RAIL_ITEMS: NavItem[] = [
  { href: "/admin", label: "Global Dashboard", labelKey: "admin.globalDashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/organizations", label: "All Organizations", labelKey: "admin.allOrganizations", icon: Building2 },
  { href: "/admin/users", label: "Platform Users", labelKey: "admin.platformUsers", icon: Users },
  { href: "/admin/examinations", label: "Examinations", labelKey: "admin.manageExams", icon: FileCheck2 },
  { href: "/admin/examinations/monitoring", label: "Live supervision", labelKey: "admin.supervision", icon: Activity },
  { href: "/admin/proctoring", label: "Proctoring", labelKey: "admin.proctoring", icon: Video, badgeKey: "incidents" },
  { href: "/admin/questions", label: "Question Bank", labelKey: "admin.questionBank", icon: Library },
  { href: "/admin/competitions", label: "Competitions", labelKey: "admin.allCompetitions", icon: Trophy },
  { href: "/admin/payments", label: "Payments", labelKey: "admin.payments", icon: CreditCard, badgeKey: "payments" },
  { href: "/admin/subscriptions", label: "Subscriptions", labelKey: "admin.subscriptions", icon: Repeat },
  { href: "/admin/statistics", label: "Statistics", labelKey: "admin.platformStatistics", icon: TrendingUp },
  { href: "/admin/support", label: "Support", labelKey: "admin.supportTickets", icon: LifeBuoy, badgeKey: "tickets" },
  { href: "/admin/control-center", label: "Control Center", labelKey: "admin.controlCenterNav", icon: SlidersHorizontal },
  { href: "/admin/system", label: "System Health", labelKey: "admin.systemHealth", icon: ShieldCheck },
];

export interface ShellCounts {
  payments: number;
  tickets: number;
  incidents: number;
  unread: number;
}

const cleanGroupHeading = (raw: string) => raw.replace(/^[A-Z]\.\s+/, "");

const fmtBadge = (n: number) => (n > 999 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n));

function isRouteMatch(currentPath: string, item: NavItem): boolean {
  const base = item.href.split(/[?#]/)[0];
  if (item.exact || base === "/admin") return currentPath === base;
  return currentPath === base || currentPath.startsWith(`${base}/`);
}

function useDismiss<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { ref, open, setOpen };
}

export function AdminShell({
  email,
  isPrimary,
  counts,
  platformOrgId,
  children,
}: {
  email: string;
  isPrimary: boolean;
  counts: ShellCounts;
  platformOrgId: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [moduleQuery, setModuleQuery] = useState("");
  const [optimisticHref, setOptimisticHref] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activePath = optimisticHref ? optimisticHref.split(/[?#]/)[0] : pathname;

  // Most-specific matching route across all groups for accurate active state & breadcrumb.
  const activeMatch = useMemo(() => {
    let best: { group: NavGroup; item: NavItem; len: number } | null = null;
    for (const g of GROUPS) {
      for (const it of g.items) {
        if (it.href.includes("?") || it.href.includes("#")) continue;
        if (!isRouteMatch(activePath, it)) continue;
        const len = it.href.length;
        if (!best || len > best.len) best = { group: g, item: it, len };
      }
    }
    return best;
  }, [activePath]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of GROUPS) {
      initial[g.title] = g.title === "A. Overview" || g.title === "B. Organizations & Schools";
    }
    return initial;
  });
  const [expandedSecondary, setExpandedSecondary] = useState<Record<string, boolean>>({});

  const quick = useDismiss<HTMLDivElement>();
  const profile = useDismiss<HTMLDivElement>();

  // Clear optimistic highlight once navigation commits.
  useEffect(() => {
    setOptimisticHref(null);
    setMobileOpen(false);
  }, [pathname]);

  // Keep the active route's category (and secondary drawer if applicable) open.
  useEffect(() => {
    if (!activeMatch) return;
    setOpenGroups((prev) =>
      prev[activeMatch.group.title] ? prev : { ...prev, [activeMatch.group.title]: true },
    );
    if (activeMatch.item.secondary) {
      setExpandedSecondary((prev) =>
        prev[activeMatch.group.title] ? prev : { ...prev, [activeMatch.group.title]: true },
      );
    }
  }, [activeMatch]);

  useEffect(() => {
    setCollapsed(localStorage.getItem("evalora-admin-collapsed") === "1");
  }, []);

  // Keyboard shortcut: `/` focuses global command search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
        return;
      }
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (target?.isContentEditable) return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const toggleCollapsed = () =>
    setCollapsed((v) => {
      localStorage.setItem("evalora-admin-collapsed", v ? "0" : "1");
      return !v;
    });

  const allExpanded = GROUPS.every((g) => Boolean(openGroups[g.title]));
  const toggleAllGroups = () => {
    const next = !allExpanded;
    setOpenGroups(Object.fromEntries(GROUPS.map((g) => [g.title, next])));
  };

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const labelOf = (item: NavItem) => (item.labelKey ? t(item.labelKey) : item.label);
  const groupLabelOf = (g: NavGroup) => (g.titleKey ? cleanGroupHeading(t(g.titleKey)) : g.displayLabel);

  const initials = useMemo(() => {
    const handle = email.split("@")[0] ?? "SA";
    const parts = handle.split(/[._-]+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return handle.slice(0, 2).toUpperCase();
  }, [email]);

  const totalAlerts = counts.payments + counts.tickets + counts.incidents;

  const workspaceForm = (next: string, label: string, Icon: ComponentType<{ className?: string }>) => (
    <form key={next} action={enterOrgWorkspace}>
      <input type="hidden" name="organization_id" value={platformOrgId ?? ""} />
      <input type="hidden" name="next" value={next} />
      <button
        type="submit"
        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden />
        <span>{label}</span>
      </button>
    </form>
  );

  function renderNavItem(item: NavItem, onSelect?: () => void) {
    const Icon = item.icon;
    const isActive = activeMatch?.item.href === item.href && !item.href.includes("?") && !item.href.includes("#");
    const badgeVal = item.badgeKey ? counts[item.badgeKey] : 0;
    const text = labelOf(item);
    return (
      <Link
        key={`${item.href}-${item.label}`}
        href={item.href}
        prefetch={false}
        onClick={() => {
          setOptimisticHref(item.href);
          onSelect?.();
        }}
        data-active={isActive ? "true" : "false"}
        aria-current={isActive ? "page" : undefined}
        className="admin-nav-link group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug transition"
      >
        <Icon
          className={cn(
            "h-[15px] w-[15px] shrink-0 transition-colors",
            isActive ? "text-[#e2c25f]" : "text-slate-400 group-hover:text-slate-200",
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate">{text}</span>
        {badgeVal > 0 && (
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums",
              item.badgeKey === "incidents"
                ? "bg-amber-400/20 text-amber-200 ring-1 ring-inset ring-amber-400/35"
                : item.badgeKey === "payments"
                  ? "bg-emerald-400/20 text-emerald-200 ring-1 ring-inset ring-emerald-400/35"
                  : "bg-[#e2c25f] text-slate-950",
            )}
          >
            {fmtBadge(badgeVal)}
          </span>
        )}
      </Link>
    );
  }

  function renderSidebarNav(isMobile = false) {
    const q = moduleQuery.trim().toLowerCase();
    const filteredGroups = GROUPS.map((g) => {
      if (!q) return g;
      const groupTitleMatch =
        g.title.toLowerCase().includes(q) ||
        g.displayLabel.toLowerCase().includes(q) ||
        groupLabelOf(g).toLowerCase().includes(q);
      const matchedItems = groupTitleMatch
        ? g.items
        : g.items.filter(
            (it) =>
              it.label.toLowerCase().includes(q) ||
              labelOf(it).toLowerCase().includes(q) ||
              it.href.toLowerCase().includes(q),
          );
      return { ...g, items: matchedItems };
    }).filter((g) => g.items.length > 0);

    return (
      <>
        {/* Module filter + expand/collapse toggle */}
        <div className="px-3 pb-2 pt-3">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
              <input
                type="search"
                value={moduleQuery}
                onChange={(e) => setModuleQuery(e.target.value)}
                placeholder={t("admin.findModule")}
                aria-label={t("admin.findModule")}
                className="w-full rounded-lg border border-white/10 bg-white/[0.06] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#e2c25f]/60 focus:bg-white/[0.09] focus:outline-none"
              />
            </div>
            {!q && (
              <button
                type="button"
                onClick={toggleAllGroups}
                title={allExpanded ? "Collapse all categories" : "Expand all categories"}
                aria-label={allExpanded ? "Collapse all categories" : "Expand all categories"}
                className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 transition hover:bg-white/[0.1] hover:text-white"
              >
                {allExpanded ? (
                  <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden />
                )}
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label="Super Admin navigation"
          className="admin-sidebar-scroll flex-1 space-y-1 overflow-y-auto px-2.5 pb-4 pt-1"
        >
          {filteredGroups.length === 0 ? (
            <p role="status" className="rounded-lg border border-dashed border-white/15 px-3 py-5 text-center text-xs text-slate-400">
              No matching module for &ldquo;{moduleQuery}&rdquo;.
            </p>
          ) : (
            filteredGroups.map((g) => {
              const GroupIcon = g.icon;
              const isSearching = Boolean(q);
              const isOpen = isSearching || Boolean(openGroups[g.title]);
              const hasActive = activeMatch?.group.title === g.title;
              const groupAlerts = g.items.reduce(
                (sum, it) => sum + (it.badgeKey ? counts[it.badgeKey] : 0),
                0,
              );
              const primaryItems = isSearching ? g.items : g.items.filter((i) => !i.secondary);
              const secondaryItems = isSearching ? [] : g.items.filter((i) => i.secondary);
              const showSecondary = Boolean(expandedSecondary[g.title]);

              return (
                <div key={g.title} className="pt-0.5">
                  <button
                    type="button"
                    data-has-active={hasActive ? "true" : "false"}
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, [g.title]: !prev[g.title] }))
                    }
                    className={cn(
                      "admin-nav-group-btn flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-bold uppercase tracking-[0.09em] transition",
                      hasActive && !isOpen && "bg-white/[0.06] text-white",
                    )}
                  >
                    <GroupIcon
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        hasActive ? "text-[#e2c25f]" : "text-slate-400",
                      )}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate">{groupLabelOf(g)}</span>
                    {!isOpen && groupAlerts > 0 && (
                      <span className="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9.5px] font-bold leading-none tabular-nums text-amber-200 ring-1 ring-inset ring-amber-400/35">
                        {fmtBadge(groupAlerts)}
                      </span>
                    )}
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
                    )}
                  </button>

                  {isOpen && (
                    <div className="mt-0.5 space-y-0.5 pl-1.5">
                      {primaryItems.map((it) =>
                        renderNavItem(it, isMobile ? () => setMobileOpen(false) : undefined),
                      )}

                      {secondaryItems.length > 0 && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSecondary((prev) => ({
                                ...prev,
                                [g.title]: !prev[g.title],
                              }))
                            }
                            aria-expanded={showSecondary}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-[11px] font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-slate-200"
                          >
                            <span className="h-px flex-1 bg-white/10" aria-hidden />
                            <span>
                              {showSecondary ? "Less" : `More (${secondaryItems.length})`}
                            </span>
                            <ChevronDown
                              className={cn(
                                "h-3 w-3 transition-transform",
                                showSecondary && "rotate-180",
                              )}
                              aria-hidden
                            />
                            <span className="h-px flex-1 bg-white/10" aria-hidden />
                          </button>

                          {showSecondary && (
                            <div className="mt-0.5 space-y-0.5 border-l border-white/[0.08] pl-2 ml-2.5">
                              {secondaryItems.map((it) =>
                                renderNavItem(it, isMobile ? () => setMobileOpen(false) : undefined),
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </nav>

        {/* Bottom footer rail */}
        <div className="border-t border-white/[0.08] bg-black/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-200">
                  {isPrimary ? "Primary Admin" : "Super Admin"}
                </p>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{email}</p>
            </div>
            <Link
              href="/dashboard"
              prefetch={false}
              title="Open Organization Workspace"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.12] hover:text-white"
            >
              <span>Org</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden />
            </Link>
          </div>
          <div className="mt-2.5 border-t border-white/[0.06] pt-2">
            <PlatformCredit tone="inverse" className="text-[10px]" />
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="admin-console flex min-h-screen">
      {/* Desktop Obsidian SaaS Sidebar */}
      <aside
        className={cn(
          "admin-sidebar sticky top-0 hidden h-screen shrink-0 flex-col border-r transition-[width] duration-200 lg:flex",
          collapsed ? "w-[4.5rem]" : "w-[17.5rem]",
        )}
      >
        {/* Brand header */}
        <div className="flex h-[3.75rem] items-center justify-between gap-2 border-b border-white/[0.07] px-3">
          {!collapsed ? (
            <Link href="/admin" prefetch={false} className="flex min-w-0 items-center gap-2.5">
              <div className="admin-brand shrink-0">
                <Logo href={null} iconOnly />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.16em] text-[#e2c25f]">
                  EVALORA
                </p>
                <p className="truncate text-[10px] font-medium text-slate-400">
                  SaaS Control Plane
                </p>
              </div>
            </Link>
          ) : (
            <Link
              href="/admin"
              prefetch={false}
              title="EVALORA SaaS Control Plane"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-[#e2c25f]/15 text-xs font-extrabold tracking-tight text-[#e2c25f] ring-1 ring-inset ring-[#e2c25f]/40"
            >
              EV
            </Link>
          )}
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        {collapsed ? (
          <>
            <nav
              aria-label="Super Admin navigation"
              className="admin-sidebar-scroll flex-1 space-y-1 overflow-y-auto px-2 py-3"
            >
              {PINNED_RAIL_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = isRouteMatch(activePath, item);
                const badgeVal = item.badgeKey ? counts[item.badgeKey] : 0;
                const label = labelOf(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    title={badgeVal > 0 ? `${label} (${badgeVal})` : label}
                    aria-label={label}
                    onClick={() => setOptimisticHref(item.href)}
                    data-active={isActive ? "true" : "false"}
                    className="admin-nav-link relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition"
                  >
                    <Icon className="h-[17px] w-[17px]" aria-hidden />
                    {badgeVal > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#e2c25f] ring-2 ring-[#0a0f17]" />
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-white/[0.08] p-2.5 text-center">
              <button
                type="button"
                onClick={toggleCollapsed}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
              >
                <PanelLeftOpen className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </>
        ) : (
          renderSidebarNav(false)
        )}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside
            id="admin-mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Super Admin navigation"
            className="relative z-10 flex h-full w-[min(86vw,19.5rem)] flex-col border-r text-slate-100 shadow-2xl"
          >
            <div className="flex h-[3.75rem] items-center justify-between border-b border-white/[0.08] px-3.5">
              <Link
                href="/admin"
                prefetch={false}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5"
              >
                <div className="admin-brand">
                  <Logo href={null} iconOnly />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#e2c25f]">
                    EVALORA
                  </p>
                  <p className="text-[10px] text-slate-400">SaaS Control Plane</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Command Bar */}
        <header className="admin-header sticky top-0 z-30 flex h-[3.75rem] items-center justify-between gap-3 border-b px-4 sm:px-6 lg:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              aria-controls="admin-mobile-navigation"
              aria-expanded={mobileOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4.5 w-4.5" aria-hidden />
            </button>

            {/* Dynamic breadcrumb */}
            <div className="hidden min-w-0 items-center gap-1.5 text-xs xl:flex">
              <Link
                href="/admin"
                prefetch={false}
                className="font-semibold text-slate-400 transition hover:text-slate-800"
              >
                Console
              </Link>
              {activeMatch && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden />
                  <span className="truncate font-medium text-slate-500">
                    {groupLabelOf(activeMatch.group)}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden />
                  <span className="truncate font-semibold text-slate-900">
                    {labelOf(activeMatch.item)}
                  </span>
                </>
              )}
            </div>

            {/* Global command search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = query.trim();
                if (q) router.push(`/admin/search?q=${encodeURIComponent(q)}`);
              }}
              className="relative w-full max-w-sm xl:ml-3"
            >
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("admin.globalSearch")}
                aria-label={t("admin.globalSearch")}
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-slate-50/90 pl-9 pr-10 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              {!query && (
                <kbd
                  aria-hidden
                  className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400 sm:inline-block"
                >
                  /
                </kbd>
              )}
            </form>
          </div>

          {/* Right action cluster */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Live operational pulse indicator */}
            <Link
              href="/admin/system"
              prefetch={false}
              title={totalAlerts > 0 ? `${totalAlerts} open platform alerts` : "Platform control plane healthy"}
              className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-slate-300 md:inline-flex"
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  totalAlerts > 0 ? "bg-amber-500" : "bg-emerald-500",
                )}
              />
              <span className="tabular-nums">
                {totalAlerts > 0 ? `${fmtBadge(totalAlerts)} alerts` : "Healthy"}
              </span>
            </Link>

            {/* Quick Create Menu */}
            <div ref={quick.ref} className="relative">
              <button
                type="button"
                onClick={() => quick.setOpen((v) => !v)}
                aria-expanded={quick.open}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5 text-[#e2c25f]" aria-hidden />
                <span className="hidden sm:inline">{t("common.create")}</span>
                <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden />
              </button>
              {quick.open && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.3)]">
                  <p className="px-3 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    Platform actions
                  </p>
                  {[
                    { href: "/admin/organizations/new", label: t("admin.createOrganization"), icon: Building2 },
                    { href: "/admin/examinations/new", label: t("admin.createExam"), icon: FileCheck2 },
                    { href: "/admin/questions/new", label: t("admin.createQuestion"), icon: Library },
                    { href: "/admin/quizzes/new", label: t("admin.createQuiz"), icon: PenSquare },
                    { href: "/admin/competitions/new", label: t("admin.createCompetition"), icon: Trophy },
                    { href: "/admin/students/new", label: t("admin.individualStudentRegistration"), icon: GraduationCap },
                    { href: "/admin/payments/new", label: t("admin.manualPayments"), icon: CreditCard },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        onClick={() => quick.setOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                  {platformOrgId && (
                    <>
                      <div className="my-1.5 border-t border-slate-100" />
                      <p className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                        Direct workspace
                      </p>
                      {workspaceForm("/dashboard/exams/new", "Open Exam Studio", FileCheck2)}
                      {workspaceForm("/dashboard/paper-builder", "Question Paper Builder", FileStack)}
                    </>
                  )}
                </div>
              )}
            </div>

            <NotificationBell
              extraCount={counts.payments + counts.tickets + counts.incidents}
              allHref="/admin/notifications"
              allLabel={t("admin.seeAllAlerts")}
            />

            <LanguageSwitcher compact />

            {/* Profile dropdown */}
            <div ref={profile.ref} className="relative">
              <button
                type="button"
                onClick={() => profile.setOpen((v) => !v)}
                aria-expanded={profile.open}
                aria-label="Super Admin account menu"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white pl-1.5 pr-2.5 text-xs font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-50"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-[10px] font-bold text-[#e2c25f]">
                  {initials}
                </span>
                <span className="hidden max-w-[7rem] truncate sm:inline">
                  {isPrimary ? "Primary" : "Admin"}
                </span>
                <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden />
              </button>
              {profile.open && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.3)]">
                  <div className="border-b border-slate-100 px-3 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-teal-700">
                      {isPrimary ? "Primary Super Admin" : "Super Admin"}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-slate-900">{email}</p>
                  </div>
                  <div className="py-1">
                    <Link
                      href="/admin/control-center"
                      prefetch={false}
                      onClick={() => profile.setOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden />
                      Platform Control Center
                    </Link>
                    <Link
                      href="/admin/rbac"
                      prefetch={false}
                      onClick={() => profile.setOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-slate-500" aria-hidden />
                      RBAC &amp; Access
                    </Link>
                    <Link
                      href="/dashboard"
                      prefetch={false}
                      onClick={() => profile.setOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" aria-hidden />
                      Organization Workspace
                    </Link>
                  </div>
                  <div className="border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={signOut}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden />
                      {t("common.signOut")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="admin-content mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
