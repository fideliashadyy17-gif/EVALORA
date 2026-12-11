"""Semi-Final — 20 questions, English odd positions, French even positions.

Greater mental calculation, pattern recognition and mathematical reasoning.
English items: English Mathematics AOC. French items: French Mathématiques AOC.
"""
from __future__ import annotations

from lib import counter_groups, counters, item, number_line, shape_spec, table

PHASE = "semi_final"
EN = "Numbers up to 50"
FRA = "Les nombres de 0 à 10"


def items():
    out = []

    # Q1 EN — ten more than a number
    out.append(item(
        "G1C-SF-01", PHASE, 1, "en", EN,
        "Place value", "Ten more", "Add ten by changing the tens digit",
        "hard",
        "Which number is ten more than 26?",
        ["16", "27", "36", "46"], 2,
        "Adding ten puts one more in the tens place: 2 tens become 3 tens, so 26 becomes 36. The ones digit stays 6.",
        visual=counters([10, 10, 6]),
    ))

    # Q2 FR — decompose a number to ten
    out.append(item(
        "G1C-SF-02", PHASE, 2, "fr", FRA,
        "Les nombres de 0 à 10", "Décomposer un nombre", "Split a number into two parts",
        "hard",
        "Le nombre 8, c'est 5 et combien ?",
        ["2", "3", "4", "5"], 1,
        "8 = 5 + 3. En retirant cinq jetons du groupe de huit, il reste trois jetons.",
        visual=counter_groups([("5", [1, 1, 1, 1, 1]), ("3", [1, 1, 1])],
                              "Cinq et trois font huit"),
    ))

    # Q3 EN — doubles near a double
    out.append(item(
        "G1C-SF-03", PHASE, 3, "en", EN,
        "Addition", "Near doubles", "Use a double to add one more",
        "hard",
        "You know that 8 + 8 = 16. What is 8 + 9?",
        ["15", "16", "17", "18"], 2,
        "9 is one more than 8, so 8 + 9 is one more than the double 8 + 8. 16 + 1 = 17.",
        visual=number_line([(0, "0"), (8, "8"), (16, "16"), (20, "20")], 20,
                           "The double you already know"),
    ))

    # Q4 FR — addition of three numbers to 10
    out.append(item(
        "G1C-SF-04", PHASE, 4, "fr", FRA,
        "Addition de 0 à 10", "Additionner trois nombres", "Add three numbers to ten",
        "hard",
        "Combien font 2 + 3 + 4 ?",
        ["8", "9", "10", "7"], 1,
        "On additionne d'abord 2 + 3 = 5, puis 5 + 4 = 9. La réponse est 9.",
        visual=number_line([(0, "0"), (2, "2"), (3, "3"), (4, "4"), (10, "10")], 10,
                           "Les trois nombres à additionner"),
    ))

    # Q5 EN — subtraction story
    out.append(item(
        "G1C-SF-05", PHASE, 5, "en", EN,
        "Subtraction", "Story sum", "Subtract in a simple story",
        "hard",
        "13 children are on a bus. 5 get off. How many children stay on the bus?",
        ["7", "8", "9", "18"], 1,
        "Take away the children who got off: 13 - 5 = 8. Counting back five from 13 lands on 8, and 8 + 5 = 13.",
        visual=counters([10, 3]),
    ))

    # Q6 FR — before and after, two neighbours
    out.append(item(
        "G1C-SF-06", PHASE, 6, "fr", FRA,
        "Avant et après", "Les voisins d'un nombre", "Name the neighbours of a number",
        "hard",
        "Quel nombre est juste avant 10 et juste après 8 ?",
        ["7", "9", "11", "10"], 1,
        "Le nombre 9 se trouve juste après 8 et juste avant 10. C'est le seul nombre qui vérifie les deux conditions.",
        visual=number_line([(0, "0"), (2, "2"), (4, "4"), (6, "6"), (8, "8"),
                            (9, "9"), (10, "10")], 10, "La ligne des nombres"),
    ))

    # Q7 EN — comparing numbers around a boundary
    out.append(item(
        "G1C-SF-07", PHASE, 7, "en", EN,
        "Comparing numbers", "Closest to a number", "Compare distances",
        "hard",
        "Which of these numbers is closest to 30?",
        ["25", "29", "36", "20"], 1,
        "29 is 1 away from 30, 25 is 5 away, 36 is 6 away and 20 is 10 away. The smallest gap is one, so 29 is closest.",
        visual=number_line([(20, "20"), (25, "25"), (29, "29"), (30, "30"),
                            (36, "36")], 40, "The number line"),
    ))

    # Q8 FR — comparison of expressions
    out.append(item(
        "G1C-SF-08", PHASE, 8, "fr", FRA,
        "Comparaison", "Comparer deux sommes", "Compare two sums",
        "hard",
        "Quelle somme est la plus grande : 4 + 3 ou 6 + 1 ?",
        ["4 + 3", "6 + 1", "Elles sont égales", "On ne peut pas savoir"], 2,
        "4 + 3 = 7 et 6 + 1 = 7. Les deux sommes valent 7, donc elles sont égales : la réponse est « Elles sont égales ».",
        visual=counter_groups([("4 + 3", [1, 1, 1, 1, 1, 1, 1]),
                               ("6 + 1", [1, 1, 1, 1, 1, 1, 1])], "Deux sommes"),
    ))

    # Q9 EN — pattern, growing
    out.append(item(
        "G1C-SF-09", PHASE, 9, "en", EN,
        "Patterns", "Growing pattern", "Continue a growing counter pattern",
        "hard",
        "The pattern grows by one counter each time. How many counters are in the next group?",
        ["4", "5", "6", "7"], 1,
        "The groups hold 1, 2, 3 and 4 counters, so the next group holds 5. Each group is one more than the one before.",
        visual=counter_groups([("1", [1]), ("2", [1, 1]), ("3", [1, 1, 1]),
                               ("4", [1, 1, 1, 1])], "A growing pattern"),
    ))

    # Q10 FR — number families to 20
    out.append(item(
        "G1C-SF-10", PHASE, 10, "fr", FRA,
        "Les nombres de la famille", "Compter de 10 en 10", "Count on in tens",
        "hard",
        "Quel nombre vient après 10 dans la famille des nombres en 10 ?",
        ["11", "20", "12", "9"], 1,
        "Dans la famille des nombres en 10, on avance de dix à chaque fois : 10, puis 20, puis 30. Après 10 vient donc 20.",
        visual=counters([10]),
    ))

    # Q11 EN — subtraction, two steps
    out.append(item(
        "G1C-SF-11", PHASE, 11, "en", EN,
        "Subtraction", "Subtracting ten", "Take ten away from a two-digit number",
        "hard",
        "What is 10 less than 47?",
        ["37", "36", "57", "46"], 0,
        "Taking away ten changes only the tens digit: 4 tens become 3 tens, so 47 becomes 37 and the ones digit stays 7.",
        visual=counters([10, 10, 10, 10, 7]),
    ))

    # Q12 FR — addition, doubles to 10
    out.append(item(
        "G1C-SF-12", PHASE, 12, "fr", FRA,
        "Addition de 0 à 10", "Les doubles jusqu'à 10", "Recall doubles to ten",
        "hard",
        "Quel est le double de cinq ?",
        ["9", "10", "11", "55"], 1,
        "Le double de cinq vaut 10, car 5 + 5 = 10. Deux groupes de cinq jetons font bien dix jetons.",
        visual=number_line([(0, "0"), (5, "5"), (10, "10")], 10,
                           "Le double de cinq"),
    ))

    # Q13 EN — number line, halfway
    out.append(item(
        "G1C-SF-13", PHASE, 13, "en", EN,
        "Number line", "Halfway between", "Find the midpoint of a ten-step interval",
        "hard",
        "A point sits halfway between 20 and 30 on the number line. Which number is it?",
        ["24", "25", "26", "15"], 1,
        "Halfway between 20 and 30 is five steps from each end: 20 + 5 = 25. The point is exactly in the middle.",
        visual=number_line([(20, "20"), (25, "25"), (30, "30")], 30, "Halfway on the line"),
    ))

    # Q14 FR — missing addend to 10
    out.append(item(
        "G1C-SF-14", PHASE, 14, "fr", FRA,
        "Addition de 0 à 10", "Compléter à 10", "Find the missing part of ten",
        "hard",
        "Quel nombre faut-il ajouter à 3 pour obtenir 10 ?",
        ["6", "7", "8", "9"], 1,
        "Il faut ajouter 7, car 3 + 7 = 10. En complétant le groupe de trois, il faut sept jetons pour arriver à dix.",
        visual=counter_groups([("3", [1, 1, 1]), ("7", [1, 1, 1, 1, 1, 1, 1])],
                              "Trois et sept font dix"),
    ))

    # Q15 EN — shapes, straight and curved
    out.append(item(
        "G1C-SF-15", PHASE, 15, "en", EN,
        "Shapes", "Straight and curved", "Tell straight sides from curves",
        "hard",
        "Which shape is made only of straight lines?",
        ["A circle", "A triangle", "A ball", "The rim of a plate"], 1,
        "A triangle is drawn with three straight sides. A circle, a ball and a plate rim are all round, so they have no straight lines.",
        option_docs=[
            shape_spec([("circle", {})]),
            shape_spec([("triangle", {})]),
            shape_spec([("circle", {"r": 1.9})]),
            shape_spec([("circle", {"r": 1.3})]),
        ],
    ))

    # Q16 FR — comparison, ordering four numbers
    out.append(item(
        "G1C-SF-16", PHASE, 16, "fr", FRA,
        "Comparaison", "Ranger des nombres", "Order numbers from smallest to largest",
        "hard",
        "Quel rangement va du plus petit au plus grand ?",
        ["2, 7, 5", "7, 5, 2", "2, 5, 7", "5, 2, 7"], 2,
        "Du plus petit au plus grand, on rencontre 2, puis 5, puis 7. Le rangement correct est donc 2, 5, 7.",
        visual=number_line([(0, "0"), (2, "2"), (5, "5"), (7, "7"), (10, "10")], 10,
                           "La ligne des nombres"),
    ))

    # Q17 EN — numbers to 100, counting in tens past fifty
    out.append(item(
        "G1C-SF-17", PHASE, 17, "en", EN,
        "Numbers up to 100", "Counting in tens", "Count on in tens from a two-digit number",
        "hard",
        "Count on in tens from sixty. Which number do you reach after eighty?",
        ["81", "90", "100", "85"], 1,
        "Each step adds ten, so 80 + 10 = 90. The ones digit stays 0 and the tens digit goes up by one.",
        visual=counters([10, 10, 10, 10, 10, 10, 10, 10]),
    ))

    # Q18 FR — addition and subtraction together
    out.append(item(
        "G1C-SF-18", PHASE, 18, "fr", FRA,
        "Addition de 0 à 10", "Ajouter puis enlever", "Combine adding and taking away",
        "hard",
        "J'ai 4 billes. J'en gagne 3, puis j'en perds 2. Combien de billes me reste-t-il ?",
        ["4", "5", "6", "9"], 1,
        "4 + 3 = 7, puis 7 - 2 = 5. Il reste 5 billes.",
    ))

    # Q19 EN — patterns, repeats
    out.append(item(
        "G1C-SF-19", PHASE, 19, "en", EN,
        "Patterns", "Repeating pattern", "Continue a repeating shape pattern",
        "hard",
        "The pattern repeats: circle, square, circle, square, circle, … Which shape comes next?",
        ["A circle", "A square", "A triangle", "Nothing"], 1,
        "The two shapes take turns. After a circle comes a square, so the next shape is a square.",
    ))

    # Q20 FR — reading a number in words
    out.append(item(
        "G1C-SF-20", PHASE, 20, "fr", FRA,
        "Écriture en lettres", "Écrire en lettres", "Match the word to the figure",
        "hard",
        "Quel nombre correspond au mot « neuf » ?",
        ["5", "9", "6", "19"], 1,
        "« Neuf » s'écrit avec le chiffre 9. Le chiffre 6 s'écrit « six » et le chiffre 5 s'écrit « cinq ».",
    ))

    return out
