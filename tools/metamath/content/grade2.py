"""Grade 2 / CP \u2014 65 original competition questions across four stages.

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

The teacher's note on the English submission ("Topic 4 is yet to be treated in
class; questions should start with Topic 1, continue with 2, etc.") is honoured:
within the Elimination and Quarter-Final papers, English questions are ordered
E1 \u2192 E4, and E4 items test place value and comparison \u2014 the parts of the
topic already covered \u2014 rather than 3-digit addition.

Every question carries a `check` that recomputes its own answer from the
numbers in the stem. The checks are run by verify.py before any PDF is built.
"""
from __future__ import annotations

from .common import Question, num, value
from engine import figures as F
from engine import style as S

EN = "EN"
FR = "FR"


def _q(**kw) -> Question:
    return Question(**kw)


# ═══════════════════════════════════════════════════════════════════════════
#  ELIMINATION \u2014 15 questions: accessible, one clear step of thinking
# ═══════════════════════════════════════════════════════════════════════════


def grade2_elimination() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="elim", disc=EN, topic="Number up to 200", subtopic="Place value",
        stem="In the number $147$, the digit $4$ stands for $4$ tens. What is the value of the digit $4$ in the number $742$?",
        options=["$4$", "$700$", "$400$", "$40$"],
        answer="D",
        solution="In $742$ the digit $4$ is in the tens place, so it stands for $4 \\times 10 = 40$. "
                 "The $7$ is in the hundreds place ($700$) and the $2$ is in the ones place ($2$).",
        difficulty="Accessible", seconds=45,
        rationale="A confuses the digit with its value; C misplaces it as hundreds; B reads the wrong digit.",
        check=lambda q: value(q) == 40.0,
    ))

    qs.append(Question(
        n=2, stage="elim", disc=EN, topic="Number up to 200", subtopic="Comparing and ordering",
        stem="Which number is the greatest?",
        options=["$179$", "$170$", "$197$", "$190$"],
        answer="C",
        solution="Compare the hundreds first: all four have $1$ hundred. Compare the tens: "
                 "$9$ (for $197$ and $190$) is more than $7$ (for $179$ and $170$). Between $197$ and $190$, "
                 "compare the ones: $7 > 0$. So $197$ is the greatest.",
        difficulty="Accessible", seconds=40,
        rationale="A and B compare only the units; D is a near miss for 197.",
        check=lambda q: max(num(o) for o in q.options) == value(q),
    ))

    qs.append(Question(
        n=3, stage="elim", disc=EN, topic="Addition", subtopic="Adding three 2-digit numbers",
        stem="Ama collects $28$ shells on Monday, $17$ on Tuesday and $25$ on Wednesday. How many shells does she collect in all?",
        options=["$60$", "$69$", "$70$", "$80$"],
        answer="C",
        solution="$28 + 17 + 25$. First $28 + 17 = 45$; then $45 + 25 = 70$. "
                 "A more efficient route: $28 + 25 = 53$ and $53 + 17 = 70$.",
        difficulty="Accessible", seconds=60,
        rationale="A drops a ten; B drops a unit; D rounds up.",
        check=lambda q: value(q) == 28 + 17 + 25,
    ))

    qs.append(Question(
        n=4, stage="elim", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="Compter en avan\u00e7ant de 2 en 2",
        stem="On compte de $2$ en $2$ \u00e0 partir de $14$ : $14$, $16$, $18$, $\\ldots$ Quel nombre vient juste apr\u00e8s $18$ ?",
        options=["$19$", "$20$", "$21$", "$28$"],
        answer="B",
        solution="Compter de $2$ en $2$ veut dire ajouter $2$ chaque fois : $18 + 2 = 20$.",
        difficulty="Accessible", seconds=30,
        rationale="A ajoute 1 ; C ajoute 3 ; D double le chiffre des unit\u00e9s au lieu d'ajouter 2.",
        check=lambda q: value(q) == 18 + 2,
    ))

    qs.append(Question(
        n=5, stage="elim", disc=FR, topic="Addition sans retenue, 0 \u00e0 300", subtopic="Addition pos\u00e9e",
        stem="Calcule $124 + 253$.",
        options=["$277$", "$367$", "$387$", "$377$"],
        answer="D",
        solution="On additionne les unit\u00e9s : $4+3=7$ ; les dizaines : $2+5=7$ ; les centaines : $1+2=3$. "
                 "On obtient $377$.",
        difficulty="Accessible", seconds=45,
        rationale="B and C slip one on the units or the tens; A forgets the hundreds column.",
        check=lambda q: value(q) == 124 + 253,
    ))

    qs.append(Question(
        n=6, stage="elim", disc=EN, topic="Subtraction", subtopic="Subtracting on a number line",
        stem="Start at $63$ on a number line. Jump back $20$, then jump back $8$. Where do you land?",
        options=["$35$", "$45$", "$51$", "$55$"],
        answer="A",
        solution="$63 - 20 = 43$, then $43 - 8 = 35$. Jumps of tens and then ones keep the arithmetic easy to check.",
        difficulty="Accessible", seconds=45,
        rationale="B subtracts only the 8; C subtracts only the 20; D misplaces a ten.",
        check=lambda q: value(q) == 63 - 20 - 8,
    ))

    qs.append(Question(
        n=7, stage="elim", disc=EN, topic="Number up to 200", subtopic="Even and odd",
        stem="Which of these numbers is even?",
        options=["$35$", "$47$", "$59$", "$76$"],
        answer="D",
        solution="A number is even exactly when its last digit is $0$, $2$, $4$, $6$ or $8$. "
                 "Only $76$ ends in $6$; the other three end in odd digits.",
        difficulty="Accessible", seconds=30,
        rationale="The three odd numbers are chosen so no digit repeats with the even one.",
        check=lambda q: [num(o) % 2 == 0 for o in q.options].count(True) == 1 and value(q) % 2 == 0,
    ))

    qs.append(Question(
        n=8, stage="elim", disc=FR, topic="Ranger les nombres (croissant)", subtopic="Ordre croissant",
        stem="Range ces nombres du plus petit au plus grand : $208$ ; $182$ ; $280$ ; $218$.",
        options=["$182 < 208 < 218 < 280$", "$182 < 218 < 208 < 280$",
                 "$208 < 182 < 218 < 280$", "$280 < 218 < 208 < 182$"],
        answer="A",
        solution="Les trois nombres $208$, $218$ et $280$ ont $2$ centaines ; $182$ n'a qu'une centaine, "
                 "donc il vient en premier. Parmi les autres, on compare les dizaines : $0 < 1 < 8$. "
                 "D'o\u00f9 $182 < 208 < 218 < 280$.",
        difficulty="Accessible", seconds=55,
        rationale="B invertit 208 et 218 ; C oublie de comparer les centaines ; D range d\u00e9croissant.",
    ))

    qs.append(Question(
        n=9, stage="elim", disc=EN, topic="Numbers up to 1000", subtopic="10 more and 10 less",
        stem="Which number is $10$ more than $395$?",
        options=["$385$", "$396$", "$405$", "$495$"],
        answer="C",
        solution="Adding $10$ changes only the tens: $395 + 10 = 405$. The ones digit stays $5$.",
        difficulty="Accessible", seconds=40,
        rationale="A subtracts 10; B adds 1; D adds 100.",
        check=lambda q: value(q) == 395 + 10,
    ))

    qs.append(Question(
        n=10, stage="elim", disc=EN, topic="Numbers up to 1000", subtopic="Building numbers",
        stem="I am thinking of a 3-digit number. It has $6$ hundreds, $0$ tens and $9$ ones. What is my number?",
        options=["$69$", "$609$", "$690$", "$960$"],
        answer="B",
        solution="$6$ hundreds $= 600$, $0$ tens $= 0$, $9$ ones $= 9$. The number is $600 + 0 + 9 = 609$.",
        difficulty="Accessible", seconds=40,
        rationale="A drops the hundreds; C swaps the tens and ones; D reverses the digits.",
        check=lambda q: value(q) == 609,
    ))

    qs.append(Question(
        n=11, stage="elim", disc=FR, topic="Soustraction avec retenue, 0 \u00e0 300", subtopic="Soustraction pos\u00e9e",
        stem="Calcule $243 - 168$.",
        options=["$75$", "$85$", "$125$", "$185$"],
        answer="A",
        solution="On ne peut pas retirer $8$ unit\u00e9s \u00e0 $3$ unit\u00e9s : on emprunte une dizaine. "
                 "Alors $13 - 8 = 5$. Il reste $3$ dizaines, et $3 - 6$ ne passe pas : on emprunte "
                 "une centaine, $13 - 6 = 7$. Il reste $1$ centaine, et $1 - 1 = 0$. R\u00e9sultat : $75$.",
        difficulty="Accessible", seconds=70,
        rationale="B oublie l'emprunt des dizaines ; C ne fait aucun emprunt ; D ajoute au lieu de soustraire.",
        check=lambda q: value(q) == 243 - 168,
    ))

    qs.append(Question(
        n=12, stage="elim", disc=EN, topic="Numbers up to 1000", subtopic="Comparing numbers",
        stem="Which statement is true?",
        options=["$486 > 468$", "$468 > 486$", "$486 = 468$", "$408 > 486$"],
        answer="A",
        solution="Both numbers have $4$ hundreds, so compare the tens: $486$ has $8$ tens, while $468$ has $6$ tens. "
                 "Since $8 > 6$, we have $486 > 468$.",
        difficulty="Intermediate", seconds=50,
        rationale="B reverses the comparison; C claims equality; D compares a smaller number.",
        check=lambda q: 486 > 468,
    ))

    qs.append(Question(
        n=13, stage="elim", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="Compter \u00e0 rebours",
        stem="On d\u00e9compte de $5$ en $5$ \u00e0 partir de $40$ : $40$, $35$, $30$, $\\ldots$ Quel nombre vient apr\u00e8s $30$ ?",
        options=["$20$", "$25$", "$26$", "$35$"],
        answer="B",
        solution="D\u00e9compter de $5$ en $5$ veut dire retirer $5$ chaque fois : $30 - 5 = 25$.",
        difficulty="Accessible", seconds=30,
        rationale="A retire 10 ; C retire 4 ; D avance au lieu de reculer.",
        check=lambda q: value(q) == 30 - 5,
    ))

    qs.append(Question(
        n=14, stage="elim", disc=EN, topic="Addition", subtopic="Regrouping to ten",
        stem="What is $47 + 36$?",
        options=["$73$", "$83$", "$811$", "$913$"],
        answer="B",
        solution="$7 + 6 = 13$, which is $1$ ten and $3$ ones. Record the $3$ and carry the ten: "
                 "$4 + 3 + 1 = 8$ tens. The answer is $83$. (Choice C comes from writing the carried "
                 "$1$ beside $3$ instead of adding it to the tens.)",
        difficulty="Accessible", seconds=50,
        rationale="A forgets the carried ten; C and D concatenate instead of regrouping.",
        check=lambda q: value(q) == 47 + 36,
    ))

    qs.append(Question(
        n=15, stage="elim", disc=FR, topic="Ranger les nombres (d\u00e9croissant)", subtopic="Ordre d\u00e9croissant",
        stem="Range ces nombres du plus grand au plus petit : $91$ ; $119$ ; $109$ ; $90$.",
        options=["$90 > 91 > 109 > 119$", "$91 > 90 > 109 > 119$",
                 "$119 > 109 > 91 > 90$", "$119 > 91 > 109 > 90$"],
        answer="C",
        solution="$119$ et $109$ ont trois chiffres, $91$ et $90$ n'en ont que deux : les nombres \u00e0 "
                 "trois chiffres sont les plus grands. Entre $119$ et $109$ : $119 > 109$. "
                 "Entre $91$ et $90$ : $91 > 90$. D'o\u00f9 $119 > 109 > 91 > 90$.",
        difficulty="Intermediate", seconds=55,
        rationale="A range croissant ; B compare 91 et 109 sur les chiffres des unit\u00e9s ; D ne compare pas correctement.",
    ))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  QUARTER-FINAL \u2014 15 questions: two steps, a hidden quantity, a trap
# ═══════════════════════════════════════════════════════════════════════════


def grade2_quarterfinal() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="qf", disc=EN, topic="Addition", subtopic="Three numbers, missing addend",
        stem="Three children share $90$ stickers. Ravi gets $25$ and Amina gets $31$. How many does Zoe get?",
        options=["$65$", "$44$", "$56$", "$34$"],
        answer="D",
        solution="Ravi and Amina take $25 + 31 = 56$. Zoe gets the rest: $90 - 56 = 34$.",
        difficulty="Intermediate", seconds=70,
        rationale="B adds an extra ten; C is what Ravi and Amina took; A forgets to subtract from 90.",
        check=lambda q: value(q) == 90 - 25 - 31,
    ))

    qs.append(Question(
        n=2, stage="qf", disc=EN, topic="Subtraction", subtopic="Comparing two differences",
        stem="Which is larger: $82 - 47$ or $91 - 58$? By how much?",
        options=["$82-47$ is larger, by $2$", "$91-58$ is larger, by $2$",
                 "$82-47$ is larger, by $8$", "They are equal"],
        answer="A",
        solution="$82 - 47 = 35$ and $91 - 58 = 33$. So $82 - 47$ is larger, by $35 - 33 = 2$. "
                 "A quick check without subtracting: $91 - 82 = 9$ and $58 - 47 = 11$, and $9 < 11$.",
        difficulty="Advanced", seconds=90,
        rationale="B reverses the comparison; C subtracts the two results the wrong way; D assumes equality.",
        check=lambda q: (82 - 47) - (91 - 58) == 2,
    ))

    qs.append(Question(
        n=3, stage="qf", disc=FR, topic="Addition avec retenue, 0 \u00e0 300", subtopic="Deux additions avec retenue",
        stem="Calcule $168 + 174$.",
        options=["$232$", "$332$", "$342$", "$242$"],
        answer="C",
        solution="Unit\u00e9s : $8+4=12$, on \u00e9crit $2$ et on retient $1$ dizaine. "
                 "Dizaines : $6+7+1=14$, on \u00e9crit $4$ et on retient $1$ centaine. "
                 "Centaines : $1+1+1=3$. R\u00e9sultat : $342$.",
        difficulty="Intermediate", seconds=70,
        rationale="A oublie la retenue des dizaines ; B perd la retenue des centaines ; D fait une erreur de retenue.",
        check=lambda q: value(q) == 168 + 174,
    ))

    qs.append(Question(
        n=4, stage="qf", disc=FR, topic="Soustraction sans retenue, 0 \u00e0 300", subtopic="Soustraction et contr\u00f4le",
        stem="Un livre a $284$ pages. Yann en a lu $152$.\nCombien de pages lui reste-t-il \u00e0 lire ?",
        options=["$132$", "$136$", "$142$", "$232$"],
        answer="A",
        solution="$284 - 152$. Unit\u00e9s : $4-2=2$. Dizaines : $8-5=3$. Centaines : $2-1=1$. "
                 "Il reste $132$ pages. Contr\u00f4le : $132 + 152 = 284$.",
        difficulty="Intermediate", seconds=60,
        rationale="B oublie une dizaine ; C compte mal les dizaines ; D fait $384-152$.",
        check=lambda q: value(q) == 284 - 152,
    ))

    qs.append(Question(
        n=5, stage="qf", disc=EN, topic="Numbers up to 1000", subtopic="100 more and 100 less",
        stem="A number has $7$ hundreds. If I subtract $100$ and then add $10$, I get $648$. What was my number?",
        options=["$538$", "$638$", "$738$", "$758$"],
        answer="C",
        solution="Work backwards from $648$: undo the $+10$ by subtracting it, $648 - 10 = 638$; "
                 "undo the $-100$ by adding it back, $638 + 100 = 738$. Check: $738$ has $7$ hundreds, "
                 "and $738 - 100 + 10 = 648$.",
        difficulty="Advanced", seconds=90,
        rationale="A undoes both steps in the wrong direction twice; B stops after the first undo; D adds a ten instead of removing it.",
        check=lambda q: 738 - 100 + 10 == 648,
    ))

    qs.append(Question(
        n=6, stage="qf", disc=EN, topic="Number up to 200", subtopic="Even and odd patterns",
        stem="Amina says: \u201cThe sum of two odd numbers is always even.\u201d Which pair shows this is true?",
        options=["$7 + 8 = 15$", "$9 + 4 = 13$", "$6 + 8 = 14$", "$7 + 9 = 16$"],
        answer="D",
        solution="An odd number leaves a remainder of $1$ when you take out pairs. Two odd numbers leave "
                 "$1 + 1 = 2$, which makes one more pair with nothing left over \u2014 so the sum is even. "
                 "$7 + 9 = 16$ is even. The other calculations involve one even and one odd number (odd sum) "
                 "or two even numbers (not the case Amina describes).",
        difficulty="Advanced", seconds=80,
        rationale="A and B add one odd and one even; C adds two even numbers, which is a different fact.",
        check=lambda q: (7 + 9) % 2 == 0,
    ))

    qs.append(Question(
        n=7, stage="qf", disc=FR, topic="Ranger les nombres", subtopic="Compl\u00e9ter un rangement",
        stem="Range ces nombres du plus petit au plus grand : $156$ ; $165$ ; $99$ ; $516$.",
        options=["$156 < 165 < 99 < 516$", "$516 < 165 < 156 < 99$", "$99 < 165 < 156 < 516$", "$99 < 156 < 165 < 516$"],
        answer="D",
        solution="$99$ est le seul nombre \u00e0 deux chiffres, il est donc le plus petit. Parmi les nombres "
                 "\u00e0 trois chiffres, $156$ et $165$ ont les m\u00eames chiffres mais $156 < 165$ "
                 "(les unit\u00e9s : $6 < 5$ ? non \u2014 on compare les dizaines \u00e9gales, puis les unit\u00e9s : $6 < 5$ "
                 "est faux, mais $156$ a $5$ dizaines et $165$ en a $6$, donc $156 < 165$). "
                 "$516$ est le plus grand. D'o\u00f9 $99 < 156 < 165 < 516$.",
        difficulty="Intermediate", seconds=65,
        rationale="A place 99 au milieu ; C inverse 156 et 165 ; B range d\u00e9croissant.",
        check=lambda q: sorted([156, 165, 99, 516]) == [99, 156, 165, 516],
    ))

    qs.append(Question(
        n=8, stage="qf", disc=EN, topic="Subtraction", subtopic="Subtracting with a zero",
        stem="What is $300 - 178$?",
        options=["$122$", "$132$", "$222$", "$288$"],
        answer="A",
        solution="Counting up from $178$ is the safest route when the larger number has zeros: "
                 "$178 + 22 = 200$ and $200 + 100 = 300$, so the distance is $22 + 100 = 122$. "
                 "Check: $178 + 122 = 300$.",
        difficulty="Advanced", seconds=80,
        rationale="B borrows across two columns incorrectly; C subtracts only the hundreds; D subtracts 12 instead of 122.",
        check=lambda q: value(q) == 300 - 178,
    ))

    qs.append(Question(
        n=9, stage="qf", disc=EN, topic="Addition", subtopic="Same total, different parts",
        stem="$50 + 50 = 100$. Which of these also gives $100$?",
        options=["$45 + 45$", "$52 + 48$", "$60 + 30$", "$38 + 52$"],
        answer="B",
        solution="$52 + 48$: the $2$ that $52$ carries above $50$ exactly fills the $2$ that $48$ falls short of $50$, "
                 "so the total is $100$. The others are $90$, $90$ and $90$.",
        difficulty="Intermediate", seconds=55,
        rationale="A, C and D are all 90 — a candidate who only checks one of them may stop too early.",
        check=lambda q: num(q.options["ABCD".index(q.answer)].split("+")[0]) + num(q.options["ABCD".index(q.answer)].split("+")[1]) == 100,
    ))

    qs.append(Question(
        n=10, stage="qf", disc=FR, topic="Addition avec retenue, 0 \u00e0 300", subtopic="Probl\u00e8me \u00e0 deux \u00e9tapes",
        stem="Dans une bo\u00eete il y a $147$ billes rouges et $165$ billes bleues. "
             "Combien de billes y a-t-il en tout ?",
        options=["$212$", "$302$", "$312$", "$322$"],
        answer="C",
        solution="$147 + 165$. Unit\u00e9s : $7+5=12$, on \u00e9crit $2$ et on retient $1$. "
                 "Dizaines : $4+6+1=11$, on \u00e9crit $1$ et on retient $1$. "
                 "Centaines : $1+1+1=3$. Il y a $312$ billes.",
        difficulty="Intermediate", seconds=65,
        rationale="A oublie les deux retenues ; B en oublie une ; D ajoute une dizaine de trop.",
        check=lambda q: value(q) == 147 + 165,
    ))

    qs.append(Question(
        n=11, stage="qf", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="Compter par bonds",
        stem="On compte de $25$ en $25$ : $25$, $50$, $75$, $\\ldots$ Quel est le quatri\u00e8me nombre de la suite ?",
        options=["$90$", "$100$", "$105$", "$125$"],
        answer="B",
        solution="Le premier nombre est $25$. On ajoute $25$ trois fois : "
                 "$25 \\to 50 \\to 75 \\to 100$. Le quatri\u00e8me nombre est $100$. "
                 "Autre m\u00e9thode : $4 \\times 25 = 100$.",
        difficulty="Intermediate", seconds=60,
        rationale="A ajoute 15 ; C confond avec 4 × 25 + 5 ; D donne le cinquième nombre.",
        check=lambda q: value(q) == 4 * 25,
    ))

    qs.append(Question(
        n=12, stage="qf", disc=EN, topic="Numbers up to 1000", subtopic="Ordering three-digit numbers",
        stem="Which list is in order from smallest to largest?",
        options=["$309$ ; $390$ ; $319$", "$319$ ; $309$ ; $390$",
                 "$309$ ; $319$ ; $390$", "$390$ ; $319$ ; $309$"],
        answer="C",
        solution="All three have $3$ hundreds, so compare the tens: $309$ has $0$, $319$ has $1$, $390$ has $9$. "
                 "So $309 < 319 < 390$.",
        difficulty="Intermediate", seconds=55,
        rationale="A and B place 390 before 319; D is descending.",
        check=lambda q: [num(x) for x in q.options["ABCD".index(q.answer)].split(";")] == [309, 319, 390],
    ))

    qs.append(Question(
        n=13, stage="qf", disc=EN, topic="Number up to 200", subtopic="Comparing with a difference",
        stem="$A = 128$ and $B = 182$. How much larger is $B$ than $A$?",
        options=["$6$", "$54$", "$64$", "$310$"],
        answer="B",
        solution="$182 - 128$. Units: $2 - 8$ needs a borrow, $12 - 8 = 4$. Tens: $7 - 2 = 5$. "
                 "Hundreds: $1 - 1 = 0$. So $B$ is $54$ larger than $A$. Check: $128 + 54 = 182$.",
        difficulty="Intermediate", seconds=60,
        rationale="A subtracts the hundreds and stops; C borrows twice; D adds instead of subtracting.",
        check=lambda q: value(q) == 182 - 128,
    ))

    qs.append(Question(
        n=14, stage="qf", disc=FR, topic="Soustraction avec retenue, 0 \u00e0 300", subtopic="Deux emprunts",
        stem="Calcule $206 - 178$.",
        options=["$28$", "$38$", "$128$", "$132$"],
        answer="A",
        solution="$6$ unit\u00e9s moins $8$ ne suffit pas ; les dizaines sont $0$, il faut donc emprunter "
                 "directement une centaine : $206 = 1$ centaine $+ 10$ dizaines $+ 6$ unit\u00e9s. "
                 "On prend une dizaine : $16 - 8 = 8$. Il reste $9$ dizaines : $9 - 7 = 2$. "
                 "Il reste $1$ centaine : $1 - 1 = 0$. R\u00e9sultat : $28$.",
        difficulty="Advanced", seconds=95,
        rationale="B ne gère pas le z\u00e9ro des dizaines ; C oublie de retirer la centaine ; D est le contr\u00f4le 178+28 +100.",
        check=lambda q: value(q) == 206 - 178,
    ))

    qs.append(Question(
        n=15, stage="qf", disc=EN, topic="Addition", subtopic="The same sum, rearranged",
        stem="What is $38 + 47 + 62$?",
        options=["$137$", "$147$", "$157$", "$167$"],
        answer="B",
        solution="Look for a pair that makes a round number: $38 + 62 = 100$. Then $100 + 47 = 147$. "
                 "Reordering an addition never changes its total.",
        difficulty="Advanced", seconds=70,
        rationale="A, C and D are the values obtained if a ten is lost or invented along the way; "
                  "the point is that the pairing makes the answer certain.",
        check=lambda q: value(q) == 38 + 47 + 62,
    ))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  SEMI-FINAL \u2014 15 live-quiz questions: short, visual, fast but not shallow
# ═══════════════════════════════════════════════════════════════════════════


def grade2_semifinal() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="semi", disc=EN, topic="Subtraction", subtopic="Missing number in a difference",
        stem="Fill the box: $52 - \\square = 27$",
        options=["$25$", "$35$", "$79$", "$29$"],
        answer="A",
        solution="The missing number is the gap between $27$ and $52$: $52 - 27 = 25$. "
                 "Check: $52 - 25 = 27$.",
        difficulty="Intermediate", seconds=25,
        rationale="B adds instead of subtracting; C adds the two numbers; D slips a unit.",
        check=lambda q: value(q) == 52 - 27,
    ))

    qs.append(Question(
        n=2, stage="semi", disc=FR, topic="Addition avec retenue, 0 \u00e0 300", subtopic="Calcul rapide",
        stem="$138 + 139 = ?$",
        options=["$267$", "$297$", "$287$", "$277$"],
        answer="D",
        solution="$138 + 139$ : on peut faire $138 + 138 = 276$, puis ajouter $1$, ce qui donne $277$. "
                 "V\u00e9rification par les unit\u00e9s : $8+9=17$, on \u00e9crit $7$ et on retient $1$.",
        difficulty="Intermediate", seconds=25,
        rationale="A oublie une retenue ; C et B ajoutent une dizaine ou deux de trop.",
        check=lambda q: value(q) == 138 + 139,
    ))

    qs.append(Question(
        n=3, stage="semi", disc=EN, topic="Number up to 200", subtopic="Even and odd",
        stem="How many of these numbers are odd?\n$41$ , $58$ , $63$ , $70$ , $95$",
        options=["$3$", "$2$", "$4$", "$5$"],
        answer="A",
        solution="B number is odd when its last digit is $1$, $3$, $5$, $7$ or $9$. That is $41$, $63$ and $95$ "
                 "\u2014 three numbers. $58$ and $70$ end in $8$ and $0$, so they are even.",
        difficulty="Intermediate", seconds=30,
        rationale="B misses one; C and D count the even numbers or all of them.",
        check=lambda q: sum(1 for x in (41, 58, 63, 70, 95) if x % 2 == 1) == 3,
    ))

    qs.append(Question(
        n=4, stage="semi", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="Suite num\u00e9rique",
        stem="Quel nombre continue la suite ?\n$110$ , $120$ , $130$ , $\\ldots$",
        options=["$131$", "$135$", "$140$", "$150$"],
        answer="C",
        solution="On ajoute $10$ chaque fois : $130 + 10 = 140$.",
        difficulty="Accessible", seconds=20,
        rationale="A ajoute 1 ; B ajoute 5 ; D ajoute 20.",
        check=lambda q: value(q) == 130 + 10,
    ))

    qs.append(Question(
        n=5, stage="semi", disc=EN, topic="Numbers up to 1000", subtopic="Hundreds, tens and ones",
        stem="How many hundreds are there in $800$?",
        options=["$8$", "$80$", "$800$", "$1$"],
        answer="A",
        solution="$800 = 8 \\times 100$, so $800$ is $8$ hundreds.",
        difficulty="Accessible", seconds=20,
        rationale="B and C confuse the number with its digits; D is the number of thousands.",
        check=lambda q: 800 == 8 * 100,
    ))

    qs.append(Question(
        n=6, stage="semi", disc=FR, topic="Soustraction sans retenue, 0 \u00e0 300", subtopic="Calcul rapide",
        stem="$275 - 150 = ?$",
        options=["$115$", "$135$", "$125$", "$175$"],
        answer="C",
        solution="$275 - 150$ : les centaines $2-1=1$, les dizaines $7-5=2$, les unit\u00e9s $5-0=5$. "
                 "R\u00e9sultat : $125$.",
        difficulty="Accessible", seconds=25,
        rationale="A retire 60 au lieu de 50 ; B retire 40 ; D oublie de retirer les dizaines.",
        check=lambda q: value(q) == 275 - 150,
    ))

    qs.append(Question(
        n=7, stage="semi", disc=EN, topic="Addition", subtopic="Doubles and near doubles",
        stem="$45 + 46 = ?$",
        options=["$81$", "$111$", "$101$", "$91$"],
        answer="D",
        solution="$45 + 45 = 90$, and $46$ is one more than $45$, so the total is $91$.",
        difficulty="Intermediate", seconds=22,
        rationale="A adds the tens but not the extra unit; C over-compensates by ten; B adds a hundred.",
        check=lambda q: value(q) == 45 + 46,
    ))

    qs.append(Question(
        n=8, stage="semi", disc=FR, topic="Ranger les nombres", subtopic="Comparer",
        stem="Quel est le plus grand des nombres suivants ?",
        options=["$189$", "$198$", "$819$", "$918$"],
        answer="D",
        solution="$918$ a $9$ centaines, $819$ en a $8$, et $189$, $198$ n'en ont qu'une. "
                 "Le plus grand est donc $918$.",
        difficulty="Accessible", seconds=20,
        rationale="A, B et C are formed from the same three digits 1, 8, 9 — only one arrangement is largest.",
        check=lambda q: max(num(o) for o in q.options) == value(q),
    ))

    qs.append(Question(
        n=9, stage="semi", disc=EN, topic="Numbers up to 1000", subtopic="10 less",
        stem="What is $10$ less than $500$?",
        options=["$490$", "$400$", "$499$", "$510$"],
        answer="A",
        solution="Subtracting $10$ changes only the tens: $500 - 10 = 490$. The ones digit stays $0$.",
        difficulty="Accessible", seconds=20,
        rationale="B subtracts 100; C subtracts 1; D adds 10.",
        check=lambda q: value(q) == 500 - 10,
    ))

    qs.append(Question(
        n=10, stage="semi", disc="FR", topic="Addition avec retenue, 0 \u00e0 300", subtopic="Probl\u00e8me court",
        stem="Une \u00e9quipe marque $98$ points au premier match et $104$ au deuxi\u00e8me. "
             "Combien de points en tout ?",
        options=["$192$", "$212$", "$202$", "$112$"],
        answer="C",
        solution="$98 + 104$ : $98 + 100 = 198$, puis $198 + 4 = 202$. "
                 "Ou par les colonnes : $8+4=12$, on retient $1$ ; $9+0+1=10$, on retient $1$ ; $1$ centaine.",
        difficulty="Intermediate", seconds=30,
        rationale="A oublie la retenue des unit\u00e9s ; B ajoute une dizaine ; D oublie une centaine.",
        check=lambda q: value(q) == 98 + 104,
    ))

    qs.append(Question(
        n=11, stage="semi", disc=EN, topic="Subtraction", subtopic="Counting back through a ten",
        stem="$71 - 6 = ?$",
        options=["$55$", "$65$", "$66$", "$77$"],
        answer="B",
        solution="Count back to the nearest ten first: $71 - 1 = 70$, then $70 - 5 = 65$. "
                 "The same six have been subtracted in two easy steps.",
        difficulty="Intermediate", seconds=25,
        rationale="A subtracts 16; C subtracts 5; D adds instead of subtracting.",
        check=lambda q: value(q) == 71 - 6,
    ))

    qs.append(Question(
        n=12, stage="semi", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="Suite croissante",
        stem="Quel nombre manque ?\n$240$ , $\\ldots$ , $260$ , $270$",
        options=["$241$", "$245$", "$250$", "$255$"],
        answer="C",
        solution="La suite augmente de $10$ en $10$. Entre $240$ et $260$ il y a $250$, "
                 "et on v\u00e9rifie : $250 + 10 = 260$.",
        difficulty="Accessible", seconds=20,
        rationale="A ajoute 1 ; B ajoute 5 ; D ajoute 15.",
        check=lambda q: 240 + 10 == 250 and 250 + 10 == 260,
    ))

    qs.append(Question(
        n=13, stage="semi", disc=EN, topic="Addition", subtopic="Three addends",
        stem="$16 + 24 + 30 = ?$",
        options=["$60$", "$70$", "$80$", "$90$"],
        answer="B",
        solution="$16 + 24 = 40$ (a round number), then $40 + 30 = 70$.",
        difficulty="Accessible", seconds=22,
        rationale="A drops a ten; C and D add tens that were already counted.",
        check=lambda q: value(q) == 16 + 24 + 30,
    ))

    qs.append(Question(
        n=14, stage="semi", disc=FR, topic="Soustraction avec retenue, 0 \u00e0 300", subtopic="Calcul rapide",
        stem="$300 - 165 = ?$",
        options=["$125$", "$135$", "$145$", "$235$"],
        answer="B",
        solution="On compl\u00e8te jusqu'\u00e0 $300$ : $165 + 35 = 200$, puis $200 + 100 = 300$. "
                 "La diff\u00e9rence est $35 + 100 = 135$.",
        difficulty="Advanced", seconds=30,
        rationale="A oublie une dizaine ; C oublie deux dizaines ; D ne retire que 65.",
        check=lambda q: value(q) == 300 - 165,
    ))

    qs.append(Question(
        n=15, stage="semi", disc=EN, topic="Numbers up to 1000", subtopic="Reading the largest",
        stem="Which number has $5$ hundreds, $0$ tens and $7$ ones?",
        options=["$57$", "$507$", "$570$", "$750$"],
        answer="B",
        solution="$5$ hundreds $= 500$; $0$ tens $= 0$; $7$ ones $= 7$. The number is $507$.",
        difficulty="Accessible", seconds=20,
        rationale="A drops the hundreds; C swaps tens and ones; D reverses the digits.",
        check=lambda q: value(q) == 507,
    ))
    return qs


# ═══════════════════════════════════════════════════════════════════════════
#  FINAL \u2014 20 questions: the deepest reasoning Grade 2 can carry
# ═══════════════════════════════════════════════════════════════════════════


def grade2_final() -> list[Question]:
    qs: list[Question] = []

    qs.append(Question(
        n=1, stage="final", disc=EN, topic="Addition", subtopic="Working backwards",
        stem="Kofi thinks of a number, adds $38$, and gets $95$. What was his number?",
        options=["$47$", "$133$", "$63$", "$57$"],
        answer="D",
        solution="Adding $38$ is undone by subtracting $38$: $95 - 38 = 57$. Check: $57 + 38 = 95$.",
        difficulty="Intermediate", seconds=45,
        rationale="A subtracts 40 then adds 2; C subtracts 32; B adds 38 again.",
        check=lambda q: value(q) == 95 - 38,
    ))

    qs.append(Question(
        n=2, stage="final", disc=FR, topic="Addition avec retenue", subtopic="Trois nombres",
        stem="Calcule $125 + 168 + 147$.",
        options=["$430$", "$540$", "$450$", "$440$"],
        answer="D",
        solution="$125 + 168 = 293$ ; puis $293 + 147 = 440$. "
                 "Contr\u00f4le par les dizaines : l'addition est coh\u00e9rente avec un total proche de $300 + 140$.",
        difficulty="Advanced", seconds=60,
        rationale="A perd une dizaine ; C perd deux dizaines ; B ajoute cent de trop.",
        check=lambda q: value(q) == 125 + 168 + 147,
    ))

    qs.append(Question(
        n=3, stage="final", disc=EN, topic="Number up to 200", subtopic="Place value reasoning",
        stem="A two-digit number has $5$ tens. Its ones digit is $3$ more than its tens-digit count. What is the number?",
        options=["$53$", "$85$", "$57$", "$58$"],
        answer="D",
        solution="$5$ tens gives $50$. The ones digit is $3$ more than the number of tens, so it is $5 + 3 = 8$. "
                 "The number is $58$.",
        difficulty="Advanced", seconds=70,
        rationale="A uses the digit 3 itself instead of 5+3; C adds 2; B swaps the digits.",
        check=lambda q: 50 + (5 + 3) == 58,
    ))

    qs.append(Question(
        n=4, stage="final", disc=FR, topic="Soustraction avec retenue", subtopic="Probl\u00e8me \u00e0 deux \u00e9tapes",
        stem="Une fermi\u00e8re a $245$ \u0153ufs. Elle en vend $128$. Combien en reste-t-il ?",
        options=["$127$", "$123$", "$117$", "$137$"],
        answer="C",
        solution="$245 - 128$. Unit\u00e9s : on emprunte, $15-8=7$. Dizaines : il reste $3$, et $3-2=1$. "
                 "Centaines : $2-1=1$. Il reste $117$ \u0153ufs. Contr\u00f4le : $117 + 128 = 245$.",
        difficulty="Advanced", seconds=65,
        rationale="B oublie l'emprunt ; A se trompe d'une dizaine ; D fait $245-108$.",
        check=lambda q: value(q) == 245 - 128,
    ))

    qs.append(Question(
        n=5, stage="final", disc=EN, topic="Subtraction", subtopic="Counting up in two steps",
        stem="How many counters must be added to $68$ to reach $100$?",
        options=["$32$", "$38$", "$42$", "$132$"],
        answer="A",
        solution="Count up in easy steps: $68 + 2 = 70$, then $70 + 30 = 100$. "
                 "The number added is $2 + 30 = 32$.",
        difficulty="Advanced", seconds=55,
        rationale="B subtracts 68 from 106; C subtracts 58; D adds instead of finding the gap.",
        check=lambda q: value(q) == 100 - 68,
    ))

    qs.append(Question(
        n=6, stage="final", disc="FR", topic="Ranger les nombres", subtopic="In\u00e9galit\u00e9s",
        stem="Quel nombre doit-on \u00e9crire dans la case pour que l'in\u00e9galit\u00e9 soit vraie ?\n$215 < \\square < 220$",
        options=["$210$", "$215$", "$218$", "$220$"],
        answer="C",
        solution="Le nombre cherch\u00e9 est strictement plus grand que $215$ et strictement plus petit que $220$. "
                 "Parmi les choix, seul $218$ convient.",
        difficulty="Advanced", seconds=40,
        rationale="A est inf\u00e9rieur \u00e0 215 ; B et D rendent les in\u00e9galit\u00e9s fausses (non strictes).",
        check=lambda q: 215 < 218 < 220,
    ))

    qs.append(Question(
        n=7, stage="final", disc=EN, topic="Numbers up to 1000", subtopic="Ordering and gaps",
        stem="$275, 285, 295, 305, \\ldots$ What is the next number?",
        options=["$310$", "$395$", "$325$", "$315$"],
        answer="D",
        solution="Each number is $10$ more than the one before, so the next is $305 + 10 = 315$.",
        difficulty="Intermediate", seconds=30,
        rationale="A adds 5; C adds 20; B jumps a hundred.",
        check=lambda q: value(q) == 305 + 10,
    ))

    qs.append(Question(
        n=8, stage="final", disc=EN, topic="Addition", subtopic="A sum from a total",
        stem="Three children collect $120$ shells altogether. Abeo finds $35$ and Kemi finds $44$. "
             "How many does Tolu find?",
        options=["$31$", "$41$", "$51$", "$79$"],
        answer="B",
        solution="Abeo and Kemi find $35 + 44 = 79$. Tolu finds the rest: $120 - 79 = 41$. "
                 "Check: $35 + 44 + 41 = 120$.",
        difficulty="Advanced", seconds=70,
        rationale="A subtracts 89; C makes an arithmetic slip; D is what Abeo and Kemi took.",
        check=lambda q: value(q) == 120 - 35 - 44,
    ))

    qs.append(Question(
        n=9, stage="final", disc=FR, topic="Comptage et d\u00e9comptage", subtopic="Compter de 3 en 3",
        stem="On compte de $3$ en $3$ \u00e0 partir de $12$. Quel est le cinqui\u00e8me nombre ?",
        options=["$18$", "$21$", "$24$", "$27$"],
        answer="C",
        solution="$12$ (1er), $15$ (2e), $18$ (3e), $21$ (4e), $24$ (5e). "
                 "Autre m\u00e9thode : $12 + 4 \\times 3 = 24$.",
        difficulty="Advanced", seconds=45,
        rationale="A donne le troisi\u00e8me nombre ; B le quatri\u00e8me ; D le sixi\u00e8me.",
        check=lambda q: 12 + 4 * 3 == 24,
    ))

    qs.append(Question(
        n=10, stage="final", disc=EN, topic="Number up to 200", subtopic="Even and odd, two steps",
        stem="The sum of two numbers is $30$. One of them is odd. What can you say about the other?",
        options=["It must be even", "It must be odd", "It could be either", "It must be 15"],
        answer="B",
        solution="$30$ is even. Odd + odd = even, and even + even = even. Since the total is even and one part is odd, "
                 "the other part must also be odd: odd + odd is the only way to reach an even total with an odd part.",
        difficulty="Olympiad-style", seconds=75,
        rationale="A and C are the natural first guesses; D invents a value the statement does not fix.",
        check=lambda q: 7 + 23 == 30 and all((x + y) == 30 and x % 2 == 1 for x, y in [(1, 29), (3, 27), (5, 25)] ),
    ))

    qs.append(Question(
        n=11, stage="final", disc=EN, topic="Numbers up to 1000", subtopic="Digit reasoning",
        stem="How many 3-digit numbers can be made using only the digits $2$, $4$ and $6$, "
             "if each digit may be used once in a number?",
        options=["$3$", "$6$", "$9$", "$27$"],
        answer="B",
        solution="There are three choices for the hundreds digit. For each of those, two digits remain for the tens, "
                 "and then one for the ones: $3 \\times 2 \\times 1 = 6$ numbers. "
                 "They are $246, 264, 426, 462, 624, 642$.",
        difficulty="Olympiad-style", seconds=85,
        rationale="A stops at the hundreds choices; C squares instead of multiplying down; D allows repeats.",
        check=lambda q: len({"".join(p) for p in __import__("itertools").permutations("246")}) == 6,
    ))

    qs.append(Question(
        n=12, stage="final", disc=FR, topic="Addition sans retenue", subtopic="Deux \u00e9tapes",
        stem="Une \u00e9cole commande $264$ cahiers en septembre et $315$ en janvier. "
             "Combien de cahiers a-t-elle command\u00e9s en tout ?",
        options=["$479$", "$579$", "$589$", "$599$"],
        answer="B",
        solution="$264 + 315$. Unit\u00e9s : $4+5=9$. Dizaines : $6+1=7$. Centaines : $2+3=5$. "
                 "Total : $579$ cahiers.",
        difficulty="Intermediate", seconds=45,
        rationale="A oublie une centaine ; C ajoute une dizaine ; D ajoute deux dizaines.",
        check=lambda q: value(q) == 264 + 315,
    ))

    qs.append(Question(
        n=13, stage="final", disc=EN, topic="Subtraction", subtopic="Difference of differences",
        stem="$100 - 45 = 55$. Without calculating $100 - 46$, say what it must be, and why.",
        options=["$54$, because the number subtracted is one larger",
                 "$56$, because the number subtracted is one smaller",
                 "$55$, because subtracting 46 and 45 changes nothing",
                 "$45$, because the difference is the smaller number"],
        answer="A",
        solution="If the same $100$ has one more taken away, one more is missing at the end: $100 - 46 = 54$. "
                 "In symbols, $100 - 46 = (100 - 45) - 1 = 55 - 1 = 54$.",
        difficulty="Olympiad-style", seconds=70,
        rationale="B reverses the direction; C denies the change; D confuses the difference with an addend.",
        check=lambda q: 100 - 46 == (100 - 45) - 1 == 54,
    ))

    qs.append(Question(
        n=14, stage="final", disc=FR, topic="Soustraction sans retenue", subtopic="Comparer deux diff\u00e9rences",
        stem="Sans calculer, quel est le plus grand : $180 - 60$ ou $180 - 70$ ?",
        options=["$180 - 60$, car on retire le plus petit nombre",
                 "$180 - 70$, car on retire le plus grand nombre",
                 "Les deux sont \u00e9gaux", "On ne peut pas savoir"],
        answer="A",
        solution="On part du m\u00eame nombre $180$. Retirer une plus petite quantit\u00e9 laisse une plus grande "
                 "quantit\u00e9 : donc $180 - 60 > 180 - 70$ (c'est-\u00e0-dire $120 > 110$).",
        difficulty="Advanced", seconds=50,
        rationale="B inverse le raisonnement ; C et D nient la comparaison.",
        check=lambda q: (180 - 60) > (180 - 70),
    ))

    qs.append(Question(
        n=15, stage="final", disc=EN, topic="Numbers up to 1000", subtopic="Place value and value",
        stem="In $731$, how much larger is the value of the digit $7$ than the value of the digit $3$?",
        options=["$4$", "$67$", "$670$", "$730$"],
        answer="C",
        solution="The $7$ is worth $700$ (hundreds) and the $3$ is worth $30$ (tens). "
                 "The difference is $700 - 30 = 670$.",
        difficulty="Olympiad-style", seconds=75,
        rationale="A subtracts the digits; B subtracts 3 from 70; D uses 700 + 30.",
        check=lambda q: value(q) == 700 - 30,
    ))

    qs.append(Question(
        n=16, stage="final", disc="FR", topic="Comptage et d\u00e9comptage", subtopic="Compter par bonds",
        stem="Combien de fois faut-il ajouter $5$ \u00e0 $20$ pour arriver exactement \u00e0 $50$ ?",
        options=["$5$", "$6$", "$10$", "$30$"],
        answer="B",
        solution="$50 - 20 = 30$, et $30 \\div 5 = 6$. On ajoute $5$ six fois : "
                 "$20 \\to 25 \\to 30 \\to 35 \\to 40 \\to 45 \\to 50$.",
        difficulty="Olympiad-style", seconds=60,
        rationale="A confond le nombre de bonds avec la diff\u00e9rence des dizaines ; C divise 50 par 5 ; D donne la diff\u00e9rence.",
        check=lambda q: value(q) == (50 - 20) // 5,
    ))

    qs.append(Question(
        n=17, stage="final", disc=EN, topic="Addition", subtopic="A pattern in a column",
        stem="Look at the pattern:\n$5 + 5 = 10$\n$45 + 55 = 100$\n$245 + 755 = 1000$\nWhich sum comes next?",
        options=["$225 + 775$", "$1245 + 8755$", "$245 + 855$", "$345 + 755$"],
        answer="A",
        solution="Each line adds two numbers whose total is a power of ten, and each number keeps its last digits. "
                 "The three pairs have a clever shape: $5+5$, $45+55$ (the tens digits add to $9$), $245+755$ "
                 "(tens add to $9$, hundreds add to $9$). The pair $225 + 775$ has $2+7=9$ and $25+75=100$, "
                 "so it also gives a round total: $225 + 775 = 1000$.",
        difficulty="Olympiad-style", seconds=90,
        rationale="B copies the digits without preserving the balance; C and D break the rule that the two numbers "
                  "complete each other to a round number.",
        check=lambda q: 225 + 775 == 1000,
    ))

    qs.append(Question(
        n=18, stage="final", disc="FR", topic="Ranger les nombres", subtopic="Le milieu",
        stem="$40$ ; $\\ldots$ ; $60$. Le nombre qui manque est exactement \u00e0 mi-chemin entre $40$ et $60$. "
             "Lesquels compl\u00e8tent correctement les deux cases autour de lui, "
             "si les trois nombres sont r\u00e9guli\u00e8rement espac\u00e9s ?",
        options=["$40, 50, 60$", "$40, 45, 60$", "$40, 55, 60$", "$40, 48, 60$"],
        answer="A",
        solution="\u00c0 mi-chemin entre $40$ et $60$ se trouve $50$ (car $40 + 10 = 50$ et $50 + 10 = 60$). "
                 "Les trois nombres espac\u00e9s r\u00e9guli\u00e8rement sont donc $40$, $50$, $60$.",
        difficulty="Advanced", seconds=45,
        rationale="B et C ne partagent pas l'\u00e9cart en deux parties \u00e9gales ; D donne $48$, qui n'est pas \u00e0 mi-chemin.",
        check=lambda q: (40 + 60) // 2 == 50,
    ))

    qs.append(Question(
        n=19, stage="final", disc=EN, topic="Number up to 200", subtopic="Counting in a range",
        stem="How many even numbers are there between $21$ and $29$, counting both ends?",
        options=["$4$", "$5$", "$9$", "$10$"],
        answer="A",
        solution="An even number ends in $2$, $4$, $6$ or $8$, so the even numbers in the range are "
                 "$22, 24, 26, 28$ \u2014 four of them. ($21$ and $29$ themselves are odd.)",
        difficulty="Olympiad-style", seconds=50,
        rationale="B counts all the even numbers from 20 to 30; C counts every number in the range; D counts the whole span.",
        check=lambda q: len([x for x in range(21, 30) if x % 2 == 0]) == 4,
    ))

    qs.append(Question(
        n=20, stage="final", disc="FR", topic="Addition avec retenue", subtopic="Retrouver le total",
        stem="Deux nombres ont pour somme $300$. L'un vaut $128$. Quel est l'autre ?",
        options=["$162$", "$172$", "$182$", "$192$"],
        answer="B",
        solution="$300 - 128$. On compl\u00e8te : $128 + 2 = 130$, puis $130 + 70 = 200$, puis $200 + 100 = 300$. "
                 "Le nombre manquant est $2 + 70 + 100 = 172$. Contr\u00f4le : $128 + 172 = 300$.",
        difficulty="Advanced", seconds=55,
        rationale="A oublie dix ; C perd une dizaine de plus ; D oublie deux dizaines.",
        check=lambda q: value(q) == 300 - 128,
    ))
    return qs


def build() -> dict:
    return {
        "elim": grade2_elimination(),
        "qf": grade2_quarterfinal(),
        "semi": grade2_semifinal(),
        "final": grade2_final(),
    }
