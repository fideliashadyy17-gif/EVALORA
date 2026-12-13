# Audit de sécurité — addendum du 13 décembre 2026

Complète `docs/SECURITY_AUDIT_2026-12-12.md` (durcissements V1–V8 déjà en production).
Périmètre de cette passe : **MFA TOTP obligatoire pour les comptes privilégiés**, **inviolabilité de la piste d'audit**, **durcissement des buckets privés Storage**, et **acceptation vidéo LiveKit de bout en bout**.

---

## 1. MFA TOTP obligatoire pour les comptes privilégiés

### Périmètre et machine à états
- **Comptes couverts** : `profiles.platform_role = 'super_admin'` actif, et `organization_members.role = 'owner'` actif dans une organisation active (`school_founder` exclu).
- **Grâce non bloquante de 7 jours** : réservée aux comptes **déjà privilégiés à l'activation** (`security_privileged_grants.privileged_since <= enforced_at`, idempotent — rejouer la migration ne réinitialise jamais l'horloge). Une promotion ultérieure **n'hérite d'aucune grâce**.
- **AAL2 immédiat** dès qu'un facteur TOTP vérifié existe (même pendant la grâce) ; `mfa_allow_low_aal = false` côté GoTrue.
- **Garde côté autorisation, pas seulement côté layout** : `requireUser()` dans `src/lib/auth.ts` appelle `checkPrivilegedMfa()`. Les Server Actions mutent via la clé `service_role` (qui contourne RLS) : placer le verrou dans cette primitive protège donc **toutes** les mutations, même si un layout est contourné. Les non-privilégiés court-circuitent avec **zéro requête SQL supplémentaire**.
- **Dégradation contrôlée** : RPC absent (avant application de la migration) = autorisation transitoire, pour permettre le déploiement de l'application *avant* le SQL sans coupure ; **erreur RPC sur un compte privilégié = refus fail-closed** (HTTP 503 / redirection). API privilégiée sans AAL2 → **HTTP 423 `mfa_required`** + URL d'enrôlement.
- **Défense en profondeur base** : politiques **RESTRICTIVE** (`NOT pol.polpermissive`) sur les **102 tables** couvertes (**306 instructions**), imposant `security_mfa_status(auth.uid(), auth.jwt()->>'aal')` même à un JWT AAL1 valide.

### Récupération et administration
- **10 codes de récupération** (80 bits, SHA-256 stocké, jamais en clair en base), **usage unique**, rotation exigeant AAL2.
- Un code de récupération **réinitialise les facteurs et n'ouvre QUE le ré-enrôlement** (`action: 'enroll'`) : il ne crée **jamais** de fenêtre de contournement, et **confisque la grâce**.
- **Verrouillage persistant** : 5 échecs / 15 min, rate-limit distribué (`scopeIp:12, scopeGlobal:12, ipGlobal:40`, fenêtre 900 s), `429 + Retry-After: 900`.
- **Reset administrateur** (`security_admin_reset_mfa`) : Super Admin + AAL2 + motif ≥ 10 caractères + confirmation explicite ; **Super Admin primaire protégé** ; facteurs et codes supprimés, grâce confisquée, **toutes les sessions/jetons de rafraîchissement révoqués**, audit `critical` + notification.
- **Surface dédiée `/settings/security`** : hors des deux shells protégés volontairement, pour qu'un compte verrouillé hors `/admin` et `/dashboard` puisse toujours s'enrôler, passer le challenge AAL2 ou récupérer son accès. `LoginForm` reprend le challenge AAL2 après mot de passe / SSO.
- **Agents IA/MCP externes** : agissent via la délégation service-role ; `security_mfa_status(..., p_aal := 'delegated')` exige que le délégant privilégié soit lui-même conforme.

### Preuves
- Répétition transactionnelle complète sur la base de production (**127 étapes, `ROLLBACK`, résidu 0**) : **48/48 PASS** — grâce préexistants, promotion sans grâce, AAL2 immédiat, politiques RESTRICTIVE, codes à usage unique, lockout persistant, reset admin, JWT orphelin/anonyme.
- `pglast` (SQL + PL/pgSQL) : analyse syntaxique OK.
- Suites Node : `test-privileged-mfa` **18 checks**, `test-role-routing` **19 checks** (vrais modules compilés, seule la lecture SQL simulée), plus les suites auth/SSO/incident existantes. La preuve HTTP/JWT/Chromium définitive figure au §9.

---

## 2. Piste d'audit inviolable (`audit_logs`)

- Les privilèges clients `UPDATE`/`DELETE`/`TRUNCATE`/`TRIGGER` étaient déjà révoqués (`20261212123000`).
- **`FORCE ROW LEVEL SECURITY` a volontairement été écarté** : vérifié en production, le propriétaire `postgres` (`rolbypassrls = true`) **et** `service_role` détiennent `BYPASSRLS`, qui **prime même sur FORCE RLS**. L'activer aurait été un verrou théâtral pour les seuls rôles capables d'écrire.
- **Les triggers ne sont PAS contournés par `BYPASSRLS`** : `security_audit_logs_append_only()` (BEFORE UPDATE/DELETE par ligne + BEFORE TRUNCATE par instruction, `SET search_path = 'pg_catalog'`, `SQLSTATE 42501`) rend l'effacement/la falsification impossibles **y compris avec une clé `service_role` volée via PostgREST**.
- Aucun chemin applicatif ne réécrit le contenu de `audit_logs`. Seule exception référentielle, ajoutée par `20261213140000_security_audit_logs_fk_anonymisation.sql` : lors de la suppression d'un profil, la FK `ON DELETE SET NULL` peut anonymiser `actor_id` **si et seulement si les 7 autres colonnes probantes restent strictement identiques**. Les lignes d'audit des fixtures sont conservées.
- **Preuve transactionnelle** sur une ligne réelle : UPDATE refusé `42501`, DELETE refusé `42501`, TRUNCATE refusé `42501`, INSERT toujours accepté → `ROLLBACK`, 0 résidu.

---

## 3. Buckets privés Storage — validation par contenu réel

- **`payment-proofs`** (privé, 10 Mio ; la facturation organisation reste à 5 Mio) :
  - `src/lib/security/fileSniff.ts` vérifie les **octets magiques** (PNG, JPEG, WebP, PDF, **HEIC/HEIF** pour les reçus photographiés sur iPhone) et **dérive l'extension et le `Content-Type` du contenu réel**, jamais du nom de fichier fourni par l'utilisateur.
  - Refus explicite (plus de perte silencieuse de reçu) des polyglottes HTML/SVG, PDF précédés de données, MP4, GIF et fichiers tronqués ; attributs `accept` alignés sur les 3 formulaires.
  - Liste blanche MIME appliquée au niveau bucket.
- **`student-imports`** (privé, 10 Mio) : le wizard envoie un `Content-Type` **normalisé depuis l'extension déjà validée** (CSV/TXT/XLS/XLSX/DOC/DOCX/PDF), rendant la liste blanche bucket compatible par construction même lorsque le navigateur enverrait `application/octet-stream`.
- **Preuve transactionnelle** : les deux buckets portent bien quotas + listes blanches après application → `ROLLBACK`.
- `test-audit-storage-hardening` : **8 groupes de contrôles** (formats réels, attaques refusées, normalisation, invariants SQL, câblage, anonymisation FK audit, sonde de permission Storage, registre de migrations). Les preuves HTTPS live et la correction du trigger de quota figurent au §9.

---

## 4. Acceptation LiveKit (examens surveillés)

- Workflow `.github/workflows/live-proctoring-acceptance.yml` passé en **`workflow_dispatch` exclusif** : aucun examen réel de production ne se déclenche plus sur un simple `push` ; provisionnement par enveloppe scellée RSA-OAEP-SHA-256 + AES-256-GCM (clé publique jetable par run, aucun secret dans Git).
- **Run final `49070278285` : 23 PASS / 0 FAIL / 1 SKIP**, SKIP soldé par le teardown opérateur **`total_residue = 0`** (`commitcomment-214954209` sur `a6e35b5c…`, clés et secrets locaux détruits). Il confirme en conditions réelles l'ensemble du parcours ci-dessous, y compris le contrôle positif.
  - 2 candidats publient de la vraie vidéo 1280×720 ; grants candidats *publish-only*, superviseur/admin *subscribe-only* ; 2 tuiles distinctes en mouvement côté superviseur.
  - **Révocation prouvée** : soumission anticipée du candidat ONE (HTTP 200) → sa tuile disparaît sans perturber TWO ; nouveau jeton refusé **403** ; **l'ancien JWT déjà émis est rejeté par LiveKit (`invalid token: revoked`)**.
  - Reload sans participant fantôme, départ propre immédiat, crash navigateur récupéré en 24 s ; contrôles 401/403 cross-tenant, anonyme et Secure Browser 403 tous PASS.
  - L'unique FAIL du run précédent `49063720296` (22 PASS / 1 FAIL / 1 SKIP) était un **défaut du harnais de contrôle positif** : `__lkInjected` mis en cache sur l'objet `Page` survivait au `page.goto()`. Corrigé (réinjection systématique + `waitForFunction`), verrouillé par `test-proctoring-rendezvous` (11 checks) et validé au run final.
  - Pour chaque run, le teardown opérateur a été exécuté dans l'ordre des clés étrangères sans désactiver aucune protection : **`total_residue = 0`** (15 tables ; run précédent attesté sur `17e79a6`, run final sur `a6e35b5c…`).

---

## 5. Qualité globale au 13 décembre 2026

| Vérification | Résultat |
|---|---|
| `npm test` (HEAD `45cb9a4b…`) | **281 suites PASS, 0 échec** — **13 273 contrôles** (17 suites navigateur locales skip hors GitHub Actions ; voir limites §9.4) |
| `tsc --noEmit` (heap 3072 Mo) | **0 erreur** |
| ESLint sur les fichiers modifiés | **0 erreur** |
| `next build --turbopack` (`VERCEL_ENV=production`, heap 3072 Mo) | **Succès** (222 routes produit) |
| Garde-fous de conformité dépôt | Fichiers protégés intacts (`admin/layout.tsx` restauré à l'identique), allowlist formatters justifiée, recensement de routes 221 → 222, imports relatifs dans `src/lib` pour les harnais `tsc` sans alias |

---

## 6. Ordre de déploiement coordonné (exécuté)

_Séquence appliquée en production ; l'état final et les deux migrations correctives découvertes par les tests live sont détaillés au §9._

1. **Application d'abord** (tant que le RPC MFA est absent, la garde autorise transitoirement — aucune coupure) ; vérification de version par sonde externe sur les deux domaines.
2. **Puis les migrations SQL** `20261213120000_security_privileged_mfa_totp.sql` et `20261213123000_security_audit_storage_hardening.sql` (transactionnelles, idempotentes), suivies des correctifs `20261213140000_security_audit_logs_fk_anonymisation.sql` et `20261213150000_fix_storage_quota_permission_probe.sql` issus de l'acceptation live.
3. **Preuves post-application** : lectures/écritures PostgREST avec de **vrais JWT GoTrue `authenticated`** AAL1/AAL2 (le connecteur SQL est `BYPASSRLS`, `SET ROLE` ne suffit donc pas à lui seul pour prouver RLS), contrôle de résidu, et E2E navigateur réel enrôlement → AAL2 → récupération → reset admin → délégation.

---

## 7. Actions humaines restantes — Supabase Dashboard uniquement

Ces réglages Auth **ne sont pas exposés** par les connecteurs autorisés (ni API Management accessible ici) ; ils doivent être activés dans **Supabase Dashboard → Authentication** :

1. **Mot de passe minimum** : relever de **6 → 12 caractères** (et idéalement exiger lettres + chiffres).
2. **HIBP (« Prevent use of leaked passwords »)** : activer (actuellement `false`).
3. **Notifications de sécurité** : activer les alertes e-mail sur changement de mot de passe / ajout de facteur MFA.
4. **CAPTCHA** (Turnstile/hCaptcha) sur connexion et inscription si l'exposition aux bots l'exige ; **SMTP personnalisé** pour la délivrabilité et les quotas d'e-mails.
5. Conserver **TOTP activé**, **`mfa_allow_low_aal = false`**, pas de phone MFA / WebAuthn tant que non câblés côté produit.

## 8. Risques résiduels assumés

- **CSP de transition** : `'unsafe-inline'` et `'unsafe-eval'` restent requis par l'hydratation Next.js sans nonce, KaTeX et pdf.js ; `connect-src https: wss:` reste volontairement large (Supabase multi-tenant, LiveKit, Tesseract via jsDelivr). Durcissement ultérieur possible par **nonces par requête** (`strict-dynamic`) et liste d'hôtes explicite — la XSS reste traitée au puits d'encodage (`src/lib/mathRender.ts`), la CSP étant une défense en profondeur.
- **Délégation d'un jeton MFA** : un attaquant déjà en possession d'une session AAL2 active conserve ses droits jusqu'à expiration/révocation — d'où la révocation systématique des sessions lors du reset admin et de la récupération.

---

## 9. Clôture post-déploiement — preuves live, bugs corrigés et limites

### 9.1 Verdict live définitif

L'acceptation MFA a finalement été exécutée **sans secret Supabase permanent sur GitHub**, selon le même rendez-vous scellé que LiveKit : le runner ne reçoit qu'une **clé publique RSA à usage unique**, publie uniquement le chiffré RSA-OAEP-SHA-256 + AES-256-GCM, découvre et valide lui-même la configuration Supabase publique du site (y compris dans les chunks Turbopack paresseux), puis effectue **tous** ses contrôles avec de vrais JWT utilisateurs GoTrue `authenticated`. L'opérateur applique le provisionnement SQL en une transaction, confiné à l'organisation DEMO (`is_demo = true`), puis le teardown et la sonde de résidu.

| Élément | Résultat vérifié |
|---|---|
| Run GitHub Actions final | **`49077878761` = `success` — 22 PASS / 0 FAIL / 1 SKIP opérateur** |
| Commit testé / réellement servi | `45cb9a4b73434f297a52b85700162a6bdb2b5124` ; gate `/api/health` = **`45cb9a4b7343`** avant tout test navigateur |
| Preuve publique du runner | `commitcomment-214959673` sur ce commit |
| Teardown opérateur | Transaction `COMMIT` : **`total_residue = 0`** sur les 10 tables auth/public sondées |
| Hygiène post-run | **0** compte `@mfa-rendezvous.invalid` tous runs confondus ; **0** objet Storage de sonde ; clé privée RSA et fichiers déchiffrés détruits |
| Conservation de la preuve | **1** ligne `security.mfa_admin_reset` conservée dans `audit_logs`, avec `actor_id` anonymisé par la FK et les colonnes probantes intactes |
| Attestation de clôture | `commitcomment-214959754` — SKIP soldé : **22 PASS / 0 FAIL / 0 SKIP non résolu** |

Les **22 PASS live** couvrent notamment :
- **GoTrue et autorisation base** : vrai JWT `authenticated` AAL1 ; promotion privilégiée sans grâce ; écriture PostgREST AAL1 bloquée (**0 ligne**, relecture inchangée) ; RPC privilégié refusé **403 / SQLSTATE 42501 `mfa_required`** ; surfaces anonyme/inter-compte fermées ; enseignant ordinaire AAL1 toujours autorisé (**1 ligne**), donc absence d'effet de bord sur les non-privilégiés ; enrôlement TOTP → AAL2 → **la même écriture réussit** ; reconnexion avec facteur existant → challenge obligatoire ; délégation agent `false → true` seulement après TOTP.
- **Récupération et administration** : 10 codes bien formés émis uniquement à AAL2 ; compteur d'échecs réellement **commité** (4 → 3) ; code valide → reset des facteurs + confiscation de la grâce + 9 codes restants ; rejeu d'un code consommé refusé même après ré-enrôlement ; 5ᵉ échec pose `locked_until`, puis 6ᵉ tentative **et** code valide refusés `recovery_locked` **sans prolonger le verrou** ; reset admin soumis aux 4 gardes (AAL2, SA primaire, non-SA, motif), neutralisant **même un JWT AAL2 déjà signé avant le reset** et révoquant le refresh token ; ligne d'audit critique relue avec le JWT AAL2 du super-admin.
- **Quatre parcours Chromium sur le domaine public** : mot de passe → interstitiel `/settings/security` et accès direct `/dashboard` refusé ; enrôlement UI (secret/QR + code à 6 chiffres) → feuille de 10 codes → `/dashboard` ; nouvelle connexion → challenge AAL2 → `/dashboard` ; route `/api/security/mfa/recover` avec vrais cookies SSR → **400 `invalid_code_format`**, **401 `attemptsRemaining=4`**, **200 `reset=true, action=enroll, codesRemaining=9`**.
- **Piste d'audit et Storage** : avec un JWT super-admin AAL2, `PATCH` et `DELETE` PostgREST sur `audit_logs` sont refusés **403 / 42501**, et les 8 colonnes de la ligne sont **bit pour bit identiques** après tentative ; `payment-proofs` laisse un PNG autorisé atteindre la RLS (refus `row-level security` sur préfixe étranger) mais bloque GIF/SVG **au filtre MIME sur le même préfixe**, puis refuse 11 Mio sur le préfixe valide de l'appelant sans rien écrire ; `student-imports` accepte un vrai CSV multipart (**200**), refuse sa lecture publique anonyme (**400**, bucket privé), refuse le HTML actif et 11 Mio, puis permet le `DELETE` de nettoyage par le gestionnaire (**200**).

État MFA après clôture : `enabled = true`, `enforced_at = 2026-12-13T05:03:35.912721+00:00`, grâce des **3 comptes préexistants** jusqu'au **`2026-12-20T05:03:35.912721+00:00`**, **306 politiques `mfa_privileged_*` RESTRICTIVE sur 102 tables**. À titre d'inventaire complet, la base compte **607 politiques RESTRICTIVE sur 123 tables** en ajoutant les gardes préexistantes `access_founder_*` (275) et `entitlement_*` (26) ; il ne s'agit pas d'une dérive du périmètre MFA.

Les quatre migrations sont enregistrées dans `supabase_migrations.schema_migrations` :
`20261213050140` (`…123000_security_audit_storage_hardening`), `20261213050335` (`…120000_security_privileged_mfa_totp`), `20261213053924` (`…140000_security_audit_logs_fk_anonymisation`) et `20261213062500` (`…150000_fix_storage_quota_permission_probe`).

### 9.2 Deux vrais bugs produit découverts par l'exécution live et corrigés

1. **Suppression d'utilisateur bloquée par l'audit append-only** — découverte au run `49071513324`.
   - La FK `audit_logs_actor_id_fkey` est `ON DELETE SET NULL`. Le trigger append-only initial refusait donc l'`UPDATE` de cascade déclenché par la suppression d'un profil : **tout utilisateur ayant écrit une ligne d'audit devenait impossible à supprimer** (rollback 42501).
   - Correctif `20261213140000` : seule la transition `actor_id` non nul → `NULL` est admise, avec `id`, `organization_id`, `action`, `entity`, `entity_id`, `metadata` et `created_at` tous `IS NOT DISTINCT FROM` l'original. Toute autre écriture/suppression/troncation reste refusée 42501, y compris pour les rôles `BYPASSRLS`.
   - Non-régression prouvée : tentatives combinées `actor_id + action` et `actor_id + metadata` refusées ; cascade de suppression acceptée ; preuve d'audit conservée et anonymisée.

2. **Tous les uploads `student-imports` et `question-media` rejetés par le trigger de quota** — isolé au run `49075745532`, corrigé et prouvé au run `49077104486`, reconfirmé au run final.
   - Le même upload multipart atteignait normalement la RLS sur `payment-proofs` mais échouait **500 / P0001** sur `student-imports`, alors que DEMO disposait de **5 120 Mo** de quota et de **0 octet** utilisé.
   - La cause est confirmée dans le code officiel `supabase/storage` (`src/storage/uploader.ts`, `src/storage/database/adapter.ts` et `pg.ts`) : `prepareUpload() → authorizeUpload()` exécute d'abord une **sonde RLS `testPermission()`** par `INSERT`, dont les métadonnées ne contiennent **pas `size`** (pour le multipart, `contentLength` est volontairement indéfini à cause des boundaries). Cette transaction est **toujours annulée** (`TestPermissionRollbackError`). La taille mesurée côté serveur n'est écrite qu'ensuite par `completeUpload() → upsertObject()` après envoi S3.
   - `enforce_org_storage_quota()` exigeait `metadata->>'size'` dès chaque `INSERT` et rejetait donc cette sonde avant tout envoi. L'erreur était silencieusement avalée par `StudentImportWizard` (`storage_path = null`) et affichée aux enseignants par `uploadQuestionImage`.
   - Correctif `20261213150000` : seule une sonde **sans `size`** (qui ne commit ni ligne ni octet) est exemptée du calcul de quota ; toute écriture autoritaire portant la taille mesurée reste soumise au quota, et une taille présente mais falsifiée reste refusée. Vérification SQL en transactions annulées : sonde sans `size` **OK**, `size:null` **OK**, écriture 43 octets **OK**, `size:"abc"` **refusé**, écriture 6 Gio **refusée par le quota 5 120 Mo**. La preuve HTTPS live (CSV 200 / privé / MIME / 10 Mio / DELETE) est acquise au §9.1.

### 9.3 Traçabilité des itérations — défauts de harnais distingués du produit

Aucun échec n'a été requalifié en succès sans correction et nouvelle exécution. Les runs intermédiaires ont servi d'instrument de diagnostic :

| Run | Score du runner | Enseignement / action | Résidu final |
|---|---:|---|---:|
| `49070508388` | 0 check | Gate credentials : secrets Supabase absents de l'environnement GitHub ; aucun fixture créé. Remplacé par le rendez-vous scellé. | 0 |
| `49071513324` | 17 PASS / 2 FAIL / 1 SKIP | Vrai bug FK `audit_logs` corrigé ; contrat du verrou aligné (la 5ᵉ tentative pose le verrou avec erreur uniforme, la suivante renvoie `recovery_locked`) ; attente navigateur assouplie sur les deux routages documentés. | 0 |
| `49073443130` | 19 PASS / 3 FAIL / 1 SKIP | Appel `uiLogin` accidentellement omis par une édition restauré ; lecture `GET /storage/v1/bucket/:id` retirée car cet endpoint admin masque volontairement les buckets aux JWT utilisateurs. | 0 |
| `49074184813` | 16 PASS / 6 FAIL / 1 SKIP | Sonde Storage passée au vrai protocole multipart ; bascule Vercel en plein run éliminée par un gate `/api/health` exigeant le SHA exact du run avant Chromium. | 0 |
| `49075745532` | 21 PASS / 1 FAIL / 1 SKIP | Les 4 parcours navigateur et `payment-proofs` PASS ; vrai bug du quota Storage isolé. | 0 |
| `49077104486` | 21 PASS / 1 FAIL / 1 SKIP | Correctif Storage prouvé live ; dernier login Chromium rapproché flaky. `uiLogin` instrumenté sur `/auth/v1/token`, avec backoff 429, reprises bornées et diagnostic explicite. | 0 |
| **`49077878761`** | **22 PASS / 0 FAIL / 1 SKIP** | Exécution complète verte ; SKIP opérateur soldé par `total_residue=0`. | **0** |

Deux défauts purement statistiques/statiques ont également été éliminés : le test de falsification GCM modifiait parfois uniquement des bits de padding Base64 ignorés par le décodeur ; il flippe désormais un vrai octet du tag GCM (**80/80 exécutions vertes** sur les suites rendezvous et MFA). Les tests de découverte de configuration couvrent en mock les tables de chunks Turbopack paresseux, le rejet d'un JWT d'un autre projet et `/auth/v1/settings`, et la découverte a aussi réussi sur les vrais bundles de production à chaque run scellé.

### 9.4 Ce qui est live, ce qui est mocké/skippé, et ce qui reste à faire

- **Preuves live acquises** : run LiveKit `49070278285` (**23 PASS / 0 FAIL**, résidu 0) ; run MFA `49077878761` (**22 PASS / 0 FAIL**, résidu 0) ; run `question-media` `49095995327` (**13 PASS / 0 FAIL**, résidu 0, voir §10.1) ; requêtes SQL de post-contrôle et répétitions transactionnelles sur le projet `nqxqisjtbfsratgztmch`. Le code sous `src/` testé en production reste celui introduit par `a6e35b5c…` ; les commits suivants de cette clôture portent sur harnais, workflows, migrations SQL et documentation.
- **Tests unitaires/intégration simulés** : les **13 384 contrôles** de `npm test` ne sont pas tous des preuves réseau ; beaucoup emploient des mocks ou modules compilés localement. Les **17 suites navigateur locales** restent **SKIP** hors environnement à trois serveurs `:3101-:3103`. `exam-browser.yml` est local/mock, et le job `Live PostgREST predicates` de `authenticated-validation` **skippe sa sonde live** sur push/PR : un job vert à ces endroits n'est jamais présenté comme une preuve live.
- **Deux couches de preuve pour `audit_logs`** : la surface client est prouvée par de vrais appels PostgREST avec JWT `authenticated` AAL2 ; le refus des mutations par un rôle `BYPASSRLS` (`UPDATE`/`DELETE`/`TRUNCATE` et falsifications combinées) est prouvé par le connecteur SQL `postgres`. Aucune clé `service_role` n'a été ajoutée aux inputs/secrets temporaires du runner scellé.
- **Configuration Storage vs comportement** : la confidentialité, le plafond `10485760` octets et les listes exactes de **6 MIME** (`payment-proofs`) / **11 MIME** (`student-imports`) sont lus en SQL ; leur application est prouvée séparément par HTTPS. L'impossibilité pour un JWT utilisateur de lire `GET /storage/v1/bucket/:id` (`NoSuchBucket`) est le comportement attendu de cet endpoint d'administration, pas une anomalie produit.
- **Actions humaines toujours ouvertes** : les réglages Supabase Dashboard du §7 (mot de passe 12 caractères, HIBP, notifications Auth, CAPTCHA/SMTP selon exposition) ne sont pas prétendus appliqués. Les **3 comptes privilégiés préexistants** doivent enrôler leur TOTP **avant le 20 décembre 2026 à 05:03:35 UTC**, fin de leur grâce non renouvelable.

---

## 10. Clôture des deux points de suivi (post-#277)

Les deux seuls points de code restés ouverts après la clôture du 13 décembre sont traités **sans toucher** aux migrations MFA, aux politiques RLS validées, aux réglages de buckets ni aux données réelles, et **sans relancer** les suites MFA / LiveKit.

### 10.1 Sonde HTTPS dédiée `question-media`

- `scripts/acceptance/question-media-probe.mjs` + `.github/workflows/question-media-probe.yml` (manuel uniquement, environnement protégé `authenticated-validation`, **zéro secret GitHub lu**, rendez-vous scellé RSA-OAEP-SHA-256 + AES-256-GCM identique au protocole précédent).
- Matrice vérifiée par de **vrais JWT GoTrue** et des uploads **multipart** navigateur-fidèles : refus anonyme ; refus RLS d'un authentifié hors organisation ; refus RLS d'un membre `student` sans rôle de contenu ; isolation inter-tenant + préfixe non-UUID + **traversal/encodage en position tenant** (`../`, `..%2f`, `%2e%2e%2f`, `./` transmis sans normalisation client WHATWG) ; hygiène des clés opaques (`..` interne au préfixe autorisé : aucun **alias normalisé** servi) ; porte MIME discriminée sur préfixe identique (`svg/html/pdf/txt` refusés, `png/jpeg/webp/gif` admis jusqu'à la RLS) ; plafond **5 Mio** (6 Mio refusé) ; upload PNG 1×1 valide **200** ; lecture authentifiée et lecture publique **voulue** (bucket `public=true`) à l'octet près ; refus du doublon `upsert=false` ; immuabilité client (`upsert=true` et `DELETE` refusés, aucune politique permissive UPDATE/DELETE).
- **Itération de diagnostic tracée (`49087394456`, 10 PASS / 1 FAIL, attestation `commitcomment-214965757`)** : l'assertion initiale de « traversal » échouait parce que storage-api décode `%2f` et conserve `..` comme **segment de clé opaque à l'intérieur du préfixe de l'organisation appelante**. La lecture SQL a montré `split_part(name,'/',1) = (storage.foldername(name))[1] = DEMO` pour les deux lignes : **aucune évasion de tenant** (RLS et quota rattachés à DEMO ; `uploadQuestionImage` n'émet que `<org>/<uuid>.<ext>`). Le harnais a été corrigé pour tester la vraie frontière (position tenant refusée + absence d'alias normalisé) plutôt que d'exiger un rejet que l'API n'implémente pas.
- **Seconde itération de harnais (`49088656062`, 12 PASS / 0 FAIL Storage, résidu SQL 0)** : les 12 contrôles Storage passaient, mais la preuve HTTPS de nettoyage expirait après 15 min. Cause : la sonde envoyait `cacheControl: "3600"` sur un bucket **public** ; le CDN continuait donc à servir l'URL publique en cache après la suppression SQL de la ligne `storage.objects`. Distinction importante : la donnée n'existait plus en base (`total_residue = 0`), seule la copie CDN publique déjà mise en cache restait servie jusqu'à expiration. Les objets de sonde utilisent désormais `cacheControl: "0"`, les vérifications envoient `Cache-Control: no-cache`, tout statut non-200 compte comme « inservable » (un 200 portant nos octets est explicitement détecté), et chaque attente journalise sa cause exacte dans la preuve publiée.
- **Troisième itération de harnais (`49092086386`, 12 PASS / 0 FAIL Storage, résidu SQL 0, attestation `commitcomment-214970374`)** : les diagnostics ajoutés en v2 ont établi la cause exacte — même avec `cacheControl=0` et `Cache-Control: no-cache`, le CDN du bucket public a servi les 70 octets synthétiques en **HTTP 200 pendant plus de 15 min** après le `COMMIT` du teardown. Explication structurelle : le teardown opérateur supprime la ligne `storage.objects` **en SQL** (les clients n'ont volontairement aucun droit DELETE), ce qui supprime l'objet **à l'origine** immédiatement mais **ne déclenche aucune invalidation CDN** du Storage API. La preuve v3 distingue donc explicitement :
  - **Origine (décisif)** : une requête avec paramètre anti-cache unique (`?qm-teardown=…`) change la clé de cache CDN et force un passage à l'origine, qui doit refuser les 3 clés ; `cf-cache-status`, `age` et `cache-control` sont publiés en preuve. Un 200 venant de l'origine (`MISS`) reste un **échec**.
  - **Bord CDN (observation honnête)** : l'URL canonique est sondée une fois ; un `HIT` périmé du pixel synthétique de 70 octets est consigné par `QUESTION-MEDIA-CDN-NOTE` (ce n'est pas un résidu en base), sans jamais excuser un 200 non caché.
  - **Comptes** : les 3 comptes synthétiques doivent être rejetés par GoTrue.
- **Nettoyage maîtrisé et prouvé sur chaque itération** : `question-media` n'ayant volontairement pas de politique DELETE client, `teardown-sql` exécute en **une transaction** le commutateur administratif prévu par Supabase `SET LOCAL storage.allow_delete_query = 'true'` (trigger natif `storage.protect_delete()` ; jamais `session_replication_role` ni `DISABLE TRIGGER`), supprime **uniquement** les clés déterministes du run (avec garde d'abandon sur tout objet inattendu) et les 3 comptes `.invalid`, puis exige **`total_residue = 0`** (préfixe complet + comptes globaux). La suppression de la ligne `storage.objects` rend immédiatement l'objet introuvable **à l'origine** et libère le quota, mais ne passe pas par l'API storage-api et **ne purge pas le cache de bord du CDN public** : ce point est assumé et tracé, sans modifier la RLS validée. En mode rendezvous, le runner **attend ce teardown et le prouve en HTTPS** (refus des 3 clés à l'origine + observation honnête du CDN + les 3 comptes refusés par GoTrue) avant d'émettre `QUESTION-MEDIA FINAL: N PASS / 0 FAIL`. Les preuves sont publiées en commentaires sur le commit de fusion.
- **Run vert définitif — `49095995327` : `QUESTION-MEDIA FINAL: 13 PASS / 0 FAIL`, job `success`** :
  - commit `f680ff60053c8218cdd392772779f37322943ff4`, **gate `/api/health` : `prod commit = f680ff60053c`** avant tout rendez-vous ; déploiement Vercel `success` ;
  - preuve runner `commitcomment-214971688` ; attestation SQL opérateur `commitcomment-214971711` (`account_residue=0`, `global_probe_users=0`, `probe_objects=0`, `total_residue=0`) ;
  - **13ᵉ contrôle (teardown HTTPS)** : après deux polls où le CDN répondait même sur l'URL anti-cachée (`cf-cache-status=HIT`), l'origine a refusé les **3 clés** en `HTTP 400 cf-cache-status=BYPASS` ; les **3 comptes synthétiques** ont été rejetés par GoTrue ; `QUESTION-MEDIA-CDN-NOTE` consigne que l'URL canonique servait encore un `HIT` du pixel synthétique de 70 octets (`cache-control: public, max-age=0`) ;
  - contrôle SQL transversal post-clôture : `global_probe_users=0`, `probe_profiles=0`, objets `qm-run-*` dans DEMO **et dans tout autre tenant** = `0` ; paire RSA à usage unique, spec et SQL locaux **shredés**.

| Run live | Commit servi | Verdict | Enseignement | Résidu SQL |
|---|---|---|---|---:|
| `49087394456` | `78e95d9ead59…` | 10 PASS / 1 FAIL | Assertion « traversal » v1 erronée : segment `..` **opaque interne** confiné à DEMO, pas une évasion de tenant | **0** |
| `49088656062` | `8edc4bea549e…` | 12 PASS / 0 FAIL Storage, teardown HTTPS KO | `cacheControl=3600` sur bucket public : URL publique encore servie par le CDN après purge SQL | **0** |
| `49092086386` | `5e82df1f7f60…` | 12 PASS / 0 FAIL Storage, teardown HTTPS KO | Diagnostic certain : même avec `max-age=0`, la suppression SQL ne déclenche aucune invalidation CDN | **0** |
| **`49095995327`** | **`f680ff60053c…`** | **13 PASS / 0 FAIL — `success`** | Preuve origine (`BYPASS` → 400 ×3) + GoTrue ×3 + note CDN honnête | **0** |

**Points non vérifiables de l'extérieur (déclarés, non masqués)** : (1) l'**effacement physique** de l'objet dans le backend S3 de Supabase n'est pas observable sans accès fournisseur — seule la disparition de la ligne `storage.objects`, la libération du quota et le refus à l'origine sont prouvés ; (2) l'**invalidation du cache de bord CDN** d'un bucket public n'est pas déclenchée par une suppression SQL : un média déjà servi publiquement peut rester en cache de bord jusqu'à expiration/révalidation du CDN (observé en live sur le pixel synthétique) ; (3) l'absence de fuite inter-tenant est prouvée par RLS + `pg_policies`, pas par un accès au stockage interne.

### 10.2 `StudentImportWizard` — échec d'archivage n'est plus jamais un succès silencieux

- Nouveau module `src/lib/studentImportArchive.ts` : classification explicite des erreurs (permission/RLS, MIME, taille, quota, entitlement, conflit, transitoire), reprises **bornées** avec backoff (réseau, 408/429/5xx) et **aucun retry** sur un refus permanent. Le diagnostic des erreurs PostgreSQL encapsulées en HTTP 500 par storage-api (quota, entitlement) précède l'heuristique de statut pour ne pas retenter un refus définitif.
- **Déduplication garantie** : clé d'archive déterministe `<org>/<batch_id>/<nom sain>` avec `upsert:false` et `batch_id` **stable** pour tout le cycle de vie d'une tentative. Si la connexion tombe après écriture, ou si Storage répond `Duplicate` sur notre propre clé, l'objet est confirmé par `info()` puis **réutilisé** — jamais re-téléversé. Un échec d'archive bloque toute soumission et laisse l'utilisateur sur l'écran de confirmation avec un message explicite et un bouton **« Retry import »**.
- Durcissement serveur (`src/app/api/students/import/route.ts`) : `storage_path` **obligatoire**, validé contre le couple `(organization_id, batch_id)` (anti-traversal, anti-tenant croisé), existence réelle vérifiée via `storage.info()` sous la session RLS de l'appelant, et contrôle de cohérence de taille. Reprise idempotente du même `batch_id` : un batch `completed` renvoie son rapport enregistré (`resumed:true`) sans réimporter ; un batch `failed` ou `processing` périmé (>10 min) est repris ; un batch réellement en cours répond **409 `import_in_progress`** ; la protection « même fichier déjà importé » sur un **autre** batch est conservée.
### 10.3 Inventaire exhaustif des politiques `storage.objects` (lecture SQL `pg_policies`, 14 politiques)

| Politique | Commande | Rôles | Règle effective |
|---|---|---|---|
| `media_insert` | INSERT | `authenticated` | `question-media` uniquement ; 1er segment **UUID strict** (`^[0-9a-f-]{36}$`) **et** `can_create_content(org)` |
| `media_read` | SELECT | `anon, authenticated` | Lecture publique assumée de `question-media` (bucket public : médias d'énoncés) |
| `entitlement_tenant_storage_insert` | INSERT | `authenticated` | Hors `question-media`/`student-imports` : `org_has_storage(org)` ; défaut **refus** pour ces deux buckets sensibles |
| `entitlement_tenant_storage_update` | UPDATE | `authenticated` | Même exclusion : **aucun UPDATE autorisé** sur `question-media`/`student-imports` (immuabilité) |
| `founder_deny_storage_access` | ALL (restrictive) | `authenticated` | Un `school_founder` actif est exclu de tout bucket sauf `org-logos` |
| `founder_deny_storage_delete` | DELETE (restrictive) | `authenticated` | Même exclusion pour les suppressions |
| `simp_insert` / `simp_read` / `simp_delete` | INSERT / SELECT / DELETE | `authenticated` | `student-imports` : écriture `can_create_content`, lecture `is_org_member`, suppression `can_manage_org` |
| `proofs_insert` / `proofs_read` | INSERT / SELECT | `authenticated` | `payment-proofs` privé : préfixe = `auth.uid()` ; lecture propriétaire ou super-admin |
| `logo_write` / `logo_read` / `logo_delete` | INSERT / SELECT / DELETE | `authenticated` / `public` | `org-logos` public : membre d'organisation ou super-admin |

Conséquences vérifiées : il n'existe **aucune** politique UPDATE/DELETE permissive pour `question-media` (refus implicite RLS), la position tenant est validée par un **regex UUID** avant tout cast, et seule la purge opérateur privilégiée (`SET LOCAL storage.allow_delete_query`) supprime un média. **Limite honnête** : la suppression SQL efface la ligne et rend l'origine inservable, mais ne prouve ni l'effacement physique immédiat de l'objet S3 ni l'invalidation instantanée du cache CDN public pour un objet déjà mis en cache (`cacheControl` de l'application).

- Tests ciblés ajoutés : `test-student-import-archive.mjs` (19 contrôles), `test-student-import-route.mjs` (14 contrôles), `test-student-import-wizard.mjs` (7 scénarios React avec le vrai module d'archivage), `test-question-media-probe.mjs` (68 contrôles harnais + scellement + workflow + 6 scénarios comportementaux origine/CDN/GoTrue).
