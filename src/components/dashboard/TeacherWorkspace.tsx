/**
 * The teacher's workspace panels.
 *
 * Pure presentational components driven by `deriveWorkspace()`. They hold no
 * state and fetch nothing, so the same markup can be driven by the dashboard
 * (real data) and by the browser harness (synthetic data) — which is what lets
 * the responsive and accessibility checks measure the shipping UI rather than a
 * mock-up of it.
 *
 * Deliberately absent: a chart. A teacher opening this at 07:55 before a 08:00
 * examination needs "11 are sitting, 2 dropped" — not a line graph that needs
 * interpreting. Numbers appear only where they name work.
 */
import type { WorkspaceItem, WorkspaceModel } from "@/lib/teacherWorkspace";
import { Badge, Card, EmptyState } from "@/components/ui";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileEdit,
  Send,
} from "lucide-react";
import Link from "next/link";

const ICONS = {
  mark: ClipboardList,
  publish: Send,
  monitor: Eye,
  close: AlertCircle,
  scheduled: CalendarClock,
  draft: FileEdit,
} as const;

const TONE = {
  mark: "amber",
  publish: "gold",
  monitor: "green",
  close: "red",
  scheduled: "gray",
  draft: "gray",
} as const;

/** One actionable row. The whole row is clickable and is a real link. */
export function WorkspaceQueueItem({ item }: { item: WorkspaceItem }) {
  const Icon = ICONS[item.kind] ?? ClipboardList;
  return (
    <li>
      <Link
        href={item.href}
        data-workspace-item={item.kind}
        className="flex items-start gap-3 rounded-xl border border-evergreen-900/10 bg-white p-3 transition hover:border-evergreen-600/40 hover:shadow-[var(--shadow-card)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream text-evergreen-800">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-evergreen-950">{item.headline}</span>
            <Badge tone={TONE[item.kind] ?? "gray"}>{item.statusLabel}</Badge>
          </span>
          <span className="mt-0.5 block truncate text-sm font-medium text-ink">{item.title}</span>
          <span className="mt-0.5 block break-words text-xs leading-relaxed text-ink-soft">{item.detail}</span>
        </span>
      </Link>
    </li>
  );
}

/** "What needs you" — the reason the dashboard exists. */
export function WorkspaceQueue({ model }: { model: WorkspaceModel }) {
  const { queue, queueSentence, summary } = model;
  return (
    <Card className="p-5" data-testid="workspace-queue">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">What needs you</h2>
        {queue.length > 0 && <Badge tone="amber">{queue.length} item{queue.length === 1 ? "" : "s"}</Badge>}
      </div>
      {/* The sentence summarises a queue that has rows. With no rows the empty
          state says the same thing in a calmer tone, and printing both reads
          like the page stuttered. */}
      {queue.length > 0 && (
        <p className="mt-1 text-sm text-ink-soft" data-testid="workspace-queue-sentence">{queueSentence}</p>
      )}
      {queue.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="Nothing is waiting"
            body={
              summary.drafts > 0
                ? `${summary.drafts} draft${summary.drafts === 1 ? "" : "s"} can be finished whenever you are ready.`
                : "No unmarked scripts, no unpublished results. Your next task appears here as soon as one exists."
            }
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {queue.map((item) => (
            <WorkspaceQueueItem key={`${item.examId}-${item.kind}`} item={item} />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Papers a candidate is sitting on right now. */
export function WorkspaceLive({ model }: { model: WorkspaceModel }) {
  const { live } = model;
  if (live.length === 0) {
    return (
      <Card className="p-5" data-testid="workspace-live">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Running now</h2>
        <p className="mt-1 flex items-center gap-2 text-sm text-ink-soft">
          <CheckCircle2 className="h-4 w-4 text-evergreen-600" aria-hidden="true" />
          No examination is open.
        </p>
      </Card>
    );
  }
  return (
    <Card className="p-5" data-testid="workspace-live">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Running now</h2>
        <Badge tone="green">{live.length} open</Badge>
      </div>
      <ul className="mt-3 space-y-2">
        {live.map((item) => (
          <li key={item.examId}>
            <Link
              href={item.href}
              className="block rounded-xl border border-evergreen-900/10 bg-white p-3 transition hover:border-evergreen-600/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
            >
              <span className="block font-semibold text-evergreen-950">{item.title}</span>
              <span className="mt-0.5 block text-sm text-ink">
                {item.headline}
                {item.className ? ` · ${item.className}` : ""}
              </span>
              <span className="mt-0.5 block text-xs text-ink-soft">{item.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Scheduled assessments, soonest first. */
export function WorkspaceUpcoming({ model }: { model: WorkspaceModel }) {
  const { upcoming } = model;
  if (upcoming.length === 0) return null;
  return (
    <Card className="p-5" data-testid="workspace-upcoming">
      <h2 className="font-display text-lg font-semibold text-evergreen-950">Coming up</h2>
      <ul className="mt-3 space-y-2">
        {upcoming.slice(0, 5).map((item) => (
          <li key={item.examId}>
            <Link href={item.href} className="flex items-baseline justify-between gap-3 rounded-lg px-1 py-1 text-sm hover:underline">
              <span className="truncate font-medium text-evergreen-950">{item.title}</span>
              <span className="shrink-0 text-xs text-ink-soft">{item.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Quick actions. Every target is a route that exists and that the signed-in
 * role may open — the caller decides which to render; this component does not
 * invent permissions.
 */
export function WorkspaceActions({
  actions,
}: {
  actions: { label: string; href: string; hint: string }[];
}) {
  return (
    <Card className="p-5" data-testid="workspace-actions">
      <h2 className="font-display text-lg font-semibold text-evergreen-950">Start something</h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {actions.map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="rounded-xl border border-evergreen-900/10 bg-cream p-3 transition hover:border-evergreen-600/40 hover:shadow-[var(--shadow-card)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
          >
            <span className="block text-sm font-semibold text-evergreen-950">+ {action.label}</span>
            <span className="mt-0.5 block text-xs text-ink-soft">{action.hint}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}
