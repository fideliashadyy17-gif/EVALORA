# Hébergement sur Cloudflare Workers (OpenNext) — guide opérateur

Statut : **adaptation de code prête, déploiement provisoire non effectué**. Vercel reste le
déploiement de production et le secours. Ce document ne contient aucune valeur de secret.

## 1. Build et déploiement

| Étape | Commande / lieu |
|---|---|
| Point d'entrée unique | `npm run build` → `node scripts/build.mjs` |
| Build Vercel (inchangé) | sans `WORKERS_CI` : `node scripts/verify-arena-build.mjs`, puis `next build --turbopack` |
| Build Cloudflare | avec `WORKERS_CI=1` (posé par Workers Builds) : OpenNext → `.open-next/worker.js` |
| Build Cloudflare à la main | `npm run cf:build` (même résultat) |
| Aperçu local | `npm run cf:preview` |
| Déploiement (Workers Builds) | `npx wrangler deploy` (charge `.open-next/worker.js`) |
| Déploiement provisoire (GitHub) | workflow **Cloudflare Workers deploy** (déclenchement manuel) |

**Réglages Workers Builds retenus** (projet `evalora`, branche `main`) : build `npm run build`,
déploiement `npx wrangler deploy`, aucune variable de build. Les valeurs publiques
`NEXT_PUBLIC_*` par défaut sont dans `scripts/build.mjs` (`CLOUDFLARE_PUBLIC_DEFAULTS`) ; une
variable définie dans le projet Workers Builds prend le pas sur elles. OpenNext appelle
`next build --turbopack` (`buildCommand` dans `open-next.config.ts`), jamais `npm run build`,
donc pas de boucle.

Le workflow exige les secrets de dépôt `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.
Il ne fonctionne qu'une fois le fichier `.github/workflows/cloudflare-deploy.yml` présent sur
la branche par défaut (`main`).

Taille du Worker (mesurée) : 47,5 MiB non compressés, limite 64 MiB.

## 2. Variables à ressaisir

### 2a. Variables de dépôt GitHub (Settings → Secrets and variables → Actions → **Variables**)
Utilisées au build, donc **intégrées au JavaScript public** : ne mettre que des valeurs publiques.

| Nom | Valeur attendue |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé anonyme Supabase (publique par conception) |
| `NEXT_PUBLIC_APP_URL` | adresse du site (ex. `https://evalora-edu.online` ; provisoire : `https://<nom>.<compte>.workers.dev`) |
| `NEXT_PUBLIC_ROOT_DOMAIN` | domaine racine (ex. `evalora-edu.online`) |
| `NEXT_PUBLIC_LIVEKIT_URL` | URL WebSocket LiveKit |

### 2b. Secrets Worker Cloudflare (Workers & Pages → evalora → Settings → Variables and Secrets, type **Secret**)
Jamais dans Git, jamais dans `wrangler.jsonc`.

`SUPABASE_SERVICE_ROLE_KEY`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVE_DISPLAY_TOKEN_SECRET`,
`CRON_SECRET`, `LIVEKIT_EGRESS_S3_SECRET_ACCESS_KEY`, `LIVEKIT_EGRESS_S3_ACCESS_KEY_ID`,
`AI_TRANSCRIPTION_API_KEY`.

### 2c. Variables Worker non secrètes
Dans `wrangler.jsonc` (`vars`, rien à saisir) : `EVALORA_HOSTING`, `EVALORA_QC_RENDERER`,
`LIVEKIT_EGRESS_S3_REGION`, `LIVEKIT_EGRESS_S3_ENDPOINT`, `LIVEKIT_EGRESS_S3_BUCKET`,
`AI_TRANSCRIPTION_BASE_URL`, `AI_TRANSCRIPTION_MODEL`.

À saisir seulement si l'exploitant l'atteste (type **Text**) : `AI_TRANSCRIPTION_STUDENT_DATA=1`.
Sans elle, la transcription reste désactivée sur Workers (refus avant tout envoi).

Contrôle des secrets : le workflow manuel « Cloudflare Worker secret names (audit) » liste les
noms et types, jamais les valeurs.

Déjà fixées dans `wrangler.jsonc` : `EVALORA_HOSTING=cloudflare`, `EVALORA_QC_RENDERER=off`
(le rendu PDF par LibreOffice/PyMuPDF ne tourne pas sur Workers ; les contrôles de mise en page restent actifs).

Non nécessaires sur Cloudflare : toutes les variables `VERCEL_*`.

## 3. Planification (cron)

Une seule planification doit exister. Aujourd'hui : **Vercel cron** `vercel.json` (03:00 UTC,
`/api/cron/close-expired-attempts`). Le Worker n'a **pas** de `triggers` (voir le test de garde-fou).
Ne pas activer de cron Cloudflare tant que la bascule n'est pas décidée ; à la bascule, supprimer
le cron Vercel ou le remplacer, jamais les deux.

## 4. Retour arrière

- Le domaine pointe toujours vers Vercel tant que la bascule n'est pas faite (section 5).
- Pour revenir après une bascule : remettre les enregistrements DNS d'origine (Vercel) et les serveurs de noms d'origine.
- Supprimer ou désactiver le Worker `evalora` (Cloudflare → Workers) si nécessaire ; cela n'affecte pas Vercel.

## 5. Bascule du domaine (non faite — attend l'accord explicite)

À fournir après la fin des tests : enregistrements DNS à recopier (y compris e-mails), serveurs de noms
à changer, procédure de retour arrière, et liste des tests non réalisés.

Liste à exécuter à la bascule, dans cet ordre :
1. `LIVE_DISPLAY_TOKEN_SECRET` : la valeur Cloudflare diffère de celle de Vercel (illisible).
   Conséquence : les liens projecteur déjà émis par Vercel ne seront plus acceptés.
   Après bascule, **régénérer les liens projecteur** des salons en cours.
2. Clé du webhook LiveKit : console LiveKit → Settings → Webhooks → `evalora-live-class` →
   Signing API key = `LIVEKIT_API_KEY` du Worker Cloudflare. Au moment du changement DNS seulement
   (avant, Vercel reçoit des 401). Tester avec « Send a test event » (200 attendu).
3. `NEXT_PUBLIC_APP_URL` = `https://evalora-edu.online` (`scripts/build.mjs`), fusion, redéploiement.
4. Supabase : retirer `workers.dev` des redirections autorisées.
5. Retour arrière : remettre l'ancienne clé LiveKit sur le webhook, puis les enregistrements DNS Vercel.
   Ne retirer aucune clé de Vercel tant que Vercel n'est pas arrêté.

## 6. Limites connues

- Pas de cache incrémental OpenNext configuré (`open-next.config.ts`) : le cache Next est local à chaque instance.
- L'offre gratuite (10 ms de CPU par requête) est probablement insuffisante pour le rendu SSR : à mesurer.
- Démarrage du Worker : limite de 1 s pour le code global ; à mesurer.
