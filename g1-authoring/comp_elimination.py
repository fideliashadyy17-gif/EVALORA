"""Abacus Mental Math Competition — Grade 1 (CI) — Phase 1, Elimination.

Twenty questions that a Grade 1 child with solid foundations can attempt.
Difficulty band: easy, with two or three that require one step of thought
rather than recall.

AOC strands drawn on (both submitted Grade 1 AOCs, see AOC_EN / AOC_FR):
N50    Numbers up to 50        (English AOC 1)
A20    Addition up to 20       (English AOC 2)
S20    Subtraction within 20   (English AOC 3)
SHAPE  Shapes and Patterns     (English AOC 4)
N100   Numbers up to 100       (English AOC 5)
FR10   Les nombres de 0 a 10   (French AOC)
"""
import figures as F
from common import item

PHASE = "Elimination"
DIFF = "easy"

EN = "English Mathematics — Grade 1 (CI)"
FR = "Mathématiques en français — Grade 1 (CI)"

EN_N50 = "Numbers up to 50"
EN_A20 = "Addition up to 20"
EN_S20 = "Subtraction within 20"
EN_SHAPE = "Shapes and Patterns"
EN_N100 = "Numbers up to 100"
FR_10 = "Les nombres de 0 à 10"


def items():
    out = []
    n = [0]

    def add(aoc, topic, subtopic, skill,
            prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure=None, counts=None):
        n[0] += 1
        it = item(f"G1-C-ELI-{n[0]:02d}", aoc, topic, subtopic, skill, DIFF,
                  prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure)
        if counts is not None:
            it["figure_counts"] = counts
        out.append(it)

    # 1 — counting a set of counters (English AOC 1: counting, number names)
    add(EN_N50, EN_N50, "Counting a set and naming the number",
        "Count a set of objects and read the matching number name.",
        "Count the dots in the picture. How many dots are there?",
        "Compte les points de l'image. Combien y a-t-il de points ?",
        ["23", "24", "22", "25"], ["23", "24", "22", "25"], 1,
        "Count in twos along the top row, then add the rest: 10 in the first two "
        "columns, 20 in the first four, and 4 more in the last column. 20 + 4 = 24.",
        "Compte les colonnes pleines : les quatre premières donnent 20 points, la "
        "dernière en ajoute 4. 20 + 4 = 24.",
        F.dots([5, 5, 5, 5, 4]), counts=[24])

    # 2 — before / after (English AOC 1: before, after, between)
    add(EN_N50, EN_N50, "The number just before",
        "Name the number that comes immediately before a given number.",
        "Which number comes just before 30?",
        "Quel nombre vient juste avant 30 ?",
        ["31", "29", "20", "32"], ["31", "29", "20", "32"], 1,
        "Counting backwards from 30: 29 comes first. So the number just before 30 is 29.",
        "En comptant à rebours à partir de 30 : 29 vient en premier. Le nombre juste avant 30 est 29.")

    # 3 — addition with zero (English AOC 2: adding zero)
    add(EN_A20, EN_A20, "Adding zero",
        "Recognise that adding zero does not change a number.",
        "What is 17 + 0?",
        "Combien font 17 + 0 ?",
        ["0", "17", "18", "70"], ["0", "17", "18", "70"], 1,
        "Adding zero means adding nothing at all, so the number stays the same. 17 + 0 = 17.",
        "Ajouter zéro, c'est n'ajouter rien du tout : le nombre ne change pas. 17 + 0 = 17.")

    # 4 — subtraction of a number from itself (English AOC 3)
    add(EN_S20, EN_S20, "Subtracting a number from itself",
        "Recognise that a number taken from itself leaves nothing.",
        "A basket holds 14 oranges. All 14 are taken out. How many oranges are left in the basket?",
        "Un panier contient 14 oranges. On retire les 14 oranges. Combien d'oranges reste-t-il dans le panier ?",
        ["14", "0", "1", "28"], ["14", "0", "1", "28"], 1,
        "Taking all 14 oranges out leaves nothing behind. A number minus the same number is always zero.",
        "En retirant les 14 oranges, il ne reste rien. Un nombre moins ce même nombre donne toujours zéro.")

    # 5 — comparison with a figure (English AOC 1: comparing numbers)
    add(EN_N50, EN_N50, "Comparing two sets",
        "Compare two sets of objects and say which is smaller.",
        "Two children drew dots. Look at group A and group B. Which group has FEWER dots?",
        "Deux enfants ont dessiné des points. Regarde le groupe A et le groupe B. Quel groupe a MOINS de points ?",
        ["Group A", "Group B", "They have the same number", "There are no dots"],
        ["Le groupe A", "Le groupe B", "Ils ont le même nombre", "Il n'y a pas de points"], 0,
        "Group A has 8 dots and group B has 11 dots. 8 is less than 11, so group A has fewer.",
        "Le groupe A a 8 points et le groupe B a 11 points. 8 est plus petit que 11, donc le groupe A en a moins.",
        F.dot_groups([("Group A", [3, 3, 2]), ("Group B", [4, 4, 3])]))

    # 6 — adding one (English AOC 2: adding one)
    add(EN_A20, EN_A20, "Adding one",
        "Use the fact that adding one gives the next number.",
        "What number comes just after 26?",
        "Quel nombre vient juste après 26 ?",
        ["25", "27", "36", "16"], ["25", "27", "36", "16"], 1,
        "The number just after 26 is one more than 26. 26 + 1 = 27.",
        "Le nombre juste après 26 vaut un de plus que 26. 26 + 1 = 27.")

    # 7 — tens and ones (English AOC 1: place value)
    add(EN_N50, EN_N50, "Tens and ones",
        "Read the tens and the ones in a two-digit number.",
        "In the number 34, how many tens are there?",
        "Dans le nombre 34, combien y a-t-il de dizaines ?",
        ["4", "3", "34", "7"], ["4", "3", "34", "7"], 1,
        "34 is made of 3 tens and 4 ones, because 30 + 4 = 34. So there are 3 tens.",
        "34 est formé de 3 dizaines et 4 unités, car 30 + 4 = 34. Il y a donc 3 dizaines.")

    # 8 — number line addition (English AOC 2)
    add(EN_A20, EN_A20, "Adding on a number line",
        "Read a number line and use it to add.",
        "The number line shows 7 and then 4 more steps. Which number do we reach?",
        "La droite numérique montre 7 puis 4 pas de plus. Quel nombre atteint-on ?",
        ["10", "11", "12", "14"], ["10", "11", "12", "14"], 1,
        "Each step of one moves right by 1. Four steps from 7 land on 11, because 7 + 4 = 11.",
        "Chaque pas de un avance de 1 vers la droite. Quatre pas à partir de 7 arrivent sur 11, car 7 + 4 = 11.",
        F.number_lines([F.number_line_line("", 15,
            [(0, 0), (1, 1), (2, 2), (3, 3), (4, 4), (5, 5), (6, 6), (7, 7), (8, 8), (9, 9),
             (10, 10), (11, None), (12, 12), (13, 13), (14, 14), (15, 15)])]))

    # 9 — shapes (English AOC 4: straight and curved lines)
    add(EN_SHAPE, EN_SHAPE, "Straight and curved lines",
        "Decide which shape is made only of straight lines.",
        "Which of these shapes is made using only straight lines?",
        "Laquelle de ces formes est dessinée uniquement avec des lignes droites ?",
        ["A circle", "A triangle", "A ball", "A round plate"],
        ["Un cercle", "Un triangle", "Un ballon", "Une assiette ronde"], 1,
        "A triangle has three straight sides and no curve. A circle, a ball and a round "
        "plate are all curved all the way round.",
        "Un triangle a trois côtés droits et aucune courbe. Un cercle, un ballon et une "
        "assiette ronde sont entièrement courbes.")

    # 10 — ordering (English AOC 1: comparing numbers, smaller/bigger)
    add(EN_N50, EN_N50, "Ordering three numbers",
        "Order three two-digit numbers from smallest to largest.",
        "Which list shows the numbers in order from smallest to largest?",
        "Quelle liste montre les nombres du plus petit au plus grand ?",
        ["45, 38, 41", "38, 41, 45", "41, 45, 38", "45, 41, 38"],
        ["45, 38, 41", "38, 41, 45", "41, 45, 38", "45, 41, 38"], 1,
        "Compare the tens first. 38 begins with 3, while 41 and 45 begin with 4, so 38 is "
        "the smallest. Of 41 and 45, 41 is smaller. So the order is 38, 41, 45.",
        "Compare d'abord les dizaines : 38 commence par 3, donc 38 est le plus petit. "
        "Entre 41 et 45, 41 est plus petit. L'ordre est donc 38, 41, 45.")

    # 11 — counting by tens (English AOC 5: counting in tens)
    add(EN_N100, EN_N100, "Counting in tens",
        "Continue a sequence that goes up in tens.",
        "Count in tens: 10, 20, 30, 40, ... Which number comes next?",
        "Compte de dix en dix : 10, 20, 30, 40, ... Quel nombre vient ensuite ?",
        ["41", "45", "50", "60"], ["41", "45", "50", "60"], 2,
        "Counting in tens adds 10 each time. 40 + 10 = 50.",
        "Compter de dix en dix ajoute 10 chaque fois. 40 + 10 = 50.")

    # 12 — subtracting on a number line (English AOC 3)
    add(EN_S20, EN_S20, "Subtracting on a number line",
        "Use a number line to subtract a single digit.",
        "Start at 15 on the number line and move 6 steps to the left. Where do you land?",
        "Pars de 15 sur la droite numérique et avance de 6 pas vers la gauche. Où arrives-tu ?",
        ["8", "9", "10", "21"], ["8", "9", "10", "21"], 1,
        "Moving left means taking away. Six from 15 gives 9, because 15 - 6 = 9. "
        "Check: 9 + 6 = 15.",
        "Aller vers la gauche, c'est enlever. Six de 15 donne 9, car 15 - 6 = 9. "
        "Vérifie : 9 + 6 = 15.",
        F.number_lines([F.number_line_line("", 20,
            [(t, None if t == 9 else t) for t in range(0, 21, 1)])]))

    # 13 — doubles (English AOC 2: doubles)
    add(EN_A20, EN_A20, "Adding a double",
        "Recall a double within 20.",
        "What is 6 + 6?",
        "Combien font 6 + 6 ?",
        ["6", "11", "12", "13"], ["6", "11", "12", "13"], 2,
        "A double means the same number added to itself. 6 + 6 = 12.",
        "Un double, c'est le même nombre ajouté à lui-même. 6 + 6 = 12.")

    # 14 — same size / same shape (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "Same shape",
        "Recognise two shapes that are the same even when turned.",
        "Two shapes have the same shape and the same size but one is turned round. "
        "Which pair could that be?",
        "Deux formes ont la même forme et la même taille, mais l'une est tournée. "
        "Quel couple est-ce ?",
        ["A small square and a big square", "A square and a square",
         "A circle and a square", "A triangle and a circle"],
        ["Un petit carré et un grand carré", "Un carré et un carré",
         "Un cercle et un carré", "Un triangle et un cercle"], 1,
        "Turing a shape does not change its shape or its size. Two squares of the same "
        "size have the same shape and the same size. A small square and a big square "
        "are the same shape but not the same size.",
        "Tourner une forme ne change ni sa forme ni sa taille. Deux carrés de même "
        "taille ont la même forme et la même taille. Un petit carré et un grand carré "
        "ont la même forme mais pas la même taille.")

    # 15 — naming numbers (English AOC 1)
    add(EN_N50, EN_N50, "Reading a number name",
        "Match a written number name to its numeral.",
        "Which number is 'forty-two'?",
        "Quel nombre est « quarante-deux » ?",
        ["24", "42", "40", "44"], ["24", "42", "40", "44"], 1,
        "Forty-two means 4 tens and 2 ones: 40 + 2 = 42. 24 would be twenty-four.",
        "Quarante-deux, c'est 4 dizaines et 2 unités : 40 + 2 = 42. "
        "24 se lirait vingt-quatre.")

    # 16 — between (English AOC 1)
    add(EN_N50, EN_N50, "The number between",
        "Name the number that lies between two given numbers.",
        "Which number comes between 19 and 21?",
        "Quel nombre se trouve entre 19 et 21 ?",
        ["18", "20", "22", "19"], ["18", "20", "22", "19"], 1,
        "Counting on from 19: 20, then 21. So 20 sits between 19 and 21.",
        "En comptant après 19 : 20, puis 21. Le nombre 20 est donc entre 19 et 21.")

    # 17 — story subtraction (English AOC 3: story sums)
    add(EN_S20, EN_S20, "A story sum about taking away",
        "Solve a simple take-away story and choose the right operation.",
        "There are 18 children in the yard. 7 go inside. How many children stay in the yard?",
        "Il y a 18 enfants dans la cour. 7 enfants entrent. Combien d'enfants restent dans la cour ?",
        ["25", "11", "12", "9"], ["25", "11", "12", "9"], 1,
        "Children leave, so we take away. 18 - 7 = 11. Check: 11 + 7 = 18.",
        "Des enfants s'en vont, donc on enlève. 18 - 7 = 11. Vérifie : 11 + 7 = 18.")

    # 18 — shape counting from an arrangement (English AOC 4: draw shapes with objects)
    add(EN_SHAPE, EN_SHAPE, "Counting the parts of a shape",
        "Recognise how many straight sides a triangle has.",
        "How many straight sides does a triangle have?",
        "Combien de côtés droits a un triangle ?",
        ["2", "3", "4", "1"], ["2", "3", "4", "1"], 1,
        "A triangle is named for its three corners and has three straight sides. "
        "Tri means three.",
        "Un triangle doit son nom à ses trois sommets et a trois côtés droits. "
        "Tri veut dire trois.")

    # 19 — tens and ones, figure (English AOC 1, visual)
    add(EN_N50, EN_N50, "Building a number from tens and ones",
        "Read a tens-and-ones picture and name the number it shows.",
        "Each tall column is one ten. Each single dot is one. Which number do the dots show?",
        "Chaque colonne haute représente une dizaine. Chaque point seul représente une unité. "
        "Quel nombre les points montrent-ils ?",
        ["22", "31", "13", "40"], ["22", "31", "13", "40"], 1,
        "There are 3 columns of ten, which make 30, and 1 single dot. 30 + 1 = 31.",
        "Il y a 3 colonnes de dix, ce qui fait 30, et 1 point seul. 30 + 1 = 31.",
        F.dots([10, 10, 10, 1]), counts=[31])

    # 20 — subtracting zero (English AOC 3)
    add(EN_S20, EN_S20, "Subtracting zero",
        "Recognise that subtracting zero leaves a number unchanged.",
        "What is 19 - 0?",
        "Combien font 19 - 0 ?",
        ["19", "0", "20", "18"], ["19", "0", "20", "18"], 0,
        "Taking away nothing leaves the same number. 19 - 0 = 19.",
        "Enlever rien laisse le même nombre. 19 - 0 = 19.")

    return out
