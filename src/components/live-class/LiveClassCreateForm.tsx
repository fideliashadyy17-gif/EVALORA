"use client";

import { Button, Card, Field, Input, PageTitle, Select, Textarea } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Teacher classroom creation: tutoring (1:1) or group. */
export function LiveClassCreateForm({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<"tutoring" | "group">("group");
  const [subject, setSubject] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [duration, setDuration] = useState("60");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/live-class/classes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          organization_id: organizationId,
          title: title.trim(),
          format,
          subject: subject.trim() || undefined,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
          duration_minutes: Number(duration) || 60,
          description: description.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "The class could not be created.");
        return;
      }
      router.push(`/live-class/${body.class.id}`);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <PageTitle
        eyebrow="Live Class"
        title="Create a classroom"
        subtitle="Private by default: nobody can find this class — only people you invite, with a server-validated link, can enter."
      />
      <form onSubmit={submit} className="space-y-4">
        <Field label="Class title">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Quadratic equations — Year 10"
            maxLength={200}
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Format" hint="Tutoring is one teacher with one student; group admits many.">
            <Select value={format} onChange={(e) => setFormat(e.target.value as "tutoring" | "group")}>
              <option value="group">Group classroom</option>
              <option value="tutoring">Private 1:1 tutoring</option>
            </Select>
          </Field>
          <Field label="Subject (optional)">
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Mathematics" maxLength={120} />
          </Field>
          <Field label="Scheduled for (optional)" hint="Leave empty to keep it as a draft.">
            <Input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </Field>
          <Field label="Duration (minutes)">
            <Select value={duration} onChange={(e) => setDuration(e.target.value)}>
              {["30", "45", "60", "90", "120", "180"].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description (optional)">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="What will you cover?"
          />
        </Field>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" variant="gold" disabled={busy || title.trim().length === 0}>
            {busy ? "Creating…" : "Create classroom"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
