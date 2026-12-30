# Mission M12 — Réécriture des questions ANGLAISES Abacus Mental Math / Oak International School

**Date d'exécution :** 2026-12-24 (UTC) · **Branche :** `arena/54cd6e69-evalora` · **Supabase :** `nqxqisjtbfsratgztmch`

## 1. Périmètre et résultats globaux

- **15 papiers actifs** (3 classes × 5 phases), reconstruits le 2026-12-09 16:43:52 par `scripts/abacus-rebuild/` (`md5('evalora:abacus:rebuild:paper:' || cpc.id) = quiz_id`) et reliés à la fois à un quiz et à un examen.
- **140 positions anglaises réelles** (et non 150) : 10 EN/phase pour 12 phases + 5 EN/départage pour Grade 7 et Grade 10 (20 liens au départage Grade 9 = 10 EN). Les positions `quiz_questions.position` sont **0-indexées** : EN = positions paires `0,2,…,18` (ou `0,2,…,8`), FR = positions impaires `1,3,…,19` (ou `1,3,…,9`), alternance stricte conservée.
- **Écart documenté** : `competition_event_phases.max_questions=10` pour le départage Grade 7 (`a2621257…`) alors que le papier reconstruit contient 10 questions (5 EN + 5 FR) ; la demande nominale de 150 questions (10 × 5 × 3) correspond à 140 positions anglaises réelles dans les papiers en production.
- **98 diagrammes natifs `assessDiagramBlock`** (≥ 4 par phase ; minimum 4, maximum 9), rendus en SVG fluide `w-full min-w-[320px]` avec `viewBox 0 0 640 …`, lisibles sur mobile : 14 Venn, 42 tableaux, 9 bandes/tapes, 10 graphes de suite, 7 boîtes à moustaches, 5 tiges-feuilles, 4 droites numériques, 3 histogrammes, 3 courbes cumulées, 1 grille.
- **140/140 questions anglaises** : 4 options distinctes, 1 seule bonne réponse, distracteurs crédibles, clé répartie A/B/C/D dans chaque phase (2–3 réponses par lettre sur 10 ; 1–2 sur 5), explication avec calcul détaillé, `language='en'`, `type='single_choice'`, `review_status='approved'`, `points=1`.
- **140/140 temps anglais** : `quiz_questions.time_limit_seconds` entre **60 et 120 s** (selon difficulté), alors que les réglages globaux `quizzes.settings.time_per_question_seconds` (30 / 45 / 180 s) et les 60 surcharges de temps françaises sont **inchangés**. Le moteur (`src/lib/live.ts:115`, `questionDurationSeconds`) privilégie bien la surcharge par ligne `quiz_questions.time_limit_seconds`.
- **Vérification indépendante** : `python3 scripts/m12/check.py` → `items=140 diagrams=98 errors=0` (résolution numérique/symbolique de chaque `verify`, contrôle des équations des explications, équilibre `$`/`{}`, commandes KaTeX, clé A/B/C/D, unicité des énoncés, schémas).
- **Données de test supprimées** : session `E2E-LIVE-ZQ7K2S` (lobby, 0 participant, 0 réponse) supprimée ; `exam_attempts=0` sur les 15 quiz.

## 2. Preuve d'intégrité du français

| Contrôle | Résultat |
|---|---|
| Sauvegarde complète avant modification | `public.evalora_m12_backup_20261227` : 15 quiz, 280 liens, 258 questions, 1 032 options |
| Empreinte FR avant migration (calculée sur 560 lignes de liens/options FR + champs question/lien/option) | `048a9fbc8734dfb8125f49b7f2229d88` |
| Empreinte FR après migration (même formule MD5) | `048a9fbc8734dfb8125f49b7f2229d88` (**identique**) |
| Table de pointage | `public.evalora_m12_checksum_20261227` : `before_md5=0a703ce76ecb0915ec467a2d74f7551d`, `after_md5=048a9fbc8734dfb8125f49b7f2229d88` |
| Comparaison champ par champ contre la sauvegarde (140 liens FR : `prompt`, `prompt_doc`, `explanation`, `explanation_doc`, `points`, `config`, `language`, `quiz_questions.points`, `time_limit_seconds`, `assessment`, `question_id`) | **0 différence** |
| Comparaison des 560 options FR (`content_doc`, `is_correct`, `position`) | **0 différence** |
| Surcharges de temps FR conservées | **60/60** inchangées |
| Liens EN remplacés | **140/140** (nouveaux `question_id`, aucun partage inter-langues) |

Une garde-fou SQL dans le lot vérifiait l'empreinte FR avant toute écriture et n'autorisait que les positions paires ; les 140 mises à jour `quiz_questions` portaient exclusivement sur `question_id` et `time_limit_seconds` des positions paires.

## 3. Lot unique / GitHub

- Migration : `scripts/m12/20261227120000_m12_abacus_en_rewrite.sql` (un seul bloc `DO $evalora_m12_en$`, 140 objets JSON, exécuté en une seule transaction via le connecteur Supabase).
- Générateur et contrôles : `scripts/m12/{common,g7,g9,g10,check,build_sql,report}.py`.
- Commits sur la branche : `a0f18be`, `fe8dfeb`, `d85f9ee` (arbre vérifié, aucun fichier du dépôt perdu ; index initial restauré).

## 4. Détail par classe et par phase

### Grade 7 (IB MYP 2)

#### Élimination — `f5180c71-a494-0c9d-5ad3-1e7729340ad1`

- **Thèmes :** Ratio, proportion and rate (7); Sets, Venn diagrams and notation (3)
- **Diagrammes : 6/10** — 2 × bande / tape, 2 × diagramme de Venn, 2 × tableau
- **Clé :** `CADBBDACDB` · **Temps EN :** 60–72 s (tous 60–120 s) · **Difficulté :** easy (6), medium (4)

1. **[C] A library has fiction and non-fiction books in the ratio $3:5$, with 64 books in total. How many fiction books are there?**
   - A. 20
   - B. 32
   - C. 24 ✅
   - D. 40
   - *Explication :* The total number of parts is $3+5=8$. One part is $64\div8=8$ books, so fiction is $3	imes8=24$ books (and non-fiction $5	imes8=40$).
   - *Diagramme :* `tape` — Fiction and non-fiction books

2. **[A] Seven identical notebooks cost 2 100 F. At the same unit price, what do four notebooks cost?**
   - A. 1 200 F ✅
   - B. 1 000 F
   - C. 1 400 F
   - D. 1 500 F
   - *Explication :* One notebook costs $2100\div7=300$ F. Four notebooks therefore cost $4	imes300=1200$ F.

3. **[D] In a year group of 36 pupils, 20 join the choir, 14 join the band and 8 join both. How many pupils join neither group?**
   - A. 8
   - B. 12
   - C. 14
   - D. 10 ✅
   - *Explication :* The diagram gives $12$ choir-only, $8$ in both and $6$ band-only pupils, so $12+8+6=26$ join at least one group. Hence $36-26=10$ join neither.
   - *Diagramme :* `venn2` — Choir and band

4. **[B] Let $A=\{3,6,9,12\}$ and $B=\{4,8,12,16\}$. What is $A\cap B$?**
   - A. $\{4,8\}$
   - B. $\{12\}$ ✅
   - C. $\{3,6,9\}$
   - D. $\{3,4,6,8,9,12,16\}$
   - *Explication :* The intersection $A\cap B$ contains only the elements in both sets. The only number appearing in $A$ and in $B$ is $12$, so $A\cap B=\{12\}$.

5. **[B] A cyclist covers 18 km in 45 minutes at a steady speed. What is the speed in km/h?**
   - A. 18 km/h
   - B. 24 km/h ✅
   - C. 20 km/h
   - D. 36 km/h
   - *Explication :* 45 minutes is $\frac{3}{4}$ of an hour, so the speed is $18\div\frac{3}{4}=18\times\frac{4}{3}=24$ km/h.
   - *Diagramme :* `table` — Distance and time at constant speed

6. **[D] Write the ratio $18:24:30$ in its simplest form.**
   - A. $2:3:4$
   - B. $3:5:6$
   - C. $9:12:15$
   - D. $3:4:5$ ✅
   - *Explication :* The greatest common divisor of $18$, $24$ and $30$ is $6$. Dividing each part by $6$ gives $3:4:5$.

7. **[A] Two positive numbers are in the ratio $4:7$ and their difference is 18. What is the larger number?**
   - A. 42 ✅
   - B. 24
   - C. 36
   - D. 48
   - *Explication :* Write the numbers as $4k$ and $7k$. Their difference is $3k=18$, so $k=6$ and the larger number is $7	imes6=42$.
   - *Diagramme :* `tape` — Two numbers in the ratio 4 : 7

8. **[C] In a survey of 40 pupils, $|A|=21$, $|B|=16$ and $|A\cap B|=7$, where $A$ and $B$ are two clubs. How many pupils belong to $A\setminus B$ (club $A$ only)?**
   - A. 7
   - B. 9
   - C. 14 ✅
   - D. 21
   - *Explication :* The $21$ pupils in $A$ include the $7$ who are also in $B$. Removing the overlap gives $|A\setminus B|=21-7=14$ pupils in $A$ only.
   - *Diagramme :* `venn2` — Clubs A and B

9. **[D] A printer produces 120 pages in 4 minutes. At the same rate, how many pages does it produce in 15 minutes?**
   - A. 360
   - B. 420
   - C. 480
   - D. 450 ✅
   - *Explication :* The rate is $120\div4=30$ pages per minute. In 15 minutes the printer produces $30\times15=450$ pages.

10. **[B] A recipe for 4 servings needs 300 g of flour and 2 eggs. How many grams of flour are needed for 10 servings?**
   - A. 600 g
   - B. 750 g ✅
   - C. 700 g
   - D. 800 g
   - *Explication :* One serving needs $300\div4=75$ g of flour. For 10 servings that is $10\times75=750$ g; the number of eggs scales in the same ratio ($5$ eggs).
   - *Diagramme :* `table` — Scaling the recipe

#### Quart de finale — `6bf6ae2c-86d6-b348-517a-1add7e3feccf`

- **Thèmes :** Ratio, proportion and rate (8); Sets, Venn diagrams and notation (2)
- **Diagrammes : 7/10** — 3 × tableau, 2 × diagramme de Venn, 2 × bande / tape
- **Clé :** `CADBBDACDB` · **Temps EN :** 72–90 s (tous 60–120 s) · **Difficulté :** medium (6), hard (4)

1. **[C] Three shops sell the same pen: shop A sells 5 for 1 250 F, shop B sells 8 for 1 840 F and shop C sells 3 for 780 F. Which shop has the lowest price per pen?**
   - A. Shop A, 250 F per pen
   - B. Shop C, 260 F per pen
   - C. Shop B, 230 F per pen ✅
   - D. Shop A and shop B tie
   - *Explication :* Compare unit prices: A is $1250\div5=250$ F, B is $1840\div8=230$ F and C is $780\div3=260$ F. The smallest unit price is B at $230$ F.
   - *Diagramme :* `table` — Price comparisons

2. **[A] An amount of 280 F is shared in the ratio $3:4:7$. What is the largest share?**
   - A. 140 F ✅
   - B. 60 F
   - C. 80 F
   - D. 120 F
   - *Explication :* There are $3+4+7=14$ parts, each worth $280\div14=20$ F. The largest share is $7\times20=140$ F.

3. **[D] In a club of 48 members, 28 play tennis, 20 swim and 10 do both. How many members take part in at least one of the two activities?**
   - A. 28
   - B. 34
   - C. 46
   - D. 38 ✅
   - *Explication :* By inclusion–exclusion, $|T\cup S|=|T|+|S|-|T\cap S|=28+20-10=38$. Equivalently, $18+10+10=38$ in the diagram.
   - *Diagramme :* `venn2` — Tennis and swimming

4. **[B] Six taps fill a tank in 20 minutes. How many minutes would eight identical taps take to fill the same tank?**
   - A. 12 minutes
   - B. 15 minutes ✅
   - C. 18 minutes
   - D. 24 minutes
   - *Explication :* The tank needs $6\times20=120$ tap-minutes of work. With 8 taps the time is $120\div8=15$ minutes.
   - *Diagramme :* `tape` — Tap-minutes needed

5. **[B] A jacket rises in price from 1 200 F to 1 380 F. What is the percentage increase?**
   - A. 12 %
   - B. 15 % ✅
   - C. 18 %
   - D. 20 %
   - *Explication :* The increase is $1380-1200=180$ F. As a fraction of the original price, $180\div1200=0.15=15\%$.

6. **[D] On a map, 1 cm represents 2.5 km. Two towns are 7.2 cm apart on the map. What is the real distance between them?**
   - A. 15 km
   - B. 17.5 km
   - C. 20 km
   - D. 18 km ✅
   - *Explication :* Multiply the map distance by the scale: $7.2\times2.5=18$ km.
   - *Diagramme :* `table` — Map scale

7. **[A] For two sets $A$ and $B$ inside a universal set of 60 pupils, $|A|=34$, $|B|=27$ and $|A\cup B|=45$. Find $|A\cap B|$.**
   - A. 16 ✅
   - B. 11
   - C. 17
   - D. 19
   - *Explication :* Using $|A\cup B|=|A|+|B|-|A\cap B|$, we get $|A\cap B|=34+27-45=16$. The diagram checks this: $18+16+11=45$ and $45+15=60$.
   - *Diagramme :* `venn2` — Sets A and B

8. **[C] A train travels 135 km in 1 hour 30 minutes at a constant speed. How far does it travel in 2 hours 40 minutes?**
   - A. 210 km
   - B. 225 km
   - C. 240 km ✅
   - D. 270 km
   - *Explication :* 1 h 30 min is $1.5$ h, so the speed is $135\div1.5=90$ km/h. In 2 h 40 min ($2\frac{2}{3}$ h) it covers $90\times\frac{8}{3}=240$ km.

9. **[D] Two positive numbers are in the ratio $5:8$ and their difference is 21. What is the sum of the two numbers?**
   - A. 42
   - B. 77
   - C. 104
   - D. 91 ✅
   - *Explication :* Let the numbers be $5k$ and $8k$. Then $3k=21$, so $k=7$. Their sum is $5k+8k=13k=13\times7=91$.
   - *Diagramme :* `tape` — Numbers in the ratio 5 : 8

10. **[B] A bottle-filling machine makes 45 bottles in 3 minutes of work, then stops for 2 minutes. It repeats this cycle. How many bottles does it fill in 14 minutes from a fresh start?**
   - A. 135 bottles
   - B. 150 bottles ✅
   - C. 180 bottles
   - D. 225 bottles
   - *Explication :* Working intervals are 0–3, 5–8 and 10–13 min (three full blocks of $45$ bottles) plus 1 minute of the next block, which makes $45\div3=15$ bottles. Total $=45+45+45+15=150$.
   - *Diagramme :* `table` — Production timeline

#### Demi-finale — `a6b20d4c-0d84-8a26-7002-3d8dda59e85d`

- **Thèmes :** Integers and algebraic expressions (5); Sets, Venn diagrams and notation (2); Ratio, proportion and rate (3)
- **Diagrammes : 6/10** — 1 × droite numérique, 2 × diagramme de Venn, 1 × bande / tape, 2 × tableau
- **Clé :** `CADBBDACDB` · **Temps EN :** 90–100 s (tous 60–120 s) · **Difficulté :** hard (10)

1. **[C] Evaluate $-4\times(3-8)+(-18)\div3$.**
   - A. -14
   - B. 26
   - C. 14 ✅
   - D. -26
   - *Explication :* First the bracket: $3-8=-5$. Then $-4\times(-5)=20$ and $(-18)\div3=-6$, so $20+(-6)=14$.

2. **[A] A submarine is at $-45$ m. It rises 18 m, dives 27 m and then rises 11 m. At what depth is it now?**
   - A. $-43$ m ✅
   - B. $-27$ m
   - C. $-39$ m
   - D. $-54$ m
   - *Explication :* Track the signed changes: $-45+18=-27$, then $-27-27=-54$, then $-54+11=-43$ m.
   - *Diagramme :* `number_line` — Submarine depth changes (metres)

3. **[D] In a class of 42 pupils, 26 belong to club $A$, 19 belong to club $B$ and 7 belong to neither. Find $|A\cap B|$.**
   - A. 7
   - B. 12
   - C. 16
   - D. 10 ✅
   - *Explication :* The union has $42-7=35$ pupils. Since $|A\cup B|=|A|+|B|-|A\cap B|$, we get $|A\cap B|=26+19-35=10$.
   - *Diagramme :* `venn2` — Clubs A and B

4. **[B] Simplify $3(2x-5)-2(x-4)$.**
   - A. $4x-23$
   - B. $4x-7$ ✅
   - C. $8x-7$
   - D. $4x+7$
   - *Explication :* Expand both brackets: $6x-15-2x+8$. Combine like terms: $(6x-2x)+(-15+8)=4x-7$.

5. **[B] The length and width of a rectangle are in the ratio $5:3$ and its perimeter is 64 cm. What is its area?**
   - A. 180 cm²
   - B. 240 cm² ✅
   - C. 216 cm²
   - D. 320 cm²
   - *Explication :* Let the sides be $5k$ and $3k$. Then $2(5k+3k)=16k=64$, so $k=4$. The sides are 20 cm and 12 cm, giving area $20\times12=240$ cm².
   - *Diagramme :* `tape` — Rectangle sides

6. **[D] Solve the equation $4x+7=3(x-2)+1$.**
   - A. $-6$
   - B. 6
   - C. 12
   - D. $-12$ ✅
   - *Explication :* Expand the right side: $3x-6+1=3x-5$. Then $4x+7=3x-5$ gives $x=-12$ after subtracting $3x$ and $7$.

7. **[A] A car uses 6 L of petrol per 100 km. It drives 250 km and then a further 150 km at the same rate. How many litres does it use altogether?**
   - A. 24 L ✅
   - B. 18 L
   - C. 21 L
   - D. 30 L
   - *Explication :* The total distance is $250+150=400$ km, which is 4 groups of 100 km. Fuel used $=4\times6=24$ L.
   - *Diagramme :* `table` — Fuel at 6 L per 100 km

8. **[C] A group of 50 pupils is split into sets $P$ and $Q$: 17 are in $P$ only, 8 are in both, 15 are in $Q$ only and the rest are in neither. One pupil is chosen at random. What is $P(P\cup Q)$?**
   - A. $\frac{3}{5}$
   - B. $\frac{17}{25}$
   - C. $\frac{4}{5}$ ✅
   - D. $\frac{9}{10}$
   - *Explication :* The union contains $17+8+15=40$ pupils out of 50, so $P(P\cup Q)=\frac{40}{50}=\frac{4}{5}$.
   - *Diagramme :* `venn2` — Sets P and Q

9. **[D] Evaluate $(-2)^4-(-3)^3+(-1)^9$.**
   - A. -12
   - B. 40
   - C. 44
   - D. 42 ✅
   - *Explication :* $(-2)^4=16$, $(-3)^3=-27$ and $(-1)^9=-1$, so $16-(-27)+(-1)=16+27-1=42$.

10. **[B] Three numbers are in the ratio $2:3:5$ and their sum is 90. What is twice the middle number?**
   - A. 36
   - B. 54 ✅
   - C. 45
   - D. 60
   - *Explication :* The $2+3+5=10$ parts give $90\div10=9$ per part. The middle number is $3\times9=27$, so twice it is $54$.
   - *Diagramme :* `table` — Three shares

#### Finale — `d05eab85-a841-c6a7-dc30-855015a19498`

- **Thèmes :** Integers and algebraic expressions (5); Ratio, proportion and rate (3); Sets, Venn diagrams and notation (2)
- **Diagrammes : 6/10** — 2 × bande / tape, 2 × diagramme de Venn, 1 × droite numérique, 1 × tableau
- **Clé :** `CADBBDACDB` · **Temps EN :** 100–120 s (tous 60–120 s) · **Difficulté :** competition (10)

1. **[C] Simplify $2(x-3)^2-(x-2)(x+2)$.**
   - A. $x^2-12x+14$
   - B. $x^2-6x+22$
   - C. $x^2-12x+22$ ✅
   - D. $3x^2-12x+22$
   - *Explication :* $2(x^2-6x+9)-(x^2-4)=2x^2-12x+18-x^2+4=x^2-12x+22$.

2. **[A] Red and blue counters are in the ratio $3:5$, and blue and green counters in the ratio $2:7$. If there are 51 counters in total, how many are green?**
   - A. 35 ✅
   - B. 10
   - C. 6
   - D. 30
   - *Explication :* Make the blue parts match: $3:5$ equals $6:10$ and $2:7$ equals $10:35$, so red:blue:green is $6:10:35$. There are $51$ parts in total and $51$ counters, so each part is 1 counter and green $=35$.
   - *Diagramme :* `tape` — Combined ratio 6 : 10 : 35

3. **[D] At a school of 120 pupils, 65 study French, 55 study Spanish and 40 study both. How many pupils study exactly one of the two languages?**
   - A. 25
   - B. 80
   - C. 45
   - D. 40 ✅
   - *Explication :* French only is $65-40=25$ and Spanish only is $55-40=15$, so exactly one language is $25+15=40$ pupils.
   - *Diagramme :* `venn2` — French and Spanish

4. **[B] The sum of three consecutive odd integers is $-21$. What is the largest of the three?**
   - A. $-11$
   - B. $-5$ ✅
   - C. $-9$
   - D. $-3$
   - *Explication :* Let them be $n$, $n+2$ and $n+4$. Then $3n+6=-21$, so $3n=-27$ and $n=-9$. The integers are $-9,-7,-5$ and the largest is $-5$.

5. **[B] On a number line, $P=-14$ and $Q=22$. Point $R$ is the midpoint of $P$ and $Q$, and point $S$ is 9 units to the left of $R$. What is the coordinate of $S$?**
   - A. $-13$
   - B. $-5$ ✅
   - C. 4
   - D. 5
   - *Explication :* The midpoint is $R=\frac{-14+22}{2}=4$. Moving 9 units left gives $S=4-9=-5$.
   - *Diagramme :* `number_line` — Points P, Q, R and S

6. **[D] Cyclist A rides 42 km in 1 h 45 min; cyclist B rides 35 km in 1 h 24 min. Who has the greater average speed and by how much?**
   - A. Cyclist A by 1 km/h
   - B. Cyclist A by 3 km/h
   - C. Cyclist B by 3 km/h
   - D. Cyclist B by 1 km/h ✅
   - *Explication :* A's speed is $42\div1.75=24$ km/h. B's speed is $35\div1.4=25$ km/h. So B is faster by $25-24=1$ km/h.
   - *Diagramme :* `table` — Cyclists' times and distances

7. **[A] Solve $\frac{3x-1}{2}-\frac{x-2}{3}=6$.**
   - A. $5$ ✅
   - B. $3$
   - C. $4$
   - D. $7$
   - *Explication :* Multiply by 6: $3(3x-1)-2(x-2)=36$, so $9x-3-2x+4=36$ and $7x+1=36$. Hence $7x=35$ and $x=5$.

8. **[C] For sets $A$ and $B$ with $|\xi|=70$, $|A|=38$, $|B|=31$ and $|A\cap B|=14$, find $|A'\cap B|$.**
   - A. 14
   - B. 24
   - C. 17 ✅
   - D. 31
   - *Explication :* $A'\cap B$ is the part of $B$ outside $A$: $|B|-|A\cap B|=31-14=17$ pupils.
   - *Diagramme :* `venn2` — Sets A and B

9. **[D] A grocer mixes coffee worth 1 800 F/kg with coffee worth 3 000 F/kg in the ratio $2:3$. What is the value of 1 kg of the mixture?**
   - A. 2 400 F
   - B. 2 280 F
   - C. 2 700 F
   - D. 2 520 F ✅
   - *Explication :* Two kg of the first and three kg of the second cost $2\times1800+3\times3000=3600+9000=12\,600$ F for 5 kg, so 1 kg is worth $12\,600\div5=2520$ F.
   - *Diagramme :* `tape` — Coffee blend (2 : 3)

10. **[B] Evaluate $-2^3+(-2)^4-(-3)^2$.**
   - A. $-25$
   - B. $-1$ ✅
   - C. $1$
   - D. $17$
   - *Explication :* Note that $-2^3=-(2^3)=-8$, while $(-2)^4=16$ and $(-3)^2=9$. Thus $-8+16-9=-1$.

#### Départage — `ff2db972-dab0-21f9-dbc8-3f0c312553ac`

- **Thèmes :** Sets, Venn diagrams and notation (2); Ratio, proportion and rate (2); Integers and algebraic expressions (1)
- **Diagrammes : 4/5** — 2 × diagramme de Venn, 1 × bande / tape, 1 × tableau
- **Clé :** `ACBDC` · **Temps EN :** 105–120 s (tous 60–120 s) · **Difficulté :** competition (5)

1. **[A] Of 60 pupils, 35 join the maths club, 28 join the coding club and 12 join both. How many pupils join exactly one club?**
   - A. 39 ✅
   - B. 27
   - C. 51
   - D. 23
   - *Explication :* Maths only is $35-12=23$ and coding only is $28-12=16$, so exactly one club has $23+16=39$ pupils. The 12 in both and the 9 in neither account for the remaining 21 of the 60 pupils.
   - *Diagramme :* `venn2` — Maths club and coding club

2. **[C] Two numbers are in the ratio $5:3$ and their sum is 64. If 12 is transferred from the larger number to the smaller, what is the new ratio smaller : larger?**
   - A. $7:13$
   - B. $5:8$
   - C. $13:7$ ✅
   - D. $3:2$
   - *Explication :* The numbers are $40$ and $24$ (5 and 3 parts of $64\div8=8$). After the transfer they are $52$ and $28$; dividing by 4 gives $13:7$ for smaller : larger.
   - *Diagramme :* `tape` — Before and after the transfer

3. **[B] A bus travels 60 km in 50 minutes, stops for 10 minutes, then travels 45 km in 45 minutes. What is its average speed in km/h for the whole journey including the stop?**
   - A. 54 km/h
   - B. 60 km/h ✅
   - C. 66 km/h
   - D. 70 km/h
   - *Explication :* Total distance is $60+45=105$ km and total time is $50+10+45=105$ minutes $=1.75$ h. Average speed $=105\div1.75=60$ km/h.
   - *Diagramme :* `table` — Journey sections

4. **[D] If $a=-3$ and $b=2$, what is the value of $2a^2-3ab-b^2$?**
   - A. 20
   - B. 28
   - C. 44
   - D. 32 ✅
   - *Explication :* Substitute the values: $2(-3)^2-3(-3)(2)-(2)^2=2	imes9+18-4=18+18-4=32$. Mind the signs: $(-3)^2=9$ and $-3ab=-3	imes(-6)=+18$.

5. **[C] In a group of 50 pupils, $|A|=32$, $|B|=25$ and $|A\cup B|=48$. What is the probability that a randomly chosen pupil belongs to $A\cap B$?**
   - A. $\frac{9}{25}$
   - B. $\frac{1}{2}$
   - C. $\frac{9}{50}$ ✅
   - D. $\frac{23}{50}$
   - *Explication :* By inclusion–exclusion, $|A\cap B|=|A|+|B|-|A\cup B|=32+25-48=9$. Hence the probability is $rac{9}{50}$.
   - *Diagramme :* `venn2` — Sets A and B

---

### Grade 9 (IB MYP 4)

#### Élimination — `300e5939-44bb-a474-a99e-cce1e94499cc`

- **Thèmes :** Statistics and data interpretation (10)
- **Diagrammes : 7/10** — 3 × tableau, 1 × diagramme tige-feuille, 1 × histogramme, 1 × boîte à moustaches, 1 × courbe de fréquence cumulée
- **Clé :** `CADBBDACDB` · **Temps EN :** 60–78 s (tous 60–120 s) · **Difficulté :** easy (5), medium (5)

1. **[C] Find the mean of the data set $6,8,8,10,12,16$.**
   - A. 9
   - B. 11
   - C. 10 ✅
   - D. 12
   - *Explication :* The sum is $6+8+8+10+12+16=60$ and there are 6 values, so the mean is $60\div6=10$.
   - *Diagramme :* `table` — Six data values

2. **[A] A stem-and-leaf diagram shows the ages of 9 pupils (key: $2\mid3$ means 23 years). Stems $1,2,3$ have leaves $2\,5\,8$, $0\,3\,3\,7$ and $1\,4$ respectively. What is the median age?**
   - A. 23 ✅
   - B. 20
   - C. 27
   - D. 31
   - *Explication :* In order the ages are $12,15,18,20,23,23,27,31,34$. With 9 values the median is the 5th, which is 23.
   - *Diagramme :* `stem_leaf` — Ages of 9 pupils

3. **[D] The histogram shows the times (in minutes) of 40 runners: 0–10 has 6 runners, 10–20 has 14, 20–30 has 12 and 30–40 has 8. How many runners took at least 20 minutes?**
   - A. 12
   - B. 14
   - C. 26
   - D. 20 ✅
   - *Explication :* At least 20 minutes means the intervals 20–30 and 30–40: $12+8=20$ runners (and $6+14+12+8=40$ in total).
   - *Diagramme :* `histogram` — Finishing times of 40 runners

4. **[B] The mean of 5 numbers is 18. When a sixth number is added, the mean of all 6 numbers becomes 20. What is the sixth number?**
   - A. 24
   - B. 30 ✅
   - C. 26
   - D. 36
   - *Explication :* The first five sum to $5\times18=90$ and all six sum to $6\times20=120$. The new number is $120-90=30$.

5. **[B] A box plot summarises exam marks with minimum 4, $Q_1=11$, median 16, $Q_3=22$ and maximum 35. What is the interquartile range?**
   - A. 8
   - B. 11 ✅
   - C. 13
   - D. 31
   - *Explication :* The interquartile range is $Q_3-Q_1=22-11=11$ marks. The range would be $35-4=31$, a different measure.
   - *Diagramme :* `box_plot` — Exam marks summary

6. **[D] In a survey, scores from 1 to 5 have frequencies 3, 7, 10, 6 and 4 respectively. What is the modal score?**
   - A. 2
   - B. 5
   - C. 6
   - D. 3 ✅
   - *Explication :* The highest frequency in the table is 10, and it belongs to score 3. So the mode is 3; the frequency 6 for score 4 is smaller and is therefore not the mode.
   - *Diagramme :* `table` — Score frequencies

7. **[A] Find the range of the data set $14,9,21,17,12,25$.**
   - A. 16 ✅
   - B. 11
   - C. 13
   - D. 21
   - *Explication :* The smallest value is 9 and the largest is 25, so the range is $25-9=16$.

8. **[C] A cumulative frequency curve for 40 observations passes through $(10,4)$, $(20,13)$, $(30,25)$, $(40,36)$ and $(50,40)$. How many observations are greater than 30?**
   - A. 12
   - B. 25
   - C. 15 ✅
   - D. 36
   - *Explication :* By reading the curve at 30, 25 observations are at most 30. Therefore $40-25=15$ observations are greater than 30.
   - *Diagramme :* `cumulative_curve` — Cumulative frequency of 40 observations

9. **[D] A class has 12 girls with mean score 15 and 18 boys with mean score 20. What is the mean score of the whole class?**
   - A. 17
   - B. 17.5
   - C. 19
   - D. 18 ✅
   - *Explication :* Total marks $=12\times15+18\times20=180+360=540$ for $12+18=30$ pupils, giving mean $540\div30=18$.
   - *Diagramme :* `table` — Two groups

10. **[B] The data set $5,7,7,8,9,10,60$ contains an extreme value. Which statistic is most affected if the 60 is removed?**
   - A. The mode
   - B. The range ✅
   - C. The median
   - D. The mean
   - *Explication :* Removing 60 changes the range from $60-5=55$ to $10-5=5$, a drop of 50. The mean falls by about 7.5 and the median from 8 to 7.5, so the range changes most.

#### Quart de finale — `facca7a3-5728-8bcc-ce6d-8068d303af7c`

- **Thèmes :** Statistics and data interpretation (10)
- **Diagrammes : 8/10** — 2 × diagramme tige-feuille, 2 × boîte à moustaches, 1 × histogramme, 2 × tableau, 1 × courbe de fréquence cumulée
- **Clé :** `CADBBDACDB` · **Temps EN :** 78–95 s (tous 60–120 s) · **Difficulté :** medium (7), hard (3)

1. **[C] Back-to-back stem-and-leaf diagrams compare completion times (key: $2\mid3=23$ s). Class A has leaves $8\,5$ at stem 1, $4\,1$ at stem 2 and $2$ at stem 3. Class B has leaves $2\,6\,9$ at stem 1, $0\,3\,8$ at stem 2 and $1\,5$ at stem 3. What is the median time for Class B?**
   - A. 20 s
   - B. 23 s
   - C. 21.5 s ✅
   - D. 28 s
   - *Explication :* Class B's times in order are $12,16,19,20,23,28,31,35$. The median of 8 values is the mean of the 4th and 5th: $(20+23)\div2=21.5$ s.
   - *Diagramme :* `stem_leaf` — Completion times (seconds)

2. **[A] Two box plots on the same axis have summaries A: $10,14,18,22,30$ and B: $8,16,20,24,28$ (min, $Q_1$, median, $Q_3$, max). How do their interquartile ranges compare?**
   - A. They are equal, both 8 ✅
   - B. A is larger by 2
   - C. B is larger by 2
   - D. A is larger by 4
   - *Explication :* For A, $IQR=22-14=8$; for B, $IQR=24-16=8$. The two interquartile ranges are equal even though their medians differ.
   - *Diagramme :* `box_plot` — Comparing two distributions

3. **[D] A histogram of 40 response times has equal intervals 0–10, 10–20, 20–30 and 30–40 minutes with frequencies 8, 12, 15 and 5. What percentage of responses lie between 10 and 30 minutes?**
   - A. 27 %
   - B. 62.5 %
   - C. 75 %
   - D. 67.5 % ✅
   - *Explication :* Between 10 and 30 minutes there are $12+15=27$ responses out of 40, so the percentage is $\frac{27}{40}\times100=67.5\%$.
   - *Diagramme :* `histogram` — Response times of 40 pupils

4. **[B] A two-way table surveys 50 students: 28 play a sport and 30 play an instrument, with 15 doing both. How many students do neither activity?**
   - A. 5
   - B. 7 ✅
   - C. 12
   - D. 15
   - *Explication :* By inclusion–exclusion, $28+30-15=43$ do at least one activity, so $50-43=7$ do neither.
   - *Diagramme :* `table` — Activities (50 students)

5. **[B] A group of 10 pupils has mean 12 and another group of 15 pupils has mean 20. What is the mean of all 25 pupils?**
   - A. 16
   - B. 16.8 ✅
   - C. 17.5
   - D. 18
   - *Explication :* The combined total is $10\times12+15\times20=120+300=420$, so the mean is $420\div25=16.8$.

6. **[D] A cumulative frequency curve joins the points $(0,0)$, $(20,8)$, $(40,24)$, $(60,38)$ and $(80,40)$ for 40 measurements. Estimate the median by linear interpolation on the curve.**
   - A. 30
   - B. 40
   - C. 32
   - D. 35 ✅
   - *Explication :* The median is the 20th value. Between $(20,8)$ and $(40,24)$ the gradient is $16/20$, so $x=20+(20-8)\times\frac{20}{16}=20+15=35$.
   - *Diagramme :* `cumulative_curve` — Cumulative frequency of 40 measurements

7. **[A] Two tests both have mean 50. Test A has standard deviation 3 and test B has standard deviation 12. Which test has more spread-out marks, and why?**
   - A. Test B, because its standard deviation is larger ✅
   - B. Test A, because its standard deviation is smaller
   - C. Both have the same spread because the means are equal
   - D. The standard deviation cannot describe spread
   - *Explication :* Standard deviation measures the average distance of the marks from the mean. Since $12>3$, test B has the larger standard deviation and therefore the more spread-out marks around the mean of 50.

8. **[C] For a box plot with $Q_1=25$, $Q_3=42$ and maximum 60, what is the upper fence used to test for outliers by the $1.5\times IQR$ rule?**
   - A. 55.5
   - B. 60
   - C. 67.5 ✅
   - D. 75
   - *Explication :* The interquartile range is $42-25=17$, so the upper fence is $Q_3+1.5\times IQR=42+25.5=67.5$. Since $60<67.5$, the maximum is not an outlier.
   - *Diagramme :* `box_plot` — Box plot with outlier fence

9. **[D] A student surveys 200 members of the robotics club to find the school's favourite subject; 140 of them choose Mathematics. What is the main statistical flaw?**
   - A. The sample size is too small to compute a percentage
   - B. The survey must always have exactly 100 participants
   - C. A percentage cannot be found from a club survey
   - D. The sample is not representative of the whole school ✅
   - *Explication :* Members of a robotics club are likely to prefer Mathematics more than the wider school, so the sample is biased and the result cannot be generalised to all students.
   - *Diagramme :* `table` — Survey breakdown

10. **[B] Eight ordered data values are $22,25,27,31,33,38,40,44$. Using the lower and upper halves, what is the interquartile range?**
   - A. 11
   - B. 13 ✅
   - C. 15
   - D. 22
   - *Explication :* The lower half $22,25,27,31$ has median $Q_1=(25+27)\div2=26$; the upper half $33,38,40,44$ has median $Q_3=(38+40)\div2=39$. Hence $IQR=39-26=13$.
   - *Diagramme :* `stem_leaf` — Ordered data

#### Demi-finale — `1e243dbc-f261-9fbb-4fd1-8b8a45604a70`

- **Thèmes :** Surds and laws of indices (8); Statistics and data interpretation (2)
- **Diagrammes : 6/10** — 3 × tableau, 1 × droite numérique, 1 × boîte à moustaches, 1 × graphe de suite
- **Clé :** `CADBBDACDB` · **Temps EN :** 80–95 s (tous 60–120 s) · **Difficulté :** hard (9), medium (1)

1. **[C] Write $\sqrt{72}$ in the form $a\sqrt{b}$ where $b$ is square-free.**
   - A. $8\sqrt{2}$
   - B. $6\sqrt{3}$
   - C. $6\sqrt{2}$ ✅
   - D. $12\sqrt{2}$
   - *Explication :* $72=36\times2$, and $\sqrt{36}=6$, so $\sqrt{72}=\sqrt{36}\times\sqrt{2}=6\sqrt{2}$.

2. **[A] Simplify $\frac{2^7\times2^3}{2^5}$.**
   - A. $32$ ✅
   - B. $16$
   - C. $64$
   - D. $128$
   - *Explication :* Using the index laws, $2^{7+3-5}=2^5=32$.
   - *Diagramme :* `table` — Powers of 2

3. **[D] The five values $4,6,8,10,12$ have mean 8. What is their population variance?**
   - A. 4
   - B. 6
   - C. 16
   - D. 8 ✅
   - *Explication :* The squared deviations from 8 are $16,4,0,4,16$, summing to 40. Dividing by 5 gives variance $\frac{40}{5}=8$ (and standard deviation $\sqrt8=2\sqrt2$).
   - *Diagramme :* `table` — Deviations from the mean 8

4. **[B] Rationalise the denominator of $\frac{5}{\sqrt{3}}$.**
   - A. $\frac{\sqrt{15}}{3}$
   - B. $\frac{5\sqrt{3}}{3}$ ✅
   - C. $\frac{5\sqrt{3}}{9}$
   - D. $\frac{3\sqrt{5}}{5}$
   - *Explication :* Multiply numerator and denominator by $\sqrt3$: $\frac{5\sqrt3}{\sqrt3\times\sqrt3}=\frac{5\sqrt3}{3}$.

5. **[B] Between which two consecutive integers does $\sqrt{55}$ lie?**
   - A. 6 and 7
   - B. 7 and 8 ✅
   - C. 8 and 9
   - D. 5 and 6
   - *Explication :* Since $7^2=49<55<64=8^2$, we have $7<\sqrt{55}<8$.
   - *Diagramme :* `number_line` — Locating sqrt(55)

6. **[D] Evaluate $27^{\frac{2}{3}}$.**
   - A. $6$
   - B. $18$
   - C. $27$
   - D. $9$ ✅
   - *Explication :* Since $27=3^3$, we get $27^{2/3}=(3^3)^{2/3}=3^{3\times2/3}=3^2=9$.
   - *Diagramme :* `table` — Powers of 3

7. **[A] A box plot has five-number summary $5,9,14,20,26$. What is its interquartile range?**
   - A. 11 ✅
   - B. 9
   - C. 14
   - D. 21
   - *Explication :* $Q_1=9$ and $Q_3=20$, so $IQR=20-9=11$.
   - *Diagramme :* `box_plot` — Five-number summary

8. **[C] Simplify $\sqrt{50}+\sqrt{18}-2\sqrt{8}$.**
   - A. $2\sqrt{2}$
   - B. $6\sqrt{2}$
   - C. $4\sqrt{2}$ ✅
   - D. $10\sqrt{2}$
   - *Explication :* Write each surd in terms of $\sqrt2$: $5\sqrt2+3\sqrt2-2(2\sqrt2)=5\sqrt2+3\sqrt2-4\sqrt2=4\sqrt2$.

9. **[D] If $3^x=81$, what is the value of $x^2$?**
   - A. $9$
   - B. $12$
   - C. $25$
   - D. $16$ ✅
   - *Explication :* Since $81=3^4$, we have $x=4$, so $x^2=16$.
   - *Diagramme :* `term_graph` — Powers of 3

10. **[B] Simplify $\frac{6}{\sqrt{2}}+\sqrt{18}$.**
   - A. $3\sqrt{2}$
   - B. $6\sqrt{2}$ ✅
   - C. $9\sqrt{2}$
   - D. $6\sqrt{3}$
   - *Explication :* Rationalising gives $\frac{6\sqrt2}{2}=3\sqrt2$, and $\sqrt{18}=3\sqrt2$. Their sum is $3\sqrt2+3\sqrt2=6\sqrt2$.

#### Finale — `c0bf6195-c08d-e029-5d2b-d52d9527cf64`

- **Thèmes :** Surds and laws of indices (8); Statistics and data interpretation (2)
- **Diagrammes : 4/10** — 2 × tableau, 1 × droite numérique, 1 × boîte à moustaches
- **Clé :** `CADBBDACDB` · **Temps EN :** 100–120 s (tous 60–120 s) · **Difficulté :** competition (10)

1. **[C] Rationalise the denominator and simplify $\frac{3+\sqrt{2}}{3-\sqrt{2}}$.**
   - A. $\frac{9+6\sqrt{2}}{7}$
   - B. $\frac{11+3\sqrt{2}}{7}$
   - C. $\frac{11+6\sqrt{2}}{7}$ ✅
   - D. $\frac{11+6\sqrt{2}}{5}$
   - *Explication :* Multiply top and bottom by $3+\sqrt2$: the denominator is $9-2=7$ and the numerator is $(3+\sqrt2)^2=9+6\sqrt2+2=11+6\sqrt2$.

2. **[A] Simplify $\sqrt{98}-\sqrt{32}+\frac{1}{\sqrt{2}}$.**
   - A. $\frac{7\sqrt{2}}{2}$ ✅
   - B. $\frac{5\sqrt{2}}{2}$
   - C. $4\sqrt{2}$
   - D. $\frac{9\sqrt{2}}{2}$
   - *Explication :* $\sqrt{98}=7\sqrt2$, $\sqrt{32}=4\sqrt2$ and $\frac{1}{\sqrt2}=\frac{\sqrt2}{2}$. Hence $7\sqrt2-4\sqrt2+\frac{\sqrt2}{2}=3\sqrt2+\frac{\sqrt2}{2}=\frac{7\sqrt2}{2}$.

3. **[D] The mean of 30 measurements is 12. One measurement, 18, is discovered to be wrong and replaced by 3. What is the corrected mean?**
   - A. 11
   - B. 12
   - C. 11.8
   - D. 11.5 ✅
   - *Explication :* The original total is $30\times12=360$. Replacing 18 by 3 changes the total by $-15$ to $345$, so the new mean is $345\div30=11.5$.
   - *Diagramme :* `table` — Correction to one value

4. **[B] If $2^{x+1}+2^x=48$, what is the value of $x$?**
   - A. $3$
   - B. $4$ ✅
   - C. $5$
   - D. $6$
   - *Explication :* Factorise: $2^x(2+1)=48$, so $3\times2^x=48$ and $2^x=16=2^4$. Therefore $x=4$.

5. **[B] Which of $\sqrt{80}$, $3\sqrt{7}$ and $8$ has the greatest value?**
   - A. $3\sqrt{7}$
   - B. $\sqrt{80}$ ✅
   - C. $8$
   - D. $3\sqrt{7}$ and $8$ tie
   - *Explication :* Write them all as square roots: $\sqrt{80}$, $3\sqrt7=\sqrt{9\times7}=\sqrt{63}$ and $4\sqrt4=8=\sqrt{64}$. Since $80>64>63$, $\sqrt{80}$ is greatest.
   - *Diagramme :* `number_line` — Comparing surds

6. **[D] Evaluate $\left(\frac{9}{16}\right)^{-\frac{3}{2}}$.**
   - A. $\frac{27}{64}$
   - B. $\frac{16}{9}$
   - C. $\frac{8}{27}$
   - D. $\frac{64}{27}$ ✅
   - *Explication :* A negative index inverts the fraction: $\left(\frac{16}{9}\right)^{3/2}=\left(\sqrt{\frac{16}{9}}\right)^3=\left(\frac{4}{3}\right)^3=\frac{64}{27}$.

7. **[A] A box plot has $Q_1=8$, $Q_3=18$ and maximum 30. By the $1.5\times IQR$ rule, is 30 an outlier?**
   - A. No, because the upper fence is 33 ✅
   - B. Yes, because the upper fence is 23
   - C. Yes, because the upper fence is 28
   - D. No, because the upper fence is 30
   - *Explication :* $IQR=18-8=10$, so the upper fence is $18+1.5\times10=33$. Since $30<33$, the maximum is not an outlier.
   - *Diagramme :* `box_plot` — Checking the upper fence

8. **[C] Solve $\sqrt{x+7}=x-5$.**
   - A. $2$
   - B. $7$
   - C. $9$ ✅
   - D. $11$
   - *Explication :* Since the right side must be non-negative, $x\ge5$. Squaring gives $x+7=(x-5)^2=x^2-10x+25$, so $x^2-11x+18=0=(x-2)(x-9)$. Only $x=9$ satisfies $x\ge5$ ($x=2$ is extraneous). Check: $\sqrt{16}=4=9-5$.

9. **[D] Using the repeating pattern of powers of 3, what is the units digit of $3^{2015}$?**
   - A. $3$
   - B. $9$
   - C. $1$
   - D. $7$ ✅
   - *Explication :* Powers of 3 end in $3,9,7,1,3,9,7,1,\ldots$, repeating every 4. Since $47=4\times11+3$, the 47th power has the same units digit as $3^3=27$, namely 7.
   - *Diagramme :* `table` — Units digits of powers of 3

10. **[B] Rationalise the denominator of $\frac{4}{\sqrt{5}-\sqrt{3}}$.**
   - A. $2\sqrt{5}-2\sqrt{3}$
   - B. $2\sqrt{5}+2\sqrt{3}$ ✅
   - C. $4\sqrt{5}+4\sqrt{3}$
   - D. $\sqrt{5}+\sqrt{3}$
   - *Explication :* Multiply by the conjugate $\sqrt5+\sqrt3$: the denominator is $5-3=2$, so $\frac{4(\sqrt5+\sqrt3)}{2}=2\sqrt5+2\sqrt3$.

#### Départage — `e32084be-f242-08bc-b729-5d6add8b332c`

- **Thèmes :** Statistics and data interpretation (10)
- **Diagrammes : 9/10** — 2 × diagramme tige-feuille, 1 × histogramme, 2 × boîte à moustaches, 1 × courbe de fréquence cumulée, 3 × tableau
- **Clé :** `CADBBDACDB` · **Temps EN :** 95–115 s (tous 60–120 s) · **Difficulté :** competition (10)

1. **[C] A stem-and-leaf diagram (key: $4\mid1=41$) has stem 3 with leaves $2,7,9$, stem 4 with leaves $1,4,4,8$ and stem 5 with leaves $0,3$. What is the median of these 9 values?**
   - A. 41
   - B. 43
   - C. 44 ✅
   - D. 48
   - *Explication :* The values in order are $32,37,39,41,44,44,48,50,53$. With 9 values the median is the 5th, which is 44.
   - *Diagramme :* `stem_leaf` — Nine data values

2. **[A] A histogram of 30 times has frequencies 4, 9, 11 and 6 over the intervals 0–10, 10–20, 20–30 and 30–40. What fraction of the data are below 30?**
   - A. $\frac{4}{5}$ ✅
   - B. $\frac{11}{30}$
   - C. $\frac{3}{5}$
   - D. $\frac{13}{30}$
   - *Explication :* Below 30 means the first three intervals: $4+9+11=24$ out of 30. In lowest terms $\frac{24}{30}=\frac{4}{5}$.
   - *Diagramme :* `histogram` — Times of 30 trials

3. **[D] Class X has box-plot summary $5,12,17,23,35$ and class Y has $8,14,17,20,27$ (min, $Q_1$, median, $Q_3$, max). Which class has the larger range, and by how much?**
   - A. Class Y by 8
   - B. Class X by 5
   - C. They have the same range
   - D. Class X by 11 ✅
   - *Explication :* Range of X is $35-5=30$ and range of Y is $27-8=19$, so the range of X is larger by $30-19=11$.
   - *Diagramme :* `box_plot` — Comparing ranges

4. **[B] The mean of 8 numbers is 25. When one number is removed, the mean of the remaining 7 numbers is 24. What number was removed?**
   - A. 25
   - B. 32 ✅
   - C. 24
   - D. 30
   - *Explication :* The original total is $8\times25=200$ and the remaining total is $7\times24=168$. The removed number is $200-168=32$.

5. **[B] A cumulative frequency curve for 40 values joins $(10,5)$, $(20,15)$, $(30,25)$, $(40,35)$ and $(50,40)$. Estimate the 75th percentile (the 30th value).**
   - A. 30
   - B. 35 ✅
   - C. 40
   - D. 37.5
   - *Explication :* The 30th cumulative value lies on the straight segment from $(30,25)$ to $(40,35)$. Each unit of cumulative frequency adds 1 unit of $x$, so $x=30+(30-25)=35$.
   - *Diagramme :* `cumulative_curve` — Cumulative frequency of 40 values

6. **[D] Back-to-back stem-and-leaf diagrams compare two groups' times (key: $3\mid4=34$ s). Group A has leaves $9,5$ at stem 2, $4,1$ at stem 3 and $2$ at stem 4. Group B has leaves $1,3,8$ at stem 2, $0,6$ at stem 3 and $1,5$ at stem 4. Which statement about the medians is true?**
   - A. Group B's median is 1 s larger than Group A's
   - B. The medians are equal
   - C. Group A's median is 4.5 s larger than Group B's
   - D. Group A's median is 1 s larger than Group B's ✅
   - *Explication :* Group A in order is $25,29,31,34,42$, so its median is 31 s. Group B in order is $21,23,28,30,36,41,45$, so its median is the 4th value, 30 s. Hence Group A's median exceeds Group B's by $31-30=1$ s.
   - *Diagramme :* `stem_leaf` — Back-to-back times (seconds)

7. **[A] In a survey of 60 students, 34 study Art, 27 study Music and 11 study both. Given that a student does not study Art, what is the probability that they study Music?**
   - A. $\\frac{8}{13}$ ✅
   - B. $\\frac{16}{27}$
   - C. $\\frac{4}{15}$
   - D. $\\frac{11}{26}$
   - *Explication :* Students not studying Art number $60-34=26$. Of these, the Music students are the $27-11=16$ who study Music but not Art, so the conditional probability is $\frac{16}{26}=\frac{8}{13}$.
   - *Diagramme :* `table` — Art and Music (60 students)

8. **[C] A box plot has $Q_1=18$, median 25, $Q_3=34$ and minimum 2. Using the $1.5\times IQR$ rule, is the minimum an outlier?**
   - A. Yes, because the lower fence is 6
   - B. Yes, because the lower fence is 10
   - C. No, because the lower fence is $-6$ ✅
   - D. No, because the lower fence is 2
   - *Explication :* The interquartile range is $34-18=16$, so the lower fence is $Q_1-1.5\times IQR=18-24=-6$. Since $2>-6$, the minimum is not an outlier.
   - *Diagramme :* `box_plot` — Distribution with Q1 = 18, Q3 = 34

9. **[D] A frequency table gives scores $2,3,4,5,6$ with frequencies $5,8,f,7,4$ and a total of 30 observations. What is the mean score?**
   - A. $3.5$
   - B. $3.8$
   - C. $4.0$
   - D. $3.9$ ✅
   - *Explication :* The missing frequency is $f=30-5-8-7-4=6$. The weighted total is $2\times5+3\times8+4\times6+5\times7+6\times4=10+24+24+35+24=117$, so the mean is $\frac{117}{30}=3.9$.
   - *Diagramme :* `table` — Score frequencies (30 observations)

10. **[B] A data set of 7 numbers has mean 20 and median 22. The largest value is increased by 14. What are the new mean and median?**
   - A. Mean 22, median 36
   - B. Mean 22, median 22 ✅
   - C. Mean 20, median 22
   - D. Mean 34, median 22
   - *Explication :* Increasing one value by 14 raises the total by 14, so the mean rises by $14\div7=2$ to 22. The largest value stays the largest, so the middle value (the 4th of 7) is unchanged at 22.
   - *Diagramme :* `table` — Effect of increasing the largest value

---

### Grade 10 (IB MYP 5)

#### Élimination — `fd8540b7-3db9-baec-5890-464a4ca8b953`

- **Thèmes :** Sequences and series (5); Probability (5)
- **Diagrammes : 8/10** — 2 × graphe de suite, 5 × tableau, 1 × grille / modèle
- **Clé :** `CADBBDACDB` · **Temps EN :** 60–75 s (tous 60–120 s) · **Difficulté :** easy (6), medium (4)

1. **[C] An arithmetic sequence begins $4,9,14,19,\ldots$ What is the 10th term?**
   - A. $44$
   - B. $45$
   - C. $49$ ✅
   - D. $54$
   - *Explication :* The common difference is $d=5$ and $u_1=4$, so $u_{10}=4+(10-1)\times5=4+45=49$.
   - *Diagramme :* `term_graph` — Arithmetic sequence 4, 9, 14, 19, ...

2. **[A] A fair coin is tossed twice. What is the probability of obtaining heads on both tosses?**
   - A. $\frac{1}{4}$ ✅
   - B. $\frac{1}{2}$
   - C. $\frac{3}{4}$
   - D. $\frac{1}{3}$
   - *Explication :* There are four equally likely outcomes: HH, HT, TH, TT. Only HH has two heads, so the probability is $\frac{1}{4}$.
   - *Diagramme :* `table` — Two fair coin tosses

3. **[D] A fair six-sided die is rolled once. What is the probability of rolling a prime number?**
   - A. $\frac{1}{3}$
   - B. $\frac{2}{3}$
   - C. $\frac{1}{6}$
   - D. $\frac{1}{2}$ ✅
   - *Explication :* The prime results on a die are $2,3,5$: three of the six equally likely faces, giving $\frac{3}{6}=\frac{1}{2}$.
   - *Diagramme :* `grid_pattern` — Six equally likely faces

4. **[B] A geometric sequence begins $3,6,12,24,\ldots$ What is the 7th term?**
   - A. $96$
   - B. $192$ ✅
   - C. $144$
   - D. $384$
   - *Explication :* Each term is twice the previous one, so $u_7=u_1\times r^{6}=3\times2^6=3\times64=192$.
   - *Diagramme :* `term_graph` — Geometric sequence 3, 6, 12, 24, ...

5. **[B] A bag holds 4 red and 6 blue balls. One ball is drawn at random. What is the probability that it is blue?**
   - A. $\frac{2}{5}$
   - B. $\frac{3}{5}$ ✅
   - C. $\frac{1}{2}$
   - D. $\frac{6}{4}$
   - *Explication :* There are $4+6=10$ balls, of which 6 are blue, so $P(\text{blue})=\frac{6}{10}=\frac{3}{5}$.
   - *Diagramme :* `table` — Balls in the bag

6. **[D] Find the sum of the first 8 terms of the arithmetic sequence $5,8,11,14,\ldots$**
   - A. $124$
   - B. $128$
   - C. $140$
   - D. $132$ ✅
   - *Explication :* Here $a=5$, $d=3$ and $u_8=5+7\times3=26$. Hence $S_8=\frac{8}{2}(5+26)=4\times31=132$.

7. **[A] A spinner has 8 equal sectors: 3 green, 3 yellow and 2 white. What is the probability of landing on a sector that is not white?**
   - A. $\frac{3}{4}$ ✅
   - B. $\frac{1}{4}$
   - C. $\frac{5}{8}$
   - D. $\frac{1}{2}$
   - *Explication :* Not white means green or yellow: $3+3=6$ of the 8 sectors, so $\frac{6}{8}=\frac{3}{4}$.
   - *Diagramme :* `table` — Spinner sectors

8. **[C] The $n$th term of a sequence is $u_n=3n+2$. Which term of the sequence equals 41?**
   - A. 12th term
   - B. 14th term
   - C. 13th term ✅
   - D. 15th term
   - *Explication :* Solve $3n+2=41$: $3n=39$, so $n=13$. Check: $u_{13}=3\times13+2=41$.
   - *Diagramme :* `table` — Sequence u_n = 3n + 2

9. **[D] Two fair dice are rolled and their scores are added. What is the probability that the total is 11?**
   - A. $\frac{1}{12}$
   - B. $\frac{1}{36}$
   - C. $\frac{2}{11}$
   - D. $\frac{1}{18}$ ✅
   - *Explication :* Of the $6\times6=36$ equally likely outcomes, only $(5,6)$ and $(6,5)$ total 11, so $P=\frac{2}{36}=\frac{1}{18}$.
   - *Diagramme :* `table` — Ways to roll a total of 11

10. **[B] A geometric sequence has $u_1=2$ and common ratio $3$. Find $u_4+u_5$.**
   - A. $162$
   - B. $216$ ✅
   - C. $108$
   - D. $243$
   - *Explication :* $u_4=2\times3^3=54$ and $u_5=2\times3^4=162$, so $u_4+u_5=54+162=216$.

#### Quart de finale — `3f0a5f0e-73e8-8f96-32c1-b29853be268d`

- **Thèmes :** Sequences and series (5); Probability (5)
- **Diagrammes : 9/10** — 3 × graphe de suite, 5 × tableau, 1 × diagramme de Venn
- **Clé :** `CADBBDACDB` · **Temps EN :** 82–95 s (tous 60–120 s) · **Difficulté :** medium (5), hard (5)

1. **[C] The 3rd term of an arithmetic sequence is 11 and the 8th term is 31. Find the first term.**
   - A. $4$
   - B. $5$
   - C. $3$ ✅
   - D. $7$
   - *Explication :* Five steps add $31-11=20$, so $d=4$. Then $u_1=u_3-2d=11-8=3$.
   - *Diagramme :* `term_graph` — Term values of the arithmetic sequence

2. **[A] A bag has 5 white and 3 black counters. Two counters are drawn without replacement. What is the probability that both are white?**
   - A. $\frac{5}{14}$ ✅
   - B. $\frac{25}{64}$
   - C. $\frac{5}{8}$
   - D. $\frac{3}{14}$
   - *Explication :* $P=\frac{5}{8}\times\frac{4}{7}=\frac{20}{56}=\frac{5}{14}$.
   - *Diagramme :* `table` — Without replacement

3. **[D] The sum of the first $n$ terms of an arithmetic sequence is $S_n=n(2n+1)$. Find the 5th term.**
   - A. $19$
   - B. $21$
   - C. $22$
   - D. $20$ ✅
   - *Explication :* $S_5=5\times11=55$ and $S_4=4\times9=36$, so $u_5=S_5-S_4=55-36=20$.
   - *Diagramme :* `table` — Partial sums of S_n = n(2n+1)

4. **[B] In a class of 30 students, 14 study Chemistry, 17 study Physics and 8 study both. One student is chosen at random. Find the probability that the student studies exactly one of the two subjects.**
   - A. $\frac{7}{15}$
   - B. $\frac{1}{2}$ ✅
   - C. $\frac{23}{30}$
   - D. $\frac{4}{15}$
   - *Explication :* Chemistry only is $14-8=6$ and Physics only is $17-8=9$, giving 15 students out of 30: $P=\frac{15}{30}=\frac{1}{2}$.
   - *Diagramme :* `venn2` — Chemistry and Physics

5. **[B] A geometric sequence has $u_2=12$ and $u_5=96$, with positive terms. Find $u_1$.**
   - A. $4$
   - B. $6$ ✅
   - C. $8$
   - D. $3$
   - *Explication :* Three ratio steps give $\frac{u_5}{u_2}=r^3=\frac{96}{12}=8$, so $r=2$ and $u_1=12\div2=6$.

6. **[D] A fair coin is tossed until the first head appears. What is the probability that the first head appears on the 4th toss?**
   - A. $\frac{1}{8}$
   - B. $\frac{3}{16}$
   - C. $\frac{1}{4}$
   - D. $\frac{1}{16}$ ✅
   - *Explication :* The first three tosses must all be tails and the fourth a head: $\left(\frac12\right)^3\times\frac12=\frac{1}{16}$.
   - *Diagramme :* `table` — Waiting for the first head

7. **[A] The sequence $2,6,12,20,30,\ldots$ has $n$th term $n(n+1)$. Find the sum $u_1+u_2+\cdots+u_{10}$.**
   - A. $440$ ✅
   - B. $420$
   - C. $430$
   - D. $460$
   - *Explication :* The sum is $\sum_{n=1}^{10}(n^2+n)=\frac{10\times11\times21}{6}+\frac{10\times11}{2}=385+55=440$.
   - *Diagramme :* `term_graph` — u_n = n(n+1)

8. **[C] A box contains 3 green and 2 orange marbles. Two marbles are drawn with replacement. What is the probability of drawing one green and one orange in any order?**
   - A. $\frac{6}{25}$
   - B. $\frac{9}{25}$
   - C. $\frac{12}{25}$ ✅
   - D. $\frac{1}{2}$
   - *Explication :* $P(GO)+P(OG)=\frac35\times\frac25+\frac25\times\frac35=\frac{6}{25}+\frac{6}{25}=\frac{12}{25}$.
   - *Diagramme :* `table` — With replacement: 3 green, 2 orange

9. **[D] An infinite geometric series has first term 24 and common ratio $\frac{1}{3}$. Find its sum to infinity.**
   - A. $32$
   - B. $48$
   - C. $72$
   - D. $36$ ✅
   - *Explication :* Since $|r|<1$, $S_\infty=\frac{a}{1-r}=\frac{24}{1-1/3}=\frac{24}{2/3}=36$.
   - *Diagramme :* `term_graph` — First terms of 24, 8, 8/3, ...

10. **[B] A biased die lands on 6 with probability $0.3$. It is rolled 5 times independently. What is the probability of getting no sixes?**
   - A. $0.7$
   - B. $0.16807$ ✅
   - C. $0.343$
   - D. $0.2401$
   - *Explication :* Each roll is not a 6 with probability $1-0.3=0.7$, so the probability of five non-sixes is $0.7^5=0.16807$.
   - *Diagramme :* `table` — Independent rolls of a biased die

#### Demi-finale — `7ed22a34-5d01-a188-a0ad-1f9ea120e4e6`

- **Thèmes :** Sequences and series (5); Probability (5)
- **Diagrammes : 6/10** — 3 × tableau, 1 × graphe de suite, 2 × diagramme de Venn
- **Clé :** `CADBBDACDB` · **Temps EN :** 95–115 s (tous 60–120 s) · **Difficulté :** hard (10)

1. **[C] The first term of an arithmetic sequence is 7 and the 12th term is 62. Find the sum of the first 12 terms.**
   - A. $207$
   - B. $420$
   - C. $414$ ✅
   - D. $462$
   - *Explication :* Use $S_{12}=\frac{12}{2}(u_1+u_{12})=6(7+62)=6\times69=414$. The average of the first and last terms is $34.5$, and $12\times34.5=414$ as well.

2. **[A] A bag contains 6 red and 4 blue discs. Two discs are drawn without replacement. Find the probability that they are of different colours.**
   - A. $\frac{8}{15}$ ✅
   - B. $\frac{12}{25}$
   - C. $\frac{7}{15}$
   - D. $\frac{2}{5}$
   - *Explication :* $P(RB)+P(BR)=\frac{6}{10}\times\frac49+\frac{4}{10}\times\frac69=\frac{24}{90}+\frac{24}{90}=\frac{48}{90}=\frac{8}{15}$.
   - *Diagramme :* `table` — Two draws without replacement

3. **[D] A geometric sequence has $u_1=81$ and $u_5=1$. Find the sum of its first 6 terms.**
   - A. $121$
   - B. $120\frac{1}{3}$
   - C. $122\frac{1}{3}$
   - D. $121\frac{1}{3}$ ✅
   - *Explication :* Four ratio steps satisfy $81r^4=1$, so $r=\frac13$. Then $S_6=\frac{81\left(1-(1/3)^6\right)}{1-1/3}=\frac{81\times728/729}{2/3}=\frac{728}{9}=121\frac13$.
   - *Diagramme :* `term_graph` — Geometric sequence ratio 1/3

4. **[B] Events $A$ and $B$ have $P(A)=0.5$, $P(B)=0.4$ and $P(A\cap B)=0.2$. Find $P(A\cup B)$ and state whether $A$ and $B$ are independent.**
   - A. 0.7, and they are not independent
   - B. 0.7, and they are independent ✅
   - C. 0.9, and they are independent
   - D. 0.3, and they are independent
   - *Explication :* $P(A\cup B)=0.5+0.4-0.2=0.7$. Also $P(A)P(B)=0.5\times0.4=0.2=P(A\cap B)$, so the events are independent.
   - *Diagramme :* `venn2` — Events A and B

5. **[B] The sequence defined by $u_1=2$ and $u_{n+1}=3u_n-4$ has $u_2=2$ and $u_3=2$. Find $u_{15}$.**
   - A. $6$
   - B. $2$ ✅
   - C. $14$
   - D. $2 	imes 3^{14}$
   - *Explication :* If $u_n=2$ then $u_{n+1}=3\times2-4=2$. Since $u_1=2$, induction gives $u_n=2$ for every $n$, so $u_{15}=2$.
   - *Diagramme :* `table` — Recursive sequence u_{n+1} = 3u_n - 4

6. **[D] In a survey of 80 pupils, 45 own a bicycle, 34 own a scooter and 20 own both. Given that a pupil owns a bicycle, what is the probability that they also own a scooter?**
   - A. $\frac{17}{40}$
   - B. $\frac{5}{9}$
   - C. $\frac{1}{4}$
   - D. $\frac{4}{9}$ ✅
   - *Explication :* Conditional on owning a bicycle, restrict to the 45 bicycle owners. Of those, 20 also own a scooter, so the probability is $\frac{20}{45}=\frac{4}{9}$.
   - *Diagramme :* `venn2` — Bicycles and scooters

7. **[A] Find the smallest positive integer $n$ for which $2+5+8+\cdots+(3n-1)>1000$.**
   - A. $26$ ✅
   - B. $25$
   - C. $27$
   - D. $24$
   - *Explication :* The arithmetic sum is $S_n=\frac n2(2+3n-1)=\frac{n(3n+1)}{2}$. Now $S_{25}=950$ and $S_{26}=1027$, so the smallest $n$ is 26.

8. **[C] A red die and a blue die are fair. Given that the total score is 8, what is the probability that the red die shows 5?**
   - A. $\frac{1}{6}$
   - B. $\frac{1}{3}$
   - C. $\frac{1}{5}$ ✅
   - D. $\frac{2}{5}$
   - *Explication :* Total 8 occurs for $(2,6),(3,5),(4,4),(5,3),(6,2)$: five equally likely ordered outcomes. Only $(5,3)$ has a red 5, so the probability is $\frac15$.
   - *Diagramme :* `table` — Ordered outcomes summing to 8

9. **[D] An arithmetic sequence has $S_{10}=155$ and $S_6=63$. Find its 11th term.**
   - A. $29$
   - B. $29.75$
   - C. $30$
   - D. $29.25$ ✅
   - *Explication :* Divide the sum formulas by 5 and 3: $2a+9d=31$ from $10a+45d=155$, and $2a+5d=21$ from $6a+15d=63$. Subtracting gives $4d=10$, so $d=2.5$ and $2a=21-12.5=8.5$, hence $a=4.25$. Thus $u_{11}=a+10d=4.25+25=29.25$.

10. **[B] A box has 4 green and 2 yellow tokens. Three tokens are taken without replacement. What is the probability of taking exactly two green tokens?**
   - A. $\frac{1}{5}$
   - B. $\frac{3}{5}$ ✅
   - C. $\frac{2}{5}$
   - D. $\frac{12}{25}$
   - *Explication :* Total ways to choose 3 from 6 is $\binom63=20$. Favourable ways: $\binom42\binom21=6\times2=12$, so $P=\frac{12}{20}=\frac35$.

#### Finale — `c761d454-8635-32af-1ac6-5d437bb5c33a`

- **Thèmes :** Sequences and series (5); Probability (5)
- **Diagrammes : 8/10** — 5 × tableau, 1 × diagramme de Venn, 1 × graphe de suite, 1 × bande / tape
- **Clé :** `CADBBDACDB` · **Temps EN :** 108–120 s (tous 60–120 s) · **Difficulté :** competition (10)

1. **[C] The sum of the first $n$ terms of a sequence is $S_n=2n^2+3n$. Find the general term $u_n$.**
   - A. $u_n=4n+3$
   - B. $u_n=2n+1$
   - C. $u_n=4n+1$ ✅
   - D. $u_n=4n-1$
   - *Explication :* $u_n=S_n-S_{n-1}=(2n^2+3n)-\left(2(n-1)^2+3(n-1)\right)=4n+1$, which also matches $u_1=S_1=5$.
   - *Diagramme :* `table` — Partial sums of S_n = 2n² + 3n

2. **[A] Two events $A$ and $B$ satisfy $P(A)=0.6$ and $P(B\mid A)=0.5$. If $P(B)=0.35$, find $P(A\mid B)$.**
   - A. $\frac{6}{7}$ ✅
   - B. $\frac{7}{12}$
   - C. $\frac{1}{2}$
   - D. $\frac{5}{7}$
   - *Explication :* $P(A\cap B)=P(A)P(B\mid A)=0.6\times0.5=0.3$, so $P(A\mid B)=\frac{P(A\cap B)}{P(B)}=\frac{0.3}{0.35}=\frac67$.
   - *Diagramme :* `venn2` — Events A and B

3. **[D] A geometric series has $u_2=18$ and $u_4=8$, with positive terms. Find the sum to infinity.**
   - A. $54$
   - B. $72$
   - C. $108$
   - D. $81$ ✅
   - *Explication :* Two ratio steps give $r^2=\frac{8}{18}=\frac49$, so $r=\frac23$ and $a=u_1=18\div\frac23=27$. Hence $S_\infty=\frac{27}{1-2/3}=81$.
   - *Diagramme :* `term_graph` — Geometric series with ratio 2/3

4. **[B] A biased coin has $P(H)=0.6$. It is tossed 4 times independently. Find the probability of obtaining exactly two heads.**
   - A. $0.36$
   - B. $0.3456$ ✅
   - C. $0.1296$
   - D. $0.2304$
   - *Explication :* There are $\binom42=6$ arrangements of two heads and two tails, each with probability $0.6^2\times0.4^2=0.0576$. Thus $P=6\times0.0576=0.3456$.
   - *Diagramme :* `table` — Binomial terms for 4 tosses

5. **[B] The sum of the first 20 terms of an arithmetic sequence is 630 and the 20th term is 50. Find the first term and the common difference.**
   - A. $a=13,\ d=2$
   - B. $a=13,\ d=\frac{37}{19}$ ✅
   - C. $a=7,\ d=\frac{43}{19}$
   - D. $a=10,\ d=\frac{40}{19}$
   - *Explication :* From $S_{20}=\frac{20}{2}(a+u_{20})=10(a+50)=630$ we get $a+50=63$, so $a=13$. Then $u_{20}=a+19d$ gives $13+19d=50$, hence $d=\frac{37}{19}$. Check: $20\times13+190\times\frac{37}{19}=260+370=630$.

6. **[D] Two boxes contain tokens: box A has 3 red and 2 blue, box B has 1 red and 4 blue. A box is chosen at random and then one token is drawn from it. What is the probability that the token is red?**
   - A. $\frac{1}{2}$
   - B. $\frac{4}{10}$
   - C. $\frac{3}{10}$
   - D. $\frac{2}{5}$ ✅
   - *Explication :* $P(R)=\frac12\times\frac35+\frac12\times\frac15=\frac{3}{10}+\frac{1}{10}=\frac{4}{10}=\frac25$.
   - *Diagramme :* `table` — Token contents of two boxes

7. **[A] Find the sum of the arithmetic series $7+11+15+\cdots+107$.**
   - A. $1425$ ✅
   - B. $1395$
   - C. $1455$
   - D. $1365$
   - *Explication :* The number of terms is $n=\frac{107-7}{4}+1=26$. Hence $S=\frac{26}{2}(7+107)=13\times114=1425$.
   - *Diagramme :* `tape` — Arithmetic series 7, 11, ..., 107

8. **[C] A bag has 5 red and 3 blue balls. Three balls are drawn without replacement. What is the probability that all three are the same colour?**
   - A. $\frac{1}{14}$
   - B. $\frac{3}{28}$
   - C. $\frac{11}{56}$ ✅
   - D. $\frac{5}{28}$
   - *Explication :* There are $\binom83=56$ ways to choose 3 balls. All red: $\binom53=10$ ways; all blue: $\binom33=1$ way. Hence $P=\frac{10+1}{56}=\frac{11}{56}$, which also follows from $\frac{5}{8}\times\frac{4}{7}\times\frac{3}{6}+\frac{3}{8}\times\frac{2}{7}\times\frac{1}{6}=\frac{66}{336}$.
   - *Diagramme :* `table` — Drawing 3 balls from 5 red and 3 blue

9. **[D] An infinite geometric series has sum to infinity 40 and first term 16. Find its common ratio and its third term.**
   - A. $r=\frac{2}{5},\ u_3=\frac{64}{25}$
   - B. $r=\frac{3}{5},\ u_3=\frac{48}{5}$
   - C. $r=\frac{1}{5},\ u_3=\frac{16}{25}$
   - D. $r=\frac{3}{5},\ u_3=\frac{144}{25}$ ✅
   - *Explication :* From $\frac{16}{1-r}=40$ we get $1-r=\frac{16}{40}=\frac25$, so $r=\frac35$. Then $u_3=16\times\left(\frac35\right)^2=\frac{144}{25}$.

10. **[B] In a town, 20 % of residents own a car, and 75 % of car owners also own a bicycle. Overall 45 % of residents own a bicycle. Find the probability that a randomly chosen resident owns a car given that they own a bicycle.**
   - A. $\frac{3}{4}$
   - B. $\frac{1}{3}$ ✅
   - C. $\frac{15}{100}$
   - D. $\frac{2}{3}$
   - *Explication :* $P(C\cap B)=0.20\times0.75=0.15$, so $P(C\mid B)=\frac{0.15}{0.45}=\frac13$.
   - *Diagramme :* `table` — Residents ownership

#### Départage — `6c79a0b8-9710-3e9d-2921-32eee6203fca`

- **Thèmes :** Sequences and series (3); Probability (2)
- **Diagrammes : 4/5** — 2 × graphe de suite, 2 × tableau
- **Clé :** `ACBDC` · **Temps EN :** 115–120 s (tous 60–120 s) · **Difficulté :** competition (5)

1. **[A] An arithmetic sequence has $u_4=17$ and $u_9=42$. Find the sum of the first 15 terms.**
   - A. $555$ ✅
   - B. $465$
   - C. $540$
   - D. $570$
   - *Explication :* Five steps give $d=(42-17)\div5=5$, so $a=u_4-3d=17-15=2$. Then $u_{15}=2+14\times5=72$ and $S_{15}=\frac{15}{2}(2+72)=\frac{15}{2}\times74=555$.
   - *Diagramme :* `term_graph` — Arithmetic sequence u_4 = 17, u_9 = 42

2. **[C] A fair die is rolled three times. What is the probability that all three outcomes are different?**
   - A. $\frac{1}{6}$
   - B. $\frac{5}{18}$
   - C. $\frac{5}{9}$ ✅
   - D. $\frac{2}{3}$
   - *Explication :* The first roll is anything (probability 1), the second differs from it with probability $\frac56$, and the third differs from both with probability $\frac46$. Hence $1\times\frac56\times\frac46=\frac{20}{36}=\frac59$.

3. **[B] In a geometric sequence the 2nd term is 6 and the 6th term is 486. Find the sum of the first 7 terms.**
   - A. $1093$
   - B. $2186$ ✅
   - C. $2187$
   - D. $1458$
   - *Explication :* Four ratio steps give $r^4=486\div6=81$, so $r=3$ and $a=6\div3=2$. Then $S_7=\frac{2(3^7-1)}{3-1}=3^7-1=2187-1=2186$.
   - *Diagramme :* `term_graph` — Geometric sequence ratio 3

4. **[D] A bag contains 2 red and 3 blue tickets. A ticket is drawn, its colour noted, and it is replaced together with 2 extra tickets of the same colour. A second ticket is then drawn. Find the probability that the second ticket is red.**
   - A. $\frac{4}{25}$
   - B. $\frac{3}{10}$
   - C. $\frac{1}{2}$
   - D. $\frac{2}{5}$ ✅
   - *Explication :* By the law of total probability: $\frac25\times\frac{4}{7}+\frac35\times\frac{2}{7}=\frac{8+6}{35}=\frac{14}{35}=\frac25$ (the replacement rule leaves the probability unchanged).
   - *Diagramme :* `table` — Polya urn: add 2 of the drawn colour

5. **[C] The sequence $(u_n)$ satisfies $u_1=1$ and $u_{n+1}=2u_n+1$. Find a closed form for $u_n$ and hence $u_{10}$.**
   - A. $u_n=2^n+1$, so $u_{10}=1025$
   - B. $u_n=2^{n-1}-1$, so $u_{10}=511$
   - C. $u_n=2^n-1$, so $u_{10}=1023$ ✅
   - D. $u_n=3^n-2$, so $u_{10}=59\,047$
   - *Explication :* Let $v_n=u_n+1$; then $v_{n+1}=2u_n+2=2v_n$ with $v_1=2$, so $v_n=2^n$ and $u_n=2^n-1$. Thus $u_{10}=1024-1=1023$.
   - *Diagramme :* `table` — First terms of u_{n+1} = 2u_n + 1

---

## 5. Ce qui n'a pas pu être vérifié / réserves

1. **Rendu visuel authentifié de « View quiz » et « View exam » sur ordinateur et mobile** : aucune session authentifiée n'est disponible dans le sandbox ; une requête non authentifiée vers `/admin/quizzes/<id>/preview` redirige vers `/login` (vérifié via `fetch_page`). La vérification a donc porté sur les données et le chemin de rendu partagé : `src/lib/quizPreview.ts` et `src/components/ExamPreviewClient.tsx` passent tous deux `prompt_doc` / `explanation_doc` / `question_options` à `RichContent` → `AssessDiagram` ; 140/140 `prompt_doc` et `explanation_doc` correspondent exactement au texte vérifié, et 140/140 questions ont 4 options avec 1 bonne réponse. Le contrôle visuel final en navigateur staff reste à faire côté utilisateur.
2. **Deux tableaux à 7 colonnes** (Grade 7 Quart de finale Q10 « Production timeline » ; Grade 9 Finale Q9 « Units digits of powers of 3 ») : `AssessDiagram` les rend avec défilement horizontal (`minWidth = cols × 76 px`). Lisibles sur mobile après défilement, mais non « sans défilement ». Les 96 autres diagrammes tiennent dans la largeur mobile.
3. **Clé A/B/C/D identique d'une phase à l'autre** (`CADBBDACDB` sur les 12 phases de 10 questions, `ACBDC` sur les deux départages de 5) : la répartition par phase est équilibrée (A2/B3/C2/D3), sans répétition de contenu. Le modèle `randomize_options` reste à `false` comme dans les papiers d'origine.
4. **Validation KaTeX à l'exécution** : les commandes LaTeX utilisées sont dans le sous-ensemble vérifié par `check.py` (`\frac`, `\sqrt`, `\times`, `\div`, `\cap`, `\cup`, `\setminus`, `\xi`, `\binom`, `\cdots`, `\sum`, `\mid`…), mais le rendu KaTeX n'a pas été exercé dans un navigateur réel.
5. **Écart 140 vs 150 / `max_questions=10` au départage Grade 7** : documenté au §1 ; aucun changement de structure de compétition n'a été effectué, conformément à la règle « questions anglaises uniquement ».
