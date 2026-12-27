# Mission 6 — Schémas visuels pour toutes les questions KG (dont Q19/20 Semi-Finale)

## Demande
- Q19/20 de la Semi-Finale KG (« Which shape has no straight sides and no corners? », `bf96ca90-9c91-4d49-b96a-a36bf5c5506b`) : dessiner 4 formes grandes et distinctes (carré, rectangle, triangle, cercle) avec lettres A–D alignées sur les options, une seule bonne réponse = cercle, sans indice par couleur ni taille, répartition des bonnes réponses inchangée.
- Vérifier toutes les questions des 5 quiz KG : toute question sur formes, objets ou quantités doit avoir un schéma clair ; corriger de la même façon.
- Vérifier le rendu avec « View quiz » **et** en live, ordinateur et téléphone ; montrer les questions corrigées ; déployer tout changement de code.

## Résultat
- **100/100 questions KG ont désormais un schéma** (66 en M5 + 34 ajoutées en M6), options et clés inchangées (5 A / 5 B / 5 C / 5 D par quiz ; séquences identiques à M5).
- Répartition des types sur les 100 questions : `shape_choices` 4 · `number_line` 31 · `shape_pattern` 28 · `grid_pattern` 22 · `table` 4 · `tape` 11.
- Les 34 corrections M6 :
  - 4 `shape_choices` (carré A, triangle B, cercle C, rectangle D ; même remplissage `#e7efe9`, même trait `#0a5c36`, même taille) : SF Q19 `bf96ca90` → **C** (cercle) ; TB Q17 `289d6f7d` → **A** ; QF Q20 `6613d265` → **D** ; E Q18 `8dc5d1ac` → **A**.
  - 6 droites numériques « plus grand nombre » avec points A–D ; 15 droites numériques de suites / avant-après / entre ; 5 comptages de points (écriture en chiffres) ; 4 tableaux d'âges Ana/Ben/Cid/Dani (`Name|Age` ou `Prénom|Âge`).
- Code : nouveau kind `shape_choices` dans `src/lib/assessDiagram.ts`, rendu SVG uniforme `A–D` dans `src/components/AssessDiagram.tsx`, rendu vectoriel PDF dans `src/lib/candidatePaperPdf.ts`.
- `tsc --noEmit` 0 erreur · `eslint` 0 erreur (2 warnings préexistants non liés) · `next build --turbopack` compilé · checks GitHub tous verts.

## Déploiement
- PR #435 (`8f4465b`) fusionnée dans `main` → `543f0ce` ; Vercel `FDYC4oUzspWxscxidyXMjG8gaGtu` `success`.
- PR #436–#446 : workflow de preuve visuelle `m6-visual-proof.yml` + `scripts/kg/m6-visual-proof.mjs` (lecture seule sur la prod) ; tous fusionnés et déployés.

## Preuve visuelle (production `evalora-edu.online`)
- Workflow `M6 KG visual proof` run `51889614583` : **succès** (ordinateur 1440px + téléphone 390px).
- Branche `evidence/kg-m6` : 12 captures + `report.json`.
- « View quiz » : 4 formes uniformes + lettres A–D vérifiées sur SF Q19 et TB Q17 (ordinateur et téléphone), tableaux d'âges, droites numériques avec points A–D, comptages de points ; lecture seule confirmée (aucun bouton d'envoi/lancement).
- Live (`/play/M6PROOF1`, session temporaire isolée sur le quiz SF à l'index 18 = Q19, supprimée après capture) : texte de Q19 + 4 formes uniformes (`#e7efe9` / `#0a5c36`, aria `A: square`, `B: triangle`, `C: circle`, `D: rectangle`) rendus sur ordinateur et téléphone ; `/api/live/state` réel, aucun participant ajouté hors preuve, session et participant supprimés (`temp_left=0`).
- Captures locales : `artifacts/m6-evidence/`.

## Base de données et nettoyage
- Backup avant modification : `public.m6_kg_backup_20261225`.
- Fonctions/tables temporaires supprimées : `helpers_left=0`, `temp_tables_left=0`, `guards_on=4`.
- Audit final : `total_q=100, with_diagram=100, valid_opts=100` ; séquences de réponses inchangées vs M5 :
  - E `DBCDACADBCABCADBDACB` · QF `CABDACDACBACBDCBDBAD` · SF `CABCACDBADBDACADBDCB` · F `ADBCDBABCACDBADCBCDA` · TB `DABDCBACBADABDCDACBC`.
