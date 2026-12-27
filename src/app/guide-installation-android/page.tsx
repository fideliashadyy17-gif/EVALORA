import { Logo } from "@/components/Logo";
import { LOCKDOWN_POLICY } from "@/lib/lockdownPolicy";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Guide d'installation Android — EVALORA Lockdown",
  description:
    "Installer l'APK EVALORA Lockdown sur une tablette élève ou configurer le mode kiosque complet (device owner) sur les tablettes de l'école.",
};

function SvgStep({ kind }: { kind: "settings" | "download" | "install" | "exam" | "kiosk" | "sync" }) {
  const base = { width: 128, height: 92, viewBox: "0 0 128 92", role: "img" as const };
  switch (kind) {
    case "settings":
      return (
        <svg {...base} aria-label="Réglages de sécurité Android">
          <rect x="34" y="6" width="60" height="80" rx="10" fill="#0b3d2e" />
          <rect x="39" y="14" width="50" height="62" rx="4" fill="#f8f5ec" />
          <rect x="45" y="22" width="38" height="6" rx="3" fill="#2563eb" />
          <rect x="45" y="34" width="38" height="6" rx="3" fill="#cbd5e1" />
          <rect x="45" y="46" width="24" height="14" rx="4" fill="#16a34a" />
          <text x="50" y="56" fontSize="9" fill="white" fontWeight="bold">OK</text>
        </svg>
      );
    case "download":
      return (
        <svg {...base} aria-label="Téléchargement de l'APK officielle">
          <rect x="40" y="8" width="48" height="76" rx="7" fill="#0b3d2e" />
          <rect x="45" y="16" width="38" height="56" rx="3" fill="#2563eb" />
          <path d="M64 28v24m0 0-9-9m9 9 9-9" stroke="white" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <rect x="52" y="60" width="24" height="5" rx="2" fill="white" />
        </svg>
      );
    case "install":
      return (
        <svg {...base} aria-label="Installation de l'application EVALORA">
          <rect x="10" y="14" width="108" height="64" rx="10" fill="#f8f5ec" stroke="#0b3d2e" strokeWidth="2" />
          <rect x="22" y="28" width="28" height="28" rx="7" fill="#0b3d2e" />
          <path d="M30 38h12M30 45h12" stroke="white" strokeWidth="2.5" />
          <text x="58" y="39" fontSize="9" fill="#0b3d2e" fontWeight="bold">EVALORA</text>
          <rect x="58" y="48" width="44" height="16" rx="5" fill="#16a34a" />
          <text x="66" y="59" fontSize="9" fill="white" fontWeight="bold">Installer</text>
        </svg>
      );
    case "exam":
      return (
        <svg {...base} aria-label="Lien d'examen ouvre directement l'application">
          <rect x="34" y="6" width="60" height="80" rx="10" fill="#0b3d2e" />
          <rect x="39" y="14" width="50" height="56" rx="3" fill="white" />
          <rect x="45" y="22" width="38" height="7" rx="2" fill="#2563eb" />
          <path d="M45 37h38M45 45h30M45 53h34" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
          <circle cx="64" cy="78" r="3.5" fill="#f59e0b" />
        </svg>
      );
    case "kiosk":
      return (
        <svg {...base} aria-label="Mode kiosque verrouillé par l'école">
          <rect x="34" y="6" width="60" height="80" rx="10" fill="#0b3d2e" />
          <rect x="39" y="14" width="50" height="62" rx="4" fill="#2563eb" />
          <rect x="47" y="26" width="34" height="26" rx="4" fill="white" />
          <path d="M55 39l6 6 12-13" stroke="#16a34a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <rect x="47" y="60" width="34" height="8" rx="3" fill="#f59e0b" />
        </svg>
      );
    default:
      return (
        <svg {...base} aria-label="Sauvegarde continue des réponses">
          <rect x="16" y="14" width="96" height="64" rx="8" fill="#f8f5ec" stroke="#0b3d2e" strokeWidth="2" />
          <path d="M36 46a20 20 0 0 1 34-14" stroke="#2563eb" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M92 46a20 20 0 0 1-34 14" stroke="#16a34a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <text x="48" y="51" fontSize="11" fill="#0b3d2e" fontWeight="bold">✓</text>
        </svg>
      );
  }
}

const STUDENT_STEPS = [
  {
    kind: "settings" as const,
    title: "1. Autoriser l'installation de l'APK",
    body: "Sur la tablette Android, ouvrez Réglages → Sécurité → Installer des applications inconnues, puis autorisez le navigateur (Chrome) ou le gestionnaire de fichiers utilisé pour télécharger l'APK. Revenir en arrière après l'installation est recommandé.",
  },
  {
    kind: "download" as const,
    title: "2. Télécharger uniquement depuis EVALORA",
    body: `Ouvrez la page officielle et appuyez sur « Télécharger l'APK » (version ${LOCKDOWN_POLICY.platforms.android.current_version}). Ne téléchargez jamais une APK envoyée par message ou trouvée sur un autre site. L'application n'est pas sur le Play Store.`,
  },
  {
    kind: "install" as const,
    title: "3. Installer et ouvrir",
    body: "Touchez le fichier téléchargé, puis « Installer ». À la première ouverture, autorisez la caméra et le microphone si l'examen les demande : ils servent au proctoring et restent disponibles pendant l'épreuve.",
  },
  {
    kind: "exam" as const,
    title: "4. Ouvrir le lien de l'examen",
    body: "Ouvrez le lien envoyé par l'école : si l'application est installée, elle s'ouvre directement sur votre examen. Sinon, la page propose l'APK Android. En cas de geste de sortie, l'élève revient sur l'examen, qui n'est ni bloqué ni soumis.",
  },
];

export default function AndroidInstallGuidePage() {
  return (
    <div className="min-h-screen bg-sand text-ink selection:bg-evergreen-900/10">
      <header className="border-b border-evergreen-900/10 bg-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Logo />
          <Link href="/download/secure-browser?platform=android" className="rounded-lg border border-evergreen-900/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-evergreen-900 shadow-sm transition hover:bg-cream">
            ← Télécharger l&apos;APK
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6 sm:py-14">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-evergreen-900/15 bg-evergreen-50 px-3 py-1 text-xs font-semibold text-evergreen-900">
            EVALORA Lockdown · Android
          </span>
          <h1 className="mt-4 font-display text-3xl font-bold text-evergreen-950 sm:text-4xl">
            Guide d&apos;installation illustré
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-ink-soft">
            Deux cas : une tablette personnelle d&apos;élève (épinglage d&apos;écran) et une tablette gérée par l&apos;école
            (mode kiosque complet, propriétaire de l&apos;appareil).
          </p>
        </div>

        <section>
          <h2 className="font-display text-2xl font-bold text-evergreen-950">
            Tablette d&apos;un élève — installation en 4 étapes
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {STUDENT_STEPS.map((s) => (
              <article key={s.title} className="rounded-2xl border border-evergreen-900/15 bg-paper p-6">
                <div className="flex items-start justify-between gap-4">
                  <SvgStep kind={s.kind} />
                </div>
                <h3 className="mt-4 font-semibold text-evergreen-950">{s.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-soft">{s.body}</p>
              </article>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-evergreen-900/15 bg-white p-5 text-xs leading-relaxed text-ink-soft">
            <p className="font-semibold text-evergreen-950">Ce que fait l&apos;application pendant l&apos;examen</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Plein écran immersif et épinglage d&apos;écran ; captures d&apos;écran et aperçu des applications récentes bloqués quand Android le permet (<code>FLAG_SECURE</code>).</li>
              <li>Si l&apos;élève quitte l&apos;écran (geste à trois doigts, bouton Accueil, barre des notifications), l&apos;événement est journalisé pour revue et l&apos;élève est ramené sur l&apos;examen : <strong>aucune soumission automatique supplémentaire et aucune nouvelle sanction</strong>.</li>
              <li>Les réponses sont sauvegardées en continu sur l&apos;appareil et envoyées au serveur. Une coupure réseau, une batterie vide ou un redémarrage ne font rien perdre.</li>
              <li>Caméra, micro, calculatrices et images restent utilisables.</li>
            </ul>
          </div>
        </section>

        <section id="kiosque-ecole">
          <div className="flex items-center gap-4">
            <SvgStep kind="kiosk" />
            <div>
              <h2 className="font-display text-2xl font-bold text-evergreen-950">
                Tablettes de l&apos;école — mode kiosque complet (device owner)
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                Le mode propriétaire de l&apos;appareil permet un verrouillage total : impossible de quitter l&apos;application,
                d&apos;ouvrir une autre application ou de capturer l&apos;écran pendant l&apos;épreuve.
              </p>
            </div>
          </div>
          <ol className="mt-6 space-y-4 rounded-2xl border border-evergreen-900/15 bg-paper p-6 text-sm text-ink-soft">
            <li>
              <strong>1. Réinitialiser la tablette</strong> (usine) avant la première attribution : le mode propriétaire
              ne peut être activé que sur un appareil sans compte Google ajouté.
            </li>
            <li>
              <strong>2. Installer l&apos;APK officielle</strong> depuis <Link href="/download/secure-browser?platform=android" className="font-semibold text-evergreen-800 underline">la page EVALORA</Link> (ou en mode kiosque Android / QR d&apos;entreprise).
            </li>
            <li>
              <strong>3. Attribuer l&apos;application comme propriétaire de l&apos;appareil</strong> depuis un ordinateur relié par USB avec Android Debug Bridge (<code>adb</code>) :
              <pre className="mt-2 overflow-x-auto rounded-xl bg-evergreen-950 p-4 font-mono text-xs text-gold-300">
{`adb install EVALORA-Lockdown-${LOCKDOWN_POLICY.platforms.android.current_version}.apk
adb shell dpm set-device-owner ${LOCKDOWN_POLICY.platforms.android.application_id}/.LockdownDeviceAdminReceiver`}
              </pre>
              Pour un déploiement de parc sans câble, l&apos;équipe IT peut utiliser un QR code de provisioning Android
              entreprise avec <code>android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME</code> pointant vers le même composant.
            </li>
            <li>
              <strong>4. Vérifier le verrouillage</strong> : au lancement d&apos;un examen, l&apos;application démarre le
              mode Lock Task sans demander de confirmation ; les boutons Accueil, Retour et Vue d&apos;ensemble ne permettent
              plus de sortir.
            </li>
            <li>
              <strong>5. Retirer le mode kiosque</strong> (administrateur uniquement, hors examen) :
              <pre className="mt-2 overflow-x-auto rounded-xl bg-evergreen-950 p-4 font-mono text-xs text-gold-300">
{`adb shell dpm remove-active-admin ${LOCKDOWN_POLICY.platforms.android.application_id}/.LockdownDeviceAdminReceiver`}
              </pre>
            </li>
          </ol>
          <p className="mt-4 text-xs text-ink-soft">
            Les mises à jour sont distribuées uniquement par EVALORA : l&apos;application vérifie la version disponible,
            contrôle l&apos;empreinte SHA-256 du fichier téléchargé, puis propose l&apos;installation. La clé de signature est
            conservée dans les secrets GitHub, jamais dans le code source.
          </p>
        </section>

        <section className="rounded-2xl border border-evergreen-900/15 bg-white p-6">
          <div className="flex items-center gap-3">
            <SvgStep kind="sync" />
            <h2 className="font-display text-xl font-bold text-evergreen-950">
              Ce qu&apos;Android ne peut pas bloquer
            </h2>
          </div>
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-ink-soft">
            <li>Les gestes système Android, la barre de notifications et le bouton d&apos;alimentation ne peuvent pas être interceptés par une application ordinaire (élève) ; ils sont journalisés et ramenent à l&apos;examen.</li>
            <li>Une capture avec un second appareil (téléphone photographiant l&apos;écran), une caméra externe ou un ordinateur portable à côté ne peuvent pas être empêchés par logiciel.</li>
            <li>Le déverrouillage par empreinte/mot de passe et les applications système privilégiées restent hors de contrôle d&apos;une application ; seul le mode device owner de l&apos;école réduit ces sorties.</li>
            <li>iPad / iPadOS n&apos;est pas pris en charge par le Lockdown Browser : utiliser Windows ou Android.</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
