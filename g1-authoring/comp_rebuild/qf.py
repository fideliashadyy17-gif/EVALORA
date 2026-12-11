"""Quarter-Final — 20 questions, English odd positions, French even positions.

More varied applications and stronger reasoning than the Elimination round.
English items: English Mathematics AOC. French items: French Mathématiques AOC
(numbers 0–10, families, comparison, before/after, addition to 10).
"""
from __future__ import annotations

from lib import (counter_groups, counters, item, number_line, shape_spec, table)

PHASE = "quarter_final"
EN = "Numbers up to 50"
FRA = "Les nombres de 0 à 10"


def items():
    out = []

    # Q1 EN — place value, tens and ones
    out.append(item(
        "G1C-QF-01", PHASE, 1, "en", EN,
        "Place value", "Value of a digit", "Say what a digit is worth",
        "medium",
        "In the number 45, what is the 4 worth?",
        ["4", "40", "5", "45"], 1,
        "45 is 40 + 5. The 4 is in the tens place, so it is worth 4 tens, which is 40.",
        visual=counters([10, 10, 10, 10, 5]),
    ))

    # Q2 FR — comparison of numbers 0 to 10
    out.append(item(
        "G1C-QF-02", PHASE, 2, "fr", FRA,
        "Comparaison", "Comparer trois nombres", "Order three numbers to 10",
        "medium",
        "Quel est le plus petit de ces trois nombres : 6, 2, 8 ?",
        ["6", "2", "8", "Ils sont égaux"], 1,
        "Le plus petit est 2. En comptant depuis zéro, on arrive à 2 avant 6 et avant 8.",
        visual=counter_groups([("6", [1, 1, 1, 1, 1, 1]), ("2", [1, 1]),
                               ("8", [1, 1, 1, 1, 1, 1, 1, 1])], "Trois groupes"),
    ))

    # Q3 EN — addition on a number line
    out.append(item(
        "G1C-QF-03", PHASE, 3, "en", EN,
        "Addition", "Adding on a number line", "Add two single digits on a number line",
        "medium",
        "A counter stands on 8 and jumps 5 places to the right. Where does it land?",
        ["3", "12", "13", "14"], 2,
        "Jumping right means adding: 8 + 5 = 13. Counting on: 9, 10, 11, 12, 13.",
        visual=number_line([(0, "0"), (5, "5"), (8, "8"), (10, "10"), (13, "13"),
                            (15, "15"), (20, "20")], 20, "The number line"),
    ))

    # Q4 FR — number names in words
    out.append(item(
        "G1C-QF-04", PHASE, 4, "fr", FRA,
        "Écriture en lettres", "Lire le nom du nombre", "Match a word to its figure",
        "medium",
        "Quel nombre correspond au mot « sept » ?",
        ["6", "7", "9", "11"], 1,
        "« Sept » s'écrit avec le chiffre 7. Six s'écrit « six » et neuf s'écrit « neuf ».",
    ))

    # Q5 EN — subtraction on a number line
    out.append(item(
        "G1C-QF-05", PHASE, 5, "en", EN,
        "Subtraction", "Subtracting on a number line", "Take away by jumping left",
        "medium",
        "A counter stands on 16 and moves 9 places to the left. Which number does it reach?",
        ["25", "8", "7", "6"], 2,
        "Moving left means taking away, so 16 - 9 = 7. Counting back from 16: 15, 14, 13, 12, 11, 10, 9, 8, 7.",
        visual=number_line([(0, "0"), (5, "5"), (7, "7"), (10, "10"), (16, "16"),
                            (20, "20")], 20, "The number line"),
    ))

    # Q6 FR — before and after
    out.append(item(
        "G1C-QF-06", PHASE, 6, "fr", FRA,
        "Avant et après", "Encadrer un nombre", "Find the number between two neighbours",
        "medium",
        "Quel nombre se trouve entre 3 et 5 ?",
        ["2", "4", "6", "7"], 1,
        "Entre 3 et 5 se trouve 4. En comptant : 3, puis 4, puis 5.",
        visual=number_line([(0, "0"), (1, "1"), (2, "2"), (3, "3"), (4, "4"),
                            (5, "5"), (6, "6")], 6, "La ligne des nombres"),
    ))

    # Q7 EN — comparing numbers to 50
    out.append(item(
        "G1C-QF-07", PHASE, 7, "en", EN,
        "Comparing numbers", "Ordering three numbers", "Order numbers to 50",
        "medium",
        "Which list is in order from smallest to largest?",
        ["18, 44, 41", "44, 41, 18", "18, 41, 44", "41, 18, 44"], 2,
        "18 has one ten while 41 and 44 have four, so 18 is smallest. Between 41 and 44 the ones decide, and 1 is less than 4. The order is 18, 41, 44.",
        visual=counters([10, 8]),
    ))

    # Q8 FR — addition to 10
    out.append(item(
        "G1C-QF-08", PHASE, 8, "fr", FRA,
        "Addition de 0 à 10", "Compléter à 10", "Find how many more make ten",
        "medium",
        "Combien faut-il ajouter à 6 pour faire 10 ?",
        ["3", "4", "5", "6"], 1,
        "Il faut ajouter 4 : 6 + 4 = 10. On complète le groupe de six jetons avec quatre jetons.",
        visual=counter_groups([("6", [1, 1, 1, 1, 1, 1]), ("4", [1, 1, 1, 1])],
                              "Compléter pour faire dix"),
    ))

    # Q9 EN — doubles
    out.append(item(
        "G1C-QF-09", PHASE, 9, "en", EN,
        "Addition", "Doubles", "Use a known double",
        "medium",
        "You know that 6 + 6 = 12. What is 6 + 7?",
        ["12", "13", "14", "11"], 1,
        "7 is one more than 6, so 6 + 7 is one more than the double 6 + 6. 12 + 1 = 13.",
        visual=number_line([(0, "0"), (6, "6"), (12, "12"), (15, "15"), (20, "20")], 20,
                           "The double you already know"),
    ))

    # Q10 FR — number families, collecting the whole family
    out.append(item(
        "G1C-QF-10", PHASE, 10, "fr", FRA,
        "Les nombres de la famille", "Reconnaître toute la famille",
        "Pick every member of a number family",
        "medium",
        "Quels nombres forment la famille du 4 entre 0 et 20 ?",
        ["4, 14", "4, 14, 24", "4, 9, 14", "14, 24"],
        0,
        "La famille du 4 rassemble les nombres qui se terminent par 4 : le nombre 4 puis le nombre 14. La réponse est donc 4, 14. Le nombre 24 dépasse 20.",
    ))

    # Q11 EN — place value, swapping digits
    out.append(item(
        "G1C-QF-11", PHASE, 11, "en", EN,
        "Place value", "Swapping digits", "See how place value changes a number",
        "medium",
        "If you swap the two digits of 27, which number do you get?",
        ["27", "29", "72", "9"], 2,
        "In 27 the tens digit is 2 and the ones digit is 7. Swapping puts the 7 in the tens place and the 2 in the ones place, which gives 72.",
        visual=counters([10, 10, 7]),
    ))

    # Q12 FR — comparison with a sum
    out.append(item(
        "G1C-QF-12", PHASE, 12, "fr", FRA,
        "Comparaison", "Comparer une somme", "Compare a sum with a number",
        "medium",
        "Quel est le plus grand : la somme de 5 et 2, ou le nombre 6 ?",
        ["7", "6", "Ils sont égaux", "On ne peut pas savoir"], 0,
        "5 + 2 = 7, et 6 est plus petit que 7. La somme est donc la plus grande, et elle vaut 7.",
        visual=counter_groups([("5 + 2", [1, 1, 1, 1, 1, 1, 1]), ("6", [1, 1, 1, 1, 1, 1])],
                              "Deux quantités à comparer"),
    ))

    # Q13 EN — subtraction, number from itself
    out.append(item(
        "G1C-QF-13", PHASE, 13, "en", EN,
        "Subtraction", "A number from itself", "Subtract a number from itself",
        "medium",
        "A plate has 8 biscuits. All 8 are eaten. How many biscuits are left?",
        ["8", "1", "0", "16"], 2,
        "When all of a quantity is taken away, nothing is left: 8 - 8 = 0.",
        visual=counters([1, 1, 1, 1, 1, 1, 1, 1]),
    ))

    # Q14 FR — count in order
    out.append(item(
        "G1C-QF-14", PHASE, 14, "fr", FRA,
        "Les nombres de 0 à 10", "Compter dans l'ordre", "Count forward from a number",
        "medium",
        "En comptant, quel nombre vient après 8 ?",
        ["7", "9", "10", "6"], 1,
        "Après 8 vient 9. On ajoute un à chaque pas : 7, 8, 9, 10.",
        visual=number_line([(0, "0"), (2, "2"), (4, "4"), (6, "6"), (7, "7"),
                            (8, "8"), (9, "9"), (10, "10")], 10, "La ligne des nombres"),
    ))

    # Q15 EN — shapes, same size vs same shape
    out.append(item(
        "G1C-QF-15", PHASE, 15, "en", EN,
        "Shapes", "Same shape", "Identify two shapes of the same kind",
        "medium",
        "Which two shapes are the same shape, even though one is bigger?",
        ["A triangle and a square", "Two rectangles", "A circle and a triangle",
         "A square and a circle"], 1,
        "Two rectangles are the same shape: both have four straight sides and four square corners. Size can differ while the shape stays the same.",
        option_docs=[
            shape_spec([("triangle", {})]),
            shape_spec([("rectangle", {"long": True}), ("rectangle", {"long": False, "dx": 7})]),
            shape_spec([("circle", {})]),
            shape_spec([("square", {})]),
        ],
    ))

    # Q16 FR — addition, missing addend
    out.append(item(
        "G1C-QF-16", PHASE, 16, "fr", FRA,
        "Addition de 0 à 10", "Trouver le nombre manquant", "Find a missing addend",
        "medium",
        "Un jeton part de 2 sur la ligne et avance de 5 pas vers la droite. Sur quel nombre arrive-t-il ?",
        ["6", "7", "8", "5"], 1,
        "Le jeton part de 2 et avance de cinq pas : 3, 4, 5, 6, 7. Il arrive sur le nombre 7, car 2 + 5 = 7.",
        visual=number_line([(0, "0"), (1, "1"), (2, "2"), (3, "3"), (4, "4"),
                            (5, "5"), (6, "6"), (7, "7"), (8, "8")], 8, "2 + 5 sur la ligne"),
    ))

    # Q17 EN — numbers to 100
    out.append(item(
        "G1C-QF-17", PHASE, 17, "en", EN,
        "Numbers up to 100", "Before and after", "Find the number before one hundred",
        "medium",
        "What number comes just before 100?",
        ["99", "98", "90", "101"], 0,
        "One less than 100 is 99, because 99 + 1 = 100. Ninety would be ten fewer.",
        visual=number_line([(80, "80"), (85, "85"), (90, "90"), (95, "95"),
                            (100, "100")], 100, "Counting in fives to 100"),
    ))

    # Q18 FR — before/after pair
    out.append(item(
        "G1C-QF-18", PHASE, 18, "fr", FRA,
        "Avant et après", "Les deux voisins", "Give both neighbours of a number",
        "medium",
        "Quels sont les deux nombres qui entourent 6 ?",
        ["4 et 5", "5 et 7", "7 et 8", "6 et 7"], 1,
        "Le nombre qui précède 6 est 5 et celui qui le suit est 7. Les deux voisins de 6 sont donc 5 et 7.",
        visual=number_line([(0, "0"), (2, "2"), (4, "4"), (5, "5"), (6, "6"),
                            (7, "7"), (8, "8"), (10, "10")], 10, "La ligne des nombres"),
    ))

    # Q19 EN — reading a table of tens and ones
    out.append(item(
        "G1C-QF-19", PHASE, 19, "en", EN,
        "Place value", "Building a number", "Build a number from tens and ones",
        "medium",
        "The table shows tens and ones. Which number do they make?",
        ["25", "52", "7", "2"], 0,
        "2 tens are worth 20 and 5 ones are worth 5. Together, 20 + 5 = 25.",
        visual=table(["Tens", "Ones"], [["2", "5"]], "Tens and ones"),
    ))

    # Q20 FR — comparison, biggest
    out.append(item(
        "G1C-QF-20", PHASE, 20, "fr", FRA,
        "Comparaison", "Le plus grand", "Pick the greatest of four numbers",
        "medium",
        "Quel est le plus grand de ces nombres : 4, 9, 6, 7 ?",
        ["4", "9", "6", "7"], 1,
        "Le plus grand est 9. C'est le nombre qui vient le plus loin en comptant de 0 à 10.",
        visual=counter_groups([("4", [1, 1, 1, 1]), ("9", [1, 1, 1, 1, 1, 1, 1, 1, 1])],
                              "Comparer deux groupes"),
    ))

    return out
