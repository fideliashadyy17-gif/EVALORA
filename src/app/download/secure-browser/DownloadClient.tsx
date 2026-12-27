"use client";

import { Logo } from "@/components/Logo";
import { Card } from "@/components/ui";
import { LOCKDOWN_POLICY } from "@/lib/lockdownPolicy";
import { detectLockdownPlatform, type LockdownPlatform } from "@/lib/lockdownDevice";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Laptop,
  ShieldCheck,
  Smartphone,
  Tablet,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type Platform = LockdownPlatform;

const ANDROID_VERSION = LOCKDOWN_POLICY.platforms.android.current_version;
const WIN_VERSION = LOCKDOWN_POLICY.platforms.windows.current_version;
const WIN_INSTALLER = LOCKDOWN_POLICY.platforms.windows.installer;
const WIN_SHA_URL = `${WIN_INSTALLER}.sha256`;
const ANDROID_APK_URL = LOCKDOWN_POLICY.platforms.android.apk_download_path;
const ANDROID_VERSION_URL = LOCKDOWN_POLICY.platforms.android.version_path;

function StepIllustration({ step }: { step: 1 | 2 | 3 | 4 }) {
  // Simple inline schematic illustrations so the guide works offline / without external assets.
  const common = { width: 96, height: 72, viewBox: "0 0 96 72", role: "img" as const };
  if (step === 1) {
    return (
      <svg {...common} aria-label="Autoriser l'installation d'une APK">
        <rect x="20" y="6" width="56" height="60" rx="8" fill="#0b3d2e" />
        <rect x="25" y="14" width="46" height="42" rx="3" fill="#f8f5ec" />
        <rect x="30" y="21" width="36" height="5" rx="2" fill="#2563eb" />
        <rect x="30" y="31" width="36" height="5" rx="2" fill="#d1d5db" />
        <rect x="30" y="41" width="16" height="9" rx="3" fill="#16a34a" />
        <text x="38" y="48" fontSize="7" fill="white" fontWeight="bold">OK</text>
      </svg>
    );
  }
  if (step === 2) {
    return (
      <svg {...common} aria-label="Télécharger le fichier APK EVALORA">
        <rect x="28" y="8" width="40" height="56" rx="5" fill="#2563eb" />
        <path d="M48 20v22m0 0-8-8m8 8 8-8" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" />
        <rect x="36" y="48" width="24" height="5" rx="2" fill="white" />
      </svg>
    );
  }
  if (step === 3) {
    return (
      <svg {...common} aria-label="Ouvrir et installer l'APK">
        <rect x="14" y="10" width="68" height="52" rx="8" fill="#f8f5ec" stroke="#0b3d2e" strokeWidth="2" />
        <rect x="24" y="20" width="20" height="20" rx="5" fill="#0b3d2e" />
        <path d="M30 28h8M30 33h8" stroke="white" strokeWidth="2" />
        <text x="50" y="30" fontSize="7" fill="#0b3d2e" fontWeight="bold">EVALORA</text>
        <rect x="50" y="38" width="26" height="12" rx="4" fill="#16a34a" />
        <text x="55" y="46" fontSize="7" fill="white" fontWeight="bold">Installer</text>
      </svg>
    );
  }
  return (
    <svg {...common} aria-label="Lien d'examen ouvre l'application">
      <rect x="20" y="6" width="56" height="60" rx="8" fill="#0b3d2e" />
      <rect x="25" y="16" width="46" height="30" rx="3" fill="white" />
      <path d="M35 28h26M35 35h18" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
      <circle cx="48" cy="56" r="5" fill="#f59e0b" />
    </svg>
  );
}

function AndroidPanel() {
  return (
    <>
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-evergreen-900/15 bg-evergreen-50 px-3 py-1 text-xs font-semibold text-evergreen-900">
          <ShieldCheck className="h-4 w-4 text-evergreen-700" />
          Application officielle Android · Version {ANDROID_VERSION}
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold text-evergreen-950 sm:text-4xl">
          EVALORA Lockdown pour Android
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-ink-soft">
          Pour les tablettes Android des élèves et les tablettes de l&apos;école. L&apos;APK est distribuée
          <strong> uniquement par EVALORA</strong> (pas sur le Play Store), signée avec notre clé officielle.
        </p>
      </div>

      <div className="mt-10 rounded-2xl border-2 border-evergreen-800 bg-evergreen-950 p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-gold-500/20 px-3 py-1 text-xs font-bold text-gold-400">
              <Smartphone className="h-3.5 w-3.5" /> Android 8.0+ · Version {ANDROID_VERSION} · APK signée
            </span>
            <h2 className="mt-2 font-display text-xl font-bold text-white">
              Télécharger l&apos;APK EVALORA Lockdown
            </h2>
            <p className="mt-1 text-xs text-evergreen-200/80">
              Une fois installée, l&apos;application s&apos;ouvre directement sur l&apos;examen depuis le lien envoyé par l&apos;école.
            </p>
          </div>
          <a
            href={ANDROID_APK_URL}
            download
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gold-500 px-5 py-3 text-sm font-bold text-evergreen-950 shadow transition hover:bg-gold-400"
          >
            <Download className="h-4 w-4" /> Télécharger l&apos;APK
          </a>
        </div>
        <p className="mt-4 text-[11px] text-evergreen-300">
          ✓ Épinglage d&apos;écran / plein écran · ✓ Captures bloquées quand Android le permet · ✓ Retour automatique sur l&apos;examen · ✓ Réponses sauvegardées en continu · ✓ Caméra, micro, calculatrices et images fonctionnent
        </p>
        <div className="mt-3 flex flex-wrap gap-4 text-[11px]">
          <a href={ANDROID_VERSION_URL} target="_blank" rel="noreferrer" className="text-gold-300 underline underline-offset-2">
            Empreinte SHA-256 / version
          </a>
          <Link href="/guide-installation-android" className="text-gold-300 underline underline-offset-2">
            Guide illustré pas à pas
          </Link>
        </div>
      </div>

      <div className="mt-10 rounded-2xl border border-evergreen-900/15 bg-paper p-6 sm:p-8">
        <h3 className="font-display text-lg font-bold text-evergreen-950">
          Guide d&apos;installation illustré (tablette élève)
        </h3>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: 1 as const,
              title: "Autoriser cette source",
              text: "Dans Réglages → Sécurité → Installer des applications inconnues, autorisez le navigateur ou votre gestionnaire de fichiers pour EVALORA uniquement.",
            },
            {
              step: 2 as const,
              title: "Télécharger l'APK",
              text: "Appuyez sur « Télécharger l'APK » ci-dessus. N'installez jamais une APK reçue par message ou d'un autre site.",
            },
            {
              step: 3 as const,
              title: "Installer et ouvrir",
              text: "Ouvrez le fichier téléchargé, appuyez sur « Installer », puis « Ouvrir ». L'application demande la caméra et le micro pour l'examen.",
            },
            {
              step: 4 as const,
              title: "Utiliser le lien d'examen",
              text: "Ouvrez le lien de l'école : l'application s'ouvre directement sur votre examen. Si vous quittez, vous revenez sur l'examen sans le bloquer.",
            },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-evergreen-900/10 bg-white p-4">
              <div className="flex items-center justify-between">
                <StepIllustration step={item.step} />
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-evergreen-900 text-xs font-bold text-white">
                  {item.step}
                </span>
              </div>
              <h4 className="mt-3 font-semibold text-evergreen-950">{item.title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">{item.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="font-semibold text-amber-900">Tablettes de l&apos;école (mode kiosque complet) :</p>
          <p className="mt-1 text-amber-900/90">
            L&apos;administrateur attribue l&apos;application comme <strong>propriétaire de l&apos;appareil</strong> (device owner) :
            l&apos;élève ne peut plus quitter l&apos;application ni faire de capture d&apos;écran. La procédure simple est dans le{" "}
            <Link href="/guide-installation-android#kiosque-ecole" className="font-semibold underline">
              guide d&apos;installation pour les écoles
            </Link>.
          </p>
        </div>
      </div>
    </>
  );
}

function IpadPanel({ onSelect }: { onSelect: (platform: Platform) => void }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <div className="inline-flex items-center gap-2 rounded-full border border-amber-400 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
        <AlertTriangle className="h-4 w-4" /> Appareil non pris en charge
      </div>
      <h1 className="mt-4 font-display text-3xl font-bold text-evergreen-950">
        iPad / iPadOS non pris en charge
      </h1>
      <p className="mt-4 rounded-2xl border border-evergreen-900/15 bg-paper p-6 text-base text-ink-soft">
        {LOCKDOWN_POLICY.platforms.ipad.message}
      </p>
      <p className="mt-4 text-sm text-ink-soft">
        iPadOS ne permet pas à une application d&apos;empêcher les gestes système, les captures d&apos;écran ou le
        changement d&apos;application. Pour passer un examen en mode Lockdown, utilisez un ordinateur Windows ou une
        tablette Android gérée par l&apos;école.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => onSelect("windows")}
          className="inline-flex items-center gap-2 rounded-xl bg-evergreen-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Laptop className="h-4 w-4" /> Voir la version Windows
        </button>
        <button
          type="button"
          onClick={() => onSelect("android")}
          className="inline-flex items-center gap-2 rounded-xl border border-evergreen-900/20 bg-white px-4 py-2.5 text-sm font-semibold text-evergreen-900"
        >
          <Smartphone className="h-4 w-4" /> Voir la version Android
        </button>
      </div>
    </div>
  );
}

function WindowsPanel() {
  return (
    <>
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-evergreen-900/15 bg-evergreen-50 px-3 py-1 text-xs font-semibold text-evergreen-900">
          <ShieldCheck className="h-4 w-4 text-evergreen-700" />
          Official Desktop Examination Client
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold text-evergreen-950 sm:text-4xl">
          Download EVALORA Secure Exam Browser
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-ink-soft">
          A dedicated desktop application for examinations that require strict Lockdown. Built for Windows 10 &amp; 11 with
          screen isolation, single-monitor focus enforcement, and hardware-backed cryptographic challenge attestation.
        </p>
      </div>

      <div className="mt-10 rounded-2xl border-2 border-evergreen-800 bg-evergreen-950 p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-gold-500/20 px-3 py-1 text-xs font-bold text-gold-400">
              <Terminal className="h-3.5 w-3.5" /> Windows 10 / 11 · x64 · Version {WIN_VERSION} (Recommended)
            </span>
            <h2 className="mt-2 font-display text-xl font-bold text-white">
              One-Line Fast Setup (PowerShell)
            </h2>
            <p className="mt-1 text-xs text-evergreen-200/80">
              Open <strong>PowerShell</strong> or <strong>Windows Terminal</strong> on your PC and paste this command:
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-black/60 p-4 font-mono text-xs text-gold-300">
          <code className="select-all flex-1 break-all">
            irm https://evalora-edu.online/api/lockdown/install | iex
          </code>
        </div>
        <p className="mt-3 text-[11px] text-evergreen-300">
          ✓ Registers the <code className="text-gold-300 font-mono">evalora-lockdown://</code> protocol · ✓ Creates Desktop &amp; Start Menu shortcuts · ✓ Clean user-level installation
        </p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <Card className="flex flex-col justify-between border-2 border-evergreen-900/20 p-6 sm:p-8">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-evergreen-100 p-2.5 text-evergreen-900">
                <Laptop className="h-6 w-6" />
              </span>
              <span className="rounded-full bg-evergreen-100 px-2.5 py-0.5 text-xs font-semibold text-evergreen-800">
                Windows Bootstrap (.bat)
              </span>
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-evergreen-950">
              Windows Setup Script (.bat)
            </h2>
            <p className="mt-2 text-sm text-ink-soft">
              Automated bootstrap script for Windows. Double-click to download and install the official Secure Browser package and register deep-linking.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-ink-soft">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-evergreen-700" /> Runs without administrator rights</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-evergreen-700" /> Registers <code className="font-mono">evalora-lockdown://</code> protocol</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-evergreen-700" /> Verifies SHA-256 integrity before installation</li>
            </ul>
          </div>
          <div className="mt-8 border-t border-evergreen-900/10 pt-6">
            <a href="/downloads/EVALORA-Lockdown-Setup.bat" download className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-evergreen-900 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-evergreen-800">
              <Download className="h-4 w-4" /> Download Setup Script (.bat)
            </a>
            <p className="mt-2 text-center text-[11px] text-ink-soft">Windows 10 / 11 · Direct Download</p>
          </div>
        </Card>

        <Card className="flex flex-col justify-between border-2 border-evergreen-900/20 p-6 sm:p-8">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-evergreen-100 p-2.5 text-evergreen-900"><Terminal className="h-6 w-6" /></span>
              <span className="rounded-full bg-evergreen-100 px-2.5 py-0.5 text-xs font-semibold text-evergreen-800">
                Standalone Installer (.exe)
              </span>
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-evergreen-950">
              EVALORA Secure Browser {WIN_VERSION}
            </h2>
            <p className="mt-2 text-sm text-ink-soft">
              Official Windows installer for EVALORA Secure Exam Browser. Includes native Ed25519 hardware key protection and isolated examination environment.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-ink-soft">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-evergreen-700" /> Full desktop installer wizard</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-evergreen-700" /> Start Menu &amp; Desktop shortcuts</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-evergreen-700" /> Multi-display and clipboard guard</li>
            </ul>
          </div>
          <div className="mt-8 border-t border-evergreen-900/10 pt-6">
            <div className="flex flex-col gap-2">
              <a href={WIN_INSTALLER} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold-500 px-4 py-3 text-sm font-bold text-evergreen-950 shadow transition hover:bg-gold-400">
                <Download className="h-4 w-4" /> Download Windows Installer (.exe)
              </a>
              <div className="flex items-center justify-between px-1 text-[11px] text-ink-soft">
                <span>Version {WIN_VERSION} (x64)</span>
                <a href={WIN_SHA_URL} target="_blank" rel="noreferrer" className="font-medium text-evergreen-700 underline underline-offset-2 hover:text-evergreen-900">
                  SHA-256 Checksum
                </a>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-12 rounded-2xl border border-evergreen-900/15 bg-paper p-6 sm:p-8">
        <h3 className="font-display text-lg font-bold text-evergreen-950">How to use EVALORA Secure Exam Browser</h3>
        <div className="mt-6 grid gap-6 sm:grid-cols-3">
          <div className="space-y-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-evergreen-900 font-display text-sm font-bold text-white">1</span>
            <h4 className="font-semibold text-evergreen-950">Install Once</h4>
            <p className="text-xs leading-relaxed text-ink-soft">Download and run the installer or paste the one-line setup command in PowerShell. The installer registers the <code className="font-mono text-evergreen-900">evalora-lockdown://</code> protocol handler.</p>
          </div>
          <div className="space-y-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-evergreen-900 font-display text-sm font-bold text-white">2</span>
            <h4 className="font-semibold text-evergreen-950">Click Exam Link</h4>
            <p className="text-xs leading-relaxed text-ink-soft">Open your examination link in Chrome or Edge. Click <strong>&quot;Launch in Secure Browser&quot;</strong> and allow your browser to open the application when prompted.</p>
          </div>
          <div className="space-y-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-evergreen-900 font-display text-sm font-bold text-white">3</span>
            <h4 className="font-semibold text-evergreen-950">Sit Your Paper</h4>
            <p className="text-xs leading-relaxed text-ink-soft">The application starts fullscreen with strict focus enforcement. Complete candidate identification, sit your paper, and submit when finished.</p>
          </div>
        </div>
        <div className="mt-8 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="font-semibold text-amber-900">Troubleshooting &amp; System Requirements:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-amber-900/90">
            <li><strong>Screen flashed and application did not open?</strong> An outdated background process or old protocol handler may be present. Close any existing windows and re-run the <strong>One-Line Fast Setup</strong> above to register the handler cleanly.</li>
            <li><strong>Single Monitor Required:</strong> Disconnect any secondary monitors, TVs, or external displays before starting.</li>
            <li><strong>Close Prohibited Apps:</strong> Close Discord, TeamViewer, AnyDesk, OBS, Zoom, or screen sharing tools before beginning.</li>
          </ul>
        </div>
      </div>
    </>
  );
}

export default function DownloadClient() {
  const [detected, setDetected] = useState<Platform | null>(null);
  const [manual, setManual] = useState<Platform | null>(null);

  useEffect(() => {
    setDetected(detectLockdownPlatform());
  }, []);

  const platform = manual ?? detected ?? "other";

  return (
    <div className="min-h-screen bg-sand text-ink selection:bg-evergreen-900/10">
      <header className="border-b border-evergreen-900/10 bg-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Logo />
          <div className="flex flex-wrap items-center gap-2">
            {detected === "other" && (
              <div className="flex items-center gap-1 rounded-lg border border-evergreen-900/15 bg-white p-1 text-xs">
                <button type="button" onClick={() => setManual("windows")} className={`rounded px-2 py-1 ${platform === "windows" ? "bg-evergreen-900 text-white" : "text-evergreen-900"}`}>Windows</button>
                <button type="button" onClick={() => setManual("android")} className={`rounded px-2 py-1 ${platform === "android" ? "bg-evergreen-900 text-white" : "text-evergreen-900"}`}>Android</button>
                <button type="button" onClick={() => setManual("ipad")} className={`rounded px-2 py-1 ${platform === "ipad" ? "bg-evergreen-900 text-white" : "text-evergreen-900"}`}>iPad</button>
              </div>
            )}
            <Link href="/exam-access" className="rounded-lg border border-evergreen-900/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-evergreen-900 shadow-sm transition hover:bg-cream">
              ← Back to Exam Check-in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
        {detected === null && (
          <p className="mb-6 text-center text-xs text-ink-soft">Détection de votre appareil…</p>
        )}
        <div className="mb-8 flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${platform === "windows" ? "border-evergreen-800 bg-evergreen-900 text-white" : "border-evergreen-900/15 bg-white text-evergreen-900"}`}>
            <Laptop className="h-3.5 w-3.5" /> Windows
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${platform === "android" ? "border-evergreen-800 bg-evergreen-900 text-white" : "border-evergreen-900/15 bg-white text-evergreen-900"}`}>
            <Smartphone className="h-3.5 w-3.5" /> Android
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${platform === "ipad" ? "border-amber-400 bg-amber-50 text-amber-900" : "border-evergreen-900/15 bg-white text-evergreen-900"}`}>
            <Tablet className="h-3.5 w-3.5" /> iPad
          </span>
        </div>

        {platform === "android" && <AndroidPanel />}
        {platform === "ipad" && <IpadPanel onSelect={setManual} />}
        {platform === "windows" && <WindowsPanel />}
        {platform === "other" && (
          <div className="text-center">
            <h1 className="font-display text-3xl font-bold text-evergreen-950">Choisissez votre appareil</h1>
            <p className="mx-auto mt-3 max-w-xl text-sm text-ink-soft">
              Le lien d&apos;examen détecte automatiquement votre appareil : Windows propose l&apos;exécutable, Android
              l&apos;APK, et iPad affiche un message « non pris en charge ».
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => setManual("windows")} className="inline-flex items-center gap-2 rounded-xl bg-evergreen-900 px-5 py-3 text-sm font-semibold text-white"><Laptop className="h-4 w-4" /> Windows (.exe)</button>
              <button type="button" onClick={() => setManual("android")} className="inline-flex items-center gap-2 rounded-xl bg-gold-500 px-5 py-3 text-sm font-bold text-evergreen-950"><Smartphone className="h-4 w-4" /> Android (.apk)</button>
              <button type="button" onClick={() => setManual("ipad")} className="inline-flex items-center gap-2 rounded-xl border border-evergreen-900/20 bg-white px-5 py-3 text-sm font-semibold text-evergreen-900"><Tablet className="h-4 w-4" /> iPad</button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
