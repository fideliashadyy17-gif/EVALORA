"use client";

import { useFormatting } from "@/components/formatting/FormattingProvider";
import { Badge, ButtonLink, Card, EmptyState, PageTitle, StatCard } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  CLASS_STATUS_LABEL,
  CLASS_STATUS_TONE,
  type LiveClassRecordingSafeRow,
  type LiveClassRow,
} from "@/lib/liveClassShared";
import { CalendarClock, Clapperboard, Film, Plus, Radio, Users, Video } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

/**
 * Live Class hub — ONE page with two honest, data-driven faces:
 *   • teachers/creators: management overview of the classes they own;
 *   • students: upcoming invitations, classes open now, replay-eligible
 *     recordings. Students never see admin tooling; the RLS layer has
 *     already restricted every row to what this user may see.
 */
export function LiveClassHub({
  userId,
  organizationId,
  canCreate,
  orgRole,
}: {
  userId: string;
  organizationId: string | null;
  canCreate: boolean;
  orgRole: string | null;
}) {
  const [classes, setClasses] = useState<LiveClassRow[] | null>(null);
  const [recordings, setRecordings] = useState<LiveClassRecordingSafeRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    (async () => {
      const [cls, rec] = await Promise.all([
        supabase.from("live_classes").select("*").order("created_at", { ascending: false }).limit(200),
        supabase
          .from("live_class_recordings_safe")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      if (cancelled) return;
      if (cls.error) setError(cls.error.message);
      setClasses((cls.data as LiveClassRow[] | null) ?? []);
      setRecordings((rec.data as LiveClassRecordingSafeRow[] | null) ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const mine = useMemo(
    () => (classes ?? []).filter((c) => c.created_by === userId),
    [classes, userId],
  );
  const invited = useMemo(
    () => (classes ?? []).filter((c) => c.created_by !== userId),
    [classes, userId],
  );

  const isOpen = (c: LiveClassRow) => c.status === "waiting" || c.status === "live";
  const isUpcoming = (c: LiveClassRow) => c.status === "draft" || c.status === "scheduled";
  const isPast = (c: LiveClassRow) => c.status === "completed" || c.status === "cancelled";
  const recordingsFor = (ids: string[]) =>
    recordings.filter((r) => ids.includes(r.class_id) && r.status === "completed");

  const teacher = canCreate;
  const shown = teacher ? mine : invited;
  const upcoming = shown.filter(isUpcoming);
  const openNow = shown.filter(isOpen);
  const past = shown.filter(isPast);

  if (error) {
    return (
      <EmptyState
        title="Live Class could not be loaded"
        body={`The classroom service reported: ${error}`}
      />
    );
  }
  if (classes === null) {
    return <p className="py-16 text-center text-sm text-ink-soft">Loading your classes…</p>;
  }

  return (
    <div>
      <PageTitle
        eyebrow={teacher ? "Teacher workspace" : "Student workspace"}
        title={teacher ? "Live Class" : "Your Live Classes"}
        subtitle={
          teacher
            ? "Create private tutoring or group classrooms, admit students from the waiting room, teach with video, chat and a synchronized math whiteboard, then record and replay."
            : "Classes you have been invited to. Enter when they open, and replay recordings after they end."
        }
        action={
          teacher && organizationId ? (
            <ButtonLink href="/live-class/new" variant="gold">
              <Plus className="mr-1.5 inline h-4 w-4" /> New class
            </ButtonLink>
          ) : undefined
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={teacher ? "My classes" : "Invited classes"} value={shown.length} icon={<Video className="h-5 w-5" />} />
        <StatCard label="Open now" value={openNow.length} hint="Waiting room or live" icon={<Radio className="h-5 w-5" />} />
        <StatCard label="Upcoming" value={upcoming.length} hint="Draft or scheduled" icon={<CalendarClock className="h-5 w-5" />} />
        <StatCard
          label={teacher ? "Recordings" : "Replays available"}
          value={teacher ? recordingsFor(mine.map((c) => c.id)).length : recordingsFor(invited.map((c) => c.id)).length}
          hint="Completed recordings"
          icon={<Film className="h-5 w-5" />}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<Video className="h-5 w-5" />}
          title={teacher ? "No classes yet" : "No invitations yet"}
          body={
            teacher
              ? "Create your first tutoring or group classroom and share its private invitation link."
              : "When a teacher invites you to a Live Class, it will appear here. You can also open an invitation link directly."
          }
          action={
            teacher && organizationId ? (
              <ButtonLink href="/live-class/new" variant="gold">
                Create a class
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <ClassCard
              key={c.id}
              row={c}
              owned={c.created_by === userId}
              replayCount={recordingsFor([c.id]).length}
            />
          ))}
        </div>
      )}

      {(upcoming.length > 0 || openNow.length > 0 || past.length > 0) && teacher && (
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <ClassSection title="Open now" rows={openNow} owned replayCount={recordingsFor(openNow.map((c) => c.id)).length} />
          <ClassSection title="Upcoming" rows={upcoming} owned replayCount={0} />
          <ClassSection title="History" rows={past} owned replayCount={recordingsFor(past.map((c) => c.id)).length} />
        </div>
      )}

      <div className="mt-10 rounded-2xl border border-evergreen-900/10 bg-paper p-5 text-xs leading-relaxed text-ink-soft">
        <strong className="text-evergreen-900">Privacy model:</strong> classes are invisible unless
        you created them or hold a valid invitation. Invitation links are unguessable, expiring and
        revocable; entering a room always requires server-side validation.{" "}
        {orgRole ? `Signed in as ${orgRole}.` : null}
      </div>
    </div>
  );
}

function ClassSection({
  title,
  rows,
  owned,
  replayCount,
}: {
  title: string;
  rows: LiveClassRow[];
  owned: boolean;
  replayCount: number;
}) {
  return (
    <Card className="p-5">
      <h3 className="mb-3 font-display text-sm font-semibold uppercase tracking-wide text-ink-soft">
        {title} <span className="text-evergreen-700">({rows.length})</span>
      </h3>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-soft">Nothing here right now.</p>
      ) : (
        <ul className="space-y-2">
          {rows.slice(0, 8).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
              <Link href={`/live-class/${c.id}`} className="truncate hover:text-evergreen-700">
                {c.title}
              </Link>
              <Badge tone={CLASS_STATUS_TONE[c.status]}>{CLASS_STATUS_LABEL[c.status]}</Badge>
            </li>
          ))}
        </ul>
      )}
      {replayCount > 0 && (
        <Link
          href="/live-class/recordings"
          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-evergreen-700 hover:underline"
        >
          <Clapperboard className="h-3.5 w-3.5" /> {replayCount} recording(s)
        </Link>
      )}
      {!owned && <p className="mt-3 text-xs text-ink-soft">Class visible to you as a participant.</p>}
    </Card>
  );
}

function ClassCard({
  row,
  owned,
  replayCount,
}: {
  row: LiveClassRow;
  owned: boolean;
  replayCount: number;
}) {
  const { dateTime: fmtDateTime } = useFormatting();
  const open = row.status === "waiting" || row.status === "live";
  const past = row.status === "completed" || row.status === "cancelled";
  return (
    <Card className="flex flex-col p-5">
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="font-display text-base font-semibold leading-snug text-evergreen-950">
          {row.title}
        </h3>
        <Badge tone={CLASS_STATUS_TONE[row.status]}>{CLASS_STATUS_LABEL[row.status]}</Badge>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full bg-evergreen-50 px-2 py-0.5 font-medium text-evergreen-800">
          {row.format === "tutoring" ? "1:1 tutoring" : "Group class"}
        </span>
        {row.subject && (
          <span className="rounded-full bg-gold-100 px-2 py-0.5 font-medium text-gold-800">
            {row.subject}
          </span>
        )}
        {row.scheduled_at && (
          <span className="rounded-full bg-stone-200/60 px-2 py-0.5 text-stone-700">
            {fmtDateTime(new Date(row.scheduled_at))}
          </span>
        )}
      </div>
      {row.description && (
        <p className="mb-4 line-clamp-2 text-sm text-ink-soft">{row.description}</p>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        {owned && (
          <ButtonLink href={`/live-class/${row.id}`} variant="outline" className="text-xs">
            Manage
          </ButtonLink>
        )}
        {open && (
          <ButtonLink href={`/live-class/${row.id}/room`} variant={owned ? "primary" : "gold"} className="text-xs">
            {row.status === "live" ? "Enter now" : "Go to waiting room"}
          </ButtonLink>
        )}
        {!open && !past && (
          <span className="inline-flex items-center gap-1 rounded-md bg-stone-200/50 px-2.5 py-1.5 text-xs text-stone-600">
            <Users className="h-3.5 w-3.5" /> Not open yet
          </span>
        )}
        {past && (
          <ButtonLink href={replayCount > 0 ? "/live-class/recordings" : `/live-class/${row.id}`} variant="ghost" className="text-xs">
            {replayCount > 0 ? `Watch recording (${replayCount})` : "View class"}
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}
