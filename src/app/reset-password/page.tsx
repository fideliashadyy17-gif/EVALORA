"use client";

import { AuthError, AuthShell } from "@/components/AuthShell";
import { Button, Field, Input } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    setBusy(true);
    let error: { message: string } | null = null;
    try {
      const supabase = createClient();
      ({ error } = await supabase.auth.updateUser({ password }));
      if (!error) await supabase.auth.signOut();
    } catch {
      error = { message: "Password update is temporarily unavailable. Please try again." };
    } finally {
      setBusy(false);
    }
    if (error) return setError(error.message);
    router.push("/login?reset=1");
  }

  return (
    <AuthShell title="Set a new password" subtitle="Choose a strong password for your account.">
      <form onSubmit={submit} className="space-y-4">
        <AuthError message={error} />
        <Field label="New password">
          <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </Field>
        <Button type="submit" className="w-full py-3" disabled={busy}>
          {busy ? "Updating…" : "Update password"}
        </Button>
      </form>
    </AuthShell>
  );
}
