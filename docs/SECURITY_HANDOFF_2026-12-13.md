# EVALORA — Rapport initial de passation supervision & maintenance (2026-12-13)

**Base figée et préservée :** `docs/SECURITY_AUDIT_2026-12-13.md`, commit `38bfe09b85bc8ec1aa66b98695094f1663eec3b8` (PR #282), PR #265–#282. Les audits validés n’ont **pas** été rejoués ; aucune architecture, donnée réelle, RLS ou règle MFA n’a été modifiée.
**Runbook d’exploitation :** `docs/SECURITY_MONITORING.md`.

## 1. Synthèse

- **Aucune nouvelle vulnérabilité exploitable confirmée** en production pendant cette mission. Aucune compromission suspectée.
- **Production alignée** : Git `main` = `origin/main` = `38bfe09b…` et `/api/health` sert `38bfe09b85bc` (`ref=main`, `env=production`), relevé le `2026-12-13T14:12:20.030Z` (et `10:11:03.947Z` plus tôt).
- **Priorité humaine n° 1 : 3 comptes privilégiés sans TOTP vérifié**, en grâce jusqu’au **2026-12-20T05:03:35.912721Z**. L’enrôlement ne peut être fait que par chaque titulaire.
- **Dépendances : 0 vulnérabilité connue** (production + développement) après `npm audit fix` limité au lockfile, avec non-régression complète : **288 suites, 0 échec, 13 693 contrôles**, ESLint 0, TypeScript 0.
- **Supervision continue créée** : sonde HTTPS quotidienne + post-merge, audit dépendances/régression hebdomadaire, revue d’accès/rapport d’évidence mensuel, Dependabot, et **baseline Supabase cryptographiquement vérifiée** (136 tables RLS, 130 empreintes de politiques, 194 fonctions, 14 politiques Storage verbatim, grants, MFA, Auth réduit).
- **Point d’activation restant (manuel, limitation prouvée)** : la dérive Supabase/Auth **planifiée** est codée et testée mais **`NOT CONFIGURED`** tant que le secret d’environnement `SUPABASE_ACCESS_TOKEN` + la variable `SECURITY_MONITORING_SUPABASE_ENABLED=true` ne sont pas créés par un admin (procédure §2 du runbook ; endpoints GitHub admin en `403` pour l’agent, connecteur Supabase incapable d’écrire un secret GitHub). Les workflows l’affichent explicitement au lieu de prétendre couvrir la BD.

## 2. Vérification initiale — preuves

| Domaine | Résultat vérifié | Preuve |
|---|---|---|
| Git / déploiement | `main`, `origin/main` et branche de travail alignés sur `38bfe09b…` ; statut `Vercel` = `success` ; domaine sert le même SHA | `git log`, `gh api …/statuses`, `GET /api/health` |
| Services Supabase | `auth` (GoTrue v2.199.0), `db`, `rest`, `storage`, `pooler`, `realtime` = `ACTIVE_HEALTHY` | `get_project_health` (13/12) |
| RLS | **136/136** tables `public` + `storage.objects` avec RLS ; `tables_without_rls=[]` ; `FORCE` sur `g5_test_residue_archive` et `security_rate_limits` | `security-baseline.sql`, digest `572b31e0…` |
| Politiques RLS | 130 tables avec politiques empreintées SHA-256 (`storage.objects` : 14, digest `366a3e0a…`) ; auto-diff **0 CRITICAL / 0 REVIEW** | digests `1142991b…` (75), `881f392f…` (55), `8d6a4c4e…` (Storage verbatim) |
| Fonctions / RPC | 194 fonctions `public` (digest global `42277335…`), **0** `SECURITY DEFINER` sans `search_path`, 27 fonctions sensibles empreintées (`821ece14…`) | section `functions` + test fixtures |
| Storage | 4 buckets conformes (2 publics images uniquement : `org-logos`, `question-media` ; 2 privés : `payment-proofs`, `student-imports`), plafonds 2/5/10 MiB, allowlists MIME | digest `a93d114b…` + sonde anonyme quotidienne |
| Grants sensibles | `security_mfa_*`, `security_privileged_grants`, `security_rate_limits` : aucun accès `anon`/`authenticated` ; `access_audit_events` : lecture `authenticated` seule | digest `3b01cbe7…` |
| Intégrité examens | `impossible_scores=0`, `submitted_before_start=0`, mutations/incidents nouveaux 24 h = 0 | section `review.exam_integrity` |
| Auth / MFA plateforme | TOTP enroll/verify `true`, `mfa_allow_low_aal=false`, `jwt_exp=3600`, `mailer_autoconfirm=false`, rotation refresh `true` (champ effectif `refresh_token_rotation_enabled=true`) | `get_auth_config` réduit (allowlist non secrète) |
| Dépendances | Initial : 1 advisory critique + 6 modérées (dev/transitives) → lockfile seul modifié → **0 prod / 0 dev** | `npm audit`, `dependency-sentinel.mjs` = PASS |
| Secrets / variables CI | Aucun secret lu ni exposé ; aucun input `workflow_dispatch` credential ; nouveau PAT exigé derrière environnement protégé | `test-ci-secret-hygiene.mjs` **91/91**, `test-monitoring-workflows.mjs` **172/172** |

## 3. Authentification privilégiée — statut des 3 comptes (action requise)

Relevé SQL `security_mfa_status(...,'aal1')` + `auth.mfa_factors` (aucune adresse e-mail ni UUID nominatif publié dans ce dépôt public) :

| Empreinte du compte | Rôles privilégiés | TOTP vérifiés | Codes récup. | Verrouillé | Grâce | Action |
|---|---|---:|---:|---|---|---|
| `3bea294e12f52c76` | `super_admin` | **0** | 0 | non | oui (`action=enroll`) | Enrôlement TOTP par le titulaire avant **20/12 05:03:35 UTC** + codes hors ligne |
| `908678efceaa3f63` | `owner`, `super_admin` | **0** | 0 | non | oui (`action=enroll`) | idem |
| `9e3d5577abb0eed6` | `owner` | **0** | 0 | non | oui (`action=enroll`) | idem |

**Attribution des événements MFA (important) :** 95 événements `security.mfa_*` sur 24 h (52 `recovery_failed`, 17 générations de codes, 10 tentatives verrouillées, 10 récupérations, 6 resets admin, 6 changements de privilège) et `audit_24h_total=101`. **`mfa_events_targeting_privileged_7d = 0`** : aucun de ces événements ne vise un compte privilégié réel ; le volume correspond à la répétition d’acceptance MFA (run `49077878761`). Ce sont des **traces de tests**, pas une compromission. Après le 20/12, le vérificateur bascule automatiquement ces 3 comptes de `WARN` à **CRITICAL** si le TOTP reste absent.

## 4. Vulnérabilités confirmées et corrections appliquées

### Vulnérabilités confirmées exploitables
- **Aucune nouvelle** sur l’application, l’API, l’autorisation inter-organisations, XSS/injection, RLS/RPC, Storage, LiveKit, TLS/headers ou l’intégrité des examens dans le périmètre vérifié. Les contrôles validés #265–#282 restent intacts.

### Corrections appliquées dans cette PR
1. **`package-lock.json` (`npm audit fix`)** : mise à jour de 13 paquets dev/transitives → **0 advisory connu**. `package.json` inchangé, aucune mise à jour majeure forcée. Preuve de non-régression : §7.
2. **Pack de supervision** (`scripts/monitoring/*`, `security/baseline/*`, `.github/workflows/security-*.yml`, `.github/dependabot.yml`, tests) : dérive RLS/RPC/Storage/grants/MFA/Auth, sondes externes, audit dépendances, rapport mensuel factuel.
3. **Durcissements du vérificateur trouvés par les tests** : réduction Auth idempotente (les booléens CAPTCHA/SMTP ne retombent plus à `false`), rejet des snapshots tronqués, rejet d’un `npm audit` JSON d’erreur, préservation SQL du `NULL` MIME (allowlist supprimée = CRITICAL), CAPTCHA activé sans secret = CRITICAL même sans dérive, `404` API traité comme régression, tri déterministe, `logs/` ignoré par Git.

## 5. Risques potentiels / durcissements ouverts (pas des exploits confirmés)

| # | Constat prouvé | Qualification | Action & responsable |
|---|---|---|---|
| R1 | `password_min_length=6` | Politique faible si mots de passe courts ; aucune preuve de mot de passe faible réel | Admin Supabase : passer à **12** (runbook §5.1), vérifier UX reset |
| R2 | `password_hibp_enabled=false` | Absence de rejet des mots de passe compromis connus | Admin Supabase : activer HIBP, test sur compte jetable `.invalid` |
| R3 | 7 notifications `mailer_notifications_*` `false` + SMTP personnalisé absent (`rate_limit_email_sent=2/h`) | Titulaires non alertés d’un changement sensible ; quota e-mail intégré faible | Configurer **SMTP vérifié (SPF/DKIM/DMARC)** puis activer les 7 notifications ; tester la délivrance |
| R4 | `security_captcha_enabled=false`, `security_captcha_secret=null` | Surface d’abus automatisé (signup/recovery/exam codes atténuée par rate-limit serveur existant) | Obtenir clés hCaptcha/Turnstile + intégration site key UI, **puis** activer ; ne jamais activer sans clés |
| R5 | `uri_allow_list` inclut `http://localhost:3000/**` et wildcards de preview Vercel | Risque de redirection/phishing si abusé ; pas une compromission constatée | Préférer un projet Supabase dev séparé, retirer le loopback de prod si inutilisé, restreindre les wildcards |
| R6 | `security_update_password_require_current_password=false`, `require_reauthentication=false`, `sessions_inactivity_timeout=0`, `sessions_timebox=0` | Session volée utilisable plus longtemps / changement de mot de passe sans preuve du mot de passe actuel | Évaluer avec l’UX examen (ne pas couper une épreuve), activer de façon ciblée et mesurée |
| R7 | `audit_log_disable_postgres=true` | Journalisation Postgres interne de GoTrue désactivée → investigation Auth repose sur `audit_logs` applicatifs + logs Supabase | Décider de la rétention Auth voulue et activer/export des logs si conforme au plan |
| R8 | GitHub : Dependabot **alerts désactivées** (prouvé) ; secret-scanning / push-protection / code-scanning **inconnus** (`403`) | Chaîne d’approvisionnement moins défendue si désactivés | Admin repo : *Settings → Advanced Security* → activer Dependabot alerts + security updates, Secret scanning + push protection ; `.github/dependabot.yml` ajouté pour les version updates |
| R9 | PAT Supabase Management API non scopable lecture seule | Secret très privilégié s’il est créé pour l’automatisation | Compte de service dédié à ce seul projet, environnement `security-monitoring` avec reviewers + branche `main`, rotation ≤ 90 j (runbook §2) |

## 6. Informations / hygiène (ne pas traiter comme des failles)

- `public.g5_test_residue_archive` (RLS + `FORCE`) et `public.regrade_myp_version_c` existent en production : **résidus d’hygiène** à inspecter avant toute migration de nettoyage ; aucune suppression directe effectuée.
- GRANT par défaut Supabase sur `audit_logs` / `platform_settings` **≠** accès effectif : RLS + triggers (`security_audit_logs_append_only`, hash `d4cb7117…`) bornent l’accès. Ne pas révoquer l’INSERT d’`audit_logs`.
- File opérationnelle : `security_incidents_unresolved=3`, `live_rooms_open=4` → à traiter dans le workflow métier ; ce compteur n’est pas une preuve d’incident de sécurité exploité.
- Realtime `ACTIVE_HEALTHY` avec `db_connected=false` / `replication_connected=false` : informationnel à corréler avec l’usage produit.
- Cycle Storage : refus vérifié à l’**origine** ; un HIT CDN après suppression ou un `404` CDN ne prouve ni exposition d’origine ni effacement physique S3 immédiat.
- Vercel `list_projects` = `Access denied` → réglages Dashboard Vercel non observables ; preuve par statuts `Vercel` + `/api/health`.

## 7. Automatisations réellement créées et état des preuves

| Contrôle | Statut au 13/12 | Preuve / échéance |
|---|---|---|
| Baseline Supabase figée + auto-diff | **Créée et vérifiée cryptographiquement** | 8/8 digests PostgreSQL = locaux ; auto-diff `CRITICAL=0, REVIEW=0` (17 WARN ouverts documentés) |
| Tests du monitoring | **Vérifiés** | baseline **81/81**, sentinels **52/52**, workflows **172/172**, hygiène CI **91/91**, shell **33/33** |
| Non-régression complète post-lockfile | **Vérifiée localement** | **288 suites / 0 échec / 17 skips navigateur — 13 693 contrôles**, ESLint 0, TSC 0, `npm audit` 0 |
| Sonde production live depuis GitHub Actions | **Vérifiée sur la PR** | Voir §8 (run `security-daily.yml` `pull_request`) |
| Quotidien 05:23 UTC + push `main` | **Planifié dès fusion** ; vérification post-merge requise | Premier cron : **2026-12-14 05:23 UTC** ; run `push` au merge avec attente du SHA (≤ 15 min) |
| Hebdomadaire (deps + lint + TSC + tests + config) | **Planifié dès fusion** | Premier cron : **lundi 2026-12-14 06:17 UTC** |
| Mensuel (revue accès + rapport 30 j réel) | **Planifié dès fusion** | Premier cron : **2027-01-01 07:11 UTC** ; tant que Supabase est `NOT CONFIGURED`, revue SQL manuelle obligatoire |
| Dérive Supabase/Auth récurrente | **Code complet + testé, NON ACTIVE** (`NOT CONFIGURED`) | Nécessite les actions manuelles §2 du runbook + run de preuve ; ne pas déclarer active avant |
| Dependabot version updates | **Configuration créée** (prise d’effet sur `main`) | `.github/dependabot.yml` ; alerts/security updates restent à activer par un admin |
| Alerting externe Slack/e-mail | **Non configuré** (SMTP absent, aucun webhook fourni) | Canal actif : échecs GitHub Actions + résumés/artefacts + commentaire mensuel ; activer les notifications Actions des mainteneurs |

## 8. Registre des preuves d’exécution (PR et post-fusion)

- PR de ce lot : **#283** — *Continuous security monitoring, verified Supabase baseline and dependency lockfile maintenance*.
- Exécutions GitHub Actions / Vercel et contrôle post-déploiement : consignés dans le **commentaire de preuve de la PR #283** (IDs de runs, verdicts, SHA servi) afin de conserver un lien vérifiable sans réécriture d’historique.
- Empreintes de référence : politiques A `1142991b81c23650bafcf26cb5eb6d3dba1cf2f46a66ecd3dcb2b2d9df47848d`, politiques B `881f392fcd61dd1f49790009b620d13600485add6a029375c6ba27638d25b43c`, RLS `572b31e096d88ca7c8bb6e212445bd62a8b5a8f6df169e6311cc9d7105dc5323`, buckets `a93d114b6fc7237055b16232963aa0060271662a5ccbeb3fbe783f3791be4564`, Storage `8d6a4c4e74100b196886505ed9084ab7bc1c650cd066279643dc5a9239adc562`, grants `3b01cbe76e61ab21511478f3b454bfe8a95b2d9855d29a48b58dd5f5a34240bb`, fonctions sensibles `821ece14dd73378e2ecf92f7780d9a2e06bd2fb54962681e1489325beb90b5d7`, comptes privilégiés `ace84b13b5537078c95857231a0f98455e19908d09118f1f4722dbc2e0f18499`.

## 9. Plan d’action priorisé pour le repreneur

1. **Avant le 2026-12-20 05:03 UTC (bloquant)** : faire enrôler TOTP + codes de récupération aux 3 titulaires (§3), puis relire la baseline et joindre la preuve `verified_totp>=1`.
2. **Cette semaine** : (a) activer GitHub Advanced Security (R8) ; (b) créer l’environnement `security-monitoring` + variable d’activation et vérifier 1 run manuel + 1 run planifié (runbook §2) ; (c) appliquer R1/R2, configurer SMTP puis R3 ; (d) traiter la file métier (3 incidents ouverts, 4 salles) selon les procédures produit.
3. **Mensuel** : rapport `security-monthly.yml`, revue des comptes privilégiés/RLS/Storage, qualification R5–R7 et Realtime, inspection d’hygiène des deux tables résiduelles, triage des PR Dependabot (majeurs isolés, jamais fusionnés sans régression).
4. **Incident critique/compromission** : suivre immédiatement runbook §7 (escalade, confinement contrôlé, conservation des preuves, PR testée, contrôle post-déploiement).
