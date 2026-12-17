import Link from "next/link";

const TABS = [
  { key: "assistant", label: "AI Assistant", href: "/admin/ai" },
  { key: "agent", label: "AI Agent", href: "/admin/ai/agents" },
  { key: "approvals", label: "AI Approver", href: "/admin/ai/approvals" },
  { key: "activity", label: "AI Operation Log", href: "/admin/ai/activity" },
] as const;

/**
 * The SaaS AI Operations navigation — the platform twin of the organization
 * workspace's AI workspace sub-nav. Every tab is a real surface: the assistant,
 * agent credentials and task runner, the human approval queue, and the
 * operation journal.
 */
export function AdminAiSubNav({ active }: { active: string }) {
  return (
    <nav aria-label="AI operations navigation" className="flex flex-wrap gap-2">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            active === tab.key
              ? "bg-evergreen-900 text-white"
              : "border border-evergreen-900/15 bg-white/80 text-evergreen-800 hover:bg-evergreen-50"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
