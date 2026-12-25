# Mission 1 — Rapport de relecture (Oak International School)

Projet Supabase : `nqxqisjtbfsratgztmch` (ACTIVE_HEALTHY, PostgreSQL 17.11) · branche `arena/fa247366-evalora`.
Sauvegarde intégrale avant modification : `public.evalora_mission1_backup_20261225` (15 856 lignes brutes sur 11 tables, 8,8 Mo, doublons conservés volontairement). Aucune suppression de contenu Oak.

## 1. Synthèse d'intégrité

| Contrôle | Résultat |
|---|---|
| Events Oak recensés | 8 (7 Abacus + 1 modèle « Oak International School Mental Math Competition ») |
| Areas approuvées (round `072b75ec…`) | 16 / 16, 0 manquante, 56 topics |
| `competition_phase_classes` Oak | 92 lignes (50 Abacus + 42 modèle) |
| Questions par quiz Abacus | 20 / 20 / 20 / 20 / 10 (Tie-Breaker 10), positions sans doublon ni trou : **0 écart** |
| `undefined` / `NaN` dans prompts et réponses | **0** sur 132 quizzes audités (2 matches `Nana` / `oranges` = faux positifs regex) |
| Options vides | **0** sur 3 360 options des 50 quizzes Abacus (2 656 `content_doc` + 704 `label` LaTeX rendus par `MathText`) |
| Bonne réponse unique | **840 / 840** questions Abacus (1 réponse correcte chacune) |
| Échappements `\u00e9` littéraux | **0** restant |
| Doublons de position | **0** |
| Doublons de libellé dans un même quiz | **0** (KG 100/100 prompts distincts ; les 34 répétitions inter-phases sont des modèles progressifs à nombres/visuels distincts) |
| FK orphelines | **0** |
| Progressivité KG (moyenne des réponses numériques) | Élim 6,4 (max 10) → QF 11,9 (20) → SF 19,3 (40) → TB 33,1 (70) → Final 44,8 (70) |

### Representations d'options (important pour la relecture)
`question_options.content_doc` a deux formes valides en production :
- `{"type":"doc",…}` (2 656 options) ;
- `NULL` + `label` au format LaTeX `$…$` (704 options, notamment G1/G5). `QuestionRunner` / `ExamCorrige` passent `text={o.label}` à `RichContent` → `MathText`, qui rend le LaTeX. **Aucune option n'est vide** ; il ne faut pas forcer la conversion de ces `label` en `doc`.

## 2. Tableau par classe / phase (92 liaisons `competition_phase_classes`)

Abréviations : `Q` = nombre de questions ; `Code` = code de session live ; `Comp` = rattaché à une `competitions` ; `M` = quiz du modèle « Oak International School Mental Math Competition » (`0a400000…`), `A` = quiz Abacus.

| Classe | Série | Phase | Quiz | Q | Code live | Comp | Type |
|---|---|---|---:|---:|---|---|---|
| KG | Abacus KG | Elimination | `3fd7bba2` | 20 | — | — | A |
| KG | Abacus KG | Quarter-Final | `07c8c20e` | 20 | — | — | A |
| KG | Abacus KG | Semi-Final | `742eed68` | 20 | **KG5F7A** | `0a66d754…701` | A (LIVE recréé) |
| KG | Abacus KG | Final | `f33aa14b` | 20 | **KG9F3C** | `0a66d754…801` | A (LIVE recréé) |
| KG | Abacus KG | Tie-Breaker | `013c0a85` | 20 | — | — | A |
| KG | Modèle | Elimination Round | `…300` | 20 | — | — | M |
| KG | Modèle | Semi-Final | `…400` | 24 | `G339NC` | `…700` | M |
| KG | Modèle | Grand Final | `…500` | 30 | `638GXX` | `…800` | M |
| CI (G1) | Abacus G1 | Elimination | `61e3214e` | 20 | — | — | A |
| CI (G1) | Abacus G1 | Quarter-Final | `020cb4e0` | 20 | — | — | A |
| CI (G1) | Abacus G1 | Semi-Final | `c6417ad1` | 20 | — | — | A |
| CI (G1) | Abacus G1 | Final | `fce05dd0` | 20 | — | — | A |
| CI (G1) | Abacus G1 | Tie-Breaker | `5dc4de25` | 10 | — | — | A |
| CI (G1) | Modèle | Elimination / Semi-Final / Grand Final | `…301 / …401 / …501` | 20 / 24 / 30 | — / `FZDTLP` / `3EHKVB` | — / `…701` / `…801` | M |
| CP (G2) | Abacus G2 | Elimination | `5c676d8e` | 20 | — | `c80fd720` | A |
| CP (G2) | Abacus G2 | Quarter-Final | `dd55979b` | 20 | — | `c80fd720` | A |
| CP (G2) | Abacus G2 | Semi-Final | `efbb6ea4` | 20 | — | `c80fd720` | A |
| CP (G2) | Abacus G2 | Final | `c6071fa6` | 20 | — | `c80fd720` | A |
| CP (G2) | Abacus G2 | Tie-Breaker | `1d895593` | 10 | — | `c80fd720` | A |
| CP (G2) | Modèle | Elimination / Semi-Final / Grand Final | `…302 / …402 / …502` | 20 / 24 / 30 | — / `Q9AL88` / `PS6BBN` | — / `…702` / `…802` | M |
| CE1 (G3) | Abacus G3 | Elimination | `b70d56b7` | 20 | — | `303e86c3` | A |
| CE1 (G3) | Abacus G3 | Quarter-Final | `81acb0c4` | 20 | — | `303e86c3` | A (exam `b3748e69` → 20 Q, vérifié) |
| CE1 (G3) | Abacus G3 | Semi-Final | `f0e46522` | 20 | — | `303e86c3` | A |
| CE1 (G3) | Abacus G3 | Final | `fa6148e9` | 20 | — | `303e86c3` | A |
| CE1 (G3) | Abacus G3 | Tie-Breaker | `8dc1f2f8` | 10 | — | `303e86c3` | A |
| CE1 (G3) | Modèle | Elimination / Semi-Final / Grand Final | `…303 / …403 / …503` | 20 / 24 / 30 | — / `VELKC8` / `A3NNF8` | — / `…703` / `…803` | M |
| CE2 | Modèle | Elimination / Semi-Final / Grand Final | `…304 / …404 / …504` | 20 / 24 / 30 | — / `NH6KQ5` / `LPMVPT` | — / `…704` / `…804` | M |
| CM1 (G5) | Abacus G5 | Elimination | `0a5e…510` | 20 | — | pc `0a5e…810` créée | A |
| CM1 (G5) | Abacus G5 | Quarter-Final | `0a5e…511` | 20 | — | pc `0a5e…811` créée | A |
| CM1 (G5) | Abacus G5 | Semi-Final | `0a5e…512` | 20 | — | pc `0a5e…812` créée | A |
| CM1 (G5) | Abacus G5 | Final | `0a5e…513` | 20 | — | pc `0a5e…813` créée | A |
| CM1 (G5) | Abacus G5 | Tie-Breaker | `0a5e…514` | 10 | — | pc `0a5e…814` créée | A |
| CM1 (G5) | Modèle | Elimination / Semi-Final / Grand Final | `…305 / …405 / …505` | 20 / 24 / 30 | — / `HSDDXV` / `BJQGEH` | — / `…705` / `…805` | M |
| Grade 6 CM2 MYP1 | Modèle | Elimination / Semi-Final / Grand Final | `…306 / …406 / …506` | 20 / 24 / 30 | — / `4BLVCY` / `UXATHY` | — / `…706` / `…806` | M |
| Grade 7 MYP2 | Abacus G7 | Elim / QF / SF / Final / TB | `f5180c71` / `6bf6ae2c` / `a6b20d4c` / `d05eab85` / `ff2db972` | 20/20/20/20/10 | — | `faeea7e0` | A |
| Grade 7 MYP2 | Modèle | Elimination / Semi-Final / Grand Final | `…307 / …407 / …507` | 20 / 24 / 30 | — / `Y2WWW7` / `AFXKSU` | — / `…707` / `…807` | M |
| Grade 8 MYP3 | Modèle | Elimination / Semi-Final / Grand Final | `…308 / …408 / …508` | 20 / 24 / 30 | — / `UQ7MQT` / `2Q8FFY` | — / `…708` / `…808` | M |
| Grade 9 MYP4 | Abacus G9 | Elim / QF / SF / Final / TB | `300e5939` / `c0bf6195` / `facca7a3` / `1e243dbc` / `e32084be` | 20/20/20/20/10 | — | — | A |
| Grade 9 MYP4 | Archivé EN | 5 phases | `fb8feb8d` / `b9eb215d` / `e820010c` / `99f52e5b` / `74df1fc2` | 10 × 5 | — | oui | A (event archived) |
| Grade 9 MYP4 | Archivé FR | 5 phases | `eba306d1` / `9de17ce3` / `baca2b67` / `47e8d4a8` / `91c3c6d3` | 10 × 5 | — | oui | A (event archived) |
| Grade 9 MYP4 | Modèle | Elimination / Semi-Final / Grand Final | `…309 / …409 / …509` | 20 / 24 / 30 | — / `5YNZZU` / `Q8WYMA` | — / `…709` / `…809` | M |
| Grade 10 MYP5 | Abacus G10 | Elim / QF / SF / Final / TB | `fd8540b7` / `3f0a5f0e` / `7ed22a34` / `c761d454` / `6c79a0b8` | 20/20/20/20/10 | — | `7e4d2f55` | A |
| Grade 10 MYP5 | Modèle | Elimination / Semi-Final / Grand Final | `…310 / …410 / …510` | 20 / 24 / 30 | — / `9D9EJX` / `5V8WHT` | — / `…710` / `…810` | M |
| Grade 11 | Modèle | Elimination / Semi-Final / Grand Final | `…311 / …411 / …511` | 20 / 24 / 30 | — / `UL6KV4` / `MK9MBG` | — / `…711` / `…811` | M |
| Grade 12 | Modèle | Elimination / Semi-Final / Grand Final | `…312 / …412 / …512` | 20 / 24 / 30 | — / `KBSZLT` / `HENTX2` | — / `…712` / `…812` | M |
| Grade 13 | Modèle | Elimination / Semi-Final / Grand Final | `…313 / …413 / …513` | 20 / 24 / 30 | — / `L6LRVE` / `PV49GH` | — / `…713` / `…813` | M |

> Note : les quizzes modèle `0a400000…3xx/4xx/5xx` sont des banques génériques partagées par toutes les classes ; ils sont intacts et hors du périmètre des corrections Abacus.

## 3. Corrections appliquées (journal)

1. `undefined` éliminés : `1557190c` → Omar (C) ; `41c9722e` → Ana (A), libellé cohérent avec l'énoncé `Ana is 9 years old, Ben is 5 years old, Cid is 7 years old. Who is the oldest?` (QF KG, pos 20) + tag `French` retiré.
2. 6 options « They are all equal » → « Ils sont égaux » normalisées en `doc` (`64e61e90`, `666551e0`, `3543c4a3`, `eb2c5605`, `bde48652`, `a82fd298`).
3. `64e61e90` (KG Élim) : Rouge / Vert / Ils sont égaux / Bleu, bonne réponse **Bleu (D)** ; libellé de la barre « Total 7 » (au lieu de « Totale 7 »).
4. `7c77852b` : 3×3=9 ; `025cf6f1` : 4×5=20 ; `abc0f9f9`, `715c8deb`, `a7b246c6` : libellés et tags langue vérifiés.
5. KG Final pos 12 (ex-« Which one is NOT a fruit… » / « a carrot ») → `Which number is the greatest: 24, 42, 28, or 22?`, options `24 / 42 / 28 / 22`, bonne réponse **B = 42**, diagramme表格 retiré, explication corrigée.
6. Tags langue dédupliqués et complétés : `3fd7bba2` pos 6,7 `English`, pos 9,11 `Français` ; `07c8c20e` pos 2 `English` ; `07c8c20e` pos 3 converti en question FR distincte « Combien de carreaux compte la grille ? » (élimine le doublon avec pos 13).
7. G5 : 5 `competition_phase_classes` (`0a5e…810–814`) créées reliant phases `…710–750`, classe `0a400000…105`, quizzes `…510–514`, exams `…610–614` (20/20/20/20/10 Q, draft).
8. KG SF/Final : 2 `competitions` (`0a66d754…701`, `…801`), 2 `quiz_sessions` (`KG5F7A`, `KG9F3C`, `lobby`/`waiting`, `require_approval`/`qualification_required`), mise à jour des 2 pc `4c637d75…` / `ce2bcd0c…`, publication des quizzes `742eed68` (30 s/Q) et `f33aa14b` (35 s/Q).
9. Normalisation globale `content_doc` array→objet `doc`, échappements `\u00e9`/`\u00e0`→caractères UTF-8, 0 restant.

## 4. Questions / réponses pour relecture (KG — 5 phases, 100 questions)

Numérotation 1..20 = ordre d'affichage (`dense_rank` sur `position`). `=` indique la bonne réponse unique.

### KG — Elimination (`3fd7bba2`, 20 Q, FR/EN alternés)
1. How many squares are there in the grid? = **9** · 2. Combien de carreaux y a-t-il dans la grille ? = **10** · 3. How many tiles are there in the grid? = **8** · 4. Combien de carrés peux-tu compter ? = **7** · 5. How many gold dots can you count? = **5** · 6. How many squares do you see? = **3** · 7. A number line shows a hidden number with a question mark. Which number is hidden? = **6** · 8. Qui a le plus de billes ? = **Tom** · 9. Combien de points dorés vois-tu ? = **4** · 10. Deux parties sont jointes sur une barre. Combien en tout ? = **7** (barre « Total ? ») · 11. Le tableau montre le nombre d'étoiles de chaque groupe. Quel groupe en a le plus ? = **Bleu** · 12. Le tableau montre le nombre de jetons de chaque groupe. Quel groupe en a le moins ? = **Groupe B** · 13. The table shows the length of three ropes. Which rope is the longest? = **Rope 2** · 14. Combien de points dorés peux-tu compter ? = **8** · 15. What number comes just after 7? = **8** · 16. Lequel de ces objets est le cube ? = **le cube** · 17. Which shape has exactly 3 straight sides? = **triangle** · 18. Je compte à rebours en partant de 8. Quel nombre dis-je juste après 8 dans le décompte ? = **7** · 19. What number comes between 3 and 5? = **4** · 20. Quel nombre vient immédiatement avant 5 ? = **4**.

### KG — Quarter-Final (`07c8c20e`, 20 Q)
1. How many tiles are there in the grid? = **20** (grille 5×4, « Count the tiles », A) · 2. Combien de carreaux compte la grille ? = **20** (grille 4×5, « Compte les carreaux », C) · 3. The pale tiles form a border around the green tiles. How many green tiles are there? = **9** · 4. Regarde la suite de figures. Quel nombre vient ensuite ? = **11** · 5. Look at the pattern of figures. Which number comes next? = **10** · 6. Une droite numérotée cache un nombre derrière un point d'interrogation. Quel nombre est caché ? = **8** · 7. A number line shows a hidden number with a question mark. Which number is hidden? = **13** · 8. La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ? = **5** (barre « Total 15 ») · 9. Which number does the question mark show? = **8** · 10. Le tableau montre le nombre de livres de chaque groupe. Quel groupe en a le plus ? = **Classe 2** · 11. The table shows how many blocks each group has. How many blocks are there altogether? = **20** · 12. Combien de carreaux y a-t-il dans la grille ? = **12** · 13. Box B has more tiles than Box A. How many more tiles does Box B have? = **7** · 14. Les carreaux pâles forment un bord autour des carreaux verts. Combien y a-t-il de carreaux verts ? = **4** · 15. How do you write the number eighteen in digits? = **18** · 16. Complète la suite numérique : 2, 4, 6, 8, … = **10** · 17. Keep counting: 11, 12, 13, 14, … What number comes next? = **15** · 18. Combien font 7 + 8 ? = **15** · 19. Ana is 9 years old, Ben is 5 years old, Cid is 7 years old. Who is the oldest? = **Ana** · 20. Un nombre est différent des autres. Lequel : 6, 6, 9, 6 ? = **9**.

### KG — Semi-Final (`742eed68`, 20 Q, LIVE `KG5F7A`)
1. How many tiles are there in the grid? = **40** (8×5) · 2. Combien de carreaux y a-t-il dans la grille ? = **36** (6×6) · 3. How many gold dots can you count? = **12** · 4. Regarde la suite de figures. Quel nombre vient ensuite ? = **25** · 5. A number line shows a hidden number with a question mark. Which number is hidden? = **25** · 6. Une droite numérotée cache un nombre derrière un point d'interrogation. Quel nombre est caché ? = **32** · 7. The table shows the length of three ropes. Which rope is the longest? = **Rope B** · 8. La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ? = **9** (« Total 30 ») · 9. Box B has more tiles than Box A. How many more tiles does Box B have? = **16** (36−20) · 10. Le tableau montre le nombre d'œufs de chaque groupe. Quel groupe en a le moins ? = **Panier 2** · 11. The table shows how many stickers each child has. Who has the most stickers? = **Mia** · 12. Combien de points dorés vois-tu ? = **9** · 13. Three figures are shown. One figure is different from the others. Which one is it? = **Figure C** · 14. La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ? = **5** · 15. What number comes between 17 and 19? = **18** · 16. Combien fait 30 − 12 ? = **18** · 17. How do you write the number twenty-seven in digits? = **27** · 18. Range ces nombres du plus petit au plus grand : 14, 7, 21, 3. Lequel d'abord ? = **3** · 19. Which shape has exactly 4 straight sides? = **square** · 20. Je compte à rebours en partant de 15. Quel nombre dis-je juste après 15 dans le décompte ? = **14**.

### KG — Final (`f33aa14b`, 20 Q, LIVE `KG9F3C`)
1. How many tiles are there in the grid? = **70** (10×7) · 2. Combien de carreaux y a-t-il dans la grille ? = **63** (9×7) · 3. The pale tiles form a border around the green tiles. How many green tiles are there? = **49** · 4. Trois figures sont montrées. Une figure est différente des autres. Laquelle ? = **Figure 3** · 5. A number line shows a hidden number with a question mark. Which number is hidden? = **43** · 6. Une droite numérotée cache un nombre derrière un point d'interrogation. Quel nombre est caché ? = **56** · 7. The table shows how many flags each group has. How many flags are there altogether? = **57** (24+18+15) · 8. La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ? = **13** (« Total 45 ») · 9. Look at the pattern of figures. Which number comes next? = **50** · 10. Le tableau montre le nombre de drapeaux de chaque groupe. Quel groupe en a le plus ? = **Équipe B** · 11. Which number is the greatest: 24, 42, 28, or 22? = **42** (ex-question fruit corrigée) · 12. Quelle forme manque à la fin de la suite : carré, rond, carré, rond, carré, … ? = **rond** · 13. Box B has more tiles than Box A. How many more tiles does Box B have? = **22** (64−42) · 14. La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ? = **7** (56−49) · 15. Keep counting: 61, 63, 65, 67, … What number comes next? = **69** · 16. Combien fait 38 + 29 ? = **67** · 17. How do you write the number thirty in digits? = **30** · 18. Complète la suite numérique : 10, 20, 30, 40, … = **50** · 19. Sara is 26 years old, Omar is 41 years old, Lina is 33 years old. Who is the biggest? = **Omar** · 20. Un nombre est différent des autres. Lequel : 17, 17, 29, 17 ? = **29**.

### KG — Tie-Breaker (`013c0a85`, 20 Q)
1. A number line shows a hidden number with a question mark. Which number is hidden? = **37** · 2. Une droite numérotée cache un nombre derrière un point d'interrogation. Quel nombre est caché ? = **61** · 3. Box B has more tiles than Box A. How many more tiles does Box B have? = **24** · 4. La barre montre le total et deux parties. Combien manque-t-il dans la partie verte ? = **17** (« Total 60 ») · 5. Look at the pattern of figures. Which number comes next? = **36** · 6. Combien de carreaux y a-t-il dans la grille ? = **56** · 7. Sam had 6 stickers. He gave some to Mia and has 4 left. How many stickers did Sam give? = **2** · 8. Regarde la suite de figures. Quel nombre vient ensuite ? = **35** · 9. The table shows how many marbles each group has. How many marbles are there altogether? = **70** · 10. Combien de formes y a-t-il au total ? = **17** · 11. Three figures are shown. One figure is different from the others. Which one is it? = **Figure B** · 12. Le tableau montre le nombre de billes de chaque groupe. Quel groupe en a le moins ? = **Sac 3** · 13. The pale tiles form a border around the green tiles. How many green tiles are there? = **36** · 14. La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus la boîte B a-t-elle ? = **13** · 15. What number comes between 48 and 50? = **49** · 16. Combien fait 64 − 27 ? = **37** · 17. How do you write the number thirty in digits? = **30** · 18. Range ces nombres du plus petit au plus grand : 43, 17, 58, 9. Lequel d'abord ? = **9** · 19. Which shape has no straight sides and no corners? = **circle** · 20. Je compte à rebours en partant de 34. Quel nombre dis-je juste après 34 dans le décompte ? = **33**.

## 5. Questions / réponses des flux révisés (G10 Élim + G9 Élim)

### Grade 10 — Elimination (`fd8540b7`, 20 Q, flux EN/FR parallèle dédoublonné/réindexé)
1. An arithmetic sequence starts 7, 11, 15, 19, … What is the 10th term? = **43** · 2. Quel est le résultat de $(-3)^2-4\times(-2)$ ? = **17** · 3. A quantity grows by 20 units each year from a start of 100. What is its value after 5 years? = **200** · 4. Comment s'écrit l'intervalle des nombres $x$ tels que $-2<x\le5$ ? = **$]-2\,;5]$** · 5. A bag holds 4 red and 6 blue balls. One ball is drawn at random. What is the probability that it is red? = **$\frac{2}{5}$** · 6. Que vaut $|-7|+|3|$ ? = **10** · 7. A geometric sequence starts 3, 6, 12, 24, … What is its common ratio? = **2** · 8. Quel nombre est le plus petit : $-3{,}5$, $-3$, $0$, $2{,}1$ ? = **$-3{,}5$** · 9. A candle is 30 cm tall and burns down by 2 cm every hour. How tall is the candle after 6 hours? = **18 cm** · 10. Dans un triangle ABC, M appartient à $[AB]$ et N à $[AC]$, et $(MN)$ est parallèle à $(BC)$. Quelle égalité donne le théorème de Thalès ? = **$\frac{AM}{AB}=\frac{AN}{AC}$** · 11. The probability that it rains tomorrow is 0.35. What is the probability that it does not rain? = **0.65** · 12. Quelles sont les solutions de $|x|=4$ ? = **$x=4$ ou $x=-4$** · 13. A geometric sequence has first term 5 and common ratio 3. What is its 4th term? = **135** · 14. Quel intervalle représente l'ensemble des nombres $x$ tels que $x<3$ ou $x\ge7$ ? = **$]-\infty\,;3[\,\cup\,;[7\,;+\infty[$** · 15. In an arithmetic sequence, $u_2 = 9$ and $u_5 = 21$. What is $u_8$? = **33** · 16. A population of 200 bacteria doubles every hour. How many are there after 4 hours? = **3 200** · 17. Quelle est l'écriture scientifique de $0{,}000\,42$ ? = **$4{,}2\times10^{-4}$** · 18. Two fair coins are tossed. What is the probability of getting two heads? = **$\frac{1}{4}$** · 19. Quelle est la distance entre les nombres $-5$ et $9$ ? = **14** · 20. A sequence is defined by $u_1=2$ and $u_{n+1}=3u_n-1$. What is $u_3$? = **14**.

> Vérification manuelle G10 : `fd8540b7`, `c761d454` (Final), `7ed22a34` (Semi-Final) et `300e5939` (G9 Élim) contiennent chacun exactement **20 `quiz_questions` / 20 positions distinctes 0..19** ; les « 39/40 lignes doublées » observées précédemment provenaient d'une jointure avec `question_options` (4 options par question), pas de doublons de `quiz_questions`. Aucune réindexation destructive n'a donc été nécessaire.

## 6. Export complet des 840 questions / réponses

Pour relecture exhaustive des 50 quizzes Abacus (840 questions, 3 360 options), requête `execute_query` sur `nqxqisjtbfsratgztmch` :

```sql
select qz.title, qq.position+1 as ordre, q.prompt,
       coalesce(nullif(o.content_doc->'content'->0->'content'->0->>'text',''), o.label) as reponse
from quiz_questions qq
join quizzes qz on qz.id=qq.quiz_id
join questions q on q.id=qq.question_id
join question_options o on o.question_id=q.id and o.is_correct
where qq.quiz_id in (
  select distinct p.quiz_id from competition_events e
  join competition_event_phases ep on ep.event_id=e.id
  join competition_phase_classes p on p.phase_id=ep.id
  where e.organization_id='0a400000-0000-4000-8000-000000000001'
    and e.id<>'0a400000-0000-4000-8000-000000000200'
)
order by qz.title, qq.position;
```

## 7. Points à valider par l'équipe pédagogique

- KG Élim Q13 « Rope 2 » : nom de corde générique (Rope A/B/C attendu ?) — à confirmer.
- KG QF Q1/Q2 : deux grilles 5×4 et 4×5 donnant toutes deux 20, avec énoncés FR/EN distincts (« How many tiles… » / « Combien de carreaux compte la grille ? ») — volontaire pour tester la lecture du visuel ; à valider.
- KG Final Q19 « Who is the biggest? » pour des âges (26/41/33) : formulé « biggest » au lieu de « oldest » — compréhensible mais à harmoniser.
- Langue des tags (audit final `SELECT`) : **20/20 questions taggées dans chacune des 5 phases KG**, sans doublon ni ambiguïté — Élim 9 EN / 11 FR (dont pos 7 `English`, pos 10 et 12 `Français`), QF / TB / SF / Final 10 EN / 10 FR (dont QF pos 3 `English`, question FR distincte en pos 2). Libellés de ruban : `Total ?`, `Total 15`, `Total 30`, `Total 45`, `Total 60` ; **`Totale ` = 0** dans prompts, explications, `config`, `prompt_doc`, `explanation_doc` et options.
- Examens écrits KG survivants (`60 min / 20 Q`, `live_quiz:false`, codes `KGELIM-9A89C5`, `KGQFIN-3E5C2E`, `KGTIEB-B6FA51`) : conservés tels quels, sans suppression.

## 8. Test live quiz de bout en bout (données réelles, participants supprimés)
Deux parcours complets ont été exécutés sur les sessions recréées (`KG5F7A` Semi-Final et `KG9F3C` Final) via SQL transactionnel sur `nqxqisjtbfsratgztmch` :
1. Admission de participants de test (`status='admitted'`) + `competition_registrations` liées à la compétition `0a66d754…701` / `…801`.
2. Soumission de réponses `{"option_id": …}` sur les questions réelles (10 réponses / 7 correctes / scores 5 000 et 2 000 / classement 1-2 sur `KG5F7A` ; 4 réponses / 2 correctes / score 2 000 sur `KG9F3C`), déclenchant le trigger `trg_live_answer_usage` → `question_usage`.
3. Nettoyage complet : `question_usage` (avant suppression des participants, à cause du FK `ON DELETE SET NULL` entrant en collision avec l'index unique `uq_qusage_identity`), `competition_registrations`, `participant_answers`, `session_participants`.
4. Contrôle final : `0` participant, `0` réponse, `0` inscription, `0` usage live sur les deux sessions ; `KG5F7A` et `KG9F3C` restent `lobby/waiting`.

> Limite : le trajet HTTP/temps réel (`/play/[code]`, `/api/live/*`, Realtime) n'a pas pu être piloté depuis le sandbox (pas d'egress TLS vers le domaine Supabase / la production) ; il reste à ouvrir par un hôte authentifié sur `evalora-edu.online`.
