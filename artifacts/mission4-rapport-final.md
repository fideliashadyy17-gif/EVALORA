# Mission 4 — Refonte des 5 quiz Abacus Mental Math Competition KG

## Objectif
Remplacer les 100 questions des 5 épreuves KG (Élimination `3fd7bba2`, Quart de finale `07c8c20e`, Demi-finale `742eed68`, Finale `f33aa14b`, Tie-Breaker `013c0a85`) par des questions auto-suffisantes, avec figures natives `assessDiagramBlock` (aucune image PNG externe), 4 options `A–D` toutes rendues avec `content_doc` (plus de lettre nue), énoncés distincts, réponse unique cohérente avec l'explication et le schéma, alternance EN/FR sur 20 positions.

## Sauvegardes et audit (avant écriture)
- `public.evalora_mission4_backup_20261225` : 3758 questions (+ colonne `qid8`)
- `public.evalora_mission4_opts_backup_20261225` : 11948 options
- `public.evalora_mission4_qq_backup_20261225` : 3781 liens quiz↔question
- `public.evalora_mission4_audit_20261225` : 1300 liens des 50 combos Abacus, colonnes `cls,phase,qid,pos,qtype,lang,prompt,answer,spec,img,explanation,opts,digits,specsig,qtype2` (instantané pré-M4 conservé)

## Écritures appliquées
- **67 questions créées** (39 dans `m4_kg.sql` + 28 dans `m4_kg2.sql`), 66 positions relinkées (1 collision de slot `f33aa14b:15` : la seconde affectation prévaut), chacune avec `prompt_doc` (paragraphe + `assessDiagramBlock` quand un schéma est requis), `explanation_doc`, 4 options `A–D` pourvues de `content_doc`, `is_correct` unique aligné sur la réponse de l'explication, tags `['KG','Abacus Mental Math Competition KG','Français'|'English']`, `class_id=…0100`, `subject_id=…0030`, `curriculum='english'`.
- **4 options nues historiques réparées** : `013c0a85:2` (3/4/5/6*, C=5), `013c0a85:14` (4/5/6/7*, C=7), `013c0a85:18` (carré*/rond/triangle/étoile), `07c8c20e:20` (6/6/9*/6).
- **8 énoncés désambiguïsés** (prompts dupliqués entre épreuves ou au sein d'une même épreuve) : `2bdc7499`, `d847d15d`, `4fd38445`, `c5df364f`, `7c77852b`, `c5281369`, `18eb366a`, `e1421572`, `db224c3e` ; `prompt` et `prompt_doc.content[0].content[0].text` mis à jour ensemble.
- **Correction des libellés d'options** générés en `B–E` (ordinalité 1-based) → `A–D`, puis **correction de `is_correct`** sur les 66 slots (décalage 0-based/1-based) vérifiée contre les explications.
- **Clone exploratoire orphelin supprimé** : `8b778f4b-b346-4bf7-8861-7fb8dce89ff4`.
- **Fonction utilitaire `public.evalora_m4_exec(text)` supprimée** après usage ; triggers `guard_assessment_source_mutation` tous réactivés (`tgenabled='O'`, 4/4).

## Schémas natifs utilisés
`grid_pattern` (`solid`, `core_border`), `shape_pattern` (carrés/points), `number_line` (`ticks`, `points` avec `?`), `tape` (`segments`, `shade`) — tous valides selon `normaliseAssessDiagram` (`src/lib/assessDiagram.ts`) et rendus par `AssessDiagram` via `RichContent.tsx:112`. 76 des 100 questions KG portent un schéma ; les 24 autres sont des questions numériques/textuelles auto-suffisantes.

## Audit final
| Périmètre | Liens | Questions distinctes | Prompts distincts | Options nues | Défauts options | Schémas |
|---|---:|---:|---:|---:|---:|---:|
| 50 combos Abacus | 1300 | 1148 | — | 0 | 0 | 277 |
| 5 quiz KG | 100 | 100 | 100 | 0 | 0 | 76 |

- Alternance EN (position impaire, 0-based) / FR (position paire) : 20/20 sur chacun des 5 quiz KG.
- `7 + 8` banni de KG ; `kind='table'` absent de KG ; `img` partagé = 0.
- 40 Q/R SF (`742eed68`) et Finale (`f33aa14b`) vérifiées une à une : réponse = explication = option marquée, options `A–D` complètes avec `content_doc`.
- 4 triggers `assessment_source_guard` actifs ; 0 orphelin ; aucune modification de code applicatif (mission exclusivement base de données).

## Scripts reproduisibles
- `artifacts/m4_kg.sql` (39 questions + 4 réparations d'options)
- `artifacts/m4_kg2.sql` (28 questions complémentaires)
- `artifacts/m4_corr4.sql` et `artifacts/m4_corr_slots.tsv` (66 corrections `is_correct` par slot)
Les UUID générés par `uuid4()` diffèrent à chaque exécution ; les énoncés, schémas, options et réponses sont identiques à ceux appliqués.

## Les 40 Q/R KG — Demi-finale (`742eed68`) et Finale (`f33aa14b`)
`display_pos` = position affichée (1-based). `*` = bonne réponse.

| Quiz | Q | Énoncé | Options | Réponse |
|---|---:|---|---|---|
| SF | 2 | How many tiles are there in the 2 × 3 grid? | A:5 B:6* C:7 D:8 | 6 (B) |
| SF | 3 | Combien de carreaux y a-t-il dans la grille de 2 rangées ? | A:5 B:6* C:7 D:8 | 6 (B) |
| SF | 4 | How many blue dots can you count? | A:2 B:3* C:4 D:5 | 3 (B) |
| SF | 5 | Combien de points dorés vois-tu ? | A:6 B:7* C:8 D:9 | 7 (B) |
| SF | 6 | Which number does the question mark show on the line from 0 to 10? | A:2 B:3* C:4 D:5 | 3 (B) |
| SF | 7 | Une droite numérotée de 0 à 10 cache un nombre derrière un point d'interrogation. Quel nombre est caché ? | A:3 B:4* C:5 D:6 | 4 (B) |
| SF | 8 | Quel groupe a le plus de carrés ? | A:Groupe A B:Groupe B* C:Ils sont égaux D:Je ne sais pas | Groupe B (B) |
| SF | 9 | La barre montre un total de 9 et une partie de 4. Combien vaut l'autre partie ? | A:4 B:5* C:6 D:3 | 5 (B) |
| SF | 10 | Box B (3 × 2) has more tiles than Box A (2 × 2). How many more tiles does Box B have? | A:1 B:2* C:3 D:4 | 2 (B) |
| SF | 11 | Les carreaux pâles entourent les carreaux verts. Combien de carreaux verts y a-t-il ? | A:3 B:4* C:5 D:6 | 4 (B) |
| SF | 12 | Quel groupe a le plus de points ? | A:Groupe A B:Groupe B* C:Groupe C D:Tous pareils | Groupe B (B) |
| SF | 13 | Combien de points bleus peux-tu compter ? | A:7 B:8 C:9* D:10 | 9 (C) |
| SF | 14 | Three square figures are shown. One figure is different from the others. Which one is it? | A:Figure A B:Figure B* C:Figure C D:They are all the same | Figure B (B) |
| SF | 15 | La boîte B (3 × 3) a plus de carreaux que la boîte A (2 × 2). Combien de carreaux de plus a-t-elle ? | A:3 B:4 C:5* D:6 | 5 (C) |
| SF | 16 | What number comes between 6 and 8? | A:6 B:7* C:8 D:9 | 7 (B) |
| SF | 17 | Regarde la suite de figures. Combien de carrés y a-t-il dans la prochaine figure ? | A:6 B:7 C:8* D:9 | 8 (C) |
| SF | 18 | How do you write the number seven in digits? | A:6 B:8 C:9 D:7* | 7 (D) |
| SF | 19 | Combien de formes y a-t-il au total dans l'image ? | A:7 B:8 C:9* D:10 | 9 (C) |
| SF | 20 | Which shape has exactly 3 straight sides and 3 corners? | A:square B:triangle* C:circle D:star | triangle (B) |
| SF | 21 | Je compte à rebours en partant de 6. Quel nombre dis-je juste après 6 ? | A:4 B:5* C:6 D:7 | 5 (B) |
| Finale | 2 | Count the tiles in this 2 × 4 grid. How many tiles are there? | A:6 B:7 C:8* D:9 | 8 (C) |
| Finale | 3 | Combien de carreaux compte la grille de 3 rangées ? | A:7 B:8 C:9* D:10 | 9 (C) |
| Finale | 4 | The pale tiles form a border around green tiles. How many green tiles are in the middle? | A:7 B:8 C:9* D:10 | 9 (C) |
| Finale | 5 | Trois figures de carrés sont montrées. Une figure est différente des autres. Laquelle ? | A:Figure A B:Figure B* C:Figure C D:Toutes pareilles | Figure B (B) |
| Finale | 6 | A number line from 0 to 10 shows a hidden number with a question mark. Which number is hidden? | A:7 B:8 C:9* D:10 | 9 (C) |
| Finale | 7 | Quel nombre est caché derrière le point d'interrogation sur cette droite numérotée ? | A:5 B:6 C:7* D:8 | 7 (C) |
| Finale | 8 | Combien de carrés y a-t-il en tout dans les deux boîtes ? | A:6 B:7 C:8* D:9 | 8 (C) |
| Finale | 9 | La barre montre un total de 8 et deux parties. Combien manque-t-il dans la partie verte ? | A:4 B:5* C:6 D:7 | 5 (B) |
| Finale | 10 | Look at the pattern of square figures. Which number comes next? | A:7 B:8 C:9* D:10 | 9 (C) |
| Finale | 11 | Quel groupe de carrés en a le moins ? | A:Groupe A* B:Groupe B C:Groupe C D:Ils sont égaux | Groupe A (A) |
| Finale | 12 | Which number is the greatest: 3, 8, 5, or 6? | A:3 B:8* C:5 D:6 | 8 (B) |
| Finale | 13 | Combien de carrés y a-t-il dans la figure suivante de cette suite ? | A:4 B:5* C:6 D:7 | 5 (B) |
| Finale | 14 | Box B has more tiles than Box A here. How many more tiles does Box B have? | A:3 B:4* C:5 D:6 | 4 (B) |
| Finale | 15 | La boîte B (3 × 3) a plus de carreaux que la boîte A (2 × 3). Combien de carreaux de plus la boîte B a-t-elle ? | A:2 B:3* C:4 D:5 | 3 (B) |
| Finale | 16 | Compte de 2 en 2 : 2, 4, 6, ... Quel nombre vient ensuite ? | A:7 B:8* C:9 D:10 | 8 (B) |
| Finale | 17 | Combien de points y a-t-il en tout dans les deux groupes ? | A:5 B:6 C:7* D:8 | 7 (C) |
| Finale | 18 | How do you write the number nine in digits? | A:7 B:8 C:9* D:10 | 9 (C) |
| Finale | 19 | Complète la suite numérique : 9, 7, 5, 3, ... | A:2 B:1* C:4 D:0 | 1 (B) |
| Finale | 20 | Look at the three groups of dots. Which group has the most dots? | A:Group A B:Group B* C:Group C D:They are all the same | Group B (B) |
| Finale | 21 | Un nombre est différent des autres. Lequel : 4, 4, 7, 4 ? | A:4 B:4 C:7* D:4 | 7 (C) |
