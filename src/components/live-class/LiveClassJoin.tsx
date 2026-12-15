"use client";

import { Button, Card, Field, Input, PageTitle } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

const ERROR_HINTS: Record<string, string> = {
  "404": "This invitation link is not valid. Ask your teacher for a fresh link.",
  "410": "This invitation is no longer usable (expired, revoked or fully used).",
  "409": "This class has already ended.",
  "403": "You are not allowed to join this class.",
};

/**
 * Private invitation landing. The unguessable token is validated by the
 * SERVER before anything happens — the page itself reveals no class details
 * to an invalid token. On success the server-issued participant credential
 * is stored per-class and the student lands in the waiting room.
 */
export function LiveClassJoin({ token }: { token: string }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/live-class/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token,
          display_name: displayName.trim() || undefined,
          guest_name: displayName.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          `${body.error ?? "Join failed."} ${ERROR_HINTS[String(res.status)] ?? ""}`.trim(),
        );
        return;
      }
      sessionStorage.setItem(`evalora-lc-${body.class.id}`, body.access_token);
      router.push(`/live-class/${body.class.id}/room`);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <Card className="p-6 sm:p-8">
        <PageTitle
          eyebrow="Private invitation"
          title="You have been invited to a Live Class"
          subtitle="Your teacher must admit you from the waiting room. Invitations are personal, expiring and revocable — they cannot be shared indefinitely."
        />
        <form onSubmit={join} className="space-y-4">
          <Field
            label="Your name"
            hint="Shown to the teacher and your classmates. If you are signed in, your profile name is used automatically."
          >
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Amina K."
              maxLength={120}
              autoFocus
            />
          </Field>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <Button type="submit" variant="gold" disabled={busy}>
            {busy ? "Joining…" : "Join the class"}
          </Button>
        </form>
        <p className="mt-4 text-xs text-ink-soft">
          Possessing a room address grants nothing: every join passes through server-side
          invitation validation (existence, expiry, revocation and use budget) before a
          participant credential is issued.
        </p>
      </Card>
    </div>
  );
}
