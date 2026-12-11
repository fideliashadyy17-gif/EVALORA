"""Abacus Mental Math Competition — Grade 1 (CI) — Phase 3, Semi-Final.

Twenty questions that reward efficient thinking: making ten, near doubles,
working backwards, and reasoning about patterns rather than counting one by one.
"""
import figures as F
from common import item
from comp_elimination import EN_N50, EN_A20, EN_S20, EN_SHAPE, EN_N100, FR_10

PHASE = "Semi-Final"
DIFF = "hard"


def items():
    out = []
    n = [0]

    def add(aoc, topic, subtopic, skill,
            prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure=None, counts=None):
        n[0] += 1
        it = item(f"G1-C-SF-{n[0]:02d}", aoc, topic, subtopic, skill, DIFF,
                  prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure)
        if counts is not None:
            it["figure_counts"] = counts
        out.append(it)

    # 1 — near doubles (English AOC 2)
    add(EN_A20, EN_A20, "Using a double to add one more",
        "Derive a near double from a known double.",
        "You know that 7 + 7 = 14. What is 7 + 8?",
        "Tu sais que 7 + 7 = 14. Combien font 7 + 8 ?",
        ["14", "15", "16", "21"], ["14", "15", "16", "21"], 1,
        "8 is one more than 7, so 7 + 8 is one more than 7 + 7. 14 + 1 = 15.",
        "8 vaut un de plus que 7, donc 7 + 8 vaut un de plus que 7 + 7. 14 + 1 = 15.")

    # 2 — making ten (English AOC 2)
    add(EN_A20, EN_A20, "Making ten to add",
        "Choose the split that makes a ten.",
        "In which sum can you split 8 into 1 and 7 to make ten first?",
        "Dans quelle somme peux-tu décomposer 8 en 1 et 7 pour faire dix d'abord ?",
        ["9 + 9", "9 + 1", "9 + 8", "8 + 8"],
        ["9 + 9", "9 + 1", "9 + 8", "8 + 8"], 2,
        "9 + 8 can be done by splitting 8 into 1 and 7: 9 + 1 = 10, then 10 + 7 = 17. "
        "9 + 9 and 8 + 8 are doubles, and 9 + 1 is already a ten.",
        "9 + 8 se calcule en décomposant 8 en 1 et 7 : 9 + 1 = 10, puis 10 + 7 = 17. "
        "9 + 9 et 8 + 8 sont des doubles, et 9 + 1 fait déjà dix.")

    # 3 — working backwards (English AOC 3)
    add(EN_S20, EN_S20, "Working backwards from a result",
        "Find what was taken away when the start and the result are known.",
        "A number has 5 taken away and the answer is 8. What was the number?",
        "On enlève 5 à un nombre et le résultat est 8. Quel était ce nombre ?",
        ["3", "13", "12", "40"], ["3", "13", "12", "40"], 1,
        "Add back what was taken away: 8 + 5 = 13. Check: 13 - 5 = 8.",
        "On rajoute ce qui a été enlevé : 8 + 5 = 13. Vérifie : 13 - 5 = 8.")

    # 4 — odd/even reasoning (English AOC 1)
    add(EN_N50, EN_N50, "Odd and even totals",
        "Reason about the parity of a sum without calculating it.",
        "Two odd numbers are added together. Is the total odd or even?",
        "On additionne deux nombres impairs. Le total est-il impair ou pair ?",
        ["Always odd", "Always even", "Sometimes odd, sometimes even", "It is always zero"],
        ["Toujours impair", "Toujours pair", "Parfois impair, parfois pair", "Toujours zéro"], 1,
        "Every odd number is one more than an even number. Adding two odd numbers collects "
        "the two leftover ones into another pair, so the total is even. Try it: 3 + 5 = 8, "
        "7 + 9 = 16.",
        "Tout nombre impair vaut un de plus qu'un nombre pair. En additionnant deux impairs, "
        "les deux unités restantes forment une paire, donc le total est pair. Exemple : "
        "3 + 5 = 8, 7 + 9 = 16.")

    # 5 — comparing with a sum on both sides (English AOC 5)
    add(EN_N100, EN_N100, "Comparing a sum with a number",
        "Decide which of two expressions is greater when one is a sum.",
        "Which of these two sums is greater?",
        "Laquelle de ces deux sommes est la plus grande ?",
        ["30 + 6", "36 + 1", "They are equal", "It cannot be decided"],
        ["30 + 6", "36 + 1", "Ils sont égaux", "On ne peut pas décider"], 1,
        "30 + 6 = 36 and 36 + 1 = 37. 37 is greater than 36, so 36 + 1 is greater.",
        "30 + 6 = 36 et 36 + 1 = 37. 37 est plus grand que 36, donc 36 + 1 est plus grand.")

    # 6 — pattern with a hidden rule (English AOC 5: counting in tens)
    add(EN_N100, EN_N100, "A pattern going down in tens",
        "Continue a sequence that goes down in tens.",
        "What comes next: 95, 85, 75, ...?",
        "Quel nombre vient ensuite : 95, 85, 75, ... ?",
        ["70", "65", "60", "74"], ["70", "65", "60", "74"], 1,
        "Each number is 10 less than the one before. 75 - 10 = 65. The ones digit stays 5.",
        "Chaque nombre vaut 10 de moins que le précédent. 75 - 10 = 65. Le chiffre des "
        "unités reste 5.")

    # 7 — two-step story with a comparison (English AOC 3)
    add(EN_S20, EN_S20, "Two steps then a comparison",
        "Combine a take-away with a comparison.",
        "Ben has 16 marbles and gives 7 of them away. Ama has 12 marbles. Who has more now?",
        "Ben a 16 billes et en donne 7. Ama a 12 billes. Qui en a le plus maintenant ?",
        ["Ben", "Ama", "They have the same", "Neither has any"],
        ["Ben", "Ama", "Ils en ont autant", "Aucun n'en a"], 1,
        "Ben keeps 16 - 7 = 9 marbles. Ama has 12, and 12 is more than 9, so Ama has more.",
        "Ben garde 16 - 7 = 9 billes. Ama en a 12, et 12 est plus que 9, donc Ama en a plus.")

    # 8 — a figure whose count must be inferred (English AOC 1 & 2)
    add(EN_A20, EN_A20, "How many more to make twenty",
        "Find the complement of a set to a given total, from a figure.",
        "The picture shows red counters. How many more counters are needed to make 20 in total?",
        "L'image montre des jetons rouges. Combien de jetons faut-il encore pour en avoir "
        "20 en tout ?",
        ["7", "8", "9", "12"], ["7", "8", "9", "12"], 0,
        "There are 13 counters: 4, 4, 4 and 1. To reach 20, count on from 13: 14, 15, 16, "
        "17, 18, 19, 20 is 7 more.",
        "Il y a 13 jetons : 4, 4, 4 et 1. Pour arriver à 20, compte à partir de 13 : "
        "cela fait 7 de plus.",
        F.dots([4, 4, 4, 1]), counts=[13])

    # 9 — shape properties under composition (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "Two shapes joined",
        "Predict the outline made by joining two identical squares along one side.",
        "Two identical squares are placed side by side, touching along one whole side. "
        "What shape do the two squares make together?",
        "Deux carrés identiques sont placés côte à côte et se touchent sur tout un côté. "
        "Quelle forme forment-ils ensemble ?",
        ["A rectangle", "A circle", "A triangle", "A square"],
        ["Un rectangle", "Un cercle", "Un triangle", "Un carré"], 0,
        "Each square has four equal sides. Joined along one whole side, the outside "
        "outline is twice as long as it is tall, with four square corners and two long "
        "and two short sides. That outline is a rectangle.",
        "Chaque carré a quatre côtés égaux. Collés sur tout un côté, le contour extérieur "
        "est deux fois plus long que haut, avec quatre angles droits, deux côtés longs et "
        "deux côtés courts : c'est un rectangle.")

    # 10 — number line reasoning to 100 (English AOC 5)
    add(EN_N100, EN_N100, "Which tick comes next",
        "Continue a tens pattern on a marked number line.",
        "The line counts in tens. The last labelled tick is 70. Which number is the next "
        "tick after it?",
        "La droite compte de dix en dix. Le dernier repère étiqueté est 70. Quel nombre "
        "vient au repère suivant ?",
        ["71", "80", "75", "60"], ["71", "80", "75", "60"], 1,
        "Counting in tens from 70, the next tick is 70 + 10 = 80. The 71 would be one "
        "small step further, not a whole tick.",
        "En comptant de dix en dix à partir de 70, le repère suivant est 70 + 10 = 80. "
        "71 serait un petit pas, pas un repère entier.",
        F.number_lines([F.number_line_line("", 100,
            [(0, 0), (10, 10), (20, 20), (30, 30), (40, 40), (50, 50), (60, 60),
             (70, 70), (80, None), (90, None), (100, None)])]))

    # 11 — place value puzzle (English AOC 5)
    add(EN_N100, EN_N100, "A number from clues",
        "Build a two-digit number from two statements about its digits.",
        "I am a two-digit number. My tens digit is 4 and my ones digit is 2 more than my "
        "tens digit. Which number am I?",
        "Je suis un nombre à deux chiffres. Mon chiffre des dizaines est 4 et mon chiffre "
        "des unités vaut 2 de plus que celui des dizaines. Quel nombre suis-je ?",
        ["42", "24", "46", "64"], ["42", "24", "46", "64"], 2,
        "The tens digit is 4. The ones digit is 4 + 2 = 6. So the number is 46.",
        "Le chiffre des dizaines est 4. Le chiffre des unités vaut 4 + 2 = 6. "
        "Le nombre est donc 46.")

    # 12 — subtraction crossing a ten, two steps (English AOC 3)
    add(EN_S20, EN_S20, "Two take-aways in one number",
        "Subtract two single digits from a two-digit number in a sensible order.",
        "What is 20 - 3 - 4?",
        "Combien font 20 - 3 - 4 ?",
        ["11", "12", "13", "27"], ["11", "12", "13", "27"], 2,
        "Take the 3 first: 20 - 3 = 17. Then take the 4: 17 - 4 = 13. "
        "Equivalently 3 + 4 = 7, and 20 - 7 = 13.",
        "Enlève d'abord 3 : 20 - 3 = 17. Puis enlève 4 : 17 - 4 = 13. "
        "De même, 3 + 4 = 7 et 20 - 7 = 13.")

    # 13 — comparing sets by matching (English AOC 5 / visual)
    add(EN_N100, EN_N100, "Which group has more, by counting on",
        "Compare two large sets efficiently rather than counting each fully.",
        "Group A and group B are shown. Which group has more?",
        "Le groupe A et le groupe B sont montrés. Quel groupe en a le plus ?",
        ["Group A", "Group B", "They have the same number", "Neither group has any"],
        ["Le groupe A", "Le groupe B", "Ils ont le même nombre", "Aucun groupe n'en a"],
        0,
        "Group A has 4 columns of 4, so 4 + 4 + 4 + 4 = 16. Group B has 4, 4, 4 and 3, so "
        "15. 16 is more than 15, so group A has more.",
        "Le groupe A a 4 colonnes de 4, donc 4 + 4 + 4 + 4 = 16. Le groupe B a 4, 4, 4 et 3, "
        "donc 15. 16 est plus que 15, donc le groupe A en a plus.",
        F.dot_groups([("Group A", [4, 4, 4, 4]), ("Group B", [4, 4, 4, 3])]))

    # 14 — shape counting in a design (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "How many squares in a design",
        "Count squares of more than one size inside a figure.",
        "A big square is drawn and one line divides it into two equal rectangles. "
        "How many squares can you see altogether in that drawing?",
        "On dessine un grand carré et une ligne le partage en deux rectangles égaux. "
        "Combien de carrés voit-on en tout dans ce dessin ?",
        ["1", "2", "3", "4"], ["1", "2", "3", "4"], 0,
        "The two halves are rectangles, not squares, because one side is twice the other. "
        "Only the original big square is a square, so there is one.",
        "Les deux moitiés sont des rectangles, pas des carrés, car un côté vaut le double "
        "de l'autre. Seul le grand carré de départ est un carré : il y en a un.")

    # 15 — efficient addition of three numbers (English AOC 2)
    add(EN_A20, EN_A20, "Finding the pair that makes ten",
        "Choose the order of addition that makes the work easy.",
        "What is 7 + 6 + 3?",
        "Combien font 7 + 6 + 3 ?",
        ["15", "16", "17", "19"], ["15", "16", "17", "19"], 1,
        "Look for a pair that makes ten: 7 + 3 = 10, then add the 6 to get 16.",
        "Cherche une paire qui fait dix : 7 + 3 = 10, puis ajoute 6 pour obtenir 16.")

    # 16 — before and after in a tens sequence (English AOC 5)
    add(EN_N100, EN_N100, "The number between two tens",
        "Name the number that lies between two consecutive multiples of ten.",
        "Which number lies between 50 and 60?",
        "Quel nombre se trouve entre 50 et 60 ?",
        ["45", "55", "65", "5"], ["45", "55", "65", "5"], 1,
        "Counting in ones from 50 leads to 55 before reaching 60. So 55 lies between them. "
        "45 is below both and 65 above both.",
        "En comptant de un en un à partir de 50, on arrive à 55 avant 60. Donc 55 se "
        "trouve entre les deux. 45 est en dessous et 65 au-dessus.")

    # 17 — reasoning about zero (English AOC 3)
    add(EN_S20, EN_S20, "A number with nothing taken",
        "Recognise when a subtraction leaves the same number.",
        "Which of these always leaves the number unchanged?",
        "Laquelle de ces opérations laisse toujours le nombre inchangé ?",
        ["Taking away 1", "Taking away the number itself", "Taking away 0",
         "Taking away 10"],
        ["Enlever 1", "Enlever le nombre lui-même", "Enlever 0", "Enlever 10"], 2,
        "Taking away nothing cannot change a number, so subtracting 0 always leaves it "
        "unchanged. Taking away the number itself leaves 0, which is a change.",
        "Enlever rien ne peut changer un nombre : soustraire 0 le laisse toujours "
        "inchangé. Enlever le nombre lui-même donne 0, ce qui est un changement.")

    # 18 — using a hundred chart mentally (English AOC 5)
    add(EN_N100, EN_N100, "Moving on a hundred chart",
        "Use the layout of a hundred chart to find a number one row below.",
        "On a hundred chart, one step down from a number adds ten. Starting at 47, "
        "which number is one step down?",
        "Sur un tableau des nombres jusqu'à 100, un pas vers le bas ajoute dix. "
        "En partant de 47, quel nombre est un pas en dessous ?",
        ["48", "57", "37", "77"], ["48", "57", "37", "77"], 1,
        "One step down adds ten: 47 + 10 = 57. One step right would add one, giving 48.",
        "Un pas vers le bas ajoute dix : 47 + 10 = 57. Un pas vers la droite aurait "
        "ajouté un, donnant 48.")

    # 19 — French AOC strand: la famille du nombre / avant-après (0-10)
    add(FR_10, "Numbers up to 10", "The number between two numbers",
        "Identify the number just before and just after within 0-10.",
        "What comes between 6 and 8?",
        "Quel nombre se trouve entre 6 et 8 ?",
        ["5", "7", "9", "68"], ["5", "7", "9", "68"], 1,
        "Counting on from 6 gives 7, then 8. So 7 lies between them.",
        "En comptant après 6, on obtient 7, puis 8. Le nombre 7 est donc entre les deux.")

    # 20 — elimination thinking with a figure (English AOC 1)
    add(EN_N50, EN_N50, "Which is not the same",
        "Identify the odd one out among representations of a number.",
        "Three of these describe the same number. Which one does NOT?",
        "Trois de ces propositions décrivent le même nombre. Laquelle est DIFFÉRENTE ?",
        ["30 + 4", "Three tens and four ones", "34", "40 + 3"],
        ["30 + 4", "Trois dizaines et quatre unités", "34", "40 + 3"], 3,
        "30 + 4, three tens and four ones, and 34 all give 34. But 40 + 3 = 43, "
        "which is a different number.",
        "30 + 4, trois dizaines et quatre unités, et 34 donnent tous 34. Mais 40 + 3 = 43, "
        "qui est un autre nombre.")

    return out
