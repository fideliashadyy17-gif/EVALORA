# EVALORA — Supervision continue, maintenance préventive et réponse aux incidents

Référence de posture : `docs/SECURITY_AUDIT_2026-12-13.md`, commit `38bfe09b85bc8ec1aa66b98695094f1663eec3b8`, PR #265–#282.
Cible : `https://evalora-edu.online` · projet Supabase `nqxqisjtbfsratgztmch` · dépôt `fideliashadyy17-gif/EVALORA`.

> **Règle d’honnêteté des preuves.** Un contrôle n’est « actif » que lorsque son exécution réelle a été vérifiée. Une sonde qui ne tourne pas est `NOT RUN` ; une couverture BD/Auth non configurée est `NOT CONFIGURED` ; un ratio de sondes CI n’est **jamais** un SLA de disponibilité.

## 1. Automatisations et cadences

| Workflow | Cadence (UTC) | Périmètre prouvé | Secrets | Artefacts |
|---|---|---|---|---|
| `security-daily.yml` | 05:23 tous les jours + push `main` pertinent + PR monitoring | `/api/health` + SHA servi (fenêtre de rollout 15 min), TLS 1.2/1.3 + expiration, CSP/HSTS/nosniff/frame/Referrer/Permissions-Policy, refus anonymes API (`404` = régression, pas un refus sain), buckets privés non exposés, tests fixtures du monitoring ; dérive Supabase si activée | Aucun pour la sonde HTTPS | `production-sentinel-*` (90 j) |
| `security-weekly.yml` | Lundi 06:17 | `npm audit` prod + dev (FAIL si high/critical prod ou audit illisible), ESLint, `tsc --noEmit`, `npm test` complet, hygiène des secrets CI, syntaxe shell des workflows, validité `dependabot.yml`, dérive Supabase si activée | Aucun pour le job principal | `weekly-dependencies-*` (90 j) |
| `security-monthly.yml` | 1er du mois 07:11 | Revue comptes privilégiés/MFA/RLS/Storage (si activée, sinon revue SQL manuelle obligatoire) + rapport sur l’**historique réel** des runs sur 30 j, publié en artefact (365 j) et en commentaire de commit | `GITHUB_TOKEN` éphémère (`actions:read`, `contents:write`) | `monthly-security-report-*` (365 j) |
| `security-supabase-drift.yml` | Réutilisable + manuel | `scripts/monitoring/sql/security-baseline.sql` (1 seul `SELECT`) + `GET /v1/projects/{ref}/config/auth` réduit en mémoire, diff contre `security/baseline/supabase-security-baseline.json` | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` sur l’environnement protégé `security-monitoring` | `supabase-drift-*` (90 j, sans secret) |
| Dependabot (`.github/dependabot.yml`) | Lundi 05:45 / 06:00 | PR de mise à jour npm + GitHub Actions ; mineurs/patchs groupés, **majeurs isolés** pour revue | Géré par GitHub | PR Dependabot |
| Vercel (`vercel.json`) | 03:00 tous les jours | Cron existant `/api/cron/close-expired-attempts` (hors périmètre de ce pack, ne pas dupliquer) | `CRON_SECRET` existant | Logs Vercel |

### Commandes locales

```bash
node scripts/monitoring/production-sentinel.mjs --base https://evalora-edu.online \
  --expect-commit <sha_main> --out logs/production-sentinel.json
node scripts/monitoring/dependency-sentinel.mjs --out logs/dependency-sentinel.json
node scripts/test-monitoring-baseline.mjs
node scripts/test-monitoring-sentinels.mjs
node scripts/test-monitoring-workflows.mjs
```

## 2. Activation de la dérive Supabase/Auth (action manuelle requise, limitation exacte)

**Pourquoi cette étape ne peut pas être faite par l’agent :**
1. le token GitHub disponible dans le sandbox reçoit `403` sur les endpoints d’administration (dont l’écriture des secrets/variables d’environnement) ;
2. le connecteur Supabase sait lire la base et `get_auth_config`, mais **ne peut pas écrire un secret GitHub** ;
3. le token Management API n’existe pas dans l’environnement du sandbox et ne doit jamais être collé dans le chat, le dépôt ou un input `workflow_dispatch` (lisibles publiquement sur un dépôt public).

**Limitation de privilege à connaître :** un *Personal Access Token* Supabase n’a pas de scope « lecture seule » — il donne l’administration Management API du compte. Il est donc traité comme un secret **privilégié** (garde `test-ci-secret-hygiene.mjs`) et placé derrière un environnement avec approbation. Réduisez le blast radius : compte de service dédié n’ayant accès qu’à ce projet, token dédié, rotation ≤ 90 jours, révocation immédiate en cas de doute. Le SQL exécuté, lui, est un `SELECT` unique vérifié par test (aucun DDL/DML/`SET`).

**Procédure (≈ 5 minutes) :**
1. Supabase Dashboard → **Account → Access Tokens** → créer `evalora-security-monitoring` (idéalement depuis un compte de service restreint à l’organisation/projet EVALORA).
2. GitHub → **Settings → Environments → New environment** → `security-monitoring` :
   - activer **Required reviewers** (au moins un maintainer) ;
   - **Deployment branches and tags** → limiter à `main` ;
   - **Environment secrets** : `SUPABASE_ACCESS_TOKEN` (valeur du token), `SUPABASE_PROJECT_REF` = `nqxqisjtbfsratgztmch`.
3. GitHub → **Settings → Secrets and variables → Actions → Variables → New repository variable** : `SECURITY_MONITORING_SUPABASE_ENABLED` = `true`. Sans cette variable, les workflows affichent explicitement `NOT CONFIGURED` au lieu d’échouer chaque nuit ou de prétendre couvrir la BD.
4. **Vérification obligatoire :** Actions → *Security — daily production sentinel* → **Run workflow** (`main`). Contrôler que le job `supabase-drift` s’exécute, que le rapport `logs/supabase-drift.md` est `CLEAN` (ou que chaque `REVIEW` est qualifié), puis vérifier la première exécution **planifiée**. Tant que ces deux preuves n’existent pas, la supervision BD récurrente est **non active**.

**Alternative de moindre privilège (si un PAT est refusé par la politique interne) :** créer un rôle PostgreSQL dédié sans droit de table, autorisé uniquement à exécuter une fonction `SECURITY DEFINER` à `search_path` figé renvoyant ce même JSON pseudonymisé, et lire Auth via une revue Dashboard mensuelle. Ne jamais utiliser `SUPABASE_SERVICE_ROLE_KEY` pour cette supervision (contournement RLS, volontairement absent des environnements CI).

### Procédure manuelle mensuelle tant que la variable est absente

```bash
node scripts/monitoring/supabase-baseline.mjs query > /tmp/evalora-baseline.sql
# Exécuter ce SELECT unique dans Supabase Dashboard → SQL Editor (rôle postgres, lecture seule).
# Enregistrer le JSON brut dans /tmp/evalora-raw.json (hors Git), puis réduire la config Auth :
node scripts/monitoring/supabase-baseline.mjs snapshot /tmp/evalora-raw.json \
  --auth-config /tmp/evalora-auth-reduced.json --out /tmp/evalora-current.json
node scripts/monitoring/supabase-baseline.mjs diff --current /tmp/evalora-raw.json \
  --auth-config /tmp/evalora-auth-reduced.json --out /tmp/evalora-drift.md
# Détruire les temporaires après revue ; ne jamais committer de réponse Auth brute.
```

## 3. Sévérités et re-baselining

- **CRITICAL** (échec du gate, traitement immédiat) : RLS désactivée/absente, perte de politiques, changement des politiques `storage.objects`, bucket privé devenu public, plafond de taille ou allowlist MIME supprimé (`NULL` préservé par le SQL), MIME actif sur bucket public, `SECURITY DEFINER` sans `search_path`, corps d’une fonction de privilège modifié, `EXECUTE` élargi à `anon`/`authenticated`, grant d’écriture sur une table `security_*`, MFA privilégié désactivé ou grâce prolongée, compte privilégié sans TOTP après la grâce, score hors bornes, régression Auth (HIBP/TOTP/notifications coupés, autoconfirm, JWT/session allongés, CAPTCHA activé sans secret, SMTP perdu).
- **REVIEW** (échec du gate jusqu’à revue humaine) : toute autre dérive de configuration (nouvelle table avec RLS, réécriture de politique à nombre constant, catalogue de fonctions modifié, nouveau compte privilégié, changement Auth non régressif).
- **WARN** (signalé, n’échoue pas) : TOTP non enrôlé **pendant** la grâce avec compte à rebours, pic d’échecs de récupération MFA, écarts Dashboard connus, advisory dev/modéré, certificat < 21 j, `--skip-storage`.
- **INFO** : volumes d’audit, file d’incidents (`security_incidents_unresolved`), salles LiveKit ouvertes — **jamais** qualifiés d’office de vulnérabilités.

**Re-baselining = décision revue en PR.** Confirmer que chaque `REVIEW` correspond à une migration/configuration voulue, régénérer le snapshot avec `supabase-remote.mjs` + `supabase-baseline.mjs snapshot`, vérifier l’auto-diff vierge et les tests, puis fusionner. Ne jamais réécrire la baseline pour faire disparaître une alerte non expliquée. Ne jamais retaper les empreintes à la main : lors d’une capture sectionnée, vérifier chaque section par digest SHA-256 calculé des deux côtés.

### GRANT ≠ accès effectif

`public.audit_logs` et `public.platform_settings` portent les GRANT de table par défaut de Supabase (`anon`/`authenticated`). L’accès effectif reste borné par les politiques RLS et les triggers (dont `security_audit_logs_append_only`). **Ne pas révoquer l’INSERT d’`audit_logs`** : cela casserait la journalisation. La baseline surveille les deux couches (grants + RLS + trigger).

## 4. MFA des comptes privilégiés (échéance 2026-12-20T05:03:35.912721Z)

Politique `security_privileged_mfa` : `enabled=true`, grâce 7 j, 10 codes de récupération. L’enrôlement TOTP est une **action humaine du titulaire** (secret TOTP personnel) ; l’agent ne peut ni le générer à sa place ni l’affaiblir.

| Empreinte | Rôles | État au 13/12 | Action avant l’échéance |
|---|---|---|---|
| `3bea294e12f52c76` | `super_admin` | 0 TOTP vérifié, en grâce, non verrouillé | Enrôler un authenticator TOTP + générer/stocker les codes de récupération hors ligne |
| `908678efceaa3f63` | `owner`, `super_admin` | idem | idem |
| `9e3d5577abb0eed6` | `owner` | idem | idem |

Parcours : connexion du titulaire → paramètres de sécurité EVALORA → enrôlement TOTP → vérification AAL2 → génération des 10 codes de récupération (coffre hors ligne) → déconnexion/reconnexion avec second facteur. Après la grâce, l’écriture privilégiée est bloquée tant que `mfa_satisfied` est faux ; la récupération par code entraîne la perte de grâce et la ré-enrôlement immédiat, et `security_admin_reset_mfa` laisse une trace d’audit.

Vérification lecture seule : relancer `security-baseline.sql` ; chaque compte doit avoir `verified_totp >= 1`, `locked=false`, `recovery_codes_total >= 1`, et `mfa_events_targeting_privileged_7d` doit être investigué s’il est `> 0`.

## 5. Réglages Auth Dashboard (procédures manuelles, preuve avant déclaration)

Le connecteur `update_auth_config` ne couvre **pas** ces champs ; aucun réglage incomplet ne doit être activé. Chemin commun : Supabase Dashboard → projet `nqxqisjtbfsratgztmch` → **Authentication**.

1. **Mot de passe ≥ 12** : *Sign In / Providers → Email → Password* → minimum length `12`. Vérifier d’abord le message UI côté inscription/réinitialisation EVALORA ; les mots de passe existants ne sont pas réécrits, communiquer la politique de renouvellement.
2. **HaveIBeenPwned** : *Attack Protection → Compromised passwords (HaveIBeenPwned)* → activer (aucune clé requise côté Supabase ; tester ensuite un mot de passe connu compromis sur un compte jetable `.invalid`, jamais sur un compte réel).
3. **Notifications de sécurité (7)** : *Emails → Security notifications* → activer password changed, email changed, phone changed, MFA factor enrolled/unenrolled, identity linked/unlinked. **Prérequis :** sans SMTP personnalisé, le quota d’e-mails intégré est faible (`rate_limit_email_sent=2/h`) — configurer SMTP d’abord pour une délivrabilité réelle.
4. **SMTP personnalisé** : *Emails → SMTP Settings* → renseigner hôte/port/utilisateur/mot de passe/expéditeur d’un fournisseur vérifié (SPF/DKIM/DMARC sur `evalora-edu.online`), envoyer un e-mail de test, puis seulement déclarer actif. Actuellement `smtp_host=null` → **non configuré**.
5. **CAPTCHA** : *Attack Protection → CAPTCHA* → obtenir les clés hCaptcha/Turnstile, renseigner le secret Supabase **et** la clé de site côté formulaires EVALORA, tester le rendu + le refus sans jeton, puis activer. Activer sans secret est détecté **CRITICAL** ; actuellement `security_captcha_enabled=false`, `security_captcha_secret=null` → **non activé volontairement**.
6. **Redirects** : *URL Configuration* : la liste contient `http://localhost:3000/**` et des wildcards de preview Vercel. Recommandation : utiliser un projet Supabase de développement distinct et retirer le loopback de production si inutilisé ; conserver uniquement les wildcards de preview strictement nécessaires (risque de redirection à qualifier, pas une compromission constatée).
7. **Durcissement session/mot de passe** : `security_update_password_require_current_password=false`, `sessions_inactivity_timeout=0`, `sessions_timebox=0`. À évaluer avec l’UX examen (une coupure en pleine épreuve serait un dommage opérationnel) avant toute activation ; ne pas casser le flux candidat.

## 6. Storage : origine, base de données, CDN

- **Origine (autorité)** : un objet privé supprimé/refusé doit être vérifié à l’origine Supabase Storage (refus anonyme + objet absent côté service), pas seulement via l’URL CDN.
- **Base de données** : supprimer une ligne métier ou `storage.objects` ne prouve ni l’effacement physique S3 immédiat ni l’invalidation CDN.
- **CDN** : un `200` en cache HIT après suppression est une fenêtre résiduelle possible, pas une preuve d’exposition à l’origine ; un `404` CDN ne prouve pas l’effacement S3.
- Aucune donnée confidentielle dans `org-logos` / `question-media` (publics ; MIME images uniquement, SVG/HTML interdits) ; préférer des URLs versionnées par hash de contenu + invalidation lorsqu’elle existe. `payment-proofs` et `student-imports` restent privés et sont sondés chaque jour.
- Purge de test uniquement sur fixtures synthétiques du tenant DEMO ; jamais d’écriture de test dans `payment-proofs` réel.

## 7. Qualification et traitement d’un incident

1. **Qualifier avant d’agir** : réalité (reproduction lecture seule/preuve), exploitabilité (rôle requis, frontière inter-organisations, impact données/examens), gravité, composants (Next.js/Vercel, GoTrue, Postgres/RLS/RPC, Storage/CDN, LiveKit, dépendance), exploitation éventuelle (journaux `audit_logs`, `security.mfa_*`, runs CI). Ne jamais transformer une alerte ou une file opérationnelle en vulnérabilité confirmée sans preuve.
2. **Critique confirmé ou compromission suspectée → escalade immédiate** au maintainer/propriétaire, confinement contrôlé (révocation du token concerné, blocage ciblé du compte/session compromis) et **conservation des preuves/logs** (exports horodatés avant toute rotation). Interdictions : désactiver RLS, affaiblir MFA, supprimer des données/comptes/examens réels, détruire des journaux, interrompre volontairement la production.
3. **Correction** : branche dédiée, tests de régression (dont les suites monitoring), PR documentée (cause racine, preuve d’exploitabilité, correctif, preuves de non-régression), CI + build Vercel verts, fusion.
4. **Déploiement et contrôle** : vérifier le statut `Vercel` du merge SHA, `/api/health` (`build.commit`), puis `security-daily.yml` sur `main` (fenêtre de rollout 15 min) et la dérive Supabase. Clôturer seulement avec les liens de runs.

## 8. Limites connues de l’observabilité (à ne pas présenter comme vertes)

- **Vercel** : le connecteur répond `Access denied` (`list_projects`) → la preuve de déploiement repose sur les statuts de commit `Vercel` et `/api/health` ; les réglages Dashboard Vercel (dont un éventuel *Ignored Build Step*) ne sont pas observables ici.
- **GitHub Advanced Security** : endpoints admin en `403` → Dependabot **alerts désactivées** (prouvé), état secret-scanning/code-scanning/push-protection **inconnu**. Un admin doit activer *Settings → Advanced Security → Dependabot alerts + security updates, Secret scanning + push protection* ; le dépôt étant public, secret scanning devrait être vérifié explicitement.
- **Realtime Supabase** : service `ACTIVE_HEALTHY` mais `db_connected=false`, `replication_connected=false` dans `get_project_health` — informationnel tant qu’aucun parcours produit ne dépend de la réplication ; à corréler avec l’usage réel avant de conclure à un incident.
- **Hygiène BD** : `public.g5_test_residue_archive` (RLS + FORCE) et `public.regrade_myp_version_c` sont présentes en production ; à inspecter pour archivage/suppression éventuelle via migration revue, **jamais** de suppression directe non vérifiée.
- **Alerting externe** : pas de webhook Slack/e-mail configuré (SMTP absent). Le canal d’alerte actif est l’échec des workflows planifiés + résumés/artefacts GitHub + commentaire mensuel ; configurer les notifications GitHub (watch *All Activity* / *Actions*) sur les comptes mainteneurs.
