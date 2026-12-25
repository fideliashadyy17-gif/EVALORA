# Inventaire après — Dashboard Organisation (refonte premium)

Portée : `.dashboard-chrome` (toutes les organisations, hors Super Admin `.admin-console`).
Aucun nouveau droit, aucune modification de RBAC/modules/entitlements, aucun changement de requêtes métier.

## 1. Composants et fichiers

| Fichier | Rôle après refonte |
|---|---|
| `src/components/dashboard/OrgDashboardHero.tsx` | **Nouveau** : héro unique (`OrgDashboardHero`) + constantes CTA `ORG_HERO_PRIMARY_CTA` / `ORG_HERO_SECONDARY_CTA`. Affiche logo + nom + slug de l'org, eyebrow de rôle, plan, statut, titre, description, meta et actions. `data-testid="org-dashboard-hero"` et `"org-dashboard-logo"`. |
| `src/components/dashboard/DashboardChrome.tsx` | Identité org ajoutée à l'en-tête desktop (logo monogramme + nom) et à l'en-tête mobile (logo + nom + rôle, remplace le logo EVALORA seul). Menu, groupes, filtrages et footer inchangés. |
| `src/app/dashboard/page.tsx` | Héro clair « Welcome back » remplacé par `OrgDashboardHero` ; `orgLogoUrl` et `orgSlug` résolus serveur-side et transmis à `sharedProps`. |
| `src/components/dashboard/RoleOverviews.tsx` | **4 héros dégradés distincts supprimés** (Teacher, Supervisor, Corrector, Organizer) → 1 seul `OrgDashboardHero` ; `orgSlug`/`orgLogoUrl` ajoutés à `SharedRoleOverviewProps` ; importations inutilisées retirées. |
| `src/app/globals.css` | Bloc « Organization Dashboard — Unified Premium Design System » : tokens `--org-*` scopés à `.dashboard-chrome`, neutralisation des surfaces résiduelles (`bg-paper`, `bg-cream`, `rounded-2xl`, `shadow-lg`), style `.org-hero`, identité topbar, KPI cards. `--dash-rail-bg-top: #0b2b1e` conservé. |
| `src/app/dev/org-dashboard/page.tsx` | Harnais de vérification (404 hors `EVALORA_DEV_HARNESS=1`) : 2 orgs synthétiques (`oak`, `demo`), états `before`/`after`, desktop/mobile. |
| `scripts/test-org-dashboard-redesign-browser.mjs` | Suite Chromium de non-régression visuelle (58 checks + 8 captures). |
| `scripts/test-internal-pages-elevation.mjs`, `scripts/test-role-dashboards-upgrade.mjs` | Contrats de tests alignés sur la refonte autorisée (tous les invariants fonctionnels conservés). |

## 2. Design unique (suppression des blocs résiduels)

- **5 variantes d'accueil → 1** : le même `OrgDashboardHero` est utilisé par Owner/Admin/Founder, Teacher, Supervisor, Corrector et Organizer. Seuls le nom, le slug, le logo, l'eyebrow, les KPI/actions et les données changent.
- **Surfaces unifiées** : `border-radius: var(--org-radius)` (1rem), `border: var(--org-border)`, `box-shadow: var(--org-shadow)`, fond `--org-surface` / `--org-bg`. Les classes utilitaires héritées `bg-paper`, `bg-cream`, `rounded-2xl`, `shadow-lg` sont neutralisées à l'intérieur de `.dashboard-chrome`.
- **Stats unifiées** : `DashboardMetricStrip` conserve sa structure `dl` responsive mais adopte les tokens `--org-*` (titres uppercase 11px, valeurs 1.6rem tabulaires, hover discret).
- **Navigation** : 7 groupes / 47 entrées exactement conservés, mêmes `isNavVisible`, mêmes `perms`, mêmes raccourcis clavier/optimisticHref. L'identité de l'organisation est désormais visible dans la sidebar **et** dans les deux barres supérieures.
- **Mobile** : en-tête 60 px avec logo + nom + rôle tronqués, aucune dérive horizontale mesurée à 390 px.

## 3. Vérification (2 orgs × before/after × desktop/mobile)

Captures : `artifacts/mission2-screenshots/{oak,demo}-{before,after}-{desktop,mobile}.png`.

| Org | Nom / rôle / logo | Desktop 1440×900 | Mobile 390×844 | Débordement | Liens menu identiques avant/après |
|---|---|---|---|---|---|
| `oak` | Oak International School · organizer · logo or/forêt | ✓ | ✓ | 0 px | ✓ (17 liens rendus / 7 groupes, mêmes href) |
| `demo` | EVALORA DEMO ACADEMY · teacher · logo bleu/or | ✓ | ✓ | 0 px | ✓ (17 liens rendus / 7 groupes, mêmes href) |

`LD_LIBRARY_PATH=/tmp/al2023/lib node scripts/test-org-dashboard-redesign-browser.mjs` → **58 checks passés** (logo chargé, nom visible, 4 KPI, héro unique après, 0 dégradé résiduel, 0 overflow, parité de navigation).

## 4. Tests / compilation

- `NODE_OPTIONS=--max-old-space-size=4096 ./node_modules/.bin/tsc --noEmit` → 0 erreur.
- `./node_modules/.bin/eslint` sur les 4 fichiers modifiés → 0 erreur.
- `EVALORA_DEV_HARNESS=1 NODE_OPTIONS=--max-old-space-size=3200 npm run build` → succès.
- `LD_LIBRARY_PATH=/tmp/al2023/lib NODE_OPTIONS=--max-old-space-size=3200 npm test` → **338 suites passées, 19 skipped**, 15 202 checks ; seule `test-ai-workspace-tenant-storage.mjs` échoue faute de serveur `/dev` dédié (dépendance d'environnement préexistante, pas de régression).
