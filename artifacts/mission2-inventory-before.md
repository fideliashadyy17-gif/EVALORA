# Inventaire avant — Dashboard Organisation (avant refonte premium)

Portée : espace organisation (`/dashboard/**`, `.dashboard-chrome`), hors Super Admin (`/admin` / `.admin-console`).
Référence : commit `fc13c0a15b9e46243c4570e40c4eb97bea8ff5c7`.

## 1. Shell / menu (`src/components/dashboard/DashboardChrome.tsx`)
- Barre latérale evergreen (`#0b2b1e → #071e15`), or/accent `#dfc46c`, 276 px dépliée / 72 px réduite.
- Carte identité organisation dans la sidebar : logo + nom + rôle + slug + badge DEMO.
- En-tête desktop : fil d'Ariane avec **nom de l'org** uniquement (pas de logo, pas d'identité visuelle de l'org).
- En-tête mobile : **logo EVALORA uniquement**, ni nom ni logo de l'organisation ; menu burger + cloche + langue.
- Menu : 1 entrée « Overview » + 7 groupes repliables (Academics, Assessment, Grading & Results, Competitions, Classroom, AI Workspace, Administration), 47 entrées au total, filtrées par rôle/module/plan (aucun changement de droits prévu).
- Pied : notifications, compte utilisateur, crédit plateforme.

## 2. Accueil / héros (5 variantes divergentes = bloc résiduel)
| Fichier | Ligne | Variante |
|---|---|---|
| `src/app/dashboard/page.tsx` | 610 | En-tête clair simple (`Badge` + `Welcome back`, pas de logo org) |
| `src/components/dashboard/RoleOverviews.tsx` | 184 | Hero dégradé `#07271b → #0e4a33`, halo or, « Teacher Workspace » |
| `src/components/dashboard/RoleOverviews.tsx` | 539 | Hero dégradé `#0a1f1c → #0f3f35`, « Proctor & Supervision Console » |
| `src/components/dashboard/RoleOverviews.tsx` | 710 | Hero dégradé `#0b261e → #134636`, « Examiner & Marking Workbench » |
| `src/components/dashboard/RoleOverviews.tsx` | 846 | Hero dégradé `#082419 → #124d34`, « Events & Competitions Hub » |

→ 5 traitements distincts du même « accueil » : dégradés, halos, rayons (`rounded-2xl`), badges et CTA hétérogènes ; aucun n'affiche le logo de l'organisation.

## 3. Cartes, stats et surfaces
- Composants partagés (`src/components/dashboard/DashboardPage.tsx`) : `DashboardPageHeader`, `DashboardMetricStrip` (bandeau `dl` divisé, `rounded-xl`), `DashboardSectionHeading`, `DashboardFilterBar`, `DashboardDisclosure`, `DashboardTableContainer`, `DashboardEmptyState`.
- Styles coexistants dans `src/app/globals.css` : `.workspace-dashboard-hero` (rayure or 4 px), `.admin-overview-hero`, `.dashboard-chrome .evalora-card` (`rounded-[0.875rem]`), `.dashboard-chrome .evalora-stat-card`, `div[role=region].overflow-x-auto` (`border-radius: 0.9rem`), plus classes utilitaires `bg-paper`/`bg-cream`/`rounded-2xl`/`rounded-xl`/`shadow-lg` mélangées dans `page.tsx` et `RoleOverviews.tsx`.
- KPI : 5 tuiles dans `page.tsx` ; 4–6 selon le rôle dans `RoleOverviews.tsx`, tous via `DashboardMetricStrip` (même données, même sémantique).
- Graphiques : `AreaTrendChart`, `DonutDistributionChart`, `HorizontalBarChart`, `SegmentedBarChart` (`theme="org"`).
- Blocs additionnels éparpillés : « My subjects » (`bg-paper`), « Institution Platform » (`Card`), « School administration » (`bg-cream/70`), raccourcis founder (`bg-paper`).

## 4. Contraintes à préserver (tests existants)
- `--dash-rail-bg-top: #0b2b1e` et `.dashboard-chrome` (identité evergreen/gold distincte de l'obsidian/brass Super Admin).
- `data-testid="my-subjects"` et le bloc « School administration ».
- `rpc("workspace_overview")`, `degradedMetrics`, `chunkIds(`, `hasAttendance`, `theme="org"`, 4 graphiques interactifs.
- Aucun nouveau droit : même filtrage `isNavVisible`, mêmes `perms`, mêmes rôles.

## 5. Objectif après refonte
- Un seul composant `OrgDashboardHero` (logo + nom + rôle/plan + accueil + actions) partagé par **tous** les rôles et toutes les organisations.
- Un seul langage de surfaces : tokens `--org-*` scoped à `.dashboard-chrome`, surcharges neutralisant `bg-paper`/`bg-cream`/`rounded-2xl`/`shadow-lg` résiduels.
- Identité de l'org visible partout (sidebar, header desktop, header mobile, héro).
- Même code pour toutes les orgs ; seul le nom, le slug, le logo, le rôle et les données changent.
