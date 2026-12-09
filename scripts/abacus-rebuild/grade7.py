"""Grade 7 (MYP 2) — ABACUS Mental Math Competition, all five phases.

English: integers, ratios, rates and proportion, set theory with Venn diagrams
and simple probability. French: cube and cuboid, cone, lines and segments,
angles. The French half keeps its own curriculum vocabulary (faces, arêtes,
sommets, sommet d'un cône, demi-droite) so the two languages are not just
translations of one another.

The semi-final carries the hard load the earlier paper lacked: multi-step ratio
and percentage reasoning, three-set counting and vertex/edge arguments.
"""

from schema import Item, Phase

GRADE7: dict[str, Phase] = {}

GRADE7["elimination"] = Phase("Grade 7 — MYP 2", "elimination", [
    Item(
        aoc="integers", difficulty="easy", topic="Adding integers",
        stem="What is $(-7)+12$?",
        answer="$5$", distractors=["$-19$", "$-5$", "$19$"],
        explanation="Adding a positive to a negative moves right on the number line. Start at $-7$ and count 12 steps right: pass $0$ after 7 steps, then 5 more steps land on $5$. So $(-7)+12=5$. $-19$ adds the sizes and keeps the negative sign, $-5$ subtracts in the wrong direction, and $19$ ignores the sign of the first number.",
    ),
    Item(
        aoc="cube", difficulty="easy", topic="Cube et pavé droit",
        stem="Combien d'arêtes possède un cube ?",
        answer="$12$", distractors=["$6$", "$8$", "$4$"],
        explanation="Un cube a 6 faces, 8 sommets et 12 arêtes : 4 arêtes sur la face du dessus, 4 sur la face du dessous et 4 arêtes verticales, soit $4+4+4=12$. $6$ est le nombre de faces, $8$ celui des sommets et $4$ celui des arêtes d'une seule face.",
    ),
    Item(
        aoc="ratio", difficulty="easy", topic="Simplifying a ratio",
        stem="A recipe uses 12 parts of flour to 18 parts of water. What is this ratio in its simplest form?",
        answer="$2:3$", distractors=["$3:2$", "$6:9$", "$4:5$"],
        explanation="Divide both parts by their highest common factor, 6: $12\\div6=2$ and $18\\div6=3$, so the ratio is $2:3$. $6:9$ is correct but not simplified (both share a factor of 3), $3:2$ reverses the order, and $4:5$ does not come from dividing both parts by the same number.",
    ),
    Item(
        aoc="lines", difficulty="easy", topic="Droite, demi-droite, segment",
        stem='Quelle figure est limitée par deux points ?',
        answer='Un segment', distractors=['Une droite', 'Une demi-droite', 'Un plan'],
        explanation="Un segment possède deux extrémités : il est limité des deux côtés, $[AB]$ a pour extrémités A et B. Une droite n'est limitée par aucun point, une demi-droite a une seule origine et un plan n'a pas de bord. Seul le segment est donc limité par deux points.",
    ),
    Item(
        aoc="sets", difficulty="easy", topic="Reading a Venn diagram",
        stem="In a class of 30 pupils, 18 play football, 12 play basketball and 6 play both. How many play at least one of the two games?",
        answer="$24$", distractors=["$30$", "$36$", "$18$"],
        explanation="Add the two groups and subtract the pupils counted twice: $18+12-6=24$. The 6 who play both were counted once in each group, so subtracting one copy of 6 avoids double counting. $36$ forgets to subtract the overlap, $30$ assumes every pupil plays something, and $18$ counts only football.",
        figure={"kind": "venn2", "version": 1, "title": "Football and basketball", "venn": {"leftLabel": "Football", "rightLabel": "Basketball", "leftOnly": "12", "both": "6", "rightOnly": "6", "outside": "6", "universalLabel": "30 pupils"}},
    ),
    Item(
        aoc="angles", difficulty="easy", lang="fr", topic="Types d'angles",
        stem="Un angle qui mesure 90° est un angle :",
        answer="droit", distractors=["aigu", "obtus", "plat"],
        explanation="Un angle droit mesure exactement 90° : les deux côtés sont perpendiculaires. Un angle aigu mesure moins de 90°, un angle obtus mesure entre 90° et 180°, et un angle plat mesure 180°, ses deux côtés formant une droite. 90° correspond donc à l'angle droit.",
    ),
    Item(
        aoc="integers", difficulty="easy", topic="Comparing integers",
        stem="Which number is the smallest?",
        answer="$-9$", distractors=["$-4$", "$0$", "$3$"],
        explanation="On the number line, further left means smaller. The negatives sit left of zero, and $-9$ is further left than $-4$ because it is 9 steps from zero against 4. So $-9$ is the smallest of the four numbers, then $-4$, then $0$, then $3$.",
    ),
    Item(
        aoc="cone", difficulty="easy", topic="Le cône",
        stem="Quel est le sommet d'un cône ?",
        answer="Le point unique situé à l'opposé de la base circulaire",
        distractors=["Le centre du disque de base", "Un point quelconque sur le cercle de base", "Le milieu d'une génératrice"],
        explanation="Un cône a une base circulaire et une surface latérale qui se referme en un seul point : c'est le sommet, situé à l'opposé de la base. Le centre du disque est au milieu de la base, un point du cercle de base appartient au bord, et le milieu d'une génératrice est sur la surface, pas au sommet.",
    ),
    Item(
        aoc="ratio", difficulty="easy", topic="Unit rate",
        stem="A car travels 240 km in 3 hours at a steady speed. How far does it travel in 1 hour?",
        answer="$80$ km", distractors=["$60$ km", "$120$ km", "$720$ km"],
        explanation="A steady speed means the distance is shared equally over the hours: $240\\div3=80$ km per hour. Check: $80\\times3=240$. $60$ km comes from dividing by 4, $120$ km from halving without reason, and $720$ km multiplies instead of dividing.",
    ),
    Item(
        aoc="cube", difficulty="easy", topic="Pavé droit : les faces",
        stem="Combien de faces possède un pavé droit ?",
        answer="$6$", distractors=["$4$", "$8$", "$12$"],
        explanation="Un pavé droit a 6 faces rectangulaires : le dessus et le dessous, l'avant et l'arrière, la gauche et la droite, soit 3 paires. $8$ est le nombre de sommets, $12$ celui des arêtes et $4$ le nombre de faces latérales seulement.",
    ),
    Item(
        aoc="sets", difficulty="medium", topic="Set notation",
        stem="If $A=\\{2,4,6,8\\}$ and $B=\\{4,8,12\\}$, what is $A\\cap B$?",
        answer="$\\{4,8\\}$", distractors=["$\\{2,4,6,8,12\\}$", "$\\{2,6\\}$", "$\\{12\\}$"],
        explanation="The symbol $\\cap$ means intersection: the elements that belong to both sets. Comparing the lists, 4 and 8 appear in both, while 2 and 6 are only in $A$ and 12 is only in $B$. So $A\\cap B=\\{4,8\\}$. The set $\\{2,4,6,8,12\\}$ is the union, and $\\{2,6\\}$ is $A$ without the shared elements.",
    ),
    Item(
        aoc="angles", difficulty="easy", topic="Angles complémentaires",
        stem="Deux angles sont complémentaires. L'un mesure 35°. Combien mesure l'autre ?",
        answer="$55$°", distractors=["$145$°", "$65$°", "$35$°"],
        explanation="Deux angles complémentaires ont une somme de 90° : l'autre angle vaut donc $90-35=55$°. $145$° vient de la somme 180° qui correspond à des angles supplémentaires, $65$° se trompe de 10 et $35$° suppose les deux angles égaux.",
    ),
    Item(
        aoc="ratio", difficulty="medium", topic="Sharing in a ratio",
        stem="180 F is shared between two friends in the ratio $2:3$. How much does the larger share get?",
        answer="108 F", distractors=["72 F", "90 F", "120 F"],
        explanation="The ratio has $2+3=5$ equal parts, so one part is $180\\div5=36$ F. The larger share takes 3 parts: $3\\times36=108$ F, and the smaller takes $2\\times36=72$ F. Check: $108+72=180$. 72 F is the smaller share, and 90 F splits the money equally.",
    ),
    Item(
        aoc="lines", difficulty="medium", topic="Positions relatives",
        stem="Deux droites qui ne se coupent jamais dans un même plan sont :",
        answer="parallèles", distractors=["sécantes", "perpendiculaires", "confondues"],
        explanation="Dans un même plan, deux droites sont soit sécantes (elles se coupent en un point), soit parallèles (elles ne se coupent jamais). Deux droites perpendiculaires sont un cas particulier de droites sécantes : elles se coupent à angle droit. Deux droites confondues sont en réalité une seule et même droite.",
    ),
    Item(
        aoc="integers", difficulty="medium", topic="Subtracting integers",
        stem="What is $3-(-8)$?",
        answer="$11$", distractors=["$-5$", "$5$", "$-11$"],
        explanation="Subtracting a negative is the same as adding its opposite: $3-(-8)=3+8=11$. One way to see it is on the number line: removing 8 steps to the left moves you 8 steps to the right. $-5$ keeps the minus sign by mistake, $5$ subtracts 8 from 3 the ordinary way, and $-11$ does both errors.",
    ),
    Item(
        aoc="cone", difficulty="medium", topic="Volume d'un cône",
        stem="Un cône a une base de rayon 3 cm et une hauteur de 7 cm. Quel est le volume, arrondi au cm³ près ? (π ≈ 3,14)",
        answer="$66$ cm³", distractors=["$198$ cm³", "$44$ cm³", "$22$ cm³"],
        explanation="Le volume d'un cône vaut $\\frac{1}{3}\\times\\pi\\times r^2\\times h$. On calcule d'abord $r^2=3^2=9$, puis $9\\times7=63$, et enfin $\\frac{1}{3}\\times3{,}14\\times63=3{,}14\\times21=65{,}94$, soit environ 66 cm³. $198$ cm³ oublie le facteur $\\frac{1}{3}$, $44$ cm³ divise deux fois et $22$ cm³ confond avec un autre calcul.",
    ),
    Item(
        aoc="sets", difficulty="medium", topic="Probability from a set",
        stem="A bag holds 5 red, 3 blue and 2 green counters. One counter is taken at random. What is the probability that it is blue?",
        answer="$\\frac{3}{10}$", distractors=["$\\frac{1}{3}$", "$\\frac{3}{7}$", "$\\frac{2}{10}$"],
        explanation="The bag holds $5+3+2=10$ counters, all equally likely. Three of them are blue, so the probability is $\\frac{3}{10}$. $\\frac{3}{7}$ uses only the red and blue counters as the total, $\\frac{1}{3}$ assumes only three colours are possible with equal chances, and $\\frac{2}{10}$ counts the green counters.",
    ),
    Item(
        aoc="angles", difficulty="medium", topic="Angles supplémentaires",
        stem="Deux angles sont supplémentaires. L'un mesure 118°. Combien mesure l'autre ?",
        answer="$62$°", distractors=["$72$°", "$28$°", "$242$°"],
        explanation="Deux angles supplémentaires ont une somme de 180° : l'autre angle vaut $180-118=62$°. Pour vérifier : $118+62=180$. $72$° se trompe de 10, $28$° vient de $90-62$ et $242$° additionne au lieu de soustraire.",
    ),
    Item(
        aoc="ratio", difficulty="medium", topic="Scaling a recipe",
        stem="A recipe for 4 people needs 300 g of rice. How much rice is needed for 10 people at the same rate?",
        answer="750 g", distractors=["600 g", "300 g", "1 200 g"],
        explanation="Find the amount for one person first: $300\\div4=75$ g. Then multiply by 10: $75\\times10=750$ g. Check by scaling up: 10 people is 2.5 times 4 people, and $2{,}5\\times300=750$. 600 g doubles for 8 people, and 1 200 g multiplies by 4 instead of dividing first.",
    ),
    Item(
        aoc="integers", difficulty="medium", topic="Integer word problem",
        stem="A lift starts at floor 3, goes down 7 floors, then up 4 floors. Where does it stop?",
        answer="Floor 0", distractors=["Floor 1", "Floor $-1$", "Floor 6"],
        explanation="Model the floors as integers: $3-7+4$. First $3-7=-4$, then $-4+4=0$. The lift stops at floor 0. Floor 1 comes from subtracting only 6, floor $-1$ from subtracting one floor too many, and floor 6 from adding the moves instead of applying them in order.",
    ),
    Item(
        aoc="sets", difficulty="medium", topic="Two circles in a Venn diagram",
        stem='In a Venn diagram, the region where two circles overlap represents:',
        answer='the members that belong to both sets', distractors=['the members that belong to neither set', 'the members that belong to exactly one set', 'the members that belong to the first set only'],
        explanation='The overlap of two circles collects the elements that satisfy both labels at once, so it is the intersection. Elements outside both circles belong to neither set, and the two crescents outside the overlap are the members of exactly one set. Reading the overlap as one circle alone would double count its members.',
    ),
])

GRADE7["quarter_final"] = Phase("Grade 7 — MYP 2", "quarter_final", [
    Item(
        aoc="ratio", difficulty="medium", topic="Unitary method",
        stem="5 identical books cost 4 000 F. What do 8 of the same books cost?",
        answer="6 400 F", distractors=["6 000 F", "5 000 F", "3 200 F"],
        explanation="One book costs $4\\,000\\div5=800$ F. Eight books cost $8\\times800=6\\,400$ F. Check the scaling: 8 books is $\\frac{8}{5}$ of 5 books, and $\\frac{8}{5}\\times4\\,000=6\\,400$ F. 6 000 F adds 2 000 for 3 books, 5 000 F uses 1 000 F per book, and 3 200 F is the price of 4 books.",
    ),
    Item(
        aoc="cube", difficulty="medium", topic="Volume du pavé droit",
        stem="Un pavé droit mesure 5 cm de long, 3 cm de large et 4 cm de haut. Quel est son volume ?",
        answer="$60$ cm³", distractors=["$12$ cm³", "$47$ cm³", "$120$ cm³"],
        explanation="Le volume d'un pavé droit est $L\\times l\\times h$ : $5\\times3\\times4=15\\times4=60$ cm³. $12$ cm³ additionne les dimensions, $47$ cm³ additionne les trois produits partiels, et $120$ cm³ double le résultat sans raison.",
    ),
    Item(
        aoc="integers", difficulty="medium", topic="Multiplication de nombres relatifs",
        stem='Combien vaut $(-4)\\times(-6)$ ?',
        answer='$24$', distractors=['$-24$', '$-10$', '$10$'],
        explanation='Le produit de deux nombres négatifs est positif : $(-4)\\times(-6)=24$, car chaque signe négatif inverse le sens une fois, donc deux inversions le rétablissent. $-24$ garde un seul signe moins, $-10$ additionne les nombres et $10$ additionne en oubliant le signe.',
    ),
    Item(
        aoc="angles", difficulty="medium", topic="Angles opposés par le sommet",
        stem="Deux droites se coupent. L'un des quatre angles mesure 48°. Que dire de l'angle opposé par le sommet ?",
        answer='Il mesure aussi 48°, car les angles opposés par le sommet sont égaux', distractors=['Il mesure 132°, car les angles opposés sont supplémentaires', 'Il mesure 42°, car les angles opposés sont complémentaires', "Il mesure 96°, car l'angle opposé est le double"],
        explanation="Les angles opposés par le sommet sont formés par deux droites sécantes et sont toujours égaux : l'angle opposé mesure donc 48°, comme l'angle de départ. L'angle supplémentaire vaut $180-48=132$° et c'est l'angle adjacent, pas l'opposé. Le complément à 90° vaudrait 42° et ne correspond à aucune relation entre ces angles.",
    ),
    Item(
        aoc="sets", difficulty="medium", topic="Venn diagram with an outside group",
        stem="In a group of 40 students, 22 study Spanish, 15 study German, and 6 study both. How many study neither language?",
        answer="$9$", distractors=["$3$", "$31$", "$12$"],
        explanation="First count those studying at least one: $22+15-6=31$. Then subtract from the whole group: $40-31=9$ study neither. Check the regions: $22-6=16$ Spanish only, $15-6=9$ German only, 6 both, and $16+9+6+9=40$. $31$ is the number studying at least one.",
        figure={"kind": "venn2", "version": 1, "title": "Languages in a group of 40", "venn": {"leftLabel": "Spanish", "rightLabel": "German", "leftOnly": "?", "both": "6", "rightOnly": "?", "outside": "?", "universalLabel": "40 students"}},
    ),
    Item(
        aoc="lines", difficulty="medium", topic="Milieu d'un segment",
        stem='M est le milieu de $[AB]$ et $AB=16$ cm. Combien mesure $AM$ ?',
        answer='$8$ cm', distractors=['$32$ cm', '$16$ cm', '$4$ cm'],
        explanation='Le milieu partage le segment en deux parties égales : $AM=AB\\div2=16\\div2=8$ cm. $32$ cm double la longueur, $16$ cm garde toute la longueur et $4$ cm divise par 4 au lieu de 2.',
    ),
    Item(
        aoc="ratio", difficulty="medium", topic="Proportion check",
        stem="Which pair of ratios forms a proportion?",
        answer="$\\frac{3}{4}$ and $\\frac{9}{12}$", distractors=["$\\frac{2}{5}$ and $\\frac{4}{15}$", "$\\frac{5}{6}$ and $\\frac{6}{7}$", "$\\frac{7}{8}$ and $\\frac{8}{9}$"],
        explanation="Two ratios form a proportion when their cross products are equal. For $\\frac{3}{4}$ and $\\frac{9}{12}$: $3\\times12=36$ and $4\\times9=36$, so they are equal — indeed $\\frac{9}{12}=\\frac{3}{4}$ after dividing by 3. For $\\frac{2}{5}$ and $\\frac{4}{15}$ the cross products are 30 and 20; the other pairs differ by one in each part, which never gives equal ratios.",
    ),
    Item(
        aoc="cone", difficulty="medium", topic="Génératrice et hauteur",
        stem="Dans un cône de hauteur 4 cm et de rayon 3 cm, quelle est la longueur d'une génératrice ?",
        answer="$5$ cm", distractors=["$7$ cm", "$\\sqrt{7}$ cm", "$4{,}5$ cm"],
        explanation="La hauteur, le rayon et la génératrice forment un triangle rectangle : la génératrice est l'hypoténuse. D'après le théorème de Pythagore, $g^2=3^2+4^2=9+16=25$, donc $g=\\sqrt{25}=5$ cm. $7$ additionne le rayon et la hauteur, $\\sqrt{7}$ soustrait les carrés et $4{,}5$ moyenne les deux longueurs.",
    ),
    Item(
        aoc="integers", difficulty="medium", topic="Order of operations with negatives",
        stem="What is $-3+4\\times(-2)$?",
        answer="$ -11$", distractors=["$-2$", "$5$", "$14$"],
        explanation="Multiplication comes before addition: $4\\times(-2)=-8$, then $-3+(-8)=-11$. $-2$ works left to right and adds first, giving $1\\times(-2)$. $5$ drops the sign of the product, and $14$ multiplies the sum $((-3)+4)$ by 2.",
    ),
    Item(
        aoc="angles", difficulty="medium", topic="Angles d'un triangle",
        stem="Dans un triangle, deux angles mesurent 57° et 68°. Combien mesure le troisième ?",
        answer="$55$°", distractors=["$125$°", "$45$°", "$65$°"],
        explanation="La somme des angles d'un triangle vaut 180°. On additionne les deux connus : $57+68=125$, puis on complète : $180-125=55$°. $125$° est la somme des deux angles connus, $45$° se trompe de 10 et $65$° oublie la retenue.",
    ),
    Item(
        aoc="sets", difficulty="medium", topic="Union of two sets",
        stem="If $A=\\{1,3,5,7\\}$ and $B=\\{3,5,9\\}$, how many elements are in $A\\cup B$?",
        answer="$5$", distractors=["$7$", "$3$", "$4$"],
        explanation="The union contains every element of either set, written once: $A\\cup B=\\{1,3,5,7,9\\}$. Counting them gives 5. Adding the sizes ($4+3=7$) double counts 3 and 5, $3$ counts only the shared elements, and $4$ is the size of $A$ alone.",
    ),
    Item(
        aoc="ratio", difficulty="medium", topic="Pourcentage d'une quantité",
        stem="Un article coûte 250 F. Son prix augmente de 20 %. Quel est le nouveau prix ?",
        answer="$300$ F", distractors=["$270$ F", "$290$ F", "$320$ F"],
        explanation="L'augmentation vaut $20\\,\\%$ de 250 F, soit $250\\times\\frac{20}{100}=50$ F. Le nouveau prix est $250+50=300$ F. $270$ F ajoute 20 F au lieu de 20 %, $290$ F se trompe dans le calcul du pourcentage et $320$ F calcule 28 % au lieu de 20 %.",
    ),
    Item(
        aoc="cube", difficulty="medium", topic="Aire totale d'un cube",
        stem="Quelle est l'aire totale d'un cube d'arête 4 cm ?",
        answer="$96$ cm²", distractors=["$64$ cm²", "$16$ cm²", "$48$ cm²"],
        explanation="Une face d'un cube est un carré d'aire $4\\times4=16$ cm². Un cube a 6 faces identiques, donc l'aire totale est $6\\times16=96$ cm². $64$ cm² est le volume, $16$ cm² l'aire d'une seule face et $48$ cm² compte seulement 3 faces.",
    ),
    Item(
        aoc="lines", difficulty="medium", topic="Longueurs de segments",
        stem="A, B et C sont alignés dans cet ordre avec $AB=5$ cm et $BC=9$ cm. Combien mesure $AC$ ?",
        answer="$14$ cm", distractors=["$4$ cm", "$45$ cm", "$9$ cm"],
        explanation="Comme B se trouve entre A et C, la longueur totale est la somme des deux morceaux : $AC=AB+BC=5+9=14$ cm. $4$ cm soustrait les longueurs, $45$ cm les multiplie et $9$ cm oublie le premier segment.",
    ),
    Item(
        aoc="integers", difficulty="medium", topic="Variation de température",
        stem="À l'aube la température est de $-6$ °C. À midi elle a monté de 15 °C, puis le soir elle a baissé de 8 °C. Quelle est la température du soir ?",
        answer='$1$ °C', distractors=['$13$ °C', '$-13$ °C', '$-1$ °C'],
        explanation="On suit les variations dans l'ordre : $-6+15=9$ °C à midi, puis $9-8=1$ °C le soir. $13$ °C additionne la hausse sans retirer la baisse, $-13$ °C applique les deux variations dans le mauvais sens et $-1$ °C se trompe d'une unité.",
    ),
    Item(
        aoc="angles", difficulty="hard", topic="Bissectrice",
        stem="Un angle mesure 74°. Sa bissectrice le partage en deux angles égaux. Combien mesure chacun ?",
        answer="$37$°", distractors=["$148$°", "$36$°", "$74$°"],
        explanation="La bissectrice partage l'angle en deux angles de même mesure. On divise donc par 2 : $74\\div2=37$°. $148$° double la mesure, $36$° se trompe de 1 et $74$° ne partage pas du tout l'angle.",
    ),
    Item(
        aoc="sets", difficulty="hard", topic="Counting with a shaded region",
        stem="In a survey of 50 people, 30 read newspaper A, 25 read newspaper B and 12 read both. How many read neither?",
        answer="$7$", distractors=["$5$", "$43$", "$19$"],
        explanation="Count the readers of at least one paper: $30+25-12=43$. The people outside both groups are $50-43=7$. $43$ is the number of readers, $5$ comes from forgetting the overlap and subtracting 50 from 55, and $19$ counts only the readers of A who do not read B.",
    ),
    Item(
        aoc="ratio", difficulty="hard", topic="Inverse proportion",
        stem="Four workers build a wall in 9 days. How long would 6 workers take, working at the same rate?",
        answer="$6$ days", distractors=["$13{,}5$ days", "$4$ days", "$9$ days"],
        explanation="The amount of work is fixed, so more workers means fewer days: the quantities are inversely proportional. Total work is $4\\times9=36$ worker-days, so 6 workers need $36\\div6=6$ days. $13{,}5$ days treats the relation as direct proportion, and $4$ days divides by the wrong number.",
    ),
    Item(
        aoc="cone", difficulty="hard", topic="Aire latérale d'un cône",
        stem="Un cône a un rayon de 6 cm et une génératrice de 10 cm. Quelle est son aire latérale ? (π ≈ 3,14)",
        answer="$188{,}4$ cm²", distractors=["$376{,}8$ cm²", "$94{,}2$ cm²", "$1\\,130{,}4$ cm²"],
        explanation="L'aire latérale d'un cône vaut $\\pi\\times r\\times g$, où $g$ est la génératrice : $3{,}14\\times6\\times10=3{,}14\\times60=188{,}4$ cm². $376{,}8$ cm² oublie le facteur $\\frac{1}{2}$ sans raison et double le résultat, $94{,}2$ cm² divise par 2 et $1\\,130{,}4$ cm² utilise $r^2$ au lieu de $r$.",
    ),
    Item(
        aoc="integers", difficulty="hard", topic="Problème à deux étapes",
        stem='Un sous-marin est à $-120$ m. Il remonte de 45 m, puis plonge de 70 m. Quelle est sa profondeur maintenant ?',
        answer='$-145$ m', distractors=['$-35$ m', '$-95$ m', '$145$ m'],
        explanation="On applique les déplacements dans l'ordre : $-120+45=-75$ m, puis $-75-70=-145$ m. Le sous-marin termine à 145 m sous la surface. $-35$ m inverserait l'ordre des opérations, $-95$ m oublie la remontée et $145$ m perd le signe qui indique la profondeur.",
    ),
    Item(
        aoc="ratio", difficulty="hard", topic="Percentage decrease",
        stem="A phone costing 80 000 F is reduced by 15 %. What is the sale price?",
        answer="68 000 F", distractors=["65 000 F", "92 000 F", "72 000 F"],
        explanation="The reduction is $15\\,\\%$ of 80 000 F: $80\\,000\\times\\frac{15}{100}=12\\,000$ F. The sale price is $80\\,000-12\\,000=68\\,000$ F. $65\\,000$ F removes 15 000 F, $92\\,000$ F adds the reduction instead of removing it, and $72\\,000$ F removes only 10 %.",
    ),
    Item(
        aoc="lines", difficulty="hard", topic="Milieu d'un segment",
        stem="M est le milieu de $[AB]$ et $AB=17$ cm. Combien mesure $AM$ ?",
        answer="$8{,}5$ cm", distractors=["$34$ cm", "$17$ cm", "$8$ cm"],
        explanation="Le milieu partage le segment en deux parties égales : $AM=AB\\div2=17\\div2=8{,}5$ cm. $34$ cm double la longueur, $17$ cm garde la longueur entière et $8$ cm arrondit au lieu de donner la valeur exacte.",
    ),
    Item(
        aoc="ratio", difficulty="hard", topic="Best value",
        stem='Shop A sells 6 pens for 1 200 F, shop B sells 4 pens for 900 F. Which shop is cheaper per pen, and by how much?',
        answer='Shop A, by 25 F per pen', distractors=['Shop B, by 25 F per pen', 'Shop A, by 100 F per pen', 'They cost the same per pen'],
        explanation='Price per pen: shop A gives $1\\,200\\div6=200$ F each, shop B gives $900\\div4=225$ F each. Shop A is cheaper by $225-200=25$ F per pen. Comparing the total prices alone is misleading, because the two shops sell different numbers of pens.',
    ),
    Item(
        aoc="sets", difficulty="hard", topic="Elements in neither set",
        stem='In a Venn diagram the two circles hold 14 and 11 members, 5 of them in the overlap, and the rectangle holds 24 members in total. How many are outside both circles?',
        answer='4', distractors=['14', '19', '9'],
        explanation='Members inside at least one circle: $14+11-5=20$. The rectangle holds all 24, so the members outside both circles are $24-20=4$. The number 14 counts one circle only, 19 forgets the overlap and 9 is the French-only region.',
        figure={'kind': 'venn2', 'version': 1, 'title': 'Two circles inside a rectangle', 'venn': {'leftLabel': 'Group A', 'rightLabel': 'Group B', 'leftOnly': '9', 'both': '5', 'rightOnly': '6', 'outside': '?', 'universalLabel': '24 members'}},
    ),
    Item(
        aoc="integers", difficulty="hard", topic="Integer comparison with a diagram",
        stem='Which statement about $-7$ and $-3$ is true?',
        answer='$-7<-3$', distractors=['$-7>-3$', '$-7=-3$', 'They cannot be compared without a number line'],
        explanation='On a number line, $-7$ lies four steps to the left of $-3$, at $(-7)-(-3)=-4$ units away. Further left means smaller, so $-7<-3$. The larger face value 7 does not make $-7$ the larger number, because both are on the negative side of zero.',
    ),
    Item(
        aoc="ratio", difficulty="hard", topic="Proportion word problem",
        stem='A recipe uses 3 eggs for 12 pancakes. How many eggs are needed for 32 pancakes?',
        answer='8', distractors=['6', '7', '9'],
        explanation='Find the eggs per pancake first: $3\\div12=0{,}25$ egg each, and then $32\\times0{,}25=8$ eggs. Equivalently, 32 pancakes is $\\frac{32}{12}=\\frac{8}{3}$ times 12, and $\\frac{8}{3}\\times3=8$. Six eggs would make only 24 pancakes.',
    ),
])

GRADE7["semi_final"] = Phase("Grade 7 — MYP 2", "semi_final", [
    Item(
        aoc="ratio", difficulty="hard", topic="Three-part ratio",
        stem="240 marbles are shared among three children in the ratio $1:2:5$. How many does the child with the largest share receive?",
        answer="$150$", distractors=["$120$", "$48$", "$200$"],
        explanation="The ratio has $1+2+5=8$ equal parts, so one part is $240\\div8=30$ marbles. The largest share is 5 parts: $5\\times30=150$. Check: $30+60+150=240$. 120 is half the marbles, 48 is the middle share, and 200 ignores the three-part split.",
    ),
    Item(
        aoc="angles", difficulty="hard", topic="Angles dans un triangle isocèle",
        stem="Un triangle isocèle a un angle au sommet de 40°. Combien mesure chacun des deux angles à la base ?",
        answer="$70$°", distractors=["$140$°", "$80$°", "$100$°"],
        explanation="Dans un triangle isocèle, les deux angles à la base sont égaux. La somme des angles vaut 180°, donc les deux angles à la base totalisent $180-40=140$°, et chacun mesure $140\\div2=70$°. $140$° est leur somme, $80$° vient de $40\\div2+60$ et $100$° divise 180 par erreur.",
    ),
    Item(
        aoc="integers", difficulty="hard", topic="Integer reasoning",
        stem="The product of two integers is $-36$ and their sum is $5$. What are the integers?",
        answer="$9$ and $-4$", distractors=["$6$ and $-6$", "$12$ and $-3$", "$-9$ and $4$"],
        explanation="A negative product with a positive sum means one number is negative, the other positive, and the positive one is larger. Try the factor pairs of 36: $9$ and $-4$ give $9\\times(-4)=-36$ and $9+(-4)=5$. $6$ and $-6$ have the right product but sum to 0; $12$ and $-3$ sum to 9; $-9$ and $4$ sum to $-5$.",
    ),
    Item(
        aoc="cube", difficulty="hard", topic="Agrandissement d'un cube",
        stem="On double l'arête d'un cube. Par combien est multiplié son volume ?",
        answer="$8$", distractors=["$2$", "$4$", "$6$"],
        explanation="Pour un cube d'arête $a$, le volume vaut $a^3$. Avec une arête $2a$, le volume devient $(2a)^3=8a^3$ : il est multiplié par 8. $2$ ne double qu'une dimension, $4$ correspond à une aire (deux dimensions) et $6$ est le nombre de faces.",
    ),
    Item(
        aoc="sets", difficulty="hard", topic="Three-set counting",
        stem="In a class of 35 pupils, 20 study French, 18 study Spanish, 8 study both, and 5 study neither. How many study exactly one of the two languages?",
        answer="$22$", distractors=["$30$", "$8$", "$38$"],
        explanation="Pupils studying at least one language: $35-5=30$. Of those, 8 study both, so $30-8=22$ study exactly one. Check by regions: $20-8=12$ French only, $18-8=10$ Spanish only, and $12+10=22$. $30$ includes the pupils studying both, $38$ is $20+18$, and 8 is the overlap itself.",
    ),
    Item(
        aoc="lines", difficulty="hard", topic="Points alignés et distances",
        stem="Trois points A, B, C vérifient $AB=7$ cm, $BC=4$ cm et $AC=11$ cm. Que peut-on en déduire ?",
        answer="B est entre A et C", distractors=["A est entre B et C", "C est entre A et B", "Les points forment un triangle"],
        explanation="On remarque que $AB+BC=7+4=11=AC$. Or l'égalité $AB+BC=AC$ n'est possible que si les trois points sont alignés et si B se trouve entre A et C, car le chemin passant par B a alors exactement la longueur du chemin direct. Si A ou C était au milieu, une autre somme serait égale à la troisième longueur ; et dans un triangle, on aurait $AC<AB+BC$.",
    ),
    Item(
        aoc="ratio", difficulty="hard", topic="Multi-step proportion",
        stem="If 3 pens cost 900 F, how much do 7 pens cost?",
        answer="2 100 F", distractors=["1 800 F", "2 700 F", "1 500 F"],
        explanation="One pen costs $900\\div3=300$ F, so seven pens cost $7\\times300=2\\,100$ F. Check by scaling: $\\frac{7}{3}\\times900=2\\,100$. 1 800 F is six pens, 2 700 F is nine pens, and 1 500 F is five pens.",
    ),
    Item(
        aoc="cone", difficulty="hard", topic="Cône coupé par un plan",
        stem="On coupe un cône par un plan parallèle à sa base. Quelle est la forme de la section ?",
        answer="Un cercle", distractors=["Un triangle", "Un rectangle", "Une ellipse"],
        explanation="Un plan parallèle à la base d'un cône coupe la surface latérale selon un cercle, dont le rayon est plus petit que celui de la base. Un triangle apparaîtrait si le plan passait par le sommet, une ellipse si le plan était oblique par rapport à la base, et un rectangle ne correspond à aucune section d'un cône.",
    ),
    Item(
        aoc="angles", difficulty="hard", topic="Angles correspondants",
        stem="Deux droites parallèles sont coupées par une sécante. Un angle mesure 115°. Que vaut l'angle correspondant ?",
        answer='Il vaut aussi 115°, car les angles correspondants sont égaux', distractors=['Il vaut 65°, car les angles correspondants sont supplémentaires', 'Il vaut 180°, car les angles correspondants forment un angle plat', 'Il vaut 95°, car il faut retirer 20°'],
        explanation="Quand deux droites sont parallèles, les angles correspondants sont égaux : l'angle correspondant mesure donc 115°. L'angle supplémentaire vaut $180-115=65$° : c'est l'angle adjacent sur la même droite, pas le correspondant. L'angle plat vaut 180° et ne correspond à aucun des angles de la figure.",
    ),
    Item(
        aoc="integers", difficulty="hard", topic="Integer division and remainder",
        stem="A number leaves remainder 3 when divided by 7 and remainder 2 when divided by 5. Which number works?",
        answer="$17$", distractors=["$21$", "$10$", "$24$"],
        explanation="Test the answer: $17=2\\times7+3$ gives remainder 3, and $17=3\\times5+2$ gives remainder 2, so 17 satisfies both conditions. $21$ is a multiple of 7 (remainder 0), $10$ is a multiple of 5 (remainder 0), and $24$ gives remainder 3 with 7 but remainder 4 with 5.",
    ),
    Item(
        aoc="sets", difficulty="hard", topic="Probability with a complement",
        stem="A die is rolled once. What is the probability of not getting a 6?",
        answer="$\\frac{5}{6}$", distractors=["$\\frac{1}{6}$", "$\\frac{1}{2}$", "$\\frac{5}{5}$"],
        explanation="A fair die has 6 equally likely outcomes, and one of them is 6. The complement rule gives $1-\\frac{1}{6}=\\frac{5}{6}$ for not rolling a 6: five outcomes (1, 2, 3, 4, 5) qualify. $\\frac{1}{6}$ is the probability of rolling a 6 itself, and $\\frac{1}{2}$ ignores that the outcomes are not split evenly.",
    ),
    Item(
        aoc="ratio", difficulty="hard", topic="Compound percentage",
        stem="A price of 500 F is increased by 10 % and then decreased by 10 %. What is the final price?",
        answer="$495$ F", distractors=["$500$ F", "$490$ F", "$505$ F"],
        explanation="After the rise: $500\\times1{,}1=550$ F. After the fall: $550\\times0{,}9=495$ F. The two percentages do not undo each other, because the 10 % fall applies to the larger amount. $500$ F assumes they cancel exactly, $490$ F applies the decrease first and $505$ F adds both percentages.",
    ),
    Item(
        aoc="cube", difficulty="hard", topic="Arêtes et sommets",
        stem="Combien de sommets et d'arêtes possède un pavé droit ?",
        answer="8 sommets et 12 arêtes", distractors=["6 sommets et 8 arêtes", "12 sommets et 8 arêtes", "8 sommets et 6 arêtes"],
        explanation="Un pavé droit a 8 sommets, car il a deux faces horizontales rectangulaires de 4 coins chacune : $4+4=8$. Il a 12 arêtes : 4 sur la face du dessus, 4 sur celle du dessous et 4 verticales. Confondre sommets, arêtes et faces donne les autres réponses.",
    ),
    Item(
        aoc="integers", difficulty="hard", topic="Comparing negative powers",
        stem="Which is smaller: $-2^4$ or $(-2)^4$?",
        answer="$ -2^4$", distractors=["$(-2)^4$", "They are equal", "Neither can be compared"],
        explanation="In $-2^4$ the exponent applies to 2 only, so $-2^4=-(16)=-16$. In $(-2)^4$ the base is $-2$, and four negatives multiply to a positive: $(-2)^4=16$. So $-2^4$ is smaller. The brackets decide which number is raised to the power, and $-16<16$.",
    ),
    Item(
        aoc="angles", difficulty="hard", topic="Somme des angles d'un quadrilatère",
        stem="Trois angles d'un quadrilatère mesurent 85°, 95° et 110°. Combien mesure le quatrième ?",
        answer="$70$°", distractors=["$90$°", "$80$°", "$110$°"],
        explanation="La somme des angles d'un quadrilatère vaut $360$°. On additionne les trois connus : $85+95+110=290$, puis on complète : $360-290=70$°. $90$° supposerait un angle droit, $80$° vient d'une erreur de 10 et $110$° répéterait un angle déjà connu.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Ratio with a difference",
        stem="Two numbers are in the ratio $3:7$ and their difference is 48. What is the larger number?",
        answer="$84$", distractors=["$36$", "$120$", "$112$"],
        explanation="The difference between the parts is $7-3=4$ parts, and those 4 parts are worth 48, so one part is $48\\div4=12$. The larger number is 7 parts: $7\\times12=84$, and the smaller is $3\\times12=36$. Check: $84-36=48$. 36 is the smaller number and 120 is their sum.",
    ),
    Item(
        aoc="sets", difficulty="competition", topic="Two-way counting with three groups",
        stem="In a survey, 12 people like tea only, 9 like coffee only, 5 like both, and 4 like neither. How many people were surveyed?",
        answer="$30$", distractors=["$26$", "$21$", "$35$"],
        explanation="Add every region exactly once: tea only 12, coffee only 9, both 5, neither 4, giving $12+9+5+4=30$. $26$ forgets the four people who like neither, $21$ forgets both the overlap and the outside group, and $35$ counts the 5 people twice.",
    ),
    Item(
        aoc="cone", difficulty="competition", topic="Cône et agrandissement",
        stem="On multiplie par 3 le rayon d'un cône en gardant la même hauteur. Par combien le volume est-il multiplié ?",
        answer="$9$", distractors=["$3$", "$27$", "$6$"],
        explanation="Le volume du cône est $\\frac{1}{3}\\pi r^2 h$. Si le rayon devient $3r$, le volume devient $\\frac{1}{3}\\pi(3r)^2h=\\frac{1}{3}\\pi\\times9r^2h$, soit 9 fois le volume initial : c'est le rayon au carré qui produit ce facteur. $3$ ne tiendrait compte que du rayon sans le carré, $27$ correspondrait à une arête de cube et $6$ est le nombre de faces d'un cube.",
    ),
    Item(
        aoc="integers", difficulty="competition", topic="Consecutive integers",
        stem="The sum of three consecutive integers is $-18$. What is the largest of them?",
        answer="$ -5$", distractors=["$-7$", "$-6$", "$-4$"],
        explanation="The middle consecutive integer is always the mean: $-18\\div3=-6$. The three integers are $-7$, $-6$ and $-5$, whose sum is $-18$, and the largest is $-5$. $-7$ is the smallest, $-6$ the middle one, and $-4$ would make the sum $-15$.",
    ),
    Item(
        aoc="lines", difficulty="competition", topic="Distance sur une droite graduée",
        stem="Sur une droite graduée, A a pour abscisse $-3$ et B pour abscisse $5$. Combien mesure $AB$ ?",
        answer="$8$", distractors=["$2$", "$-8$", "$15$"],
        explanation="La distance entre deux points d'abscisses $a$ et $b$ vaut $|b-a|$ : ici $|5-(-3)|=|8|=8$. On peut aussi compter les graduations de $-3$ à $0$ (3 unités) puis de $0$ à $5$ (5 unités), soit $3+5=8$. $2$ soustrait les abscisses sans valeur absolue, et une distance ne peut pas être négative.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Speed and time",
        stem="A cyclist rides at 18 km/h for 2 h 30 min. How far does she travel?",
        answer="$45$ km", distractors=["$36$ km", "$54$ km", "$40$ km"],
        explanation="Convert the time to hours: 2 h 30 min $=2{,}5$ h. Distance is speed times time: $18\\times2{,}5=45$ km. 36 km uses only 2 hours, 54 km uses 3 hours, and 40 km comes from treating 30 minutes as a quarter of an hour.",
    ),
    Item(
        aoc="angles", difficulty="competition", topic="Angles et horloge",
        stem="Quelle est la mesure de l'angle entre les aiguilles d'une horloge à 3 h exactement ?",
        answer="$90$°", distractors=["$30$°", "$120$°", "$180$°"],
        explanation="Le cadran est partagé en 12 secteurs de $360\\div12=30$° chacun. À 3 h, l'aiguille des heures est sur le 3 et celle des minutes sur le 12 : il y a 3 secteurs entre elles, soit $3\\times30=90$°. $30$° correspond à un secteur, $120$° à 4 secteurs et $180$° à 6 secteurs.",
    ),
])

GRADE7["final"] = Phase("Grade 7 — MYP 2", "final", [
    Item(
        aoc="ratio", difficulty="competition", topic="Ratio and percentage together",
        stem="A jacket is marked 25 % off and its sale price is 1 500 F. What was its original price?",
        answer="2 000 F", distractors=["1 875 F", "1 125 F", "1 800 F"],
        explanation="A 25 % discount means the sale price is 75 % of the original: $0{,}75\\times P=1\\,500$, so $P=1\\,500\\div0{,}75=2\\,000$ F. Check: 25 % of 2 000 is 500, and $2\\,000-500=1\\,500$. 1 875 F adds 25 % of the sale price instead of removing it from the original, and 1 125 F removes 25 % of 1 500.",
    ),
    Item(
        aoc="sets", difficulty="competition", topic="Venn reasoning backwards",
        stem="In a class, 24 pupils play chess or draughts. 15 play chess, 16 play draughts. How many play both?",
        answer="$7$", distractors=["$8$", "$9$", "$1$"],
        explanation="The union formula is $|C\\cup D|=|C|+|D|-|C\\cap D|$. Substitute: $24=15+16-|C\\cap D|$, so $|C\\cap D|=31-24=7$. Check the regions: $15-7=8$ play chess only, $16-7=9$ play draughts only, and $8+9+7=24$. $8$ is the chess-only group and $9$ the draughts-only group.",
    ),
    Item(
        aoc="integers", difficulty="hard", topic="Integer expression",
        stem="What is $(-2)^3-(-3)^2$?",
        answer="$ -17$", distractors=["$1$", "$-1$", "$17$"],
        explanation="Compute each power separately. $(-2)^3=-8$ because three negatives give a negative. $(-3)^2=9$ because two negatives give a positive. Then $-8-9=-17$. $1$ comes from $-8+9$, which changes the subtraction to an addition, and $17$ loses the minus sign.",
    ),
    Item(
        aoc="cube", difficulty="competition", topic="Rapport de volumes",
        stem="Deux cubes ont des arêtes de 3 cm et 6 cm. Quel est le rapport de leurs volumes ?",
        answer="$1:8$", distractors=["$1:2$", "$1:4$", "$1:6$"],
        explanation="Les volumes sont $3^3=27$ cm³ et $6^3=216$ cm³. Le rapport est $27:216$, soit $1:8$ après division par 27. Le rapport des arêtes est $1:2$, celui des aires $1:4$ ; le volume varie comme le cube du rapport des longueurs, donc $2^3=8$.",
    ),
    Item(
        aoc="angles", difficulty="competition", topic="Angles inscrits et angle au centre",
        stem="Dans un cercle, un angle au centre mesure 96°. Combien mesure l'angle inscrit qui intercepte le même arc ?",
        answer="$48$°", distractors=["$192$°", "$96$°", "$84$°"],
        explanation="L'angle inscrit qui intercepte le même arc que l'angle au centre mesure la moitié de celui-ci : $96\\div2=48$°. $192$° double au lieu de diviser, $96$° suppose les deux angles égaux, et $84$° vient de $180-96$.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Mixing ratios",
        stem="A juice mix uses concentrate and water in the ratio $1:4$. How much concentrate is needed to make 2 litres of juice?",
        answer="$0{,}4$ L", distractors=["$0{,}5$ L", "$1{,}6$ L", "$0{,}25$ L"],
        explanation="The mix has $1+4=5$ equal parts and the total is 2 litres, so one part is $2\\div5=0{,}4$ litre. The concentrate is 1 part, so 0,4 L, and the water is 4 parts, $4\\times0{,}4=1{,}6$ L. Check: $0{,}4+1{,}6=2$ L. 1,6 L is the water, 0,5 L assumes an equal split and 0,25 L assumes a 1:7 mix.",
    ),
    Item(
        aoc="lines", difficulty="competition", topic="Segments et inégalité triangulaire",
        stem="Trois segments mesurent 4 cm, 5 cm et 10 cm. Peut-on construire un triangle avec ces trois longueurs ?",
        answer="Non, car $4+5<10$", distractors=["Oui, car les trois longueurs sont différentes", "Oui, car la somme des deux plus petits est un entier", "Non, car un côté est pair"],
        explanation="Pour construire un triangle, la plus grande longueur doit être strictement inférieure à la somme des deux autres (inégalité triangulaire). Ici $4+5=9<10$ : les deux petits segments ne se rejoignent pas, ils restent à plat. Le fait que les longueurs soient différentes ou qu'un côté soit pair ne change rien à cette condition.",
    ),
    Item(
        aoc="integers", difficulty="competition", topic="Negative numbers in context",
        stem="The temperature falls by 3 °C every hour. It is $-2$ °C at noon. What will it be at 5 p.m.?",
        answer="$ -17$ °C", distractors=["$13$ °C", "$-15$ °C", "$-18$ °C"],
        explanation="From noon to 5 p.m. there are 5 hours, so the temperature falls $5\\times3=15$ °C. Starting at $-2$ °C: $-2-15=-17$ °C. $13$ °C adds the fall instead of subtracting, $-15$ °C forgets the starting temperature, and $-18$ °C counts 6 hours.",
    ),
    Item(
        aoc="cone", difficulty="competition", topic="Volume d'un cône et unités",
        stem="Un cône a un rayon de 10 cm et une hauteur de 9 cm. Quel est son volume en cm³ ? (π ≈ 3,14)",
        answer="$942$ cm³", distractors=["$2\\,826$ cm³", "$282{,}6$ cm³", "$314$ cm³"],
        explanation="Le volume vaut $\\frac{1}{3}\\pi r^2h=\\frac{1}{3}\\times3{,}14\\times100\\times9$. On simplifie : $\\frac{9}{3}=3$, donc $3{,}14\\times100\\times3=942$ cm³. $2\\,826$ cm³ oublie le $\\frac{1}{3}$, $282{,}6$ cm³ divise par 10 et $314$ cm³ oublie la hauteur.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Ratio in geometry",
        stem="The sides of a triangle are in the ratio $3:4:5$ and its perimeter is 60 cm. What is the longest side?",
        answer="$25$ cm", distractors=["$15$ cm", "$20$ cm", "$30$ cm"],
        explanation="The ratio has $3+4+5=12$ equal parts for a perimeter of 60 cm, so one part is $60\\div12=5$ cm. The longest side is 5 parts: $5\\times5=25$ cm; the others are $3\\times5=15$ cm and $4\\times5=20$ cm. Check: $15+20+25=60$. 30 cm would take half the perimeter.",
    ),
    Item(
        aoc="sets", difficulty="competition", topic="Probability of two events",
        stem="Two fair coins are tossed. What is the probability of getting exactly one head?",
        answer="$\\frac{1}{2}$", distractors=["$\\frac{1}{4}$", "$\\frac{3}{4}$", "$\\frac{2}{3}$"],
        explanation="The four equally likely outcomes are HH, HT, TH and TT. Exactly one head occurs in HT and TH, two of the four outcomes: $\\frac{2}{4}=\\frac{1}{2}$. $\\frac{1}{4}$ is one specific outcome, $\\frac{3}{4}$ includes HH, and $\\frac{2}{3}$ would come from counting three outcomes.",
    ),
    Item(
        aoc="angles", difficulty="competition", topic="Angles et parallélogramme",
        stem="Dans un parallélogramme, un angle mesure 65°. Combien mesure l'angle consécutif ?",
        answer="$115$°", distractors=["$65$°", "$295$°", "$125$°"],
        explanation="Dans un parallélogramme, deux angles consécutifs sont supplémentaires : leur somme vaut 180°. L'angle consécutif mesure donc $180-65=115$°. $65$° est l'angle opposé, qui est égal et non consécutif ; $295$° complète à 360° au lieu de 180°, et $125$° se trompe de 10.",
    ),
    Item(
        aoc="integers", difficulty="competition", topic="Divisibility reasoning",
        stem="Which statement about the product of two odd integers is always true?",
        answer="It is odd", distractors=["It is even", "It ends in 5", "It is negative"],
        explanation="An odd number is one more than a multiple of 2, so $(2a+1)(2b+1)=4ab+2a+2b+1$, which is one more than an even number, hence odd. Examples: $3\\times5=15$, $7\\times9=63$. The product has no reason to end in 5 ($3\\times7=21$) and is positive when both are positive.",
    ),
    Item(
        aoc="cube", difficulty="competition", topic="Surface et volume",
        stem="Un cube a une aire totale de 150 cm². Quelle est la longueur de son arête ?",
        answer="$5$ cm", distractors=["$25$ cm", "$6$ cm", "$10$ cm"],
        explanation="L'aire totale d'un cube vaut $6a^2$, où $a$ est l'arête. Donc $6a^2=150$, $a^2=25$ et $a=5$ cm. $25$ cm est $a^2$ et non $a$, $6$ cm est le nombre de faces, et $10$ cm divise 150 par 15 au lieu de 6.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Working backwards from a ratio",
        stem="In a bag of red and white beads in the ratio $2:7$, there are 28 white beads. How many red beads are there?",
        answer="$8$", distractors=["$98$", "$14$", "$4$"],
        explanation="Seven parts of white correspond to 28 beads, so one part is $28\\div7=4$ beads. Red takes 2 parts: $2\\times4=8$ beads. Check: $8:28=2:7$ after dividing both by 4. 98 reverses the ratio, 14 is 2 parts of 7, and 4 is a single part.",
    ),
    Item(
        aoc="angles", difficulty="competition", topic="Angles dans un cercle",
        stem="Les angles d'un triangle sont dans le rapport $1:2:3$. Quel est le plus grand angle ?",
        answer="$90$°", distractors=["$30$°", "$60$°", "$120$°"],
        explanation="La somme des angles vaut 180° et le rapport compte $1+2+3=6$ parts, donc une part vaut $180\\div6=30$°. Les angles mesurent $30$°, $60$° et $3\\times30=90$°. Le plus grand est donc 90°, et $30+60+90=180$ confirme le calcul.",
    ),
    Item(
        aoc="integers", difficulty="competition", topic="Sign rules in a chain",
        stem="What is the sign of the product $(-1)\\times(-2)\\times(-3)\\times(-4)\\times(-5)$?",
        answer="Negative", distractors=["Positive", "Zero", "It depends on the order"],
        explanation="There are five negative factors, and each pair of negatives gives a positive product. Four factors cancel in pairs, leaving a single negative factor, so the product is negative: $(-1)\\times(-2)\\times(-3)\\times(-4)\\times(-5)=-120$. An odd number of negative factors always gives a negative result, independent of the order.",
    ),
    Item(
        aoc="sets", difficulty="competition", topic="Expected count",
        stem="A spinner has 8 equal sectors numbered 1 to 8. It is spun 40 times. About how many times should it land on a multiple of 4?",
        answer="$10$", distractors=["$5$", "$20$", "$8$"],
        explanation="The multiples of 4 from 1 to 8 are 4 and 8, so 2 of the 8 sectors qualify. The probability is $\\frac{2}{8}=\\frac{1}{4}$, and in 40 spins the expected count is $40\\times\\frac{1}{4}=10$. $5$ uses a $\\frac{1}{8}$ probability, $20$ assumes half the sectors and $8$ confuses the sector count with the number of spins.",
    ),
    Item(
        aoc="lines", difficulty="competition", topic="Construction et milieu",
        stem="Sur une droite, A, B et C sont alignés dans cet ordre et M est le milieu de $[AB]$. Si $AB=10$ cm et $BC=6$ cm, combien mesure $MC$ ?",
        answer="$11$ cm", distractors=["$5$ cm", "$8$ cm", "$16$ cm"],
        explanation="Comme M est le milieu de $[AB]$, $MB=AB\\div2=10\\div2=5$ cm. Le point B est entre M et C, donc $MC=MB+BC=5+6=11$ cm. $5$ cm est seulement $MB$, $8$ cm oublie la moitié de $AB$ et $16$ cm additionne $AB$ et $BC$.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Rate comparison",
        stem="Car A covers 150 km in 2 hours; car B covers 210 km in 3 hours. Which car is faster?",
        answer="Car A, at 75 km/h", distractors=["Car B, at 70 km/h", "They travel at the same speed", "Car B, at 105 km/h"],
        explanation="Compare speeds, not distances. Car A: $150\div2=75$ km/h. Car B: $210\div3=70$ km/h. Car A is faster by 5 km/h. Car B covers more ground, but it also has more time, which is exactly why the distances must be divided by the times before comparing.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Ratio et vitesse moyenne",
        stem='Une voiture parcourt 150 km en 2 heures, une autre 210 km en 3 heures. Laquelle roule le plus vite, et de combien ?',
        answer='La première, de 5 km/h', distractors=['La seconde, de 5 km/h', 'La seconde, de 20 km/h', 'Les deux à la même vitesse'],
        explanation="On compare les vitesses moyennes, pas les distances. La première roule à $150\\div2=75$ km/h et la seconde à $210\\div3=70$ km/h. C'est donc la première qui va le plus vite, de $75-70=5$ km/h. Comparer seulement les distances (210 > 150) fait choisir la seconde, alors qu'elle roule plus longtemps pour aller plus loin.",
    ),
])

GRADE7["tie_breaker"] = Phase("Grade 7 — MYP 2", "tie_breaker", [
    Item(
        aoc="ratio", difficulty="competition", topic="Ratio and total",
        stem="Two numbers are in the ratio $5:4$ and their sum is 81. What is the larger number?",
        answer="$45$", distractors=["$36$", "$40$", "$50$"],
        explanation="The ratio has $5+4=9$ equal parts for a total of 81, so one part is $81\\div9=9$. The larger number is 5 parts: $5\\times9=45$, and the smaller is $4\\times9=36$. Check: $45+36=81$ and $45:36=5:4$. 36 is the smaller number and 40 would give a total of 72.",
    ),
    Item(
        aoc="sets", difficulty="competition", topic="Overlap from a union",
        stem="In a club of 30 members, 17 play tennis, 14 play badminton and every member plays at least one. How many play both?",
        answer="$1$", distractors=["$0$", "$3$", "$2$"],
        explanation="Since every member plays at least one sport, the union has 30 members. Then $30=17+14-|T\\cap B|$, so $|T\\cap B|=31-30=1$. Check: $16$ play tennis only, $13$ badminton only, $1$ both, and $16+13+1=30$. The overlap cannot be 0, because $17+14=31$ exceeds 30 by exactly one member.",
    ),
    Item(
        aoc="integers", difficulty="competition", topic="Integer equation",
        stem="What is $x$ if $3x-7=-22$?",
        answer="$ -5$", distractors=["$5$", "$-29$", "$-3$"],
        explanation="Add 7 to both sides: $3x=-22+7=-15$. Divide by 3: $x=-5$. Check: $3\\times(-5)-7=-15-7=-22$. Reversing a sign gives 5, subtracting instead of adding 7 gives $-29/3$ territory, and dividing only one side gives $-3$.",
    ),
    Item(
        aoc="angles", difficulty="competition", topic="Angles et rapport",
        stem="Deux angles supplémentaires sont dans le rapport $2:3$. Combien mesure le plus grand ?",
        answer="$108$°", distractors=["$72$°", "$90$°", "$120$°"],
        explanation="Deux angles supplémentaires ont une somme de 180°. Le rapport compte $2+3=5$ parts, donc une part vaut $180\\div5=36$°, et le plus grand angle mesure $3\\times36=108$°. Vérification : $72+108=180$. $72$° est le plus petit angle, $90$° correspondrait à des angles égaux et $120$° ne laisse pas 180° avec le second.",
    ),
    Item(
        aoc="cube", difficulty="competition", topic="Cube et diagonale",
        stem="Quelle est la longueur de la diagonale d'une face d'un cube d'arête 6 cm ?",
        answer="$6\\sqrt{2}$ cm", distractors=["$6$ cm", "$6\\sqrt{3}$ cm", "$12$ cm"],
        explanation="Une face est un carré de côté 6 cm. Sa diagonale se calcule avec Pythagore : $d^2=6^2+6^2=36+36=72$, donc $d=\\sqrt{72}=6\\sqrt{2}$ cm. $6\\sqrt{3}$ est la diagonale du cube dans l'espace (trois dimensions), et $12$ additionne les deux côtés du carré.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Percentage of a percentage",
        stem="In a school, 60 % of pupils are girls, and 25 % of the girls wear glasses. What percentage of all pupils are girls who wear glasses?",
        answer="$15\\,\\%$", distractors=["$85\\,\\%$", "$30\\,\\%$", "$12\\,5\\,\\%$"],
        explanation="The groups multiply: a pupil must first be a girl (60 %) and then wear glasses (25 % of that group), so the share is $0{,}6\\times0{,}25=0{,}15$, that is 15 %. Multiplying 60 by 25 and dividing by 100 gives the same $1\\,500\\div100=15$.",
    ),
    Item(
        aoc="sets", difficulty="competition", topic="Probability with two groups",
        stem="A class has 12 boys and 18 girls. One pupil is chosen at random. What is the probability of choosing a boy?",
        answer="$\\frac{2}{5}$", distractors=["$\\frac{3}{5}$", "$\\frac{12}{18}$", "$\\frac{1}{2}$"],
        explanation="The class has $12+18=30$ pupils, and 12 of them are boys, so the probability is $\\frac{12}{30}=\\frac{2}{5}$ after dividing both parts by 6. $\\frac{3}{5}$ is the probability of choosing a girl, $\\frac{12}{18}$ compares boys to girls rather than to the class, and $\\frac{1}{2}$ assumes an even split.",
    ),
    Item(
        aoc="lines", difficulty="competition", topic="Positions et perpendiculaires",
        stem="Deux droites perpendiculaires à une même troisième droite sont :",
        answer="parallèles entre elles", distractors=["perpendiculaires entre elles", "sécantes en un point de la troisième", "confondues"],
        explanation="Si deux droites sont perpendiculaires à une même droite, elles font chacune un angle de 90° avec elle ; elles ont donc la même direction et ne se coupent jamais : elles sont parallèles. Le cas des droites confondues n'est pas imposé, et deux droites distinctes ne peuvent pas être à la fois parallèles et sécantes.",
    ),
    Item(
        aoc="integers", difficulty="competition", topic="Integer word problem with rate",
        stem="A diver descends 12 m every minute. Starting at the surface, where is she after 40 seconds and after 2 minutes?",
        answer="$ -8$ m and $-24$ m", distractors=["$ -12$ m and $-24$ m", "$ -8$ m and $-12$ m", "$8$ m and $24$ m"],
        explanation="Forty seconds is $\\frac{40}{60}=\\frac{2}{3}$ of a minute, so the descent is $12\\times\\frac{2}{3}=8$ m: the diver is at $-8$ m. Two minutes give $12\\times2=24$ m, so $-24$ m. Using a full minute for 40 seconds would give the wrong first depth, and depths below the surface are negative.",
    ),
    Item(
        aoc="cone", difficulty="competition", topic="Cône : rayon et hauteur",
        stem="Un cône a un volume de 100 cm³ et une hauteur de 12 cm. Quel est le rayon de la base, arrondi au cm près ? (π ≈ 3,14)",
        answer="$2{,}8$ cm", distractors=["$5{,}6$ cm", "$1{,}4$ cm", "$8$ cm"],
        explanation="On part de $V=\\frac{1}{3}\\pi r^2h$, donc $r^2=\\frac{3V}{\\pi h}=\\frac{300}{3{,}14\\times12}=\\frac{300}{37{,}68}\\approx7{,}96$, et $r\\approx\\sqrt{7{,}96}\\approx2{,}8$ cm. $5{,}6$ cm est le diamètre, $1{,}4$ cm la moitié du rayon et $8$ cm vient d'un calcul qui oublie de prendre la racine.",
    ),
    Item(
        aoc="ratio", difficulty="competition", topic="Ratio split with a remainder",
        stem='135 sweets are shared in the ratio $2:3:4$. How many does the largest share receive?',
        answer='60', distractors=['45', '30', '75'],
        explanation='The ratio has $2+3+4=9$ equal parts, so one part is $135\\div9=15$ sweets. The largest share is 4 parts: $4\\times15=60$. Check: $30+45+60=135$. Forty-five is the middle share, thirty the smallest, and seventy-five is five parts.',
    ),
    Item(
        aoc="sets", difficulty="competition", topic="Probability from a two-way table",
        stem='In a class of 20 pupils, 8 walk to school, 7 cycle, 3 do both, and the rest come by bus. How many come by bus?',
        answer='8', distractors=['5', '11', '2'],
        explanation='Pupils who walk or cycle: $8+7-3=12$. The remaining pupils come by bus: $20-12=8$. Five is the walking-only group, eleven would double count the three who do both, and two is the number who cycle only.',
    ),
    Item(
        aoc="integers", difficulty="competition", topic="Integer chain",
        stem='What is $(-2)\\times(-3)+(-15)\\div5$?',
        answer='3', distractors=['-9', '9', '-3'],
        explanation='Do the multiplication and division first: $(-2)\\times(-3)=6$ and $(-15)\\div5=-3$. Then $6+(-3)=3$. Working left to right instead gives a different value, which is exactly why the order of operations matters.',
    ),
    Item(
        aoc="angles", difficulty="competition", topic="Angle sum in a triangle",
        stem='Two angles of a triangle are $52^\\circ$ and $61^\\circ$. What is the third angle?',
        answer='$67^\\circ$', distractors=['$113^\\circ$', '$77^\\circ$', '$47^\\circ$'],
        explanation='The angles of a triangle add to $180^\\circ$. The two known angles give $52+61=113^\\circ$, so the third is $180-113=67^\\circ$. One hundred and thirteen is the sum of the known angles, not the missing one.',
    ),
    Item(
        aoc="lines", difficulty="competition", topic="Midpoint on a number line",
        stem='On a number line, A is at $-6$ and B is at 10. What is the coordinate of the midpoint of $[AB]$?',
        answer='2', distractors=['-8', '4', '-2'],
        explanation='The midpoint is the average of the two coordinates: $\\frac{-6+10}{2}=\\frac{4}{2}=2$. Check the distances: from $-6$ to 2 is 8 units, and from 2 to 10 is also 8 units, so 2 really is halfway.',
    ),
    Item(
        aoc="cube", difficulty="competition", topic="Cube volume scaling",
        stem='A cube of edge 2 cm is placed inside a cube of edge 4 cm. How many of the small cubes fit inside the large one without gaps?',
        answer='8', distractors=['2', '4', '6'],
        explanation='Along each edge the large cube fits $4\\div2=2$ small cubes, and a cube has three dimensions, so the count is $2\\times2\\times2=2^3=8$. Two would only fill one row, four one layer, and six is the number of faces.',
    ),
])
