"""Elimination — 20 questions, English 1/3/…/19, French 2/4/…/20.

Accessible foundational questions: the essential Grade 1 / CI skills.
English items come from the English Mathematics AOC; French items from the
French Mathématiques AOC.  Nothing here is a translation of anything else.
"""
from __future__ import annotations

from lib import counters, counter_groups, item, number_line, shape_spec, table

PHASE = "elimination"
EN = "Numbers up to 50"
FRA = "Les nombres de 0 à 10"


def items():
    out = []

    # ---------------------------------------------------------------- Q1 EN
    out.append(item(
        "G1C-ELI-01", PHASE, 1, "en", EN,
        "Place value", "Tens and ones", "Read a two-digit number as tens and ones",
        "easy",
        "How many tens are in the number 34?",
        ["3", "4", "34", "7"], 0,
        "34 is 3 tens and 4 ones. The 3 sits in the tens place, so it counts tens.",
        visual=counters([10, 10, 10, 4]),
    ))

    # ---------------------------------------------------------------- Q2 FR
    out.append(item(
        "G1C-ELI-02", PHASE, 2, "fr", FRA,
        "Écriture en chiffres", "Reconnaître le chiffre", "Read a number written in figures",
        "easy",
        "Quel chiffre écrit-on pour le nombre six ?",
        ["6", "9", "5", "8"], 0,
        "Le nombre six s'écrit avec le chiffre 6. Le chiffre 9 s'écrit neuf et le chiffre 5 s'écrit cinq.",
    ))

    # ---------------------------------------------------------------- Q3 EN
    out.append(item(
        "G1C-ELI-03", PHASE, 3, "en", EN,
        "Number names", "Number names to 50", "Match a numeral to its number name",
        "easy",
        "Which of these is the number name for 46?",
        ["sixty-four", "forty-six", "forty-four", "sixty-six"], 1,
        "46 is 4 tens and 6 ones, so it is called forty-six. Sixty-four is 64, where the digits are the other way round."
    ))

    # ---------------------------------------------------------------- Q4 FR
    out.append(item(
        "G1C-ELI-04", PHASE, 4, "fr", FRA,
        "Écriture en lettres", "Le nom du nombre", "Read a number written in words",
        "easy",
        "Quel nombre est écrit en lettres par « trois » ?",
        ["2", "3", "5", "4"], 1,
        "« Trois » s'écrit avec le chiffre 3. Deux s'écrit 2 et cinq s'écrit 5.",
    ))

    # ---------------------------------------------------------------- Q5 EN
    out.append(item(
        "G1C-ELI-05", PHASE, 5, "en", EN,
        "Before, after, between", "One more", "Name the number just after a given number",
        "easy",
        "Which number comes straight after 29?",
        ["28", "30", "31", "20"], 1,
        "Counting on from 29 gives 30. The nine ones become ten ones, and ten ones make one more ten."
    ))

    # ---------------------------------------------------------------- Q6 FR
    out.append(item(
        "G1C-ELI-06", PHASE, 6, "fr", FRA,
        "Avant et après", "Le nombre qui suit", "Name the number immediately after a number to 10",
        "easy",
        "Quel nombre vient juste après 7 ?",
        ["6", "8", "9", "5"], 1,
        "Après 7 vient 8. On ajoute un pour passer au nombre suivant.",
        visual=number_line([(0, "0"), (1, "1"), (2, "2"), (3, "3"), (4, "4"),
                            (5, "5"), (6, "6"), (7, "7"), (8, "8"), (9, "9"),
                            (10, "10")], 10, "La ligne des nombres"),
    ))

    # ---------------------------------------------------------------- Q7 EN
    out.append(item(
        "G1C-ELI-07", PHASE, 7, "en", EN,
        "Before, after, between", "One less", "Name the number just before a given number",
        "easy",
        "Which number comes just before 40?",
        ["39", "41", "30", "49"], 0,
        "One less than 40 is 39, because 39 + 1 = 40.",
        visual=number_line([(30, "30"), (35, "35"), (40, "40"), (45, "45"), (50, "50")], 50,
                           "Counting in fives to 50"),
    ))

    # ---------------------------------------------------------------- Q8 FR
    out.append(item(
        "G1C-ELI-08", PHASE, 8, "fr", FRA,
        "Avant et après", "Le nombre qui précède", "Name the number immediately before a number to 10",
        "easy",
        "Quel nombre vient juste avant 5 ?",
        ["6", "4", "3", "7"], 1,
        "Avant 5 vient 4. On enlève un pour reculer d'un nombre.",
        visual=number_line([(0, "0"), (1, "1"), (2, "2"), (3, "3"), (4, "4"),
                            (5, "5"), (6, "6"), (7, "7"), (8, "8"), (9, "9"),
                            (10, "10")], 10, "La ligne des nombres"),
    ))

    # ---------------------------------------------------------------- Q9 EN
    out.append(item(
        "G1C-ELI-09", PHASE, 9, "en", EN,
        "Comparing numbers", "Bigger and smaller", "Compare two numbers to 50",
        "easy",
        "Which number is smaller: 38 or 42?",
        ["42", "38", "They are the same", "Neither"], 1,
        "Compare the tens first. 38 has 3 tens and 42 has 4 tens, so 38 is the smaller number.",
        visual=number_line([(30, "30"), (35, "35"), (40, "40"), (45, "45"), (50, "50")],
                           50, "Compare the tens"),
    ))

    # ---------------------------------------------------------------- Q10 FR
    out.append(item(
        "G1C-ELI-10", PHASE, 10, "fr", FRA,
        "Comparaison", "Plus grand, plus petit", "Compare two numbers 0 to 10",
        "easy",
        "Quel est le plus grand nombre : 4 ou 6 ?",
        ["4", "6", "Ils sont égaux", "On ne peut pas savoir"], 1,
        "Le six est plus grand que le quatre. En comptant, on arrive à 6 après 4.",
        visual=counter_groups([("4", [1, 1, 1, 1]), ("6", [1, 1, 1, 1, 1, 1])],
                              "Deux groupes de jetons"),
    ))

    # ---------------------------------------------------------------- Q11 EN
    out.append(item(
        "G1C-ELI-11", PHASE, 11, "en", EN,
        "Counting", "Counting in tens", "Count forward in tens",
        "easy",
        "Keep counting in tens from 10: ten, twenty, thirty, forty. What do you say next?",
        ["41", "50", "45", "60"], 1,
        "Each number is one more ten. 40 + 10 = 50, and the ones digit stays 0.",
        visual=counters([10, 10, 10, 10]),
    ))

    # ---------------------------------------------------------------- Q12 FR
    out.append(item(
        "G1C-ELI-12", PHASE, 12, "fr", FRA,
        "Les nombres de la famille", "La famille du 5", "Recognise a number family",
        "easy",
        "Quel nombre fait partie de la famille du 5 ?",
        ["7", "5", "3", "9"], 1,
        "Le nombre 5 appartient à sa propre famille. La famille du 5 est celle des nombres qui se terminent par 5, comme 5, 15, 25.",
    ))

    # ---------------------------------------------------------------- Q13 EN
    out.append(item(
        "G1C-ELI-13", PHASE, 13, "en", EN,
        "Addition", "Adding zero", "Add zero to a number",
        "easy",
        "A basket holds 7 apples. No more apples are put in. How many apples are in the basket?",
        ["0", "8", "7", "6"], 2,
        "Adding nothing changes nothing, so the basket still holds 7 apples. This is 7 + 0 = 7.",
    ))

    # ---------------------------------------------------------------- Q14 FR
    out.append(item(
        "G1C-ELI-14", PHASE, 14, "fr", FRA,
        "Addition de 0 à 10", "Ajouter 1", "Add one to a number to 10",
        "easy",
        "Combien font 4 + 1 ?",
        ["3", "5", "4", "6"], 1,
        "4 + 1 = 5. On avance d'un pas sur la ligne des nombres : après 4 vient 5.",
        visual=number_line([(0, "0"), (1, "1"), (2, "2"), (3, "3"), (4, "4"),
                            (5, "5"), (6, "6"), (7, "7"), (8, "8"), (9, "9"),
                            (10, "10")], 10, "4 + 1 sur la ligne"),
    ))

    # ---------------------------------------------------------------- Q15 EN
    out.append(item(
        "G1C-ELI-15", PHASE, 15, "en", EN,
        "Subtraction", "Subtracting zero", "Subtract zero from a number",
        "easy",
        "There are 9 birds on a wall. None fly away. How many birds stay?",
        ["0", "8", "9", "10"], 2,
        "Taking away nothing leaves the same number, so 9 - 0 = 9. All nine birds stay.",
        visual=number_line([(0, "0"), (3, "3"), (6, "6"), (9, "9"), (12, "12")],
                           12, "The birds do not leave"),
    ))

    # ---------------------------------------------------------------- Q16 FR
    out.append(item(
        "G1C-ELI-16", PHASE, 16, "fr", FRA,
        "Addition de 0 à 10", "Ajouter 0", "Add zero to a number",
        "easy",
        "Combien font 7 + 0 ?",
        ["0", "8", "7", "6"], 2,
        "Quand on ajoute zéro, la quantité ne change pas : 7 + 0 = 7.",
    ))

    # ---------------------------------------------------------------- Q17 EN
    out.append(item(
        "G1C-ELI-17", PHASE, 17, "en", EN,
        "Shapes", "Same shape", "Recognise a shape by its sides",
        "easy",
        "Which shape has three straight sides?",
        ["A square", "A triangle", "A circle", "A rectangle"], 1,
        "A triangle has exactly three straight sides and three corners. A square and a rectangle have four sides, and a circle has no straight sides.",
        option_docs=[
            shape_spec([("square", {})]),
            shape_spec([("triangle", {})]),
            shape_spec([("circle", {})]),
            shape_spec([("rectangle", {})]),
        ],
    ))

    # ---------------------------------------------------------------- Q18 FR
    out.append(item(
        "G1C-ELI-18", PHASE, 18, "fr", FRA,
        "Addition de 0 à 10", "Les doubles", "Double a number to 5",
        "easy",
        "Deux enfants ont chacun 3 jetons. Combien de jetons ont-ils ensemble ?",
        ["5", "6", "7", "33"], 1,
        "Chaque enfant a trois jetons, donc 3 + 3 = 6. Ensemble, ils ont six jetons : c'est le double de trois.",
        visual=number_line([(0, "0"), (3, "3"), (5, "5"), (10, "10")], 10,
                           "Chaque enfant a trois jetons"),
    ))

    # ---------------------------------------------------------------- Q19 EN
    out.append(item(
        "G1C-ELI-19", PHASE, 19, "en", EN,
        "Numbers up to 100", "Counting in tens", "Count in tens to one hundred",
        "easy",
        "How many tens are there in one hundred?",
        ["5", "10", "20", "100"], 1,
        "Counting in tens gives ten, twenty, thirty and so on. Ten tens make one hundred, so the answer is 10 tens.",
        visual=counters([10, 10, 10, 10, 10, 10, 10, 10, 10]),
    ))

    # ---------------------------------------------------------------- Q20 FR
    out.append(item(
        "G1C-ELI-20", PHASE, 20, "fr", FRA,
        "Comparaison", "Comparer à 10", "Compare a number with ten",
        "easy",
        "Quel nombre est plus petit que 10 ?",
        ["12", "10", "9", "11"], 2,
        "Le nombre 9 est plus petit que 10. Les nombres 11 et 12 sont plus grands que 10.",
        visual=number_line([(0, "0"), (2, "2"), (4, "4"), (6, "6"), (8, "8"),
                            (10, "10"), (12, "12")], 12, "La ligne des nombres"),
    ))

    return out
