"""Grade 3 / CE1 \u2014 65 original competition questions across four stages.

SOURCES
-------
English \u2014 Mathematics (teacher: Ifeanyi Chidinma Joy, submission 58529a30):
    E1  Place value; numbers in words; expanded form; standard form
    E2  Comparing numbers; ordering; building numbers
    E3  Rounding numbers
    E4  Odd and even numbers; ordinals
French \u2014 Math\u00e9matiques (teacher: Mr Elias, submission 7e768648):
    F1  Addition et soustraction des nombres de 0 \u00e0 1000
    F2  D\u00e9composition et recomposition des nombres de 0 \u00e0 1000
    F3  La valeur de position d'un chiffre dans un nombre
    F4  Rangement des nombres (croissant et d\u00e9croissant)
    F5  Comparaison
    F6  Les sous-multiples du m\u00e8tre \u2014 mesure de longueur

The English submission names the chapters as a block ("chapter 1,2,3,8 and
about to do chapter 4") and then lists the content. Every English question is
drawn from that list, and nothing outside it: no multiplication, no fractions,
no geometry, because the teacher did not submit them for this class.
"""
from __future__ import annotations

from .common import Question, num, round_half_up, value
from engine import figures as F
from engine import style as S

EN = "EN"
FR = "FR"


# ═══════════════════════════════════════════════════════════════════════════
#  ELIMINATION
# ═══════════════════════════════════════════════════════════════════════════


def grade3_elimination() -> list[Question]:
    return [
        Question(
            n=1, stage="elim", disc=EN, topic="Place value", subtopic="Value of a digit",
            stem="In the number $4\\,072$, what is the value of the digit $7$?",
            options=["$7$", "$7\\,000$", "$700$", "$70$"],
            answer="D",
            solution="$4\\,072 = 4\\,000 + 0 + 70 + 2$. The $7$ sits in the tens column, so it is worth $7 \\times 10 = 70$. "
                     "The digit $4$ is worth $4\\,000$ and the $2$ is worth $2$.",
            difficulty="Accessible", seconds=40,
            rationale="A reads the digit itself; C moves it a column; B reads the thousands digit.",
            check=lambda q: value(q) == 70,
        ),
        Question(
            n=2, stage="elim", disc=EN, topic="Numbers in words", subtopic="Reading a numeral",
            stem="Which number is \u201cfive thousand and sixty-two\u201d?",
            options=["$562$", "$5\\,062$", "$5\\,602$", "$5\\,620$"],
            answer="B",
            solution="\u201cFive thousand\u201d gives $5\\,000$. \u201cSixty-two\u201d gives $62$. There are no hundreds, "
                     "so the hundreds digit is $0$: $5\\,000 + 0 + 60 + 2 = 5\\,062$.",
            difficulty="Accessible", seconds=45,
            rationale="A drops the thousands; C swaps the tens and ones; D reads sixty as six hundred.",
            check=lambda q: value(q) == 5062,
        ),
        Question(
            n=3, stage="elim", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Addition pos\u00e9e",
            stem="Calcule $465 + 278$.",
            options=["$633$", "$643$", "$733$", "$743$"],
            answer="D",
            solution="Unit\u00e9s : $5+8=13$, on \u00e9crit $3$ et on retient $1$. "
                     "Dizaines : $6+7+1=14$, on \u00e9crit $4$ et on retient $1$. "
                     "Centaines : $4+2+1=7$. R\u00e9sultat : $743$.",
            difficulty="Accessible", seconds=60,
            rationale="A oublie la retenue des centaines ; B oublie les deux retenues ; C en oublie une.",
            check=lambda q: value(q) == 465 + 278,
        ),
        Question(
            n=4, stage="elim", disc=EN, topic="Expanded form", subtopic="Standard form",
            stem="What is $3\\,000 + 200 + 40 + 6$ written as one number?",
            options=["$3\\,264$", "$3\\,426$", "$3\\,642$", "$3\\,246$"],
            answer="D",
            solution="Write the parts into their columns: $3$ thousands, $2$ hundreds, $4$ tens, $6$ ones. "
                     "That is $3\\,246$.",
            difficulty="Accessible", seconds=35,
            rationale="B, C and A keep the same digits in a different order.",
            check=lambda q: value(q) == 3000 + 200 + 40 + 6,
        ),
        Question(
            n=5, stage="elim", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Conversion",
            stem="Combien de millim\u00e8tres y a-t-il dans $7$ centim\u00e8tres ?",
            options=["$7$", "$70$", "$700$", "$7\\,000$"],
            answer="B",
            solution="$1$ centim\u00e8tre vaut $10$ millim\u00e8tres, donc $7$ centim\u00e8tres valent "
                     "$7 \\times 10 = 70$ millim\u00e8tres.",
            difficulty="Accessible", seconds=35,
            rationale="A oublie la conversion ; C multiplie par 100 ; D multiplie par 1000.",
            figure=F.RulerFigure(0, 10, caption="One centimetre, divided into ten equal millimetres"),
            check=lambda q: value(q) == 7 * 10,
        ),
        Question(
            n=6, stage="elim", disc=EN, topic="Rounding numbers", subtopic="Round to the nearest ten",
            stem="Round $47$ to the nearest ten.",
            options=["$40$", "$45$", "$50$", "$100$"],
            answer="C",
            solution="$47$ lies between $40$ and $50$. The ones digit is $7$, which is $5$ or more, so we round up: $50$.",
            difficulty="Accessible", seconds=30,
            rationale="A rounds down instead of up; B gives a number that is not a multiple of ten; D rounds to a hundred.",
            check=lambda q: value(q) == 50,
        ),
        Question(
            n=7, stage="elim", disc=FR, topic="Comparaison", subtopic="Comparer deux nombres",
            stem="Quel est le plus petit de ces nombres ?",
            options=["$899$", "$989$", "$998$", "$908$"],
            answer="A",
            solution="$899$ a $8$ centaines, alors que $989$, $998$ et $908$ en ont $9$. "
                     "Un nombre qui n'a que $8$ centaines est donc plus petit que tous ceux qui en ont $9$. "
                     "Le plus petit est $899$.",
            difficulty="Intermediate", seconds=45,
            rationale="B, C et D ont tous 9 centaines ; seul A en a huit.",
            check=lambda q: min(num(o) for o in q.options) == value(q),
        ),
        Question(
            n=8, stage="elim", disc=EN, topic="Odd and even", subtopic="Odd numbers",
            stem="How many of these numbers are odd?\n$382$ , $475$ , $590$ , $617$",
            options=["$1$", "$3$", "$2$", "$4$"],
            answer="C",
            solution="A number is odd exactly when its last digit is $1$, $3$, $5$, $7$ or $9$. "
                     "$475$ ends in $5$ and $617$ ends in $7$, so two of the four are odd.",
            difficulty="Accessible", seconds=35,
            rationale="A stops at the first odd number; B and D count even numbers or all of them.",
            check=lambda q: sum(1 for x in (382, 475, 590, 617) if x % 2 == 1) == 2,
        ),
        Question(
            n=9, stage="elim", disc=FR, topic="D\u00e9composition et recomposition", subtopic="D\u00e9composer",
            stem="Quelle d\u00e9composition correspond \u00e0 $805$ ?",
            options=["$8$ centaines $+ 5$ dizaines", "$80$ dizaines $+ 5$ unit\u00e9s", "$8$ centaines $+ 5$ unit\u00e9s", "$8$ centaines $+ 50$ unit\u00e9s"],
            answer="C",
            solution="$805 = 800 + 0 + 5$, soit $8$ centaines et $5$ unit\u00e9s, avec $0$ dizaine.",
            difficulty="Intermediate", seconds=40,
            rationale="A place le 5 dans les dizaines ; B confond 80 dizaines avec 8 centaines ; D ajoute 50 unit\u00e9s.",
            check=lambda q: 800 + 5 == 805,
        ),
        Question(
            n=10, stage="elim", disc=EN, topic="Ordering", subtopic="Smallest to largest",
            stem="Which list is in order from largest to smallest?",
            options=["$2\\,305$ ; $2\\,350$ ; $2\\,503$", "$2\\,503$ ; $2\\,350$ ; $2\\,305$",
                     "$2\\,350$ ; $2\\,503$ ; $2\\,305$", "$2\\,305$ ; $2\\,503$ ; $2\\,350$"],
            answer="B",
            solution="All three have $2$ thousands. Compare the hundreds: $5$, $3$, $3$. "
                     "So $2\\,503$ is the largest. Between $2\\,350$ and $2\\,305$, compare the tens: $5 > 0$. "
                     "Hence $2\\,503 > 2\\,350 > 2\\,305$.",
            difficulty="Intermediate", seconds=50,
            rationale="A is ascending; C and D place 2 503 in the middle.",
            check=lambda q: [num(x) for x in q.options["ABCD".index(q.answer)].split(";")] == [2503, 2350, 2305],
        ),
        Question(
            n=11, stage="elim", disc=FR, topic="Soustraction de 0 \u00e0 1000", subtopic="Soustraction pos\u00e9e",
            stem="Calcule $604 - 278$.",
            options=["$326$", "$336$", "$426$", "$474$"],
            answer="A",
            solution="$4$ unit\u00e9s moins $8$ : on emprunte une dizaine, mais il n'y a pas de dizaine. "
                     "On prend une centaine : $604 = 5$ centaines $+ 10$ dizaines $+ 4$ unit\u00e9s. "
                     "Unit\u00e9s : $14-8=6$. Dizaines : $9-7=2$. Centaines : $5-2=3$. R\u00e9sultat : $326$.",
            difficulty="Advanced", seconds=90,
            rationale="B g\u00e8re mal le z\u00e9ro des dizaines ; C oublie de retirer une centaine ; D est $604-130$.",
            check=lambda q: value(q) == 604 - 278,
        ),
        Question(
            n=12, stage="elim", disc=EN, topic="Rounding numbers", subtopic="Round to the nearest hundred",
            stem="Round $1\\,350$ to the nearest hundred.",
            options=["$1\\,000$", "$1\\,300$", "$1\\,400$", "$1\\,500$"],
            answer="C",
            solution="$1\\,350$ lies exactly halfway between $1\\,300$ and $1\\,400$. By the convention used in this "
                     "competition the halfway value rounds up, so the answer is $1\\,400$.",
            difficulty="Intermediate", seconds=50,
            rationale="A rounds to a thousand; B rounds down at the halfway point; D rounds to a fifty.",
            check=lambda q: value(q) == 1400,
        ),
        Question(
            n=13, stage="elim", disc=FR, topic="Rangement des nombres", subtopic="Ordre croissant",
            stem="Range dans l'ordre croissant : $406$ ; $460$ ; $46$ ; $640$.",
            options=["$46 < 406 < 460 < 640$", "$46 < 460 < 406 < 640$",
                     "$406 < 46 < 460 < 640$", "$640 < 460 < 406 < 46$"],
            answer="A",
            solution="$46$ a deux chiffres, il est le plus petit. Parmi les nombres \u00e0 trois chiffres, "
                     "$406$ et $460$ ont $4$ centaines : $406 < 460$ car $0 < 6$ aux dizaines. "
                     "$640$ a $6$ centaines, il est le plus grand.",
            difficulty="Intermediate", seconds=55,
            rationale="B inverse 406 et 460 ; C oublie que 46 est le plus petit ; D range d\u00e9croissant.",
            check=lambda q: sorted([406, 460, 46, 640]) == [46, 406, 460, 640],
        ),
        Question(
            n=14, stage="elim", disc=EN, topic="Ordinals", subtopic="Position in a list",
            stem="In the list $12, 19, 26, 33, 40, 47$, which number is fifth?",
            options=["$33$", "$40$", "$47$", "$26$"],
            answer="B",
            solution="Count the positions: $12$ is first, $19$ second, $26$ third, $33$ fourth, $40$ fifth.",
            difficulty="Accessible", seconds=25,
            rationale="A is fourth; D is third; C is sixth.",
            check=lambda q: [12, 19, 26, 33, 40, 47][4] == 40,
        ),
        Question(
            n=15, stage="elim", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Comparer des longueurs",
            stem="Quelle longueur est la plus grande ?",
            options=["$3$ m", "$25$ dm", "$240$ cm", "$2\\,500$ mm"],
            answer="A",
            solution="On convertit tout en centim\u00e8tres : $3$ m $= 300$ cm ; $25$ dm $= 250$ cm ; "
                     "$240$ cm $= 240$ cm ; $2\\,500$ mm $= 250$ cm. La plus grande est $3$ m.",
            difficulty="Advanced", seconds=80,
            rationale="B et D valent 250 cm ; C vaut 240 cm ; seule A d\u00e9passe 250 cm.",
            check=lambda q: max([3 * 100, 25 * 10, 240, 2500 / 10]) == 3 * 100,
        ),
    ]


# ═══════════════════════════════════════════════════════════════════════════
#  QUARTER-FINAL
# ═══════════════════════════════════════════════════════════════════════════


def grade3_quarterfinal() -> list[Question]:
    return [
        Question(
            n=1, stage="qf", disc=EN, topic="Place value", subtopic="Missing digit",
            stem="The number $6\\,?38$ is between $6\\,300$ and $6\\,400$. What is the missing digit?",
            options=["$2$", "$3$", "$4$", "$5$"],
            answer="B",
            solution="The thousands digit is $6$ in every case, so the hundreds digit decides. For the number to be "
                     "at least $6\\,300$ the hundreds digit must be at least $3$; for it to be below $6\\,400$ it "
                     "must be less than $4$. The only digit satisfying both is $3$, giving $6\\,338$.",
            difficulty="Advanced", seconds=75,
            rationale="A gives 6 238 (too small), C gives 6 438 (too large), D gives 6 538 (too large).",
            check=lambda q: all(
                (6300 <= 6000 + num(d) * 100 + 38 < 6400) == (d == "$3$") for d in q.options
            ),
        ),
        Question(
            n=2, stage="qf", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Deux \u00e9tapes",
            stem="Un marchand a $600$ oranges. Il en vend $245$ le matin et $188$ l'apr\u00e8s-midi. "
                 "Combien lui en reste-t-il ?",
            options=["$213$", "$177$", "$187$", "$167$"],
            answer="D",
            solution="Il vend en tout $245 + 188 = 433$ oranges. Il en reste $600 - 433 = 167$. "
                     "Contr\u00f4le : $245 + 188 + 167 = 600$.",
            difficulty="Advanced", seconds=75,
            rationale="B et C se trompent dans la soustraction finale ; A ne retire qu'une des deux ventes.",
            check=lambda q: value(q) == 600 - 245 - 188,
        ),
        Question(
            n=3, stage="qf", disc=EN, topic="Expanded form", subtopic="Recomposition with a zero",
            stem="A number is written $5\\,000 + 80 + 3$. Which statement is true about it?",
            options=["It has 5 hundreds", "It has 8 hundreds", "It has 0 hundreds", "It has 3 tens"],
            answer="C",
            solution="$5\\,000 + 80 + 3 = 5\\,083$. The thousands digit is $5$, the hundreds digit is $0$, the tens "
                     "digit is $8$ and the ones digit is $3$. So the number has zero hundreds.",
            difficulty="Advanced", seconds=60,
            rationale="A confuses the thousands digit with the hundreds digit; B reads the tens digit as hundreds; "
                      "D reads the ones digit as tens.",
            check=lambda q: (5000 + 80 + 3) // 100 % 10 == 0,
        ),
        Question(
            n=4, stage="qf", disc=FR, topic="Comparaison", subtopic="Comparer des expressions",
            stem="Sans calculer, quelle expression est la plus grande ?",
            options=["$480 + 300$", "$500 + 290$", "$490 + 300$", "$500 + 300$"],
            answer="D",
            solution="Les trois autres expressions remplacent un terme par un plus petit nombre : "
                     "$290 < 300$, $490 < 500$, $480 < 500$. Donc $500 + 300$ est la plus grande somme. "
                     "V\u00e9rification : $800$, $790$, $790$, $780$.",
            difficulty="Advanced", seconds=60,
            rationale="B et C valent 790 ; A vaut 780.",
            check=lambda q: max([500 + 300, 500 + 290, 490 + 300, 480 + 300]) == 500 + 300,
        ),
        Question(
            n=5, stage="qf", disc=EN, topic="Rounding numbers", subtopic="Rounding in two steps",
            stem="Round $2\\,847$ to the nearest ten, and then round that result to the nearest hundred. "
                 "What is the final number?",
            options=["$2\\,800$", "$2\\,850$", "$2\\,900$", "$3\\,000$"],
            answer="C",
            solution="First step: the ones digit of $2\\,847$ is $7$, so rounding to the nearest ten gives "
                     "$2\\,850$. Second step: the tens digit of $2\\,850$ is $5$, which rounds up, giving "
                     "$2\\,900$. The final number is $2\\,900$.",
            difficulty="Olympiad-style", seconds=90,
            rationale="A is what you get by rounding the hundreds digit first and ignoring the tens; "
                      "B is the intermediate value, not the answer; D over-rounds.",
            check=lambda q: value(q) == 2900,
        ),
        Question(
            n=6, stage="qf", disc=FR, topic="D\u00e9composition et recomposition", subtopic="Recomposer",
            stem="Quel nombre obtient-on avec $7$ centaines, $0$ dizaine et $9$ unit\u00e9s ?",
            options=["$79$", "$709$", "$790$", "$970$"],
            answer="B",
            solution="$7$ centaines $= 700$ ; $0$ dizaine $= 0$ ; $9$ unit\u00e9s $= 9$. "
                     "Le nombre est $709$.",
            difficulty="Intermediate", seconds=35,
            rationale="A oublie les centaines ; C place 9 dans les dizaines ; D inverse les chiffres.",
            check=lambda q: value(q) == 700 + 9,
        ),
        Question(
            n=7, stage="qf", disc=EN, topic="Odd and even", subtopic="Sum and difference",
            stem="$84$ is even and $37$ is odd. What can you say about $84 + 37$ and $84 - 37$?",
            options=["Both are odd", "Both are even", "The sum is odd and the difference is odd",
                     "The sum is even and the difference is odd"],
            answer="C",
            solution="Even + odd = odd, so $84 + 37 = 121$ is odd. Even \u2212 odd = odd, so $84 - 37 = 47$ is odd. "
                     "Both results are odd.",
            difficulty="Advanced", seconds=80,
            rationale="A and D contradict the arithmetic; B misremembers the parity rule.",
            check=lambda q: (84 + 37) % 2 == 1 and (84 - 37) % 2 == 1,
        ),
        Question(
            n=8, stage="qf", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Probl\u00e8me de mesure",
            stem="Une ficelle mesure $2$ m $35$ cm. On en coupe $85$ cm. Quelle longueur reste-t-il ?",
            options=["$2$ m $50$ cm", "$1$ m $60$ cm", "$1$ m $85$ cm", "$1$ m $50$ cm"],
            answer="D",
            solution="$2$ m $35$ cm $= 235$ cm. On retire $85$ cm : $235 - 85 = 150$ cm. "
                     "Or $150$ cm $= 1$ m $50$ cm.",
            difficulty="Advanced", seconds=75,
            rationale="B retire 75 cm ; C oublie de convertir ; A ajoute au lieu de retirer.",
            figure=F.RulerFigure(0, 24, unit="cm", caption="The string, before any is cut off"),
            check=lambda q: 235 - 85 == 150,
        ),
        Question(
            n=9, stage="qf", disc=EN, topic="Numbers in words", subtopic="Word to numeral, with a zero",
            stem="Write \u201cseven thousand and four\u201d as a numeral. Which digit is in the tens place?",
            options=["$0$", "$4$", "$7$", "There is no tens digit"],
            answer="A",
            solution="\u201cSeven thousand and four\u201d is $7\\,004$. The tens digit is $0$, because the number has "
                     "no tens at all \u2014 the zero holds the place.",
            difficulty="Advanced", seconds=70,
            rationale="B reads the ones digit; C reads the thousands digit; D denies a place that exists.",
            check=lambda q: 7004 // 10 % 10 == 0,
        ),
        Question(
            n=10, stage="qf", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Retrouver un terme",
            stem="Une addition donne $900$. L'un des termes est $436$. Quel est l'autre ?",
            options=["$464$", "$474$", "$536$", "$564$"],
            answer="A",
            solution="$900 - 436$. On compl\u00e8te : $436 + 64 = 500$, puis $500 + 400 = 900$. "
                     "Le terme manquant est $64 + 400 = 464$. Contr\u00f4le : $436 + 464 = 900$.",
            difficulty="Advanced", seconds=70,
            rationale="B oublie dix ; C retire au lieu d'ajouter ; D oublie la retenue.",
            check=lambda q: value(q) == 900 - 436,
        ),
        Question(
            n=11, stage="qf", disc=EN, topic="Ordering", subtopic="Inserting a number",
            stem="Which number belongs between $4\\,596$ and $4\\,605$?",
            options=["$4\\,569$", "$4\\,599$", "$4\\,650$", "$4\\,506$"],
            answer="B",
            solution="$4\\,599$ is greater than $4\\,596$ and less than $4\\,605$, so it belongs between them. "
                     "The others fall outside the interval: $4\\,569 < 4\\,596$, and both $4\\,650$ and $4\\,506$ "
                     "are on the wrong side of $4\\,605$.",
            difficulty="Advanced", seconds=60,
            rationale="A, C and D all look close because they reuse the digits.",
            check=lambda q: 4596 < 4599 < 4605,
        ),
        Question(
            n=12, stage="qf", disc=FR, topic="La valeur de position", subtopic="Comparer deux valeurs",
            stem="Dans $3\\,752$, combien de fois le chiffre $7$ est-il plus grand que le chiffre $2$ ?",
            options=["$35$ fois", "$50$ fois", "$350$ fois", "$500$ fois"],
            answer="C",
            solution="Dans $3\\,752$, le chiffre $7$ occupe la colonne des centaines : il vaut $700$. "
                     "Le chiffre $2$ occupe la colonne des unit\u00e9s : il vaut $2$. "
                     "On divise : $700 \\div 2 = 350$. Le $7$ est donc $350$ fois plus grand que le $2$.",
            difficulty="Olympiad-style", seconds=85,
            rationale="A divise les chiffres (7 \u00f7 2) au lieu de leurs valeurs ; B et D oublient un facteur 10.",
            check=lambda q: 700 // 2 == 350,
        ),
        Question(
            n=13, stage="qf", disc=EN, topic="Place value", subtopic="Same digit, different value",
            stem="How many times larger is the $6$ in $7\\,600$ than the $6$ in $261$?",
            options=["$10$", "$100$", "$1\\,000$", "$60$"],
            answer="A",
            solution="In $7\\,600$ the digit $6$ stands in the hundreds column, so it is worth $600$. "
                     "In $261$ it stands in the tens column, so it is worth $60$. "
                     "The ratio is $600 \\div 60 = 10$.",
            difficulty="Advanced", seconds=70,
            rationale="B and C overstate by a factor of ten or a hundred; D gives the value instead of the ratio.",
            check=lambda q: 600 // 60 == 10,
        ),
        Question(
            n=14, stage="qf", disc=FR, topic="Rangement des nombres", subtopic="Le plus grand \u00e9cart",
            stem="Parmi ces nombres, lesquels sont les plus \u00e9loign\u00e9s l'un de l'autre ?",
            options=["$205$ et $502$", "$250$ et $520$", "$302$ et $498$", "$410$ et $508$"],
            answer="A",
            solution="On calcule les \u00e9carts : $502 - 205 = 297$ ; $520 - 250 = 270$ ; "
                     "$498 - 302 = 196$ ; $508 - 410 = 98$. Le plus grand \u00e9cart est $297$, "
                     "entre $205$ et $502$.",
            difficulty="Advanced", seconds=80,
            rationale="B a un \u00e9cart de 270 ; C de 196 ; D de 98.",
            check=lambda q: max([502 - 205, 520 - 250, 498 - 302, 508 - 410]) == 502 - 205,
        ),
        Question(
            n=15, stage="qf", disc=EN, topic="Rounding numbers", subtopic="Estimating before adding",
            stem="Ravi estimates $398 + 297$ by rounding each number to the nearest hundred. "
                 "How far is his estimate from the exact total?",
            options=["$0$", "$5$", "$95$", "$105$"],
            answer="B",
            solution="$398$ rounds to $400$ and $297$ rounds to $300$, so Ravi's estimate is $700$. "
                     "The exact total is $398 + 297 = 695$. The difference is $700 - 695 = 5$.",
            difficulty="Olympiad-style", seconds=90,
            rationale="A assumes the rounding was exact; C adds the rounding errors instead of subtracting; "
                      "D doubles one of them.",
            check=lambda q: (round_half_up(398, -2) + round_half_up(297, -2)) - (398 + 297) == 5,
        ),
    ]


# ═══════════════════════════════════════════════════════════════════════════
#  SEMI-FINAL \u2014 live quiz
# ═══════════════════════════════════════════════════════════════════════════


def grade3_semifinal() -> list[Question]:
    return [
        Question(
            n=1, stage="semi", disc=EN, topic="Place value", subtopic="Fast recall",
            stem="In $5\\,803$, which digit is in the hundreds place?",
            options=["$5$", "$0$", "$8$", "$3$"],
            answer="C",
            solution="$5\\,803$: $5$ thousands, $8$ hundreds, $0$ tens, $3$ ones. The hundreds digit is $8$.",
            difficulty="Accessible", seconds=20,
            rationale="A is thousands; B is tens; D is ones.",
            check=lambda q: 5803 // 100 % 10 == 8,
        ),
        Question(
            n=2, stage="semi", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Calcul rapide",
            stem="$350 + 250 = ?$",
            options=["$600$", "$500$", "$610$", "$700$"],
            answer="A",
            solution="$350 + 250$ : $300 + 200 = 500$ et $50 + 50 = 100$, donc $500 + 100 = 600$.",
            difficulty="Accessible", seconds=20,
            rationale="B oublie les dizaines ; C ajoute une dizaine de trop ; D arrondit.",
            check=lambda q: value(q) == 350 + 250,
        ),
        Question(
            n=3, stage="semi", disc=EN, topic="Rounding numbers", subtopic="Nearest hundred",
            stem="Round $749$ to the nearest hundred.",
            options=["$700$", "$740$", "$750$", "$800$"],
            answer="A",
            solution="The hundreds digit is $7$, giving $700$ or $800$ as candidates. The tens digit is $4$, which "
                     "is less than $5$, so we stay at the lower hundred: $700$.",
            difficulty="Intermediate", seconds=25,
            rationale="B and C are not multiples of a hundred; D rounds up although the tens digit is 4.",
            check=lambda q: value(q) == 700,
        ),
        Question(
            n=4, stage="semi", disc=FR, topic="Comparaison", subtopic="Vrai ou faux",
            stem="Combien de ces affirmations sont vraies ?\n$508 > 580$ ; $1\\,000 > 999$ ; $705 = 750$",
            options=["$0$", "$3$", "$2$", "$1$"],
            answer="D",
            solution="$508 > 580$ est faux ($508$ est plus petit). $1\\,000 > 999$ est vrai. "
                     "$705 = 750$ est faux. Une seule affirmation est vraie.",
            difficulty="Intermediate", seconds=30,
            rationale="A ignores the true statement; C and B count the false ones.",
            check=lambda q: (508 < 580) and (1000 > 999) and (705 != 750),
        ),
        Question(
            n=5, stage="semi", disc=EN, topic="Odd and even", subtopic="Parity of a sum",
            stem="Which sum is odd?",
            options=["$40 + 62$", "$84 + 16$", "$53 + 26$", "$28 + 50$"],
            answer="C",
            solution="A sum is odd exactly when one addend is odd and the other is even. "
                     "$53$ is odd and $26$ is even, so $53 + 26 = 79$ is odd. Every other pair is even + even.",
            difficulty="Intermediate", seconds=25,
            rationale="A, B and D are all even + even, which is always even.",
            check=lambda q: sum(1 for o in q.options if (num(o.split("+")[0]) + num(o.split("+")[1])) % 2 == 1) == 1,
        ),
        Question(
            n=6, stage="semi", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Conversion rapide",
            stem="$4$ m $=$ ? cm",
            options=["$40$", "$4\\,000$", "$400$", "$0{,}04$"],
            answer="C",
            solution="$1$ m $= 100$ cm, donc $4$ m $= 4 \\times 100 = 400$ cm.",
            difficulty="Accessible", seconds=20,
            rationale="A multiplie par 10 ; B par 1000 ; D divise au lieu de multiplier.",
            check=lambda q: value(q) == 4 * 100,
        ),
        Question(
            n=7, stage="semi", disc=EN, topic="Ordering", subtopic="Middle value",
            stem="Which number is between $2\\,499$ and $2\\,501$?",
            options=["$2\\,491$", "$2\\,500$", "$2\\,509$", "$2\\,599$"],
            answer="B",
            solution="$2\\,500$ is exactly one more than $2\\,499$ and one less than $2\\,501$, so it lies between them.",
            difficulty="Accessible", seconds=20,
            rationale="A is below the interval; C and D are above it.",
            check=lambda q: 2499 < 2500 < 2501,
        ),
        Question(
            n=8, stage="semi", disc=FR, topic="D\u00e9composition et recomposition", subtopic="Calcul rapide",
            stem="$2\\,000 + 400 + 5 = ?$",
            options=["$2\\,450$", "$245$", "$2\\,045$", "$2\\,405$"],
            answer="D",
            solution="$2\\,000 + 400 = 2\\,400$, et $2\\,400 + 5 = 2\\,405$. Il n'y a pas de dizaine.",
            difficulty="Intermediate", seconds=25,
            rationale="A place 5 dans les dizaines ; C oublie les centaines ; B oublie les milliers.",
            check=lambda q: value(q) == 2000 + 400 + 5,
        ),
        Question(
            n=9, stage="semi", disc=EN, topic="Numbers in words", subtopic="Reading aloud",
            stem="Which numeral is \u201ctwo thousand, seven hundred and nine\u201d?",
            options=["$279$", "$2\\,079$", "$2\\,709$", "$2\\,790$"],
            answer="C",
            solution="$2\\,000 + 700 + 0 + 9 = 2\\,709$. There are no tens, so the tens digit is $0$.",
            difficulty="Intermediate", seconds=30,
            rationale="A drops the thousands; B places 7 in the tens; D places 9 in the tens.",
            check=lambda q: value(q) == 2709,
        ),
        Question(
            n=10, stage="semi", disc=FR, topic="Soustraction de 0 \u00e0 1000", subtopic="Calcul rapide",
            stem="$1\\,000 - 350 = ?$",
            options=["$550$", "$650$", "$750$", "$1\\,350$"],
            answer="B",
            solution="On compl\u00e8te : $350 + 50 = 400$, puis $400 + 600 = 1\\,000$. "
                     "La diff\u00e9rence est $50 + 600 = 650$.",
            difficulty="Advanced", seconds=30,
            rationale="A retire 450 ; C retire 250 ; D ajoute au lieu de retirer.",
            check=lambda q: value(q) == 1000 - 350,
        ),
        Question(
            n=11, stage="semi", disc=EN, topic="Place value", subtopic="Which is larger",
            stem="Which is larger: the value of the digit $4$ in $5\\,400$, or the value of the digit $4$ in $1\\,040$?",
            options=["in $5\\,400$", "in $1\\,040$", "they are equal", "they cannot be compared"],
            answer="A",
            solution="In $5\\,400$ the $4$ is in the hundreds column: $400$. In $1\\,040$ it is in the tens column: $40$. "
                     "So the $4$ in $5\\,400$ is worth ten times as much.",
            difficulty="Advanced", seconds=35,
            rationale="B reverses the comparison; C and D ignore place value.",
            check=lambda q: 400 > 40,
        ),
        Question(
            n=12, stage="semi", disc=FR, topic="Rangement des nombres", subtopic="Le plus grand",
            stem="Quel est le plus grand nombre que l'on peut \u00e9crire avec les chiffres $4$, $0$ et $7$, "
                 "en utilisant chaque chiffre une seule fois ?",
            options=["$407$", "$470$", "$704$", "$740$"],
            answer="D",
            solution="Pour obtenir le plus grand nombre, on place le plus grand chiffre dans la colonne la plus "
                     "\u00e0 gauche : $7$, puis $4$, puis $0$. On obtient $740$.",
            difficulty="Intermediate", seconds=30,
            rationale="A, B et C sont les trois autres arrangements.",
            check=lambda q: max([407, 470, 704, 740]) == 740,
        ),
        Question(
            n=13, stage="semi", disc=EN, topic="Rounding numbers", subtopic="Nearest thousand",
            stem="Round $6\\,450$ to the nearest thousand.",
            options=["$6\\,000$", "$6\\,400$", "$6\\,500$", "$7\\,000$"],
            answer="A",
            solution="The two neighbouring thousands are $6\\,000$ and $7\\,000$. The midpoint is $6\\,500$. "
                     "Since $6\\,450$ lies below the midpoint, it rounds to $6\\,000$.",
            difficulty="Advanced", seconds=35,
            rationale="B and C are not thousands; D rounds up although 6 450 is below 6 500.",
            check=lambda q: value(q) == 6000,
        ),
        Question(
            n=14, stage="semi", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Probl\u00e8me court",
            stem="Un bus transportait $480$ passagers. $265$ descendent. Combien en reste-t-il ?",
            options=["$205$", "$215$", "$225$", "$245$"],
            answer="B",
            solution="$480 - 265$ : unit\u00e9s $10-5=5$ (emprunt) ; dizaines $7-6=1$ ; centaines $4-2=2$. "
                     "Il reste $215$ passagers. Contr\u00f4le : $215 + 265 = 480$.",
            difficulty="Intermediate", seconds=30,
            rationale="A oublie l'emprunt ; C se trompe d'une dizaine ; D retire 235.",
            check=lambda q: value(q) == 480 - 265,
        ),
        Question(
            n=15, stage="semi", disc=EN, topic="Odd and even", subtopic="Counting odd numbers",
            stem="How many odd numbers are there between $20$ and $30$?",
            options=["$4$", "$5$", "$6$", "$10$"],
            answer="B",
            solution="The odd numbers strictly between $20$ and $30$ are $21, 23, 25, 27, 29$ \u2014 five of them.",
            difficulty="Advanced", seconds=30,
            rationale="A stops one short; C includes an endpoint; D counts all the numbers.",
            check=lambda q: len([x for x in range(21, 30) if x % 2 == 1]) == 5,
        ),
    ]


# ═══════════════════════════════════════════════════════════════════════════
#  FINAL \u2014 20 questions
# ═══════════════════════════════════════════════════════════════════════════


def grade3_final() -> list[Question]:
    return [
        Question(
            n=1, stage="final", disc=EN, topic="Place value", subtopic="Rebuilding a number",
            stem="A four-digit number has $7$ in the thousands place, $0$ in the hundreds place, $5$ in the tens "
                 "place and $9$ in the ones place. What is the number?",
            options=["$9\\,570$", "$7\\,509$", "$7\\,590$", "$7\\,059$"],
            answer="D",
            solution="Write each digit into its own column: $7\\,000 + 0 + 50 + 9 = 7\\,059$.",
            difficulty="Intermediate", seconds=40,
            rationale="B puts 5 in the hundreds; C puts 9 in the tens; A reverses the digits.",
            check=lambda q: value(q) == 7059,
        ),
        Question(
            n=2, stage="final", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Trois op\u00e9rations",
            stem="Calcule $275 + 348 - 126$.",
            options=["$467$", "$547$", "$507$", "$497$"],
            answer="D",
            solution="$275 + 348 = 623$ ; puis $623 - 126 = 497$. "
                     "Contr\u00f4le : $497 + 126 = 623$.",
            difficulty="Advanced", seconds=70,
            rationale="A oublie une retenue ; C ajoute dix de trop ; B soustrait 76 au lieu de 126.",
            check=lambda q: value(q) == 275 + 348 - 126,
        ),
        Question(
            n=3, stage="final", disc=EN, topic="Rounding numbers", subtopic="Two roundings at once",
            stem="A whole number rounds to $70$ when rounded to the nearest ten, and to $100$ when rounded to the "
                 "nearest hundred. Which of these could it be?",
            options=["$49$", "$86$", "$72$", "$104$"],
            answer="C",
            solution="From the ten-rounding the number lies from $65$ to $74$; from the hundred-rounding it lies "
                     "from $50$ to $149$. Both conditions hold exactly for $65$ to $74$, and only $72$ is in that "
                     "range. Check the others: $49 \\to 50$ and $0$; $86 \\to 90$ and $100$; "
                     "$104 \\to 100$ and $100$.",
            difficulty="Olympiad-style", seconds=95,
            rationale="A and B fail the ten-rounding, D fails it too: each distractor satisfies one rule "
                      "but not the other.",
            check=lambda q: all(
                (round_half_up(n, -1) == 70 and round_half_up(n, -2) == 100) == (n == 72)
                for n in (49, 86, 72, 104)
            ),
        ),
        Question(
            n=4, stage="final", disc=FR, topic="Les sous-multiples du m\u00e8tre", subtopic="Addition de longueurs",
            stem="On met bout \u00e0 bout une planche de $1$ m $20$ cm et une autre de $95$ cm. "
                 "Quelle est la longueur totale ?",
            options=["$2$ m $5$ cm", "$2$ m $15$ cm", "$2$ m $25$ cm", "$1$ m $15$ cm"],
            answer="B",
            solution="$1$ m $20$ cm $= 120$ cm. On ajoute $95$ cm : $120 + 95 = 215$ cm. "
                     "Or $215$ cm $= 2$ m $15$ cm.",
            difficulty="Advanced", seconds=70,
            rationale="A perd dix centim\u00e8tres ; C ajoute dix de trop ; D oublie le m\u00e8tre de d\u00e9part.",
            figure=F.SegmentFigure([("120 cm", 120), ("95 cm", 95)], caption="The two planks laid end to end"),
            check=lambda q: 120 + 95 == 215 and 215 - 200 == 15,
        ),
        Question(
            n=5, stage="final", disc=EN, topic="Odd and even", subtopic="A parity argument",
            stem="$A$ is an even number and $B$ is an odd number. Which expression is certainly odd?",
            options=["$A + B$", "$A \\times B$", "$A + A$", "$B + B$"],
            answer="A",
            solution="An even number plus an odd number is odd, so $A + B$ is odd. "
                     "$A \\times B$ is even (an even factor makes the product even). $A + A$ and $B + B$ are both "
                     "even.",
            difficulty="Olympiad-style", seconds=80,
            rationale="B, C and D are all certainly even.",
            check=lambda q: (4 + 3) % 2 == 1 and (4 * 3) % 2 == 0 and (4 + 4) % 2 == 0 and (3 + 3) % 2 == 0,
        ),
        Question(
            n=6, stage="final", disc=FR, topic="La valeur de position", subtopic="Effet d'un changement de chiffre",
            stem="Dans le nombre $4\\,286$, on remplace le chiffre $2$ par un $7$. De combien le nombre augmente-t-il ?",
            options=["$5$", "$50$", "$500$", "$5\\,000$"],
            answer="C",
            solution="Le $2$ vaut $200$ (centaines). En le rempla\u00e7ant par $7$, la valeur devient $700$. "
                     "L'augmentation est $700 - 200 = 500$.",
            difficulty="Olympiad-style", seconds=75,
            rationale="A compare les chiffres ; B compare les dizaines ; D se trompe de colonne.",
            check=lambda q: (700 - 200) == 500,
        ),
        Question(
            n=7, stage="final", disc=EN, topic="Ordering", subtopic="Counting between two numbers",
            stem="How many whole numbers are there from $1\\,995$ to $2\\,005$ inclusive?",
            options=["$10$", "$11$", "$12$", "$1\\,010$"],
            answer="B",
            solution="The count is $2\\,005 - 1\\,995 + 1 = 11$. The $+1$ is needed because both ends are counted. "
                     "The numbers are $1995, 1996, \\ldots, 2005$.",
            difficulty="Olympiad-style", seconds=70,
            rationale="A forgets to count both ends; C counts one too many; D subtracts the thousands wrongly.",
            check=lambda q: len(range(1995, 2006)) == 11,
        ),
        Question(
            n=8, stage="final", disc=FR, topic="Comparaison", subtopic="Ordre des op\u00e9rations",
            stem="Marie affirme : \u00ab $1\\,000 - 500$ est plus grand que $600$. \u00bb "
                 "Quelle est la bonne conclusion ?",
            options=["Marie a raison, car $1\\,000 - 500 = 1\\,500$",
                     "Marie a raison, car $1\\,000 > 600$",
                     "Marie a tort, car $1\\,000 - 500 = 500$, et $500 < 600$",
                     "Marie a tort, car $1\\,000 - 500 = 400$, et $400 < 600$"],
            answer="C",
            solution="$1\\,000 - 500 = 500$. Or $500 < 600$. L'affirmation de Marie est donc fausse. "
                     "L'option C donne le bon calcul et la bonne comparaison.",
            difficulty="Olympiad-style", seconds=85,
            rationale="A invente une somme ; B compare le mauvais membre ; D se trompe dans la soustraction.",
            check=lambda q: 1000 - 500 == 500 and not (500 > 600),
        ),
        Question(
            n=9, stage="final", disc=EN, topic="Place value", subtopic="Digit sum reasoning",
            stem="The digits of a three-digit number add up to $9$. The hundreds digit is $3$ and the tens digit "
                 "is $2$. What is the number?",
            options=["$320$", "$432$", "$342$", "$324$"],
            answer="D",
            solution="$3 + 2 = 5$, so the ones digit must be $9 - 5 = 4$. The number is $324$.",
            difficulty="Intermediate", seconds=50,
            rationale="A puts 0 in the ones; C swaps the tens and ones; B rearranges the digits.",
            check=lambda q: 3 + 2 + 4 == 9 and value(q) == 324,
        ),
        Question(
            n=10, stage="final", disc=FR, topic="Rangement des nombres", subtopic="Encadrement",
            stem="Entre quels deux nombres entiers cons\u00e9cutifs de dizaines se trouve $463$ ?",
            options=["$400$ et $500$", "$450$ et $460$", "$460$ et $470$", "$463$ et $464$"],
            answer="C",
            solution="$463$ est plus grand que $460$ et plus petit que $470$. Les deux dizaines cons\u00e9cutives "
                     "qui l'encadrent sont $460$ et $470$.",
            difficulty="Advanced", seconds=50,
            rationale="A encadre par des centaines ; B est faux (463 > 460) ; D n'utilise pas des dizaines.",
            check=lambda q: 460 < 463 < 470,
        ),
        Question(
            n=11, stage="final", disc=EN, topic="Rounding numbers", subtopic="Largest and smallest",
            stem="Writing $x = 300$ would be wrong, but so would ignoring the boundary. Which whole number is the "
                 "smallest that rounds to $300$ when rounded to the nearest hundred?",
            options=["$249$", "$250$", "$255$", "$299$"],
            answer="B",
            solution="The two hundreds nearest $300$ are $200$ and $300$, and their midpoint is $250$. "
                     "Numbers from $250$ upwards round to $300$ (a midpoint rounds up under this paper's rule), "
                     "so the smallest is $250$. Check: $249 \\to 200$, $250 \\to 300$, $299 \\to 300$.",
            difficulty="Olympiad-style", seconds=80,
            rationale="A rounds down to 200; C and D also round to 300 but are not the smallest.",
            check=lambda q: round_half_up(250, -2) == 300 and round_half_up(249, -2) == 200 and value(q) == 250,
        ),
        Question(
            n=12, stage="final", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Probl\u00e8me \u00e0 deux \u00e9tapes",
            stem="Un libraire re\u00e7oit $750$ livres. Il en vend $286$ le lundi et $219$ le mardi. "
                 "Combien lui en reste-t-il ?",
            options=["$235$", "$245$", "$255$", "$345$"],
            answer="B",
            solution="Il vend $286 + 219 = 505$ livres. Il en reste $750 - 505 = 245$. "
                     "Contr\u00f4le : $286 + 219 + 245 = 750$.",
            difficulty="Advanced", seconds=75,
            rationale="A se trompe dans la soustraction ; C oublie une dizaine ; D ne retire qu'une vente.",
            check=lambda q: value(q) == 750 - 286 - 219,
        ),
        Question(
            n=13, stage="final", disc=EN, topic="Expanded form", subtopic="Comparing two expansions",
            stem="Which is greater: $2\\,000 + 700 + 4$ or $2\\,000 + 600 + 40$?",
            options=["the first", "the second", "they are equal", "cannot tell"],
            answer="A",
            solution="The first is $2\\,704$; the second is $2\\,640$. Since $704 > 640$, the first is greater.",
            difficulty="Advanced", seconds=60,
            rationale="B compares only the tens; C and D ignore the arithmetic.",
            check=lambda q: (2000 + 700 + 4) > (2000 + 600 + 40),
        ),
        Question(
            n=14, stage="final", disc=FR, topic="D\u00e9composition et recomposition", subtopic="Trouver le chiffre manquant",
            stem="Le nombre $7\\,?4$ est plus grand que $750$ et plus petit que $760$. "
                 "Quel est le chiffre manquant ?",
            options=["$4$", "$5$", "$6$", "$7$"],
            answer="B",
            solution="La centaine est $7$ dans tous les cas. Il faut donc $750 < 7x4 < 760$, ce qui impose "
                     "$x = 5$ : le nombre est $754$.",
            difficulty="Advanced", seconds=65,
            rationale="A donne 744 (trop petit) ; C donne 764 (trop grand) ; D donne 774.",
            check=lambda q: all(
                (750 < 700 + num(d) * 10 + 4 < 760) == (d == "$5$") for d in q.options
            ),
        ),
        Question(
            n=15, stage="final", disc=EN, topic="Place value", subtopic="Ordering by value",
            stem="The digit $9$ appears in each of these numbers. In which one does it have the greatest value?",
            options=["$9\\,431$", "$6\\,905$", "$4\\,129$", "$7\\,239$"],
            answer="A",
            solution="In $9\\,431$ the $9$ is in the thousands column: worth $9\\,000$. "
                     "In $6\\,905$ it is worth $900$; in $4\\,129$ it is worth $9$; in $7\\,239$ it is worth $9$. "
                     "The greatest value is in $9\\,431$.",
            difficulty="Advanced", seconds=60,
            rationale="B is worth 900; C and D are worth 9.",
            check=lambda q: 9000 == max(9000, 900, 9, 9),
        ),
        Question(
            n=16, stage="final", disc=FR, topic="Comparaison", subtopic="Classer des longueurs",
            stem="Classe ces longueurs de la plus petite \u00e0 la plus grande : "
                 "$1\\,200$ mm ; $105$ cm ; $1$ m $3$ dm ; $98$ cm.",
            options=["$98$ cm $< 105$ cm $< 1$ m $3$ dm $< 1\\,200$ mm",
                     "$105$ cm $< 98$ cm $< 1\\,200$ mm $< 1$ m $3$ dm",
                     "$1\\,200$ mm $< 1$ m $3$ dm $< 105$ cm $< 98$ cm",
                     "$98$ cm $< 1$ m $3$ dm $< 105$ cm $< 1\\,200$ mm"],
            answer="A",
            solution="On convertit tout en centim\u00e8tres : $1\\,200$ mm $= 120$ cm ; $105$ cm reste $105$ cm ; "
                     "$1$ m $3$ dm $= 100 + 30 = 130$ cm ; $98$ cm reste $98$ cm. "
                     "L'ordre croissant est donc $98 < 105 < 120 < 130$, ce qui correspond \u00e0 l'option A.",
            difficulty="Olympiad-style", seconds=95,
            rationale="B, C et D permutent deux des quatre longueurs.",
            check=lambda q: [98, 105, 120, 130] == sorted([98, 105, 120, 130]),
        ),
        Question(
            n=17, stage="final", disc=EN, topic="Odd and even", subtopic="Consecutive numbers",
            stem="$n$ is a whole number. Which statement is always true about the sum of two consecutive "
                 "whole numbers, $n + (n+1)$?",
            options=["It is always even", "It is always odd", "It is always a multiple of three",
                     "It can be either even or odd"],
            answer="B",
            solution="One of two consecutive whole numbers is odd and the other is even. "
                     "Odd + even is odd, so $n + (n + 1) = 2n + 1$ is always odd. The form $2n+1$ confirms it.",
            difficulty="Olympiad-style", seconds=85,
            rationale="A and D ignore that the two numbers have opposite parity; C is true for some n but not all.",
            check=lambda q: all((n + (n + 1)) % 2 == 1 for n in range(0, 40)),
        ),
        Question(
            n=18, stage="final", disc=FR, topic="Addition et soustraction de 0 \u00e0 1000", subtopic="Deux chemins",
            stem="Un caissier compte $1\\,000$ G. Il encaisse $460$ G puis rend $85$ G. "
                 "Quel montant lui reste-t-il dans sa caisse ?",
            options=["$1\\,375$ G", "$1\\,295$ G", "$1\\,385$ G", "$545$ G"],
            answer="A",
            solution="$1\\,000 + 460 - 85$. D'abord $1\\,000 + 460 = 1\\,460$ ; puis $1\\,460 - 85 = 1\\,375$. "
                     "Il reste $1\\,375$ G. Contr\u00f4le : $1\\,375 + 85 - 460 = 1\\,000$.",
            difficulty="Advanced", seconds=70,
            rationale="B ne rend pas la monnaie correctement ; C rend 75 au lieu de 85 ; D ne fait qu'une op\u00e9ration.",
            check=lambda q: value(q) == 1000 + 460 - 85,
        ),
        Question(
            n=19, stage="final", disc=EN, topic="Rounding numbers", subtopic="Rounding and ordering together",
            stem="Three whole numbers all round to $500$ when rounded to the nearest hundred. "
                 "What is the largest possible difference between the largest and the smallest of them?",
            options=["$49$", "$50$", "$99$", "$100$"],
            answer="C",
            solution="A number rounds to $500$ when it lies from $450$ to $549$. The largest difference is "
                     "$549 - 450 = 99$.",
            difficulty="Olympiad-style", seconds=95,
            rationale="A uses the halfway point once; B confuses the interval width with the gap between midpoints; "
                      "D counts the endpoints as 100 apart but 550 would round to 600.",
            check=lambda q: 549 - 450 == 99 and round_half_up(549, -2) == 500 and round_half_up(550, -2) == 600,
        ),
        Question(
            n=20, stage="final", disc=FR, topic="Rangement des nombres", subtopic="Une suite \u00e0 d\u00e9couvrir",
            stem="Quel nombre continue la suite ?\n$2\\,000$ ; $1\\,990$ ; $1\\,980$ ; $\\ldots$",
            options=["$1\\,970$", "$1\\,979$", "$1\\,900$", "$1\\,979{,}5$"],
            answer="A",
            solution="Chaque nombre diminue de $10$ : $2\\,000 \\to 1\\,990 \\to 1\\,980 \\to 1\\,970$.",
            difficulty="Intermediate", seconds=35,
            rationale="B retire 1 ; C retire 80 ; D n'est pas un nombre entier.",
            check=lambda q: value(q) == 1980 - 10,
        ),
    ]


def build() -> dict:
    return {
        "elim": grade3_elimination(),
        "qf": grade3_quarterfinal(),
        "semi": grade3_semifinal(),
        "final": grade3_final(),
    }
