"""Abacus Mental Math Competition — Grade 1 (CI) — Phase 2, Quarter-Final.

Twenty questions that require applying a taught idea rather than recalling it:
one combining step, a comparison that must be justified, or a shape property
that has to be reasoned about rather than named.
"""
import figures as F
from common import item
from comp_elimination import EN_N50, EN_A20, EN_S20, EN_SHAPE, EN_N100, FR_10

PHASE = "Quarter-Final"
DIFF = "medium"


def items():
    out = []
    n = [0]

    def add(aoc, topic, subtopic, skill,
            prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure=None, counts=None):
        n[0] += 1
        it = item(f"G1-C-QF-{n[0]:02d}", aoc, topic, subtopic, skill, DIFF,
                  prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure)
        if counts is not None:
            it["figure_counts"] = counts
        out.append(it)

    # 1 — addition of a single digit to a double digit (English AOC 2)
    add(EN_A20, EN_A20, "Adding a single digit to a double-digit number",
        "Add a single digit to a two-digit number, crossing ten.",
        "What is 8 + 7?",
        "Combien font 8 + 7 ?",
        ["13", "14", "15", "16"], ["13", "14", "15", "16"], 2,
        "Make ten first: 8 needs 2 to reach 10, and 7 is 2 and 5. So 8 + 7 = 10 + 5 = 15.",
        "Fais d'abord dix : il manque 2 à 8 pour atteindre 10, et 7 vaut 2 et 5. "
        "Donc 8 + 7 = 10 + 5 = 15.")

    # 2 — missing addend (English AOC 2)
    add(EN_A20, EN_A20, "Finding the missing addend",
        "Find the unknown in a simple addition sentence.",
        "9 + ? = 15. Which number belongs in the box?",
        "9 + ? = 15. Quel nombre va dans la case ?",
        ["5", "6", "7", "24"], ["5", "6", "7", "24"], 1,
        "Count on from 9 to 15: 10, 11, 12, 13, 14, 15 is 6 steps. So the box holds 6. "
        "Check: 9 + 6 = 15.",
        "Compte à partir de 9 jusqu'à 15 : cela fait 6 pas. La case contient donc 6. "
        "Vérifie : 9 + 6 = 15.")

    # 3 — tens and ones of a bigger number (English AOC 5)
    add(EN_N100, EN_N100, "Tens and ones up to 100",
        "Split a two-digit number into tens and ones.",
        "Which number is the same as 7 tens and 0 ones?",
        "Quel nombre est égal à 7 dizaines et 0 unités ?",
        ["7", "70", "17", "77"], ["7", "70", "17", "77"], 1,
        "7 tens make 70, and 0 ones add nothing. 70 + 0 = 70. The number 7 alone is seven "
        "ones, not seven tens.",
        "7 dizaines font 70, et 0 unité n'ajoute rien. 70 + 0 = 70. Le nombre 7 seul "
        "représente sept unités, pas sept dizaines.")

    # 4 — subtraction crossing ten (English AOC 3)
    add(EN_S20, EN_S20, "Subtracting a single digit from a double digit",
        "Subtract a single digit from a two-digit number, crossing ten.",
        "What is 16 - 9?",
        "Combien font 16 - 9 ?",
        ["6", "7", "8", "25"], ["6", "7", "8", "25"], 1,
        "Take 6 first to reach 10, leaving 3 more to take. 16 - 6 = 10, then 10 - 3 = 7. "
        "Check: 7 + 9 = 16.",
        "Enlève d'abord 6 pour arriver à 10 ; il reste 3 à enlever. 16 - 6 = 10, "
        "puis 10 - 3 = 7. Vérifie : 7 + 9 = 16.")

    # 5 — comparison with a reason (English AOC 5)
    add(EN_N100, EN_N100, "Comparing two-digit numbers",
        "Compare two numbers that differ only in the ones digit.",
        "Which number is greater than 64?",
        "Quel nombre est plus grand que 64 ?",
        ["63", "46", "64", "65"], ["63", "46", "64", "65"], 3,
        "Both 64 and 65 have 6 tens. 65 has 5 ones and 64 has 4 ones, and 5 is more than 4, "
        "so 65 is greater. 63 has fewer ones, and 46 has fewer tens.",
        "64 et 65 ont tous deux 6 dizaines. 65 a 5 unités et 64 en a 4 ; comme 5 est plus "
        "grand que 4, 65 est plus grand. 63 a moins d'unités, et 46 a moins de dizaines.")

    # 6 — pattern rule (English AOC 5: counting in tens, patterns)
    add(EN_N100, EN_N100, "A pattern that goes up in tens then ones",
        "Find the rule in a sequence that mixes tens and ones steps.",
        "What comes next: 25, 35, 45, 55, ...?",
        "Quel nombre vient ensuite : 25, 35, 45, 55, ... ?",
        ["56", "60", "65", "66"], ["56", "60", "65", "66"], 2,
        "Each number is 10 more than the one before: 55 + 10 = 65. The ones digit stays 5 "
        "and the tens digit goes up by one.",
        "Chaque nombre vaut 10 de plus que le précédent : 55 + 10 = 65. Le chiffre des "
        "unités reste 5 et celui des dizaines augmente de un.")

    # 7 — a story with two steps (English AOC 3: story sum)
    add(EN_S20, EN_S20, "A two-step story sum",
        "Take away twice in the same story and track what is left.",
        "A shop has 20 pencils. 6 are sold in the morning and 5 in the afternoon. "
        "How many pencils are left?",
        "Une boutique a 20 crayons. 6 sont vendus le matin et 5 l'après-midi. "
        "Combien de crayons reste-t-il ?",
        ["9", "11", "15", "14"], ["9", "11", "15", "14"], 0,
        "Take away the sales one after the other: 20 - 6 = 14, then 14 - 5 = 9. "
        "Check: 9 + 5 + 6 = 20.",
        "Enlève les ventes l'une après l'autre : 20 - 6 = 14, puis 14 - 5 = 9. "
        "Vérifie : 9 + 5 + 6 = 20.")

    # 8 — number line with a jump (English AOC 2)
    add(EN_A20, EN_A20, "Reading a jump on a number line",
        "Work out the size of a jump by reading two positions.",
        "On the number line the marks show 4 then 13. How big is the jump from 4 to 13?",
        "Sur la droite numérique, les repères indiquent 4 puis 13. Quelle est la taille "
        "du saut de 4 à 13 ?",
        ["8", "9", "10", "17"], ["8", "9", "10", "17"], 1,
        "The jump is the difference: 13 - 4 = 9. Count the steps: 5, 6, 7, 8, 9, 10, 11, "
        "12, 13 is nine steps.",
        "Le saut est la différence : 13 - 4 = 9. Compte les pas : de 5 à 13, cela fait "
        "neuf pas.",
        # Only the two ends are labelled. The size of the jump is what the child
        # must count, so a full set of labels would answer the question.
        F.number_lines([F.number_line_line("", 20,
            [(t, t if t in (4, 13) else None) for t in range(0, 21, 1)])]))

    # 9 — shape reasoning (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "Counting corners and sides",
        "Relate the number of sides of a shape to its number of corners.",
        "A shape has 4 straight sides and every corner is a square corner. Which shape is it?",
        "Une forme a 4 côtés droits et tous ses angles sont droits. Quelle est cette forme ?",
        ["A triangle", "A circle", "A square", "An oval"],
        ["Un triangle", "Un cercle", "Un carré", "Un ovale"], 2,
        "A square has four equal straight sides and four square corners. A triangle has "
        "three sides, and a circle and an oval have no straight sides at all.",
        "Un carré a quatre côtés droits égaux et quatre angles droits. Un triangle a "
        "trois côtés, et un cercle comme un ovale n'ont aucun côté droit.")

    # 10 — comparing more than two numbers (English AOC 5)
    add(EN_N100, EN_N100, "The greatest of three numbers",
        "Identify the greatest number when the tens digits repeat.",
        "Which of these numbers is the greatest?",
        "Lequel de ces nombres est le plus grand ?",
        ["82", "79", "91", "They are equal"], ["82", "79", "91", "Ils sont égaux"], 2,
        "Compare the tens: 9 tens is more than 8 tens, and 8 tens is more than 7 tens. "
        "So 91 is the greatest.",
        "Compare les dizaines : 9 dizaines, c'est plus que 8 dizaines, et 8 dizaines "
        "plus que 7. Donc 91 est le plus grand.")

    # 11 — sharing into equal groups (English AOC 2 within 20)
    add(EN_A20, EN_A20, "Two equal groups",
        "Notice that doubling is the same as making two equal groups.",
        "Ali puts the same number of counters in two boxes. He uses 14 counters in total. "
        "How many are in each box?",
        "Ali met le même nombre de jetons dans deux boîtes. Il utilise 14 jetons en tout. "
        "Combien y a-t-il de jetons dans chaque boîte ?",
        ["6", "7", "8", "12"], ["6", "7", "8", "12"], 1,
        "Two equal groups that make 14 means 14 is double the group. Half of 14 is 7, "
        "because 7 + 7 = 14.",
        "Deux groupes égaux qui font 14 signifie que 14 est le double du groupe. "
        "La moitié de 14 est 7, car 7 + 7 = 14.")

    # 12 — even and odd by pairing (English AOC 1)
    add(EN_N50, EN_N50, "Odd or even by pairing",
        "Decide whether a number is odd or even by pairing objects.",
        "Look at the dots. Each dot is paired with another. Is the number of dots odd or even?",
        "Regarde les points. Chaque point est associé à un autre. Le nombre de points est-il "
        "impair ou pair ?",
        ["Even", "Odd", "It cannot be decided", "The number is zero"],
        ["Pair", "Impair", "On ne peut pas décider", "Le nombre est zéro"], 1,
        "Count the dots: there are 9. Pairing them leaves one dot without a partner, "
        "and a number that leaves one over is odd.",
        "Compte les points : il y en a 9. En les associant, un point reste sans "
        "partenaire ; un nombre qui laisse un point seul est impair.",
        F.dot_groups([("", [3, 3, 3])]), counts=[9])

    # 13 — subtracting on a number line with a marked start (English AOC 3)
    add(EN_S20, EN_S20, "Finding where a subtraction lands",
        "Use a marked number line to evaluate a subtraction.",
        "On the number line one tick has no label. Starting from 18 and moving 7 steps "
        "to the left lands on that tick. Which number is it?",
        "Sur la droite numérique, un repère n'a pas d'étiquette. En partant de 18 et en "
        "avançant de 7 pas vers la gauche, on arrive sur ce repère. Quel nombre est-ce ?",
        ["10", "11", "12", "25"], ["10", "11", "12", "25"], 1,
        "Moving left takes away: 18 - 7 = 11. The bare tick is at 11.",
        "Aller vers la gauche, c'est enlever : 18 - 7 = 11. Le repère sans étiquette "
        "est à 11.",
        F.number_lines([F.number_line_line("", 20,
            [(t, None if t == 11 else t) for t in range(0, 21, 1)])]))

    # 14 — shape and pattern continuation (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "Continuing a made pattern",
        "Continue a repeating pattern of shapes.",
        "A pattern repeats like this: circle, triangle, circle, triangle, circle, ... "
        "Which shape comes next?",
        "Une suite se répète ainsi : cercle, triangle, cercle, triangle, cercle, ... "
        "Quelle forme vient ensuite ?",
        ["A circle", "A triangle", "A square", "No shape comes next"],
        ["Un cercle", "Un triangle", "Un carré", "Aucune forme ne vient ensuite"], 1,
        "The pattern alternates: circle, then triangle, then repeats. After a circle comes "
        "a triangle.",
        "La suite alterne : cercle, puis triangle, puis recommence. Après un cercle vient "
        "un triangle.")

    # 15 — tens/number line to 100 (English AOC 5, visual)
    add(EN_N100, EN_N100, "Reading tens on a hundred line",
        "Identify a missing multiple of ten on a number line.",
        "The number line counts in tens. One tick has no label. Which number belongs there?",
        "La droite numérique compte de dix en dix. Un repère n'a pas d'étiquette. "
        "Quel nombre va à cet endroit ?",
        ["50", "60", "70", "80"], ["50", "60", "70", "80"], 0,
        "The ticks go 40, then the bare one, then 60. Counting in tens, the tick between "
        "40 and 60 is 50.",
        "Les repères vont 40, puis le repère vide, puis 60. En comptant de dix en dix, "
        "le repère entre 40 et 60 est 50.",
        F.number_lines([F.number_line_line("", 100,
            [(0, 0), (10, 10), (20, 20), (30, 30), (40, 40), (50, None), (60, 60),
             (70, 70), (80, 80), (90, 90), (100, 100)])]))

    # 16 — before/after with tens (English AOC 5)
    add(EN_N100, EN_N100, "Just before a multiple of ten",
        "Name the number just before a multiple of ten.",
        "Which number comes just before 80?",
        "Quel nombre vient juste avant 80 ?",
        ["70", "79", "81", "90"], ["70", "79", "81", "90"], 1,
        "Counting backwards from 80, the first number is 79. 70 is ten less, not one less.",
        "En comptant à rebours à partir de 80, le premier nombre est 79. "
        "70 vaut dix de moins, pas un de moins.")

    # 17 — addition of two double digits within 20 (English AOC 2)
    add(EN_A20, EN_A20, "Adding two numbers that make twenty",
        "Add two two-digit numbers whose total is exactly twenty.",
        "What is 12 + 8?",
        "Combien font 12 + 8 ?",
        ["18", "19", "20", "21"], ["18", "19", "20", "21"], 2,
        "8 needs 2 to complete 12 up to 20. So 12 + 8 = 20.",
        "Il manque 2 à 8 pour compléter 12 jusqu'à 20. Donc 12 + 8 = 20.")

    # 18 — a subtraction story where the quantity is not the answer
    add(EN_S20, EN_S20, "A story sum about what is left",
        "Solve a take-away story in which the answer is not a number given in the text.",
        "A jar has 19 sweets. Maya eats 4 of them. How many sweets are still in the jar?",
        "Un bocal contient 19 bonbons. Maya en mange 4. Combien de bonbons restent "
        "dans le bocal ?",
        ["15", "16", "23", "14"], ["15", "16", "23", "14"], 0,
        "Sweets are eaten, so we take away: 19 - 4 = 15. Check: 15 + 4 = 19. "
        "23 would be adding instead of taking away.",
        "Des bonbons sont mangés, donc on enlève : 19 - 4 = 15. Vérifie : 15 + 4 = 19. "
        "23 viendrait d'une addition au lieu d'une soustraction.")

    # 19 — same size reasoning (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "Same size after turning",
        "Decide whether two shapes are the same size when one is rotated.",
        "A square is turned round to look like a diamond. What has changed?",
        "On tourne un carré pour qu'il ressemble à un losange. Qu'est-ce qui a changé ?",
        ["Its size", "Its number of sides", "Its position", "Nothing at all"],
        ["Sa taille", "Son nombre de côtés", "Sa position", "Rien du tout"], 2,
        "Turning a shape changes only where it points. The size and the number of sides "
        "stay the same, so what changed is its position.",
        "Tourner une forme change seulement son orientation. La taille et le nombre de "
        "côtés restent les mêmes ; ce qui change est donc sa position.")

    # 20 — French AOC strand (Les nombres de 0 à 10: addition et comparaison)
    add(FR_10, "Numbers up to 10", "Adding within ten and comparing the total",
        "Add within ten and compare the total with a given number.",
        "How much less is 4 + 5 than 10?",
        "Combien 4 + 5 est-il plus petit que 10 ?",
        ["1", "2", "9", "19"], ["1", "2", "9", "19"], 0,
        "4 + 5 = 9. The difference between 9 and 10 is 1, because 9 + 1 = 10.",
        "4 + 5 = 9. La différence entre 9 et 10 est 1, car 9 + 1 = 10.")

    return out
