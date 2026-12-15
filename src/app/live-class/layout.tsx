import { Logo } from "@/components/Logo";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Standalone Live Class shell. Deliberately NOT inside the dashboard chrome:
 * students and guests arrive here from private invitation links and must
 * never pass through competition, exam or assessment surfaces.
 */
export default function LiveClassLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-cream text-evergreen-950">
      <header className="border-b border-evergreen-900/10 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/live-class" className="flex items-center gap-2.5">
            <Logo />
            <span className="font-display text-sm font-semibold tracking-tight text-evergreen-950">
              Live Class
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/live-class" className="text-ink-soft hover:text-evergreen-800">
              My classes
            </Link>
            <Link href="/live-class/recordings" className="text-ink-soft hover:text-evergreen-800">
              Recordings
            </Link>
            <Link href="/dashboard" className="text-ink-soft hover:text-evergreen-800">
              Dashboard
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
