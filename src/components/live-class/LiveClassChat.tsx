"use client";

import { useFormatting } from "@/components/formatting/FormattingProvider";
import { Button, Input } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { LiveClassParticipantRow } from "@/lib/liveClassShared";
import { Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

interface ChatMessage {
  id: string;
  participant_id: string;
  body: string;
  created_at: string;
}

/**
 * Classroom chat — class-isolated by construction: the realtime channel is
 * filtered to this class id and RLS (lcm_select) decides, per subscriber,
 * which rows they may receive: admitted+live for students, teachers for
 * management, read-only history for former participants after the class
 * ends. Writes always travel through the server gate (admitted + live,
 * chat-disable honored).
 */
export function LiveClassChat({
  classId,
  tokenHeader,
  canSend,
  disabledReason,
  mode = "realtime",
}: {
  classId: string;
  tokenHeader: Record<string, string>;
  canSend: boolean;
  disabledReason?: string;
  /** `poll` = credential-only (guest) participants read via the server route. */
  mode?: "realtime" | "poll";
}) {
  const { time: fmtTime } = useFormatting();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadNames = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("live_class_participants_safe")
      .select("id, display_name")
      .eq("class_id", classId);
    if (data) {
      const map: Record<string, string> = {};
      for (const row of data as Pick<LiveClassParticipantRow, "id" | "display_name">[]) {
        map[row.id] = row.display_name;
      }
      setNames(map);
    }
  }, [classId]);

  useEffect(() => {
    let cancelled = false;

    if (mode === "poll") {
      // Credential-only participants (guests): uid-gated realtime cannot
      // deliver their rows, so the server route (class-scoped credential)
      // is the authorized read path.
      const pull = async () => {
        try {
          const res = await fetch(`/api/live-class/classes/${classId}/chat`, { headers: tokenHeader });
          const body = await res.json().catch(() => ({}));
          if (!cancelled && res.ok && Array.isArray(body.messages)) {
            setMessages(body.messages as ChatMessage[]);
            if (body.names) setNames(body.names as Record<string, string>);
          }
        } catch {
          /* transient — next tick retries */
        }
      };
      pull().catch(() => undefined);
      const t = setInterval(() => pull().catch(() => undefined), 3000);
      return () => {
        cancelled = true;
        clearInterval(t);
      };
    }

    const supabase = createClient();
    const mergeRows = (rows: ChatMessage[]) => {
      setMessages((prev) => {
        const map = new Map(prev.map((m) => [m.id, m]));
        for (const r of rows) map.set(r.id, r);
        return [...map.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
      });
    };
    (async () => {
      const [history] = await Promise.all([
        supabase
          .from("live_class_messages")
          .select("id, participant_id, body, created_at")
          .eq("class_id", classId)
          .order("created_at", { ascending: true })
          .limit(500),
        loadNames(),
      ]);
      if (!cancelled && history.data) setMessages(history.data as ChatMessage[]);
    })();

    const channel = supabase
      .channel(`live-class-chat-${classId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "live_class_messages", filter: `class_id=eq.${classId}` },
        (payload) => {
          const row = payload.new as ChatMessage;
          setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
          if (!names[row.participant_id]) loadNames().catch(() => undefined);
        },
      )
      .subscribe();

    // Delivery fallback: realtime is the fast path, but a missed socket
    // frame must never strand a classroom without chat. The authorized
    // server route re-syncs the list on a slow cadence; rows dedupe by id.
    const pull = async () => {
      try {
        const res = await fetch(`/api/live-class/classes/${classId}/chat`, { headers: tokenHeader });
        const body = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && Array.isArray(body.messages)) {
          mergeRows(body.messages as ChatMessage[]);
          if (body.names) setNames(body.names as Record<string, string>);
        }
      } catch {
        /* transient — next tick retries */
      }
    };
    const fallback = setInterval(() => pull().catch(() => undefined), 5000);

    return () => {
      cancelled = true;
      clearInterval(fallback);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, mode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/live-class/classes/${classId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", ...tokenHeader },
        body: JSON.stringify({ body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Message could not be sent.");
      } else {
        setDraft("");
      }
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-1 py-2">
        {messages.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-soft">
            No messages yet. Chat opens for students while the class is live.
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className="rounded-xl bg-cream px-3 py-2">
            <div className="mb-0.5 flex items-baseline justify-between gap-2">
              <span className="truncate text-xs font-semibold text-evergreen-800">
                {names[m.participant_id] ?? "Participant"}
              </span>
              <span className="shrink-0 text-[10px] text-ink-soft">
                {fmtTime(new Date(m.created_at))}
              </span>
            </div>
            <p className="whitespace-pre-wrap break-words text-sm text-evergreen-950">{m.body}</p>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      {error && (
        <p role="alert" className="mb-1 rounded-lg bg-red-50 px-2 py-1.5 text-xs text-red-700">{error}</p>
      )}
      {canSend ? (
        <form onSubmit={send} className="flex gap-2 pt-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message the class…"
            maxLength={4000}
            className="flex-1"
          />
          <Button type="submit" variant="primary" disabled={busy || !draft.trim()} aria-label="Send message">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      ) : (
        <p className="pt-2 text-xs text-ink-soft">{disabledReason ?? "Chat is not available to you right now."}</p>
      )}
    </div>
  );
}
