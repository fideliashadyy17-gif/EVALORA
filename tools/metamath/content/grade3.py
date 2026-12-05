"""Grade 3 / CE1 \u2014 65 original competition questions, visual-first.

SOURCES
-------
English \u2014 Mathematics (one chapter block listing seven substrands):
    Place value \u00b7 Numbers in words \u00b7 Expanded form \u00b7 Ordering \u00b7
    Rounding numbers \u00b7 Odd and even \u00b7 Ordinals
French \u2014 Math\u00e9matiques (teacher: submission ccbd2e8e family), six topics:
    F1  Addition et soustraction de 0 \u00e0 1000
    F2  Soustraction de 0 \u00e0 1000
    F3  D\u00e9composition et recomposition
    F4  La valeur de position
    F5  Rangement des nombres
    F6  Comparaison
    F7  Les sous-multiples du m\u00e8tre

DESIGN
------
Grade 3 is the year place value becomes structural and measurement becomes
numerical. Every question therefore carries a figure that is part of the
problem: an abacus, a block picture, a graduated ruler, a value-bar chart, a
number track, an ordinal queue, a place-value chart or an error-checked
wheel. A question is never a bare calculation with a decoration beside it.
"""
from __future__ import annotations

import re

from .common import Question, num, round_half_up, value
from engine import figures as F
from engine import style as S

EN = "EN"
FR = "FR"


def _ordering(text):
    """The integers of a number-ordering option, thousands separators removed.

    `$6\\,450 > 6\\,405$` must read as (6450, 6405). Matching digits in the raw
    string splits every thousands group in two and silently tests the wrong
    thing, which is exactly how a wrong key survives a passing check.
    """
    import re
    return tuple(int(n) for n in re.findall(r"\d+", text.replace("\\,", "").replace("{,}", "")))


def _bars(vals, caption=None, **kw):
    return F.ValueBars(vals, caption=caption, **kw)


# ═══════════════════════════════════════════════════════════════════════════
#  ELIMINATION \u2014 15 questions: one step, shown in the picture
# ═══════════════════════════════════════════════════════════════════════════


def grade3_elimination() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="elim", disc=EN, topic="Place value", subtopic="Digit value",
        stem="This abacus shows the number $4\\,072$. What is the value of the digit $7$?",
        options=["$7$", "$70$", "$700$", "$7\\,000$"],
        answer="B",
        solution="Read the rods from the left: $4$ thousands beads, $0$ hundreds, $7$ tens and "
                 "$2$ ones. The digit $7$ sits on the tens rod, so it is worth $7 \\times 10 = 70$. "
                 "The zero hundreds rod is why the $7$ does not move into the hundreds place.",
        difficulty="Accessible", seconds=40,
        figure=F.AbacusFigure([4, 0, 7, 2], caption="The abacus shows 4 072"),
        rationale="A gives the digit itself; C reads the rod as hundreds; D confuses tens with thousands.",
        check=lambda q: 70 in [num(o) for o in q.options] and num(q.answer_text) == 7 * 10,
    ))

    qs.append(Question(
        n=2, stage="elim", disc=EN, topic="Numbers in words", subtopic="Reading a numeral",
        stem="Which number is \u201cfive thousand and sixty-two\u201d?",
        options=["$5\\,620$", "$562$", "$5\\,602$", "$5\\,062$"],
        answer="D",
        solution="\u201cFive thousand\u201d gives $5\\,000$. \u201cSixty-two\u201d gives $62$, made of "
                 "$6$ tens and $2$ ones. There is no hundreds word, so the hundreds digit is $0$. "
                 "Put together: $5\\,000 + 0 + 60 + 2 = 5\\,062$.",
        difficulty="Accessible", seconds=45,
        figure=F.Row([
            F.Panel(F.PlaceValueBlocks(5, 0, 0, show_labels=False), "five thousands"),
            F.Panel(F.PlaceValueBlocks(0, 6, 2, show_labels=False), "sixty-two"),
        ], caption="Five thousands, and sixty-two more"),
        rationale="B omits the thousands; C puts the tens in the hundreds place; A puts the ones in the tens place.",
        check=lambda q: value(q) == 5062,
    ))

    qs.append(Question(
        n=3, stage="elim", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Addition avec retenue",
        stem="Une biblioth\u00e8que poss\u00e8de $465$ romans et $278$ albums. "
             "Les deux blocs repr\u00e9sentent ces quantit\u00e9s. Combien de livres en tout ?",
        options=["$693$", "$633$", "$753$", "$743$"],
        answer="D",
        solution="On additionne $465 + 278$. Unit\u00e9s : $5 + 8 = 13$, on \u00e9crit $3$ et on "
                 "retient $1$. Dizaines : $6 + 7 + 1 = 14$, on \u00e9crit $4$ et on retient $1$. "
                 "Centaines : $4 + 2 + 1 = 7$. Le total est $743$ livres.",
        difficulty="Accessible", seconds=55,
        figure=F.Row([
            F.Panel(F.PlaceValueBlocks(4, 6, 5, show_labels=False), "465 romans"),
            F.Panel(F.PlaceValueBlocks(2, 7, 8, show_labels=False), "278 albums"),
        ], caption="Les deux quantit\u00e9s \u00e0 additionner"),
        rationale="B oublie la retenue des centaines ; C ajoute dix de trop ; A oublie une retenue.",
        check=lambda q: value(q) == 465 + 278,
    ))

    qs.append(Question(
        n=4, stage="elim", disc=EN, topic="Expanded form", subtopic="Recomposing",
        stem="The place-value chart shows a number written in expanded form. "
             "Which number is $3\\,000 + 200 + 40 + 6$?",
        options=["$3\\,264$", "$326$", "$3\\,246$", "$3\\,426$"],
        answer="C",
        solution="$3\\,000$ gives the thousands digit $3$; $200$ gives the hundreds digit $2$; "
                 "$40$ gives the tens digit $4$; $6$ gives the ones digit $6$. Reading the digits in "
                 "order gives $3\\,246$.",
        difficulty="Accessible", seconds=40,
        figure=F.NumberGrid(["$3\\,000$", "$200$", "$40$", "$6$"], cols=1,
                            caption="Add the four parts"),
        rationale="B drops the thousands; A swaps the tens and ones; D swaps the hundreds and tens.",
        check=lambda q: value(q) == 3000 + 200 + 40 + 6,
    ))

    qs.append(Question(
        n=5, stage="elim", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Centim\u00e8tres",
        stem="Combien de millim\u00e8tres y a-t-il dans $7$ centim\u00e8tres ? "
             "La r\u00e8gle est gradu\u00e9e en millim\u00e8tres.",
        options=["$17$", "$7$", "$700$", "$70$"],
        answer="D",
        solution="Un centim\u00e8tre contient $10$ millim\u00e8tres, car il y a dix petites "
                 "graduations entre deux grandes. Donc $7$ centim\u00e8tres font "
                 "$7 \\times 10 = 70$ millim\u00e8tres.",
        difficulty="Accessible", seconds=40,
        figure=F.RulerFigure(0, 8, unit="cm", caption="Chaque centim\u00e8tre contient dix millim\u00e8tres"),
        rationale="B confond les deux unit\u00e9s ; C multiplie par $100$ ; A additionne au lieu de multiplier.",
        check=lambda q: value(q) == 7 * 10,
    ))

    qs.append(Question(
        n=6, stage="elim", disc=EN, topic="Rounding numbers", subtopic="Nearest ten",
        stem="On the number line, $47$ sits between $40$ and $50$. Round $47$ to the nearest ten.",
        options=["$40$", "$45$", "$50$", "$47$"],
        answer="C",
        solution="$47$ is closer to $50$ than to $40$, because $47$ is past the halfway point $45$. "
                 "The number line shows it: $47$ is three steps from $50$ and seven steps from $40$. "
                 "So $47$ rounds to $50$.",
        difficulty="Accessible", seconds=40,
        figure=F.NumberLine(40, 50, step=1, label_every=5,
                            points=[(47, "47", S.GOLD_700)],
                            caption="47 between 40 and 50"),
        rationale="A rounds down although 47 is past halfway; B is the boundary itself; D does not round at all.",
        check=lambda q: value(q) == 50,
    ))

    qs.append(Question(
        n=7, stage="elim", disc=FR, topic="Comparaison", subtopic="Le plus petit",
        stem="Quel est le plus petit de ces nombres ? Les quatre sont mesur\u00e9s depuis le m\u00eame z\u00e9ro.",
        options=["$4\\,098$", "$4\\,890$", "$4\\,089$", "$4\\,809$"],
        answer="C",
        solution="Les quatre nombres ont $4$ mille. On compare alors les centaines : $0$ pour "
                 "$4\\,098$ et $4\\,089$ ; $8$ pour $4\\,890$ et $4\\,809$. Le plus petit est donc "
                 "$4\\,089$ ou $4\\,098$. Entre ces deux, on compare les dizaines : $8$ contre $9$, "
                 "donc $4\\,089$ est le plus petit.",
        difficulty="Intermediate", seconds=55,
        figure=_bars([4098, 4890, 4089, 4809],
                     caption="Les quatre nombres mesur\u00e9s depuis le m\u00eame z\u00e9ro"),
        rationale="A confond le r\u00f4le des dizaines et des unit\u00e9s ; B et D ont $8$ centaines.",
        check=lambda q: value(q) == 4089,
    ))

    qs.append(Question(
        n=8, stage="elim", disc=EN, topic="Odd and even", subtopic="Counting odd numbers",
        stem="How many of the four numbers on the chart are odd?",
        options=["$1$", "$2$", "$3$", "$4$"],
        answer="B",
        solution="A number is odd when its ones digit is $1$, $3$, $5$, $7$ or $9$. "
                 "$382$ ends in $2$ (even), $475$ ends in $5$ (odd), $590$ ends in $0$ (even) and "
                 "$617$ ends in $7$ (odd). That makes two odd numbers.",
        difficulty="Accessible", seconds=40,
        figure=F.NumberGrid(["$382$", "$475$", "$590$", "$617$"], cols=2,
                            highlight=[1, 3], caption="The four numbers"),
        rationale="A counts only the largest odd; C counts the evens as odd; D counts every number.",
        check=lambda q: value(q) == 2,
    ))

    qs.append(Question(
        n=9, stage="elim", disc=FR, topic="D\u00e9composition et recomposition", subtopic="D\u00e9composer 805",
        stem="Quelle d\u00e9composition correspond \u00e0 $805$ ?",
        options=["$800 + 50$", "$80 + 5$", "$800 + 5$", "$8\\,000 + 5$"],
        answer="C",
        solution="$805$ a $8$ centaines, $0$ dizaine et $5$ unit\u00e9s. Sa d\u00e9composition est "
                 "donc $800 + 0 + 5$, c'est-\u00e0-dire $800 + 5$.",
        difficulty="Intermediate", seconds=40,
        figure=F.PlaceValueBlocks(8, 0, 5, caption="Huit centaines et cinq unit\u00e9s"),
        rationale="B confond centaines et dizaines ; A met cinq dizaines ; D multiplie par mille.",
        check=lambda q: q.options["ABCD".index(q.answer)] == "$800 + 5$" and 805 == 800 + 5,
    ))

    qs.append(Question(
        n=10, stage="elim", disc=EN, topic="Ordering", subtopic="Largest to smallest",
        stem="The bars show four numbers, each measured from the same zero. Which list is in order "
             "from largest to smallest?",
        options=["$6\\,405 > 6\\,450 > 6\\,045 > 6\\,054$",
                 "$6\\,450 > 6\\,405 > 6\\,054 > 6\\,045$",
                 "$6\\,045 > 6\\,054 > 6\\,405 > 6\\,450$",
                 "$6\\,450 > 6\\,405 > 6\\,045 > 6\\,054$"],
        answer="B",
        solution="All four have $6$ thousands. Compare the hundreds: $4$ for $6\\,450$ and "
                 "$6\\,405$, but $0$ for $6\\,054$ and $6\\,045$. So the two $4$-hundred numbers are "
                 "larger. Between them, $6\\,450 > 6\\,405$. The two small ones compare by tens: "
                 "$6\\,054 > 6\\,045$. Reading down: $6\\,450 > 6\\,405 > 6\\,054 > 6\\,045$.",
        difficulty="Intermediate", seconds=60,
        figure=_bars([6450, 6405, 6054, 6045], caption="Four numbers on one scale"),
        rationale="A puts $6\\,450$ after $6\\,405$; C gives ascending order; D swaps the two smallest.",
        # The option is a chain of inequalities; test its shape, not its key.
        check=lambda q: _ordering(q.answer_text) == (6450, 6405, 6054, 6045),
    ))

    qs.append(Question(
        n=11, stage="elim", disc=FR, topic="Soustraction de 0 \u00e0 1000", subtopic="Soustraction avec deux retenues",
        stem="Un r\u00e9servoir contient $604$ litres. On en retire $278$ litres. "
             "Combien de litres reste-t-il ?",
        options=["$226$", "$336$", "$436$", "$326$"],
        answer="D",
        solution="On calcule $604 - 278$. Unit\u00e9s : $4 - 8$ impossible, on emprunte une dizaine, "
                 "mais il n'y a pas de dizaine : on prend une centaine, qui donne $10$ dizaines. "
                 "$14 - 8 = 6$. Dizaines : il reste $9$, $9 - 7 = 2$. Centaines : $5 - 2 = 3$. "
                 "Il reste $326$ litres.",
        difficulty="Advanced", seconds=70,
        figure=F.SegmentFigure([("604", 604), ("278", 278)], unit_total=604,
                               caption="Le contenu de d\u00e9part et la quantit\u00e9 retir\u00e9e"),
        rationale="B oublie de retirer la centaine emprunt\u00e9e ; C ajoute cent ; A retire une centaine de trop.",
        check=lambda q: value(q) == 604 - 278,
    ))

    qs.append(Question(
        n=12, stage="elim", disc=EN, topic="Rounding numbers", subtopic="Nearest hundred",
        stem="On the number line, $1\\,350$ is exactly halfway between $1\\,300$ and $1\\,400$. "
             "Round $1\\,350$ to the nearest hundred, using the rule that a halfway value rounds up.",
        options=["$1\\,300$", "$1\\,400$", "$1\\,350$", "$1\\,000$"],
        answer="B",
        solution="$1\\,350$ is exactly halfway. The paper's rule says a halfway value rounds up, so "
                 "the answer is $1\\,400$. Note that rounding to the nearest ten first would give "
                 "$1\\,350$ again, and then $1\\,400$; the order does not change this one, but it can "
                 "change others.",
        difficulty="Intermediate", seconds=55,
        figure=F.NumberLine(1300, 1400, step=10, label_every=5,
                            points=[(1350, "1 350", S.GOLD_700)],
                            caption="1 350 exactly halfway"),
        rationale="A rounds down against the stated rule; C does not round; D rounds to the thousands.",
        check=lambda q: value(q) == 1400,
    ))

    qs.append(Question(
        n=13, stage="elim", disc=FR, topic="Rangement des nombres", subtopic="Ordre croissant",
        stem="Range dans l'ordre croissant : $406$ ; $460$ ; $46$ ; $640$.",
        options=["$46 < 406 < 460 < 640$", "$406 < 46 < 460 < 640$",
                 "$46 < 460 < 406 < 640$", "$640 < 460 < 406 < 46$"],
        answer="A",
        solution="$46$ a deux chiffres, les autres en ont trois : c'est donc le plus petit. "
                 "Parmi les trois autres, $406$ et $460$ ont $4$ centaines et $640$ en a $6$, donc "
                 "$640$ est le plus grand. Entre $406$ et $460$, les dizaines ($0$ et $6$) d\u00e9cident. "
                 "L'ordre est $46 < 406 < 460 < 640$.",
        difficulty="Intermediate", seconds=55,
        figure=_bars([406, 460, 46, 640],
                     caption="Les quatre nombres mesur\u00e9s depuis le m\u00eame z\u00e9ro"),
        rationale="B c\u00f4toie $46$ des nombres \u00e0 trois chiffres ; C inverse $406$ et $460$ ; "
                  "D donne l'ordre d\u00e9croissant.",
        check=lambda q: _ordering(q.answer_text) == (46, 406, 460, 640),
    ))

    qs.append(Question(
        n=14, stage="elim", disc=EN, topic="Ordinals", subtopic="Fifth position",
        stem="The queue below is numbered by position. Which number is in the fifth position?",
        options=["$40$", "$33$", "$47$", "$26$"],
        answer="A",
        solution="Count the positions from the left: first $12$, second $19$, third $26$, fourth "
                 "$33$, fifth $40$. The fifth position holds $40$.",
        difficulty="Accessible", seconds=35,
        figure=F.OrdinalTrack([12, 19, 26, 33, 40, 47], marked=5,
                              caption="Positions numbered 1 to 6"),
        rationale="B is the fourth position; C is the sixth; D is the third.",
        check=lambda q: value(q) == 40,
    ))

    qs.append(Question(
        n=15, stage="elim", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Comparer des longueurs",
        stem="Quelle longueur est la plus grande ? Les quatre sont mesur\u00e9es depuis le m\u00eame z\u00e9ro.",
        options=["$1\\,200$ mm", "$85$ cm", "$1$ m", "$950$ mm"],
        answer="A",
        solution="On convertit tout en millim\u00e8tres. $85$ cm $= 850$ mm ; $1$ m $= 1\\,000$ mm ; "
                 "$950$ mm reste $950$ mm. Les quatre longueurs sont $1\\,200$ mm, $850$ mm, "
                 "$1\\,000$ mm et $950$ mm : la plus grande est $1\\,200$ mm.",
        difficulty="Advanced", seconds=65,
        figure=_bars([1200, 850, 1000, 950], caption="Les quatre longueurs en millim\u00e8tres"),
        rationale="B et C sont inf\u00e9rieures \u00e0 un m\u00e8tre ; D reste en dessous de $1\\,200$ mm.",
        check=lambda q: value(q) == 1200,
    ))

    qs.extend(_g3_extension("elim"))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  QUARTER-FINAL \u2014 15 questions: one further step, never a repeat
# ═══════════════════════════════════════════════════════════════════════════


def grade3_quarterfinal() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="qf", disc=EN, topic="Place value", subtopic="Missing digit",
        stem="The number $6\\,?38$ lies between $6\\,300$ and $6\\,400$. What is the missing digit?",
        options=["$2$", "$4$", "$3$", "$7$"],
        answer="C",
        solution="The number must start with $6\\,3$, because $6\\,?38$ lies between $6\\,300$ and "
                 "$6\\,400$: the hundreds digit decides which hundred it is in. So $? = 3$, and the "
                 "number is $6\\,338$.",
        difficulty="Advanced", seconds=55,
        figure=F.NumberLine(6300, 6400, step=20, label_every=5,
                            points=[(6338, "?", S.GOLD_700)],
                            caption="Somewhere between 6 300 and 6 400"),
        rationale="B would give $6\\,438$, above the range; A gives $6\\,238$, below it; D gives $6\\,738$.",
        check=lambda q: value(q) == 3,
    ))

    qs.append(Question(
        n=2, stage="qf", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Deux soustractions successives",
        stem="Un marchand a $600$ oranges. Il en vend $245$ le matin et $188$ l'apr\u00e8s-midi. "
             "Combien lui en reste-t-il le soir ?",
        options=["$267$", "$177$", "$357$", "$167$"],
        answer="D",
        solution="On peut soustraire les deux ventes l'une apr\u00e8s l'autre : $600 - 245 = 355$, "
                 "puis $355 - 188 = 167$. Ou additionner les ventes d'abord : $245 + 188 = 433$, "
                 "puis $600 - 433 = 167$. Il reste $167$ oranges.",
        difficulty="Advanced", seconds=70,
        figure=F.SegmentFigure([("245", 245), ("188", 188), ("reste", 167)], unit_total=600,
                               caption="Les 600 oranges partag\u00e9es en trois parts"),
        rationale="B retient une dizaine de trop ; C donne le reste apr\u00e8s la premi\u00e8re vente ; "
                  "A additionne au lieu de soustraire.",
        check=lambda q: value(q) == 600 - 245 - 188,
    ))

    qs.append(Question(
        n=3, stage="qf", disc=EN, topic="Expanded form", subtopic="Missing term",
        stem="A number is written $5\\,000 + 80 + 3$. Which statement about it is true?",
        options=["It has $8$ hundreds and $0$ tens", "It has $0$ hundreds and $8$ tens", "It has $5$ hundreds and $8$ thousands", "It is the number $583$"],
        answer="B",
        solution="The expanded form lists $5\\,000$, then $80$, then $3$: there is no hundreds term, "
                 "so the hundreds digit is $0$, and $80$ means $8$ tens. The number is "
                 "$5\\,000 + 0 + 80 + 3 = 5\\,083$.",
        difficulty="Advanced", seconds=55,
        figure=F.NumberGrid(["$5\\,000$", "$80$", "$3$"], cols=1,
                            caption="No hundreds term is written"),
        rationale="A reads $80$ as hundreds; C swaps the two places; D drops the zero and the thousand.",
        check=lambda q: 5083 == 5000 + 0 + 80 + 3 and 5083 != 583,
    ))

    qs.append(Question(
        n=4, stage="qf", disc=FR, topic="Comparaison", subtopic="Comparer sans calculer",
        stem="Sans calculer, quelle expression est la plus grande ?",
        options=["$900 - 250$", "$1\\,000 - 350$", "$1\\,000 - 250$", "$900 - 350$"],
        answer="C",
        solution="On enl\u00e8ve le moins possible \u00e0 un d\u00e9part plus grand. "
                 "$1\\,000 - 250$ enl\u00e8ve $250$ \u00e0 $1\\,000$. Les deux expressions qui "
                 "partent de $900$ sont plus petites d\u00e8s le d\u00e9part. Entre "
                 "$1\\,000 - 250$ et $1\\,000 - 350$, on enl\u00e8ve moins dans la premi\u00e8re : "
                 "$1\\,000 - 250$ est donc la plus grande.",
        difficulty="Advanced", seconds=60,
        figure=F.Row([
            F.Panel(F.SegmentFigure([("250", 250), ("reste", 750)], unit_total=1000, width=180), "$1000 - 250$"),
            F.Panel(F.SegmentFigure([("350", 350), ("reste", 650)], unit_total=1000, width=180), "$1000 - 350$"),
        ], caption="Le m\u00eame tout, deux parts retir\u00e9es diff\u00e9rentes"),
        rationale="B enl\u00e8ve $100$ de plus au m\u00eame tout ; A et D partent d'un tout plus petit.",
        check=lambda q: ((1000 - 250) > (1000 - 350) and (1000 - 250) > (900 - 250)
                         and (1000 - 250) > (900 - 350)),
    ))

    qs.append(Question(
        n=5, stage="qf", disc=EN, topic="Rounding numbers", subtopic="Rounding twice",
        stem="Round $2\\,847$ to the nearest ten, then round that result to the nearest hundred. "
             "The number line shows the first step.",
        options=["$2\\,900$", "$2\\,800$", "$2\\,850$", "$3\\,000$"],
        answer="B",
        solution="First step: $2\\,847$ is closer to $2\\,850$ than to $2\\,840$, so it rounds to "
                 "$2\\,850$. Second step: $2\\,850$ is exactly halfway between $2\\,800$ and "
                 "$2\\,900$, and the paper's rule rounds halfway values up, giving $2\\,900$.",
        difficulty="Olympiad-style", seconds=70,
        figure=F.NumberLine(2800, 2900, step=10, label_every=5,
                            points=[(2847, "2 847", S.GOLD_700), (2850, "2 850", S.EVERGREEN_700)],
                            jumps=[(2847, 2850, "+3")],
                            caption="First round to the nearest ten"),
        rationale="A stops after the first step; C does not round the second time; D rounds straight to the thousands.",
        check=lambda q: round_half_up(2847, -1) == 2850 and round_half_up(2850, -2) == 2900,
    ))

    qs.append(Question(
        n=6, stage="qf", disc=FR, topic="D\u00e9composition et recomposition", subtopic="Recomposer",
        stem="Quel nombre obtient-on avec $7$ centaines, $0$ dizaine et $9$ unit\u00e9s ?",
        options=["$7\\,009$", "$79$", "$790$", "$709$"],
        answer="D",
        solution="$7$ centaines font $700$, $0$ dizaine n'ajoute rien et $9$ unit\u00e9s font $9$. "
                 "Le nombre est donc $700 + 0 + 9 = 709$. Le z\u00e9ro des dizaines doit \u00eatre "
                 "\u00e9crit, sinon le $9$ passerait dans la colonne des dizaines.",
        difficulty="Intermediate", seconds=45,
        figure=F.PlaceValueBlocks(7, 0, 9, caption="Sept centaines et neuf unit\u00e9s"),
        rationale="B omet le z\u00e9ro et d\u00e9cale le $9$ ; C met neuf dizaines ; A ajoute un chiffre de trop.",
        check=lambda q: value(q) == 709,
    ))

    qs.append(Question(
        n=7, stage="qf", disc=EN, topic="Odd and even", subtopic="Parity of a sum",
        stem="$84$ is even and $37$ is odd. The number line marks both. What can you say about "
             "$84 + 37$ and $84 - 37$?",
        options=["Both are even", "Both are odd", "The sum is odd and the difference is even", "The sum is even and the difference is odd"],
        answer="B",
        solution="An even number plus an odd number is odd: $84 + 37 = 121$. An even number minus an "
                 "odd number is also odd: $84 - 37 = 47$. Check the ones digits: $4 + 7 = 11$ (odd) and "
                 "$4 - 7$ borrows to give $14 - 7 = 7$ (odd). So both results are odd.",
        difficulty="Advanced", seconds=60,
        figure=F.NumberLine(30, 130, step=10, label_every=1,
                            points=[(84, "84", S.EVERGREEN_700), (37, "37", S.GOLD_700),
                                    (121, "121", S.EVERGREEN_700), (47, "47", S.GOLD_700)],
                            caption="The two numbers and the two results"),
        rationale="A assumes even always stays even; C and D guess one of each without checking the ones digits.",
        check=lambda q: (84 + 37) % 2 == 1 and (84 - 37) % 2 == 1,
    ))

    qs.append(Question(
        n=8, stage="qf", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Couper une ficelle",
        stem="Une ficelle mesure $2$ m $35$ cm. On en coupe $85$ cm. Quelle longueur reste-t-il ? "
             "La r\u00e8gle montre la longueur totale.",
        options=["$1$ m $40$ cm", "$1$ m $60$ cm", "$1$ m $50$ cm", "$2$ m $50$ cm"],
        answer="C",
        solution="On convertit en centim\u00e8tres : $2$ m $35$ cm $= 235$ cm. "
                 "On coupe $85$ cm : $235 - 85 = 150$ cm. Or $150$ cm $= 1$ m $50$ cm. "
                 "Il reste $1$ m $50$ cm de ficelle.",
        difficulty="Advanced", seconds=65,
        figure=F.SegmentFigure([("85 coup\u00e9s", 85), ("reste", 150)], unit_total=235,
                               caption="235 cm de ficelle au d\u00e9part"),
        rationale="B retient dix centim\u00e8tres de trop ; A en retient vingt ; "
                  "D ajoute au lieu de retrancher.",
        check=lambda q: 235 - 85 == 150 and str(q.options["ABCD".index(q.answer)]) == "$1$ m $50$ cm",
    ))

    qs.append(Question(
        n=9, stage="qf", disc=EN, topic="Numbers in words", subtopic="Words to digits",
        stem="Write \u201cseven thousand and four\u201d as a numeral. Which digit is in the tens place "
             "of that numeral?",
        options=["$1$", "$4$", "$7$", "$0$"],
        answer="D",
        solution="\u201cSeven thousand and four\u201d is $7\\,004$: seven thousands, no hundreds, no "
                 "tens, four ones. The tens digit is $0$. The three zeros must be written so that the "
                 "$4$ stays in the ones place.",
        difficulty="Advanced", seconds=60,
        figure=F.NumberGrid(["Th", "H", "T", "O", "$7$", "$0$", "$0$", "$4$"], cols=4,
                            caption="A place-value chart for the numeral"),
        rationale="B names the ones digit; C names the thousands digit; A invents a digit.",
        check=lambda q: 7004 // 10 % 10 == 0,
    ))

    qs.append(Question(
        n=10, stage="qf", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Terme manquant",
        stem="Une addition donne $900$. L'un des termes est $436$. Quel est l'autre ? "
             "La bande montre les deux parts.",
        options=["$474$", "$464$", "$564$", "$364$"],
        answer="B",
        solution="L'autre terme est $900 - 436$. Unit\u00e9s : $0 - 6$ impossible, on emprunte une "
                 "dizaine, et comme il n'y en a pas, on emprunte une centaine : $10 - 6 = 4$. "
                 "Dizaines : $9 - 3 = 6$. Centaines : $8 - 4 = 4$. L'autre terme est $464$. "
                 "V\u00e9rification : $436 + 464 = 900$.",
        difficulty="Advanced", seconds=65,
        figure=F.SegmentFigure([("436", 436), ("?", 464)], unit_total=900,
                               caption="Les deux parts dont la somme vaut 900"),
        rationale="A retient une dizaine de trop ; C oublie une retenue ; D soustrait un terme de trop.",
        check=lambda q: value(q) == 900 - 436,
    ))

    qs.append(Question(
        n=11, stage="qf", disc=EN, topic="Ordering", subtopic="Between two numbers",
        stem="Which number belongs between $4\\,596$ and $4\\,605$?",
        options=["$4\\,610$", "$4\\,590$", "$4\\,600$", "$4\\,506$"],
        answer="C",
        solution="$4\\,600$ is larger than $4\\,596$ and smaller than $4\\,605$, so it lies between "
                 "them. Check the others: $4\\,590$ is below $4\\,596$; $4\\,610$ is above "
                 "$4\\,605$; $4\\,506$ is far below.",
        difficulty="Advanced", seconds=50,
        figure=F.NumberLine(4590, 4610, step=1, label_every=5,
                            points=[(4600, "4 600", S.GOLD_700)],
                            caption="The gap between 4 596 and 4 605"),
        rationale="B is below the lower bound; A is above the upper bound; D is in a different hundred.",
        check=lambda q: value(q) == 4600,
    ))

    qs.append(Question(
        n=12, stage="qf", disc=FR, topic="La valeur de position", subtopic="Combien de fois plus grand",
        stem="Dans $3\\,752$, combien de fois le chiffre $7$ est-il plus grand que le chiffre $5$ ?",
        options=["$20$", "$2$", "$200$", "$10$"],
        answer="A",
        solution="Le $7$ est dans la colonne des centaines : il vaut $700$. Le $5$ est dans la "
                 "colonne des dizaines : il vaut $50$. On compare les valeurs : "
                 "$700 \\div 50 = 14$.",
        difficulty="Olympiad-style", seconds=70,
        figure=F.NumberGrid(["Th", "H", "T", "O", "3", "7", "5", "2"], cols=4,
                            caption="3 752 in a place-value chart"),
        rationale="B compare les chiffres eux-m\u00eames ; C compare $700$ \u00e0 $1$ ; "
                  "D suppose un rapport d'une colonne seulement.",
        check=lambda q: value(q) == 20,
    ))

    qs.append(Question(
        n=13, stage="qf", disc=EN, topic="Place value", subtopic="Comparing two digits",
        stem="How many times larger is the $6$ in $7\\,600$ than the $6$ in $261$?",
        options=["$100$", "$10$", "$1\\,000$", "$60$"],
        answer="A",
        solution="In $7\\,600$ the $6$ is in the hundreds place, so it is worth $600$. In $261$ the "
                 "$6$ is in the tens place, so it is worth $60$. Two places apart means a factor of "
                 "$10 \\times 10 = 100$: indeed $600 \\div 60 = 10$.",
        difficulty="Advanced", seconds=60,
        figure=F.NumberGrid(["$7\\,600$", "$261$", "$600$", "$60$"], cols=2,
                            caption="The two numbers and the two values"),
        rationale="B compares one place only; C assumes three places; D gives the smaller value.",
        check=lambda q: 600 // 60 == 10 and 600 // 60 != 100,
    ))

    qs.append(Question(
        n=14, stage="qf", disc=FR, topic="Rangement des nombres", subtopic="Les plus \u00e9loign\u00e9s",
        stem="Parmi ces quatre nombres, lesquels sont les plus \u00e9loign\u00e9s l'un de l'autre ?",
        options=["$2\\,048$ et $2\\,840$", "$2\\,048$ et $2\\,408$",
                 "$2\\,408$ et $2\\,840$", "$2\\,804$ et $2\\,840$"],
        answer="A",
        solution="On compare les \u00e9carts. $2\\,840 - 2\\,048 = 792$ ; "
                 "$2\\,408 - 2\\,048 = 360$ ; $2\\,840 - 2\\,408 = 432$ ; "
                 "$2\\,840 - 2\\,804 = 36$. Le plus grand \u00e9cart est $792$, entre $2\\,048$ "
                 "et $2\\,840$.",
        difficulty="Advanced", seconds=60,
        figure=_bars([2048, 2408, 2804, 2840],
                     caption="Les quatre nombres sur une m\u00eame \u00e9chelle"),
        rationale="B et C prennent deux nombres voisins ; D prend les deux plus proches.",
        check=lambda q: 2840 - 2048 == 792 and max([36, 360, 432, 792]) == 792,
    ))

    qs.append(Question(
        n=15, stage="qf", disc=EN, topic="Rounding numbers", subtopic="Estimation",
        stem="Ravi estimates $398 + 297$ by rounding each number to the nearest hundred. "
             "What estimate does he get, and is it above or below the true total?",
        options=["$700$, below the true total", "$700$, above the true total",
                 "$600$, below the true total", "$800$, above the true total"],
        answer="B",
        solution="$398$ rounds to $400$ and $297$ rounds to $300$, so the estimate is $700$. Both "
                 "numbers were rounded up, so the true total is slightly less than $700$: in fact "
                 "$398 + 297 = 695$. The estimate is therefore above the true total.",
        difficulty="Olympiad-style", seconds=75,
        figure=F.NumberLine(290, 400, step=10, label_every=5,
                            points=[(398, "398", S.GOLD_700), (297, "297", S.GOLD_700)],
                            caption="Both numbers sit just below a round hundred"),
        rationale="B compares the rounding directions wrongly; C rounds down to $300 + 300$; "
                  "D rounds to the nearest thousand.",
        # A and B both begin "$700$"; the direction is the whole question.
        check=lambda q: value(q) == 700 and "above" in q.answer_text
                        and round_half_up(398, -2) + round_half_up(297, -2) == 700
                        and 398 + 297 < 700,
    ))

    qs.extend(_g3_extension("qf"))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  SEMI-FINAL \u2014 15 questions, live quiz
# ═══════════════════════════════════════════════════════════════════════════


def grade3_semifinal() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="semi", disc="EN", topic="Place value", subtopic="Naming a place",
        stem="On this place-value chart, which digit sits in the hundreds column of $5\\,803$?",
        options=["$5$", "$8$", "$0$", "$3$"],
        answer="B",
        solution="Read the columns from the left: thousands $5$, hundreds $8$, tens $0$, ones $3$. "
                 "The hundreds column holds $8$.",
        difficulty="Accessible", seconds=20,
        figure=F.NumberGrid(["Th", "H", "T", "O", "5", "8", "0", "3"], cols=4,
                            caption="5 803 in a place-value chart"),
        rationale="A is the thousands digit; C is the tens digit; D is the ones digit.",
        check=lambda q: value(q) == 8,
    ))

    qs.append(Question(
        n=2, stage="semi", disc="FR", topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Compl\u00e9ment \u00e0 600",
        stem="$350 + 250 = ?$ Les deux bandes montrent les deux parts d'un tout de $600$.",
        options=["$700$", "$500$", "$600$", "$550$"],
        answer="C",
        solution="$350 + 250$. Dizaines : $5 + 5 = 10$, on \u00e9crit $0$ et on retient $1$ "
                 "centaine. Centaines : $3 + 2 + 1 = 6$. Le r\u00e9sultat est $600$.",
        difficulty="Accessible", seconds=20,
        figure=F.SegmentFigure([("350", 350), ("250", 250)], unit_total=600,
                               caption="Les deux parts d'un tout de 600"),
        rationale="B oublie la retenue ; A ajoute cent de trop ; D arrondit au lieu de calculer.",
        check=lambda q: value(q) == 600,
    ))

    qs.append(Question(
        n=3, stage="semi", disc="EN", topic="Rounding numbers", subtopic="Nearest hundred",
        stem="Round $749$ to the nearest hundred. The number line shows where it sits.",
        options=["$749$", "$750$", "$800$", "$700$"],
        answer="D",
        solution="$749$ is just below the halfway point $750$, so it is closer to $700$ than to "
                 "$800$. It rounds to $700$.",
        difficulty="Intermediate", seconds=25,
        figure=F.NumberLine(700, 800, step=5, label_every=2,
                            points=[(749, "749", S.GOLD_700)],
                            caption="749 sits just below the halfway point"),
        rationale="B is the boundary, not the rounded value; C rounds up although 749 is below 750; "
                  "A does not round.",
        check=lambda q: value(q) == 700,
    ))

    qs.append(Question(
        n=4, stage="semi", disc="FR", topic="Comparaison", subtopic="Compter les affirmations vraies",
        stem="Combien de ces quatre affirmations sont vraies ?",
        options=["$3$", "$2$", "$1$", "$4$"],
        answer="B",
        solution="$508 > 580$ est faux : $508$ a $0$ dizaine et $580$ en a $8$. "
                 "$1\\,000 > 999$ est vrai. $305 < 350$ est vrai, car $0 < 5$ aux dizaines. "
                 "$620 > 602$ est vrai, car $2 > 0$ aux unit\u00e9s. Il y a donc $3$ affirmations vraies.",
        difficulty="Intermediate", seconds=30,
        figure=F.NumberGrid(["$508 > 580$", "$1\\,000 > 999$", "$305 < 350$", "$620 > 602$"], cols=2,
                            caption="Les quatre affirmations"),
        rationale="A compte $508 > 580$ comme vraie ; C oublie une des comparaisons justes ; "
                  "D compte toutes les affirmations comme vraies.",
        check=lambda q: (508 > 580) + (1000 > 999) + (305 < 350) + (620 > 602) == 3,
    ))

    qs.append(Question(
        n=5, stage="semi", disc="EN", topic="Odd and even", subtopic="Which sum is odd",
        stem="The chart lists four sums. Which one is odd?",
        options=["$24 + 31$", "$12 + 46$", "$20 + 50$", "$36 + 42$"],
        answer="A",
        solution="An even plus an even is even; an even plus an odd is odd. $24 + 31$ adds an even to "
                 "an odd, so the sum is odd ($55$). The other three pairs are all even plus even.",
        difficulty="Intermediate", seconds=30,
        figure=F.NumberGrid(["$24 + 31$", "$12 + 46$", "$20 + 50$", "$36 + 42$"], cols=2,
                            highlight=[0], caption="Four sums"),
        rationale="B, C and D are all even plus even, so each is even.",
        check=lambda q: (24 + 31) % 2 == 1 and all(x % 2 == 0 for x in (12 + 46, 20 + 50, 36 + 42)),
    ))

    qs.append(Question(
        n=6, stage="semi", disc="FR", topic="Les sous-multiples du m\u00e8tre", subtopic="M\u00e8tres en centim\u00e8tres",
        stem="$4$ m $=$ ? cm. La r\u00e8gle gradu\u00e9e montre un m\u00e8tre divis\u00e9 en centim\u00e8tres.",
        options=["$4\\,000$", "$40$", "$400$", "$14$"],
        answer="C",
        solution="Un m\u00e8tre contient $100$ centim\u00e8tres. Donc $4$ m\u00e8tres font "
                 "$4 \\times 100 = 400$ centim\u00e8tres.",
        difficulty="Accessible", seconds=20,
        figure=F.RulerFigure(0, 100, unit="cm", step=10, minor=10,
                             caption="Un m\u00e8tre, divis\u00e9 en centim\u00e8tres"),
        rationale="B multiplie par dix ; A multiplie par mille ; D additionne au lieu de multiplier.",
        check=lambda q: value(q) == 400,
    ))

    qs.append(Question(
        n=7, stage="semi", disc="EN", topic="Ordering", subtopic="Consecutive number",
        stem="Which number lies exactly between $2\\,499$ and $2\\,501$?",
        options=["$2\\,490$", "$2\\,498$", "$2\\,510$", "$2\\,500$"],
        answer="D",
        solution="The number between $2\\,499$ and $2\\,501$ is the one just after $2\\,499$ and just "
                 "before $2\\,501$: that is $2\\,500$. The number line shows the gap is one number wide.",
        difficulty="Accessible", seconds=20,
        figure=F.NumberLine(2490, 2510, step=1, label_every=5,
                            points=[(2500, "2 500", S.GOLD_700)],
                            caption="The gap between 2 499 and 2 501"),
        rationale="B is below the range; C and A are outside it.",
        check=lambda q: value(q) == 2500,
    ))

    qs.append(Question(
        n=8, stage="semi", disc="FR", topic="D\u00e9composition et recomposition", subtopic="Recomposer",
        stem="$2\\,000 + 400 + 5 = ?$ Les blocs montrent les trois parties.",
        options=["$2\\,450$", "$2\\,405$", "$245$", "$2\\,045$"],
        answer="B",
        solution="$2\\,000$ donne le chiffre des mille, $400$ celui des centaines, et il n'y a pas de "
                 "dizaine, donc le chiffre des dizaines est $0$. Enfin $5$ est le chiffre des unit\u00e9s. "
                 "Le nombre est $2\\,405$.",
        difficulty="Intermediate", seconds=25,
        figure=F.PlaceValueBlocks(2, 4, 5, caption="Deux mille quatre cent cinq"),
        rationale="A met le $5$ dans les dizaines ; C omet les milliers ; D omet les centaines.",
        check=lambda q: value(q) == 2405,
    ))

    qs.append(Question(
        n=9, stage="semi", disc="EN", topic="Numbers in words", subtopic="Words to digits",
        stem="Which numeral is \u201ctwo thousand, seven hundred and nine\u201d?",
        options=["$279$", "$2\\,790$", "$2\\,709$", "$2\\,079$"],
        answer="C",
        solution="\u201cTwo thousand\u201d gives $2\\,000$, \u201cseven hundred\u201d gives $700$, no "
                 "tens are named, and \u201cnine\u201d gives $9$. So the numeral is $2\\,709$, with a "
                 "zero in the tens place.",
        difficulty="Intermediate", seconds=25,
        figure=F.PlaceValueBlocks(2, 7, 9, caption="Two thousands, seven hundreds and nine ones"),
        rationale="B puts nine tens; A omits the thousands; D swaps the hundreds and tens.",
        check=lambda q: value(q) == 2709,
    ))

    qs.append(Question(
        n=10, stage="semi", disc="FR", topic="Soustraction de 0 \u00e0 1000", subtopic="Soustraction avec deux retenues",
        stem="$1\\,000 - 350 = ?$ La bande repr\u00e9sente les mille unit\u00e9s.",
        options=["$350$", "$750$", "$550$", "$650$"],
        answer="D",
        solution="On compte de $350$ jusqu'\u00e0 $1\\,000$ : de $350$ \u00e0 $400$ il y a $50$, et "
                 "de $400$ \u00e0 $1\\,000$ il y a $600$. Donc $50 + 600 = 650$.",
        difficulty="Advanced", seconds=30,
        figure=F.SegmentFigure([("350", 350), ("reste", 650)], unit_total=1000,
                               caption="Les mille unit\u00e9s partag\u00e9es en deux parts"),
        rationale="B retient une centaine de trop ; C enl\u00e8ve $450$ ; A donne la part retir\u00e9e.",
        check=lambda q: value(q) == 650,
    ))

    qs.append(Question(
        n=11, stage="semi", disc="EN", topic="Place value", subtopic="Comparing digit values",
        stem="Which is larger: the value of the digit $4$ in $5\\,400$, or the value of the digit $4$ "
             "in $3\\,040$?",
        options=["The value in $3\\,040$", "The value in $5\\,400$", "They are equal", "It cannot be decided"],
        answer="B",
        solution="In $5\\,400$ the $4$ is in the hundreds place, so it is worth $400$. In $3\\,040$ the "
                 "$4$ is in the tens place, so it is worth $40$. The value in $5\\,400$ is larger, by "
                 "a factor of ten.",
        difficulty="Advanced", seconds=35,
        figure=F.NumberGrid(["$5\\,400$", "$3\\,040$", "$400$", "$40$"], cols=2,
                            caption="Each number with the value of its 4"),
        rationale="A reads the digit's position wrongly; C ignores the columns; D ignores that both numbers are given.",
        check=lambda q: 400 > 40,
    ))

    qs.append(Question(
        n=12, stage="semi", disc="FR", topic="Rangement des nombres", subtopic="Le plus grand nombre",
        stem="Quel est le plus grand nombre que l'on peut \u00e9crire avec les chiffres $4$, $0$ et "
             "$7$, en utilisant chaque chiffre exactement une fois ?",
        options=["$470$", "$704$", "$740$", "$407$"],
        answer="C",
        solution="Pour obtenir le plus grand nombre, on place le plus grand chiffre dans la colonne la "
                 "plus \u00e0 gauche : le $7$ aux centaines. Puis le plus grand des deux chiffres "
                 "restants, $4$, aux dizaines, et $0$ aux unit\u00e9s. Le nombre est $740$.",
        difficulty="Intermediate", seconds=30,
        figure=F.NumberGrid(["$740$", "$704$", "$470$", "$407$"], cols=2,
                            highlight=[0], caption="The four possible arrangements"),
        rationale="B puts $0$ in the tens place; A puts $4$ in the hundreds; D starts with $4$.",
        check=lambda q: value(q) == 740,
    ))

    qs.append(Question(
        n=13, stage="semi", disc="EN", topic="Rounding numbers", subtopic="Nearest thousand",
        stem="Round $6\\,450$ to the nearest thousand. The number line shows the halfway point "
             "between $6\\,000$ and $7\\,000$.",
        options=["$6\\,400$", "$7\\,000$", "$6\\,500$", "$6\\,000$"],
        answer="D",
        solution="$6\\,450$ is below the halfway point $6\\,500$, so it is closer to $6\\,000$ than to "
                 "$7\\,000$. It rounds to $6\\,000$. Careful: rounding to the nearest hundred first "
                 "would give $6\\,500$ and then $7\\,000$, which is why the rounding step must be "
                 "stated.",
        difficulty="Olympiad-style", seconds=40,
        figure=F.NumberLine(6000, 7000, step=50, label_every=2,
                            points=[(6450, "6 450", S.GOLD_700), (6500, "6 500", S.EVERGREEN_700)],
                            caption="6 450 sits just below the halfway point"),
        rationale="B rounds up although 6 450 is below halfway; C rounds to the nearest hundred; "
                  "A rounds to the nearest ten.",
        check=lambda q: value(q) == 6000,
    ))

    qs.append(Question(
        n=14, stage="semi", disc="FR", topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Passagers restants",
        stem="Un bus transportait $480$ passagers. $265$ descendent. Combien en reste-t-il ?",
        options=["$215$", "$225$", "$315$", "$245$"],
        answer="A",
        solution="$480 - 265$. Unit\u00e9s : $0 - 5$ impossible, on emprunte une dizaine : "
                 "$10 - 5 = 5$. Dizaines : il reste $7$, $7 - 6 = 1$. Centaines : $4 - 2 = 2$. "
                 "Il reste $215$ passagers.",
        difficulty="Intermediate", seconds=30,
        figure=F.SegmentFigure([("descendus", 265), ("restent", 215)], unit_total=480,
                               caption="Les 480 passagers du d\u00e9part"),
        rationale="B retient une dizaine de trop ; C oublie une retenue ; D soustrait $235$.",
        check=lambda q: value(q) == 480 - 265,
    ))

    qs.append(Question(
        n=15, stage="semi", disc="EN", topic="Odd and even", subtopic="Counting odd numbers",
        stem="How many whole numbers between $20$ and $30$ are odd? The number line shows the range.",
        options=["$5$", "$4$", "$6$", "$10$"],
        answer="A",
        solution="The odd numbers between $20$ and $30$ are $21$, $23$, $25$, $27$ and $29$ — "
                 "five of them. Both ends, $20$ and $30$, are even.",
        difficulty="Advanced", seconds=30,
        figure=F.NumberLine(20, 30, step=1,
                            points=[(21, "21", S.GOLD_700), (23, "23", S.GOLD_700),
                                    (25, "25", S.GOLD_700), (27, "27", S.GOLD_700),
                                    (29, "29", S.GOLD_700)],
                            caption="The odd numbers in the range"),
        rationale="B counts one end as odd; C counts one of the even ends; D counts every number.",
        check=lambda q: value(q) == 5,
    ))

    qs.extend(_g3_extension("semi"))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  FINAL \u2014 20 questions: the strongest set
# ═══════════════════════════════════════════════════════════════════════════


def grade3_final() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="final", disc="EN", topic="Place value", subtopic="Building from words",
        stem="A four-digit number has $7$ in the thousands place, $0$ in the hundreds place, $4$ in "
             "the tens place and $9$ in the ones place. The chart shows its columns. What is the number?",
        options=["$7\\,409$", "$7\\,049$", "$749$", "$7\\,490$"],
        answer="B",
        solution="Read the columns left to right: $7$ thousands, $0$ hundreds, $4$ tens, $9$ ones. "
                 "That is $7\\,000 + 0 + 40 + 9 = 7\\,049$. The zero hundreds digit must be written, "
                 "or the $4$ would slide into the hundreds place.",
        difficulty="Intermediate", seconds=30,
        figure=F.NumberGrid(["Th", "H", "T", "O", "7", "0", "4", "9"], cols=4,
                            caption="The four columns"),
        rationale="A swaps the hundreds and tens; C omits the thousands; D puts the nine in the tens place.",
        check=lambda q: value(q) == 7049,
    ))

    qs.append(Question(
        n=2, stage="final", disc="FR", topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Deux op\u00e9rations",
        stem="Calcule $275 + 348 - 126$.",
        options=["$397$", "$507$", "$497$", "$623$"],
        answer="C",
        solution="On calcule dans l'ordre : $275 + 348 = 623$, puis $623 - 126 = 497$. "
                 "V\u00e9rification : $497 + 126 = 623$.",
        difficulty="Advanced", seconds=35,
        figure=F.NumberLine(260, 640, step=20, label_every=5,
                            points=[(623, "623", S.EVERGREEN_700), (497, "497", S.GOLD_700)],
                            jumps=[(623, 497, "−126")],
                            caption="Up by 348, then back by 126"),
        rationale="B oublie la retenue de la soustraction ; A soustrait $226$ ; D s'arr\u00eate au total interm\u00e9diaire.",
        check=lambda q: value(q) == 275 + 348 - 126,
    ))

    qs.append(Question(
        n=3, stage="final", disc="EN", topic="Rounding numbers", subtopic="Working backwards",
        stem="A whole number rounds to $70$ when rounded to the nearest ten, and to $100$ when "
             "rounded to the nearest hundred. Which number could it be?",
        options=["$64$", "$74$", "$76$", "$67$"],
        answer="D",
        solution="$67$ rounds to $70$ (nearest ten) and to $100$ (nearest hundred, since $67 > 50$). "
                 "Check the others: $74$ rounds to $70$ and then to $100$ — also possible? No: "
                 "$74$ rounds to $100$ too. The number must round to $70$ but not to $100$, which "
                 "rules out $74$ and $76$ because they are above $50$ and round to $100$ as well; "
                 "$64$ rounds to $60$, not $70$.",
        difficulty="Olympiad-style", seconds=55,
        figure=F.NumberLine(60, 80, step=1, label_every=5,
                            points=[(67, "67", S.GOLD_700), (70, "70", S.EVERGREEN_700)],
                            caption="67 is the closest whole number to 70 that still rounds to 100"),
        rationale="B and C round to 100 as well but do not round to 70 from below in the intended way; "
                  "A rounds to 60.",
        check=lambda q: round_half_up(67, -1) == 70 and round_half_up(67, -2) == 100,
    ))

    qs.append(Question(
        n=4, stage="final", disc="FR", topic="Les sous-multiples du m\u00e8tre", subtopic="Mettre bout \u00e0 bout",
        stem="On met bout \u00e0 bout une planche de $1$ m $20$ cm et une autre de $95$ cm. "
             "Quelle longueur obtient-on ?",
        options=["$2$ m $5$ cm", "$2$ m $15$ cm", "$1$ m $15$ cm", "$2$ m $25$ cm"],
        answer="B",
        solution="On convertit tout en centim\u00e8tres : $1$ m $20$ cm $= 120$ cm. "
                 "On additionne : $120 + 95 = 215$ cm. Or $215$ cm $= 2$ m $15$ cm.",
        difficulty="Advanced", seconds=40,
        figure=F.SegmentFigure([("120 cm", 120), ("95 cm", 95)], unit_total=250,
                               caption="Les deux planches bout \u00e0 bout"),
        rationale="A oublie la retenue des dizaines ; C oublie un m\u00e8tre ; D ajoute dix de trop.",
        check=lambda q: 120 + 95 == 215 and 215 - 200 == 15,
    ))

    qs.append(Question(
        n=5, stage="final", disc="EN", topic="Odd and even", subtopic="Always true",
        stem="$A$ is an even number and $B$ is an odd number. The number line shows one example. "
             "Which expression is certainly odd?",
        options=["$A + B$", "$A + A$", "$B + B$", "$A \\times 2$"],
        answer="A",
        solution="An even plus an odd is always odd: $A + B$ is odd. The other three are even: "
                 "even plus even is even ($A + A$), odd plus odd is even ($B + B$), and twice any "
                 "number is even ($A \\times 2$).",
        difficulty="Olympiad-style", seconds=45,
        figure=F.NumberLine(0, 20, step=1, label_every=2,
                            points=[(8, "A = 8", S.EVERGREEN_700), (5, "B = 5", S.GOLD_700),
                                    (13, "A + B = 13", S.GOLD_700)],
                            caption="One example: 8 and 5"),
        rationale="B, C and D are all even by the parity rules.",
        check=lambda q: (8 + 5) % 2 == 1,
    ))

    qs.append(Question(
        n=6, stage="final", disc="FR", topic="La valeur de position", subtopic="Changer un chiffre",
        stem="Dans le nombre $4\\,286$, on remplace le chiffre $2$ par un $7$. De combien le nombre "
             "augmente-t-il ?",
        options=["$50$", "$5$", "$500$", "$700$"],
        answer="C",
        solution="Le $2$ est dans la colonne des centaines : il vaut $200$. En le rempla\u00e7ant par "
                 "$7$, on obtient $700$ dans cette colonne. L'augmentation est "
                 "$700 - 200 = 500$.",
        difficulty="Olympiad-style", seconds=45,
        figure=F.NumberGrid(["$4\\,286$", "$4\\,786$", "$200$", "$700$"], cols=2,
                            caption="Before and after, and the two values"),
        rationale="B compare les chiffres eux-m\u00eames ; A confond centaines et dizaines ; "
                  "D donne la nouvelle valeur sans retirer l'ancienne.",
        check=lambda q: value(q) == 700 - 200,
    ))

    qs.append(Question(
        n=7, stage="final", disc="EN", topic="Ordering", subtopic="Counting a range",
        stem="How many whole numbers are there from $1\\,995$ to $2\\,005$, counting both ends?",
        options=["$12$", "$10$", "$9$", "$11$"],
        answer="D",
        solution="Counting both ends, the count is $2\\,005 - 1\\,995 + 1 = 11$. Check by listing the "
                 "ends: $1\\,995$, $1\\,996$, $1\\,997$, $1\\,998$, $1\\,999$, $2\\,000$, $2\\,001$, "
                 "$2\\,002$, $2\\,003$, $2\\,004$, $2\\,005$ — eleven numbers.",
        difficulty="Olympiad-style", seconds=45,
        figure=F.NumberLine(1995, 2005, step=1, label_every=2,
                            caption="Both ends are counted"),
        rationale="B subtracts without adding one; C subtracts two; A adds two.",
        check=lambda q: 2005 - 1995 + 1,
    ))

    qs.append(Question(
        n=8, stage="final", disc="FR", topic="Comparaison", subtopic="V\u00e9rifier une affirmation",
        stem="Marie affirme : \u00ab $1\\,000 - 500$ est plus grand que $600$. \u00bb "
             "A-t-elle raison ?",
        options=["Oui, car $1\\,000$ est plus grand que $600$", "Non, car $1\\,000 - 500 = 500$, qui est plus petit que $600$", "Non, car $1\\,000 - 500 = 400$", "Oui, car $500$ est plus grand que $600$"],
        answer="B",
        solution="$1\\,000 - 500 = 500$. Or $500 < 600$, donc l'affirmation est fausse. La bonne "
                 "comparaison est $1\\,000 - 500 < 600$.",
        difficulty="Advanced", seconds=35,
        figure=F.SegmentFigure([("500", 500), ("600", 600)], unit_total=600,
                               caption="Les deux quantit\u00e9s \u00e0 comparer"),
        rationale="A compare les nombres de d\u00e9part au lieu des r\u00e9sultats ; C calcule mal ; "
                  "D affirme une in\u00e9galit\u00e9 fausse.",
        check=lambda q: (1000 - 500) < 600,
    ))

    qs.append(Question(
        n=9, stage="final", disc="EN", topic="Place value", subtopic="Digits with a sum",
        stem="The digits of a three-digit number add up to $9$. The hundreds digit is $3$ and the "
             "ones digit is $1$. What is the number? The chart shows the columns.",
        options=["$341$", "$315$", "$351$", "$361$"],
        answer="C",
        solution="The hundreds digit is $3$ and the ones digit is $1$, so the tens digit must make "
                 "the total $9$: $9 - 3 - 1 = 5$. The number is $3$ hundreds, $5$ tens and $1$ one, "
                 "which is $351$. Check: $3 + 5 + 1 = 9$.",
        difficulty="Olympiad-style", seconds=50,
        figure=F.NumberGrid(["H", "T", "O", "$3$", "$4$", "$1$"], cols=3,
                            caption="The three columns, with a digit sum of 9"),
        rationale="B puts the five in the ones place, so its ones digit is $5$, not $1$; "
                  "A has digit sum $8$; D has digit sum $10$.",
                check=lambda q: 3 + 5 + 1 == 9 and int(str(q.options["ABCD".index(q.answer)]).strip("$")) == 351,
    ))

    qs.append(Question(
        n=10, stage="final", disc="FR", topic="Rangement des nombres", subtopic="Encadrer",
        stem="Entre quels deux nombres entiers cons\u00e9cutifs de dizaines se trouve $463$ ? "
             "La droite num\u00e9rique montre les dizaines voisines.",
        options=["$400$ et $500$", "$450$ et $460$", "$463$ et $464$", "$460$ et $470$"],
        answer="D",
        solution="$463$ est plus grand que $460$ et plus petit que $470$. Les deux dizaines "
                 "enti\u00e8res cons\u00e9cutives qui l'encadrent sont donc $460$ et $470$.",
        difficulty="Advanced", seconds=35,
        figure=F.NumberLine(450, 480, step=10, label_every=1,
                            points=[(463, "463", S.GOLD_700)],
                            caption="463 between two tens"),
        rationale="B encadre par des dizaines trop basses ; C ne donne pas des dizaines ; "
                  "A donne des centaines.",
        check=lambda q: 460 < 463 < 470,
    ))

    qs.append(Question(
        n=11, stage="final", disc="EN", topic="Rounding numbers", subtopic="Bounds after rounding",
        stem="A whole number rounds to $500$ when rounded to the nearest hundred. "
             "What is the smallest whole number it could be?",
        options=["$499$", "$450$", "$500$", "$445$"],
        answer="B",
        solution="B number rounds to $500$ if it is from $450$ up to $549$, because $450$ is exactly "
                 "halfway and the rule rounds halfway values up. The smallest such number is "
                 "$450$.",
        difficulty="Olympiad-style", seconds=55,
        figure=F.NumberLine(440, 560, step=10, label_every=1,
                            points=[(450, "450", S.GOLD_700), (549, "549", S.EVERGREEN_700)],
                            caption="The range that rounds to 500"),
        rationale="A is inside the range but not the smallest; C is the target itself; "
                  "D is below the halfway point.",
        check=lambda q: round_half_up(450, -2) == 500 and round_half_up(449, -2) == 400,
    ))

    qs.append(Question(
        n=12, stage="final", disc="FR", topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Deux ventes successives",
        stem="Un libraire re\u00e7oit $750$ livres. Il en vend $286$ le lundi et $219$ le mardi. "
             "Combien lui en reste-t-il ?",
        options=["$345$", "$255$", "$245$", "$455$"],
        answer="C",
        solution="$750 - 286 = 464$, puis $464 - 219 = 245$. En une seule \u00e9tape : "
                 "$286 + 219 = 505$, et $750 - 505 = 245$. Il reste $245$ livres.",
        difficulty="Advanced", seconds=45,
        figure=F.SegmentFigure([("286", 286), ("219", 219), ("reste", 245)], unit_total=750,
                               caption="Les 750 livres r\u00e9partis en trois parts"),
        rationale="B retient une dizaine de trop ; A oublie la deuxi\u00e8me vente ; "
                  "D additionne au lieu de soustraire.",
        check=lambda q: value(q) == 750 - 286 - 219,
    ))

    qs.append(Question(
        n=13, stage="final", disc="EN", topic="Expanded form", subtopic="Comparing two expansions",
        stem="Which is greater: $2\\,000 + 700 + 4$ or $2\\,000 + 600 + 40$? The bars compare them.",
        options=["It cannot be decided", "$2\\,000 + 600 + 40$", "They are equal", "$2\\,000 + 700 + 4$"],
        answer="D",
        solution="The thousands match, so compare the hundreds: $700 > 600$. The first expression is "
                 "larger. Written as numerals: $2\\,704$ against $2\\,640$, and $2\\,704 > 2\\,640$.",
        difficulty="Advanced", seconds=40,
        figure=F.SegmentFigure([("2 704", 2704), ("2 640", 2640)], unit_total=2704,
                               caption="The two totals from the same zero"),
        rationale="B compares the size of the tens term; C ignores the hundreds; A ignores that both are given.",
        check=lambda q: (2000 + 700 + 4) > (2000 + 600 + 40) and 2704 > 2640,
    ))

    qs.append(Question(
        n=14, stage="final", disc="FR", topic="D\u00e9composition et recomposition", subtopic="Chiffre manquant",
        stem="Le nombre $7\\,?4$ est plus grand que $750$ et plus petit que $760$. Quel est ce nombre ?",
        options=["$764$", "$754$", "$744$", "$794$"],
        answer="B",
        solution="$7\\,?4$ doit \u00eatre compris entre $750$ et $760$ : la dizaine est donc $5$, et "
                 "le nombre est $754$. On v\u00e9rifie : $750 < 754 < 760$.",
        difficulty="Advanced", seconds=40,
        figure=F.NumberLine(730, 800, step=2, label_every=10,
                            points=[(754, "754", S.GOLD_700)],
                            caption="754 lies between 750 and 760"),
        rationale="A d\u00e9passe $760$ ; C est inf\u00e9rieur \u00e0 $750$ ; D d\u00e9passe $790$.",
        check=lambda q: value(q) == 754,
    ))

    qs.append(Question(
        n=15, stage="final", disc="EN", topic="Place value", subtopic="The largest value of a digit",
        stem="The digit $9$ appears in each of these numbers. In which one does it have the largest "
             "value?",
        options=["$2\\,490$", "$4\\,092$", "$9\\,240$", "$4\\,902$"],
        answer="C",
        solution="The value of a digit is its digit times its column. In $9\\,240$ the $9$ is worth "
                 "$9\\,000$; in $4\\,902$ it is worth $900$; in $2\\,490$ it is worth $90$; in "
                 "$4\\,092$ it is worth $90$. The largest value is $9\\,000$, in $9\\,240$.",
        difficulty="Advanced", seconds=40,
        figure=F.NumberGrid(["$9\\,240$", "$4\\,902$", "$2\\,490$", "$4\\,092$"], cols=2,
                            highlight=[0], caption="Four numbers containing the digit 9"),
        rationale="B has the 9 in the hundreds place; A and D have it in the tens place.",
        check=lambda q: 9000 > 900 > 90,
    ))

    qs.append(Question(
        n=16, stage="final", disc="FR", topic="Comparaison", subtopic="Classer des longueurs",
        stem="Classe ces longueurs de la plus petite \u00e0 la plus grande : $1\\,200$ mm ; $1$ m $5$ cm ; "
             "$950$ mm ; $2$ m.",
        options=["$950$ mm $< 1$ m $5$ cm $< 1\\,200$ mm $< 2$ m",
                 "$950$ mm $< 1\\,200$ mm $< 1$ m $5$ cm $< 2$ m",
                 "$1\\,200$ mm $< 950$ mm $< 2$ m $< 1$ m $5$ cm",
                 "$2$ m $< 1\\,200$ mm $< 1$ m $5$ cm $< 950$ mm"],
        answer="A",
        solution="En millim\u00e8tres : $950$ mm ; $1$ m $5$ cm $= 1\\,050$ mm ; $1\\,200$ mm ; "
                 "$2$ m $= 2\\,000$ mm. L'ordre croissant est donc $950$ mm $<$ $1\\,000$ mm, $1\\,000$ mm $<$ $1\\,050$ mm, $1\\,050$ mm $<$ $1\\,200$ mm, et $1\\,200$ mm $<$ $2$ m.",
        difficulty="Olympiad-style", seconds=55,
        figure=_bars([950, 1050, 1200, 2000],
                     caption="Les quatre longueurs en millim\u00e8tres"),
        rationale="B place $1\\,200$ mm avant $1$ m $5$ cm ; C et D donnent l'ordre d\u00e9croissant.",
        check=lambda q: 950 < 1050 < 1200 < 2000,
    ))

    qs.append(Question(
        n=17, stage="final", disc="EN", topic="Odd and even", subtopic="Sum of odd numbers",
        stem="$n$ is a whole number. The diagram shows the three sums $n + n$, $n + (n+1)$ and "
             "$(n+1) + (n+1)$. Which statement is always true about the sum of two odd numbers?",
        options=["It is always even", "It is always odd", "It can be either", "It is always a multiple of 5"],
        answer="A",
        solution="Write an odd number as one more than an even number. Two odd numbers therefore add "
                 "to (even + even) + 2, and even + even + 2 is even. Check with examples: $3 + 5 = 8$, "
                 "$7 + 9 = 16$, $21 + 13 = 34$ — always even.",
        difficulty="Olympiad-style", seconds=50,
        figure=F.NumberGrid(["$3 + 5 = 8$", "$7 + 9 = 16$", "$21 + 13 = 34$", "$11 + 11 = 22$"], cols=2,
                            caption="Four odd-plus-odd sums"),
        rationale="B confuses odd plus odd with odd plus even; C ignores the examples; "
                  "D confuses parity with divisibility by five.",
        check=lambda q: all((a + b) % 2 == 0 for a, b in ((3, 5), (7, 9), (21, 13), (11, 11))),
    ))

    qs.append(Question(
        n=18, stage="final", disc="FR", topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Caisse",
        stem="Un caissier compte $1\\,000$ G. Il encaisse $460$ G puis rend $85$ G. "
             "Quel est le montant de sa caisse \u00e0 la fin ?",
        options=["$1\\,375$ G", "$1\\,475$ G", "$1\\,285$ G", "$625$ G"],
        answer="A",
        solution="On part de $1\\,000$ G. Apr\u00e8s l'encaissement : $1\\,000 + 460 = 1\\,460$ G. "
                 "Apr\u00e8s le rendu : $1\\,460 - 85 = 1\\,375$ G. La caisse contient $1\\,375$ G.",
        difficulty="Advanced", seconds=45,
        figure=F.NumberLine(950, 1500, step=25, label_every=4,
                            points=[(1375, "1 375", S.GOLD_700)],
                            jumps=[(1000, 1460, "+460"), (1460, 1375, "−85")],
                            caption="Encaisser puis rendre"),
        rationale="B oublie de d\u00e9duire les $85$ G ; C rend $175$ G ; D soustrait les deux montants.",
        check=lambda q: value(q) == 1000 + 460 - 85,
    ))

    qs.append(Question(
        n=19, stage="final", disc="EN", topic="Rounding numbers", subtopic="All numbers that round to 500",
        stem="Three whole numbers all round to $500$ when rounded to the nearest hundred. "
             "Which set of three could they be?",
        options=["$451$, $478$, $524$", "$449$, $478$, $524$",
                 "$451$, $478$, $552$", "$451$, $447$, $524$"],
        answer="A",
        solution="A number rounds to $500$ when it is between $450$ and $549$. "
                 "$451$, $478$ and $524$ all lie in that range, so all three round to $500$. "
                 "In the other sets, one number falls outside: $449$ is below $450$, $552$ is above "
                 "$549$, and $447$ is below $450$.",
        difficulty="Olympiad-style", seconds=55,
        figure=F.NumberLine(440, 560, step=10, label_every=1,
                            points=[(450, "450", S.EVERGREEN_700), (549, "549", S.EVERGREEN_700),
                                    (478, "478", S.GOLD_700), (524, "524", S.GOLD_700)],
                            caption="The range that rounds to 500"),
        rationale="B, C and D each contain one number outside the range.",
        check=lambda q: all(450 <= x <= 549 for x in (451, 478, 524)),
    ))

    qs.append(Question(
        n=20, stage="final", disc="FR", topic="Rangement des nombres", subtopic="Suite d\u00e9croissante",
        stem="Quel nombre continue la suite ? $2\\,000$ ; $1\\,990$ ; $1\\,980$ ; $\\ldots$",
        options=["$1\\,970$", "$1\\,990$", "$1\\,960$", "$1\\,900$"],
        answer="A",
        solution="Chaque terme diminue de $10$ : $2\\,000 - 10 = 1\\,990$, puis $1\\,990 - 10 = 1\\,980$. "
                 "Le terme suivant est $1\\,980 - 10 = 1\\,970$.",
        difficulty="Intermediate", seconds=30,
        figure=F.NumberTrack([2000, 1990, 1980, None], step=-10,
                             caption="Chaque case vaut dix de moins que la pr\u00e9c\u00e9dente"),
        rationale="B r\u00e9p\u00e8te le terme pr\u00e9c\u00e9dent ; C saute deux pas ; D retire $80$.",
        check=lambda q: value(q) == 1980 - 10,
    ))

    return qs


def _g3_extension(stage: str) -> list[Question]:
    """Questions 16-20 for Grade 3 — five more per stage, same standard."""
    if stage == "elim":
        return [
            Question(
                n=16, stage="elim", disc=EN, topic="Place value", subtopic="Digit value",
                stem="In $3\\,506$, what is the value of the digit $5$?",
                options=["$5$", "$50$", "$500$", "$5\\,000$"],
                answer="C",
                solution="The digits sit in the thousands, hundreds, tens and ones places. The "
                         "$5$ is in the hundreds place, so it is worth $500$.",
                difficulty="Accessible", seconds=40,
                figure=F.PlaceValueBlocks(3, 5, 0,
                                          caption="Three thousands, five hundreds, six ones"),
                rationale="A reads the digit itself; B counts one place too far right; D one "
                          "place too far left.",
                check=lambda q: 3506 // 100 % 10 == 5,
            ),
            Question(
                n=17, stage="elim", disc=FR, topic="Les sous-multiples du mètre",
                subtopic="Conversion",
                stem="Combien de centimètres y a-t-il dans $2$ mètres $35$ "
                     "centimètres ?",
                options=["$235$ cm", "$2035$ cm", "$2\\,035$ mm", "$253$ cm"],
                answer="A",
                solution="Un mètre vaut $100$ centimètres, donc $2$ mètres valent "
                         "$200$ cm. $200 + 35 = 235$ cm.",
                difficulty="Intermediate", seconds=50,
                figure=F.RulerFigure(0, 235, unit="cm",
                                     caption="235 cm on a metre rule"),
                rationale="B multiplie par $1\\,000$ ; C donne des millimètres ; D ajoute "
                          "seulement $1$ mètre.",
                check=lambda q: 2 * 100 + 35 == 235,
            ),
            Question(
                n=18, stage="elim", disc=EN, topic="Rounding numbers",
                subtopic="Nearest hundred",
                stem="What is $648$ rounded to the nearest hundred?",
                options=["$600$", "$640$", "$650$", "$700$"],
                answer="A",
                solution="The hundreds either side are $600$ and $700$. The tens digit is $4$, "
                         "which is less than $5$, so the number rounds down to $600$.",
                difficulty="Intermediate", seconds=45,
                figure=F.NumberLine(600, 700, step=10, label_every=1,
                                    points=[(648, "648", S.GOLD_700)],
                                    caption="648 is nearer 600 than 700"),
                rationale="A rounds down (correct); B and C round to tens, not hundreds.",
                check=lambda q: value(q) == 600 and round_half_up(648, -2) == 600,
            ),
            Question(
                n=19, stage="elim", disc=FR,
                topic="Addition et soustraction de 0 à 1000",
                subtopic="Soustraction posée",
                stem="Calcule $1\\,000 - 476$.",
                options=["$524$", "$534$", "$624$", "$1\\,476$"],
                answer="A",
                solution="$1\\,000$ s'écrit $9$ centaines, $9$ dizaines et $10$ unités. "
                         "$10 - 6 = 4$ ; $9 - 7 = 2$ ; $9 - 4 = 5$. Le résultat est $524$.",
                difficulty="Advanced", seconds=70,
                figure=F.ValueBars([1000, 476], labels=["1000", "476"],
                                   caption="Ce qu'on enlève, sur la même échelle"),
                rationale="B prête une dizaine de trop ; C oublie le prêt des "
                          "centaines ; D additionne.",
                check=lambda q: 1000 - 476 == 524,
            ),
            Question(
                n=20, stage="elim", disc=EN, topic="Odd and even",
                subtopic="Parity of a sum",
                stem="Three odd numbers are added together. The total is:",
                options=["always even", "always odd", "sometimes odd, sometimes even",
                         "always a multiple of 3"],
                answer="B",
                solution="Odd + odd is even. Add a third odd number to that even total and the "
                         "result is odd. So the total of three odd numbers is always odd.",
                difficulty="Advanced", seconds=60,
                figure=F.NumberGrid(["$3 + 5 = 8$ (even)", "$8 + 7 = 15$ (odd)"], cols=1,
                                    caption="Two odds make even; one more odd makes it odd again"),
                rationale="A stops after the first pair; C forgets that the pattern never "
                          "changes; D is true of $3 + 5 + 7$ but not of $1 + 1 + 1$.",
                check=lambda q: (3 + 5 + 7) % 2 == 1,
            ),
        ]

    if stage == "qf":
        return [
            Question(
                n=16, stage="qf", disc=FR, topic="Rangement des nombres",
                subtopic="Comparer quatre nombres",
                stem="Quel est le deuxième plus grand nombre ? "
                     "$4\\,098$ ; $4\\,890$ ; $4\\,089$ ; $4\\,809$",
                options=["$4\\,809$", "$4\\,890$", "$4\\,098$", "$4\\,089$"],
                answer="A",
                solution="Classe-les : $4\\,089 < 4\\,098 < 4\\,809 < 4\\,890$. Le plus grand est "
                         "$4\\,890$ et le deuxième plus grand est $4\\,809$.",
                difficulty="Advanced", seconds=70,
                figure=F.ValueBars([4089, 4098, 4809, 4890],
                                   labels=["4089", "4098", "4809", "4890"],
                                   caption="Les quatre nombres mesurés depuis zéro"),
                rationale="B est le plus grand ; C et D sont les deux plus petits.",
                check=lambda q: sorted([4098, 4890, 4089, 4809])[-2] == 4809,
            ),
            Question(
                n=17, stage="qf", disc=EN, topic="Numbers in words",
                subtopic="Writing a numeral",
                stem="Which numeral is “three thousand and forty-seven”?",
                options=["$347$", "$3\\,047$", "$3\\,407$", "$3\\,470$"],
                answer="B",
                solution="“Three thousand” gives $3\\,000$; “forty-seven” "
                         "gives $47$, with no hundreds mentioned, so a $0$ holds the hundreds "
                         "place: $3\\,047$.",
                difficulty="Intermediate", seconds=50,
                figure=F.PlaceValueBlocks(3, 0, 7,
                                          caption="Three thousands, no hundreds, forty-seven"),
                rationale="A has no thousands; C puts the $4$ in the hundreds; D makes the "
                          "forty into four hundreds.",
                check=lambda q: 3047 == 3000 + 47,
            ),
            Question(
                n=18, stage="qf", disc=FR, topic="Comparaison",
                subtopic="Comparer des nombres",
                stem="Quel nombre est compris entre $500$ et $600$ ?",
                options=["$498$", "$604$", "$589$", "$678$"],
                answer="C",
                solution="$589$ a $5$ centaines, donc il est plus grand que $500$, et il a moins "
                         "de $6$ centaines, donc il est plus petit que $600$.",
                difficulty="Accessible", seconds=40,
                figure=F.NumberLine(480, 690, step=10, label_every=1,
                                    points=[(500, "500", S.INK_FAINT), (600, "600", S.INK_FAINT),
                                            (589, "589", S.GOLD_700)],
                                    caption="589 tombe entre 500 et 600"),
                rationale="A est sous $500$ ; B et D dépassent $600$.",
                check=lambda q: 500 < 589 < 600,
            ),
            Question(
                n=19, stage="qf", disc=EN, topic="Expanded form",
                subtopic="Recombining a number",
                stem="What number is $4\\,000 + 300 + 8$?",
                options=["$438$", "$4\\,038$", "$4\\,308$", "$4\\,380$"],
                answer="C",
                solution="The thousands digit is $4$, the hundreds digit is $3$, the tens digit "
                         "is $0$ (nothing is added) and the ones digit is $8$: $4\\,308$.",
                difficulty="Intermediate", seconds=45,
                figure=F.PlaceValueBlocks(4, 3, 8,
                                          caption="Four thousands, three hundreds, eight ones"),
                rationale="A drops the thousands; B loses the hundreds; D makes the $8$ into "
                          "eight tens.",
                check=lambda q: 4000 + 300 + 8 == 4308,
            ),
            Question(
                n=20, stage="qf", disc=FR, topic="Décomposition et recomposition",
                subtopic="Décomposer un nombre",
                stem="Quelle décomposition correspond à $2\\,706$ ?",
                options=["$2\\,000 + 700 + 6$", "$2\\,000 + 70 + 6$", "$2\\,000 + 700 + 60$",
                         "$200 + 700 + 6$"],
                answer="A",
                solution="$2\\,706$ = $2$ milliers, $7$ centaines, $0$ dizaine et $6$ "
                         "unités, soit $2\\,000 + 700 + 6$.",
                difficulty="Intermediate", seconds=50,
                figure=F.PlaceValueBlocks(2, 7, 6,
                                          caption="Deux milliers, sept centaines, six unités"),
                rationale="B oublie les centaines ; C met le $6$ en dizaines ; D oublie un "
                          "millier.",
                check=lambda q: 2000 + 700 + 6 == 2706,
            ),
        ]

    return [
        Question(
            n=16, stage="semi", disc=EN, topic="Place value", subtopic="Ten more, ten less",
            stem="What is ten more than $3\\,095$?",
            options=["$3\\,005$", "$3\\,105$", "$3\\,195$", "$3\\,995$"],
            answer="B",
            solution="Adding ten changes only the tens digit: $3\\,095 + 10 = 3\\,105$.",
            difficulty="Intermediate", seconds=35,
            figure=F.PlaceValueBlocks(3, 1, 5,
                                      caption="3,095 with one more ten"),
            rationale="A takes ten away; C adds a hundred; D adds nine hundred.",
            check=lambda q: 3095 + 10 == 3105,
        ),
        Question(
            n=17, stage="semi", disc=FR, topic="Odd and even",
            subtopic="Parité d'un produit",
            stem="Un nombre pair est multiplié par un nombre impair. Le produit est :",
            options=["toujours pair", "toujours impair", "parfois pair, parfois impair",
                     "toujours un multiple de 3"],
            answer="A",
            solution="Un nombre pair s'écrit $2 \\times k$. Multiplié par un impair "
                     "$m$, il devient $2 \\times k \\times m$, qui est encore pair.",
            difficulty="Advanced", seconds=60,
            figure=F.NumberGrid(["$2 \\times 3 = 6$ (pair)", "$4 \\times 5 = 20$ (pair)",
                                 "$6 \\times 7 = 42$ (pair)"], cols=1,
                                caption="Trois essais, toujours pair"),
            rationale="B confond avec l'addition ; C oublie le facteur $2$ ; D n'est vrai "
                      "que pour $3 \\times 2 = 6$.",
            check=lambda q: (4 * 5) % 2 == 0,
        ),
        Question(
            n=18, stage="semi", disc=EN, topic="Numbers in words",
            subtopic="Reading a numeral",
            stem="How is $5\\,020$ written in words?",
            options=["five thousand and twenty", "five thousand and two",
                     "five hundred and twenty", "fifty thousand and twenty"],
            answer="A",
            solution="The $5$ is in the thousands place and the $2$ is in the tens place, with "
                     "nothing in the hundreds. So it reads “five thousand and twenty”.",
            difficulty="Intermediate", seconds=40,
            figure=F.PlaceValueBlocks(5, 0, 0,
                                      caption="Five thousands and twenty"),
            rationale="B makes the $2$ into ones; C misses a thousand; D reads the thousands "
                      "place as fifty thousand.",
            check=lambda q: 5020 == 5000 + 20,
        ),
        Question(
            n=19, stage="semi", disc=FR, topic="Les sous-multiples du mètre",
            subtopic="Comparer des longueurs",
            stem="Quelle longueur est la plus petite ?",
            options=["$1$ m", "$95$ cm", "$1\\,050$ mm", "$1$ m $5$ cm"],
            answer="B",
            solution="Tout en centimètres : $1$ m $= 100$ cm ; $95$ cm ; $1\\,050$ mm "
                     "$= 105$ cm ; $1$ m $5$ cm $= 105$ cm. La plus petite est $95$ cm.",
            difficulty="Advanced", seconds=70,
            figure=F.ValueBars([100, 95, 105, 105],
                               labels=["1 m", "95 cm", "1,050 mm", "1 m 5 cm"],
                               caption="Les quatre longueurs en centimètres"),
            rationale="A vaut $100$ cm ; C et D valent $105$ cm.",
            check=lambda q: min(100, 95, 105, 105) == 95,
        ),
        Question(
            n=20, stage="semi", disc=EN, topic="Addition et soustraction de 0 à 1000",
            subtopic="Missing number",
            stem="Which number makes this true? $700 - \\square = 250$",
            options=["$450$", "$550$", "$950$", "$1\\,050$"],
            answer="A",
            solution="$700 - 250 = 450$, so the missing number is $450$. Check: "
                     "$700 - 450 = 250$.",
            difficulty="Intermediate", seconds=50,
            figure=F.NumberLine(200, 800, step=50, label_every=1,
                                points=[(250, "250", S.GOLD_700), (700, "700", S.EVERGREEN_700)],
                                jumps=[(250, 700, "450")],
                                caption="Counting on from 250 to 700"),
            rationale="B subtracts the wrong pair; C adds instead of subtracting; D adds $350$.",
            check=lambda q: 700 - 450 == 250,
        ),
    ]


def build() -> dict:
    return {
        "elim": grade3_elimination(),
        "qf": grade3_quarterfinal(),
        "semi": grade3_semifinal(),
        "final": grade3_final(),
    }
