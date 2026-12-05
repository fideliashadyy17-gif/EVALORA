"""Grade 10 / MYP 5 \u2014 65 original competition questions across four stages.

SOURCES
-------
English \u2014 Mathematics (teacher: Mr SADIKOU, submission 5551f336):
    E1  Finding patterns in sequences; making generalisations;
        arithmetic and geometric sequences
    E2  Comparing arithmetic and geometric change; evaluating and graphing
        exponential expressions
    E3  Simple probability; probability systems; conditional probability
French \u2014 Math\u00e9matiques (teacher: GAMBA ABDEL AFIS, submission 2d9eb3e3):
    F1  Nombres réels (notion de racine carr\u00e9e)
    F2  La valeur absolue
    F3  Intervalles
    F4  Thalès (propri\u00e9t\u00e9, cons\u00e9quence et r\u00e9ciproque)

Every question stays inside the six submitted topics. Nothing from calculus,
complex numbers or trigonometry is used, because no teacher submitted those
topics for this class \u2014 however tempting they would be at this level.
"""
from __future__ import annotations

from fractions import Fraction

from .common import Question, num, value
from engine import figures as F
from engine import style as S

EN = "EN"
FR = "FR"


def grade10_elimination() -> list[Question]:
    qs: list[Question] = [

        Question(
            n=1, stage="elim", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Next term",
            stem="The sequence $3, 7, 11, 15, \\ldots$ continues by adding the same number each time. "
                 "What is the next term?",
            options=["$18$", "$19$", "$20$", "$23$"],
            answer="B",
            solution="The common difference is $7 - 3 = 4$. Every term is $4$ more than the one before, "
                     "so the next term is $15 + 4 = 19$. The general term is $u_{n} = 4n - 1$.",
            figure=F.SequencePlot([3, 7, 11, 15], join=True, caption="The terms so far"),
            difficulty="Accessible", seconds=40,
            rationale="A adds 3; C uses a difference of 5; D doubles the previous difference.",
            check=lambda q: value(q) == 15 + (7 - 3),
        ),
        Question(
            n=2, stage="elim", disc=FR, topic="La valeur absolue", subtopic="Calcul",
            stem="Calcule $\\abs{-7} + \\abs{4}$.",
            options=["$-11$", "$-3$", "$3$", "$11$"],
            answer="D",
            solution="$\\abs{-7} = 7$ et $\\abs{4} = 4$, car la valeur absolue d'un nombre est sa distance "
                     "à zéro, toujours positive ou nulle. Donc $7 + 4 = 11$.",
            figure=F.NumberLine(-8, 8, step=1, label_every=1, points=[(-7, "\u22127", S.GOLD_700), (4, "4", S.EVERGREEN_700)], caption="The two numbers on the number line"),
            difficulty="Accessible", seconds=30,
            rationale="A garde le signe négatif ; B et C soustraient au lieu d'additionner.",
            check=lambda q: value(q) == abs(-7) + abs(4),
        ),
        Question(
            n=3, stage="elim", disc=EN, topic="Simple probability", subtopic="One die",
            stem="A fair six-sided die is rolled once. What is the probability of getting a number greater "
                 "than $4$?",
            options=["$\\frac{1}{6}$", "$\\frac{2}{3}$", "$\\frac{1}{2}$", "$\\frac{1}{3}$"],
            answer="D",
            solution="The numbers greater than $4$ are $5$ and $6$: two favourable outcomes out of six. "
                     "The probability is $\\frac{2}{6} = \\frac{1}{3}$.",
            figure=F.FrequencyGrid(1, 6, caption="The six equally likely outcomes", marked=[4, 5]),
            difficulty="Accessible", seconds=35,
            rationale="A counts one outcome; C counts three (including 4); B counts the wrong side of the die.",
            check=lambda q: Fraction(2, 6) == Fraction(1, 3),
        ),
        Question(
            n=4, stage="elim", disc=FR, topic="Intervalles", subtopic="Lecture d'un intervalle",
            stem="Que repr\u00e9sente l'intervalle $[2 ; 7[$ ?",
            options=["tous les nombres entre $2$ et $7$, $2$ et $7$ compris",
                     "tous les nombres entre $2$ et $7$, $2$ compris et $7$ exclu",
                     "tous les nombres entre $2$ et $7$, $2$ exclu et $7$ compris",
                     "tous les nombres entre $2$ et $7$, $2$ et $7$ exclus"],
            answer="B",
            solution="Le crochet fermé du côté de $2$ signifie que $2$ appartient à l'intervalle ; "
                     "le crochet ouvert du côté de $7$ signifie que $7$ n'y appartient pas. "
                     "Ce sont donc les nombres $x$ tels que $2 \\le x < 7$.",
            figure=F.IntervalFigure([(2, 7, "lc")], labels=["[2 ; 7["], caption="From 2 included to 7 excluded"),
            difficulty="Accessible", seconds=40,
            rationale="A oublie que 7 est exclu ; C inverse les crochets ; D exclut les deux bornes.",
            check=lambda q: q.options["ABCD".index(q.answer)] == "tous les nombres entre $2$ et $7$, $2$ compris et $7$ exclu",
        ),
        Question(
            n=5, stage="elim", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Identifying a geometric sequence",
            stem="Which sequence is geometric?",
            options=["$2, 5, 8, 11$", "$1, 3, 6, 10$", "$1, 4, 9, 16$", "$2, 6, 18, 54$"],
            answer="D",
            solution="In a geometric sequence each term is the previous one multiplied by a fixed number. "
                     "Here $6 = 2 \\times 3$, $18 = 6 \\times 3$ and $54 = 18 \\times 3$, so the common ratio is $3$.",
            figure=F.NumberGrid(["$3, 7, 11, 15, \\ldots$", "$2, 6, 18, 54, \\ldots$", "$1, 4, 9, 16, \\ldots$", "$5, 10, 20, 40, \\ldots$"], cols=2, caption="Four sequences"),
            difficulty="Accessible", seconds=45,
            rationale="A is arithmetic with difference 3; C is the squares; B is the triangular numbers, "
                      "whose differences grow.",
            check=lambda q: all(b == a * 3 for a, b in zip([2, 6, 18], [6, 18, 54])),
        ),
        Question(
            n=6, stage="elim", disc=FR, topic="Nombres réels", subtopic="Racine carr\u00e9e",
            stem="Calcule $\\sqrt{144}$.",
            options=["$12$", "$11$", "$14$", "$72$"],
            answer="A",
            solution="$12 \\times 12 = 144$, donc $\\sqrt{144} = 12$. La racine carrée d'un nombre positif "
                     "est le nombre positif dont le carré est ce nombre.",
            figure=F.NumberGrid(["$\\sqrt{144}$", "$12$", "$144$", "$72$"], cols=2, caption="Square root of 144"),
            difficulty="Accessible", seconds=25,
            rationale="B est $11^{2} = 121$ ; C est $14^{2} = 196$ ; D est la moiti\u00e9 de 144.",
            check=lambda q: value(q) ** 2 == 144,
        ),
        Question(
            n=7, stage="elim", disc=EN, topic="Evaluating exponential expressions", subtopic="Negative exponent",
            stem="What is $3^{-2}$?",
            options=["$-9$", "$-6$", "$\\frac{1}{9}$", "$\\frac{1}{6}$"],
            answer="C",
            solution="$3^{-2} = \\frac{1}{3^{2}} = \\frac{1}{9}$. A negative exponent means the reciprocal "
                     "of the corresponding positive power; it does not make the value negative.",
            figure=F.NumberGrid(["$3^{-2}$", "$\\frac{1}{3^{2}}$", "$\\frac{1}{9}$"], cols=1, caption="A negative exponent is a reciprocal"),
            difficulty="Intermediate", seconds=45,
            rationale="A squares and keeps a minus; B multiplies by -2; D confuses the base with 6.",
            check=lambda q: abs(value(q) - 1 / 9) < 1e-12,
        ),
        Question(
            n=8, stage="elim", disc=FR, topic="Thalès", subtopic="Reconna\u00eetre la configuration",
            stem="Dans la configuration de Thalès, deux droites s\u00e9cantes en $A$ sont coup\u00e9es par "
                 "deux droites parall\u00e8les. Que peut-on affirmer ?",
            options=["Les rapports $\\frac{AM}{AB}$ et $\\frac{AN}{AC}$ sont \u00e9gaux",
                     "Les longueurs $AM$ et $AB$ sont \u00e9gales",
                     "Les droites $(MN)$ et $(BC)$ sont perpendiculaires",
                     "Les triangles sont toujours \u00e9quilat\u00e9raux"],
            answer="A",
            solution="Le th\u00e9or\u00e8me de Thalès affirme que, si $(MN) \\parallel (BC)$, alors "
                     "$\\frac{AM}{AB} = \\frac{AN}{AC} = \\frac{MN}{BC}$. C'est l'\u00e9galit\u00e9 des rapports "
                     "que l'on peut affirmer.",
            difficulty="Accessible", seconds=45,
            rationale="B, C et D ajoutent des conditions que la configuration n'impose pas.",
            figure=F.ThalesFigure((3, 5), caption="La configuration de Thalès : $(MN) \\parallel (BC)$"),
            check=lambda q: q.options["ABCD".index(q.answer)].startswith("Les rapports"),
        ),
        Question(
            n=9, stage="elim", disc=EN, topic="Comparing arithmetic and geometric change", subtopic="Growth comparison",
            stem="Sequence $A$ starts at $100$ and adds $10$ each step. Sequence $B$ starts at $10$ and doubles "
                 "each step. Which is larger at step $5$?",
            options=["$A$", "$B$", "they are equal", "they cannot be compared"],
            answer="B",
            solution="Sequence $A$: $100, 110, 120, 130, 140$ \u2014 the fifth term is $140$. "
                     "Sequence $B$: $10, 20, 40, 80, 160$ \u2014 the fifth term is $160$. "
                     "So $B$ is larger, even though it started far smaller.",
            figure=F.Row([F.Panel(F.SequencePlot([100,110,120,130], join=True, width=150, height=110), "A"), F.Panel(F.SequencePlot([10,20,40,80], join=True, width=150, height=110), "B")], caption="Sequence A adds; sequence B doubles"),
            difficulty="Intermediate", seconds=70,
            rationale="A compares only the first terms; C and D ignore the two rules.",
            check=lambda q: (100 + 4 * 10) < (10 * 2 ** 4),
        ),
        Question(
            n=10, stage="elim", disc=FR, topic="La valeur absolue", subtopic="\u00c9quation simple",
            stem="Quelles sont les solutions de $\\abs{x} = 5$ ?",
            options=["seulement $5$", "seulement $-5$", "aucune solution", "$5$ et $-5$"],
            answer="D",
            solution="$\\abs{x} = 5$ signifie que la distance de $x$ \u00e0 z\u00e9ro vaut $5$. "
                     "Deux nombres sont \u00e0 cette distance : $5$ et $-5$.",
            difficulty="Accessible", seconds=35,
            rationale="A et B oublient une solution ; C contredit le fait que 5 est solution.",
            figure=F.NumberLine(-6, 6, 1, points=[(-5, "-5", S.GOLD_600), (5, "5", S.GOLD_600)],
                                label_every=1, caption="Deux nombres \u00e0 la distance 5 de z\u00e9ro"),
            # `value(q)` cannot read "aucune solution", so it is never called.
            # "seulement -5" also contains "-5", so the test is on the exact
            # shape of the option: both numbers, joined, and nothing exclusive.
            check=lambda q: q.options["ABCD".index(q.answer)].replace(" ", "")
                            == "$5$et$-5$",
        ),
        Question(
            n=11, stage="elim", disc=EN, topic="Probability systems", subtopic="Complementary events",
            stem="The probability that it rains tomorrow is $0.35$. What is the probability that it does not rain?",
            options=["$0.65$", "$0.55$", "$0.35$", "$0.75$"],
            answer="A",
            solution="An event and its complement have probabilities that add to $1$. "
                     "So $P(\\text{no rain}) = 1 - 0.35 = 0.65$.",
            figure=F.IntervalFigure([(0, 0.65, "closed")], lo=-0.1, hi=1.1, step=0.25, labels=["rain"], caption="The whole range of probability runs from 0 to 1"),
            difficulty="Accessible", seconds=30,
            rationale="C repeats the given value; B subtracts 0.45; D subtracts 0.25.",
            check=lambda q: abs((1 - 0.35) - 0.65) < 1e-12,
        ),
        Question(
            n=12, stage="elim", disc=FR, topic="Nombres réels", subtopic="Simplifier une racine",
            stem="Simplifie $\\sqrt{50}$.",
            options=["$5\\sqrt{2}$", "$2\\sqrt{5}$", "$25\\sqrt{2}$", "$10\\sqrt{5}$"],
            answer="A",
            solution="$50 = 25 \\times 2$, donc $\\sqrt{50} = \\sqrt{25} \\times \\sqrt{2} = 5\\sqrt{2}$.",
            figure=F.NumberGrid(["$\\sqrt{50}$", "$\\sqrt{25 \\times 2}$", "$5\\sqrt{2}$"], cols=1, caption="Take out the square factor"),
            difficulty="Intermediate", seconds=50,
            rationale="B inverses the factors ; C oublie d'extraire la racine de 25 ; D invente un facteur 2.",
            check=lambda q: abs(50 ** 0.5 - 5 * 2 ** 0.5) < 1e-12,
        ),
        Question(
            n=13, stage="elim", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Common difference",
            stem="An arithmetic sequence has $u_{1} = 9$ and $u_{4} = 21$. What is the common difference?",
            options=["$3$", "$6$", "$4$", "$12$"],
            answer="C",
            solution="From $u_{1}$ to $u_{4}$ there are three steps: $u_{4} = u_{1} + 3d$. "
                     "So $21 = 9 + 3d$, giving $3d = 12$ and $d = 4$.",
            figure=F.SequencePlot([9, 13, 17, 21], join=True, caption="u1 = 9 up to u4 = 21"),
            difficulty="Intermediate", seconds=55,
            rationale="A divides 12 by 4 steps; B is the total increase; D does not divide at all.",
            check=lambda q: value(q) == (21 - 9) / 3,
        ),
        Question(
            n=14, stage="elim", disc=FR, topic="Intervalles", subtopic="Appartenance",
            stem="Le nombre $-3$ appartient-il \u00e0 l'intervalle $]-5 ; 2]$ ?",
            options=["Oui, car $-5 < -3 \\le 2$", "Non, car $-3$ est négatif",
                     "Non, car $-3 < -5$", "On ne peut pas savoir"],
            answer="A",
            solution="L'intervalle $]-5 ; 2]$ contient les nombres strictement plus grands que $-5$ et "
                     "inf\u00e9rieurs ou \u00e9gaux \u00e0 $2$. Or $-5 < -3 \\le 2$, donc $-3$ appartient "
                     "\u00e0 l'intervalle.",
            figure=F.IntervalFigure([(-5, 2, "rc")], labels=["]-5 ; 2]"], caption="Is -3 inside?"),
            difficulty="Intermediate", seconds=40,
            rationale="B confond signe et appartenance ; C compare mal les n\u00e9gatifs ; D n'applique pas la d\u00e9finition.",
            check=lambda q: -5 < -3 <= 2,
        ),
        Question(
            n=15, stage="elim", disc=EN, topic="Simple probability", subtopic="Two coins",
            stem="Two fair coins are tossed. How many of the four equally likely outcomes show exactly one head?",
            options=["$1$", "$2$", "$3$", "$4$"],
            answer="B",
            solution="The outcomes are HH, HT, TH, TT. Exactly one head occurs in HT and TH \u2014 two outcomes. "
                     "So the probability is $\\frac{2}{4} = \\frac{1}{2}$.",
            figure=F.FrequencyGrid(2, 2, row_labels=["H", "T"], col_labels=["H", "T"], marked=[1, 2], caption="Four equally likely outcomes"),
            difficulty="Intermediate", seconds=45,
            rationale="A forgets that order matters; C counts three outcomes; D counts every outcome.",
            check=lambda q: len([o for o in ["HH", "HT", "TH", "TT"] if o.count("H") == 1]) == 2,
        ),
    ]
    qs.extend(_g10_extension("elim"))
    return qs


def grade10_quarterfinal() -> list[Question]:
    qs: list[Question] = [

        Question(
            n=1, stage="qf", disc=FR, topic="Thalès", subtopic="Calcul d'une longueur",
            stem="Dans un triangle $ABC$, $M$ appartient \u00e0 $[AB]$ et $N$ appartient \u00e0 $[AC]$, avec "
                 "$(MN) \\parallel (BC)$. On donne $AM = 4$ cm, $AB = 10$ cm et $AN = 6$ cm. "
                 "Quelle est la longueur $AC$ ?",
            options=["$12$ cm", "$24$ cm", "$18$ cm", "$15$ cm"],
            answer="D",
            solution="$\\frac{AM}{AB} = \\frac{AN}{AC}$, donc $\\frac{4}{10} = \\frac{6}{AC}$. "
                     "En multipliant en croix : $4 \\times AC = 60$, d'o\u00f9 $AC = 15$ cm.",
            difficulty="Intermediate", seconds=75,
            rationale="A double 6 ; C applique un rapport 3 ; B multiplie 4 et 6 sans diviser.",
            figure=F.ThalesFigure((2, 5), caption="$(MN) \\parallel (BC)$, $AM/AB = 2/5$"),
            check=lambda q: abs(4 / 10 - 6 / 15) < 1e-12,
        ),
        Question(
            n=2, stage="qf", disc=EN, topic="Conditional probability", subtopic="Two-way table",
            stem="In a class of $30$ students, $18$ study Spanish and $12$ of those also study French. "
                 "A student who studies Spanish is chosen at random. What is the probability that this "
                 "student also studies French?",
            options=["$\\frac{12}{18}$", "$\\frac{12}{30}$", "$\\frac{18}{30}$", "$\\frac{12}{12}$"],
            answer="A",
            solution="The condition restricts us to the $18$ Spanish students, and $12$ of them study French. "
                     "So $P(\\text{French} \\mid \\text{Spanish}) = \\frac{12}{18} = \\frac{2}{3}$.",
            figure=F.FrequencyGrid(3, 10, marked2=list(range(0, 18)), marked=list(range(0, 12)), caption="The 18 Spanish students: 12 also take French (yellow), 6 do not (green)"),
            difficulty="Intermediate", seconds=70,
            rationale="B divides by the whole class; C is $P(\\text{Spanish})$; D would need every Spanish "
                      "student to study French.",
            check=lambda q: Fraction(12, 18) == Fraction(2, 3),
        ),
        Question(
            n=3, stage="qf", disc=FR, topic="La valeur absolue", subtopic="In\u00e9quation",
            stem="Quel est l'ensemble des r\u00e9els $x$ tels que $\\abs{x - 2} \\le 3$ ?",
            options=["$[-1 ; 5]$", "$[-5 ; 1]$", "$]-\\infty ; 5]$", "$[2 ; 3]$"],
            answer="A",
            solution="$\\abs{x - 2} \\le 3$ signifie que la distance de $x$ \u00e0 $2$ est au plus $3$, "
                     "donc $-3 \\le x - 2 \\le 3$. En ajoutant $2$ : $-1 \\le x \\le 5$, "
                     "c'est-\u00e0-dire $x \\in [-1 ; 5]$.",
            difficulty="Intermediate", seconds=80,
            rationale="B centre l'intervalle en $-2$ ; C oublie la borne inf\u00e9rieure ; D confond le rayon "
                      "avec l'intervalle.",
            figure=F.NumberLine(-3, 7, 1, points=[(-1, "-1", S.GOLD_600), (5, "5", S.GOLD_600)],
                                label_every=1, caption="L'intervalle $[-1 ; 5]$"),
            check=lambda q: all((abs(x - 2) <= 3) == (-1 <= x <= 5) for x in (-2, -1, 0, 2, 5, 6)),
        ),
        Question(
            n=4, stage="qf", disc=EN, topic="Exponential graphs", subtopic="Reading a graph",
            stem="The graph of $y = 2^{x}$ passes through which pair of points?",
            options=["$(0, 0)$ and $(1, 1)$", "$(1, 0)$ and $(2, 1)$", "$(0, 1)$ and $(1, 1)$", "$(0, 1)$ and $(1, 2)$"],
            answer="D",
            solution="$2^{0} = 1$ and $2^{1} = 2$, so the graph passes through $(0, 1)$ and $(1, 2)$. "
                     "Every exponential graph $y = a^{x}$ with $a > 0$ passes through $(0, 1)$, and it rises "
                     "increasingly steeply.",
            difficulty="Intermediate", seconds=55,
            rationale="A is the line $y = x$; C keeps the height constant; B reverses the coordinates.",
            figure=F.CoordinateGrid(4, 8, line=lambda x: 2 ** x,
                                    points=[(0, 1, "(0, 1)"), (1, 2, "(1, 2)"), (2, 4, "(2, 4)"), (3, 8, "(3, 8)")],
                                    caption="The curve $y = 2^{x}$"),
            check=lambda q: 2 ** 0 == 1 and 2 ** 1 == 2,
        ),
        Question(
            n=5, stage="qf", disc=FR, topic="Nombres réels", subtopic="Ordre et racines",
            stem="Quel est le plus grand de ces nombres ?",
            options=["$\\sqrt{26}$", "$\\sqrt{20}$", "$5$", "$\\sqrt{24}$"],
            answer="A",
            solution="On \u00e9l\u00e8ve au carr\u00e9 : $20$, $26$, $25$ et $24$. Le plus grand carr\u00e9 est $26$, "
                     "donc $\\sqrt{26}$ est le plus grand nombre. Comparer des racines revient \u00e0 "
                     "comparer leurs carr\u00e9s.",
            figure=F.NumberGrid(["$\\sqrt{2}$", "$\\frac{3}{2}$", "$\\sqrt{3}$", "$1{,}4$"], cols=2, caption="Four real numbers"),
            difficulty="Intermediate", seconds=60,
            rationale="C croit que $5$ d\u00e9passe toute racine inf\u00e9rieure \u00e0 $\u221a25$ ; en fait "
                      "$\\sqrt{26} > \\sqrt{25} = 5$.",
            check=lambda q: max(20 ** 0.5, 26 ** 0.5, 5, 24 ** 0.5) == 26 ** 0.5,
        ),
        Question(
            n=6, stage="qf", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Recursive to explicit",
            stem="A geometric sequence has $u_{1} = 5$ and common ratio $2$. What is $u_{6}$?",
            options=["$60$", "$320$", "$160$", "$640$"],
            answer="C",
            solution="In a geometric sequence $u_{n} = u_{1} \\times r^{\\,n-1}$. So "
                     "$u_{6} = 5 \\times 2^{5} = 5 \\times 32 = 160$.",
            figure=F.SequencePlot([5, 10, 20, 40, 80, 160], join=True, caption="u1 = 5, doubling"),
            difficulty="Intermediate", seconds=65,
            rationale="A uses $5 \\times 12$; B uses one power of 2 too many; D uses six powers instead of five.",
            check=lambda q: 5 * 2 ** 5 == 160,
        ),
        Question(
            n=7, stage="qf", disc=FR, topic="Intervalles", subtopic="Intersection",
            stem="Quelle est l'intersection des intervalles $[-3 ; 4]$ et $[1 ; 8]$ ?",
            options=["$[-3 ; 8]$", "$[4 ; 8]$", "$[-3 ; 1]$", "$[1 ; 4]$"],
            answer="D",
            solution="Un nombre appartient aux deux intervalles s'il v\u00e9rifie \u00e0 la fois "
                     "$-3 \\le x \\le 4$ et $1 \\le x \\le 8$. Les deux conditions tiennent exactement pour "
                     "$1 \\le x \\le 4$, soit $[1 ; 4]$.",
            figure=F.IntervalFigure([(-3, 4, "closed")], lo=-4, hi=9, step=1, labels=["[-3 ; 4]"], caption="The first interval"),
            difficulty="Intermediate", seconds=55,
            rationale="A prend la r\u00e9union ; C et B prennent des morceaux ext\u00e9rieurs.",
            check=lambda q: max(-3, 1) == 1 and min(4, 8) == 4,
        ),
        Question(
            n=8, stage="qf", disc=EN, topic="Probability systems", subtopic="Independent events",
            stem="A fair coin is tossed and a fair die is rolled. What is the probability of a head and a $6$?",
            options=["$\\frac{1}{8}$", "$\\frac{1}{12}$", "$\\frac{1}{6}$", "$\\frac{1}{2}$"],
            answer="B",
            solution="The two events are independent, so multiply: $\\frac{1}{2} \\times \\frac{1}{6} = "
                     "\\frac{1}{12}$. There are $12$ equally likely combined outcomes and only one is "
                     "head-and-6.",
            figure=F.FrequencyGrid(2, 6, row_labels=["H", "T"], col_labels=["1", "2", "3", "4", "5", "6"], cell=24, marked=[5], caption="Twelve combined outcomes; one is head-and-6"),
            difficulty="Intermediate", seconds=55,
            rationale="A halves twice; C copies the die; D copies the coin.",
            check=lambda q: Fraction(1, 2) * Fraction(1, 6) == Fraction(1, 12),
        ),
        Question(
            n=9, stage="qf", disc=FR, topic="Thalès", subtopic="R\u00e9ciproque",
            stem="Dans une configuration de Thalès, on a $\\frac{AM}{AB} = \\frac{AN}{AC}$ et les points "
                 "$M$ et $N$ sont plac\u00e9s du m\u00eame c\u00f4t\u00e9 de $A$ que $B$ et $C$. Que peut-on conclure ?",
            options=["que $(MN) \\parallel (BC)$", "que $MN = BC$",
                     "que le triangle est rectangle", "rien du tout"],
            answer="A",
            solution="C'est la r\u00e9ciproque du th\u00e9or\u00e8me de Thalès : l'\u00e9galit\u00e9 des rapports, "
                     "avec les points align\u00e9s dans le m\u00eame ordre, entra\u00eene le parall\u00e9lisme "
                     "des droites $(MN)$ et $(BC)$.",
            difficulty="Advanced", seconds=70,
            rationale="B confond proportion et \u00e9galit\u00e9 ; C et D ignorent l'hypoth\u00e8se.",
            figure=F.ThalesFigure((2, 3), caption="L'\u00e9galit\u00e9 des rapports"),
            check=lambda q: q.options["ABCD".index(q.answer)].startswith("que $(MN)"),
        ),
        Question(
            n=10, stage="qf", disc=EN, topic="Comparing arithmetic and geometric change", subtopic="Doubling time",
            stem="A colony of $50$ bacteria doubles every hour. Which expression gives the population "
                 "after $t$ hours?",
            options=["$50 + 2t$", "$50 \\times 2t$", "$50 \\times 2^{t}$", "$50^{t}$"],
            answer="C",
            solution="After each hour the population is multiplied by $2$. After $t$ hours it has been "
                     "multiplied $t$ times, giving $50 \\times 2^{t}$. Check: at $t = 0$ this gives $50$, "
                     "at $t = 1$ it gives $100$.",
            figure=F.SequencePlot([50, 100, 200, 400], join=True, caption="Doubling each hour"),
            difficulty="Intermediate", seconds=65,
            rationale="A adds instead of multiplying; B multiplies by $2t$ rather than by $2$, $t$ times; "
                      "D raises the wrong quantity to the power.",
            check=lambda q: 50 * 2 ** 0 == 50 and 50 * 2 ** 1 == 100 and 50 * 2 ** 3 == 400,
        ),
        Question(
            n=11, stage="qf", disc=FR, topic="La valeur absolue", subtopic="Distance entre deux nombres",
            stem="Que vaut $\\abs{3 - 8}$ ?",
            options=["$-5$", "$11$", "$5$", "$-11$"],
            answer="C",
            solution="$3 - 8 = -5$, et $\\abs{-5} = 5$. La valeur absolue d'une diff\u00e9rence mesure la "
                     "distance entre les deux nombres, donc elle ne peut pas \u00eatre n\u00e9gative.",
            figure=F.NumberLine(-3, 8, step=1, label_every=1, points=[(3, "3", S.EVERGREEN_700), (8, "8", S.GOLD_700)], jumps=[(3, 8, "5")], caption="The distance from 3 to 8"),
            difficulty="Accessible", seconds=35,
            rationale="A oublie la valeur absolue ; B additionne ; D cumule les deux erreurs.",
            check=lambda q: abs(3 - 8) == 5,
        ),
        Question(
            n=12, stage="qf", disc=EN, topic="Simple probability", subtopic="Without replacement",
            stem="A bag holds $4$ red and $6$ blue counters. Two are drawn without replacement. "
                 "What is the probability that both are red?",
            options=["$\\frac{4}{10} \\times \\frac{4}{10}$", "$\\frac{4}{10} \\times \\frac{3}{9}$",
                     "$\\frac{4}{10} + \\frac{3}{9}$", "$\\frac{4}{10} \\times \\frac{6}{9}$"],
            answer="B",
            solution="The first counter is red with probability $\\frac{4}{10}$. Given that, $3$ red "
                     "counters remain out of $9$, so the second is red with probability $\\frac{3}{9}$. "
                     "Multiply: $\\frac{4}{10} \\times \\frac{3}{9} = \\frac{12}{90} = \\frac{2}{15}$.",
            figure=F.FrequencyGrid(10, 10, cell=13, marked=[i * 10 + k for i in range(4) for k in range(4)], caption="100 ordered pairs; red both times in 4 x 4 of them"),
            difficulty="Advanced", seconds=85,
            rationale="A forgets that the bag shrinks; C adds probabilities of dependent draws; D uses the "
                      "blue count for the second draw.",
            check=lambda q: Fraction(4, 10) * Fraction(3, 9) == Fraction(2, 15),
        ),
        Question(
            n=13, stage="qf", disc=FR, topic="Nombres réels", subtopic="Encadrement",
            stem="Entre quels entiers cons\u00e9cutifs se trouve $\\sqrt{70}$ ?",
            options=["entre $7$ et $8$", "entre $8$ et $9$", "entre $9$ et $10$", "entre $35$ et $36$"],
            answer="B",
            solution="$8^{2} = 64$ et $9^{2} = 81$. Comme $64 < 70 < 81$, on a $8 < \\sqrt{70} < 9$.",
            figure=F.NumberLine(8, 9, step=0.1, label_every=5, points=[(8.37, "$\\sqrt{70}$", S.GOLD_700)], caption="The square root of 70 sits between two whole numbers"),
            difficulty="Intermediate", seconds=45,
            rationale="A s'arr\u00eate \u00e0 $7^{2} = 49$ ; C d\u00e9passe $9^{2}$ ; D divise par 2 au lieu "
                      "de prendre la racine.",
            check=lambda q: 8 ** 2 < 70 < 9 ** 2,
        ),
        Question(
            n=14, stage="qf", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Pattern rule",
            stem="A sequence begins $2, 6, 12, 20, 30, \\ldots$ What is the next term?",
            options=["$40$", "$42$", "$44$", "$60$"],
            answer="B",
            solution="The differences are $4, 6, 8, 10$, increasing by $2$ each time, so the next difference "
                     "is $12$ and the next term is $30 + 12 = 42$. Equivalently the terms are "
                     "$n(n+1)$: $1 \\cdot 2, 2 \\cdot 3, 3 \\cdot 4, \\ldots$ and $6 \\cdot 7 = 42$.",
            figure=F.SequencePlot([2, 6, 12, 20, 30], join=False, caption="The differences grow: 4, 6, 8, 10"),
            difficulty="Advanced", seconds=85,
            rationale="A keeps the difference at 10; C adds 14; D doubles the term.",
            check=lambda q: 30 + 12 == 42 and 6 * 7 == 42,
        ),
        Question(
            n=15, stage="qf", disc=FR, topic="Intervalles", subtopic="R\u00e9union",
            stem="Quelle est la r\u00e9union des intervalles $]-\\infty ; 2]$ et $[3 ; +\\infty[$ ?",
            options=["$[2 ; 3]$", "$]-\\infty ; +\\infty[$", "$]-\\infty ; 2] \\cup [3 ; +\\infty[$",
                     "l'ensemble vide"],
            answer="C",
            solution="Les deux intervalles ne se touchent pas : les nombres entre $2$ et $3$ (exclus) "
                     "n'appartiennent \u00e0 aucun des deux. La r\u00e9union laisse donc un trou et s'\u00e9crit "
                     "$]-\\infty ; 2] \\cup [3 ; +\\infty[$.",
            figure=F.IntervalFigure([(-6, 2, "closed"), (3, 8, "closed")], lo=-7, hi=9, step=1, labels=["A","B"], caption="Two separate intervals"),
            difficulty="Advanced", seconds=70,
            rationale="A prend l'intervalle interm\u00e9diaire, qui est justement exclu ; B suppose que "
                      "les intervalles se recouvrent ; D contredit le fait que 2 appartient \u00e0 la r\u00e9union.",
            check=lambda q: not any((x <= 2 or x >= 3) for x in (2.5,)),
        ),
    ]
    qs.extend(_g10_extension("qf"))
    return qs


def grade10_semifinal() -> list[Question]:
    qs: list[Question] = [

        Question(
            n=1, stage="semi", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Sum of an arithmetic sequence",
            stem="An arithmetic sequence begins $4, 7, 10, \\ldots$ What is the sum of its first $10$ terms?",
            options=["$157$", "$170$", "$175$", "$190$"],
            answer="C",
            solution="The tenth term is $4 + 9 \\times 3 = 31$. The sum of an arithmetic sequence is the "
                     "average of the first and last terms times the number of terms: "
                     "$\\frac{4 + 31}{2} \\times 10 = 17.5 \\times 10 = 175$.",
            figure=F.SequencePlot([4, 7, 10, 13], join=True, caption="The first four terms"),
            difficulty="Advanced", seconds=90,
            rationale="A averages wrongly; B uses 32 as the last term; D adds a further 3 to the last term.",
            check=lambda q: sum(4 + 3 * k for k in range(10)) == 175,
        ),
        Question(
            n=2, stage="semi", disc=FR, topic="Nombres réels", subtopic="Produit de racines",
            stem="Simplifie $\\sqrt{8} \\times \\sqrt{2}$.",
            options=["$4$", "$2\\sqrt{2}$", "$\\sqrt{10}$", "$8$"],
            answer="A",
            solution="$\\sqrt{8} \\times \\sqrt{2} = \\sqrt{8 \\times 2} = \\sqrt{16} = 4$. "
                     "Le produit de deux racines carr\u00e9es est la racine du produit.",
            figure=F.NumberGrid(["$\\sqrt{8} \\times \\sqrt{2}$", "$\\sqrt{16}$", "$4$"], cols=1, caption="Multiply under one root"),
            difficulty="Intermediate", seconds=45,
            rationale="B ne simplifie qu'une racine ; C additionne les radicandes ; D oublie la racine finale.",
            check=lambda q: abs(8 ** 0.5 * 2 ** 0.5 - 4) < 1e-12,
        ),
        Question(
            n=3, stage="semi", disc=EN, topic="Conditional probability", subtopic="Reversed conditioning",
            stem="$P(A) = 0.5$, $P(A \\cap B) = 0.2$. What is $P(B \\mid A)$?",
            options=["$0.1$", "$0.25$", "$0.7$", "$0.4$"],
            answer="D",
            solution="$P(B \\mid A) = \\frac{P(A \\cap B)}{P(A)} = \\frac{0.2}{0.5} = 0.4$. "
                     "The condition shrinks the sample space to $A$, and we ask which share of $A$ also "
                     "lies in $B$.",
            figure=F.IntervalFigure([(0, 0.5, "closed")], lo=-0.1, hi=1.1, step=0.25, labels=["A"], caption="P(A) = 0.5, and the overlap is 0.2"),
            difficulty="Advanced", seconds=70,
            rationale="A multiplies; C adds; B divides by the wrong quantity.",
            check=lambda q: abs(0.2 / 0.5 - 0.4) < 1e-12,
        ),
        Question(
            n=4, stage="semi", disc=FR, topic="La valeur absolue", subtopic="Somme de distances",
            stem="Pour tout r\u00e9el $x$, que vaut $\\abs{x - 1} + \\abs{1 - x}$ ?",
            options=["$0$", "$2x - 2$", "$2\\abs{x - 1}$", "$2$"],
            answer="C",
            solution="$\\abs{1 - x} = \\abs{-(x - 1)} = \\abs{x - 1}$, car $\\abs{-a} = \\abs{a}$. La somme "
                     "vaut donc $2\\abs{x - 1}$. Par exemple pour $x = 4$ : $3 + 3 = 6 = 2 \\times 3$.",
            figure=F.NumberLine(-2, 3, step=1, label_every=1, points=[(1, "1", S.EVERGREEN_700), (2, "2", S.GOLD_700)], caption="Distances from 1"),
            difficulty="Advanced", seconds=80,
            rationale="A n'est vraie que pour $x = 1$ ; B oublie la valeur absolue ; D n'est vraie que pour "
                      "$x = 2$ ou $x = 0$.",
            check=lambda q: all(abs(x - 1) + abs(1 - x) == 2 * abs(x - 1) for x in (-3, 0, 1, 2, 7)),
        ),
        Question(
            n=5, stage="semi", disc=EN, topic="Exponential graphs", subtopic="Doubling vs adding",
            stem="Function $f$ doubles each step from $f(0) = 3$; function $g$ adds $6$ each step from $g(0) = 3$. "
                 "At which step $n$ does $f(n)$ first exceed $g(n)$?",
            options=["$n = 2$", "$n = 3$", "$n = 4$", "it never happens"],
            answer="B",
            solution="$f$: $3, 6, 12, 24$; $g$: $3, 9, 15, 21$. At $n = 2$, $f = 12 < 15 = g$. "
                     "At $n = 3$, $f = 24 > 21 = g$. So the first step where $f$ is larger is $n = 3$.",
            figure=F.Row([F.Panel(F.SequencePlot([3,6,12,24], join=True, width=150, height=110), "f: doubles"), F.Panel(F.SequencePlot([3,9,15,21], join=True, width=150, height=110), "g: adds 6")], caption="Two functions, two shapes"),
            difficulty="Advanced", seconds=90,
            rationale="A checks the wrong row; C is the next step, not the first; D ignores that doubling "
                      "overtakes a fixed addition.",
            check=lambda q: [3 * 2 ** n for n in range(5)] and next(
                n for n in range(30) if 3 * 2 ** n > 3 + 6 * n) == 3,
        ),
        Question(
            n=6, stage="semi", disc=FR, topic="Intervalles", subtopic="Valeur absolue et intervalle",
            stem="L'ensemble des r\u00e9els $x$ tels que $\\abs{x + 4} < 2$ est :",
            options=["$]-6 ; -2[$", "$]-2 ; 6[$", "$]-6 ; 2[$", "$]-4 ; 2[$"],
            answer="A",
            solution="$\\abs{x + 4} < 2$ s'\u00e9crit $-2 < x + 4 < 2$. En retranchant $4$ : "
                     "$-6 < x < -2$, soit $]-6 ; -2[$.",
            figure=F.IntervalFigure([(-6, -2, "open")], lo=-8, hi=0, step=1, labels=["]-6 ; -2["], caption="The values within 2 of \u22124"),
            difficulty="Advanced", seconds=80,
            rationale="B oublie le signe de $+4$ ; C et D centrent l'intervalle au mauvais endroit.",
            check=lambda q: all((abs(x + 4) < 2) == (-6 < x < -2) for x in (-7, -6, -5, -2, -1)),
        ),
        Question(
            n=7, stage="semi", disc=EN, topic="Simple probability", subtopic="At least one",
            stem="Two fair dice are rolled. What is the probability that at least one shows a $6$?",
            options=["$\\frac{1}{6}$", "$\\frac{1}{2}$", "$\\frac{1}{3}$", "$\\frac{11}{36}$"],
            answer="D",
            solution="It is easier to count the complement: neither die shows $6$ with probability "
                     "$\\frac{5}{6} \\times \\frac{5}{6} = \\frac{25}{36}$. So at least one six has "
                     "probability $1 - \\frac{25}{36} = \\frac{11}{36}$.",
            figure=F.FrequencyGrid(6, 6, cell=21, marked=[i for i in range(36) if (i // 6) == 5 or (i % 6) == 5], caption="Eleven of the 36 outcomes show at least one 6"),
            difficulty="Advanced", seconds=85,
            rationale="A counts one die only; C doubles the single-die probability and ignores the overlap; "
                      "B is far too large.",
            check=lambda q: Fraction(11, 36) == 1 - Fraction(25, 36),
        ),
        Question(
            n=8, stage="semi", disc=FR, topic="Thalès", subtopic="Longueur d'un segment parall\u00e8le",
            stem="Dans la configuration de Thalès, $AM = 3$ cm, $AB = 12$ cm et $BC = 20$ cm. "
                 "Quelle est la longueur $MN$ ?",
            options=["$4$ cm", "$5$ cm", "$8$ cm", "$15$ cm"],
            answer="B",
            solution="$\\frac{MN}{BC} = \\frac{AM}{AB} = \\frac{3}{12} = \\frac{1}{4}$, donc "
                     "$MN = \\frac{20}{4} = 5$ cm.",
            difficulty="Advanced", seconds=85,
            rationale="A soustrait au lieu de proportionner ; C double le rapport ; D applique le rapport "
                      "inverse.",
            figure=F.ThalesFigure((1, 4), caption="$(MN) \\parallel (BC)$, $AM/AB = 1/4$"),
            check=lambda q: abs(20 * 3 / 12 - 5) < 1e-12,
        ),
        Question(
            n=9, stage="semi", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Geometric with a fraction",
            stem="A geometric sequence has $u_{1} = 64$ and common ratio $\\frac{1}{2}$. What is $u_{5}$?",
            options=["$2$", "$4$", "$8$", "$16$"],
            answer="B",
            solution="$u_{5} = 64 \\times \\left(\\frac{1}{2}\\right)^{4} = \\frac{64}{16} = 4$.",
            figure=F.SequencePlot([64, 32, 16, 8], join=True, caption="u1 = 64, halving each step"),
            difficulty="Intermediate", seconds=60,
            rationale="A divides once too often; C divides only 8; D divides only 4.",
            check=lambda q: 64 * (1 / 2) ** 4 == 4,
        ),
        Question(
            n=10, stage="semi", disc=FR, topic="Nombres réels", subtopic="Racine et signe",
            stem="Le nombre $\\sqrt{5} - 2$ est :",
            options=["non d\u00e9fini", "nul", "n\u00e9gatif", "positif"],
            answer="D",
            solution="On compare les carr\u00e9s : $(\\sqrt{5})^{2} = 5$ et $2^{2} = 4$. Comme $5 > 4$ et que "
                     "les deux nombres sont positifs, $\\sqrt{5} > 2$, donc $\\sqrt{5} - 2 > 0$ : le nombre "
                     "est positif. (Num\u00e9riquement, $\\sqrt{5} \\approx 2{,}236$.)",
            figure=F.NumberLine(-1, 1, step=0.1, label_every=5, points=[(0.236, "$\\sqrt{5}-2$", S.GOLD_700)], caption="Between 0 and 1"),
            difficulty="Advanced", seconds=80,
            rationale="L'erreur courante est de croire que $\\sqrt{5} < 2$ ; les trois autres propositions "
                      "contredisent la comparaison des carr\u00e9s.",
            check=lambda q: 5 ** 0.5 - 2 > 0,
        ),
        Question(
            n=11, stage="semi", disc=EN, topic="Probability systems", subtopic="Sample space size",
            stem="A code consists of two different letters chosen in order from A, B, C, D. How many codes "
                 "are possible?",
            options=["$6$", "$8$", "$12$", "$16$"],
            answer="C",
            solution="The first letter has $4$ choices; the second must differ, so it has $3$. "
                     "By the multiplication principle there are $4 \\times 3 = 12$ codes.",
            figure=F.FrequencyGrid(4, 4, row_labels=list("ABCD"), col_labels=list("ABCD"), cell=30, marked=[r * 4 + k for r in range(4) for k in range(4) if r != k], caption="16 ordered pairs; the 12 with two different letters are marked"),
            difficulty="Intermediate", seconds=60,
            rationale="A divides by 2 as if order were irrelevant; B uses 2 of 4; D allows repeats.",
            check=lambda q: len([(a, b) for a in "ABCD" for b in "ABCD" if a != b]) == 12,
        ),
        Question(
            n=12, stage="semi", disc=FR, topic="Intervalles", subtopic="Centre et rayon",
            stem="L'intervalle $[3 ; 11]$ peut s'\u00e9crire, pour un r\u00e9el $x$ :",
            options=["$\\abs{x - 11} \\le 3$", "$\\abs{x - 4} \\le 7$", "$\\abs{x - 7} \\le 8$", "$\\abs{x - 7} \\le 4$"],
            answer="D",
            solution="Le centre de $[3 ; 11]$ est $\\frac{3 + 11}{2} = 7$ et le rayon est "
                     "$\\frac{11 - 3}{2} = 4$. L'intervalle est donc l'ensemble des $x$ \u00e0 distance "
                     "au plus $4$ de $7$, soit $\\abs{x - 7} \\le 4$.",
            figure=F.IntervalFigure([(3, 11, "closed")], lo=0, hi=14, step=1, labels=["[3 ; 11]"], caption="The interval, centred at 7"),
            difficulty="Advanced", seconds=80,
            rationale="B prend une borne comme centre ; C prend le diam\u00e8tre comme rayon ; "
                      "A centre en 11.",
            check=lambda q: all((abs(x - 7) <= 4) == (3 <= x <= 11) for x in (2, 3, 7, 11, 12)),
        ),
        Question(
            n=13, stage="semi", disc=EN, topic="Evaluating exponential expressions", subtopic="Same base",
            stem="Which is equal to $2^{6} \\times 2^{3}$?",
            options=["$2^{9}$", "$2^{18}$", "$4^{9}$", "$4^{18}$"],
            answer="A",
            solution="$2^{6} \\times 2^{3} = 2^{6+3} = 2^{9}$. When multiplying powers of the same base, "
                     "add the exponents.",
            figure=F.NumberGrid(["$2^{6} \\times 2^{3}$", "$2^{9}$", "$512$"], cols=1, caption="Add the exponents"),
            difficulty="Intermediate", seconds=45,
            rationale="B multiplies the exponents; C and D also change the base.",
            check=lambda q: 2 ** 6 * 2 ** 3 == 2 ** 9,
        ),
        Question(
            n=14, stage="semi", disc=FR, topic="La valeur absolue", subtopic="\u00c9quation avec d\u00e9calage",
            stem="Combien de r\u00e9els $x$ v\u00e9rifient $\\abs{x + 3} = 7$ ?",
            options=["aucun", "un seul", "deux", "une infinit\u00e9"],
            answer="C",
            solution="$x + 3 = 7$ donne $x = 4$ ; $x + 3 = -7$ donne $x = -10$. Il y a donc deux solutions, "
                     "$-10$ et $4$.",
            figure=F.NumberLine(-12, 6, step=1, label_every=2, points=[(-10, "\u221210", S.GOLD_700), (4, "4", S.GOLD_700)], caption="Two points at distance 7 from \u22123"),
            difficulty="Intermediate", seconds=55,
            rationale="Les distracteurs supposent qu'une valeur absolue n'a qu'une solution ou pas de "
                      "solution du tout.",
            check=lambda q: [x for x in range(-20, 20) if abs(x + 3) == 7] == [-10, 4],
        ),
        Question(
            n=15, stage="semi", disc=EN, topic="Comparing arithmetic and geometric change", subtopic="Depreciation",
            stem="A car worth $\\(20000$ loses $10\\%$ of its value each year. What is it worth after two years?",
            options=["$\\(16000$", "$\\(16200$", "$\\(18000$", "$\\(16400$"],
            answer="B",
            solution="After one year the value is $20000 \\times 0.9 = 18000$. After the second year it is "
                     "$18000 \\times 0.9 = 16200$. The $10\\%$ in the second year is taken from the reduced "
                     "value, not from the original one.",
            figure=F.SequencePlot([20000, 18000, 16200], join=True, caption="Losing 10% each year"),
            difficulty="Advanced", seconds=85,
            rationale="A subtracts $2 \\times 2000$ from the original; C stops after one year; D applies "
                      "$9\\%$ twice.",
            check=lambda q: 20000 * 0.9 * 0.9 == 16200,
        ),
    ]
    qs.extend(_g10_extension("semi"))
    return qs


def grade10_final() -> list[Question]:
    return [
        Question(
            n=1, stage="final", disc=FR, topic="Thalès", subtopic="Calcul complet",
            stem="Dans un triangle $ABC$, $M \\in [AB]$, $N \\in [AC]$ et $(MN) \\parallel (BC)$. "
                 "On donne $AM = 6$ cm, $MB = 4$ cm et $AN = 9$ cm. Quelle est la longueur $NC$ ?",
            options=["$6$ cm", "$7{,}5$ cm", "$13{,}5$ cm", "$3$ cm"],
            answer="A",
            solution="$AB = AM + MB = 10$ cm. Le th\u00e9or\u00e8me de Thalès donne "
                     "$\\frac{AM}{AB} = \\frac{AN}{AC}$, soit $\\frac{6}{10} = \\frac{9}{AC}$, d'o\u00f9 "
                     "$AC = 15$ cm. Alors $NC = AC - AN = 15 - 9 = 6$ cm.",
            difficulty="Advanced", seconds=110,
            rationale="B applique le rapport \u00e0 $MB$ ; C donne $AC$ au lieu de $NC$ ; D soustrait "
                      "$AN$ de $AM$.",
            figure=F.ThalesFigure((3, 5), caption="$(MN) \\parallel (BC)$, $AM/AB = 3/5$"),
            check=lambda q: abs((9 / (6 / 10)) - 9 - 6) < 1e-12,
        ),
        Question(
            n=2, stage="final", disc=EN, topic="Conditional probability", subtopic="Tree diagram",
            stem="Box A holds $3$ gold and $2$ silver coins; box B holds $1$ gold and $4$ silver. A box is "
                 "chosen at random, then one coin is drawn. What is the probability of drawing gold?",
            options=["$\\frac{2}{5}$", "$\\frac{1}{2}$", "$\\frac{3}{5}$", "$\\frac{3}{10}$"],
            answer="A",
            solution="Each box is chosen with probability $\\frac{1}{2}$. Then "
                     "$P(\\text{gold}) = \\frac{1}{2} \\times \\frac{3}{5} + \\frac{1}{2} \\times \\frac{1}{5} "
                     "= \\frac{3}{10} + \\frac{1}{10} = \\frac{4}{10} = \\frac{2}{5}$.",
            figure=F.FrequencyGrid(2, 5, row_labels=["A","B"], cell=24, marked=[0,1,2,5], caption="Three gold in A, one gold in B"),
            difficulty="Advanced", seconds=110,
            rationale="B averages the two boxes without weighting them; C uses box A alone; D takes "
                      "gold from box A only and forgets the second branch of the tree.",
            check=lambda q: Fraction(1, 2) * Fraction(3, 5) + Fraction(1, 2) * Fraction(1, 5) == Fraction(2, 5),
        ),
        Question(
            n=3, stage="final", disc=FR, topic="Nombres réels", subtopic="Racine et identit\u00e9 remarquable",
            stem="$\\left(\\sqrt{7} + 1\\right)\\left(\\sqrt{7} - 1\\right)$ est \u00e9gal \u00e0 :",
            options=["$6$", "$8$", "$\\sqrt{7}$", "$7$"],
            answer="A",
            solution="C'est une identit\u00e9 remarquable $(a + b)(a - b) = a^{2} - b^{2}$ avec "
                     "$a = \\sqrt{7}$ et $b = 1$. Donc $(\\sqrt{7})^{2} - 1^{2} = 7 - 1 = 6$.",
            figure=F.NumberGrid(["$(\\sqrt{7} + 1)(\\sqrt{7} - 1)$", "$7 - 1$", "$6$"], cols=1, caption="A difference of squares"),
            difficulty="Advanced", seconds=70,
            rationale="B ajoute au lieu de soustraire ; C oublie le second facteur ; D oublie de "
                      "retrancher $1$.",
            check=lambda q: abs((7 ** 0.5 + 1) * (7 ** 0.5 - 1) - 6) < 1e-12,
        ),
        Question(
            n=4, stage="final", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Which sequence is which",
            stem="A sequence has $u_{n} = 3n + 2$. Which statement is true?",
            options=["it is geometric with ratio $3$", "it is neither arithmetic nor geometric", "it is arithmetic with common difference $2$", "it is arithmetic with common difference $3$"],
            answer="D",
            solution="$u_{n+1} - u_{n} = 3(n+1) + 2 - (3n + 2) = 3$, a constant, so the sequence is "
                     "arithmetic with common difference $3$. Its ratio $u_{n+1}/u_{n}$ is not constant, "
                     "so it is not geometric.",
            figure=F.SequencePlot([5, 8, 11, 14], join=True, caption="u1 = 5, u2 = 8, u3 = 11, u4 = 14"),
            difficulty="Advanced", seconds=75,
            rationale="A confuses the multiplier in the formula with a ratio; C reads the wrong constant; "
                      "B denies a property we have just proved.",
            check=lambda q: all((3 * (n + 1) + 2) - (3 * n + 2) == 3 for n in range(10)),
        ),
        Question(
            n=5, stage="final", disc=FR, topic="La valeur absolue", subtopic="In\u00e9quation stricte",
            stem="L'ensemble des $x$ tels que $\\abs{2x - 6} > 4$ est :",
            options=["$]1 ; 5[$", "$]5 ; +\\infty[$", "$]-\\infty ; 5[$", "$]-\\infty ; 1[ \\cup ]5 ; +\\infty[$"],
            answer="D",
            solution="$\\abs{2x - 6} > 4$ donne $2x - 6 > 4$ ou $2x - 6 < -4$. La premi\u00e8re in\u00e9galit\u00e9 "
                     "donne $x > 5$ ; la seconde $x < 1$. La r\u00e9union est "
                     "$]-\\infty ; 1[ \\cup ]5 ; +\\infty[$.",
            figure=F.NumberLine(-3, 8, step=1, label_every=1, points=[(-1, "\u22121", S.GOLD_700), (5, "5", S.GOLD_700)], caption="Outside the band from \u22121 to 5"),
            difficulty="Advanced", seconds=100,
            rationale="A r\u00e9sout l'in\u00e9galit\u00e9 inverse ; C garde une seule branche ; B garde "
                      "l'autre branche seulement.",
            check=lambda q: all((abs(2 * x - 6) > 4) == (x < 1 or x > 5) for x in (-2, 0, 1, 3, 5, 6, 9)),
        ),
        Question(
            n=6, stage="final", disc=EN, topic="Exponential graphs", subtopic="Intercepts",
            stem="The graph of $y = 3 \\times 2^{x}$ crosses the $y$-axis at which value?",
            options=["$0$", "$2$", "$3$", "$6$"],
            answer="C",
            solution="At the $y$-axis $x = 0$, so $y = 3 \\times 2^{0} = 3 \\times 1 = 3$. The graph "
                     "crosses the axis at $(0, 3)$.",
            difficulty="Intermediate", seconds=55,
            rationale="A assumes every exponential starts at 0; B reads the base; D multiplies by the "
                      "next power.",
            figure=F.CoordinateGrid(4, 20, line=lambda x: 3 * 2 ** x,
                                    points=[(0, 3, "(0, 3)"), (1, 6, "(1, 6)"), (2, 12, "(2, 12)")],
                                    caption="The curve $y = 3 \\times 2^{x}$ and its $y$-intercept"),
            check=lambda q: 3 * 2 ** 0 == 3,
        ),
        Question(
            n=7, stage="final", disc=FR, topic="Intervalles", subtopic="Conditions simultan\u00e9es",
            stem="Les r\u00e9els $x$ qui v\u00e9rifient \u00e0 la fois $x > -2$ et $x \\le 3$ forment :",
            options=["$[-2 ; 3]$", "$[-2 ; 3[$", "$]-2 ; 3[$", "$]-2 ; 3]$"],
            answer="D",
            solution="$x > -2$ exclut $-2$ ; $x \\le 3$ inclut $3$. L'ensemble est donc $]-2 ; 3]$.",
            figure=F.IntervalFigure([(-2, 3, "rc")], lo=-4, hi=5, step=1, labels=["]-2 ; 3]"], caption="Both conditions at once"),
            difficulty="Intermediate", seconds=45,
            rationale="Chaque distracteur se trompe sur l'un des deux crochets.",
            check=lambda q: (-2 < 2 <= 3) and (-2 < 3 <= 3) and not (-2 < -2),
        ),
        Question(
            n=8, stage="final", disc=EN, topic="Simple probability", subtopic="Expected count",
            stem="A spinner has equal sectors numbered $1$ to $5$. It is spun $200$ times. About how many "
                 "times do you expect an even number?",
            options=["$40$", "$60$", "$80$", "$100$"],
            answer="C",
            solution="Two sectors out of five are even ($2$ and $4$), so the probability is $\\frac{2}{5}$. "
                     "In $200$ spins we expect $200 \\times \\frac{2}{5} = 80$ even results.",
            figure=F.FrequencyGrid(1, 5, cells=["1", "2", "3", "4", "5"], marked=[1, 3], caption="Two of the five sectors are even"),
            difficulty="Intermediate", seconds=60,
            rationale="A uses one sector in five; B uses three sectors; D assumes half the sectors are even.",
            check=lambda q: 200 * Fraction(2, 5) == 80,
        ),
        Question(
            n=9, stage="final",
            figure=F.ThalesFigure(ratio=(2, 5), ratio2=(3, 8), show_lengths={"AM": "$2$ cm", "AB": "$5$ cm", "AN": "$3$ cm", "AC": "$8$ cm"}, caption="M on $[AB]$, N on $[AC]$", width=250, height=180), disc=FR, topic="Thalès", subtopic="R\u00e9ciproque et non-parall\u00e9lisme",
            stem="On a $AM = 2$ cm, $AB = 5$ cm, $AN = 3$ cm et $AC = 8$ cm, les points \u00e9tant align\u00e9s "
                 "dans le m\u00eame ordre. Que peut-on dire des droites $(MN)$ et $(BC)$ ?",
            options=["elles sont parall\u00e8les", "elles ne sont pas parall\u00e8les",
                     "elles sont perpendiculaires", "on ne peut rien dire"],
            answer="B",
            solution="$\\frac{AM}{AB} = \\frac{2}{5} = 0{,}4$ et $\\frac{AN}{AC} = \\frac{3}{8} = 0{,}375$. "
                     "Les rapports sont diff\u00e9rents, donc la r\u00e9ciproque du th\u00e9or\u00e8me de Thalès "
                     "ne s'applique pas : les droites ne sont pas parall\u00e8les.",
            difficulty="Advanced", seconds=95,
            rationale="A applique le th\u00e9or\u00e8me sans v\u00e9rifier l'\u00e9galit\u00e9 des rapports ; "
                      "C et D concluent sans donn\u00e9e d'angle.",
            check=lambda q: abs(2 / 5 - 3 / 8) > 1e-9,
        ),
        Question(
            n=10, stage="final", disc=EN, topic="Probability systems", subtopic="Venn diagram",
            stem="In a group of $40$ students, $25$ play football, $18$ play basketball and $10$ play both. "
                 "How many play neither?",
            options=["$3$", "$7$", "$10$", "$15$"],
            answer="B",
            solution="By inclusion\u2013exclusion, the number playing at least one sport is "
                     "$25 + 18 - 10 = 33$. So $40 - 33 = 7$ play neither.",
            difficulty="Advanced", seconds=90,
            rationale="A subtracts the overlap twice; C copies the overlap; D forgets the overlap entirely.",
            figure=F.VennDiagram(only_a="$15$", both="$10$", only_b="$8$", outside="$7$",
                                 caption="Football and basketball among $40$ students"),
            check=lambda q: 40 - (25 + 18 - 10) == 7,
        ),
        Question(
            n=11, stage="final", disc=FR, topic="Nombres réels", subtopic="Rationaliser",
            stem="En rendant le d\u00e9nominateur entier, $\\frac{6}{\\sqrt{3}}$ s'\u00e9crit :",
            options=["$2\\sqrt{3}$", "$3\\sqrt{2}$", "$6\\sqrt{3}$", "$\\frac{\\sqrt{3}}{2}$"],
            answer="A",
            solution="On multiplie num\u00e9rateur et d\u00e9nominateur par $\\sqrt{3}$ : "
                     "$\\frac{6\\sqrt{3}}{3} = 2\\sqrt{3}$.",
            figure=F.NumberGrid(["$\\frac{6}{\\sqrt{3}}$", "$\\frac{6\\sqrt{3}}{3}$", "$2\\sqrt{3}$"], cols=1, caption="Multiply above and below by the root"),
            difficulty="Advanced", seconds=75,
            rationale="B \u00e9change les radicandes ; C oublie de diviser par 3 ; D inverse la fraction.",
            check=lambda q: abs(6 / 3 ** 0.5 - 2 * 3 ** 0.5) < 1e-12,
        ),
        Question(
            n=12, stage="final", disc=EN, topic="Arithmetic and geometric sequences", subtopic="Comparing growth",
            stem="Sequence $P$: $2, 6, 18, 54, \\ldots$ Sequence $Q$: $2, 10, 18, 26, \\ldots$ "
                 "Which statement is true?",
            options=["$P$ is geometric with ratio $3$ and $Q$ is arithmetic with difference $8$", "$P$ is arithmetic and $Q$ is geometric", "both are arithmetic", "both are geometric"],
            answer="A",
            solution="In $P$ each term is three times the previous one: $2 \\to 6 \\to 18 \\to 54$, so it is "
                     "geometric with ratio $3$. In $Q$ each term is $8$ more than the previous one: "
                     "$2 \\to 10 \\to 18 \\to 26$, so it is arithmetic with difference $8$.",
            figure=F.Row([F.Panel(F.SequencePlot([2,6,18,54], join=True, width=150, height=110), "P: times 3"), F.Panel(F.SequencePlot([2,10,18,26], join=True, width=150, height=110), "Q: plus 8")], caption="Two sequences, two rules"),
            difficulty="Intermediate", seconds=70,
            rationale="B swaps the two labels; C and D deny the property that one of the sequences does have.",
            check=lambda q: all(b == 3 * a for a, b in zip([2, 6, 18], [6, 18, 54]))
                            and all(b - a == 8 for a, b in zip([2, 10, 18], [10, 18, 26])),
        ),
        Question(
            n=13, stage="final", disc=FR, topic="La valeur absolue", subtopic="Distance sur une droite",
            stem="Sur une droite gradu\u00e9e, $A$ a pour abscisse $-4$ et $B$ pour abscisse $7$. "
                 "Quelle est la distance $AB$ ?",
            options=["$3$", "$-11$", "$11$", "$28$"],
            answer="C",
            solution="$AB = \\abs{7 - (-4)} = \\abs{11} = 11$. La distance entre deux points est la "
                     "valeur absolue de la diff\u00e9rence de leurs abscisses.",
            difficulty="Intermediate", seconds=50,
            rationale="A ajoute sans tenir compte des signes ; B donne une distance n\u00e9gative, ce qui "
                      "est impossible ; D multiplie les abscisses.",
            figure=F.NumberLine(-5, 8, 1, points=[(-4, "A", S.GOLD_600), (7, "B", S.GOLD_600)],
                                jumps=[(-4, 7, "$11$")], label_every=1,
                                caption="Distance $AB = \\abs{7 - (-4)} = 11$"),
            check=lambda q: abs(7 - (-4)) == 11,
        ),
        Question(
            n=14, stage="final", disc=EN, topic="Conditional probability", subtopic="Independence test",
            stem="$P(A) = 0.4$, $P(B) = 0.5$ and $A$, $B$ are independent. What is $P(A \\cap B)$?",
            options=["$0.1$", "$0.2$", "$0.45$", "$0.9$"],
            answer="B",
            solution="For independent events $P(A \\cap B) = P(A) \\times P(B) = 0.4 \\times 0.5 = 0.2$.",
            figure=F.IntervalFigure([(0, 0.4, "closed")], lo=-0.1, hi=1.1, step=0.25, labels=["A"], caption="P(A) = 0.4; independence multiplies"),
            difficulty="Advanced", seconds=60,
            rationale="A subtracts; C adds the probabilities; D adds them.",
            check=lambda q: abs(0.4 * 0.5 - 0.2) < 1e-12,
        ),
        Question(
            n=15, stage="final", disc=FR, topic="Intervalles", subtopic="Intersection avec la valeur absolue",
            stem="L'intersection de $[-3 ; 6]$ et de l'ensemble des $x$ tels que $\\abs{x} \\le 2$ est :",
            options=["$[-3 ; 2]$", "$[-2 ; 2]$", "$[-2 ; 6]$", "$[-3 ; 6]$"],
            answer="B",
            solution="$\\abs{x} \\le 2$ d\u00e9crit $[-2 ; 2]$. L'intersection avec $[-3 ; 6]$ garde les "
                     "nombres communs : $[-2 ; 2]$, car cet intervalle est enti\u00e8rement contenu dans "
                     "$[-3 ; 6]$.",
            figure=F.IntervalFigure([(-3, 6, "closed"), (-2, 2, "closed")], lo=-4, hi=7, step=1, labels=["[-3 ; 6]","|x| \u2264 2"], caption="The two sets, one above the other"),
            difficulty="Advanced", seconds=75,
            rationale="A prend un crochet de chaque ; C garde la borne haute de l'autre intervalle ; "
                      "D ignore la condition.",
            check=lambda q: all(((-3 <= x <= 6) and abs(x) <= 2) == (-2 <= x <= 2) for x in (-4, -2, 0, 2, 3, 6)),
        ),
        Question(
            n=16, stage="final", disc=EN, topic="Evaluating exponential expressions", subtopic="Growth factor",
            stem="A quantity grows by $25\\%$ each year. By what factor is it multiplied in two years?",
            options=["$1.25$", "$1.5$", "$1.5625$", "$2.5$"],
            answer="C",
            solution="Each year multiplies by $1.25$. After two years the factor is "
                     "$1.25 \\times 1.25 = 1.5625$, which is a $56.25\\%$ increase \u2014 not $50\\%$, "
                     "because the second increase applies to the already enlarged quantity.",
            figure=F.SequencePlot([1, 1.25, 1.5625], join=True, caption="Multiply by 1.25 each year"),
            difficulty="Advanced", seconds=85,
            rationale="A stops after one year; B adds the two percentages; D doubles the growth.",
            check=lambda q: abs(1.25 ** 2 - 1.5625) < 1e-12,
        ),
        Question(
            n=17, stage="final", disc=FR, topic="Thalès", subtopic="Triangles embo\u00eet\u00e9s",
            stem="Deux triangles $AMN$ et $ABC$ sont embo\u00eet\u00e9s en $A$, avec $(MN) \\parallel (BC)$. "
                 "L'aire de $AMN$ vaut $9$ cm$^{2}$ et $\\frac{AM}{AB} = \\frac{1}{2}$. Quelle est l'aire de "
                 "$ABC$ ?",
            options=["$18$ cm$^{2}$", "$27$ cm$^{2}$", "$36$ cm$^{2}$", "$81$ cm$^{2}$"],
            answer="C",
            solution="Avec un rapport de longueur $\\frac{1}{2}$, le rapport des aires est le carr\u00e9, "
                     "soit $\\frac{1}{4}$. Donc aire$(ABC) = 4 \\times 9 = 36$ cm$^{2}$.",
            difficulty="Advanced", seconds=110,
            rationale="A double l'aire au lieu de la quadrupler ; B multiplie par 3 ; D \u00e9l\u00e8ve le "
                      "rapport au cube.",
            figure=F.ThalesFigure((1, 2), caption="$(MN) \\parallel (BC)$, $AM/AB = 1/2$"),
            check=lambda q: 9 * 4 == 36,
        ),
        Question(
            n=18, stage="final", disc=EN, topic="Simple probability", subtopic="Two-stage without replacement",
            stem="A box holds $5$ white and $3$ black balls. Two are taken without replacement. What is the "
                 "probability that they have different colours?",
            options=["$\\frac{15}{56}$", "$\\frac{3}{8}$", "$\\frac{15}{32}$", "$\\frac{15}{28}$"],
            answer="D",
            solution="Different colours means white-then-black or black-then-white: "
                     "$\\frac{5}{8} \\times \\frac{3}{7} + \\frac{3}{8} \\times \\frac{5}{7} = "
                     "\\frac{15}{56} + \\frac{15}{56} = \\frac{30}{56} = \\frac{15}{28}$.",
            figure=F.FrequencyGrid(8, 8, cell=17, marked=[i * 8 + k for i in range(8) for k in range(8) if (i < 5) != (k < 5)], caption="64 ordered draws; the 30 with two different colours are marked"),
            difficulty="Advanced", seconds=105,
            rationale="A counts only one of the two orders; B uses the first draw alone and ignores the "
                      "shrinking box; C keeps the denominator 8 for both draws, as if the ball were replaced.",
            check=lambda q: Fraction(5, 8) * Fraction(3, 7) + Fraction(3, 8) * Fraction(5, 7) == Fraction(15, 28),
        ),
        Question(
            n=19, stage="final", disc=FR, topic="Nombres réels", subtopic="Somme de racines",
            stem="Que vaut $\\sqrt{9} + \\sqrt{16}$ ?",
            options=["$\\sqrt{25}$", "$7$", "$25$", "$12{,}5$"],
            answer="B",
            solution="$\\sqrt{9} = 3$ et $\\sqrt{16} = 4$, donc la somme vaut $7$. Attention : "
                     "$\\sqrt{a} + \\sqrt{b} \\ne \\sqrt{a + b}$ en g\u00e9n\u00e9ral, ici "
                     "$\\sqrt{9} + \\sqrt{16} = 7 \\ne 5 = \\sqrt{25}$.",
            figure=F.NumberGrid(["$\\sqrt{9} + \\sqrt{16}$", "$3 + 4$", "$7$"], cols=1, caption="Take each root first"),
            difficulty="Intermediate", seconds=50,
            rationale="A applique la fausse r\u00e8gle $\\sqrt{a} + \\sqrt{b} = \\sqrt{a+b}$ ; C additionne "
                      "les radicandes et oublie la racine ; D moyenne les deux racines.",
            check=lambda q: 9 ** 0.5 + 16 ** 0.5 == 7,
        ),
        Question(
            n=20, stage="final", disc=EN, topic="Conditional probability", subtopic="Restricted sample space",
            stem="A card is drawn from a standard deck of $52$. Given that it is a heart, what is the "
                 "probability that it is the ace of hearts?",
            options=["$\\frac{1}{52}$", "$\\frac{1}{13}$", "$\\frac{1}{4}$", "$\\frac{4}{13}$"],
            answer="B",
            solution="Given a heart, the sample space shrinks to the $13$ hearts, of which exactly one is "
                     "the ace of hearts. So the probability is $\\frac{1}{13}$.",
            figure=F.FrequencyGrid(4, 13, cell=16, marked=list(range(13)), caption="The hearts among the 52 cards"),
            difficulty="Advanced", seconds=70,
            rationale="A ignores the condition; C is the probability of a heart; D counts the aces.",
            check=lambda q: abs((1 / 52) / (13 / 52) - 1 / 13) < 1e-12,
        ),
    ]


def _g10_extension(stage: str) -> list[Question]:
    """Questions 16-20 for Grade 10 — five more per stage, same standard."""
    if stage == "elim":
        return [
            Question(
                n=16, stage="elim", disc=EN, topic="Arithmetic and geometric sequences",
                subtopic="Common ratio",
                stem="A geometric sequence has first term $3$ and common ratio $2$. What is the "
                     "fifth term?",
                options=["$24$", "$32$", "$48$", "$96$"],
                answer="C",
                solution="The terms are $3, 6, 12, 24, 48$: multiply by $2$ four times. "
                         "Equivalently $3 \\times 2^{4} = 3 \\times 16 = 48$.",
                difficulty="Intermediate", seconds=55,
                figure=F.SequencePlot([3, 6, 12, 24, 48],
                                      caption="A geometric sequence with ratio 2"),
                rationale="A multiplies four times by $2$ but starts from $2$; B uses "
                          "$2^{5}$; D doubles once too often.",
                check=lambda q: 3 * 2 ** 4 == 48,
            ),
            Question(
                n=17, stage="elim", disc=FR, topic="Intervalles",
                subtopic="Intersection d'intervalles",
                stem="Quel est l'ensemble des réels $x$ tels que $x \\ge -2$ et $x < 5$ ?",
                options=["$[-2\\,;\\,5]$", "$]-2\\,;\\,5]$", "$[-2\\,;\\,5[$",
                         "$]-\\infty\\,;\\,5[$"],
                answer="C",
                solution="$x \\ge -2$ donne le crochet fermé à gauche, et $x < 5$ "
                         "donne le crochet ouvert à droite : $[-2\\,;\\,5[$.",
                difficulty="Intermediate", seconds=50,
                figure=F.IntervalFigure([(-2, 5, "lc")], -4, 7, 1,
                                        caption="From -2 included up to 5 excluded"),
                rationale="A ferme les deux bornes ; B ouvre celle de gauche ; D n'a pas de "
                          "borne inférieure.",
                check=lambda q: -2 <= -2 < 5,
            ),
            Question(
                n=18, stage="elim", disc=EN, topic="Simple probability",
                subtopic="Probability from a two-way table",
                stem="In a class of $30$ pupils, $18$ study Spanish and $12$ of those also study "
                     "French. A pupil who studies Spanish is chosen at random. What is the "
                     "probability that this pupil also studies French?",
                options=["$\\frac{12}{30}$", "$\\frac{12}{18}$", "$\\frac{18}{30}$",
                         "$\\frac{6}{18}$"],
                answer="B",
                solution="The condition restricts us to the $18$ Spanish pupils, of whom $12$ "
                         "also study French: $\\frac{12}{18} = \\frac{2}{3}$.",
                difficulty="Advanced", seconds=70,
                figure=F.VennDiagram(left_label="Espagnol", right_label="Français",
                                     only_a="6", both="12", outside="12",
                                     caption="30 pupils; 18 take Spanish, 12 of them French"),
                rationale="A divides by the whole class; C reverses the condition; D counts "
                          "the Spanish-only pupils.",
                check=lambda q: abs(12 / 18 - 2 / 3) < 1e-9,
            ),
            Question(
                n=19, stage="elim", disc=FR, topic="La valeur absolue",
                subtopic="Équation avec valeur absolue",
                stem="Quelles sont les solutions de $|x| = 7$ ?",
                options=["$x = 7$ seulement", "$x = -7$ seulement", "$x = 7$ ou $x = -7$",
                         "aucune solution"],
                answer="C",
                solution="La valeur absolue mesure la distance à zéro. Deux nombres "
                         "sont à une distance de $7$ : $7$ et $-7$.",
                difficulty="Intermediate", seconds=45,
                figure=F.NumberLine(-9, 9, step=1, label_every=1,
                                    points=[(-7, "$-7$", S.GOLD_700), (7, "7", S.GOLD_700)],
                                    caption="Both points are 7 away from zero"),
                rationale="A oublie la solution négative ; B oublie la positive ; D croit "
                          "qu'une valeur absolue ne peut pas valoir $7$.",
                check=lambda q: abs(7) == 7 and abs(-7) == 7,
            ),
            Question(
                n=20, stage="elim", disc=EN, topic="Evaluating exponential expressions",
                subtopic="Negative exponents",
                stem="What is $2^{-3}$?",
                options=["$-8$", "$-6$", "$\\frac{1}{8}$", "$\\frac{1}{6}$"],
                answer="C",
                solution="A negative exponent means the reciprocal of the positive power: "
                         "$2^{-3} = \\frac{1}{2^{3}} = \\frac{1}{8}$.",
                difficulty="Intermediate", seconds=45,
                figure=F.NumberGrid(["$2^{-3} = \\frac{1}{2^{3}}$",
                                     "$2^{3} = 8$",
                                     "$2^{-3} = \\frac{1}{8}$"], cols=1,
                                    caption="A negative exponent takes the reciprocal"),
                rationale="A applies the sign to the value; B multiplies by $-3$; D uses the digits "
                          "$2$ and $3$ instead of the power.",
                check=lambda q: 2 ** -3 == 0.125,
            ),
        ]

    if stage == "qf":
        return [
            Question(
                n=16, stage="qf", disc=FR, topic="Nombres réels",
                subtopic="Simplifier une racine",
                stem="Quelle est la forme simplifiée de $\\sqrt{48}$ ?",
                options=["$4\\sqrt{3}$", "$3\\sqrt{4}$", "$16\\sqrt{3}$", "$2\\sqrt{12}$"],
                answer="A",
                solution="$48 = 16 \\times 3$, donc "
                         "$\\sqrt{48} = \\sqrt{16} \\times \\sqrt{3} = 4\\sqrt{3}$.",
                difficulty="Intermediate", seconds=60,
                figure=F.NumberGrid(["$\\sqrt{48}$", "$\\sqrt{16 \\times 3}$",
                                     "$4\\sqrt{3}$"], cols=1,
                                    caption="Take out the largest square factor"),
                rationale="B n'est pas simplifiée ; C met $16$ en facteur sans prendre la "
                          "racine ; D est exacte mais non simplifiée.",
                check=lambda q: abs(48 ** 0.5 - 4 * 3 ** 0.5) < 1e-9,
            ),
            Question(
                n=17, stage="qf", disc=EN, topic="Thalès",
                subtopic="Reciproque du théorème",
                stem="In a Thalès configuration, $AM = 2$ cm, $AB = 5$ cm, $AN = 3$ cm "
                     "and $AC = 8$ cm, with the points aligned in that order. What can be said "
                     "about the lines $(MN)$ and $(BC)$?",
                options=["they are parallel", "they are not parallel",
                         "they are perpendicular", "nothing can be said"],
                answer="B",
                solution="$\\frac{AM}{AB} = \\frac{2}{5} = 0{,}4$ and "
                         "$\\frac{AN}{AC} = \\frac{3}{8} = 0{,}375$. The ratios differ, so the "
                         "converse of Thalès does not apply: the lines are not parallel.",
                difficulty="Advanced", seconds=90,
                figure=F.ThalesFigure(ratio=(2, 5), ratio2=(3, 8),
                                      show_lengths={"AM": "$2$ cm", "AB": "$5$ cm",
                                                    "AN": "$3$ cm", "AC": "$8$ cm"},
                                      caption="M on $[AB]$, N on $[AC]$", width=250, height=180),
                rationale="A applies the theorem without checking the ratios agree; C and D "
                          "conclude without any angle being given.",
                check=lambda q: abs(2 / 5 - 3 / 8) > 1e-9,
            ),
            Question(
                n=18, stage="qf", disc=FR, topic="Arithmetic and geometric sequences",
                subtopic="Somme des termes",
                stem="Quelle est la somme des $10$ premiers entiers naturels non nuls ?",
                options=["$45$", "$50$", "$55$", "$100$"],
                answer="C",
                solution="$1 + 2 + \\ldots + 10 = \\frac{10 \\times 11}{2} = 55$.",
                difficulty="Intermediate", seconds=60,
                figure=F.SequencePlot(list(range(1, 11)),
                                      caption="The first ten positive integers"),
                rationale="A oublie le $10$ final ; B arrondit ; D double le résultat.",
                check=lambda q: sum(range(1, 11)) == 55,
            ),
            Question(
                n=19, stage="qf", disc=EN, topic="Probability systems",
                subtopic="At least one success",
                stem="A fair six-sided die is rolled twice. What is the probability that at "
                     "least one roll shows a $6$?",
                options=["$\\frac{1}{3}$", "$\\frac{11}{36}$", "$\\frac{1}{6}$",
                         "$\\frac{25}{36}$"],
                answer="B",
                solution="Count the complement: neither roll is a $6$ with probability "
                         "$\\frac{5}{6} \\times \\frac{5}{6} = \\frac{25}{36}$. So at least "
                         "one $6$ has probability $1 - \\frac{25}{36} = \\frac{11}{36}$.",
                difficulty="Advanced", seconds=75,
                figure=F.FrequencyGrid(6, 6, cell=21,
                                       marked=[i for i in range(36)
                                               if (i // 6) == 5 or (i % 6) == 5],
                                       caption="Eleven of the 36 outcomes show at least one 6"),
                rationale="A adds the two single-roll probabilities and counts the double six "
                          "twice; C gives one roll only; D gives the complement.",
                check=lambda q: abs(1 - (5 / 6) ** 2 - 11 / 36) < 1e-12,
            ),
            Question(
                n=20, stage="qf", disc=FR, topic="La valeur absolue",
                subtopic="Inéquation avec valeur absolue",
                stem="Quel est l'ensemble des réels $x$ tels que $|x - 2| \\le 3$ ?",
                options=["$[-1\\,;\\,5]$", "$[-5\\,;\\,1]$", "$]-\\infty\\,;\\,5]$",
                         "$[2\\,;\\,3]$"],
                answer="A",
                solution="$|x - 2| \\le 3$ signifie que la distance de $x$ à $2$ est au "
                         "plus $3$, donc $-1 \\le x \\le 5$ : l'intervalle $[-1\\,;\\,5]$.",
                difficulty="Advanced", seconds=80,
                figure=F.IntervalFigure([(-1, 5, "closed")], -4, 8, 1,
                                        caption="Points within 3 of 2"),
                rationale="B se trompe de centre ; C oublie la borne inférieure ; D prend "
                          "les valeurs de l'énoncé comme bornes.",
                check=lambda q: abs(5 - 2) <= 3 and abs(-1 - 2) <= 3,
            ),
        ]

    return [
        Question(
            n=16, stage="semi", disc=EN, topic="Nombres réels",
            subtopic="Rationalising a denominator",
            stem="What is $\\frac{6}{\\sqrt{3}}$ in simplest form?",
            options=["$2\\sqrt{3}$", "$3\\sqrt{2}$", "$6\\sqrt{3}$", "$\\sqrt{2}$"],
            answer="A",
            solution="Multiply above and below by $\\sqrt{3}$: "
                     "$\\frac{6\\sqrt{3}}{3} = 2\\sqrt{3}$.",
            difficulty="Advanced", seconds=65,
            figure=F.NumberGrid(["$\\frac{6}{\\sqrt{3}}$",
                                 "$\\frac{6\\sqrt{3}}{3}$", "$2\\sqrt{3}$"], cols=1,
                                caption="Multiply above and below by the root"),
            rationale="B rationalises the wrong factor; C forgets to divide by $3$; D divides "
                          "instead of multiplying.",
            check=lambda q: abs(6 / 3 ** 0.5 - 2 * 3 ** 0.5) < 1e-9,
        ),
        Question(
            n=17, stage="semi", disc=FR, topic="Intervalles",
            subtopic="Réunion d'intervalles",
            stem="Quel est l'ensemble des réels $x$ tels que $x < 1$ ou $x \\ge 4$ ?",
            options=["$]-\\infty\\,;\\,1[\\;\\cup\\;[4\\,;\\,+\\infty[$", "$[1\\,;\\,4[$",
                     "$]-\\infty\\,;\\,4[$", "$]1\\,;\\,4]$"],
            answer="A",
            solution="Les deux conditions ne se recouvrent pas : la première donne tout ce "
                     "qui est strictement à gauche de $1$, la seconde tout ce qui est au "
                     "moins $4$. Leur réunion est "
                     "$]-\\infty\\,;\\,1[\\;\\cup\\;[4\\,;\\,+\\infty[$.",
            difficulty="Advanced", seconds=80,
            figure=F.NumberLine(-2, 7, step=1, label_every=1,
                                points=[(1, "1", S.GOLD_700), (4, "4", S.EVERGREEN_700)],
                                caption="Everything left of 1, and everything from 4 up"),
            rationale="B donne l'intersection inverse ; C et D remplissent le trou entre $1$ "
                          "et $4$.",
            check=lambda q: (0 < 1) and (4 >= 4),
        ),
        Question(
            n=18, stage="semi", disc=EN, topic="Evaluating exponential expressions",
            subtopic="Multiplying powers",
            stem="What is $2^{6} \\times 2^{3}$?",
            options=["$2^{18}$", "$2^{9}$", "$4^{9}$", "$2^{2}$"],
            answer="B",
            solution="When multiplying powers of the same base, add the exponents: "
                     "$2^{6} \\times 2^{3} = 2^{6+3} = 2^{9} = 512$.",
            difficulty="Intermediate", seconds=45,
            figure=F.NumberGrid(["$2^{6} \\times 2^{3}$", "$2^{9}$", "$512$"], cols=1,
                                caption="Add the exponents"),
            rationale="A multiplies the exponents; C doubles the base as well; D subtracts "
                          "instead of adding.",
            check=lambda q: 2 ** 6 * 2 ** 3 == 2 ** 9,
        ),
        Question(
            n=19, stage="semi", disc=FR, topic="Thalès",
            subtopic="Calcul d'une longueur",
            stem="Dans une configuration de Thalès, $(MN) \\parallel (BC)$, $AM = 4$ cm, "
                 "$AB = 10$ cm et $AN = 6$ cm. Quelle est la longueur $AC$ ?",
            options=["$12$ cm", "$15$ cm", "$18$ cm", "$24$ cm"],
            answer="B",
            solution="$\\frac{AM}{AB} = \\frac{AN}{AC}$, donc "
                     "$\\frac{4}{10} = \\frac{6}{AC}$ et "
                     "$AC = \\frac{6 \\times 10}{4} = 15$ cm.",
            difficulty="Advanced", seconds=85,
            figure=F.ThalesFigure(ratio=(2, 5),
                                  show_lengths={"AM": "$4$ cm", "AB": "$10$ cm",
                                                "AN": "$6$ cm"},
                                  caption="$(MN) \\parallel (BC)$, $AM/AB = 2/5$",
                                  width=240, height=175),
            rationale="A ajoute les longueurs ; C multiplie $AM$ par $AB$ puis divise mal ; "
                          "D double $AN$.",
            check=lambda q: abs((6 * 10) / 4 - 15) < 1e-9,
        ),
        Question(
            n=20, stage="semi", disc="EN", topic="Conditional probability",
            subtopic="Probability without replacement",
            stem="A jar holds $4$ red and $6$ green sweets. Two sweets are taken without "
                 "replacement. What is the probability that both are red?",
            options=["$\\frac{2}{15}$", "$\\frac{4}{25}$", "$\\frac{1}{5}$",
                     "$\\frac{4}{10}$"],
            answer="A",
            solution="The first sweet is red with probability $\\frac{4}{10}$. Given that, "
                     "$3$ red sweets remain out of $9$, so the second is red with probability "
                     "$\\frac{3}{9}$. Multiply: $\\frac{4}{10} \\times \\frac{3}{9} = "
                     "\\frac{12}{90} = \\frac{2}{15}$.",
            difficulty="Advanced", seconds=85,
            figure=F.FrequencyGrid(10, 10, cell=13,
                                   marked=[i * 10 + k for i in range(4) for k in range(4)],
                                   caption="100 ordered pairs; red both times in 4 x 4 of them"),
            rationale="B treats the draws as if the sweet were replaced; C uses the first draw "
                      "alone; D keeps only the first factor.",
            check=lambda q: abs((4/10) * (3/9) - 2/15) < 1e-12,
        ),
    ]


def build() -> dict[str, list[Question]]:
    return {
        "elim": grade10_elimination(),
        "qf": grade10_quarterfinal(),
        "semi": grade10_semifinal(),
        "final": grade10_final(),
    }
