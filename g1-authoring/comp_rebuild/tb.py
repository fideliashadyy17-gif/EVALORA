"""Tie-Breaker — 10 questions, English odd positions, French even positions.

The most discriminating items in the competition: they separate two candidates
who are otherwise level, so each one needs care rather than speed. They stay
inside Grade 1 in both languages.
English items: English Mathematics AOC. French items: French Mathématiques AOC.
"""
from __future__ import annotations

from lib import counter_groups, counters, item, number_line, table

PHASE = "tie_breaker"
EN = "Numbers up to 50"
FRA = "Les nombres de 0 à 10"


def items():
    out = []

    # Q1 EN — the gap between two numbers
    out.append(item(
        "G1C-TB-01", PHASE, 1, "en", EN,
        "Number line", "The gap between numbers", "Measure a distance on the number line",
        "competition",
        "How many steps are there from 34 to 40 on the number line?",
        ["5", "6", "7", "4"], 1,
        "Count the steps: 35, 36, 37, 38, 39, 40. That is six steps, and 34 + 6 = 40.",
        visual=number_line([(30, "30"), (34, "34"), (40, "40"), (45, "45"), (50, "50")], 50,
                           "From 34 to 40"),
    ))

    # Q2 FR — the whole family, precisely bounded
    out.append(item(
        "G1C-TB-02", PHASE, 2, "fr", FRA,
        "Les nombres de la famille", "Toute la famille jusqu'à 20",
        "List a family inside a boundary",
        "competition",
        "Quels nombres de la famille du 8 trouve-t-on entre 0 et 20 ?",
        ["8, 18", "8, 18, 28", "8, 9, 10", "18 seulement"], 0,
        "La famille du 8 rassemble les nombres terminés par 8 : 8 puis 18. Le nombre 28 dépasse 20 et 9 ne se termine pas par 8. La réponse est donc 8, 18.",
    ))

    # Q3 EN — place value, two-digit reasoning
    out.append(item(
        "G1C-TB-03", PHASE, 3, "en", EN,
        "Place value", "How many ones", "Count the ones in a two-digit number",
        "competition",
        "How many ones are in the number 50?",
        ["0", "5", "50", "10"], 0,
        "50 is 5 tens and 0 ones: ten, twenty, thirty, forty, fifty and nothing left over. The ones digit is 0, so there are no loose ones.",
        visual=counters([10, 10, 10, 10, 10]),
    ))

    # Q4 FR — two-step addition and subtraction to 10
    out.append(item(
        "G1C-TB-04", PHASE, 4, "fr", FRA,
        "Addition de 0 à 10", "Deux opérations", "Chain an addition and a subtraction",
        "competition",
        "Koffi a 2 billes, il en gagne 6, puis il en perd 5. Combien de billes a-t-il alors ?",
        ["2", "3", "4", "8"], 1,
        "2 + 6 = 8 billes après la partie gagnée. Puis 8 - 5 = 3. Il a donc 3 billes.",
        visual=counter_groups([("2 + 6", [1] * 8)], "Huit billes, puis on en retire cinq"),
    ))

    # Q5 EN — doubling pattern continued
    out.append(item(
        "G1C-TB-05", PHASE, 5, "en", EN,
        "Patterns", "Doubling pattern", "Continue a doubling pattern twice",
        "competition",
        "The counters double each time: 2, 4, 8, … How many are in the next group?",
        ["10", "16", "12", "9"], 1,
        "The rule is to double: 2 + 2 = 4 and 4 + 4 = 8. Doubling 8 gives 16, so the next group holds 16 counters.",
        visual=counter_groups([("2", [1, 1]), ("4", [1, 1, 1, 1]),
                               ("8", [1, 1, 1, 1, 1, 1, 1, 1])], "A doubling pattern"),
    ))

    # Q6 FR — a sum that must reach exactly ten
    out.append(item(
        "G1C-TB-06", PHASE, 6, "fr", FRA,
        "Addition de 0 à 10", "Atteindre dix exactement", "Find the pair that makes ten",
        "competition",
        "Quelle somme donne exactement 10 ?",
        ["4 + 5", "6 + 3", "7 + 3", "2 + 9"], 2,
        "7 + 3 = 10. Les autres donnent 4 + 5 = 9, 6 + 3 = 9 et 2 + 9 = 11, donc aucune ne fait exactement dix.",
        visual=counter_groups([("7", [1, 1, 1, 1, 1, 1, 1]), ("3", [1, 1, 1])],
                              "Sept et trois font dix"),
    ))

    # Q7 EN — ordering three two-digit numbers
    out.append(item(
        "G1C-TB-07", PHASE, 7, "en", EN,
        "Comparing numbers", "Ordering three numbers", "Order three numbers near fifty",
        "competition",
        "Which list is in order from largest to smallest?",
        ["31, 43, 52", "52, 43, 31", "43, 52, 31", "52, 31, 43"], 1,
        "From largest to smallest we start at the biggest: 52, then 43, then 31. Check the tens: 5, then 4, then 3. The correct list is 52, 43, 31.",
        visual=counters([10, 10, 10, 10, 10, 2]),
    ))

    # Q8 FR — before and after, a hidden number
    out.append(item(
        "G1C-TB-08", PHASE, 8, "fr", FRA,
        "Avant et après", "Deux indices", "Combine two clues about one number",
        "competition",
        "Quel nombre vient après 9 et avant 11 ?",
        ["8", "10", "12", "9"], 1,
        "Le nombre 10 vient juste après 9 et juste avant 11. C'est le seul nombre qui répond aux deux indices.",
        visual=number_line([(0, "0"), (4, "4"), (8, "8"), (9, "9"), (10, "10"),
                            (11, "11"), (12, "12")], 12, "La ligne des nombres"),
    ))

    # Q9 EN — subtraction story with a comparison
    out.append(item(
        "G1C-TB-09", PHASE, 9, "en", EN,
        "Subtraction", "Story sum", "Solve a two-step subtraction story",
        "competition",
        "Aminat has 20 oranges. She sells 7 in the morning and 6 in the evening. How many oranges does she have left?",
        ["7", "13", "6", "14"], 0,
        "She sells 7 + 6 = 13 oranges altogether, so 20 - 13 = 7 are left. Selling them one group at a time also works: 20 - 7 = 13, then 13 - 6 = 7.",
        visual=counters([10, 10]),
    ))

    # Q10 FR — a number written in words, with a decoy ten
    out.append(item(
        "G1C-TB-10", PHASE, 10, "fr", FRA,
        "Écriture en lettres", "Lire un nombre en lettres", "Read a two-word number name",
        "competition",
        "Quel nombre correspond au mot « dix » ?",
        ["2", "10", "12", "1"], 1,
        "« Dix » s'écrit 10. Le chiffre 1 s'écrit « un » et le nombre 12 s'écrit « douze ». Il ne faut pas confondre dix et douze.",
    ))

    return out
