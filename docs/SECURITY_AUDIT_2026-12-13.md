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
- Suites Node : `test-privileged-mfa` **15 checks**, `test-role-routing` **19 checks** (vrais modules compilés, seule la lecture SQL simulée), plus les suites auth/SSO/incident existantes.

---

## 2. Piste d'audit inviolable (`audit_logs`)

- Les privilèges clients `UPDATE`/`DELETE`/`TRUNCATE`/`TRIGGER` étaient déjà révoqués (`20261212123000`).
- **`FORCE ROW LEVEL SECURITY` a volontairement été écarté** : vérifié en production, le propriétaire `postgres` (`rolbypassrls = true`) **et** `service_role` détiennent `BYPASSRLS`, qui **prime même sur FORCE RLS**. L'activer aurait été un verrou théâtral pour les seuls rôles capables d'écrire.
- **Les triggers ne sont PAS contournés par `BYPASSRLS`** : `security_audit_logs_append_only()` (BEFORE UPDATE/DELETE par ligne + BEFORE TRUNCATE par instruction, `SET search_path = 'pg_catalog'`, `SQLSTATE 42501`) rend l'effacement/la falsification impossibles **y compris avec une clé `service_role` volée via PostgREST**.
- Aucun chemin applicatif ni aucune migration ne modifie `audit_logs` (vérifié sur `src/` et `supabase/migrations/`) ; les fixtures d'acceptation conservent leurs lignes d'audit.
- **Preuve transactionnelle** sur une ligne réelle : UPDATE refusé `42501`, DELETE refusé `42501`, TRUNCATE refusé `42501`, INSERT toujours accepté → `ROLLBACK`, 0 résidu.

---

## 3. Buckets privés Storage — validation par contenu réel

- **`payment-proofs`** (privé, 10 Mio ; la facturation organisation reste à 5 Mio) :
  - `src/lib/security/fileSniff.ts` vérifie les **octets magiques** (PNG, JPEG, WebP, PDF, **HEIC/HEIF** pour les reçus photographiés sur iPhone) et **dérive l'extension et le `Content-Type` du contenu réel**, jamais du nom de fichier fourni par l'utilisateur.
  - Refus explicite (plus de perte silencieuse de reçu) des polyglottes HTML/SVG, PDF précédés de données, MP4, GIF et fichiers tronqués ; attributs `accept` alignés sur les 3 formulaires.
  - Liste blanche MIME appliquée au niveau bucket.
- **`student-imports`** (privé, 10 Mio) : le wizard envoie un `Content-Type` **normalisé depuis l'extension déjà validée** (CSV/TXT/XLS/XLSX/DOC/DOCX/PDF), rendant la liste blanche bucket compatible par construction même lorsque le navigateur enverrait `application/octet-stream`.
- **Preuve transactionnelle** : les deux buckets portent bien quotas + listes blanches après application → `ROLLBACK`.
- `test-audit-storage-hardening` : **6 groupes de contrôles** (formats réels, attaques refusées, normalisation, invariants SQL, câblage, registre de migrations).

---

## 4. Acceptation LiveKit (examens surveillés)

- Workflow `.github/workflows/live-proctoring-acceptance.yml` passé en **`workflow_dispatch` exclusif** : aucun examen réel de production ne se déclenche plus sur un simple `push` ; provisionnement par enveloppe scellée RSA-OAEP-SHA-256 + AES-256-GCM (clé publique jetable par run, aucun secret dans Git).
- **Run `49063720296` : 22 PASS / 1 FAIL / 1 SKIP.**
  - 2 candidats publient de la vraie vidéo 1280×720 ; grants candidats *publish-only*, superviseur/admin *subscribe-only* ; 2 tuiles distinctes en mouvement côté superviseur.
  - **Révocation prouvée** : soumission anticipée du candidat ONE (HTTP 200) → sa tuile disparaît sans perturber TWO ; nouveau jeton refusé **403** ; **l'ancien JWT déjà émis est rejeté par LiveKit (`invalid token: revoked`)**.
  - Reload sans participant fantôme, départ propre immédiat, crash navigateur récupéré en 24 s ; contrôles 401/403 cross-tenant, anonyme et Secure Browser 403 tous PASS.
  - L'unique FAIL était un **défaut du harnais de contrôle positif** : `__lkInjected` mis en cache sur l'objet `Page` survivait au `page.goto()`, laissant `window.LivekitClient` indéfini dans le nouveau document. Corrigé (réinjection systématique + `waitForFunction`) et verrouillé par un garde-fou dans `test-proctoring-rendezvous` (11 checks).
  - SKIP = teardown opérateur, exécuté ensuite dans l'ordre des clés étrangères sans désactiver aucune protection : **`total_residue = 0`** (15 tables), preuve publiée en commentaire du commit `17e79a6`.

---

## 5. Qualité globale au 13 décembre 2026

| Vérification | Résultat |
|---|---|
| `npm test` (arbre figé) | **281 suites PASS, 0 échec** — **13 260 contrôles** (17 suites navigateur skip hors GitHub Actions) |
| `tsc --noEmit` (heap 3072 Mo) | **0 erreur** |
| ESLint sur les fichiers modifiés | **0 erreur** |
| `next build --turbopack` (`VERCEL_ENV=production`, heap 3072 Mo) | **Succès** (222 routes produit) |
| Garde-fous de conformité dépôt | Fichiers protégés intacts (`admin/layout.tsx` restauré à l'identique), allowlist formatters justifiée, recensement de routes 221 → 222, imports relatifs dans `src/lib` pour les harnais `tsc` sans alias |

---

## 6. Ordre de déploiement coordonné

1. **Application d'abord** (tant que le RPC MFA est absent, la garde autorise transitoirement — aucune coupure) ; vérification de version par sonde externe sur les deux domaines.
2. **Puis les migrations SQL** `20261213120000_security_privileged_mfa_totp.sql` et `20261213123000_security_audit_storage_hardening.sql` (transactionnelles, idempotentes).
3. **Preuves post-application** : lecture PostgREST négative avec le rôle `authenticator` (le connecteur SQL est `BYPASSRLS`, `SET ROLE` ne suffit donc pas pour prouver RLS), contrôle de résidu, et E2E navigateur réel enrôlement → AAL2 → récupération → reset admin → délégation.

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
