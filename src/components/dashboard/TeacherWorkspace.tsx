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
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Eye,
  FileEdit,
  Plus,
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
        className="group flex items-start gap-3.5 rounded-xl border border-evergreen-950/[0.08] bg-[#fafbf9] p-3.5 transition-all hover:border-evergreen-700/30 hover:bg-white hover:shadow-[0_2px_10px_-4px_rgba(6,37,24,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-evergreen-800 shadow-[0_1px_2px_rgba(6,37,24,0.06)] ring-1 ring-evergreen-950/[0.08]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13.5px] font-semibold text-[#062518]">{item.headline}</span>
            <Badge tone={TONE[item.kind] ?? "gray"}>{item.statusLabel}</Badge>
          </span>
          <span className="mt-0.5 block truncate text-[13px] font-medium text-ink">{item.title}</span>
          <span className="mt-0.5 block break-words text-xs leading-relaxed text-ink-soft">{item.detail}</span>
        </span>
        <ChevronRight
          className="mt-2 h-4 w-4 shrink-0 text-ink-soft/45 transition-transform group-hover:translate-x-0.5 group-hover:text-evergreen-800"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

/** "What needs you" — the reason the dashboard exists. */
export function WorkspaceQueue({ model }: { model: WorkspaceModel }) {
  const { queue, queueSentence, summary } = model;
  return (
    <Card className="flex flex-col p-5 sm:p-6" data-testid="workspace-queue">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-evergreen-950/[0.06] pb-3.5">
        <div>
          <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#062518]">What needs you</h2>
          {queue.length > 0 && (
            <p className="mt-0.5 text-[13px] text-ink-soft" data-testid="workspace-queue-sentence">{queueSentence}</p>
          )}
        </div>
        {queue.length > 0 && (
          <Badge tone="amber">{queue.length} item{queue.length === 1 ? "" : "s"}</Badge>
        )}
      </div>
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
        <ul className="mt-4 space-y-2.5">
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
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#062518]">Running now</h2>
          <Badge tone="gray">Quiet</Badge>
        </div>
        <p className="mt-2.5 flex items-center gap-2 text-[13px] text-ink-soft">
          <CheckCircle2 className="h-4 w-4 text-evergreen-700" aria-hidden="true" />
          No examination is open.
        </p>
      </Card>
    );
  }
  return (
    <Card className="p-5" data-testid="workspace-live">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-evergreen-950/[0.06] pb-3">
        <span className="flex items-center gap-2">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-evergreen-500 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-evergreen-600" />
          </span>
          <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#062518]">Running now</h2>
        </span>
        <Badge tone="green">{live.length} open</Badge>
      </div>
      <ul className="mt-3 divide-y divide-evergreen-950/[0.06]">
        {live.map((item) => (
          <li key={item.examId} className="py-2.5 first:pt-1 last:pb-0">
            <Link
              href={item.href}
              className="group flex items-start justify-between gap-3 rounded-lg p-1.5 -mx-1.5 transition-colors hover:bg-[#f5f8f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold leading-snug text-[#062518] group-hover:text-evergreen-800">
                  {item.title}
                </span>
                <span className="mt-1 block text-xs font-medium text-ink">
                  {item.headline}
                  {item.className ? ` · ${item.className}` : ""}
                </span>
                <span className="mt-0.5 block text-[11.5px] text-ink-soft">{item.detail}</span>
              </span>
              <ArrowUpRight
                className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft/45 transition-colors group-hover:text-evergreen-800"
                aria-hidden="true"
              />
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
      <div className="flex items-center justify-between gap-2 border-b border-evergreen-950/[0.06] pb-3">
        <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#062518]">Coming up</h2>
        <span className="text-xs font-medium text-ink-soft">{upcoming.length} scheduled</span>
      </div>
      <ul className="mt-2.5 divide-y divide-evergreen-950/[0.06]">
        {upcoming.slice(0, 5).map((item) => (
          <li key={item.examId}>
            <Link
              href={item.href}
              className="group flex items-baseline justify-between gap-3 py-2.5 text-[13px] transition-colors hover:text-evergreen-800"
            >
              <span className="truncate font-medium text-[#062518] group-hover:text-evergreen-800">{item.title}</span>
              <span className="shrink-0 tabular-nums text-xs text-ink-soft">{item.detail}</span>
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
    <section data-testid="workspace-actions" aria-label="Start something">
      <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
        Quick launch
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {actions.map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="group flex items-start justify-between gap-3 rounded-xl border border-evergreen-950/[0.09] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(6,37,24,0.03)] transition-all hover:border-evergreen-700/35 hover:shadow-[0_4px_14px_-6px_rgba(6,37,24,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#062518] group-hover:text-evergreen-800">
                <Plus className="h-3.5 w-3.5 shrink-0 text-evergreen-700" aria-hidden="true" />
                <span className="truncate">{action.label}</span>
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-ink-soft">{action.hint}</span>
            </span>
            <ArrowUpRight
              className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft/40 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-evergreen-800"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}
