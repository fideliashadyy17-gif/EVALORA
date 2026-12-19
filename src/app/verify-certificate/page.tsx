import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { VerifyCertificateClient } from "@/components/certificates/VerifyCertificateClient";

export const metadata: Metadata = {
  title: "Verify your certificate",
  description: "Verify an EVALORA competition certificate by its printed number.",
};
export const dynamic = "force-dynamic";

export default function VerifyCertificatePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-900 via-emerald-950 to-slate-950 px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="text-sm font-semibold tracking-wide text-emerald-200 hover:text-white">
          Evalora
        </Link>
        <Link href="/" className="text-xs text-emerald-300/80 hover:text-white">
          ← Back to home
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="mx-auto max-w-2xl rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-xl">
            Loading verifier…
          </div>
        }
      >
        <VerifyCertificateClient />
      </Suspense>
    </main>
  );
}
