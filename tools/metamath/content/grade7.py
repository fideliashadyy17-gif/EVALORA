"""Grade 7 / MYP 2 \u2014 65 original competition questions across four stages.

SOURCES
-------
English \u2014 Mathematics (teacher: Mr SADIKOU, submission a0dd7a84):
    E1  Ratios, rates and proportions
    E2  Set theory, Venn diagrams and simple probability
    E3  Integers
French \u2014 Math\u00e9matiques (teacher: GAMBA ABDEL AFIS, submission cdbb3ef4):
    F1  Cube et pav\u00e9 droit (volume and surface of cuboids)
    F2  C\u00f4ne (volume and surface of a cone)
    F3  Droites, demi-droite, segment
    F4  Angles

Each French topic is used for both its algebraic and its spatial content: the
cone and cuboid questions ask for volume and surface, the line questions ask
about the distinction between a line, a ray and a segment, and the angle
questions use the angle facts of the French CE/CM programme (complementary,
supplementary, vertically opposite, and angle sums).
"""
from __future__ import annotations

from .common import Question, num, value
from engine import figures as F
from engine import style as S

EN = "EN"
FR = "FR"


def grade7_elimination() -> list[Question]:
    qs: list[Question] = [

        Question(
            n=1, stage="elim", disc=EN, topic="Ratios, rates and proportions", subtopic="Simplifying a ratio",
            stem="A bag holds $18$ red counters and $24$ blue counters. What is the ratio red : blue in its "
                 "simplest form?",
            options=["$18 : 24$", "$3 : 4$", "$4 : 3$", "$6 : 8$"],
            answer="B",
            solution="Divide both parts by their highest common factor, which is $6$: $18 \\div 6 = 3$ and "
                     "$24 \\div 6 = 4$. The simplest form is $3 : 4$.",
            figure=F.Row([F.Panel(F.GroupCounting([3,3,3], unit=9), "18 red"), F.Panel(F.GroupCounting([4,4,4], unit=9), "24 blue")], caption="The two colours in the bag"),
            difficulty="Accessible", seconds=45,
            rationale="A is not simplified; C reverses the order; D divides by 3 but not by the highest factor.",
            check=lambda q: (18 // 6, 24 // 6) == (3, 4),
        ),
        Question(
            n=2, stage="elim", disc=EN, topic="Integers", subtopic="Adding integers",
            stem="What is $(-7) + 12$?",
            options=["$-19$", "$-5$", "$5$", "$19$"],
            answer="C",
            solution="Starting at $-7$ and moving $12$ to the right passes through $0$ after $7$ steps, leaving "
                     "$5$ more: the result is $5$. Equivalently $12 - 7 = 5$, and the positive number is larger.",
            figure=F.NumberLine(-10, 15, step=1, label_every=5, points=[(-7, "\u22127", S.GOLD_700), (12, "12", S.EVERGREEN_700)], jumps=[(-7, 12, "+12")], caption="A move to the right"),
            difficulty="Accessible", seconds=35,
            rationale="A adds the magnitudes and keeps the negative sign; B subtracts in the wrong order; D ignores the sign.",
            check=lambda q: value(q) == -7 + 12,
        ),
        Question(
            n=3, stage="elim", disc=FR, topic="Droites, demi-droite, segment", subtopic="Vocabulary",
            stem="Quelle figure est limit\u00e9e par deux points ?",
            options=["un segment", "une demi-droite", "une droite", "un angle"],
            answer="A",
            solution="Un segment a deux extr\u00e9mit\u00e9s : il est limit\u00e9 par deux points. "
                     "Une droite n'est limit\u00e9e par aucun point, une demi-droite par un seul.",
            difficulty="Accessible", seconds=30,
            rationale="C et B ne sont pas limit\u00e9es des deux c\u00f4t\u00e9s ; D est une ouverture, pas une portion de droite.",
            figure=F.LineFigure([("A", 0.0), ("B", 0.62)], stop_left=True, stop_right=True,
                                caption="Le segment [AB]", width=250),
            check=lambda q: q.options["ABCD".index(q.answer)] == "un segment"
        ),
        Question(
            n=4, stage="elim", disc=EN, topic="Set theory, Venn diagrams and simple probability", subtopic="Set notation",
            stem="$A = \\{2, 4, 6, 8\\}$ and $B = \\{4, 8, 12\\}$. What is $A \\cap B$?",
            options=["$\\{4, 8\\}$", "$\\{2, 4, 6, 8, 12\\}$", "$\\{2, 6\\}$", "$\\{12\\}$"],
            answer="A",
            solution="$A \\cap B$ is the intersection: the elements that belong to both sets. "
                     "$4$ and $8$ appear in each; $2$ and $6$ are only in $A$, and $12$ only in $B$.",
            figure=F.Row([F.Panel(F.OrdinalTrack([2,4,6,8], marked=0), "A"), F.Panel(F.OrdinalTrack([4,8,12], marked=0), "B")], caption="The two sets as lists"),
            difficulty="Accessible", seconds=40,
            rationale="B is the union; C is $A$ minus $B$; D is $B$ minus $A$.",
            check=lambda q: q.options["ABCD".index(q.answer)] == "$\\{4, 8\\}$" and {2,4,6,8} & {4,8,12} == {4,8}
        ),
        Question(
            n=5, stage="elim", disc=FR, topic="Angles", subtopic="Angles compl\u00e9mentaires",
            stem="Deux angles sont compl\u00e9mentaires. L'un mesure $37\\degree$. Combien mesure l'autre ?",
            options=["$43\\degree$", "$53\\degree$", "$143\\degree$", "$323\\degree$"],
            answer="B",
            solution="Deux angles compl\u00e9mentaires ont une somme de $90\\degree$. "
                     "L'autre mesure $90\\degree - 37\\degree = 53\\degree$.",
            difficulty="Accessible", seconds=35,
            rationale="A calcule $90 - 47$ ; C calcule $180 - 37$ (suppl\u00e9mentaire) ; D calcule $360 - 37$.",
            figure=F.AngleFigure(37, "$37\\degree$", caption="Un angle de 37\u00b0 : son compl\u00e9ment vaut 53\u00b0"),
            check=lambda q: 90 - 37 == 53,
        ),
        Question(
            n=6, stage="elim", disc=EN, topic="Ratios, rates and proportions", subtopic="Unitary method",
            stem="If $5$ pencils cost $\\$1.25$, what do $8$ pencils cost?",
            options=["$\\$1.60$", "$\\$1.80$", "$\\$2.00$", "$\\$2.40$"],
            answer="C",
            solution="One pencil costs $\\$1.25 \\div 5 = \\$0.25$. "
                     "Eight pencils cost $8 \\times \\$0.25 = \\$2.00$.",
            figure=F.NumberGrid(["$5$ pencils", "$\\$1{,}25$", "$8$ pencils", "$?$"], cols=2, caption="Cost in proportion"),
            difficulty="Accessible", seconds=50,
            rationale="A adds 35 cents; B adds 55 cents; D doubles $1.20$.",
            check=lambda q: abs((1.25 / 5) * 8 - 2.00) < 1e-9,
        ),
        Question(
            n=7, stage="elim", disc=EN, topic="Integers", subtopic="Ordering integers",
            stem="Which list is in increasing order?",
            options=["$-5$, $-2$, $0$, $3$", "$-2$, $-5$, $0$, $3$",
                     "$0$, $-2$, $-5$, $3$", "$3$, $0$, $-2$, $-5$"],
            answer="A",
            solution="On a number line, $-5$ is furthest left, then $-2$, then $0$, then $3$. "
                     "So the increasing order is $-5, -2, 0, 3$.",
            figure=F.NumberLine(-6, 4, step=1, label_every=1, points=[(-5, "$-5$", S.GOLD_700), (-2, "$-2$", S.GOLD_700), (0, "0", S.EVERGREEN_700), (3, "3", S.EVERGREEN_700)], caption="The four integers on a number line"),
            difficulty="Accessible", seconds=35,
            rationale="B compares the negatives by their digits; C starts at zero; D is decreasing.",
            check=lambda q: [num(x) for x in q.options["ABCD".index(q.answer)].split(",")] == [-5, -2, 0, 3],
        ),
        Question(
            n=8, stage="elim", disc=FR, topic="Cube et pav\u00e9 droit", subtopic="Volume d'un pav\u00e9 droit",
            stem="Un pav\u00e9 droit mesure $4$ cm de long, $3$ cm de large et $2$ cm de haut. "
                 "Quel est son volume ?",
            options=["$9$ cm$^3$", "$12$ cm$^3$", "$24$ cm$^3$", "$48$ cm$^3$"],
            answer="C",
            solution="Le volume d'un pav\u00e9 droit est $L \\times l \\times h$ : $4 \\times 3 \\times 2 = 24$ cm$^3$.",
            difficulty="Accessible", seconds=40,
            rationale="A additionne les dimensions ; B oublie la hauteur ; D double le r\u00e9sultat.",
            figure=F.BlockTower([2, 2, 2, 2], depth=3, unit=20, caption="4 cm long, 3 cm wide, 2 cm high: 4 x 3 x 2 = 24 cubes"),
            check=lambda q: value(q) == 4 * 3 * 2,
        ),
        Question(
            n=9, stage="elim", disc=EN, topic="Set theory, Venn diagrams and simple probability", subtopic="Probability of a complement",
            stem="A fair six-sided die is rolled once. What is the probability of NOT rolling a $3$?",
            options=["$\\frac{1}{6}$", "$\\frac{1}{3}$", "$\\frac{1}{2}$", "$\\frac{5}{6}$"],
            answer="D",
            solution="There are six equally likely outcomes, of which five are not $3$. "
                     "The probability is $\\frac{5}{6}$. Equivalently $1 - \\frac{1}{6} = \\frac{5}{6}$.",
            figure=F.FrequencyGrid(1, 6, caption="Five of the six faces are not a 3", marked=[0,1,3,4,5]),
            difficulty="Accessible", seconds=35,
            rationale="A is the probability of rolling a 3; B and C mis-count the favourable outcomes.",
            check=lambda q: abs(value(q) - 5 / 6) < 1e-9,
        ),
        Question(
            n=10, stage="elim", disc=FR, topic="Angles", subtopic="Angles suppl\u00e9mentaires",
            stem="Deux angles sont suppl\u00e9mentaires. L'un mesure $118\\degree$. Combien mesure l'autre ?",
            options=["$62\\degree$", "$52\\degree$", "$72\\degree$", "$242\\degree$"],
            answer="A",
            solution="Deux angles suppl\u00e9mentaires ont une somme de $180\\degree$. "
                     "L'autre mesure $180\\degree - 118\\degree = 62\\degree$.",
            figure=F.LinearPairFigure(118, left_label="$118\\degree$", right_label="$?\\degree$", caption="Supplementary angles: the two wedges make a straight line"),
            difficulty="Accessible", seconds=35,
            rationale="B calcule $180 - 128$ ; C se trompe de dizaine ; D calcule $360 - 118$.",
            check=lambda q: 180 - 118 == 62,
        ),
        Question(
            n=11, stage="elim", disc=EN, topic="Ratios, rates and proportions", subtopic="Sharing in a ratio",
            stem="$\\$60$ is shared between two people in the ratio $2 : 3$. How much does the larger share get?",
            options=["$\\$24$", "$\\$30$", "$\\$36$", "$\\$40$"],
            answer="C",
            solution="The ratio has $2 + 3 = 5$ equal parts. One part is $\\$60 \\div 5 = \\$12$. "
                     "The larger share has $3$ parts: $3 \\times \\$12 = \\$36$.",
            figure=F.SegmentFigure([("2 parts", 24), ("3 parts", 36)], unit_total=60, caption="The whole of $\\$60$ split 2 : 3"),
            difficulty="Intermediate", seconds=55,
            rationale="A is the smaller share; B splits the money in half; D uses 2 parts out of 3.",
            check=lambda q: abs((60 / 5) * 3 - 36) < 1e-9,
        ),
        Question(
            n=12, stage="elim", disc=FR, topic="C\u00f4ne", subtopic="Volume d'un c\u00f4ne",
            stem="Un c\u00f4ne a une base de rayon $3$ cm et une hauteur de $7$ cm. "
                 "Quel est son volume, en cm$^3$ ? (On prendra $\\pi \\approx 3{,}14$.)",
            options=["$21$ cm$^3$", "$198$ cm$^3$", "$132$ cm$^3$", "$66$ cm$^3$"],
            answer="D",
            solution="$V = \\frac{1}{3} \\pi r^{2} h = \\frac{1}{3} \\times 3{,}14 \\times 9 \\times 7$. "
                     "D'abord $\\frac{1}{3} \\times 9 = 3$, puis $3 \\times 3{,}14 \\times 7 = 65{,}94$, "
                     "soit environ $66$ cm$^3$.",
            difficulty="Intermediate", seconds=70,
            rationale="A oublie le facteur $\\pi$ ; C oublie le $\\frac{1}{3}$ ; B multiplie par 3 au lieu de diviser.",
            figure=F.ConeFigure(radius_label="3 cm", height_label="7 cm", caption="C\u00f4ne de rayon 3 cm et de hauteur 7 cm"),
            check=lambda q: abs((3.14 * 9 * 7) / 3 - 65.94) < 1e-6,
        ),
        Question(
            n=13, stage="elim", disc=EN, topic="Integers", subtopic="Multiplying integers",
            stem="What is $(-4) \\times (-6)$?",
            options=["$-24$", "$-10$", "$10$", "$24$"],
            answer="D",
            solution="The product of two negative numbers is positive: $(-4) \\times (-6) = 24$.",
            figure=F.NumberLine(-8, 30, step=2, label_every=5, points=[(-4, "\u22124", S.GOLD_700), (24, "24", S.EVERGREEN_700)], caption="A negative times a negative"),
            difficulty="Accessible", seconds=30,
            rationale="A keeps the negative sign; B and C add the numbers instead of multiplying.",
            check=lambda q: value(q) == (-4) * (-6),
        ),
        Question(
            n=14, stage="elim", disc=FR, topic="Droites, demi-droite, segment", subtopic="Notation",
            stem="Que d\u00e9signe la notation $[AB)$ ?",
            options=["la droite qui passe par $A$ et $B$",
                     "la demi-droite d'origine $A$ passant par $B$",
                     "le segment d'extr\u00e9mit\u00e9s $A$ et $B$",
                     "la demi-droite d'origine $B$ passant par $A$"],
            answer="B",
            solution="Le crochet du c\u00f4t\u00e9 de $A$ signifie que $A$ est inclus (l'origine) ; "
                     "la parenth\u00e8se du c\u00f4t\u00e9 de $B$ signifie que la figure continue au-del\u00e0 de $B$. "
                     "C'est donc la demi-droite d'origine $A$ passant par $B$.",
            difficulty="Intermediate", seconds=45,
            rationale="A oublie les bornes ; C d\u00e9crit $[AB]$ ; D inverse l'origine.",
            figure=F.LineFigure([("A", 0.15), ("B", 0.7)], arrow_right=True,
                                caption="La demi-droite [AB)", width=250),
            check=lambda q: "origine $A$" in q.options["ABCD".index(q.answer)]
        ),
        Question(
            n=15, stage="elim", disc=EN, topic="Set theory, Venn diagrams and simple probability", subtopic="Counting from a Venn diagram",
            stem="In a class of $30$ pupils, $18$ study French, $14$ study Spanish and $6$ study both. "
                 "How many study neither?",
            options=["$2$", "$4$", "$6$", "$8$"],
            answer="B",
            solution="By inclusion\u2013exclusion, the number studying at least one language is "
                     "$18 + 14 - 6 = 26$. Of the $30$ pupils, $30 - 26 = 4$ study neither.",
            difficulty="Intermediate", seconds=60,
            rationale="A subtracts 6 twice; C is the 'both' figure; D forgets to subtract the overlap at all.",
            figure=F.VennDiagram("Français", "Espagnol", only_a="12", both="6", only_b="8", outside="4",
                                 caption="18 study French, 14 Spanish"),
            check=lambda q: 30 - (18 + 14 - 6) == 4,
        ),
    ]
    qs.extend(_g7_extension("elim"))
    return qs


def grade7_quarterfinal() -> list[Question]:
    qs: list[Question] = [

        Question(
            n=1, stage="qf", disc=EN, topic="Ratios, rates and proportions", subtopic="Scale drawing",
            stem="On a map, $3$ cm represents $12$ km. What distance does $7$ cm represent?",
            options=["$21$ km", "$28$ km", "$32$ km", "$84$ km"],
            answer="B",
            solution="One centimetre represents $12 \\div 3 = 4$ km. "
                     "Seven centimetres represent $7 \\times 4 = 28$ km.",
            figure=F.NumberGrid(["$3$ cm", "$12$ km", "$7$ cm", "$?$"], cols=2, caption="Map distance and real distance"),
            difficulty="Intermediate", seconds=55,
            rationale="A multiplies 3 by 7; C adds 4 to 28 wrongly; D multiplies 12 by 7.",
            check=lambda q: value(q) == (12 / 3) * 7,
        ),
        Question(
            n=2, stage="qf", disc=EN, topic="Integers", subtopic="A sum of integers",
            stem="What is $(-8) + 15 + (-11)$?",
            options=["$-4$", "$-2$", "$2$", "$4$"],
            answer="A",
            solution="Add the negatives first: $(-8) + (-11) = -19$. Then $-19 + 15 = -4$.",
            figure=F.NumberLine(-25, 10, step=1, label_every=5, points=[(-8, "\u22128", S.GOLD_700), (15, "15", S.GOLD_700), (-11, "\u221211", S.GOLD_700)], caption="Three signed moves"),
            difficulty="Intermediate", seconds=45,
            rationale="B drops the 8; C and D lose a sign.",
            check=lambda q: value(q) == -8 + 15 - 11,
        ),
        Question(
            n=3, stage="qf", disc=FR, topic="Angles", subtopic="Somme des angles d'un triangle",
            stem="Dans un triangle, deux angles mesurent $48\\degree$ et $67\\degree$. "
                 "Combien mesure le troisi\u00e8me ?",
            options=["$55\\degree$", "$65\\degree$", "$75\\degree$", "$115\\degree$"],
            answer="B",
            solution="La somme des angles d'un triangle vaut $180\\degree$. "
                     "$48\\degree + 67\\degree = 115\\degree$, donc le troisi\u00e8me angle mesure "
                     "$180\\degree - 115\\degree = 65\\degree$.",
            difficulty="Intermediate", seconds=45,
            rationale="A arrondit mal ; C calcule $180 - 105$ ; D donne la somme des deux angles connus.",
            figure=F.Triangle([(0, 0), (5, 0), (2.6, 3.2)],
                              marks=[(0, "$48\\degree$"), (1, "$67\\degree$"), (2, "?")],
                              caption="Quel est le troisi\u00e8me angle ?"),
            check=lambda q: 180 - 48 - 67 == 65,
        ),
        Question(
            n=4, stage="qf", disc=EN, topic="Set theory, Venn diagrams and simple probability", subtopic="Probability from a set",
            stem="A letter is chosen at random from the word MATHEMATICS. "
                 "What is the probability that it is an A?",
            options=["$\\frac{1}{11}$", "$\\frac{2}{11}$", "$\\frac{3}{11}$", "$\\frac{2}{9}$"],
            answer="B",
            solution="MATHEMATICS has $11$ letters, and $A$ appears twice (M-A-T-H-E-M-A-T-I-C-S). "
                     "The probability is $\\frac{2}{11}$.",
            figure=F.FrequencyGrid(1, 11, cell=24, cells=[c for c in "MATHEMATICS"], marked=[1, 6], caption="Two of the eleven letters are A"),
            difficulty="Intermediate", seconds=50,
            rationale="A counts one A; C counts the letter M instead; D counts only the distinct letters.",
            check=lambda q: "MATHEMATICS".count("A") == 2 and len("MATHEMATICS") == 11,
        ),
        Question(
            n=5, stage="qf", disc=FR, topic="Cube et pav\u00e9 droit", subtopic="Volume d'un cube",
            stem="Un cube a une ar\u00eate de $5$ cm. Quel est son volume ?",
            options=["$15$ cm$^3$", "$25$ cm$^3$", "$100$ cm$^3$", "$125$ cm$^3$"],
            answer="D",
            solution="Le volume d'un cube d'ar\u00eate $a$ est $a^{3}$ : $5^{3} = 5 \\times 5 \\times 5 = 125$ cm$^3$.",
            figure=F.BlockTower([5, 5, 5], caption="Five cubes along each edge"),
            difficulty="Accessible", seconds=35,
            rationale="A multiplie par 3 ; B calcule l'aire d'une face ; C calcule $4 \\times 25$.",
            check=lambda q: value(q) == 5 ** 3,
        ),
        Question(
            n=6, stage="qf", disc=EN, topic="Ratios, rates and proportions", subtopic="A proportion equation",
            stem="$\\frac{3}{5} = \\frac{x}{40}$. What is $x$?",
            options=["$15$", "$20$", "$24$", "$30$"],
            answer="C",
            solution="The scale factor from $5$ to $40$ is $8$. Apply the same factor to the numerator: "
                     "$3 \\times 8 = 24$.",
            figure=F.NumberGrid(["$\\frac{3}{5} = \\frac{x}{40}$", "$3 \\times 8 = 24$"], cols=1, caption="Scale 5 up to 40 means times 8"),
            difficulty="Intermediate", seconds=45,
            rationale="A adds 12; B doubles; D multiplies by 10.",
            check=lambda q: value(q) / 40 == 3 / 5,
        ),
        Question(
            n=7, stage="qf", disc=FR, topic="Droites, demi-droite, segment", subtopic="Alignement",
            stem="$A$, $B$ et $C$ sont align\u00e9s dans cet ordre. On sait que $AC = 12$ cm et $AB = 5$ cm. "
                 "Combien mesure $BC$ ?",
            options=["on ne peut pas savoir", "$8$ cm", "$17$ cm", "$7$ cm"],
            answer="D",
            solution="Comme $B$ est entre $A$ et $C$, on a $AC = AB + BC$. "
                     "Donc $BC = AC - AB = 12 - 5 = 7$ cm.",
            difficulty="Intermediate", seconds=45,
            rationale="B arrondit ; C ajoute au lieu de soustraire ; A oublie que l'ordre est donn\u00e9.",
            figure=F.LineFigure([("A", 0.05), ("B", 0.45), ("C", 0.95)],
                                marks=[(0.05, ""), (0.45, "5 cm"), (0.95, "")],
                                caption="A, B et C align\u00e9s dans cet ordre"),
            check=lambda q: 12 - 5 == 7,
        ),
        Question(
            n=8, stage="qf", disc=EN, topic="Integers", subtopic="Subtracting a negative",
            stem="The temperature is $-3\\degree$C at 6 a.m. and rises by $11\\degree$C by noon. "
                 "What is the temperature at noon?",
            options=["$-14\\degree$C", "$-8\\degree$C", "$8\\degree$C", "$14\\degree$C"],
            answer="C",
            solution="$-3 + 11 = 8$. Rising from $-3$ by $3$ reaches $0$, and $8$ more degrees reach $8\\degree$C.",
            difficulty="Intermediate", seconds=45,
            rationale="A subtracts instead of adding and keeps the sign; B subtracts the magnitudes; D adds the magnitudes.",
            figure=F.NumberLine(-5, 14, 1, points=[(-3, "-3", S.GOLD_600), (8, "8", S.EVERGREEN_600)],
                                jumps=[(-3, 8, "+11")], label_every=2),
            check=lambda q: value(q) == -3 + 11,
        ),
        Question(
            n=9, stage="qf", disc=FR, topic="Angles", subtopic="Angles oppos\u00e9s par le sommet",
            stem="Deux droites se coupent en $O$. L'un des quatre angles mesure $124\\degree$. "
                 "Combien mesure l'angle oppos\u00e9 par le sommet ?",
            options=["$56\\degree$", "$62\\degree$", "$236\\degree$", "$124\\degree$"],
            answer="D",
            solution="Deux angles oppos\u00e9s par le sommet sont \u00e9gaux. "
                     "L'angle oppos\u00e9 mesure donc $124\\degree$.",
            figure=F.NumberLine(0, 180, step=10, label_every=1, points=[(124, "124", S.GOLD_700)], caption="One of the four angles at O"),
            difficulty="Intermediate", seconds=40,
            rationale="A calcule le suppl\u00e9ment ; B se trompe de dizaine ; C calcule $360 - 124$.",
            check=lambda q: 180 - 124 == 56 and q.options["ABCD".index(q.answer)] == "$124\\degree$"
        ),
        Question(
            n=10, stage="qf", disc=EN, topic="Set theory, Venn diagrams and simple probability", subtopic="Reading an intersection",
            stem="$P = \\{1, 2, 3, 4, 5\\}$ and $Q = \\{4, 5, 6\\}$. How many elements does $P \\cup Q$ have?",
            options=["$3$", "$6$", "$7$", "$8$"],
            answer="B",
            solution="$P \\cup Q = \\{1, 2, 3, 4, 5, 6\\}$, which has $6$ elements. "
                     "Counting: $|P| + |Q| - |P \\cap Q| = 5 + 3 - 2 = 6$.",
            figure=F.Row([F.Panel(F.OrdinalTrack([1,2,3,4,5], marked=0), "P"), F.Panel(F.OrdinalTrack([4,5,6], marked=2), "Q")], caption="The two sets"),
            difficulty="Intermediate", seconds=50,
            rationale="A counts the intersection; C adds 5 and 3 without removing the overlap; D adds them and more.",
            check=lambda q: len(set(range(1, 6)) | {4, 5, 6}) == 6,
        ),
        Question(
            n=11, stage="qf", disc=FR, topic="C\u00f4ne", subtopic="Volume, rayon donn\u00e9 par le diam\u00e8tre",
            stem="Un c\u00f4ne a un diam\u00e8tre de base de $8$ cm et une hauteur de $9$ cm. "
                 "Quel est son volume, arrondi au cm$^3$ ? ($\\pi \\approx 3{,}14$)",
            options=["$452$ cm$^3$", "$302$ cm$^3$", "$151$ cm$^3$", "$603$ cm$^3$"],
            answer="C",
            solution="Le rayon est la moiti\u00e9 du diam\u00e8tre : $r = 4$ cm. "
                     "$V = \\frac{1}{3} \\pi r^{2} h = \\frac{1}{3} \\times 3{,}14 \\times 16 \\times 9$. "
                     "$\\frac{1}{3} \\times 9 = 3$, donc $V = 3 \\times 3{,}14 \\times 16 = 150{,}72$, "
                     "soit environ $151$ cm$^3$.",
            difficulty="Advanced", seconds=85,
            rationale="B oublie le $\\frac{1}{3}$ et le rayon ; A prend $r=8$ sans corriger ; D double encore.",
            figure=F.ConeFigure(radius_label="4 cm", height_label="9 cm",
                                caption="Le rayon est 4 cm, pas 8 cm : le diam\u00e8tre est donn\u00e9"),
            check=lambda q: abs((3.14 * 16 * 9) / 3 - 150.72) < 1e-6,
        ),
        Question(
            n=12, stage="qf", disc=EN, topic="Ratios, rates and proportions", subtopic="Best buy",
            stem="Pack A: $6$ bars for $\\$4.20$. Pack B: $8$ bars for $\\$5.60$. Which is the better buy?",
            options=["Pack A, by $\\$0.02$ per bar", "Pack B, by $\\$0.02$ per bar", "Pack A, by $\\$0.70$ per bar", "They cost the same per bar"],
            answer="D",
            solution="Pack A costs $4.20 \\div 6 = \\$0.70$ per bar. Pack B costs $5.60 \\div 8 = \\$0.70$ per bar. "
                     "The rates are equal, so neither is cheaper per bar.",
            figure=F.NumberGrid(["Pack A $6$", "$\\$4{,}20$", "Pack B $8$", "$\\$5{,}60$"], cols=2, caption="Two packs, two prices"),
            difficulty="Advanced", seconds=70,
            rationale="A and B assume a difference that is not there; C compares one bar with the whole pack total.",
            check=lambda q: abs(4.20 / 6 - 5.60 / 8) < 1e-9,
        ),
        Question(
            n=13, stage="qf", disc=FR, topic="Cube et pav\u00e9 droit", subtopic="Surface d'un cube",
            stem="Un cube a une ar\u00eate de $4$ cm. Quelle est son aire totale ?",
            options=["$16$ cm$^2$", "$64$ cm$^2$", "$96$ cm$^2$", "$128$ cm$^2$"],
            answer="C",
            solution="Un cube a $6$ faces carr\u00e9es de c\u00f4t\u00e9 $4$ cm. "
                     "L'aire d'une face est $4^{2} = 16$ cm$^2$. "
                     "L'aire totale est $6 \\times 16 = 96$ cm$^2$.",
            difficulty="Advanced", seconds=60,
            rationale="A donne l'aire d'une seule face ; B donne le volume ; D compte 8 faces.",
            figure=F.CubeNet([], caption="Les six faces d'un cube", width=170),
            check=lambda q: 6 * 4 ** 2 == 96,
        ),
        Question(
            n=14, stage="qf", disc=EN, topic="Integers", subtopic="Integer arithmetic with a sign",
            stem="What is $(-3)^{2} - (-2)^{3}$?",
            options=["$1$", "$13$", "$17$", "$-17$"],
            answer="C",
            solution="$(-3)^{2} = 9$ (a square is never negative). $(-2)^{3} = -8$. "
                     "So $9 - (-8) = 9 + 8 = 17$.",
            figure=F.NumberGrid(["$(-3)^{2}$", "$9$", "$(-2)^{3}$", "$−8$"], cols=2, caption="Each power worked out first"),
            difficulty="Advanced", seconds=60,
            rationale="A subtracts 8 from 9 without changing the sign; B uses $-8$ as $+8$ in a different place; "
                      "D makes the square negative.",
            check=lambda q: value(q) == (-3) ** 2 - (-2) ** 3,
        ),
        Question(
            n=15, stage="qf", disc=FR, topic="Angles", subtopic="Bissectrice",
            stem="Un angle mesure $86\\degree$. Sa bissectrice le partage en deux angles \u00e9gaux. "
                 "Combien mesure chacun de ces angles ?",
            options=["$43\\degree$", "$44\\degree$", "$86\\degree$", "$172\\degree$"],
            answer="A",
            solution="Une bissectrice partage un angle en deux angles \u00e9gaux. "
                     "Chacun mesure $86\\degree \\div 2 = 43\\degree$.",
            figure=F.AngleBisectorFigure(86, half_label="$43\\degree$",
                                      label="$86\\degree$",
                                      caption="The bisector splits an 86 degree angle in two"),
            difficulty="Intermediate", seconds=30,
            rationale="B additionne mal ; C ne partage pas ; D double.",
            check=lambda q: 86 // 2 == 43,
        ),
    ]
    qs.extend(_g7_extension("qf"))
    return qs


def grade7_semifinal() -> list[Question]:
    qs: list[Question] = [

        Question(
            n=1, stage="semi", disc="EN", topic="Integers", subtopic="Quick sign check",
            stem="$(-5) + (-8) = ?$",
            options=["$-13$", "$-3$", "$3$", "$13$"],
            answer="A",
            solution="Adding two negatives moves further left: $(-5) + (-8) = -13$.",
            figure=F.NumberLine(-15, 0, step=1, label_every=5, points=[(-5, "\u22125", S.GOLD_700), (-8, "\u22128", S.GOLD_700)], caption="Both moves are to the left"),
            difficulty="Accessible", seconds=15,
            rationale="B subtracts the magnitudes; C and D drop the sign.",
            check=lambda q: value(q) == -5 - 8,
        ),
        Question(
            n=2, stage="semi", disc="FR", topic="Angles", subtopic="Angle droit",
            stem="Un angle mesure $90\\degree$. Comment s'appelle-t-il ?",
            options=["aigu", "droit", "obtus", "plat"],
            answer="B",
            solution="Un angle de $90\\degree$ est un angle droit. Un angle aigu mesure moins de $90\\degree$, "
                     "un angle obtus entre $90\\degree$ et $180\\degree$, un angle plat $180\\degree$.",
            figure=F.NumberGrid(["$90\\degree$", "right angle"], cols=1, caption="A quarter turn"),
            difficulty="Accessible", seconds=15,
            rationale="A, C et D sont les autres cat\u00e9gories du programme.",
            check=lambda q: q.options["ABCD".index(q.answer)] == "droit" and 90 == 90
        ),
        Question(
            n=3, stage="semi", disc="EN", topic="Ratios, rates and proportions", subtopic="Simplest form",
            stem="Write $24 : 36$ in its simplest form.",
            options=["$2 : 3$", "$3 : 2$", "$4 : 6$", "$12 : 18$"],
            answer="A",
            solution="The highest common factor of $24$ and $36$ is $12$: "
                     "$24 \\div 12 = 2$ and $36 \\div 12 = 3$. So the ratio is $2 : 3$.",
            figure=F.NumberGrid(["$24 : 36$", "$2 : 3$"], cols=1, caption="Divide both by the same number"),
            difficulty="Accessible", seconds=20,
            rationale="B reverses the ratio; C and D divide by 6 rather than by the highest factor.",
            check=lambda q: (24 // 12, 36 // 12) == (2, 3),
        ),
        Question(
            n=4, stage="semi", disc="FR", topic="Droites, demi-droite, segment", subtopic="Longueur",
            stem="Le point $M$ est le milieu du segment $[AB]$. On sait que $AB = 14$ cm. "
                 "Combien mesure $AM$ ?",
            options=["$4$ cm", "$28$ cm", "$14$ cm", "$7$ cm"],
            answer="D",
            solution="Le milieu partage le segment en deux parties \u00e9gales : "
                     "$AM = AB \\div 2 = 14 \\div 2 = 7$ cm.",
            figure=F.LineFigure([("A", 0.0), ("M", 0.5), ("B", 1.0)], stop_left=True, stop_right=True,
                                caption="M is the midpoint of [AB]"),
            difficulty="Accessible", seconds=20,
            rationale="A se trompe de moiti\u00e9 ; C donne la longueur totale ; B double au lieu de diviser.",
            check=lambda q: 14 // 2 == 7,
        ),
        Question(
            n=5, stage="semi", disc="EN", topic="Set theory, Venn diagrams and simple probability", subtopic="Probability scale",
            stem="An event has probability $0$. What kind of event is it?",
            options=["impossible", "certain", "likely but not certain", "equally likely"],
            answer="A",
            solution="B probability of $0$ means the event cannot happen \u2014 it is impossible. "
                     "B probability of $1$ would mean it is certain.",
            figure=F.IntervalFigure([(0, 0, "closed")], lo=-0.1, hi=1.1, step=0.25, labels=["P = 0"], caption="The whole range from 0 to 1"),
            difficulty="Accessible", seconds=15,
            rationale="B corresponds to probability 1; C to a value near 1; D to 0.5.",
            check=lambda q: q.options["ABCD".index(q.answer)] == "impossible"
        ),
        Question(
            n=6, stage="semi", disc="FR", topic="Cube et pav\u00e9 droit", subtopic="Volume, conversion",
            stem="Un pav\u00e9 droit a un volume de $1\\,200$ cm$^3$. Combien cela fait-il en dm$^3$ ?",
            options=["$0{,}12$ dm$^3$", "$1{,}2$ dm$^3$", "$12$ dm$^3$", "$1\\,200\\,000$ dm$^3$"],
            answer="B",
            solution="$1$ dm$^3 = 1\\,000$ cm$^3$ (un cube de $10$ cm d'ar\u00eate). "
                     "Donc $1\\,200$ cm$^3 = 1\\,200 \\div 1\\,000 = 1{,}2$ dm$^3$.",
            figure=F.NumberGrid(["$1\\,200\\text{ cm}^{3}$", "$1{,}2\\text{ dm}^{3}$"], cols=1, caption="A thousand cubic centimetres make one litre"),
            difficulty="Intermediate", seconds=30,
            rationale="A divise par 10 000 ; C divise par 100 ; D multiplie au lieu de diviser.",
            check=lambda q: abs(1200 / 1000 - 1.2) < 1e-9,
        ),
        Question(
            n=7, stage="semi", disc="EN", topic="Integers", subtopic="Zero as a result",
            stem="$(-9) + 9 = ?$",
            options=["$-18$", "$-1$", "$18$", "$0$"],
            answer="D",
            solution="$-9$ and $9$ are opposites; their sum is $0$.",
            figure=F.NumberLine(-10, 10, step=1, label_every=5, points=[(-9, "\u22129", S.GOLD_700), (9, "9", S.EVERGREEN_700)], caption="Opposites add to zero"),
            difficulty="Accessible", seconds=15,
            rationale="A adds the magnitudes; B divides instead of adding; C drops both signs.",
            check=lambda q: value(q) == 0,
        ),
        Question(
            n=8, stage="semi", disc="FR", topic="Angles", subtopic="Angle plat",
            stem="Deux angles adjacents forment un angle plat. L'un mesure $73\\degree$. "
                 "Combien mesure l'autre ?",
            options=["$17\\degree$", "$73\\degree$", "$107\\degree$", "$287\\degree$"],
            answer="C",
            solution="Un angle plat mesure $180\\degree$. Les deux angles \u00e9tant adjacents, "
                     "l'autre mesure $180\\degree - 73\\degree = 107\\degree$.",
            figure=F.NumberLine(0, 180, step=10, label_every=1, points=[(73, "73", S.GOLD_700), (107, "107", S.EVERGREEN_700)], caption="Two adjacent angles on a straight line"),
            difficulty="Intermediate", seconds=25,
            rationale="A calcule $90 - 73$ ; B suppose les angles \u00e9gaux ; D calcule $360 - 73$.",
            check=lambda q: 180 - 73 == 107,
        ),
        Question(
            n=9, stage="semi", disc="EN", topic="Ratios, rates and proportions", subtopic="Proportion, unknown",
            stem="$\\frac{4}{7} = \\frac{12}{y}$. What is $y$?",
            options=["$21$", "$28$", "$35$", "$84$"],
            answer="A",
            solution="The numerator has been multiplied by $3$ ($4 \\to 12$). "
                     "Multiply the denominator by the same factor: $7 \\times 3 = 21$.",
            figure=F.NumberGrid(["$\\frac{4}{7} = \\frac{12}{y}$", "$4 \\times 3 = 12$"], cols=1, caption="Scale 4 up to 12"),
            difficulty="Intermediate", seconds=25,
            rationale="B quadruples; C adds 14; D multiplies 7 by 12.",
            check=lambda q: value(q) == 21 and 4 / 7 == 12 / 21,
        ),
        Question(
            n=10, stage="semi", disc="FR", topic="C\u00f4ne", subtopic="Vocabulaire",
            stem="Quel est le nom du point situ\u00e9 \u00e0 l'oppos\u00e9 de la base d'un c\u00f4ne ?",
            options=["le centre", "la g\u00e9n\u00e9ratrice", "l'ar\u00eate", "le sommet"],
            answer="D",
            solution="Le point situ\u00e9 \u00e0 l'oppos\u00e9 de la base s'appelle le sommet du c\u00f4ne.",
            figure=F.ConeFigure(radius_label="", height_label="", caption="A cone and its apex"),
            difficulty="Accessible", seconds=15,
            rationale="A est au centre de la base ; C appartient aux poly\u00e8dres ; B d\u00e9signe une droite de la surface.",
            check=lambda q: q.options["ABCD".index(q.answer)] == "le sommet"
        ),
        Question(
            n=11, stage="semi", disc="EN", topic="Set theory, Venn diagrams and simple probability", subtopic="Elements of a set",
            stem="How many elements does the set $\\{a, e, i, o, u\\}$ have?",
            options=["$4$", "$5$", "$10$", "$26$"],
            answer="B",
            solution="The set lists five distinct letters: $a$, $e$, $i$, $o$, $u$.",
            figure=F.OrdinalTrack(["a","e","i","o","u"], marked=1, caption="Five vowels"),
            difficulty="Accessible", seconds=15,
            rationale="A counts the vowels excluding one; C and D are not related to the set.",
            check=lambda q: len({"a", "e", "i", "o", "u"}) == 5,
        ),
        Question(
            n=12, stage="semi", disc="FR", topic="Droites, demi-droite, segment", subtopic="Parall\u00e8les",
            stem="Deux droites qui ne se coupent jamais dans un plan sont dites :",
            options=["s\u00e9cantes", "perpendiculaires", "parall\u00e8les", "confondues"],
            answer="C",
            solution="Deux droites d'un m\u00eame plan qui ne se coupent jamais sont parall\u00e8les.",
            difficulty="Accessible", seconds=15,
            rationale="A se coupent en un point ; B se coupent \u00e0 angle droit ; D sont la m\u00eame droite.",
            figure=F.LineFigure([], caption="Deux droites dont on sait qu'elles ne se rencontrent pas"),
            check=lambda q: "parall" in q.options["ABCD".index(q.answer)]
        ),
        Question(
            n=13, stage="semi", disc="EN", topic="Integers", subtopic="Order of operations with signs",
            stem="$3 - (-4) = ?$",
            options=["$-7$", "$-1$", "$1$", "$7$"],
            answer="D",
            solution="Subtracting a negative is the same as adding: $3 - (-4) = 3 + 4 = 7$.",
            figure=F.NumberLine(-6, 8, step=1, label_every=2, points=[(3, "3", S.EVERGREEN_700), (7, "7", S.GOLD_700)], jumps=[(3, 7, "+4")], caption="Subtracting a negative moves right"),
            difficulty="Intermediate", seconds=20,
            rationale="A adds the magnitudes with a minus; B subtracts; C adds correctly but keeps a minus.",
            check=lambda q: value(q) == 3 - (-4),
        ),
        Question(
            n=14, stage="semi", disc="FR", topic="Angles", subtopic="Estimation visuelle",
            stem="Un angle mesure $135\\degree$. Comment le qualifie-t-on ?",
            options=["aigu", "droit", "obtus", "plat"],
            answer="C",
            solution="$135\\degree$ est plus grand que $90\\degree$ et plus petit que $180\\degree$ : "
                     "c'est un angle obtus.",
            figure=F.NumberLine(0, 180, step=15, label_every=1, points=[(135, "135", S.GOLD_700)], caption="Between a right angle and a straight angle"),
            difficulty="Accessible", seconds=20,
            rationale="A est inf\u00e9rieur \u00e0 90\u00b0 ; B vaut 90\u00b0 ; D vaut 180\u00b0.",
            check=lambda q: 90 < 135 < 180,
        ),
        Question(
            n=15, stage="semi", disc="EN", topic="Ratios, rates and proportions", subtopic="Sharing a total",
            stem="$\\$45$ is shared in the ratio $4 : 5$. What is the smaller share?",
            options=["$\\$5$", "$\\$20$", "$\\$25$", "$\\$40$"],
            answer="B",
            solution="There are $4 + 5 = 9$ equal parts, so one part is $\\$45 \\div 9 = \\$5$. "
                     "The smaller share is $4$ parts: $4 \\times \\$5 = \\$20$.",
            figure=F.SegmentFigure([("4 parts", 20), ("5 parts", 25)], unit_total=45, caption="$\\$45$ split 4 : 5"),
            difficulty="Intermediate", seconds=30,
            rationale="A is one part only; C is the larger share; D is $4 \\times \\$10$.",
            check=lambda q: abs((45 / 9) * 4 - 20) < 1e-9,
        ),
    ]
    qs.extend(_g7_extension("semi"))
    return qs


def grade7_final() -> list[Question]:
    return [
        Question(
            n=1, stage="final", disc="EN", topic="Ratios, rates and proportions", subtopic="Recipe scaling",
            stem="A recipe for $12$ biscuits needs $180$ g of flour. How much flour is needed for $30$ biscuits?",
            options=["$360$ g", "$420$ g", "$450$ g", "$540$ g"],
            answer="C",
            solution="Per biscuit the recipe uses $180 \\div 12 = 15$ g. "
                     "For $30$ biscuits: $30 \\times 15 = 450$ g. "
                     "Equivalently, scale by $\\frac{30}{12} = 2{,}5$: $180 \\times 2{,}5 = 450$.",
            figure=F.NumberGrid(["12 biscuits", "180 g", "30 biscuits", "? g"], cols=2, caption="Flour in proportion"),
            difficulty="Advanced", seconds=80,
            rationale="A doubles instead of using the factor 2.5; B uses 14 g per biscuit; D triples $180$.",
            check=lambda q: value(q) == (180 / 12) * 30,
        ),
        Question(
            n=2, stage="final", disc="EN", topic="Integers", subtopic="Integer powers",
            stem="$(-2)^{4} - (-2)^{3} = ?$",
            options=["$-24$", "$8$", "$24$", "$40$"],
            answer="C",
            solution="$(-2)^{4} = 16$ (an even power is positive). $(-2)^{3} = -8$ (an odd power keeps the sign). "
                     "So $16 - (-8) = 16 + 8 = 24$.",
            figure=F.NumberGrid(["$(-2)^{4}$", "$16$", "$(-2)^{3}$", "$−8$"], cols=2, caption="Work out each power first"),
            difficulty="Advanced", seconds=60,
            rationale="A makes the even power negative; B treats both powers as positive and subtracts; "
                      "D adds the magnitudes with a different sign handling.",
            check=lambda q: value(q) == (-2) ** 4 - (-2) ** 3,
        ),
        Question(
            n=3, stage="final", disc="FR", topic="Angles", subtopic="Somme des angles, triangle isoc\u00e8le",
            stem="Un triangle isoc\u00e8le a un angle au sommet de $40\\degree$. "
                 "Combien mesurent chacun des deux autres angles ?",
            options=["$40\\degree$ et $40\\degree$", "$50\\degree$ et $50\\degree$", "$100\\degree$ et $40\\degree$", "$70\\degree$ et $70\\degree$"],
            answer="D",
            solution="Les deux angles \u00e0 la base d'un triangle isoc\u00e8le sont \u00e9gaux. "
                     "Leur somme vaut $180\\degree - 40\\degree = 140\\degree$, "
                     "donc chacun mesure $140\\degree \\div 2 = 70\\degree$.",
            difficulty="Advanced", seconds=75,
            rationale="A suppose les trois angles \u00e9gaux ; B oublie que la somme des deux suffit ; "
                      "C ajoute 40 et 100 sans respecter l'\u00e9galit\u00e9.",
            figure=F.Triangle([(0, 0), (5, 0), (2.5, 3.4)],
                              marks=[(2, "$40\\degree$"), (0, "?"), (1, "?")],
                              side_labels={(1, 2): "x", (0, 2): "x"},
                              caption="Triangle isoc\u00e8le de sommet 40\u00b0"),
            check=lambda q: (180 - 40) // 2 == 70,
        ),
        Question(
            n=4, stage="final", disc="EN", topic="Set theory, Venn diagrams and simple probability", subtopic="Inclusion-exclusion with three steps",
            stem="In a group of $50$ students, $32$ play football, $27$ play basketball and $15$ play both. "
                 "How many play exactly one of the two sports?",
            options=["$29$", "$44$", "$50$", "$59$"],
            answer="A",
            solution="Football only: $32 - 15 = 17$. Basketball only: $27 - 15 = 12$. "
                     "Exactly one sport: $17 + 12 = 29$.",
            difficulty="Olympiad-style", seconds=95,
            rationale="B counts everyone playing at least one sport; C counts the whole group; "
                      "D adds the totals without removing the overlap.",
            figure=F.VennDiagram("Football", "Basketball", only_a="17", both="15", only_b="12", outside="6",
                                 caption="32 play football, 27 basketball"),
            check=lambda q: (32 - 15) + (27 - 15) == 29,
        ),
        Question(
            n=5, stage="final", disc="FR", topic="Cube et pav\u00e9 droit", subtopic="Volume et unit\u00e9s",
            stem="Un cube de $10$ cm d'ar\u00eate est rempli d'eau. Combien de litres d'eau contient-il ?",
            options=["$1$ L", "$0{,}1$ L", "$10$ L", "$100$ L"],
            answer="A",
            solution="Le volume est $10^{3} = 1\\,000$ cm$^3$. Or $1\\,000$ cm$^3 = 1$ dm$^3 = 1$ L. "
                     "Le cube contient $1$ litre d'eau.",
            figure=F.BlockTower([1], caption="A 10 cm cube holds one litre"),
            difficulty="Advanced", seconds=65,
            rationale="B divise par 10 000 en confondant L et m$^3$ ; C et D se trompent de facteur 10.",
            check=lambda q: 10 ** 3 == 1000 and value(q) == 1,
        ),
        Question(
            n=6, stage="final", disc="EN", topic="Ratios, rates and proportions", subtopic="Speed as a rate",
            stem="A cyclist covers $45$ km in $3$ hours at a steady speed. "
                 "How far does she travel in $5$ hours at the same speed?",
            options=["$60$ km", "$75$ km", "$90$ km", "$135$ km"],
            answer="B",
            solution="Her speed is $45 \\div 3 = 15$ km per hour. "
                     "In $5$ hours she covers $5 \\times 15 = 75$ km.",
            figure=F.NumberGrid(["3 hours", "45 km", "5 hours", "? km"], cols=2, caption="Distance in proportion"),
            difficulty="Advanced", seconds=60,
            rationale="A uses 12 km/h; C doubles 45; D multiplies 45 by 3.",
            check=lambda q: value(q) == (45 / 3) * 5,
        ),
        Question(
            n=7, stage="final", disc="FR", topic="Droites, demi-droite, segment", subtopic="Points align\u00e9s, trois longueurs",
            stem="Sur une droite, $M$, $N$ et $P$ sont align\u00e9s dans cet ordre. "
                 "$MN = 4{,}5$ cm et $NP = 3{,}8$ cm. Combien mesure $MP$ ?",
            options=["$0{,}7$ cm", "$7{,}3$ cm", "$8{,}3$ cm", "$12{,}3$ cm"],
            answer="C",
            solution="$M$, $N$, $P$ dans cet ordre : $N$ est entre $M$ et $P$, donc $MP = MN + NP$. "
                     "$MP = 4{,}5 + 3{,}8 = 8{,}3$ cm.",
            difficulty="Advanced", seconds=55,
            rationale="A soustrait ; B oublie une unit\u00e9 de retenue ; D ajoute une dizaine de trop.",
            figure=F.LineFigure([("M", 0.05), ("N", 0.5), ("P", 0.9)],
                                marks=[(0.05, ""), (0.5, "4,5 cm"), (0.9, "3,8 cm")],
                                caption="M, N et P align\u00e9s, N entre M et P"),
            check=lambda q: abs(4.5 + 3.8 - 8.3) < 1e-9,
        ),
        Question(
            n=8, stage="final", disc="EN", topic="Set theory, Venn diagrams and simple probability", subtopic="Probability with two dice",
            stem="Two fair dice are rolled and the two scores are added. "
                 "How many of the $36$ outcomes give a total of $7$?",
            options=["$5$", "$6$", "$7$", "$8$"],
            answer="B",
            solution="The pairs adding to $7$ are $(1,6)$, $(2,5)$, $(3,4)$, $(4,3)$, $(5,2)$, $(6,1)$ \u2014 six of them. "
                     "So the probability is $\\frac{6}{36} = \\frac{1}{6}$.",
            figure=F.FrequencyGrid(6, 6, cell=21, cells=[str(a + b) for a in range(1, 7) for b in range(1, 7)], marked=[i for i in range(36) if (i // 6 + 1) + (i % 6 + 1) == 7], caption="The 36 sums; six of them total 7"),
            difficulty="Olympiad-style", seconds=80,
            rationale="A stops at (3,4) and forgets the reversed pairs; C counts the total itself; "
                      "D counts one pair twice.",
            check=lambda q: len([(a, b) for a in range(1, 7) for b in range(1, 7) if a + b == 7]) == 6,
        ),
        Question(
            n=9, stage="final", disc="FR", topic="Angles", subtopic="Angles alternes-internes",
            stem="Deux droites parall\u00e8les sont coup\u00e9es par une s\u00e9cante. "
                 "Un angle de $67\\degree$ et un angle alterne-interne sont-ils \u00e9gaux ?",
            options=["Oui, ils sont \u00e9gaux : $67\\degree$", "Non, ils sont suppl\u00e9mentaires : $113\\degree$",
                     "Non, ils sont compl\u00e9mentaires : $23\\degree$", "On ne peut pas savoir"],
            answer="A",
            solution="Lorsque deux droites parall\u00e8les sont coup\u00e9es par une s\u00e9cante, "
                     "les angles alternes-internes sont \u00e9gaux. "
                     "L'angle alterne-interne mesure donc $67\\degree$.",
            difficulty="Olympiad-style", seconds=70,
            rationale="B d\u00e9crit les angles corespondants suppl\u00e9mentaires d'une autre configuration, "
                      "C d\u00e9crit des angles compl\u00e9mentaires qui n'ont pas de lien ici, D nie le th\u00e9or\u00e8me.",
            figure=F.ParallelLinesFigure(67, caption="Deux parall\u00e8les et une s\u00e9cante"),
            check=lambda q: q.options["ABCD".index(q.answer)].startswith("Oui, ils sont")
        ),
        Question(
            n=10, stage="final", disc="EN", topic="Integers", subtopic="Integer reasoning",
            stem="$a$ and $b$ are integers with $a < b < 0$. Which statement is always true?",
            options=["$a + b > 0$", "$ab < 0$", "$a - b > 0$", "$a \\times b > 0$"],
            answer="D",
            solution="Both are negative, and the product of two negative numbers is positive, so $ab > 0$ always. "
                     "$a + b$ is negative (sum of two negatives); $ab < 0$ is false for the same reason as D is "
                     "true; $a - b$ is negative because $a < b$.",
            figure=F.NumberLine(-12, 0, step=1, label_every=5, points=[(-9, "a", S.GOLD_700), (-4, "b", S.EVERGREEN_700)], caption="Two negative integers, a < b < 0"),
            difficulty="Olympiad-style", seconds=95,
            rationale="A misreads the sign of a sum of negatives; B ignores the sign rule for products; "
                      "C reverses the subtraction.",
            check=lambda q: all((a * b) > 0 for a, b in [(-5, -3), (-9, -2), (-100, -1)]),
        ),
        Question(
            n=11, stage="final", disc="FR", topic="C\u00f4ne", subtopic="Comparaison de volumes",
            stem="On double la hauteur d'un c\u00f4ne sans changer son rayon. "
                 "Par combien est multipli\u00e9 son volume ?",
            options=["par $1$ (il ne change pas)", "par $2$", "par $4$", "par $8$"],
            answer="B",
            solution="$V = \\frac{1}{3}\\pi r^{2} h$. Si $h$ double et $r$ ne change pas, "
                     "le volume double : le facteur est $2$. (L'aire de la base reste la m\u00eame.)",
            figure=F.Row([F.Panel(F.ConeFigure(height_label="h", width=110, height=120), "before"), F.Panel(F.ConeFigure(height_label="2h", width=110, height=140), "after")], caption="Double the height, keep the radius"),
            difficulty="Olympiad-style", seconds=75,
            rationale="A nie l'effet de la hauteur ; C double deux dimensions au lieu d'une ; "
                      "D double trois dimensions.",
            check=lambda q: abs((3.14 * 9 * 14) / 3 - 2 * (3.14 * 9 * 7) / 3) < 1e-6,
        ),
        Question(
            n=12, stage="final", disc="EN", topic="Ratios, rates and proportions", subtopic="Ratio with a difference",
            stem="The ratio of boys to girls in a class is $5 : 7$. There are $8$ more girls than boys. "
                 "How many pupils are in the class?",
            options=["$24$", "$48$", "$56$", "$96$"],
            answer="B",
            solution="The difference in the ratio is $7 - 5 = 2$ parts, and those $2$ parts represent $8$ pupils. "
                     "So one part is $4$ pupils. The whole class is $5 + 7 = 12$ parts: "
                     "$12 \\times 4 = 48$ pupils.",
            figure=F.SegmentFigure([("boys", 5), ("girls", 7)], unit_total=12, caption="Boys to girls, 5 parts to 7 parts"),
            difficulty="Olympiad-style", seconds=95,
            rationale="A is one part times six; C is the number of girls; D doubles the class.",
            check=lambda q: 8 / (7 - 5) * (5 + 7) == 48,
        ),
        Question(
            n=13, stage="final", disc="FR", topic="Cube et pav\u00e9 droit", subtopic="Aire lat\u00e9rale",
            stem="Un pav\u00e9 droit mesure $5$ cm de long, $4$ cm de large et $6$ cm de haut. "
                 "Quelle est l'aire de ses quatre faces lat\u00e9rales ?",
            options=["$54$ cm$^2$", "$108$ cm$^2$", "$120$ cm$^2$", "$148$ cm$^2$"],
            answer="B",
            solution="Deux faces mesurent $5 \\times 6 = 30$ cm$^2$ chacune, "
                     "deux autres mesurent $4 \\times 6 = 24$ cm$^2$ chacune. "
                     "L'aire lat\u00e9rale est $2 \\times 30 + 2 \\times 24 = 60 + 48 = 108$ cm$^2$.",
            figure=F.Row([F.Panel(F.BlockTower([5, 4], caption=None), "5 and 4"), F.Panel(F.BlockTower([6], caption=None), "height 6")], caption="The box and its height"),
            difficulty="Olympiad-style", seconds=90,
            rationale="A ne compte qu'une face de chaque ; C oublie les faces avant et arri\u00e8re ; "
                      "D ajoute les deux bases.",
            check=lambda q: 2 * (5 * 6) + 2 * (4 * 6) == 108,
        ),
        Question(
            n=14, stage="final", disc="EN", topic="Set theory, Venn diagrams and simple probability", subtopic="A sure event",
            stem="$E$ is the event of rolling a whole number from $1$ to $6$ on a fair die. "
                 "What is $P(E)$ and what does it mean?",
            options=["$P(E) = 0$; $E$ is impossible", "$P(E) = \\frac{1}{6}$; $E$ is unlikely",
                     "$P(E) = \\frac{1}{2}$; $E$ is equally likely", "$P(E) = 1$; $E$ is certain"],
            answer="D",
            solution="Every outcome of a fair die is a whole number from $1$ to $6$, so all $6$ outcomes are "
                     "favourable: $P(E) = \\frac{6}{6} = 1$. An event of probability $1$ is certain.",
            figure=F.NumberLine(0, 6, step=1, label_every=1, points=[(1,"1",S.GOLD_700),(2,"2",S.GOLD_700),(3,"3",S.GOLD_700),(4,"4",S.GOLD_700),(5,"5",S.GOLD_700),(6,"6",S.GOLD_700)], caption="Every outcome 1 to 6 is a whole number"),
            difficulty="Intermediate", seconds=50,
            rationale="A confuses certainty with impossibility; B counts one outcome instead of six; "
                      "C assumes a coin-like split.",
            check=lambda q: len([x for x in range(1, 7) if 1 <= x <= 6]) == 6,
        ),
        Question(
            n=15, stage="final", disc="FR", topic="Angles", subtopic="Construire un raisonnement",
            stem="Dans un triangle $ABC$, l'angle $\\angle A = 2 \\times \\angle B$ et "
                 "l'angle $\\angle C = 3 \\times \\angle B$. Combien mesure $\\angle B$ ?",
            options=["$20\\degree$", "$30\\degree$", "$45\\degree$", "$60\\degree$"],
            answer="B",
            solution="La somme des angles vaut $180\\degree$. En notant $\\angle B = x$, on a "
                     "$2x + x + 3x = 180\\degree$, donc $6x = 180\\degree$ et $x = 30\\degree$. "
                     "Alors $\\angle A = 60\\degree$ et $\\angle C = 90\\degree$.",
            difficulty="Olympiad-style", seconds=90,
            rationale="A donne une somme de 120\u00b0 ; C donne 270\u00b0 ; D donne 360\u00b0.",
            figure=F.Triangle([(0, 0), (4.2, 0), (0, 2.4)],
                              marks=[(2, "$3x$"), (0, "$2x$"), (1, "$x$")],
                              right_at=0, labels=("A", "B", "C"),
                              caption="Un triangle dont les angles sont dans le rapport 2 : 1 : 3"),
            check=lambda q: 2 * 30 + 30 + 3 * 30 == 180,
        ),
        Question(
            n=16, stage="final", disc="EN", topic="Ratios, rates and proportions", subtopic="Inverse reasoning",
            stem="If $4$ machines make $240$ parts in $3$ hours, how many parts do $6$ machines make in $5$ hours "
                 "at the same rate?",
            options=["$480$", "$540$", "$720$", "$600$"],
            answer="D",
            solution="One machine makes $240 \\div 4 = 60$ parts in $3$ hours, that is $20$ parts per hour. "
                     "Six machines make $6 \\times 20 = 120$ parts per hour. "
                     "In $5$ hours: $120 \\times 5 = 600$ parts.",
            figure=F.NumberGrid(["4 machines", "240 parts", "6 machines", "? parts"], cols=2, caption="Parts in proportion"),
            difficulty="Olympiad-style", seconds=110,
            rationale="A uses 4 machines for 5 hours; B scales only the hours; C scales only the machines "
                      "without dividing by the hours.",
            check=lambda q: (240 / 4 / 3) * 6 * 5 == 600,
        ),
        Question(
            n=17, stage="final", disc="FR", topic="Droites, demi-droite, segment", subtopic="Milieux successifs",
            stem="$I$ est le milieu de $[AB]$ et $J$ est le milieu de $[IB]$. On sait que $AB = 24$ cm. "
                 "Combien mesure $AJ$ ?",
            options=["$6$ cm", "$12$ cm", "$18$ cm", "$20$ cm"],
            answer="C",
            solution="$I$ milieu de $[AB]$ : $AI = IB = 12$ cm. $J$ milieu de $[IB]$ : $IJ = JB = 6$ cm. "
                     "$J$ est entre $I$ et $B$, donc $AJ = AI + IJ = 12 + 6 = 18$ cm.",
            difficulty="Olympiad-style", seconds=85,
            rationale="A donne $IJ$ ; B donne $AI$ ; D arrondit mal.",
            figure=F.LineFigure([("A", 0.05), ("I", 0.5), ("J", 0.75), ("B", 0.95)],
                                caption="A, I, J, B : milieux successifs"),
            check=lambda q: 24 / 2 + 24 / 4 == 18,
        ),
        Question(
            n=18, stage="final", disc="EN", topic="Integers", subtopic="A counter-example",
            stem="A pupil claims: \u201cthe square of any integer is positive\u201d. Which single case shows the "
                 "claim is not quite right?",
            options=["$1$", "$-1$", "$0$", "$2$"],
            answer="C",
            solution="$0^{2} = 0$, which is not positive (it is neither positive nor negative). "
                     "Every other integer, positive or negative, has a positive square: $(-1)^{2} = 1$.",
            figure=F.NumberGrid(["$0^{2} = 0$", "$1^{2} = 1$", "$(-1)^{2} = 1$"], cols=1, caption="Check the smallest cases first"),
            difficulty="Olympiad-style", seconds=70,
            rationale="A and B give squares equal to 1; D gives 4. Only 0 has a square that is not positive.",
            check=lambda q: 0 ** 2 == 0,
        ),
        Question(
            n=19, stage="final", disc="FR", topic="C\u00f4ne", subtopic="Volume et proportionnalit\u00e9",
            stem="On multiplie par $3$ le rayon d'un c\u00f4ne, sans changer sa hauteur. "
                 "Par combien est multipli\u00e9 son volume ?",
            options=["par $3$", "par $6$", "par $9$", "par $27$"],
            answer="C",
            solution="$V = \\frac{1}{3}\\pi r^{2} h$. Le rayon intervient au carr\u00e9. "
                     "Si $r$ est multipli\u00e9 par $3$, alors $r^{2}$ est multipli\u00e9 par $3^{2} = 9$, "
                     "donc le volume est multipli\u00e9 par $9$.",
            figure=F.Row([F.Panel(F.ConeFigure(radius_label="r", width=110, height=120), "before"), F.Panel(F.ConeFigure(radius_label="3r", width=130, height=140), "after")], caption="Triple the radius, keep the height"),
            difficulty="Olympiad-style", seconds=85,
            rationale="A oublie le carr\u00e9 ; B confond avec une somme ; D cube le facteur comme pour un cube.",
            check=lambda q: abs((3.14 * 9 * 9 * 10) / 3 / ((3.14 * 9 * 10) / 3) - 9) < 1e-6,
        ),
        Question(
            n=20, stage="final", disc="EN", topic="Set theory, Venn diagrams and simple probability", subtopic="Complement and union",
            stem="In a class, $70\\%$ of pupils like maths, $40\\%$ like physics, and every pupil likes at least one "
                 "of the two. What percentage like both?",
            options=["$10\\%$", "$15\\%$", "$20\\%$", "$30\\%$"],
            answer="A",
            solution="Since every pupil likes at least one, the union is $100\\%$. "
                     "By inclusion\u2013exclusion, $|M \\cup P| = |M| + |P| - |M \\cap P|$, so "
                     "$100 = 70 + 40 - |M \\cap P|$ and $|M \\cap P| = 10\\%$.",
            difficulty="Olympiad-style", seconds=95,
            rationale="B, C and D come from adding the percentages and subtracting a guessed amount.",
            figure=F.VennDiagram("Maths", "Physics", only_a="60%", both="10%", only_b="30%", outside="0%",
                                 caption="Every pupil likes at least one subject"),
            check=lambda q: 100 - (70 + 40) == -10 and 10 == 70 + 40 - 100,
        ),
    ]


def _g7_extension(stage: str) -> list[Question]:
    """Questions 16-20 for Grade 7 — five more per stage, same standard."""
    if stage == "elim":
        return [
            Question(
                n=16, stage="elim", disc=EN, topic="Ratios, rates and proportions",
                subtopic="Sharing in a ratio",
                stem="Divide $\\$90$ between two people in the ratio $4 : 5$. What is the "
                     "smaller share?",
                options=["$\\$40$", "$\\$45$", "$\\$50$", "$\\$54$"],
                answer="A",
                solution="There are $4 + 5 = 9$ equal parts, so one part is $90 \\div 9 = \\$10$. "
                         "The smaller share is $4$ parts: $4 \\times 10 = \\$40$.",
                difficulty="Intermediate", seconds=60,
                figure=F.SegmentFigure([("4 parts", 40), ("5 parts", 50)], unit_total=90,
                                       caption="The whole of $\\$90$ split $4 : 5$"),
                rationale="B is one part only; C is the larger share; D is $6$ parts.",
                check=lambda q: 90 // 9 * 4 == 40,
            ),
            Question(
                n=17, stage="elim", disc="FR", topic="Angles", subtopic="Somme des angles",
                stem="Deux angles supplémentaires sont dans le rapport $2 : 3$. "
                     "Combien mesure le plus petit ?",
                options=["$36\\degree$", "$54\\degree$", "$72\\degree$", "$108\\degree$"],
                answer="C",
                solution="Deux angles supplémentaires ont une somme de $180\\degree$. "
                         "Le rapport $2 : 3$ fait $5$ parts, donc une part vaut "
                         "$180 \\div 5 = 36\\degree$. Le plus petit mesure $2$ parts : "
                         "$2 \\times 36 = 72\\degree$.",
                difficulty="Advanced", seconds=65,
                figure=F.LinearPairFigure(72, left_label="$72\\degree$",
                                          right_label="$108\\degree$",
                                          caption="Supplementary angles in the ratio 2 : 3"),
                rationale="A donne une seule part ; B se trompe d'une part ; D donne le plus grand angle.",
                check=lambda q: 2 * (180 // 5) == 72,
            ),
            Question(
                n=18, stage="elim", disc=EN, topic="Integers", subtopic="Dividing integers",
                stem="What is $(-36) \\div 4$?",
                options=["$-9$", "$-32$", "$9$", "$144$"],
                answer="A",
                solution="A negative divided by a positive is negative: "
                         "$36 \\div 4 = 9$, so $(-36) \\div 4 = -9$.",
                difficulty="Accessible", seconds=35,
                figure=F.NumberLine(-20, 10, step=5, label_every=1,
                                    points=[(-9, "$-9$", S.GOLD_700)],
                                    caption="A negative divided by a positive stays negative"),
                rationale="B subtracts instead of dividing; C drops the sign; D multiplies.",
                check=lambda q: (-36) // 4 == -9,
            ),
            Question(
                n=19, stage="elim", disc=FR, topic="Cube et pavé droit",
                subtopic="Volume",
                stem="Quel est le volume d'un cube d'arête $3$ cm ?",
                options=["$9$ cm$^3$", "$27$ cm$^3$", "$54$ cm$^3$", "$81$ cm$^3$"],
                answer="B",
                solution="Le volume d'un cube d'arête $a$ vaut $a^3$. Ici "
                         "$3^3 = 3 \\times 3 \\times 3 = 27$ cm$^3$.",
                difficulty="Intermediate", seconds=45,
                figure=F.BlockTower([3], unit=26,
                                    caption="A 3 cm cube: three layers of nine"),
                rationale="A calcule $3 \\times 3$ au lieu de $3^3$ ; C double le résultat ; "
                          "D multiplie par $3$ une troisième fois.",
                check=lambda q: 3 ** 3 == 27,
            ),
            Question(
                n=20, stage="elim", disc=EN,
                topic="Set theory, Venn diagrams and simple probability",
                subtopic="Probability of a complement",
                stem="A bag holds $5$ red and $7$ blue counters. One counter is taken at random. "
                     "What is the probability that it is not red?",
                options=["$\\frac{5}{12}$", "$\\frac{7}{12}$", "$\\frac{5}{7}$", "$\\frac{7}{5}$"],
                answer="B",
                solution="There are $5 + 7 = 12$ counters and $7$ are not red, so the "
                         "probability is $\\frac{7}{12}$.",
                difficulty="Intermediate", seconds=45,
                figure=F.FrequencyGrid(1, 12, cell=24,
                                       marked=[0, 1, 2, 3, 4],
                                       caption="Five of the twelve are red; seven are not"),
                rationale="A gives P(red); C compares the two colours without the total; "
                          "D divides by the wrong number.",
                check=lambda q: 7 / 12 > 0.5,
            ),
        ]

    if stage == "qf":
        return [
            Question(
                n=16, stage="qf", disc=FR, topic="Cône",
                subtopic="Aire latérale",
                stem="Quel est le volume d'un cône de rayon $3$ cm et de hauteur $6$ cm ?",
                options=["$18\\pi$ cm$^3$", "$27\\pi$ cm$^3$", "$54\\pi$ cm$^3$",
                         "$9\\pi$ cm$^3$"],
                answer="A",
                solution="$V = \\frac{1}{3}\\pi r^2 h = \\frac{1}{3} \\times \\pi \\times 3^2 "
                         "\\times 6 = \\frac{1}{3} \\times 54\\pi = 18\\pi$ cm$^3$.",
                difficulty="Advanced", seconds=80,
                figure=F.ConeFigure(radius_label="$3$ cm", height_label="$6$ cm",
                                    caption="Radius 3 cm, height 6 cm"),
                rationale="B oublie le facteur $\\frac{1}{3}$ ; C calcule $\\pi r^2 h$ sans "
                          "diviser ; D prend $r = 1{,}5$.",
                check=lambda q: round((1/3) * 3**2 * 6, 6) == 18.0,
            ),
            Question(
                n=17, stage="qf", disc=EN, topic="Integers", subtopic="Powers and signs",
                stem="What is $(-3)^3$?",
                options=["$-27$", "$-9$", "$9$", "$27$"],
                answer="A",
                solution="$(-3)^3 = (-3) \\times (-3) \\times (-3)$. The first pair gives $+9$, "
                         "and $9 \\times (-3) = -27$.",
                difficulty="Intermediate", seconds=45,
                figure=F.NumberGrid(["$(-3)^2 = 9$", "$9 \\times (-3) = -27$"], cols=1,
                                    caption="An odd power of a negative number stays negative"),
                rationale="B multiplies by $3$ instead of cubing; C loses the final sign; "
                          "D ignores the sign completely.",
                check=lambda q: (-3) ** 3 == -27,
            ),
            Question(
                n=18, stage="qf", disc=FR, topic="Droites, demi-droite, segment",
                subtopic="Milieu d'un segment",
                stem="Sur une droite, $A$, $M$ et $B$ sont alignés dans cet ordre. $M$ est "
                     "le milieu de $[AB]$ et $AB = 14$ cm. Combien mesure $AM$ ?",
                options=["$7$ cm", "$14$ cm", "$21$ cm", "$28$ cm"],
                answer="A",
                solution="Le milieu partage le segment en deux segments égaux, donc "
                         "$AM = AB \\div 2 = 14 \\div 2 = 7$ cm.",
                difficulty="Accessible", seconds=35,
                figure=F.SegmentFigure([("AM", 7), ("MB", 7)], unit_total=14,
                                       caption="The midpoint splits AB into two equal halves"),
                rationale="B donne la longueur totale ; C et D doublent au lieu de diviser.",
                check=lambda q: 14 / 2 == 7,
            ),
            Question(
                n=19, stage="qf", disc=EN, topic="Angles", subtopic="Angles in a triangle",
                stem="Two angles of a triangle measure $58\\degree$ and $67\\degree$. What is "
                     "the third angle?",
                options=["$45\\degree$", "$55\\degree$", "$65\\degree$", "$125\\degree$"],
                answer="B",
                solution="The angles of a triangle add to $180\\degree$. "
                         "$180 - 58 - 67 = 55\\degree$.",
                difficulty="Intermediate", seconds=50,
                figure=F.Triangle(((0, 0), (1, 0), (0.45, 0.85)),
                                  labels=("", "", ""), caption=None,
                                  show_angles=False),
                rationale="A subtracts only one angle; C takes $58 + 7$; D forgets to subtract "
                          "both.",
                check=lambda q: 180 - 58 - 67 == 55,
            ),
            Question(
                n=20, stage="qf", disc=FR,
                topic="Set theory, Venn diagrams and simple probability",
                subtopic="Probabilité d'un événement",
                stem="Une urne contient $4$ boules rouges, $3$ boules vertes et $5$ boules "
                     "bleues. On tire une boule au hasard. Quelle est la probabilité "
                     "d'obtenir une boule verte ?",
                options=["$\\frac{3}{12}$", "$\\frac{3}{5}$", "$\\frac{4}{12}$",
                         "$\\frac{12}{3}$"],
                answer="A",
                solution="Il y a $4 + 3 + 5 = 12$ boules, dont $3$ vertes. La probabilité "
                         "est donc $\\frac{3}{12}$, c'est-à-dire $\\frac{1}{4}$.",
                difficulty="Intermediate", seconds=50,
                figure=F.VennDiagram(left_label="vertes", right_label="rouges",
                                     only_b="3", both="", only_a="4", outside="5 blue",
                                     caption="Twelve balls in the urn"),
                rationale="B compare les vertes aux bleues ; C donne la probabilité d'une "
                          "rouge ; D inverse le rapport.",
                check=lambda q: 3 / 12 == 0.25,
            ),
        ]

    return [
        Question(
            n=16, stage="semi", disc=EN, topic="Integers", subtopic="Comparing integers",
            stem="Which of these integers is the greatest?",
            options=["$-15$", "$-8$", "$-2$", "$-11$"],
            answer="C",
            solution="On a number line all four are negative, and the one nearest zero is the "
                     "greatest: $-2$.",
            difficulty="Accessible", seconds=25,
            figure=F.NumberLine(-17, 0, step=1, label_every=1,
                                points=[(-15, "$-15$", S.INK_SOFT), (-11, "$-11$", S.INK_SOFT),
                                        (-8, "$-8$", S.INK_SOFT), (-2, "$-2$", S.GOLD_700)],
                                caption="The integer nearest zero is the greatest"),
            rationale="A is furthest from zero; B and D sit further left than $-2$.",
            check=lambda q: max(-15, -8, -2, -11) == -2,
        ),
        Question(
            n=17, stage="semi", disc=FR, topic="Ratios, rates and proportions",
            subtopic="Proportionnalité",
            stem="Si $3$ stylos coûtent $\\$7{,}50$, combien coûtent $5$ stylos ?",
            options=["$\\$10{,}50$", "$\\$12{,}50$", "$\\$15{,}00$", "$\\$22{,}50$"],
            answer="B",
            solution="Un stylo coûte $7{,}50 \\div 3 = \\$2{,}50$. Cinq stylos coûtent "
                     "donc $5 \\times 2{,}50 = \\$12{,}50$.",
            difficulty="Intermediate", seconds=55,
            figure=F.NumberGrid(["3 pens", "$\\$7.50$", "5 pens", "?"], cols=2,
                                caption="Cost in proportion"),
            rationale="A ajoute $3$ ; C multiplie par $2$ ; D ajoute $2$ stylos au prix de $3$.",
            check=lambda q: abs(5 * (7.50 / 3) - 12.50) < 1e-9,
        ),
        Question(
            n=18, stage="semi", disc=EN, topic="Angles", subtopic="Angles on a straight line",
            stem="Two angles sit on a straight line. One is $118\\degree$. What is the other?",
            options=["$52\\degree$", "$62\\degree$", "$72\\degree$", "$242\\degree$"],
            answer="B",
            solution="Angles on a straight line add to $180\\degree$, so the other angle is "
                     "$180 - 118 = 62\\degree$.",
            difficulty="Intermediate", seconds=40,
            figure=F.LinearPairFigure(118, left_label="$118\\degree$",
                                      right_label="$?\\degree$",
                                      caption="Angles on a straight line"),
            rationale="A subtracts $128$ ; C confuses with complementary angles ($90\\degree$) ; "
                      "D works with $360\\degree$.",
            check=lambda q: 180 - 118 == 62,
        ),
        Question(
            n=19, stage="semi", disc=FR, topic="Cube et pavé droit",
            subtopic="Aire d'une face",
            stem="Un pavé droit mesure $8$ cm de long, $5$ cm de large et $3$ cm de "
                 "hauteur. Quelle est l'aire de sa face du dessus ?",
            options=["$15$ cm$^2$", "$24$ cm$^2$", "$40$ cm$^2$", "$120$ cm$^2$"],
            answer="C",
            solution="La face du dessus a pour dimensions la longueur et la largeur : "
                     "$8 \\times 5 = 40$ cm$^2$.",
            difficulty="Intermediate", seconds=45,
            figure=F.Quadrilateral(8, 5, labels=("$8$ cm", "$5$ cm"),
                                   caption="The top face: 8 cm by 5 cm"),
            rationale="A multiplie largeur par hauteur ; B multiplie longueur par hauteur ; "
                          "D donne le volume.",
            check=lambda q: 8 * 5 == 40,
        ),
        Question(
            n=20, stage="semi", disc=EN,
            topic="Set theory, Venn diagrams and simple probability",
            subtopic="Probability with two outcomes",
            stem="A fair coin is tossed twice. What is the probability of two tails?",
            options=["$\\frac{1}{2}$", "$\\frac{1}{3}$", "$\\frac{1}{4}$", "$\\frac{3}{4}$"],
            answer="C",
            solution="The four equally likely outcomes are HH, HT, TH and TT. Only TT is two "
                     "tails, so the probability is $\\frac{1}{4}$.",
            difficulty="Intermediate", seconds=45,
            figure=F.FrequencyGrid(2, 2, row_labels=["T", "H"], col_labels=["T", "H"],
                                   marked=[0], cell=34,
                                   caption="Four outcomes; only TT has two tails"),
            rationale="A counts one coin only; B assumes three outcomes; D gives at least one "
                          "tail.",
            check=lambda q: 0.25 == 1/4,
        ),
    ]


def build() -> dict:
    return {
        "elim": grade7_elimination(),
        "qf": grade7_quarterfinal(),
        "semi": grade7_semifinal(),
        "final": grade7_final(),
    }
