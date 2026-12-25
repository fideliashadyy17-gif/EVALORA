# Livraison, fusion, déploiement et vérification finale

## 1. Branche, PR et fusion
- Branche de session : `arena/fa247366-evalora` (depuis `fc13c0a…` / `main`).
- PR #429 « Unified organization dashboard + Oak competition data integrity & review reports » → **fusionnée dans `main`** (`06eeba3`, 2026-12-25T17:12:28Z), 20 fichiers / +1 141 −236.
- Suite à `npm test` complet sur la version fusionnée : recensement des harness passé de 18 → 19 (`/dev/org-dashboard` ajouté par #429) ; correction du contrat dans `scripts/test-platform-redesign-audit.mjs` via PR #430 → **fusionnée** (`1ceebfb…`).
- Le rapport de livraison lui-même a été fusionné via PR #431 (`883ea4ff…`).
- `npm test` complet après la correction : **339 suites passées / 1 failed / 19 skipped — 14 975 checks** ; la seule suite en échec avant correction était justement `test-platform-redesign-audit.mjs` (`actual: 19, expected: 18`). Après correction : `node scripts/test-platform-redesign-audit.mjs` → **297 checks passés**. Aucune autre régression.

## 2. Vérification locale du build fusionné
- `EVALORA_DEV_HARNESS=1 NODE_OPTIONS=--max-old-space-size=3200 npm run build` → succès (50 pages statiques, 0 erreur).
- Preview `EVALORA_DEV_HARNESS=1 npx next start -p 3101 -H 0.0.0.0` (0.0.0.0:3101, live preview) → `/dev/org-dashboard?org=oak&state=after` HTTP 200.
- `LD_LIBRARY_PATH=/tmp/al2023/lib node scripts/test-org-dashboard-redesign-browser.mjs` → **58 checks passés**, 8 captures régénérées dans `artifacts/mission2-screenshots/`.

## 3. Déploiement production (Vercel)
- Le connecteur Vercel authentifie le compte `starboyboy2017-cell` (team `team_Wm3wd7SMXAgNyJggxDHo3l32`) mais **toutes les lectures (`list_projects`, `list_deployments`, `list_domains`, `get_project`) répondent « Access denied »** : le jeton n'a pas les permissions/le périmètre d'équipe requis. Le déploiement a donc été déclenché par le **push sur `main`** via l'intégration Git Vercel du projet `starboyboy2017-cells-projects/evalora`.
- Le sandbox n'a pas d'egress TLS direct vers `evalora-edu.online` ni `vercel.com` (`curl` : `SSL_ERROR_SYSCALL`), contrairement à GitHub Actions. La vérification du site a donc été faite par les workflows GitHub Actions qui, eux, atteignent la production.

## 4. Vérification du site en ligne (GitHub Actions)
Workflow « Production version — which build is live on each domain » (`442777091`) exécuté à plusieurs reprises après la fusion :
- `evalora-edu.online` : `{"ok":true,"status":"healthy","build":{"commit":"883ea4ff5293","ref":"main","env":"production"}}` (dernier sondage après PR #431).
- `ois.evalora-edu.online` : identique, `build_commit: 883ea4ff5293`, `build_env: production`.
- `vercel status: success https://vercel.com/starboyboy2017-cells-projects/evalora/HmJBBek9jsz5r24rZAsPoRXSWUVc` (déploiement précédent `3dTyzMaPv9UPUatEB2RNPBFX9Yvn` également `success` sur `1ceebfb418dd`).
- Un second déploiement Vercel reste `pending` en parallèle (rollout asynchrone) ; les deux domaines servent déjà le commit fusionné `883ea4ff5293` et répondent `healthy`.
- « Security — daily production sentinel » (`51823345143`) : **succès** sur `1ceebfb…`.
- « Certificate public smoke — deployed routes » (`51823347887`) : **succès** sur `1ceebfb…`.
- Supabase `nqxqisjtbfsratgztmch` : `ACTIVE_HEALTHY`.

## 5. Ce qui n'a pas pu être testé / réserves
1. **Test live quiz de bout en bout** : exécuté au niveau base de données sur `KG5F7A` et `KG9F3C` (admission → réponses → scores/classement → `question_usage` → purge complète, 0 résidu ; détail §8 de `artifacts/mission1-rapport-relecture.md`). Le **trajet HTTP/Realtime via le navigateur** (`/play/[code]`, `/api/live/join`, `/api/live/answer`) n'a pas pu être piloté depuis ce sandbox (aucun egress TLS vers Supabase / la prod) ; les deux sessions restent `lobby`/`waiting` avec `require_approval=true` et `qualification_required=true`, prêtes pour un hôte authentifié sur `evalora-edu.online`.
2. **Connecteur Vercel** : permissions insuffisantes pour lister/déclencher directement ; le déploiement s'est fait par Git push et a été vérifié via `/api/health` en production.
3. **Check-run « Supabase Preview »** sur `06eeba3` : `failure` (préexistant à notre refonte code ; la base `nqxqisjtbfsratgztmch` reste `ACTIVE_HEALTHY` et toutes les donnéesMission 1 ont été vérifiées par SQL direct).
4. **19 suites navigateur** listées comme `skipped` par `npm test` : elles exigent trois serveurs de production locaux sur `:3101–:3103` avec `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399` au moment du build ; la refonte est couverte séparément par le harness `test-org-dashboard-redesign-browser.mjs` (58 checks, Chromium réel) et les tests statiques `test-saas-console-and-overviews.mjs` (136 checks), `test-role-dashboards-upgrade.mjs` (27/27), `test-internal-pages-elevation.mjs` (13/0).
5. **Validation pédagogique humaine** : les 5 points ouverts listés en §7 de `artifacts/mission1-rapport-relecture.md` (libellés « Rope 2 », « Who is the biggest? », doublons visuels volontaires QF Q1/Q2, répartition EN/FR, examens KG survivants).
