# Mission M5 — Rapport final

Branche : `arena/54cd6e69-evalora` · Commit : `e3d6023` · Base : `main b881fe4`
Date : 25/12/2026

## 1. Périmètre

- 5 quiz « Abacus Mental Math Competition KG » (20 questions chacun) :
  - Éliminatoire `3fd7bba2` · Quarts `07c8c20e` · Demies `742eed68` · Finale `f33aa14b` · Tie-Breaker `013c0a85`.
- Remplacement intégral des 100 questions par un contenu neuf, bilingue (EN aux positions impaires, FR aux positions paires), sans multiplication ni « Je ne sais pas / Ils sont égaux / Tous pareils ».
- Répartition exacte des réponses : **5 A / 5 B / 5 C / 5 D par quiz** (25 de chaque sur les 100).
- Schémas `assessDiagramBlock` (`RichContent → AssessDiagram`, le pipeline réel de rendu) : 66 au total (12 / 13 / 14 / 14 / 13).
- Aucune sessionactive modifiée : les deux sessions `lobby` (`0a66d754-...0901`, `...1001`) restent à 0 participant / 0 réponse ; les 4 triggers `*_assessment_source_guard` sont réactivés (`tgenabled = O`).
- Fonctionnalité « View quiz » : aperçu en lecture seule avant « Go live », sans création de session, sans enregistrement de réponse.

## 2. Audit final de la base (execute_query, après le 3e UPDATE)

| Contrôle | Résultat |
| --- | --- |
| `kg_q` / `kg_uniq` | 100 / 100 |
| `diagrams` | 66 (`number_line` 10, `grid_pattern` 22, `shape_pattern` 23, `tape` 11) |
| `bad_opts` (4 options distinctes, 1 correcte, `A,B,C,D`, `position = ascii(label)-65` = `0..3`) | **0** |
| `bad_expl`, `bad_type`, `bad_pos` (`quiz_questions.position` 1..20), `bad_text` | **0 / 0 / 0 / 0** |
| `guards_on` | 4 |
| Helpers temporaires `evalora_m4_exec`, `evalora_m5_apply`, `evalora_m5_apply_q` | **0 restant** (supprimés) |

Séquences de réponses vérifiées en base (`position` 1..20) :

- `3fd7bba2` : `DBCDACADBCABCADBDACB`
- `07c8c20e` : `CABDACDACBACBDCBDBAD`
- `742eed68` : `CABCACDBADBDACADBDCB`
- `f33aa14b` : `ADBCDBABCACDBADCBCDA`
- `013c0a85` : `DABDCBACBADABDCDACBC`

Spot-check `6f9fbf65` : `A0` « 3 », `B1` « 4 », `C2` « 2 », `D3*` « 1 » — cohérent avec `points=[{at:1,label:'?'}]` sur `numberLine 0..10` (ticks 0, 5, 10).

## 3. Contrôle image ↔ réponse (66 schémas)

Vérification déterministe sur `artifacts/m5_rows.json` en réimplémentant le rendu exact de `AssessDiagram.tsx` :

- `number_line` : position du point `?` sur l'axe `min..max` → `at` ;
- `grid_pattern` : `core_border` = `(cols−2)×(rows−2)` carreaux verts, `solid` = `cols×rows`, `Frame B − Frame A` ;
- `shape_pattern` : `squares + dots`, figure « odd-one-out » ;
- `tape` : `Total − parts` connues (`?` sur le segment ombré).

Résultat : **66/66 schémas cohérents avec l'option marquée correcte**, **0 réponse non fondée sur le rendu visuel** sur les 100 questions. Le texte de l'option correcte est retrouvé dans la représentation visuelle ou l'explication pour 100/100.

Limite honnête : aucune capture bitmap n'a été produite dans le sandbox (pas de Chromium ni de rsvg-convert ; `convert` échoue sur le delegate SVG). La preuve visuelle du pipeline est portée par le workflow GitHub `KG question rendering preview` (`scripts/kg/kg-question-preview.mjs`) qui capture les diagrammes rendus sur la prod ; il n'a pas été relancé pendant cette session.

## 4. « View quiz » (sans confirmation)

- `src/lib/quizPreview.ts` : `loadQuizPreview(quizId, scope)` et `loadQuizPreviewAnswer(quizId, questionId, scope)` — lecture seule via `createAdminClient()`, **ré-autorisation à chaque appel** :
  - scope `dashboard` : `activeOrg(ctx)` doit correspondre à `quiz.organization_id`, `quizzes.view` + module `quizzes` via `canOperate`, `quizzes.edit` pour `canEdit` ;
  - scope `admin` : `requireSuperAdmin()` ;
  - les comptes `student` et les profils non `active` sont refusés.
  - Les questions sont construites avec `publicQuestion()` (charge utile candidate-safe, sans clé) ; la clé n'est résolue que par `answerReveal()` sur demande explicite.
- `src/lib/quizPreviewActions.ts` : Server Action `getQuizPreviewAnswer` (valide `scope`, ré-autorise).
- `src/components/QuizPreviewClient.tsx` : même `QuestionRunner` que les candidats, navigation par liste, `Reveal answer / Hide answer` par question, impression/PDF, aucun état écrit.
- Pages : `/dashboard/quizzes/[id]/preview` et `/admin/quizzes/[id]/preview`.
- Entrées « View quiz » ajoutées **avant « Go live » / « Start live session »** :
  - `dashboard/quizzes/page.tsx` (liste, à côté de Go live) ;
  - `dashboard/quizzes/[id]/page.tsx` (vue lecture seule et éditeur) ;
  - `admin/competitions/[id]/page.tsx` ( Live control room, onglets, barre supérieure) ;
  - `admin/competitions/live/page.tsx` (salle opérationnelle) ;
  - `admin/competitions/questions/page.tsx` (aperçu des questions).

### Vérifications

- `tsc --noEmit` : 0 erreur.
- `eslint` sur les fichiers modifiés : 0 erreur, 0 avertissement.
- `next build --turbopack` : `✓ Compiled successfully`, routes `/dashboard/quizzes/[id]/preview` et `/admin/quizzes/[id]/preview` présentes.
- Commit `e3d6023` poussé sur `arena/54cd6e69-evalora`.

### Déploiement non effectué (à faire)

Le connecteur Vercel renvoie `Access denied. Your token may not have the required permissions` sur `list_deployments`, et `evalora-edu.online` n'est pas joignable depuis le sandbox (`fetch failed`). La prod n'a donc **pas** été redéployée depuis ce sandbox : il faut fusionner/pousser la branche sur `main` (ou déclencher un déploiement Vercel avec un token autorisé) pour publier « View quiz ». Les écritures Supabase, elles, sont déjà en production.

## 5. Artifacts

`artifacts/m5_gen_kg.py`, `m5_ids.json`, `m5_rows.json`, `m5_rows.pkl`, `m5_final.sql`, `m5_part0..4.sql`, `m5_chunk0..4.json`, `m5_batch0.sql` (copiés depuis `/tmp`).

Sauvegardes DB : `public.m5_kg_backup_20261225`, `public.m5_kg_opts_backup_20261225`.

Note sur les 50 autres combos de classes : l'audit global montre que seuls 14 des 40 IDs ciblés existent en base et que les options A–D y sont majoritairement sous forme de libellés de réponse (`"12"`, `"18, 44, 41"`, …) sans lettres `A,B,C,D` — ce format est antérieur à M5 et hors du périmètre des 5 quiz KG ; aucune modification non demandée n'a été appliquée.
