# Audit de sécurité prioritaire & durcissement — 12 décembre 2026

**Périmètre réel inspecté :** dépôt `fideliashadyy17-gif/EVALORA` (base `86a49c0`, branche `arena/a94ca837-evalora`), projet Supabase de production `nqxqisjtbfsratgztmch` (eu-west-3), domaine canonique `https://evalora-edu.online`, intégration GitHub/Vercel. Aucune donnée réelle (examens, copies, utilisateurs, organisations) n'a été supprimée ou altérée : toutes les preuves de concept ont été exécutées en transaction annulée (`ROLLBACK`) ou avec des comptes synthétiques nettoyés.

> Ce document décrit des mesures vérifiées à date. Il ne prétend pas qu'EVALORA est « 100 % sécurisé » : les risques résiduels et les actions humaines sont listés en §5 et §6.

**État de déploiement (12/12/2026, 23:32 UTC) :** la **PR #265** a été fusionnée sur `main` (commit **`1db37df7f463d7f701686cf862c32f72f89b3dd0`**), déployée par Vercel (`ACMc3sTrgGJFeRTdEHaVEUWtynyE`, `success`) et **vérifiée de l'extérieur sur les deux domaines publics**. Les quatre migrations SQL **et** le bundle applicatif corrigé sont donc **tous actifs en production** (preuves en §4).

## 1. Vulnérabilités confirmées et corrigées

| # | Sévérité | Vulnérabilité & cause racine | Preuve contrôlée | Statut |
|---|----------|------------------------------|------------------|--------|
| V1 | **Critique** | Prise de contrôle d'agent IA par usurpation d'acteur : `ai_revoke_agent`, `ai_rotate_agent_token`, `ai_agent_can_manage` faisaient confiance à `p_actor_id` fourni par l'appelant (`coalesce(p_actor_id, auth.uid())`) et leur droit `EXECUTE` avait dérivé vers les rôles clients. | Sous rôle anonyme/authentifié : rotation de jeton possible et oracle de gestion à `true` sur un agent réel (annulé). | **Corrigé en production** (migration `20261212222148`) : détection du `service_role` par claims signés, égalité stricte `p_actor_id = auth.uid()`, jeton hexadécimal 64 caractères + agent `approved`, `EXECUTE` réservé à `service_role`. |
| V2 | **Haute** | Fuite de PII inter-organisations **sans authentification** : la vue `public.assignment_coverage`, propriété de `postgres` **sans `security_invoker=true`**, contournait la RLS et exposait `full_name` + `email` avec `SELECT` accordé à `anon`. | `SET ROLE anon; SELECT …` renvoyait **4 enseignants avec 4 e-mails sur 2 organisations**. | **Corrigé en production** (`20261212224725`) : vue recréée avec `security_invoker=true`, colonnes PII retirées, droits `anon` révoqués, DML/`TRUNCATE`/`TRIGGER` retirés sur les 3 vues. `exam_presence_summary` passe aussi en `security_invoker=true`. |
| V3 | **Haute** | **XSS stocké** dans le rendu des questions/texte riche : `renderMathAndFormatting()` n'encodait que partiellement `<` et réinjectait du TeX brut en cas d'erreur KaTeX, dans des puits `dangerouslySetInnerHTML`. | 17 charges utiles (`<img onerror>`, `<svg onload>`, `<script>`, `\href{javascript:…}`, `\htmlClass`, bombe d'expansion de macros) reproduites puis neutralisées. | **Corrigé, déployé et vérifié en production** (PR #265) : encodage systématique de la prose (`escapeHtml`), KaTeX `trust:false` + `maxExpand:500`, repli échappé, restauration par fonctions de remplacement. |
| V4 | **Haute** | Lecture anonyme possible de l'archive `g5_test_residue_archive` (pas de RLS forcée) et présence du helper `test_as_user(uuid,text)` exécutant du SQL arbitraire. | Comptage anonyme de 2 lignes d'archive ; présence du helper. | **Corrigé en production** (`20261212222148`) : RLS activée + forcée, accès client révoqué (2 lignes préservées), `test_as_user` supprimé, `TRUNCATE`/`TRIGGER` révoqués, `EXECUTE` anonyme retiré sur 7 helpers inutilisés. |
| V5 | **Moyenne** | Absence de limitation distribuée sur les endpoints d'identifiants (codes d'examen, liens, codes live, reprises) → pulvérisation de codes / credential stuffing multi-instances. | Revue de code des 4 routes. | **Corrigé, déployé et vérifié de bout en bout en production** (PR #265) + infrastructure SQL (`security_rate_limits`, RPC atomique `service_role`-only) : une admission synthétique unique sur le domaine public a incrémenté le compteur Postgres (`count=1`, preuve §4). Voir §3 pour le dimensionnement anti-NAT. |
| V6 | **Moyenne** | Aucune alerte sur changement de privilège hors flux (`profiles.platform_role`, `is_primary`, `status`) ; droits d'écriture clients résiduels sur `audit_logs`. | Test synthétique : élévation bloquée, mais un changement SQL direct n'alertait pas. | **Corrigé en production** (`20261212222914`) : trigger `security_audit_profile_privileges()` → événement `security.privilege_changed` (sans secret) ; `UPDATE`/`DELETE`/`TRUNCATE`/`TRIGGER` révoqués sur `audit_logs`. |
| V7 | **Moyenne** | Absence d'en-têtes de sécurité HTTP (CSP, HSTS, anti-clickjacking, `nosniff`, `Permissions-Policy`). | Inspection `next.config.ts` initial. | **Corrigé, déployé et vérifié en production** (PR #265) : CSP par environnement, HSTS production, `frame-ancestors`, `Referrer-Policy`, COOP, `Permissions-Policy`, `poweredByHeader:false` — tous confirmés `PASS` par sondes externes sur les deux domaines (§4). |
| V8 | **Moyenne** | Bucket **public** `org-logos` sans quota de taille ni liste blanche MIME (`NULL`/`NULL`). | Lecture `storage.buckets` en production. | **Corrigé en production** (`20261212225334`) : 2 Mio max, PNG/JPEG/WebP uniquement — identique aux validations serveur existantes. |
| V9 | **Faible / durcissement** | Dépendances vulnérables : `mathlive@0.104.2` (avis XSS) et `postcss@8.4.31` embarqué par Next (avis build-time). Puits `<style>` de `brandCssVariables()` sans normalisation de sortie. | `npm audit` (1 high, 2 moderate). | **Corrigé dans le code (PR)** : `mathlive ^0.111.4` (assets locaux identiques octet par octet), `overrides.postcss = 8.5.32` → **`npm audit --omit=dev` : 0 vulnérabilité**. `brandCssVariables()` re-normalise hex + polices en liste blanche (défense en profondeur ; l'écriture validait déjà). **Note de surface** : `src/components/editor/MathField.tsx` (seul consommateur de `mathlive`) n'est importé par **aucune** page produit — l'édition/rendu actifs utilisent `MathInputEditor` (éditeur à slots) + **KaTeX**. L'avis de dépendance est donc éliminé sans toucher de chemin actif, et l'effort de validation navigateur a visé KaTeX (cf. §4). |

**Points contrôlés sains (non exhaustif) :** aucune clé privée/`service_role`/JWT complet commité ; aucun composant client n'importe `createAdminClient` ; les 5 RPC RBAC (`access_org_assign_role`, `access_org_revoke_role`, `access_save_role`, `access_assign_founder`, `admin_broadcast_notification`) imposent `is_super_admin()`/permissions, interdisent l'auto-élévation et la subdélégation, cloisonnent les rôles personnalisés par organisation ; `livekit/token`, `exam/save`, `exam/lockdown/challenge` lient jeton + tentative, imposent l'échéance serveur et la validation des réponses ; les vidéos embarquées sont limitées à YouTube/Vimeo ; `genCode()` offre ~40 bits d'entropie.

## 2. Migrations réellement appliquées en production Supabase

| Version enregistrée | Fichier du dépôt |
|---------------------|------------------|
| `20261212222148` | `supabase/migrations/20261212120000_security_hardening_2026_12_12.sql` |
| `20261212222914` | `supabase/migrations/20261212123000_security_privilege_monitoring.sql` |
| `20261212224725` | `supabase/migrations/20261212130000_security_view_invoker_isolation.sql` |
| `20261212225334` | `supabase/migrations/20261212133000_security_org_logo_bucket_limits.sql` |

Ces quatre fichiers sont aussi déclarés dans `APPROVED_MIGRATIONS` (`scripts/test-internal-pages-elevation.mjs`).

## 3. Limitation de débit : pourquoi les admissions valides ne sont jamais plafonnées par IP

Un établissement entier (1 000+ candidats) partage **une seule IP publique (NAT)** et démarre l'épreuve à la même minute. Un plafond fixe de requêtes/IP serait un déni de service auto-infligé le jour de l'examen, tout en laissant un botnet distribué indemne. Trois contrôles distincts sont donc appliqués (`src/lib/security/rateLimit.ts`) :

1. **Garde-fou protocole local (120 rejets/min/IP/instance)** : compté **uniquement** sur les rejets précoces (JSON/schéma invalide, session absente), jamais sur une admission valide ni sur une simple faute de frappe.
2. **Budgets d'échecs distribués Postgres (15 min)** — atomiques, partagés entre toutes les instances serverless :
   - `exam/access` : 60 (code+IP) / 400 (code, toutes IP = anti-botnet) / 400 (IP) ;
   - `exam/link-access` : 60 / 400 / 300 ;
   - `live/join` : 40 / 300 / 200 ;
   - `retake/access` : 20 / 60 / 120.
3. **Audit unique au franchissement** (`security.auth_throttled`) : clés SHA-256 à préfixe de longueur, aucune valeur de code/jeton/mot de passe stockée ni journalisée (seulement IP, empreinte tronquée, bucket, limites, UA tronqué).

Frontière vérifiée à l'identique dans le SQL déployé, le repli local et les tests : avec une limite `L`, les échecs `1…L` passent, l'échec `L+1` bloque (`allowed=false`, `Retry-After>0`) et émet **exactement une** alerte.

## 4. Vérifications exécutées et résultats

- **E2E autorisation production (transaction annulée)** : **15/15** contrôles (isolation inter-organisations examens/tentatives/élèves/profils, blocage d'auto-élévation `super_admin`, immutabilité du journal d'audit, génération d'1 alerte de privilège, ACL des helpers) ; nettoyage vérifié à 0 résidu.
- **Preuves ciblées post-correctifs en production** : `anon` → `42501 permission denied for view assignment_coverage` ; admin ordinaire org A → 1 ligne propre / 0 étrangère ; owner ordinaire org B → 3 lignes propres / 0 étrangère ; `super_admin` → vision globale conforme à sa RLS ; compteur réel `limit=2` → 5/5 étapes exactes ; `org-logos` → quota et MIME confirmés.
- **Suites de sécurité ajoutées** : `test-xss-math-rendering.mjs` (11 contrôles), `test-security-rate-limit.mjs` (9), `test-security-migrations.mjs` (8), + 3 contrôles anti-échappement `<style>` dans `test-paper-builder-and-branding.mjs`.
- **Charge d'admission** : `test-exam-link-load-1000.mjs` → **100 %** à 100/500/1000/1000 entrées simultanées (y compris navigateurs partagés), 0 doublon, reprise et courses intactes. (Réparation de fixture préexistante : date d'expiration figée au 12/12/2026 00:00 UTC rendue relative +24 h.)
- **Qualité & build** : `tsc --noEmit` **0 erreur** ; ESLint **0 erreur** sur les fichiers modifiés ; `next build --turbopack` **succès** en mode standard et en parité `VERCEL_ENV=production` ; manifeste d'en-têtes de production vérifié (HSTS, CSP HTTPS/WSS, `frame-ancestors 'self'`, `upgrade-insecure-requests`) ; serveur compilé testé par HTTP : en-têtes présents, pas de `X-Powered-By`, polices MathLive 200, garde-fou 400 → **429 + `Retry-After`** confirmé.
- **Régression complète locale** : `npm test` → **277 réussites / 0 échec / 17 suites navigateur ignorées localement**, **13 209 contrôles** ; `npm audit --omit=dev` → **0 vulnérabilité**.

### Vérifications navigateur & CI exécutées sur GitHub Actions (runners externes)

Le bac à sable local n'a pas de sortie réseau vers les domaines de production ni vers Azure Blob (logs Actions) ; les preuves ci-dessous ont donc été produites par les runners GitHub et lues via l'API GitHub (étapes + commentaires de commit).

| Vérification | Run / preuve | Résultat |
|---|---|---|
| **Suites navigateur d'examen** (`exam-browser.yml`, build production, harnais `/dev` **désactivé**) : `test-exam-browser`, `test-assessment-lockdown-browser`, `test-exam-premature-submit-browser`, `test-exam-messaging-browser`, `test-shared-browser-sequential-browser`, + sujet imprimable + suites de routes | Run `49038385603` (commit applicatif `b70db01`) | **`completed/success`** (étape pilotes 23:10:33→23:12:40 UTC) |
| **Rendu mathématique & éditeur en Chromium réel** (nouveau `math-rendering-browser.yml`, `EVALORA_DEV_HARNESS=1` confiné à un job CI isolé sur origine Supabase mock) : `verify-math-authoring-browser` (**52 contrôles**) + `verify-question-editor-browser` (**55 contrôles**, dont **165 touches** du clavier mathématique exercées) sur le vrai `MathInputEditor` + KaTeX + TipTap + `QuestionForm` | Run `49039568847` ; commentaire de preuve sur le commit | **`completed/success` — 107 contrôles**, **« no runtime errors in the browser console »** à chaque étape → **aucune violation CSP** (`Refused to…`) sous les nouveaux en-têtes, aucune erreur KaTeX |
| **Build & publication Secure Browser Windows** (`build-windows`) | Runs `49038290373` (`b70db01`), `49038837158` (`567cf06`) | **`completed/success`** |
| **Partition CI des prédicats PostgREST** (`exam-browser-predicates.yml`) — *rectifié le 13/12* | Run `49038290367` ; garde-fous locaux `test-ci-secret-hygiene` **70/70**, `test-workflow-shell-steps` **33**, `test-phase6-workflows-match-routes` **38** | Job `completed/success` **mais l'étape `Probe the live API` est `skipped`** : aucun secret Supabase n'est configuré dans l'environnement GitHub `authenticated-validation`. Seuls le job `partition` (sans secret) et les contrôles SQL directs via l'API Supabase sont de vraies preuves — **ce run n'est PAS une preuve PostgREST en direct**. |
| **Parité en-têtes production** (`VERCEL_ENV=production` build) | Assertion sur `.next/routes-manifest.json` | HSTS, `frame-ancestors 'self'` (aucun ancêtre Arena/E2B en prod), `upgrade-insecure-requests`, `connect-src`/`img-src` HTTPS/WSS, `SAMEORIGIN`, `nosniff` |

**Correction CI apportée en cours d'audit** : les filtres de chemins d'`exam-browser.yml` ne couvraient ni `mathRender.ts`, ni les puits HTML (`MathText`/`RichContent`), ni `next.config.ts`, ni `package*.json` — aucun test navigateur ne se déclenchait sur ces fichiers critiques. Le workflow dédié `math-rendering-browser.yml` comble ce trou en pilotant les surfaces mathématiques **réellement livrées** (KaTeX) sous la CSP, sans jamais activer le harnais `/dev` dans le job à posture production.

### Preuves post-déploiement en production (sondes externes sur domaines publics)

Exécutées après fusion de la PR #265 (merge **`1db37df7`**), contre `https://evalora-edu.online` et `https://ois.evalora-edu.online` — **pas** contre la preview Vercel protégée par SSO. Preuves brutes publiées en commentaires du commit `1db37df7`.

| Sonde | Run | Résultat vérifié |
|---|---|---|
| **Version servie** (`production-version.yml`) | `49040660740` (`success`) | Les **deux** domaines rapportent `/api/health → build.commit = 1db37df7f463`, `ref = main`, `env = production`, et servent le **même chunk** `0314a5f654f2ee80.js` : le build fusionné est bien celui en ligne. |
| **Smoke + en-têtes** `evalora-edu.online` (`production-exam-smoke.yml`) | `49040662966` (`success`) | **Tous `PASS`** : `/api/health` 200 ; gardes d'authentification (save 400, state 400, media 404, paper 401/404, `/exam-access` 200) ; **CSP `default-src 'self'`, `object-src 'none'`**, worker pdf.js/Tesseract autorisé ; **`nosniff`**, **X-Frame-Options**, **Referrer-Policy**, **Permissions-Policy** (caméra/micro/écran limités à `self`), **absence de `X-Powered-By`** ; **HSTS**, **CSP `frame-ancestors 'self'` sans ancêtre de preview**, **`upgrade-insecure-requests`** ; police MathLive locale **200** ; corps malformé → **400** avant toute DB. |
| **Smoke + en-têtes** `ois.evalora-edu.online` (lecture seule) | `49040665241` (`success`) | **Tous les mêmes contrôles `PASS`** sur le second domaine. |
| **Preuve de bout en bout du rate-limit distribué** (option `exercise_rate_limit=true`) | `49040662966` + requête Supabase | **Une seule** admission à code synthétique inexistant (24 caractères, collision impossible sous `accessCodeMatches` strict, aucun candidat/examen créé) → **404 uniforme**, puis lecture SQL : `security_rate_limits['rl:v1:exam.access:sg:518e97a1…'] = count 1` à `23:32:15.163Z` (+ bucket `si:e2f6478e…` = 1). Preuve que le **bundle de production** exécute réellement le RPC atomique. **Les 2 lignes de test ont été supprimées** (`DELETE … RETURNING` → 2 lignes) ; le compteur IP du runner expire seul en 15 min. |
| **Prédicats PostgREST post-fusion** (`main`) — *rectifié le 13/12* | `49040465328` | Job `completed/success`, étape `Probe the live API` **`skipped`** (même absence de secrets GitHub) → **non compté comme preuve live**. |

### Ce qui n'a volontairement PAS été prétendu vérifié

- **MathLive en navigateur** : `MathField.tsx` n'est monté par aucune page produit ; on ne revendique donc **aucune** couverture navigateur de MathLive. Seuls l'installation, le build et le service HTTP 200 de ses polices locales ont été vérifiés.
- **Preview Vercel de branche** : le déploiement de preview est derrière **Vercel Authentication (SSO)** (`vercel_auth_enabled:true`, 302/401). Le smoke run `49038626946` a échoué sur cet interstitiel SSO, **pas** sur le code applicatif ; le probe a été durci (`567cf06`) pour détecter l'interstitiel et refuser de noter ses en-têtes. Les sondes externes ont donc été rejouées après fusion sur les **domaines publics** (résultats §4).
- **Acceptance proctoring de production** (`acceptance-browser.yml`) : cible `ois.evalora-edu.online` avec des fixtures purgées après le run du 06/12/2026 ; le run `49038387667` a été **annulé**. Un faux périphérique de capture ne prouve pas la visibilité superviseur : cette acceptation doit être rejouée avec des fixtures réensemencées.

## 5. Risques résiduels et limites connues

1. **Application Next.js de production — résolu** : la PR #265 est fusionnée et les deux domaines publics servent le build corrigé `1db37df7f463` (vérifié en §4). V3, V5 et V7 sont actifs en ligne. **À maintenir** : conserver les sondes `production-version` / `production-exam-smoke` dans la routine de déploiement pour détecter toute dérive future.
2. **CSP de transition** : `'unsafe-inline'` et `'unsafe-eval'` restent nécessaires (hydratation Next sans nonce, styles KaTeX/inline, pdf.js) ; `connect-src https: wss:` est volontairement large (Supabase multi-tenant, LiveKit, Tesseract). Durcissement ultérieur possible par nonces par requête et hôtes explicites.
3. **LiveKit** : les jetons déjà émis ne sont pas révoqués à la soumission anticipée (bornés par le TTL ≤ échéance serveur).
4. **Storage privé** : `payment-proofs` (10 Mio) et `student-imports` n'ont pas de liste blanche MIME au niveau bucket ; l'uploader Super Admin de reçus n'impose pas de MIME (reçus photo HEIC possibles). À aligner UI + serveur avant de restreindre le bucket.
5. **Codes d'examen** : ~40 bits d'entropie sur 8 caractères — adaptés avec le limiteur distribué ; ne pas raccourcir ces codes.

## 6. Actions humaines requises (hors portée des connecteurs autorisés)

1. **Vercel — accès en lecture seule du connecteur (n'empêche pas le déploiement)** : le compte MCP connecté (`starboyboy2017-cell`, `limited:true`) se voit refuser `list_projects`/`list_deployments` (équipe `team_Wm3wd7SMXAgNyJggxDHo3l32`). **L'intégration GitHub→Vercel, elle, déploie automatiquement `main` à la fusion de la PR** (statuts `Vercel` confirmés). Reconnecter un compte Vercel autorisé reste utile pour l'observabilité (logs, rollback, variables) et pour vérifier que `NEXT_PUBLIC_SUPABASE_URL`, les clés Supabase, `LIVEKIT_*` et Gemini sont bien présentes en Production.
2. **Supabase Dashboard → Authentication → Sign In / Providers → Password** (non exposé par `update_auth_config`) :
   - porter **Minimum password length de 6 à 10** (cohérent avec `MIN_INITIAL_PASSWORD_LENGTH = 10` déjà exigé par l'application) ;
   - activer **HaveIBeenPwned (leaked password protection)** ;
   - éventuellement exiger lettres + chiffres.
3. **Supabase Dashboard → Authentication → Emails → Notifications** : activer les alertes **Password changed**, **Email changed**, **MFA factor enrolled/unenrolled**, **Identity linked/unlinked** (détection de prise de contrôle de compte).
4. **MFA** : imposer/activer le TOTP (déjà disponible côté Auth) sur les comptes `super_admin` et propriétaires d'organisation.
5. **CAPTCHA & redirections** : provisionner des clés Turnstile/hCaptcha avant d'activer le CAPTCHA (sinon connexion/inscription cassées) ; conserver les redirections wildcard `*.vercel.app` uniquement si les previews sont nécessaires.
6. **Validation externe post-fusion — effectuée (§4)** : `production-version.yml` et `production-exam-smoke.yml` ont été exécutés sur les deux domaines publics (tous `PASS`, SHA servi confirmé, preuve rate-limit `count=1` puis nettoyée). **Reste à faire** : réensemencer les fixtures puis rejouer `acceptance-browser.yml` (proctoring LiveKit réel, visibilité superviseur, Secure Browser) sur `ois.evalora-edu.online` — seule couverture navigateur non rejouée dans cet audit.
