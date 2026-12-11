"""Abacus Mental Math Competition — Grade 1 (CI) — Phase 4, Final.

Twenty questions that separate the strongest Grade 1 mathematicians. Every one
is solvable by a child who has mastered the two submitted AOCs — nothing here
leaves the curriculum — but each needs either two linked steps, a general
insight rather than a calculation, or the rejection of a plausible wrong idea.
"""
import figures as F
from common import item
from comp_elimination import EN_N50, EN_A20, EN_S20, EN_SHAPE, EN_N100, FR_10

PHASE = "Final"
DIFF = "competition"


def items():
    out = []
    n = [0]

    def add(aoc, topic, subtopic, skill,
            prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure=None, counts=None):
        n[0] += 1
        it = item(f"G1-C-FIN-{n[0]:02d}", aoc, topic, subtopic, skill, DIFF,
                  prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure)
        if counts is not None:
            it["figure_counts"] = counts
        out.append(it)

    # 1 — a general claim about zero (English AOC 2 & 3)
    add(EN_A20, EN_A20, "What adding zero always does",
        "Generalise the effect of adding zero to any number.",
        "A number has 0 added to it. What is the answer always?",
        "On ajoute 0 à un nombre. Qu'obtient-on toujours ?",
        ["0", "one more than the number", "the same number", "ten more"],
        ["0", "un de plus que le nombre", "le même nombre", "dix de plus"], 2,
        "Adding nothing cannot change what is there, so the number stays the same. "
        "Try 5 + 0 = 5, 28 + 0 = 28, 100 + 0 = 100.",
        "Ajouter rien ne peut changer ce qui est là : le nombre reste le même. "
        "Essaie 5 + 0 = 5, 28 + 0 = 28, 100 + 0 = 100.")

    # 2 — difference is invariant under a shift (English AOC 3)
    add(EN_S20, EN_S20, "A difference that does not change",
        "Recognise that adding the same amount to both numbers keeps the gap.",
        "The gap between 8 and 3 is 5. Both numbers are increased by 2. "
        "What is the gap between them now?",
        "L'écart entre 8 et 3 est 5. On augmente les deux nombres de 2. "
        "Quel est l'écart entre eux maintenant ?",
        ["3", "5", "7", "9"], ["3", "5", "7", "9"], 1,
        "Both numbers grew by the same 2, so the gap between them is unchanged: "
        "10 - 5 = 5, the same as the original 8 - 3 = 5. The extra 2 cancels out.",
        "Les deux nombres ont augmenté du même 2, donc l'écart entre eux ne change pas : "
        "10 - 5 = 5. Le 2 ajouté s'annule.")

    # 3 — place value generalisation (English AOC 5)
    add(EN_N100, EN_N100, "Which digit tells you the tens",
        "Generalise how to read the tens digit of any two-digit number.",
        "In any two-digit number, which digit tells you how many tens there are?",
        "Dans tout nombre à deux chiffres, quel chiffre indique le nombre de dizaines ?",
        ["The digit on the right", "The digit on the left", "The bigger digit",
         "Neither digit"],
        ["Le chiffre de droite", "Le chiffre de gauche", "Le chiffre le plus grand",
         "Aucun des deux"], 1,
        "A two-digit number is written tens then ones, so the right-hand digit counts "
        "ones and the left-hand digit counts tens. In 47 there are 4 tens and 7 ones.",
        "Un nombre à deux chiffres s'écrit dizaines puis unités : le chiffre de droite "
        "compte les unités et celui de gauche les dizaines. Dans 47, il y a 4 dizaines "
        "et 7 unités.")

    # 4 — a two-step word problem (English AOC 2 & 3)
    add(EN_S20, EN_S20, "A two-step story with a total",
        "Add then take away within a story and keep track of the total.",
        "A box has 9 red balls and 8 blue balls. 6 balls are taken out. "
        "How many balls are still in the box?",
        "Une boîte contient 9 balles rouges et 8 balles bleues. On en retire 6. "
        "Combien de balles reste-t-il dans la boîte ?",
        ["11", "12", "17", "23"], ["11", "12", "17", "23"], 0,
        "First find the total: 9 + 8 = 17. Then take 6 away: 17 - 6 = 11. "
        "Check: 11 + 6 = 17.",
        "Cherche d'abord le total : 9 + 8 = 17. Puis enlève 6 : 17 - 6 = 11. "
        "Vérifie : 11 + 6 = 17.")

    # 5 — parity of a difference (English AOC 1)
    add(EN_N50, EN_N50, "Odd minus odd",
        "Reason about the parity of a difference without calculating it.",
        "An odd number has an odd number taken away. What is the answer always?",
        "On enlève un nombre impair à un nombre impair. Qu'obtient-on toujours ?",
        ["odd", "even", "zero", "one"], ["impair", "pair", "zéro", "un"], 1,
        "Two odd numbers are each one more than an even number, so the two leftovers "
        "cancel. Try 9 - 5 = 4 and 11 - 7 = 4: both are even.",
        "Deux nombres impairs valent chacun un de plus qu'un nombre pair ; les deux "
        "unités en trop s'annulent. Essaie 9 - 5 = 4 et 11 - 7 = 4 : les deux sont pairs.")

    # 6 — figure: which is missing (English AOC 5)
    add(EN_N100, EN_N100, "The missing mark on a hundred line",
        "Deduce a missing multiple of ten from its neighbours.",
        "The line counts in tens and one tick has no label. What number belongs at that tick?",
        "La droite compte de dix en dix et un repère n'a pas d'étiquette. "
        "Quel nombre va à ce repère ?",
        ["40", "50", "60", "30"], ["40", "50", "60", "30"], 1,
        "The line counts in tens: 0, 10, 20, 30, 40, then the bare tick, then 60. "
        "The only ten between 40 and 60 is 50, so the bare tick is 50.",
        "La droite compte de dix en dix : 0, 10, 20, 30, 40, puis le repère vide, puis 60. "
        "La seule dizaine entre 40 et 60 est 50 : le repère vide est 50.",
        F.number_lines([F.number_line_line("", 100,
            [(0, 0), (10, 10), (20, 20), (30, 30), (40, 40), (50, None), (60, 60),
             (70, 70), (80, 80), (90, 90), (100, 100)])]))

    # 7 — shape reasoning with a square (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "What a square is made of",
        "Reason about the minimum description that identifies a square.",
        "Which of these tells you for certain that a shape is a square?",
        "Laquelle de ces phrases prouve à coup sûr qu'une forme est un carré ?",
        ["It has 4 sides", "It has 4 equal straight sides and 4 square corners",
         "It is big", "It has no corners"],
        ["Elle a 4 côtés", "Elle a 4 côtés droits égaux et 4 angles droits",
         "Elle est grande", "Elle n'a aucun angle"], 1,
        "Four sides is not enough: a rectangle also has four sides. A square needs four "
        "equal straight sides and four square corners. A shape with no corners is a circle.",
        "Quatre côtés ne suffisent pas : un rectangle en a aussi quatre. Un carré exige "
        "quatre côtés droits égaux et quatre angles droits. Une forme sans angle est un cercle.")

    # 8 — counting in groups efficiently (English AOC 1 & 2, visual)
    add(EN_A20, EN_A20, "Counting a large set in groups",
        "Count a structured set by rows rather than one at a time.",
        "The counters are arranged in equal rows. How many counters are there altogether?",
        "Les jetons sont rangés en rangées égales. Combien y a-t-il de jetons en tout ?",
        ["18", "20", "22", "24"], ["18", "20", "22", "24"], 1,
        "There are 4 rows with 5 counters in each. Counting in fives four times: "
        "5, 10, 15, 20. So there are 20 counters.",
        "Il y a 4 rangées de 5 jetons. En comptant de cinq en cinq, quatre fois : "
        "5, 10, 15, 20. Il y a donc 20 jetons.",
        F.dots([5, 5, 5, 5]), counts=[20])

    # 9 — a number puzzle with two clues (English AOC 5)
    add(EN_N100, EN_N100, "A number from two clues",
        "Combine a place-value clue with a before/after clue.",
        "I am between 60 and 70. My ones digit is 3. Which number am I?",
        "Je suis entre 60 et 70. Mon chiffre des unités est 3. Quel nombre suis-je ?",
        ["36", "63", "73", "60"], ["36", "63", "73", "60"], 1,
        "Between 60 and 70 the tens digit must be 6. With ones digit 3 the number is 63. "
        "36 has the digits the other way round, and 73 is above 70.",
        "Entre 60 et 70, le chiffre des dizaines doit être 6. Avec 3 comme chiffre des "
        "unités, le nombre est 63. 36 a les chiffres inversés et 73 dépasse 70.")

    # 10 — order of operations in a story (English AOC 3)
    add(EN_S20, EN_S20, "Working out a total that was taken from",
        "Reverse a two-step story to recover the starting number.",
        "Some sweets were in a jar. 5 were eaten, then 3 more, and 9 are left. "
        "How many sweets were in the jar at the start?",
        "Il y avait des bonbons dans un bocal. On en a mangé 5, puis 3, et il en reste 9. "
        "Combien de bonbons y avait-il dans le bocal au départ ?",
        ["11", "17", "7", "14"], ["11", "17", "7", "14"], 1,
        "Add back everything eaten: 9 + 3 + 5 = 17. Check forwards: 17 - 5 = 12, "
        "12 - 3 = 9.",
        "Rajoute tout ce qui a été mangé : 9 + 3 + 5 = 17. Vérifie dans l'autre sens : "
        "17 - 5 = 12, puis 12 - 3 = 9.")

    # 11 — doubling and halving link (English AOC 2)
    add(EN_A20, EN_A20, "Halving to double-check",
        "Check an addition by halving the total of two equal parts.",
        "Two equal groups together hold 18 counters. How many are in one group?",
        "Deux groupes égaux contiennent ensemble 18 jetons. Combien y a-t-il de jetons "
        "dans un seul groupe ?",
        ["8", "9", "10", "16"], ["8", "9", "10", "16"], 1,
        "Half of 18 is 9, because 9 + 9 = 18. So each group holds 9 counters.",
        "La moitié de 18 est 9, car 9 + 9 = 18. Chaque groupe contient donc 9 jetons.")

    # 12 — comparing many numbers (English AOC 5)
    add(EN_N100, EN_N100, "The smallest of four",
        "Find the smallest number when the tens digits differ.",
        "Which of these is the smallest number?",
        "Lequel de ces nombres est le plus petit ?",
        ["54", "45", "5", "40"], ["54", "45", "5", "40"], 2,
        "5 is a single digit, so it has no tens at all. 45 and 40 have four tens and 54 "
        "has five, so 5 is the smallest.",
        "5 est un nombre à un chiffre : il n'a aucune dizaine. 45 et 40 ont quatre "
        "dizaines et 54 en a cinq ; 5 est donc le plus petit.")

    # 13 — shape pattern continuation (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "A growing shape pattern",
        "Continue a pattern in which the number of shapes grows.",
        "A pattern of counters grows like this: 3, 6, 9, 12, ... How many counters are "
        "in the next figure?",
        "Une suite de jetons grandit ainsi : 3, 6, 9, 12, ... Combien de jetons compte "
        "la figure suivante ?",
        ["13", "14", "15", "18"], ["13", "14", "15", "18"], 2,
        "Each figure has 3 more counters than the one before. 12 + 3 = 15.",
        "Chaque figure a 3 jetons de plus que la précédente. 12 + 3 = 15.")

    # 14 — reasoning with a comparison and a sum (English AOC 2 & 5)
    add(EN_A20, EN_A20, "Two sums, one comparison",
        "Compare two sums that share a number.",
        "Which is greater: 9 + 4 or 9 + 5?",
        "Qu'est-ce qui est plus grand : 9 + 4 ou 9 + 5 ?",
        ["9 + 4", "9 + 5", "They are equal", "It cannot be decided"],
        ["9 + 4", "9 + 5", "Ils sont égaux", "On ne peut pas décider"], 1,
        "Both sums start with 9 and only the second number differs. Since 5 is more than "
        "4, the sum 9 + 5 is greater.",
        "Les deux sommes commencent par 9 et seul le second nombre diffère. Comme 5 est "
        "plus grand que 4, la somme 9 + 5 est plus grande.")

    # 15 — a set split into equal rows (English AOC 1)
    add(EN_N50, EN_N50, "Rows and columns of a set",
        "Recognise that a set arranged in rows can be counted by its rows.",
        "A set of 12 counters is put into 3 equal rows. How many counters are in each row?",
        "Un ensemble de 12 jetons est rangé en 3 rangées égales. Combien de jetons y a-t-il "
        "dans chaque rangée ?",
        ["3", "4", "6", "9"], ["3", "4", "6", "9"], 1,
        "12 shared into 3 equal rows: 4 in each, because 4 + 4 + 4 = 12.",
        "12 partagé en 3 rangées égales donne 4 par rangée, car 4 + 4 + 4 = 12.")

    # 16 — before/after with a between clue (English AOC 1)
    add(EN_N50, EN_N50, "Two up from a number",
        "Move two places along the counting sequence.",
        "Start at 38 and count on 2 more numbers. Where do you land?",
        "Pars de 38 et compte 2 nombres de plus. Où arrives-tu ?",
        ["36", "39", "40", "48"], ["36", "39", "40", "48"], 2,
        "One step forward from 38 is 39, and the next is 40. Moving two on from 38 "
        "lands on 40.",
        "Un pas après 38 donne 39, et le suivant 40. En avançant de deux à partir de 38, "
        "on arrive à 40.")

    # 17 — difference between two shapes (English AOC 4)
    add(EN_SHAPE, EN_SHAPE, "The difference between a square and a rectangle",
        "Distinguish a square from a rectangle by side length.",
        "A rectangle has 4 straight sides and 4 square corners. What makes a square "
        "different from a rectangle?",
        "Un rectangle a 4 côtés droits et 4 angles droits. Qu'est-ce qui distingue un "
        "carré d'un rectangle ?",
        ["A square has more corners", "All four sides of a square are equal",
         "A square has curved sides", "A square has three sides"],
        ["Un carré a plus d'angles", "Les quatre côtés d'un carré sont égaux",
         "Un carré a des côtés courbes", "Un carré a trois côtés"], 1,
        "Both have four square corners. In a square all four sides are the same length, "
        "while a rectangle can have two long sides and two short ones.",
        "Les deux ont quatre angles droits. Dans un carré, les quatre côtés ont la même "
        "longueur ; un rectangle peut avoir deux côtés longs et deux courts.")

    # 18 — a mental chain (English AOC 2)
    add(EN_A20, EN_A20, "A short chain of operations",
        "Hold an intermediate result and apply a second operation.",
        "Take 10, add 5, then take away 8. What is the answer?",
        "Prends 10, ajoute 5, puis enlève 8. Quel est le résultat ?",
        ["6", "7", "8", "13"], ["6", "7", "8", "13"], 1,
        "10 + 5 = 15, and 15 - 8 = 7. Check by adding back: 7 + 8 = 15.",
        "10 + 5 = 15, et 15 - 8 = 7. Vérifie en rajoutant : 7 + 8 = 15.")

    # 19 — French AOC strand: addition 0-10 with a missing number
    add(FR_10, "Numbers up to 10", "The missing number within ten",
        "Find the missing number in an addition within ten.",
        "? + 4 = 9. Which number belongs in the box?",
        "? + 4 = 9. Quel nombre va dans la case ?",
        ["3", "4", "5", "13"], ["3", "4", "5", "13"], 2,
        "Count on from 4 until you reach 9: 5, 6, 7, 8, 9 is five steps. "
        "So the box holds 5. Check: 5 + 4 = 9.",
        "Compte à partir de 4 jusqu'à 9 : cela fait cinq pas. La case contient 5. "
        "Vérifie : 5 + 4 = 9.")

    # 20 — the strongest discriminator: two linked comparisons (English AOC 5)
    add(EN_N100, EN_N100, "A number bigger than one and smaller than another",
        "Find the number that satisfies two inequalities at once.",
        "Which number is bigger than 56 but smaller than 60?",
        "Quel nombre est plus grand que 56 mais plus petit que 60 ?",
        ["66", "56", "58", "50"], ["66", "56", "58", "50"], 2,
        "Of the four choices, 66 and 50 are outside the range and 56 is not bigger than "
        "56. 58 is bigger than 56 and smaller than 60, so 58 is the only choice that fits.",
        "Parmi les quatre choix, 66 et 50 sortent de l'intervalle et 56 n'est pas plus "
        "grand que 56. 58 est plus grand que 56 et plus petit que 60 : c'est le seul "
        "choix qui convient.")

    return out
