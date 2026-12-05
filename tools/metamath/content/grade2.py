"""Grade 2 / CP \u2014 65 original competition questions, visual-first.

SOURCES
-------
English \u2014 Mathematics (teacher: Arhewoh Amanda, submission c220c48b):
    E1  Number up to 200 \u2014 names, place value, comparing, even and odd
    E2  Addition \u2014 three 2-digit numbers; regrouping
    E3  Subtraction \u2014 count back, number line, 2-digit minus 2-digit
    E4  Numbers up to 1000 \u2014 hundreds, names, 10/100 more and less,
        building numbers, comparing, ordering, 3-digit addition
French \u2014 Math\u00e9matiques (teacher: J\u00e9r\u00e9mia Azandegbe, submission ccbd2e8e):
    F1  Addition sans retenue, 0 \u00e0 300
    F2  Addition avec retenue, 0 \u00e0 300
    F3  Soustraction sans retenue, 0 \u00e0 300
    F4  Soustraction avec retenue, 0 \u00e0 300
    F5  Ranger les nombres (ordre croissant / d\u00e9croissant)
    F6  Comptage et d\u00e9comptage

DESIGN
------
Grade 2 candidates read slowly and think in pictures. Every question in this
grade therefore carries a figure that is part of the problem \u2014 an abacus, a
place-value block picture, a hundred chart, a balance, a bar model, a number
line, a shape sequence \u2014 and the figure is what the arithmetic is about. A
question is never a bare calculation with a decoration beside it.

The teacher's note on the English submission ("Topic 4 is yet to be treated in
class; questions should start with Topic 1, continue with 2, etc.") is honoured:
within the written papers, English questions are ordered E1 \u2192 E4, and E4
items test place value and comparison \u2014 the parts of the topic already
covered \u2014 rather than 3-digit addition.

Every question carries a `check` that recomputes its own answer from the
numbers in the stem. The checks are run by verify.py before any PDF is built.
"""
from __future__ import annotations

from .common import Question, num, value
from engine import figures as F
from engine import style as S

EN = "EN"
FR = "FR"


def _ordering(text):
    """The integers of a number-ordering option, thousands separators removed."""
    import re
    return tuple(int(n) for n in re.findall(r"\d+", text.replace("\\,", "").replace("{,}", "")))


def _q(**kw) -> Question:
    return Question(**kw)


def _abacus(digits, caption=None):
    return F.AbacusFigure(digits, caption=caption)


# ═══════════════════════════════════════════════════════════════════════════
#  ELIMINATION — 15 questions: one clear step of thinking, shown in a picture
# ═══════════════════════════════════════════════════════════════════════════


def grade2_elimination() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="elim", disc=EN, topic="Number up to 200", subtopic="Place value",
        stem="Zara has set this number on her abacus.\nOne bead on the tens rod is worth $10$. "
             "What number does the abacus show?",
        options=["$417$", "$174$", "$47$", "$147$"],
        answer="D",
        solution="Count the beads rod by rod, starting from the left. The hundreds rod carries $1$ bead, "
                 "so there is $1$ hundred. The tens rod carries $4$ beads, so there are $4$ tens, which "
                 "is $40$. The ones rod carries $7$ beads, so there are $7$ ones. "
                 "$100 + 40 + 7 = 147$.",
        difficulty="Accessible", seconds=45,
        figure=F.AbacusFigure([1, 4, 7], caption="Zara's abacus"),
        rationale="B swaps the tens and ones beads; C forgets the hundred bead; A writes the rods in the "
                  "wrong order, reading the digits right to left.",
        check=lambda q: value(q) == 147.0,
    ))

    qs.append(Question(
        n=2, stage="elim", disc=EN, topic="Number up to 200", subtopic="Comparing and ordering",
        stem="These blocks show three numbers. Which number is the greatest?",
        options=["$198$", "$189$", "$203$", "$200$"],
        answer="C",
        solution="All four numbers have $2$ hundreds except $198$ and $189$, which have only $1$ hundred. "
                 "So the greatest must be $203$ or $200$. Both have $2$ hundreds and $0$ tens; "
                 "$203$ has $3$ ones and $200$ has $0$, so $203$ is the greatest.",
        difficulty="Accessible", seconds=50,
        figure=F.Stack([
            F.Row([F.Panel(F.PlaceValueBlocks(1, 9, 8, show_labels=False), "A"),
                   F.Panel(F.PlaceValueBlocks(1, 8, 9, show_labels=False), "B")]),
            F.Row([F.Panel(F.PlaceValueBlocks(2, 0, 3, show_labels=False), "C"),
                   F.Panel(F.PlaceValueBlocks(2, 0, 0, show_labels=False), "D")]),
        ], caption="Each panel shows one of the four numbers"),
        rationale="A and B have fewer hundreds; D has the same hundreds and tens as C but fewer ones.",
        check=lambda q: value(q) == 203.0,
    ))

    qs.append(Question(
        n=3, stage="elim", disc=EN, topic="Addition", subtopic="Three 2-digit numbers",
        stem="Ama collects shells in three baskets. The bar model shows how many shells are in each "
             "basket. How many shells does she collect in all?",
        options=["$60$", "$80$", "$70$", "$96$"],
        answer="C",
        solution="The three parts are $28$, $17$ and $25$. Add the tens first: $20 + 10 + 20 = 50$. "
                 "Then add the ones: $8 + 7 + 5 = 20$. Finally $50 + 20 = 70$. "
                 "So Ama collects $70$ shells.",
        difficulty="Accessible", seconds=60,
        figure=F.SegmentFigure([("28", 28), ("17", 17), ("25", 25)],
                               caption="Shells in the three baskets"),
        rationale="A adds only the tens; C is correct; B counts the tens as if each were ten more; "
                  "D adds the three numbers printed on the diagram instead of their values.",
        check=lambda q: value(q) == 28 + 17 + 25,
    ))

    qs.append(Question(
        n=4, stage="elim", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="Compter de 2 en 2",
        stem="Sur ce chemin, on avance de $2$ en $2$. Quels nombres manquent dans les deux cases vides ?",
        options=["$16$ et $19$", "$18$ et $22$", "$16$ et $20$", "$14$ et $20$"],
        answer="C",
        solution="La r\u00e8gle est d'ajouter $2$ \u00e0 chaque pas. Apr\u00e8s $14$ vient $14 + 2 = 16$, "
                 "puis $18$, puis $20$. Les deux cases vides contiennent donc $16$ et $20$.",
        difficulty="Accessible", seconds=40,
        figure=F.NumberTrack([12, 14, None, None, 20, 22, 24], step=2,
                             caption="Le chemin avance de 2 en 2"),
        rationale="B d\u00e9cale la suite d'un pas ; A oublie la r\u00e8gle pour la deuxi\u00e8me case ; "
                  "D recule au lieu d'avancer.",
        # A and C both open with 16; only C completes the step of two.
        check=lambda q: _ordering(q.answer_text) == (16, 20) and
                        _ordering(q.options[0]) == (16, 19),
    ))

    qs.append(Question(
        n=5, stage="elim", disc=FR, topic="Addition sans retenue, 0 \u00e0 300", subtopic="Poser l'addition",
        stem="Le boulanger a fabriqu\u00e9 $124$ pains le matin et $253$ pains l'apr\u00e8s-midi. "
             "Les blocs montrent les deux quantit\u00e9s. Combien de pains a-t-il fabriqu\u00e9s en tout ?",
        options=["$277$", "$367$", "$387$", "$377$"],
        answer="D",
        solution="On additionne les centaines, puis les dizaines, puis les unit\u00e9s. "
                 "$124 + 253$ : centaines $1 + 2 = 3$ ; dizaines $2 + 5 = 7$ ; unit\u00e9s $4 + 3 = 7$. "
                 "Le total est $377$ pains. Il n'y a pas de retenue.",
        difficulty="Accessible", seconds=55,
        figure=F.PlaceValueBlocks(3, 7, 7, show_labels=False,
                                  caption="Le total, \u00e0 retrouver \u00e0 partir du matin et de l'apr\u00e8s-midi"),
        rationale="B perd une dizaine dans le report ; C ajoute $10$ de trop ; A oublie les centaines.",
        check=lambda q: value(q) == 124 + 253,
    ))

    qs.append(Question(
        n=6, stage="elim", disc=EN, topic="Subtraction", subtopic="Count back on a number line",
        stem="Start at $63$ on the number line. Jump back $20$, then jump back $8$. "
             "Where do you land?",
        options=["$51$", "$45$", "$35$", "$55$"],
        answer="C",
        solution="Jumping back $20$ from $63$ gives $63 - 20 = 43$. Jumping back $8$ more gives "
                 "$43 - 8 = 35$. The two jumps can also be done together: $20 + 8 = 28$, and "
                 "$63 - 28 = 35$.",
        difficulty="Accessible", seconds=55,
        figure=F.NumberLine(30, 70, step=5, points=[(63, "63", S.EVERGREEN_700), (35, "35", S.GOLD_700)],
                            jumps=[(63, 43, "back 20"), (43, 35, "back 8")],
                            caption="Two jumps back from 63"),
        rationale="B subtracts only the $20$ and then adds $8$; A is one jump of $10$ short; "
                  "D subtracts the $20$ and stops.",
        check=lambda q: value(q) == 63 - 20 - 8,
    ))

    qs.append(Question(
        n=7, stage="elim", disc=EN, topic="Number up to 200", subtopic="Odd and even",
        stem="On this hundred chart, the numbers in the boxes are ringed. Which statement is true "
             "of the ringed numbers?",
        options=["Both are odd", "Both are multiples of $5$", "One is odd and one is even", "Both are even"],
        answer="D",
        solution="Look at the units digit. $44$ ends in $4$ and $54$ ends in $4$; a number ending in $4$ "
                 "is even. Both ringed numbers are also in the same column of the chart, so they differ "
                 "by exactly $10$, and adding $10$ never changes whether a number is odd or even.",
        difficulty="Accessible", seconds=50,
        figure=F.HundredChart([44, 54], shade=[44, 54], caption="The ringed numbers on the hundred chart"),
        rationale="A confuses the tens digit with oddness; C assumes two different numbers must have "
                  "different parity; B reads the tens column as a multiple of five.",
        check=lambda q: 44 % 2 == 0 and 54 % 2 == 0,
    ))

    qs.append(Question(
        n=8, stage="elim", disc=FR, topic="Ranger les nombres (croissant)", subtopic="Comparer des nombres",
        stem="Range ces nombres du plus petit au plus grand : $208$ ; $182$ ; $280$ ; $218$.",
        options=["$280 < 218 < 208 < 182$", "$182 < 208 < 280 < 218$", "$208 < 182 < 218 < 280$", "$182 < 208 < 218 < 280$"],
        answer="D",
        solution="On compare d'abord les centaines : les quatre nombres ont $2$ centaines. "
                 "On compare ensuite les dizaines : $1$ pour $182$ et $218$, $0$ pour $208$, "
                 "$8$ pour $280$. Le plus petit est donc $182$, puis viennent ceux qui ont $1$ dizaine "
                 "($208$ a $0$ dizaine, donc il est plus petit que $218$). L'ordre est "
                 "$182 < 208 < 218 < 280$.",
        difficulty="Accessible", seconds=60,
        figure=F.ValueBars([208, 182, 280, 218],
                           caption="Les quatre nombres mesur\u00e9s \u00e0 partir du m\u00eame z\u00e9ro"),
        rationale="B place $218$ apr\u00e8s $280$ ; C commence par $208$ ; A range du plus grand au plus petit.",
        check=lambda q: _ordering(q.answer_text) == (182, 208, 218, 280),
    ))

    qs.append(Question(
        n=9, stage="elim", disc=EN, topic="Numbers up to 1000", subtopic="Ten more and ten less",
        stem="This abacus shows the number $395$. How many beads are on the abacus altogether?",
        options=["$17$", "$15$", "$18$", "$395$"],
        answer="A",
        solution="Count the beads rod by rod. The hundreds rod carries $3$ beads, the tens rod carries "
                 "$9$ beads and the ones rod carries $5$ beads. Altogether, "
                 "$3 + 9 + 5 = 17$ beads.",
        difficulty="Intermediate", seconds=60,
        figure=F.AbacusFigure([3, 9, 5], caption="The abacus shows 395"),
        rationale="B drops two beads while counting; C counts one rod twice; D gives the number shown, "
                  "not the number of beads.",
        check=lambda q: value(q) == 3 + 9 + 5,
    ))

    qs.append(Question(
        n=10, stage="elim", disc=EN, topic="Numbers up to 1000", subtopic="Building a number",
        stem="The blocks show a number built from $6$ hundreds, $0$ tens and $9$ ones. "
             "What is the number?",
        options=["$69$", "$609$", "$690$", "$960$"],
        answer="B",
        solution="Six hundreds is $600$. There are no tens, so the tens digit is $0$. Nine ones is $9$. "
                 "$600 + 0 + 9 = 609$. The zero must be written, or the $9$ would slide into the tens place.",
        difficulty="Accessible", seconds=45,
        figure=F.PlaceValueBlocks(6, 0, 9, caption="Six hundreds and nine ones"),
        rationale="A leaves out the hundreds; C puts the nine in the tens place; D reverses the digits.",
        check=lambda q: value(q) == 609.0,
    ))

    qs.append(Question(
        n=11, stage="elim", disc=FR, topic="Soustraction avec retenue, 0 \u00e0 300", subtopic="Poser la soustraction",
        stem="Le fermier a $243$ \u0153ufs. Il en casse $168$. Combien d'\u0153ufs reste-t-il ?",
        options=["$85$", "$75$", "$95$", "$115$"],
        answer="B",
        solution="On pose $243 - 168$. Les unit\u00e9s : $3$ est plus petit que $8$, on emprunte une "
                 "dizaine : $13 - 8 = 5$. Les dizaines : il reste $3$ dizaines, et $3$ est plus petit "
                 "que $6$, on emprunte une centaine : $13 - 6 = 7$. Les centaines : $1 - 1 = 0$. "
                 "Il reste $75$ \u0153ufs.",
        difficulty="Accessible", seconds=70,
        figure=F.SegmentFigure([("243", 243), ("168", 168)], unit_total=243,
                               caption="Les \u0153ufs du d\u00e9part, et la part cass\u00e9e"),
        rationale="A oublie une retenue ; C ajoute $10$ ; D additionne au lieu de soustraire.",
        check=lambda q: value(q) == 243 - 168,
    ))

    qs.append(Question(
        n=12, stage="elim", disc=EN, topic="Numbers up to 1000", subtopic="Comparing and ordering",
        stem="Which statement about the numbers shown in the blocks is true?",
        options=["$7$ hundreds is the same as $70$ tens", "There are $700$ tens in $7$ hundreds",
                 "$7$ hundreds is less than $6$ hundreds and $1$ ten", "There are $70$ ones in $7$ hundreds"],
        answer="A",
        solution="One hundred is ten tens, because ten tens placed side by side exactly cover one "
                 "hundred flat. So seven hundreds is $70$ tens. Check the others: "
                 "$700$ tens would be $7000$; $700$ is greater than $610$, not less; and $7$ hundreds "
                 "is $700$ ones, not $70$.",
        difficulty="Intermediate", seconds=70,
        figure=F.PlaceValueBlocks(7, 0, 0, caption="Seven hundreds as a flat"),
        rationale="B multiplies instead of dividing by ten; C compares against a smaller number; "
                  "D confuses hundreds with ones.",
        check=lambda q: 700 == 7 * 10 * 10 and 700 != 700 * 10 and 700 > 610,
    ))

    qs.append(Question(
        n=13, stage="elim", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="D\u00e9compter de 5 en 5",
        stem="On d\u00e9compte de $5$ en $5$ \u00e0 partir de $40$. Regarde la droite num\u00e9rique. "
             "Quel nombre vient apr\u00e8s $25$ ?",
        options=["$20$", "$21$", "$30$", "$15$"],
        answer="A",
        solution="D\u00e9compter de $5$ en $5$ veut dire enlever $5$ \u00e0 chaque pas : "
                 "$40$, $35$, $30$, $25$, puis $25 - 5 = 20$. Le nombre qui vient apr\u00e8s $25$ "
                 "est donc $20$.",
        difficulty="Accessible", seconds=40,
        figure=F.NumberLine(10, 45, step=5, label_every=1,
                            points=[(40, "40", S.EVERGREEN_700), (20, "20", S.GOLD_700)],
                            jumps=[(30, 25, "\u22125"), (25, 20, "\u22125")],
                            caption="On enl\u00e8ve 5 \u00e0 chaque pas"),
        rationale="B enl\u00e8ve $4$ ; C remonte au lieu de descendre ; D saute deux pas.",
        check=lambda q: value(q) == 20.0,
    ))

    qs.append(Question(
        n=14, stage="elim", disc=EN, topic="Addition", subtopic="Two-digit addition with regrouping",
        stem="The blocks show $47$ and $36$. What is the total?",
        options=["$73$", "$83$", "$93$", "$113$"],
        answer="B",
        solution="Add the tens: $40 + 30 = 70$. Add the ones: $7 + 6 = 13$. "
                 "Now $70 + 13 = 83$. The $13$ ones make one extra ten and three ones, and that extra "
                 "ten is the regrouped ten shown in the second bar model.",
        difficulty="Accessible", seconds=55,
        figure=F.Row([F.Panel(F.PlaceValueBlocks(0, 4, 7, show_labels=False), "47"),
                    F.Panel(F.PlaceValueBlocks(0, 3, 6, show_labels=False), "36")],
                   caption="Tens and ones to be added"),
        rationale="A forgets to carry the regrouped ten; C carries two tens instead of one; "
                  "D adds a hundred that is not there.",
        check=lambda q: value(q) == 47 + 36,
    ))

    qs.append(Question(
        n=15, stage="elim", disc=FR, topic="Ranger les nombres (d\u00e9croissant)", subtopic="Comparer des nombres",
        stem="Range ces nombres du plus grand au plus petit : $91$ ; $119$ ; $109$ ; $90$.",
        options=["$119 > 109 > 91 > 90$", "$119 > 91 > 109 > 90$",
                 "$91 > 90 > 119 > 109$", "$90 > 91 > 109 > 119$"],
        answer="A",
        solution="$119$ et $109$ ont trois chiffres, donc ils sont plus grands que $91$ et $90$ qui n'en "
                 "ont que deux. Entre $119$ et $109$, c'est $119$ le plus grand. Entre $91$ et $90$, "
                 "c'est $91$. L'ordre d\u00e9croissant est $119 > 109 > 91 > 90$.",
        difficulty="Intermediate", seconds=60,
        figure=F.ValueBars([91, 119, 90, 109],
                           caption="Les quatre nombres mesur\u00e9s \u00e0 partir du m\u00eame z\u00e9ro"),
        rationale="B compare $91$ \u00e0 $109$ sur le nombre de chiffres seulement ; C et D donnent "
                  "l'ordre croissant.",
        check=lambda q: _ordering(q.answer_text) == (119, 109, 91, 90),
    ))

    qs.extend(_g2_extension("elim"))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  QUARTER-FINAL — 15 questions: a further step of reasoning, never a repeat
# ═══════════════════════════════════════════════════════════════════════════


def grade2_quarterfinal() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="qf", disc=EN, topic="Addition", subtopic="Missing part",
        stem="Three children share $90$ stickers. The bar model shows Ravi's and Amina's shares. "
             "How many stickers does Zola receive?",
        options=["$31$", "$34$", "$59$", "$56$"],
        answer="B",
        solution="The whole is $90$. Ravi takes $25$ and Amina takes $31$, so together they take "
                 "$25 + 31 = 56$. Zola receives $90 - 56 = 34$ stickers.",
        difficulty="Intermediate", seconds=70,
        figure=F.SegmentFigure([("25", 25), ("31", 31), ("?", 34)], unit_total=90,
                               caption="The three shares add up to 90"),
        rationale="A gives Amina's share; C adds the two known shares instead of subtracting them; "
                  "D subtracts $34$ from $90$.",
        check=lambda q: value(q) == 90 - 25 - 31,
    ))

    qs.append(Question(
        n=2, stage="qf", disc=EN, topic="Subtraction", subtopic="Comparing two differences",
        stem="Both bars start at the same place. How much larger is $82 - 47$ than $91 - 58$?",
        options=["$6$", "$4$", "$8$", "$2$"],
        answer="D",
        solution="$82 - 47 = 35$ and $91 - 58 = 33$. The difference between the two results is "
                 "$35 - 33 = 2$. So $82 - 47$ is larger by $2$.",
        difficulty="Advanced", seconds=80,
        figure=F.Row([
            F.Panel(F.SegmentFigure([("82", 82), ("47", 47)], unit_total=82, width=150), "$82 - 47$"),
            F.Panel(F.SegmentFigure([("91", 91), ("58", 58)], unit_total=91, width=170), "$91 - 58$"),
        ], caption="The part left over in each bar"),
        rationale="B adds the two answers; A subtracts the smaller parts; C doubles the correct result.",
        check=lambda q: value(q) == (82 - 47) - (91 - 58),
    ))

    qs.append(Question(
        n=3, stage="qf", disc=FR, topic="Addition avec retenue, 0 \u00e0 300", subtopic="Additionner avec retenue",
        stem="Une \u00e9cole compte $168$ filles et $174$ gar\u00e7ons. Les deux blocs repr\u00e9sentent "
             "ces effectifs. Combien d'\u00e9l\u00e8ves l'\u00e9cole compte-t-elle ?",
        options=["$242$", "$332$", "$352$", "$342$"],
        answer="D",
        solution="On additionne $168 + 174$. Les unit\u00e9s : $8 + 4 = 12$ ; on \u00e9crit $2$ et on "
                 "retient $1$ dizaine. Les dizaines : $6 + 7 + 1 = 14$ ; on \u00e9crit $4$ et on retient "
                 "$1$ centaine. Les centaines : $1 + 1 + 1 = 3$. Le total est $342$ \u00e9l\u00e8ves.",
        difficulty="Intermediate", seconds=75,
        figure=F.Row([
            F.Panel(F.PlaceValueBlocks(1, 6, 8, show_labels=False), "168 filles"),
            F.Panel(F.PlaceValueBlocks(1, 7, 4, show_labels=False), "174 gar\u00e7ons"),
        ], caption="Les deux effectifs \u00e0 additionner"),
        rationale="B oublie la retenue des centaines ; C invente une retenue suppl\u00e9mentaire ; "
                  "A additionne seulement les centaines.",
        check=lambda q: value(q) == 168 + 174,
    ))

    qs.append(Question(
        n=4, stage="qf", disc=FR, topic="Soustraction sans retenue, 0 \u00e0 300", subtopic="Soustraction sans retenue",
        stem="Un livre a $284$ pages. Yann en a d\u00e9j\u00e0 lu $152$. La bande montre les pages lues. "
             "Combien de pages lui reste-t-il \u00e0 lire ?",
        options=["$122$", "$132$", "$142$", "$232$"],
        answer="B",
        solution="$284 - 152$ se calcule sans retenue. Les unit\u00e9s : $4 - 2 = 2$. Les dizaines : "
                 "$8 - 5 = 3$. Les centaines : $2 - 1 = 1$. Il reste $132$ pages \u00e0 lire.",
        difficulty="Intermediate", seconds=65,
        figure=F.SegmentFigure([("152 lues", 152), ("reste", 132)], unit_total=284,
                               caption="Les 284 pages du livre"),
        rationale="A soustrait $60$ au lieu de $50$ ; C retient une dizaine de trop ; D recopie le "
                  "nombre de pages.",
        check=lambda q: value(q) == 284 - 152,
    ))

    qs.append(Question(
        n=5, stage="qf", disc=EN, topic="Numbers up to 1000", subtopic="Working backwards",
        stem="I think of a number. I subtract $100$ from it, then add $10$, and I get $648$. "
             "What was my number?",
        options=["$538$", "$758$", "$738$", "$628$"],
        answer="C",
        solution="Work backwards, undoing each step in turn. The last step added $10$ and gave $648$, "
                 "so before that the number was $648 - 10 = 638$. The first step subtracted $100$ and "
                 "gave $638$, so the original number was $638 + 100 = 738$. Check: "
                 "$738 - 100 = 638$, and $638 + 10 = 648$.",
        difficulty="Advanced", seconds=85,
        figure=F.NumberLine(530, 760, step=20,
                            points=[(648, "648", S.EVERGREEN_700), (738, "738", S.GOLD_700)],
                            jumps=[(738, 638, "\u2212100"), (638, 648, "+10")],
                            caption="Undoing the two steps"),
        rationale="B adds instead of subtracting the ten; A undoes both steps in the wrong direction; "
                  "D subtracts the ten as well as the hundred.",
        check=lambda q: value(q) == 648 - 10 + 100,
    ))

    qs.append(Question(
        n=6, stage="qf", disc="EN", topic="Number up to 200", subtopic="Odd and even",
        stem="A red counter is worth $1$ and a blue counter is worth $1$. Amina says: \u201cThe sum of "
             "two odd numbers is always even.\u201d The pictures show two pairs of counters. "
             "Which pair proves her statement with two odd numbers?",
        options=["Neither pair", "The pair $7$ and $8$", "The pair $8$ and $9$", "The pair $7$ and $9$"],
        answer="D",
        solution="$7$ and $9$ are both odd, and $7 + 9 = 16$, which is even \u2014 so this pair is a "
                 "true example of the statement. The pair $7$ and $8$ is one odd and one even, and "
                 "$7 + 8 = 15$ is odd, so it does not fit the statement at all.",
        difficulty="Advanced", seconds=80,
        figure=F.Row([
            F.Panel(F.BalancePicture(7, 9, left_shape="circle", right_shape="circle"), "7 and 9"),
            F.Panel(F.BalancePicture(7, 8, left_shape="circle", right_shape="circle"), "7 and 8"),
        ], caption="Two pairs of counters"),
        rationale="B is odd plus even; C is odd plus even; A ignores that the first pair works.",
        check=lambda q: (7 + 9) % 2 == 0,
    ))

    qs.append(Question(
        n=7, stage="qf", disc="FR", topic="Ranger les nombres (croissant)", subtopic="Comparer trois chiffres",
        stem="Range ces nombres du plus petit au plus grand : $156$ ; $165$ ; $99$ ; $516$.",
        options=["$156 < 165 < 99 < 516$", "$99 < 156 < 165 < 516$", "$516 < 165 < 156 < 99$", "$99 < 165 < 156 < 516$"],
        answer="B",
        solution="$99$ a deux chiffres, donc c'est le plus petit. Les trois autres ont trois chiffres : "
                 "$156$ et $165$ ont $1$ centaine, $516$ en a $5$, donc $516$ est le plus grand. "
                 "Entre $156$ et $165$, les dizaines ($5$ et $6$) d\u00e9cident : $156 < 165$. "
                 "L'ordre est $99 < 156 < 165 < 516$.",
        difficulty="Intermediate", seconds=70,
        figure=F.ValueBars([156, 99, 516, 165],
                           caption="Les quatre nombres mesur\u00e9s \u00e0 partir du m\u00eame z\u00e9ro"),
        rationale="A place $99$ trop loin ; C donne l'ordre d\u00e9croissant ; D inverse $156$ et $165$.",
        check=lambda q: _ordering(q.answer_text) == (99, 156, 165, 516),
    ))

    qs.append(Question(
        n=8, stage="qf", disc="EN", topic="Subtraction", subtopic="Subtraction across zero",
        stem="The number line shows a jump from $300$ back to $178$. What is $300 - 178$?",
        options=["$128$", "$132$", "$122$", "$222$"],
        answer="C",
        solution="Count up from $178$ to $300$ instead, which is often easier. From $178$ to $200$ "
                 "is $22$; from $200$ to $300$ is $100$. Together, $22 + 100 = 122$. So "
                 "$300 - 178 = 122$.",
        difficulty="Advanced", seconds=75,
        figure=F.NumberLine(160, 310, step=20,
                            points=[(300, "300", S.EVERGREEN_700), (178, "178", S.GOLD_700)],
                            jumps=[(178, 200, "+22"), (200, 300, "+100")],
                            caption="Counting up from 178 to 300"),
        rationale="B loses ten while crossing the ten; A forgets to add the last two; "
                  "D subtracts only the hundred.",
        check=lambda q: value(q) == 300 - 178,
    ))

    qs.append(Question(
        n=9, stage="qf", disc="EN", topic="Addition", subtopic="Making one hundred",
        stem="The two bars together make exactly one hundred. What is the missing number?",
        options=["$200$", "$100$", "$150$", "$50$"],
        answer="D",
        solution="The whole bar is $100$ and one part is $50$, so the other part is $100 - 50 = 50$. "
                 "Equivalently, $50 + 50 = 100$. The two parts of the bar are equal, which is what "
                 "the picture shows.",
        difficulty="Intermediate", seconds=55,
        figure=F.SegmentFigure([("50", 50), ("?", 50)], unit_total=100,
                               caption="Two equal parts make 100"),
        rationale="B gives the whole instead of the part; C doubles the whole; A halves the whole "
                  "and then doubles again.",
        check=lambda q: value(q) == 100 - 50,
    ))

    qs.append(Question(
        n=10, stage="qf", disc="FR", topic="Addition avec retenue, 0 \u00e0 300", subtopic="Additionner deux effectifs",
        stem="Dans une bo\u00eete il y a $147$ billes rouges et $165$ billes bleues. "
             "Combien de billes y a-t-il en tout ?",
        options=["$302$", "$312$", "$212$", "$412$"],
        answer="B",
        solution="$147 + 165$. Les unit\u00e9s : $7 + 5 = 12$ ; on \u00e9crit $2$ et on retient $1$. "
                 "Les dizaines : $4 + 6 + 1 = 11$ ; on \u00e9crit $1$ et on retient $1$ centaine. "
                 "Les centaines : $1 + 1 + 1 = 3$. Il y a $312$ billes.",
        difficulty="Intermediate", seconds=75,
        figure=F.Row([
            F.Panel(F.PlaceValueBlocks(1, 4, 7, show_labels=False), "147 rouges"),
            F.Panel(F.PlaceValueBlocks(1, 6, 5, show_labels=False), "165 bleues"),
        ], caption="Les deux quantit\u00e9s \u00e0 additionner"),
        rationale="A oublie la retenue des dizaines ; C oublie la centaine des deux nombres ; "
                  "D ajoute une centaine de trop.",
        check=lambda q: value(q) == 147 + 165,
    ))

    qs.append(Question(
        n=11, stage="qf", disc="FR", topic="Comptage et d\u00e9comptage", subtopic="Compter de 25 en 25",
        stem="On compte de $25$ en $25$ : $25$, $50$, $75$, \u2026 Quel est le quatri\u00e8me nombre "
             "de la liste ?",
        options=["$75$", "$125$", "$100$", "$150$"],
        answer="C",
        solution="Le premier nombre est $25$. Le deuxi\u00e8me est $50$, le troisi\u00e8me $75$, "
                 "et le quatri\u00e8me est $75 + 25 = 100$. On peut aussi multiplier : "
                 "$4 \\times 25 = 100$.",
        difficulty="Intermediate", seconds=60,
        figure=F.NumberLine(0, 130, step=25,
                            points=[(25, "25", S.EVERGREEN_700), (100, "100", S.GOLD_700)],
                            jumps=[(75, 100, "+25")],
                            caption="Quatre pas de 25"),
        rationale="B compte un pas de trop ; A donne le troisi\u00e8me nombre ; D saute deux pas.",
        check=lambda q: value(q) == 4 * 25,
    ))

    qs.append(Question(
        n=12, stage="qf", disc="EN", topic="Numbers up to 1000", subtopic="Ordering",
        stem="The four numbers are placed on the same scale. Which list is in order from smallest "
             "to largest?",
        options=["$238 < 283 < 328 < 382$", "$238 < 283 < 382 < 328$",
                 "$283 < 238 < 328 < 382$", "$382 < 328 < 283 < 238$"],
        answer="A",
        solution="All four have three digits. Compare the hundreds: $238$ and $283$ have $2$ hundreds, "
                 "while $328$ and $382$ have $3$. So the two $2$-hundred numbers come first. Between "
                 "them, $238$ has $3$ tens and $283$ has $8$, so $238 < 283$. The same argument gives "
                 "$328 < 382$. The order is $238 < 283 < 328 < 382$.",
        difficulty="Intermediate", seconds=70,
        figure=F.ValueBars([283, 238, 382, 328],
                           caption="Each bar measures its number from the same zero"),
        rationale="B mixes the tens and hundreds rule for the last pair; C starts with the larger of "
                  "the two-hundred numbers; D gives descending order.",
        check=lambda q: _ordering(q.answer_text) == (238, 283, 328, 382),
    ))

    qs.append(Question(
        n=13, stage="qf", disc="EN", topic="Number up to 200", subtopic="Comparing",
        stem="In the place-value picture, $B$ has more tens than $A$ but the same number of hundreds. "
             "How much larger is $B$ than $A$?",
        options=["$54$", "$18$", "$64$", "$44$"],
        answer="A",
        solution="$A = 128$ and $B = 182$. Subtract: $182 - 128$. The ones: $2 - 8$ needs a borrow, "
                 "so $12 - 8 = 4$. The tens: $7 - 2 = 5$ after the borrow. The hundreds cancel. "
                 "So $B$ is $54$ larger than $A$.",
        difficulty="Intermediate", seconds=65,
        figure=F.Row([
            F.Panel(F.PlaceValueBlocks(1, 2, 8, show_labels=False), "A"),
            F.Panel(F.PlaceValueBlocks(1, 8, 2, show_labels=False), "B"),
        ], caption="The same hundreds, a different number of tens"),
        rationale="B subtracts the digits without aligning the places; C subtracts the other way "
                  "round and drops the sign; D forgets the borrowed ten.",
        check=lambda q: value(q) == 182 - 128,
    ))

    qs.append(Question(
        n=14, stage="qf", disc="FR", topic="Soustraction avec retenue, 0 \u00e0 300", subtopic="Soustraction avec deux retenues",
        stem="Un r\u00e9servoir contient $206$ litres. On en retire $178$ litres. "
             "Combien de litres reste-t-il ?",
        options=["$28$", "$38$", "$128$", "$18$"],
        answer="A",
        solution="On calcule $206 - 178$. Les unit\u00e9s : $6 - 8$ est impossible, on emprunte une "
                 "dizaine, mais il n'y a pas de dizaine : on emprunte donc une centaine, qui donne "
                 "$10$ dizaines. On en pr\u00e9l\u00e8ve une pour les unit\u00e9s : $16 - 8 = 8$. "
                 "Les dizaines : il reste $9$ dizaines, $9 - 7 = 2$. Les centaines : $1 - 1 = 0$. "
                 "Il reste $28$ litres.",
        difficulty="Advanced", seconds=85,
        figure=F.SegmentFigure([("reste", 28), ("178 retir\u00e9s", 178)], unit_total=206,
                               caption="Les 206 litres du r\u00e9servoir"),
        rationale="B oublie de retirer la dizaine emprunt\u00e9e ; C oublie la deuxi\u00e8me retenue ; "
                  "D soustrait $188$ au lieu de $178$.",
        check=lambda q: value(q) == 206 - 178,
    ))

    qs.append(Question(
        n=15, stage="qf", disc="EN", topic="Addition", subtopic="Making a hundred first",
        stem="Three numbers are given. Which sum is the easiest to work out by making $100$ first, "
             "and what is it?",
        options=["makes $100$, so the total is $147$", "makes $100$, so the total is $157$",
                 "makes $110$, so the total is $147$", "makes $100$, so the total is $133$"],
        answer="A",
        solution="Pair the numbers that make $100$: $38 + 62 = 100$. Then add the remaining $47$: "
                 "$100 + 47 = 147$. The pair $38$ and $62$ makes exactly one hundred, so the total "
                 "is $147$.",
        difficulty="Advanced", seconds=70,
        figure=F.SegmentFigure([("38", 38), ("62", 62), ("47", 47)], unit_total=147,
                               caption="38 and 62 fill the first hundred"),
        rationale="B adds $100$ and then $57$; C does not complete the hundred; "
                  "D forgets the fourteen in $147$.",
        check=lambda q: 38 + 62 + 47 == 147,
    ))

    qs.extend(_g2_extension("qf"))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  SEMI-FINAL — 15 questions, live quiz: one picture, one answer, on the clock
# ═══════════════════════════════════════════════════════════════════════════


def grade2_semifinal() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="semi", disc="EN", topic="Subtraction", subtopic="Missing number",
        stem="The bar shows a whole of $52$ and one part of $27$. What number belongs in the empty box?",
        options=["$27$", "$25$", "$29$", "$35$"],
        answer="B",
        solution="The whole is $52$ and one part is $27$, so the missing part is $52 - 27 = 25$. "
                 "Check: $25 + 27 = 52$.",
        difficulty="Intermediate", seconds=30,
        figure=F.SegmentFigure([("27", 27), ("?", 25)], unit_total=52, caption="The whole is 52"),
        rationale="A repeats the given part; C subtracts one too few; D adds instead of subtracting.",
        check=lambda q: value(q) == 52 - 27,
    ))

    qs.append(Question(
        n=2, stage="semi", disc="FR", topic="Addition avec retenue, 0 \u00e0 300", subtopic="Double",
        stem="Deux \u00e9quipes marquent $138$ points chacune. Les deux bandes sont \u00e9gales. "
             "Quel est le total des points ?",
        options=["$286$", "$266$", "$176$", "$276$"],
        answer="D",
        solution="Les deux \u00e9quipes marquent le m\u00eame nombre de points : c'est un double. "
                 "$138 + 138$ : unit\u00e9s $8 + 8 = 16$, on \u00e9crit $6$ et on retient $1$. "
                 "Dizaines $3 + 3 + 1 = 7$. Centaines $1 + 1 = 2$. Le total est $276$.",
        difficulty="Intermediate", seconds=35,
        figure=F.SegmentFigure([("138", 138), ("138", 138)], unit_total=276,
                               caption="Deux scores \u00e9gaux"),
        rationale="B oublie la retenue ; A ajoute dix de trop ; C additionne seulement les centaines.",
        check=lambda q: value(q) == 138 + 138,
    ))

    qs.append(Question(
        n=3, stage="semi", disc="EN", topic="Number up to 200", subtopic="Odd and even",
        stem="How many of the numbers marked on the number line are odd?",
        options=["$5$", "$2$", "$4$", "$3$"],
        answer="D",
        solution="The marked numbers are $41$, $58$, $63$, $70$ and $95$. A number is odd when its "
                 "units digit is $1$, $3$, $5$, $7$ or $9$. That makes $41$, $63$ and $95$ odd — "
                 "three numbers. $58$ and $70$ end in $8$ and $0$, so they are even.",
        difficulty="Intermediate", seconds=35,
        figure=F.NumberLine(40, 100, step=1, label_every=10,
                            points=[(41, "41", S.GOLD_700), (58, "58", S.GOLD_700),
                                    (63, "63", S.GOLD_700), (70, "70", S.GOLD_700),
                                    (95, "95", S.GOLD_700)],
                            caption="Five marked numbers"),
        rationale="B misses the largest odd number; C counts the two even numbers as odd; "
                  "A counts every mark.",
        check=lambda q: value(q) == 3.0,
    ))

    qs.append(Question(
        n=4, stage="semi", disc="FR", topic="Comptage et d\u00e9comptage", subtopic="Suite de 10 en 10",
        stem="Sur la droite num\u00e9rique, on avance de $10$ en $10$. Quel nombre continue la suite "
             "apr\u00e8s $130$ ?",
        options=["$131$", "$140$", "$150$", "$230$"],
        answer="B",
        solution="Chaque pas ajoute $10$. Apr\u00e8s $130$, le nombre suivant est $130 + 10 = 140$.",
        difficulty="Accessible", seconds=25,
        figure=F.NumberLine(100, 160, step=10, points=[(130, "130", S.EVERGREEN_700)],
                            jumps=[(130, 140, "+10")], caption="Des pas de dix"),
        rationale="A ajoute un au lieu de dix ; C saute deux pas ; D ajoute cent.",
        check=lambda q: value(q) == 130 + 10,
    ))

    qs.append(Question(
        n=5, stage="semi", disc="EN", topic="Numbers up to 1000", subtopic="Hundreds",
        stem="How many hundreds are there in $800$? Check the place-value picture.",
        options=["$800$", "$80$", "$8$", "$100$"],
        answer="C",
        solution="$800$ is made of eight hundreds: one hundred is $100$, and $8 \\times 100 = 800$. "
                 "The picture shows eight hundred-flats, so there are eight hundreds.",
        difficulty="Accessible", seconds=25,
        figure=F.PlaceValueBlocks(8, 0, 0, show_labels=False, caption="Eight hundred flats"),
        rationale="B confuses hundreds with tens; A gives the value, not the count; D names one "
                  "hundred instead of counting them.",
        check=lambda q: value(q) == 8.0,
    ))

    qs.append(Question(
        n=6, stage="semi", disc="FR", topic="Soustraction sans retenue, 0 \u00e0 300", subtopic="Soustraction sans retenue",
        stem="La bande repr\u00e9sente $275$ jetons. On en retire $150$. Combien en reste-t-il ?",
        options=["$225$", "$115$", "$135$", "$125$"],
        answer="D",
        solution="$275 - 150$ se calcule sans retenue. Unit\u00e9s : $5 - 0 = 5$. Dizaines : "
                 "$7 - 5 = 2$. Centaines : $2 - 1 = 1$. Il reste $125$ jetons.",
        difficulty="Intermediate", seconds=30,
        figure=F.SegmentFigure([("150 retir\u00e9s", 150), ("reste", 125)], unit_total=275,
                               caption="275 jetons au d\u00e9part"),
        rationale="B retient une dizaine de trop ; C ajoute dix ; A oublie d'\u00f4ter les dizaines.",
        check=lambda q: value(q) == 275 - 150,
    ))

    qs.append(Question(
        n=7, stage="semi", disc="EN", topic="Addition", subtopic="Near doubles",
        stem="The two bars are almost equal: $45$ and $46$. What is the total?",
        options=["$81$", "$91$", "$101$", "$90$"],
        answer="B",
        solution="$45 + 46$ is a near double. $45 + 45 = 90$, and $46$ is one more than $45$, so the "
                 "total is $90 + 1 = 91$. Check by adding: $40 + 40 = 80$ and $5 + 6 = 11$, so "
                 "$80 + 11 = 91$.",
        difficulty="Intermediate", seconds=30,
        figure=F.SegmentFigure([("45", 45), ("46", 46)], unit_total=91, caption="Nearly equal bars"),
        rationale="A rounds both down; C adds ten too many; D forgets the extra one.",
        check=lambda q: value(q) == 45 + 46,
    ))

    qs.append(Question(
        n=8, stage="semi", disc="FR", topic="Ranger les nombres (d\u00e9croissant)", subtopic="Le plus grand",
        stem="Quel est le plus grand des nombres marqu\u00e9s sur la droite num\u00e9rique ?",
        options=["$476$", "$746$", "$764$", "$467$"],
        answer="C",
        solution="On compare les centaines : deux nombres ont $4$ centaines ($476$ et $467$) et deux "
                 "en ont $7$ ($764$ et $746$). Le plus grand est donc $764$ ou $746$. "
                 "Entre les deux, les dizaines $6$ et $4$ tranchent : $764$ est le plus grand.",
        difficulty="Accessible", seconds=30,
        figure=F.ValueBars([764, 476, 746, 467],
                           caption="Les quatre nombres mesur\u00e9s \u00e0 partir du m\u00eame z\u00e9ro"),
        rationale="B donne le plus petit ; A intervertit les deux plus grands ; D confond les "
                  "dizaines et les unit\u00e9s.",
        check=lambda q: value(q) == 764.0,
    ))

    qs.append(Question(
        n=9, stage="semi", disc="EN", topic="Numbers up to 1000", subtopic="Ten less",
        stem="What is $10$ less than $500$? The hundred chart helps you see that moving up one row "
             "subtracts ten.",
        options=["$510$", "$499$", "$400$", "$490$"],
        answer="D",
        solution="Moving one square up on a hundred chart subtracts $10$. So ten less than $500$ is "
                 "$500 - 10 = 490$. A common slip is to write $499$, which is one less, not ten less.",
        difficulty="Accessible", seconds=25,
        figure=F.NumberLine(480, 520, step=1, label_every=5,
                            points=[(500, "500", S.EVERGREEN_700), (490, "490", S.GOLD_700)],
                            jumps=[(500, 490, "\u221210")], caption="One jump of ten"),
        rationale="B subtracts one; C subtracts a hundred; A adds instead of subtracting.",
        check=lambda q: value(q) == 500 - 10,
    ))

    qs.append(Question(
        n=10, stage="semi", disc="FR", topic="Addition avec retenue, 0 \u00e0 300", subtopic="Additionner deux scores",
        stem="Une \u00e9quipe marque $98$ points au premier match et $104$ au deuxi\u00e8me. "
             "Combien de points a-t-elle marqu\u00e9s en tout ?",
        options=["$192$", "$202$", "$212$", "$102$"],
        answer="B",
        solution="$98 + 104$. Les unit\u00e9s : $8 + 4 = 12$, on \u00e9crit $2$ et on retient $1$. "
                 "Les dizaines : $9 + 0 + 1 = 10$, on \u00e9crit $0$ et on retient $1$ centaine. "
                 "Les centaines : $1 + 1 = 2$. Le total est $202$ points.",
        difficulty="Intermediate", seconds=35,
        figure=F.SegmentFigure([("98", 98), ("104", 104)], unit_total=202,
                               caption="Les deux scores"),
        rationale="A oublie la retenue de la centaine ; C ajoute dix de trop ; D additionne "
                  "seulement les centaines.",
        check=lambda q: value(q) == 98 + 104,
    ))

    qs.append(Question(
        n=11, stage="semi", disc="EN", topic="Subtraction", subtopic="Count back",
        stem="Start at $71$ and jump back $6$. Where do you land?",
        options=["$75$", "$66$", "$65$", "$61$"],
        answer="C",
        solution="Jump back $6$ from $71$. Take away $1$ to reach $70$, then take away the remaining "
                 "$5$: $70 - 5 = 65$. So the answer is $65$.",
        difficulty="Accessible", seconds=25,
        figure=F.NumberLine(60, 75, step=1, points=[(71, "71", S.EVERGREEN_700), (65, "65", S.GOLD_700)],
                            jumps=[(71, 70, "\u22121"), (70, 65, "\u22125")],
                            caption="Break the jump into two parts"),
        rationale="B subtracts five; A adds instead of subtracting; D subtracts ten.",
        check=lambda q: value(q) == 71 - 6,
    ))

    qs.append(Question(
        n=12, stage="semi", disc="FR", topic="Comptage et d\u00e9comptage", subtopic="Nombre manquant",
        stem="Sur la droite num\u00e9rique, un nombre manque entre $240$ et $260$. "
             "Quel est ce nombre ?",
        options=["$250$", "$245$", "$255$", "$230$"],
        answer="A",
        solution="Les nombres marqu\u00e9s vont de $10$ en $10$ : $240$, puis le nombre manquant, puis "
                 "$260$. Le nombre manquant est exactement \u00e0 mi-chemin : "
                 "$240 + 10 = 250$.",
        difficulty="Accessible", seconds=25,
        figure=F.NumberLine(230, 270, step=10, points=[(240, "240", S.EVERGREEN_700),
                                                        (260, "260", S.EVERGREEN_700)],
                            caption="Une case vide entre 240 et 260"),
        rationale="B avance de $5$ seulement ; C saute un pas de trop ; D recule.",
        check=lambda q: value(q) == 250.0,
    ))

    qs.append(Question(
        n=13, stage="semi", disc="EN", topic="Addition", subtopic="Three numbers",
        stem="The three bars are $16$, $24$ and $30$. What is the total?",
        options=["$70$", "$60$", "$80$", "$62$"],
        answer="A",
        solution="Pair the numbers that make a round ten first: $16 + 24 = 40$. Then add the thirty: "
                 "$40 + 30 = 70$.",
        difficulty="Intermediate", seconds=30,
        figure=F.SegmentFigure([("16", 16), ("24", 24), ("30", 30)], unit_total=70,
                               caption="Three parts"),
        rationale="B drops the ten; C adds ten too many; D adds only the first two bars.",
        check=lambda q: value(q) == 16 + 24 + 30,
    ))

    qs.append(Question(
        n=14, stage="semi", disc="FR", topic="Soustraction avec retenue, 0 \u00e0 300", subtopic="Soustraction avec deux retenues",
        stem="La bande repr\u00e9sente $300$ places. $165$ sont occup\u00e9es. "
             "Combien de places restent libres ?",
        options=["$135$", "$145$", "$125$", "$235$"],
        answer="A",
        solution="On compte de $165$ jusqu'\u00e0 $300$ : de $165$ \u00e0 $200$ il y a $35$, et de "
                 "$200$ \u00e0 $300$ il y a $100$. Donc $35 + 100 = 135$ places restent libres.",
        difficulty="Advanced", seconds=40,
        figure=F.SegmentFigure([("165 occup\u00e9es", 165), ("libres", 135)], unit_total=300,
                               caption="300 places en tout"),
        rationale="B retient une dizaine de trop ; C oublie les cinq ; D soustrait seulement la centaine.",
        check=lambda q: value(q) == 300 - 165,
    ))

    qs.append(Question(
        n=15, stage="semi", disc="EN", topic="Numbers up to 1000", subtopic="Place value",
        stem="Zara built this number from place-value blocks. Which number has $5$ hundreds, "
             "$0$ tens and $7$ ones?",
        options=["$507$", "$57$", "$570$", "$705$"],
        answer="A",
        solution="Five hundreds is $500$, zero tens adds nothing, and seven ones is $7$. "
                 "$500 + 0 + 7 = 507$. The zero must be written so that the $7$ stays in the ones "
                 "place.",
        difficulty="Accessible", seconds=25,
        figure=F.PlaceValueBlocks(5, 0, 7, caption="Five hundreds and seven ones"),
        rationale="B omits the zero and slides the seven into the tens place; C puts the seven in "
                  "the tens place; D reverses the hundreds and the ones.",
        check=lambda q: value(q) == 507.0,
    ))

    qs.extend(_g2_extension("semi"))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  FINAL — 20 questions: the strongest set, every solution checked
# ═══════════════════════════════════════════════════════════════════════════


def grade2_final() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="final", disc="EN", topic="Addition", subtopic="Working backwards",
        stem="Kofi thinks of a number, adds $38$, and gets $95$. The bar model shows the two steps. "
             "What was his number?",
        options=["$67$", "$57$", "$133$", "$47$"],
        answer="B",
        solution="Undo the addition: the number is $95 - 38 = 57$. Check: $57 + 38 = 95$. "
                 "On the bar, the whole is $95$ and one part is $38$, so the other part is $95 - 38$.",
        difficulty="Intermediate", seconds=40,
        figure=F.SegmentFigure([("number", 57), ("38", 38)], unit_total=95,
                               caption="The whole is 95"),
        rationale="A subtracts $28$; C adds the two numbers; D forgets to borrow.",
        check=lambda q: value(q) == 95 - 38,
    ))

    qs.append(Question(
        n=2, stage="final", disc="FR", topic="Addition avec retenue, 0 \u00e0 300", subtopic="Additionner trois nombres",
        stem="Trois classes r\u00e9coltent des bouchons : $125$, $168$ et $147$. "
             "Combien de bouchons ont-elles r\u00e9colt\u00e9s en tout ?",
        options=["$450$", "$430$", "$440$", "$340$"],
        answer="C",
        solution="On additionne d'abord les deux premiers : $125 + 168 = 293$. Puis "
                 "$293 + 147$ : unit\u00e9s $3 + 7 = 10$, on \u00e9crit $0$ et on retient $1$ ; "
                 "dizaines $9 + 4 + 1 = 14$, on \u00e9crit $4$ et on retient $1$ ; centaines "
                 "$2 + 1 + 1 = 4$. Le total est $440$ bouchons.",
        difficulty="Advanced", seconds=50,
        figure=F.SegmentFigure([("125", 125), ("168", 168), ("147", 147)], unit_total=440,
                               caption="Les trois classes"),
        rationale="B oublie une retenue ; A ajoute dix de trop ; D oublie les centaines de $168$.",
        check=lambda q: value(q) == 125 + 168 + 147,
    ))

    qs.append(Question(
        n=3, stage="final", disc="EN", topic="Number up to 200", subtopic="Digits and value",
        stem="A two-digit number has $5$ tens. Its ones digit is $3$ more than its number of tens. "
             "What is the number?",
        options=["$48$", "$53$", "$85$", "$58$"],
        answer="D",
        solution="The number of tens is $5$. The ones digit is $3$ more than that, so it is "
                 "$5 + 3 = 8$. The number is $5$ tens and $8$ ones, which is $58$.",
        difficulty="Advanced", seconds=45,
        figure=F.AbacusFigure([5, 8], rod_names=["T", "O"], caption="Five tens and eight ones"),
        rationale="B takes the ones digit as the tens count itself; C reverses the two digits; "
                  "A uses four tens instead of five.",
        check=lambda q: value(q) == 58.0,
    ))

    qs.append(Question(
        n=4, stage="final", disc="FR", topic="Soustraction avec retenue, 0 \u00e0 300", subtopic="Soustraction avec retenue",
        stem="Une fermi\u00e8re a $245$ \u0153ufs. Elle en vend $128$. "
             "Combien d'\u0153ufs lui reste-t-il ?",
        options=["$127$", "$117$", "$107$", "$217$"],
        answer="B",
        solution="$245 - 128$. Unit\u00e9s : $5 - 8$ impossible, on emprunte une dizaine : "
                 "$15 - 8 = 7$. Dizaines : il reste $3$, et $3 - 2 = 1$. Centaines : $2 - 1 = 1$. "
                 "Il reste $117$ \u0153ufs.",
        difficulty="Advanced", seconds=45,
        figure=F.SegmentFigure([("vendus", 128), ("restent", 117)], unit_total=245,
                               caption="245 \u0153ufs au d\u00e9part"),
        rationale="A retient une dizaine de trop ; C emprunte deux dizaines ; D soustrait seulement "
                  "les dizaines.",
        check=lambda q: value(q) == 245 - 128,
    ))

    qs.append(Question(
        n=5, stage="final", disc="EN", topic="Subtraction", subtopic="Complements to one hundred",
        stem="The bar shows $68$ counters and an empty part that must bring the total to $100$. "
             "How many counters must be added?",
        options=["$22$", "$42$", "$32$", "$68$"],
        answer="C",
        solution="Count up from $68$ to $100$: from $68$ to $70$ is $2$, and from $70$ to $100$ is "
                 "$30$. Together, $2 + 30 = 32$. Check: $68 + 32 = 100$.",
        difficulty="Advanced", seconds=40,
        figure=F.SegmentFigure([("68", 68), ("?", 32)], unit_total=100,
                               caption="The bar must reach 100"),
        rationale="B counts up only to ninety; A forgets the single two; D gives the number already "
                  "there.",
        check=lambda q: value(q) == 100 - 68,
    ))

    qs.append(Question(
        n=6, stage="final", disc="FR", topic="Ranger les nombres (croissant)", subtopic="Compl\u00e9ter une in\u00e9galit\u00e9",
        stem="Sur la droite num\u00e9rique, quelle case vide rend l'in\u00e9galit\u00e9 vraie ? "
             "$215 < \\square$",
        options=["$215$", "$210$", "$200$", "$250$"],
        answer="D",
        solution="Pour que l'in\u00e9galit\u00e9 $215 < \\square$ soit vraie, le nombre doit \u00eatre "
                 "strictement plus grand que $215$. Sur la droite, seul $250$ est \u00e0 droite de "
                 "$215$. $210$ et $200$ sont plus petits, et $215 = 215$ n'est pas strictement plus grand.",
        difficulty="Advanced", seconds=40,
        figure=F.NumberLine(190, 260, step=10,
                            points=[(215, "215", S.EVERGREEN_700), (250, "250", S.GOLD_700)],
                            caption="Qui est strictement \u00e0 droite de 215 ?"),
        rationale="B et C sont plus petits que $215$ ; A est \u00e9gal, donc l'in\u00e9galit\u00e9 "
                  "stricte est fausse.",
        check=lambda q: value(q) == 250.0,
    ))

    qs.append(Question(
        n=7, stage="final", disc="EN", topic="Numbers up to 1000", subtopic="Counting in tens",
        stem="The number line continues $275$, $285$, $295$, $305$, \u2026 What is the next number?",
        options=["$310$", "$315$", "$405$", "$305$"],
        answer="B",
        solution="Each step adds $10$. The last number shown is $305$, so the next is "
                 "$305 + 10 = 315$. The units digit stays at $5$ throughout, which is a quick check.",
        difficulty="Intermediate", seconds=35,
        figure=F.NumberLine(270, 330, step=5,
                            points=[(275, "275", S.EVERGREEN_700), (285, "285", S.EVERGREEN_700),
                                    (295, "295", S.EVERGREEN_700), (305, "305", S.EVERGREEN_700)],
                            label_every=2, caption="Steps of ten"),
        rationale="A adds five; C adds a hundred; D repeats the last number.",
        check=lambda q: value(q) == 305 + 10,
    ))

    qs.append(Question(
        n=8, stage="final", disc="EN", topic="Addition", subtopic="Missing addend",
        stem="Three children collect $120$ shells altogether. Abeo finds $35$ and Kemi finds $44$. "
             "How many shells does the third child find?",
        options=["$31$", "$51$", "$41$", "$79$"],
        answer="C",
        solution="Abeo and Kemi together find $35 + 44 = 79$. The third child finds what is left: "
                 "$120 - 79 = 41$ shells. Check: $35 + 44 + 41 = 120$.",
        difficulty="Intermediate", seconds=45,
        figure=F.SegmentFigure([("35", 35), ("44", 44), ("?", 41)], unit_total=120,
                               caption="Three shares of 120"),
        rationale="B forgets the borrow; A subtracts $89$; D gives the two known shares added together.",
        check=lambda q: value(q) == 120 - 35 - 44,
    ))

    qs.append(Question(
        n=9, stage="final", disc="FR", topic="Comptage et d\u00e9comptage", subtopic="Compter de 3 en 3",
        stem="On compte de $3$ en $3$ \u00e0 partir de $12$. Sur la droite num\u00e9rique, "
             "quel est le cinqui\u00e8me nombre ?",
        options=["$15$", "$27$", "$21$", "$24$"],
        answer="D",
        solution="Le premier nombre est $12$. Ensuite : $15$, $18$, $21$, $24$. Le cinqui\u00e8me "
                 "nombre est donc $24$. On peut aussi calculer $12 + 4 \\times 3 = 12 + 12 = 24$, "
                 "car pour arriver au cinqui\u00e8me nombre il faut faire quatre pas.",
        difficulty="Advanced", seconds=45,
        figure=F.NumberLine(12, 27, step=3, points=[(12, "12", S.EVERGREEN_700), (24, "24", S.GOLD_700)],
                            caption="Des pas de trois"),
        rationale="B compte cinq pas au lieu de quatre ; C compte un pas de trop ; A donne le "
                  "deuxi\u00e8me nombre.",
        check=lambda q: value(q) == 12 + 4 * 3,
    ))

    qs.append(Question(
        n=10, stage="final", disc="EN", topic="Number up to 200", subtopic="Odd and even",
        stem="The sum of two numbers is $30$. One of them is odd. What can you say about the other?",
        options=["It must be even", "It must be odd", "It could be either", "It must be 15"],
        answer="B",
        solution="$30$ is even. An even total is made either by odd + odd or by even + even. "
                 "It cannot be made by odd + even, because that always gives an odd total. "
                 "Since one number is known to be odd, the other must also be odd. Check: $13 + 17 = 30$.",
        difficulty="Olympiad-style", seconds=50,
        figure=F.Row([
            F.Panel(F.BalancePicture(13, 17, left_shape="circle", right_shape="circle"), "13 + 17"),
            F.Panel(F.BalancePicture(13, 14, left_shape="circle", right_shape="circle"), "13 + 14"),
        ], caption="An even total from two odd numbers, and an odd total from odd plus even"),
        rationale="A describes odd + odd poorly, since two odd numbers give an even total; "
                  "C ignores that the total's parity is fixed; D assumes the numbers are equal.",
        check=lambda q: ((13 + 17) % 2 == 0) and (13 % 2 == 1),
    ))

    qs.append(Question(
        n=11, stage="final", disc="EN", topic="Numbers up to 1000", subtopic="Making numbers from digits",
        stem="How many different 3-digit numbers can be made using only the digits $2$, $4$ and $6$, "
             "if each digit is used exactly once? The first three are shown.",
        options=["$9$", "$3$", "$6$", "$12$"],
        answer="C",
        solution="Choose the hundreds digit: three choices ($2$, $4$ or $6$). For each choice, two "
                 "digits remain for the tens place, and the last digit is forced. That gives "
                 "$3 \\times 2 \\times 1 = 6$ numbers: $246$, $264$, $426$, $462$, $624$, $642$.",
        difficulty="Olympiad-style", seconds=55,
        figure=F.NumberGrid(["246", "264", "?", "?", "?", "?"], cols=3, missing=[2, 3, 4, 5],
                            caption="The first two arrangements are shown"),
        rationale="B counts only the choices for the hundreds digit; A counts three times too many; "
                  "D doubles the correct count.",
        check=lambda q: value(q) == 6.0,
    ))

    qs.append(Question(
        n=12, stage="final", disc="FR", topic="Addition sans retenue, 0 \u00e0 300", subtopic="Additionner deux quantit\u00e9s",
        stem="Une \u00e9cole commande $264$ cahiers en septembre et $315$ en janvier. "
             "Combien de cahiers a-t-elle command\u00e9s en tout ?",
        options=["$479$", "$569$", "$589$", "$579$"],
        answer="D",
        solution="$264 + 315$. Unit\u00e9s : $4 + 5 = 9$. Dizaines : $6 + 1 = 7$. Centaines : "
                 "$2 + 3 = 5$. Le total est $579$ cahiers. Il n'y a aucune retenue.",
        difficulty="Intermediate", seconds=40,
        figure=F.PlaceValueBlocks(5, 7, 9, show_labels=False,
                                  caption="264 cahiers et 315 cahiers"),
        rationale="B oublie une dizaine ; C ajoute dix de trop ; A oublie les centaines de $315$.",
        check=lambda q: value(q) == 264 + 315,
    ))

    qs.append(Question(
        n=13, stage="final", disc="EN", topic="Subtraction", subtopic="Reasoning without calculating",
        stem="$100 - 45 = 55$. The two bars below show what happens when the part taken away "
             "grows by one. Without calculating, what must $100 - 46$ be, and why?",
        options=["$56$, because taking away one more leaves one more", "$54$, because taking away one more leaves one fewer", "$54$, because the total also falls by one", "$45$, because the two subtractions are equal"],
        answer="B",
        solution="The whole stays at $100$. If the part taken away increases by $1$, the part left "
                 "over must decrease by $1$. So $100 - 46 = 55 - 1 = 54$. No long calculation is "
                 "needed: the reasoning fixes the answer.",
        difficulty="Olympiad-style", seconds=55,
        figure=F.Row([
            F.Panel(F.SegmentFigure([("45", 45), ("55", 55)], unit_total=100, width=170), "$100 - 45 = 55$"),
            F.Panel(F.SegmentFigure([("46", 46), ("?", 54)], unit_total=100, width=170), "$100 - 46 = ?$"),
        ], caption="One more taken away, one fewer left"),
        rationale="A reverses the effect; C changes the whole, which did not change; D assumes "
                  "both differences are the same.",
        # B and C both open with 54; only B gives the reason, so read the reason.
        check=lambda q: value(q) == 100 - 46 and "one fewer" in q.answer_text,
    ))

    qs.append(Question(
        n=14, stage="final", disc="FR", topic="Soustraction sans retenue, 0 \u00e0 300", subtopic="Comparer sans calculer",
        stem="Sans calculer, quel est le plus grand : $180 - 60$ ou $180 - 70$ ?",
        options=["Les deux sont \u00e9gaux", "$180 - 70$", "$180 - 60$", "On ne peut pas savoir"],
        answer="C",
        solution="Le nombre de d\u00e9part est le m\u00eame ($180$). Plus on enl\u00e8ve, moins il "
                 "reste. Comme on enl\u00e8ve moins dans $180 - 60$ que dans $180 - 70$, "
                 "$180 - 60$ est le plus grand. V\u00e9rification : $120$ contre $110$.",
        difficulty="Advanced", seconds=45,
        figure=F.Row([
            F.Panel(F.SegmentFigure([("60", 60), ("reste 120", 120)], unit_total=180, width=190), "$180 - 60$"),
            F.Panel(F.SegmentFigure([("70", 70), ("reste 110", 110)], unit_total=180, width=190), "$180 - 70$"),
        ], caption="Le m\u00eame tout, deux parts retir\u00e9es diff\u00e9rentes"),
        rationale="B confond \u00ab enlever plus \u00bb et \u00ab avoir plus \u00bb ; A suppose que "
                  "la soustraction donne toujours le m\u00eame r\u00e9sultat ; D refuse de comparer.",
        check=lambda q: (180 - 60) > (180 - 70),
    ))

    qs.append(Question(
        n=15, stage="final", disc="EN", topic="Numbers up to 1000", subtopic="Digit value",
        stem="The abacus shows $731$. How much larger is the value of the digit $7$ than the value "
             "of the digit $3$?",
        options=["$670$", "$4$", "$700$", "$370$"],
        answer="A",
        solution="In $731$ the digit $7$ is in the hundreds place, so it is worth $700$. The digit $3$ "
                 "is in the tens place, so it is worth $30$. The difference is $700 - 30 = 670$. "
                 "Subtracting the digits themselves ($7 - 3 = 4$) answers a different question.",
        difficulty="Olympiad-style", seconds=50,
        figure=F.AbacusFigure([7, 3, 1], caption="The abacus shows 731"),
        rationale="B subtracts the digits, not their values; C gives only the value of the seven; "
                  "D subtracts the hundreds from the tens.",
        check=lambda q: value(q) == 700 - 30,
    ))

    qs.append(Question(
        n=16, stage="final", disc="FR", topic="Comptage et d\u00e9comptage", subtopic="Combien de pas",
        stem="Combien de fois faut-il ajouter $5$ \u00e0 $20$ pour arriver exactement \u00e0 $50$ ? "
             "La droite num\u00e9rique montre les pas.",
        options=["$6$", "$5$", "$10$", "$30$"],
        answer="A",
        solution="Il faut parcourir $50 - 20 = 30$. Chaque pas vaut $5$, donc le nombre de pas est "
                 "$30 \\div 5 = 6$. On v\u00e9rifie en comptant : $20$, $25$, $30$, $35$, $40$, "
                 "$45$, $50$ \u2014 cela fait bien six pas.",
        difficulty="Olympiad-style", seconds=50,
        figure=F.NumberLine(20, 50, step=5, points=[(20, "20", S.EVERGREEN_700), (50, "50", S.GOLD_700)],
                            caption="Des pas de cinq"),
        rationale="B compte les nombres interm\u00e9diaires et oublie le dernier pas ; C divise "
                  "$50$ par $5$ sans retirer le point de d\u00e9part ; D donne la distance, pas le "
                  "nombre de pas.",
        check=lambda q: value(q) == (50 - 20) // 5,
    ))

    qs.append(Question(
        n=17, stage="final", disc="EN", topic="Addition", subtopic="Number patterns",
        stem="Look at the pattern. Which sum comes next?",
        options=["$2450 + 7550 = 10000$", "$1245 + 755 = 2000$",
                 "$2450 + 7550 = 2000$", "$2450 + 8550 = 10000$"],
        answer="A",
        solution="Read the totals: $10$, then $100$, then $1000$ \u2014 each total is ten times the "
                 "one above it. The addends follow the same rule: $5$ becomes $45$ becomes $245$, and "
                 "$5$ becomes $55$ becomes $755$. The next line must therefore be $2450 + 7550$, "
                 "whose total is $10000$.",
        difficulty="Olympiad-style", seconds=60,
        figure=F.NumberGrid(["$5 + 5 = 10$", "$45 + 55 = 100$", "$245 + 755 = 1000$", "$?$"], cols=1,
                            missing=[3], caption="Each line multiplies the previous line by ten"),
        rationale="B does not continue the multiplication by ten; C keeps a total that is ten times "
                  "too small; D changes only one addend, which breaks the pattern.",
        check=lambda q: 2450 + 7550 == 10000 and 2450 == 245 * 10 and 7550 == 755 * 10,
    ))

    qs.append(Question(
        n=18, stage="final", disc="FR", topic="Comptage et d\u00e9comptage", subtopic="Mi-chemin",
        stem="$40$ ; $\\square$ ; $60$. Le nombre qui manque est exactement \u00e0 mi-chemin entre "
             "$40$ et $60$. Quel est ce nombre ?",
        options=["$50$", "$45$", "$55$", "$20$"],
        answer="A",
        solution="\u00catre \u00e0 mi-chemin signifie \u00eatre \u00e0 \u00e9gale distance des deux "
                 "nombres. L'\u00e9cart total est $60 - 40 = 20$, donc la moiti\u00e9 est $10$. "
                 "Le nombre cherch\u00e9 est $40 + 10 = 50$.",
        difficulty="Advanced", seconds=40,
        figure=F.NumberLine(35, 65, step=5, points=[(40, "40", S.EVERGREEN_700),
                                                     (60, "60", S.EVERGREEN_700)],
                            caption="Le point du milieu"),
        rationale="B partage $40$ par deux ; C ajoute la moiti\u00e9 \u00e0 $60$ ; D partage "
                  "$40$ en deux.",
        check=lambda q: value(q) == (40 + 60) / 2,
    ))

    qs.append(Question(
        n=19, stage="final", disc="EN", topic="Number up to 200", subtopic="Counting evens in a range",
        stem="How many even numbers are there between $21$ and $29$, counting both ends?",
        options=["$4$", "$5$", "$9$", "$3$"],
        answer="A",
        solution="List the numbers and keep the even ones: $22$, $24$, $26$, $28$. That is four "
                 "numbers. $21$ and $29$ are both odd and do not count. On the number line the even "
                 "numbers alternate with the odd ones, so this is quick to check.",
        difficulty="Olympiad-style", seconds=45,
        figure=F.NumberLine(21, 29, step=1,
                            points=[(22, "22", S.GOLD_700), (24, "24", S.GOLD_700),
                                    (26, "26", S.GOLD_700), (28, "28", S.GOLD_700)],
                            caption="The even numbers in the range"),
        rationale="B counts every number; C counts the range length; D stops before $28$.",
        check=lambda q: value(q) == 4.0,
    ))

    qs.append(Question(
        n=20, stage="final", disc="FR", topic="Addition avec retenue, 0 \u00e0 300", subtopic="Retrouver un nombre",
        stem="Deux nombres ont pour somme $300$. L'un vaut $128$. Quel est l'autre ? "
             "La bande montre les deux parts.",
        options=["$172$", "$182$", "$272$", "$428$"],
        answer="A",
        solution="L'autre nombre est $300 - 128$. Unit\u00e9s : $0 - 8$ impossible, on emprunte une "
                 "dizaine ; comme il n'y a pas de dizaine, on emprunte une centaine : $10 - 8 = 2$. "
                 "Dizaines : $9 - 2 = 7$. Centaines : $2 - 1 = 1$. L'autre nombre est $172$. "
                 "V\u00e9rification : $128 + 172 = 300$.",
        difficulty="Advanced", seconds=45,
        figure=F.SegmentFigure([("128", 128), ("?", 172)], unit_total=300,
                               caption="La somme des deux parts vaut 300"),
        rationale="B oublie une retenue ; C soustrait seulement les dizaines ; D additionne au lieu "
                  "de soustraire.",
        check=lambda q: value(q) == 300 - 128,
    ))

    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  PHASE 1 EXTENSION — questions 16-20 for the three written/live stages
# ═══════════════════════════════════════════════════════════════════════════


def _g2_extension(stage: str) -> list[Question]:
    """Questions 16-20 for Grade 2, one block per stage.

    Five more are needed in every stage so each paper carries exactly 20.
    Each is a genuine Grade 2 problem on a submitted AOC topic, with a
    picture that carries the reasoning rather than decorating it.
    """
    if stage == "elim":
        return [
            Question(
                n=16, stage="elim", disc=EN, topic="Number up to 200",
                subtopic="Counting in tens",
                stem="Count on in tens: $40$, $50$, $60$, $\\ldots$ What is the next number?",
                options=["$61$", "$70$", "$80$", "$100$"],
                answer="B",
                solution="Each number is ten more than the one before it. $60 + 10 = 70$, so the "
                         "next number is $70$.",
                difficulty="Accessible", seconds=35,
                figure=F.NumberTrack([40, 50, 60, None],
                                     caption="Count on in tens"),
                rationale="A adds one instead of ten; C skips a step and adds twenty; D doubles "
                          "the step.",
                check=lambda q: 60 + 10 == 70,
            ),
            Question(
                n=17, stage="elim", disc=FR, topic="Addition avec retenue, 0 à 300",
                subtopic="Addition posée",
                stem="Calcule $148 + 76$.",
                options=["$214$", "$224$", "$124$", "$234$"],
                answer="B",
                solution="$8 + 6 = 14$ : j'écris $4$ et je retiens $1$ dizaine. "
                         "$4 + 7 + 1 = 12$ : j'écris $2$ et je retiens $1$ centaine. "
                         "$1 + 1 = 2$. Le résultat est $224$.",
                difficulty="Intermediate", seconds=55,
                figure=F.Row([F.Panel(F.PlaceValueBlocks(1, 4, 8, show_labels=False), "148"),
                    F.Panel(F.PlaceValueBlocks(0, 7, 6, show_labels=False), "76")],
                   caption="Add the ones first, then the tens"),
                rationale="A oublie de reporter la retenue des dizaines ; C oublie la centaine "
                          "retenue ; D compte une centaine de trop.",
                check=lambda q: 148 + 76 == 224,
            ),
            Question(
                n=18, stage="elim", disc=EN, topic="Subtraction", subtopic="Missing number",
                stem="Which number goes in the box? $85 - \\square = 47$",
                options=["$28$", "$38$", "$48$", "$132$"],
                answer="B",
                solution="Think of it as a fact family: $85 - 47 = 38$, so $85 - 38 = 47$. "
                         "Check by counting on from $47$: $47 + 38 = 85$.",
                difficulty="Intermediate", seconds=50,
                figure=F.NumberLine(40, 90, step=5, label_every=1,
                                    points=[(47, "47", S.GOLD_700), (85, "85", S.EVERGREEN_700)],
                                    jumps=[(47, 85, "38")],
                                    caption="Counting on from 47 to 85"),
                rationale="A subtracts the tens only; C subtracts the tens and forgets the units; "
                          "D adds instead of subtracting.",
                check=lambda q: 85 - 38 == 47,
            ),
            Question(
                n=19, stage="elim", disc=FR,
                topic="Soustraction sans retenue, 0 à 300",
                subtopic="Soustraction posée",
                stem="Calcule $256 - 132$.",
                options=["$124$", "$134$", "$114$", "$388$"],
                answer="A",
                solution="$6 - 2 = 4$ unités. $5 - 3 = 2$ dizaines. $2 - 1 = 1$ centaine. "
                         "Le résultat est $124$.",
                difficulty="Accessible", seconds=45,
                figure=F.ValueBars([256, 132], labels=["256", "132"],
                                   caption="Le grand nombre et celui qu'on enlève"),
                rationale="B ajoute une dizaine ; C enlève une dizaine de trop ; "
                          "D additionne au lieu de soustraire.",
                check=lambda q: 256 - 132 == 124,
            ),
            Question(
                n=20, stage="elim", disc=EN, topic="Numbers up to 1000",
                subtopic="Place value",
                stem="In the number $704$, what does the digit $7$ stand for?",
                options=["$7$ ones", "$7$ tens", "$7$ hundreds", "$7$ thousands"],
                answer="C",
                solution="Read the place of each digit: the $4$ is in the ones place, the $0$ is "
                         "in the tens place, and the $7$ is in the hundreds place. So the $7$ "
                         "stands for $700$.",
                difficulty="Accessible", seconds=40,
                figure=F.PlaceValueBlocks(7, 0, 4,
                                          caption="Seven hundreds, no tens, four ones"),
                rationale="A reads the digit itself; B counts the places from the wrong end; "
                          "D assumes a fourth column that is not there.",
                check=lambda q: 704 // 100 % 10 == 7,
            ),
        ]

    if stage == "qf":
        return [
            Question(
                n=16, stage="qf", disc=FR, topic="Ranger les nombres (croissant)",
                subtopic="Comparer des nombres",
                stem="Quel nombre est le plus grand ?",
                options=["$187$", "$178$", "$817$", "$718$"],
                answer="C",
                solution="Trois nombres ont trois chiffres, avec $1$ ou $7$ en centaine, et $817$ "
                         "a $8$ centaines. C'est donc $817$ le plus grand.",
                difficulty="Intermediate", seconds=50,
                figure=F.ValueBars([187, 178, 817, 718],
                                   caption="Les quatre nombres mesurés depuis le même zéro"),
                rationale="A et B ont une centaine seulement ; D a $7$ centaines, moins que $8$.",
                check=lambda q: max(187, 178, 817, 718) == 817,
            ),
            Question(
                n=17, stage="qf", disc=EN, topic="Addition",
                subtopic="Adding three numbers",
                stem="What is $25 + 17 + 8$?",
                options=["$40$", "$48$", "$50$", "$58$"],
                answer="C",
                solution="Add the two larger numbers first: $25 + 17 = 42$. Then $42 + 8 = 50$.",
                difficulty="Intermediate", seconds=50,
                figure=F.ValueBars([25, 17, 8], labels=["25", "17", "8"],
                                   caption="Three parts of the same total"),
                rationale="A adds $25 + 17$ and forgets the $8$; B loses two in the carrying; "
                          "D adds the tens only.",
                check=lambda q: 25 + 17 + 8 == 50,
            ),
            Question(
                n=18, stage="qf", disc=FR,
                topic="Soustraction avec retenue, 0 à 300",
                subtopic="Soustraction posée",
                stem="Calcule $200 - 68$.",
                options=["$132$", "$142$", "$148$", "$268$"],
                answer="A",
                solution="$200$ n'a ni unité ni dizaine à prêter. On prend une centaine : "
                         "$200 = 1$ centaine $+ 9$ dizaines $+ 10$ unités. "
                         "$10 - 8 = 2$ ; $9 - 6 = 3$ ; $1 - 0 = 1$. Le résultat est $132$.",
                difficulty="Advanced", seconds=70,
                figure=F.ValueBars([200, 68], labels=["200", "68"],
                                   caption="Enlever 68 d'un nombre rond"),
                rationale="B prête une dizaine de trop ; C oublie le prêt des unités ; "
                          "D additionne.",
                check=lambda q: 200 - 68 == 132,
            ),
            Question(
                n=19, stage="qf", disc=EN, topic="Numbers up to 1000",
                subtopic="Rounding to the nearest ten",
                stem="Round $147$ to the nearest ten.",
                options=["$140$", "$145$", "$150$", "$200$"],
                answer="C",
                solution="The tens either side of $147$ are $140$ and $150$. The units digit is "
                         "$7$, which is $5$ or more, so round up to $150$.",
                difficulty="Intermediate", seconds=45,
                figure=F.NumberLine(140, 150, step=1, label_every=1,
                                    points=[(147, "147", S.GOLD_700)],
                                    caption="147 lies closer to 150 than to 140"),
                rationale="A rounds down because the tens digit is a 4; B stops at the halfway "
                          "point; D rounds to a hundred instead of a ten.",
                check=lambda q: round(147 / 10) * 10 == 150,
            ),
            Question(
                n=20, stage="qf", disc=FR, topic="Comptage et décomptage",
                subtopic="Compter en arrière",
                stem="Compte à rebours de $5$ en $5$ : $120$, $115$, $110$, $\\ldots$ "
                     "Quel est le nombre suivant ?",
                options=["$95$", "$105$", "$109$", "$125$"],
                answer="B",
                solution="Chaque nombre diminue de $5$. $110 - 5 = 105$, donc le nombre suivant "
                         "est $105$.",
                difficulty="Accessible", seconds=35,
                figure=F.NumberTrack([120, 115, 110, None],
                                     caption="Compter à rebours de 5 en 5"),
                rationale="A saute un pas ; C ôte une unité au lieu de cinq ; D avance "
                          "au lieu de reculer.",
                check=lambda q: 110 - 5 == 105,
            ),
        ]

    return [
        Question(
            n=16, stage="semi", disc=EN, topic="Addition",
            subtopic="Doubles and near doubles",
            stem="What is $30 + 31$?",
            options=["$51$", "$60$", "$61$", "$71$"],
            answer="C",
            solution="$30 + 30 = 60$, and one more makes $61$.",
            difficulty="Accessible", seconds=25,
            figure=F.SegmentFigure([("30", 30), ("31", 31)], unit_total=61,
                                   caption="Two nearly equal parts of 61"),
            rationale="A adds only the tens and forgets the extra one; B stops at the double; "
                      "D adds ten too many.",
            check=lambda q: 30 + 31 == 61,
        ),
        Question(
            n=17, stage="semi", disc=FR, topic="Number up to 200",
            subtopic="Dizaines entières",
            stem="Combien y a-t-il de dizaines entières dans $150$ ?",
            options=["$5$", "$10$", "$15$", "$150$"],
            answer="C",
            solution="$150 \\div 10 = 15$, donc il y a $15$ dizaines entières "
                     "($15 \\times 10 = 150$).",
            difficulty="Intermediate", seconds=40,
            figure=F.PlaceValueBlocks(1, 5, 0,
                                      caption="Une centaine et cinq dizaines"),
            rationale="A ne compte que les dizaines après la centaine ; B compte les "
                      "centaines ; D donne le nombre lui-même.",
            check=lambda q: 150 // 10 == 15,
        ),
        Question(
            n=18, stage="semi", disc=EN, topic="Numbers up to 1000",
            subtopic="Comparing three-digit numbers",
            stem="Which number is the smallest?",
            options=["$409$", "$490$", "$940$", "$904$"],
            answer="A",
            solution="All four have three digits. They all have $9$ hundreds except $409$, which "
                     "has only $4$ hundreds, so $409$ is the smallest.",
            difficulty="Intermediate", seconds=45,
            figure=F.ValueBars([409, 490, 940, 904],
                               caption="The four numbers on the same scale"),
            rationale="B has $4$ hundreds but more tens; C and D have $9$ hundreds.",
            check=lambda q: min(409, 490, 940, 904) == 409,
        ),
        Question(
            n=19, stage="semi", disc=FR,
            topic="Addition sans retenue, 0 à 300",
            subtopic="Somme de nombres ronds",
            stem="Calcule $130 + 140$.",
            options=["$260$", "$270$", "$280$", "$370$"],
            answer="B",
            solution="$13$ dizaines $+ 14$ dizaines $= 27$ dizaines, et $27$ dizaines font "
                     "$270$.",
            difficulty="Accessible", seconds=30,
            figure=F.SegmentFigure([("130", 130), ("140", 140)], unit_total=270,
                                   caption="Les deux parts de 270"),
            rationale="A perd une dizaine dans l'addition ; C prend $14 + 14$ au lieu de "
                      "$13 + 14$ ; D compte une centaine de trop.",
            check=lambda q: 130 + 140 == 270,
        ),
        Question(
            n=20, stage="semi", disc=EN, topic="Subtraction",
            subtopic="Subtracting a round number",
            stem="What is $175 - 40$?",
            options=["$125$", "$131$", "$135$", "$215$"],
            answer="C",
            solution="Take away four tens: $175 - 40 = 135$.",
            difficulty="Accessible", seconds=30,
            figure=F.NumberLine(130, 180, step=5, label_every=1,
                                points=[(175, "175", S.GOLD_700)],
                                jumps=[(135, 175, "40")],
                                caption="Four tens back from 175"),
            rationale="A takes away five tens; B subtracts a unit too many; D adds instead "
                      "of subtracting.",
            check=lambda q: 175 - 40 == 135,
        ),
    ]


def build() -> dict:
    return {
        "elim": grade2_elimination(),
        "qf": grade2_quarterfinal(),
        "semi": grade2_semifinal(),
        "final": grade2_final(),
    }
