"""Final — 20 questions, English odd positions, French even positions.

Challenging but age-appropriate: precision, secure place value, multi-step
reasoning and pattern logic, never Grade 2 mathematics.
English items: English Mathematics AOC. French items: French Mathématiques AOC.
"""
from __future__ import annotations

from lib import counter_groups, counters, item, number_line, shape_spec, table

PHASE = "final"
EN = "Numbers up to 50"
FRA = "Les nombres de 0 à 10"


def items():
    out = []

    # Q1 EN — most tens
    out.append(item(
        "G1C-FIN-01", PHASE, 1, "en", EN,
        "Place value", "Most tens", "Choose a number by its number of tens",
        "hard",
        "Which number has the most tens?",
        ["29", "43", "38", "17"], 1,
        "Count the tens digit of each number: 29 has 2, 43 has 4, 38 has 3 and 17 has 1. The greatest is 4, so 43 has the most tens.",
        visual=number_line([(10, "10"), (20, "20"), (30, "30"), (40, "40"), (50, "50")],
                           50, "Count the tens in each number"),
    ))

    # Q2 FR — number families, more than one member
    out.append(item(
        "G1C-FIN-02", PHASE, 2, "fr", FRA,
        "Les nombres de la famille", "Reconnaître la famille", "Pick the number in a family",
        "hard",
        "Lequel de ces nombres appartient à la famille du 6 ?",
        ["15", "16", "19", "20"], 1,
        "La famille du 6 rassemble les nombres qui se terminent par 6 : 6, 16, 26. Parmi les choix proposés, c'est 16 qui appartient à cette famille.",
    ))

    # Q3 EN — two-step subtraction
    out.append(item(
        "G1C-FIN-03", PHASE, 3, "en", EN,
        "Subtraction", "Two take-aways", "Take away twice in one problem",
        "hard",
        "A box holds 18 pencils. 5 are taken, then 4 more. How many pencils are left?",
        ["9", "8", "10", "13"], 0,
        "Take them one after the other: 18 - 5 = 13, then 13 - 4 = 9. The same answer comes from taking 9 at once, because 5 + 4 = 9 and 18 - 9 = 9.",
        visual=counters([10, 8]),
    ))

    # Q4 FR — missing addend inside a story
    out.append(item(
        "G1C-FIN-04", PHASE, 4, "fr", FRA,
        "Addition de 0 à 10", "Nombre manquant", "Solve a missing addend in a story",
        "hard",
        "Awa a 7 images. Son frère lui en donne quelques-unes et elle en a 10. Combien son frère lui en a-t-il données ?",
        ["2", "3", "4", "17"], 1,
        "De 7 à 10, il y a trois pas : 8, 9, 10. Son frère lui en a donc donné 3, car 7 + 3 = 10.",
        visual=number_line([(0, "0"), (2, "2"), (4, "4"), (6, "6"), (7, "7"),
                            (8, "8"), (10, "10")], 10, "De 7 à 10 sur la ligne"),
    ))

    # Q5 EN — place value, digit worth
    out.append(item(
        "G1C-FIN-05", PHASE, 5, "en", EN,
        "Place value", "Which digit counts ones", "Identify the ones digit",
        "hard",
        "In 47, which digit tells you how many loose ones there are?",
        ["The 4", "The 7", "Both digits", "Neither digit"], 1,
        "47 is 4 tens and 7 ones. The 7 on the right counts the loose ones, and the 4 on the left counts the tens.",
        visual=counters([10, 10, 10, 10, 7]),
    ))

    # Q6 FR — comparison, biggest sum
    out.append(item(
        "G1C-FIN-06", PHASE, 6, "fr", FRA,
        "Comparaison", "La plus grande somme", "Compare several sums",
        "hard",
        "Quelle somme est la plus grande, celle de 3 et 4 ou celle de 5 et 1 ?",
        ["7", "6", "Elles sont égales", "On ne peut pas savoir"], 0,
        "3 + 4 = 7 et 5 + 1 = 6. La plus grande somme vaut donc 7.",
        visual=counter_groups([("3 + 4", [1, 1, 1, 1, 1, 1, 1]),
                               ("5 + 1", [1, 1, 1, 1, 1, 1])], "Deux sommes"),
    ))

    # Q7 EN — number line, jump length
    out.append(item(
        "G1C-FIN-07", PHASE, 7, "en", EN,
        "Number line", "Jump length", "Find the size of a jump",
        "hard",
        "A jump on the number line starts at 18 and lands on 31. How long is the jump?",
        ["12", "13", "14", "49"], 1,
        "The jump length is the difference between the two ends: 31 - 18 = 13. Check by counting on: 18 + 13 = 31.",
        visual=number_line([(0, "0"), (10, "10"), (18, "18"), (20, "20"),
                            (30, "30"), (31, "31")], 40, "A jump on the line"),
    ))

    # Q8 FR — word problem with a remainder
    out.append(item(
        "G1C-FIN-08", PHASE, 8, "fr", FRA,
        "Addition de 0 à 10", "Ajouter puis enlever", "Work through two steps",
        "hard",
        "Dans un panier, il y a 5 mangues. On en ajoute 4, puis on en retire 3. Combien de mangues reste-t-il ?",
        ["5", "6", "7", "12"], 1,
        "5 + 4 = 9 mangues après l'ajout. Puis 9 - 3 = 6. Il reste 6 mangues.",
    ))

    # Q9 EN — odd and even
    out.append(item(
        "G1C-FIN-09", PHASE, 9, "en", EN,
        "Numbers up to 50", "Odd and even", "Tell odd from even by the ones digit",
        "hard",
        "Which of these numbers is odd?",
        ["12", "24", "35", "40"], 2,
        "An odd number ends in 1, 3, 5, 7 or 9. 35 ends in 5, so it is odd. 12, 24 and 40 all end in even digits.",
        visual=counter_groups([("12", [2, 10]), ("35", [5, 10, 10, 10])],
                              "Counters grouped in tens and ones"),
    ))

    # Q10 FR — counting back
    out.append(item(
        "G1C-FIN-10", PHASE, 10, "fr", FRA,
        "Les nombres de 0 à 10", "Compter à rebours", "Count backwards from ten",
        "hard",
        "En comptant à rebours, quel nombre vient après 7 ?",
        ["6", "8", "9", "5"], 0,
        "À rebours, on enlève un à chaque pas : 10, 9, 8, 7, puis 6. Donc après 7 vient 6.",
        visual=number_line([(0, "0"), (2, "2"), (4, "4"), (6, "6"), (7, "7"),
                            (8, "8"), (10, "10")], 10, "Le compteur à rebours"),
    ))

    # Q11 EN — shapes, combining
    out.append(item(
        "G1C-FIN-11", PHASE, 11, "en", EN,
        "Shapes", "Making shapes", "See the shape two squares make",
        "hard",
        "Two identical squares are joined along one whole side. What shape do they make together?",
        ["A square", "A rectangle", "A triangle", "A circle"], 1,
        "Joined along one side, the outline is twice as wide as it is tall with four square corners. That outline is a rectangle, because the sides are not all the same length.",
        option_docs=[
            shape_spec([("square", {"size": 3})]),
            shape_spec([("rectangle", {"long": True})]),
            shape_spec([("triangle", {})]),
            shape_spec([("circle", {})]),
        ],
    ))

    # Q12 FR — number word, tricky pair
    out.append(item(
        "G1C-FIN-12", PHASE, 12, "fr", FRA,
        "Écriture en lettres", "Ne pas confondre", "Distinguish numbers that look alike in words",
        "hard",
        "Quel nombre correspond au mot « onze » ?",
        ["1", "11", "12", "20"], 1,
        "« Onze » s'écrit 11. Le chiffre 1 s'écrit « un », 12 s'écrit « douze » et 20 s'écrit « vingt ».",
    ))

    # Q13 EN — comparing sums
    out.append(item(
        "G1C-FIN-13", PHASE, 13, "en", EN,
        "Addition", "Comparing sums", "Decide which sum is larger without adding",
        "hard",
        "Which sum is greater, 5 + 4 or 6 + 4?",
        ["9", "10", "They are equal", "It cannot be decided"], 1,
        "Both sums add 4, so the one that starts from the bigger number is greater. 6 + 4 = 10 and 5 + 4 = 9, so the greater sum is 10.",
        visual=counter_groups([("5 + 4", [1, 1, 1, 1, 1, 1, 1, 1, 1]),
                               ("6 + 4", [1] * 10)], "Two sums"),
    ))

    # Q14 FR — before and after, boundary
    out.append(item(
        "G1C-FIN-14", PHASE, 14, "fr", FRA,
        "Avant et après", "Le nombre caché", "Reason to a hidden number",
        "hard",
        "Je pense à un nombre. Il vient juste après 8. Quel est ce nombre ?",
        ["7", "9", "10", "8"], 1,
        "Le nombre qui vient juste après 8 est 9, car 8 + 1 = 9.",
        visual=number_line([(0, "0"), (2, "2"), (4, "4"), (6, "6"), (8, "8"),
                            (9, "9"), (10, "10")], 10, "La ligne des nombres"),
    ))

    # Q15 EN — doubling pattern
    out.append(item(
        "G1C-FIN-15", PHASE, 15, "en", EN,
        "Patterns", "Doubling pattern", "Read a doubling pattern",
        "hard",
        "The counters double each time: 1, 2, 4, … How many counters are in the next group?",
        ["5", "6", "8", "9"], 2,
        "Each group doubles the one before: 1 + 1 = 2 and 2 + 2 = 4. Doubling 4 gives 8, so the next group holds 8 counters.",
        visual=counter_groups([("1", [1]), ("2", [1, 1]), ("4", [1, 1, 1, 1])],
                              "A doubling pattern"),
    ))

    # Q16 FR — doubles to reach ten
    out.append(item(
        "G1C-FIN-16", PHASE, 16, "fr", FRA,
        "Addition de 0 à 10", "Doubles et presque doubles", "Use a double to add",
        "hard",
        "Un panier contient 5 oranges. On y ajoute 4 oranges. Combien d'oranges le panier contient-il maintenant ?",
        ["8", "9", "10", "11"], 1,
        "5 + 5 = 10, mais ici on ajoute 4 et non 5. Donc 10 - 1 = 9. La réponse est 9.",
        visual=number_line([(0, "0"), (4, "4"), (5, "5"), (10, "10")], 10,
                           "Le panier contient cinq oranges"),
    ))

    # Q17 EN — numbers to 100, between
    out.append(item(
        "G1C-FIN-17", PHASE, 17, "en", EN,
        "Numbers up to 100", "Between two numbers", "Find a number between two tens",
        "hard",
        "Which number lies between 70 and 80?",
        ["65", "75", "85", "70"], 1,
        "Counting on from 70 we pass 71, 72 and so on up to 79, so 75 lies strictly between 70 and 80. 65 is below both and 85 above both.",
        visual=number_line([(60, "60"), (65, "65"), (70, "70"), (75, "75"),
                            (80, "80"), (85, "85")], 90, "Between two tens"),
    ))

    # Q18 FR — equal shares to 10
    out.append(item(
        "G1C-FIN-18", PHASE, 18, "fr", FRA,
        "Addition de 0 à 10", "Partager en deux", "Share a quantity into two equal groups",
        "hard",
        "On partage 8 jetons en deux groupes égaux. Combien de jetons dans chaque groupe ?",
        ["3", "4", "5", "8"], 1,
        "8 partagé en deux groupes égaux donne 4 jetons par groupe, car 4 + 4 = 8.",
        visual=counter_groups([("8", [1, 1, 1, 1, 1, 1, 1, 1])], "Huit jetons à partager"),
    ))

    # Q19 EN — subtraction comparing
    out.append(item(
        "G1C-FIN-19", PHASE, 19, "en", EN,
        "Subtraction", "Comparing differences", "See how the difference changes",
        "hard",
        "Which result is greater, 15 - 6 or 15 - 9?",
        ["6", "9", "They are equal", "It cannot be decided"], 1,
        "Both start at 15. Taking away fewer leaves more: 15 - 6 = 9 and 15 - 9 = 6, so the greater result is 9.",
        visual=number_line([(0, "0"), (6, "6"), (9, "9"), (15, "15")], 15,
                           "Both jumps start at 15"),
    ))

    # Q20 FR — comparison of a sum with ten
    out.append(item(
        "G1C-FIN-20", PHASE, 20, "fr", FRA,
        "Comparaison", "Comparer à dix", "Decide whether a sum reaches ten",
        "hard",
        "La somme de 6 et 3 est-elle plus grande que 10 ?",
        ["Oui", "Non", "Elle est égale à 10", "On ne peut pas savoir"], 1,
        "6 + 3 = 9. Comme 9 est plus petit que 10, la somme n'est pas plus grande que 10 : la réponse est non.",
        visual=number_line([(0, "0"), (3, "3"), (6, "6"), (9, "9"), (10, "10")], 10,
                           "La somme de 6 et 3"),
    ))

    return out
