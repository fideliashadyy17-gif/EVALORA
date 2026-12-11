"""Abacus Mental Math Competition — Grade 1 (CI) — Phase 5, Tie-Breaker.

Exactly ten. These exist for one purpose: to separate two candidates who have
scored the same across the first eighty questions. So every item here needs a
step that a competent child can get wrong — a reversed digit, a near miss on a
parity, a reversed subtraction — and none of them is a hard version of an
earlier question. Nothing here is a re-used stem at higher difficulty.
"""
import figures as F
from common import item
from comp_elimination import EN_N50, EN_A20, EN_S20, EN_SHAPE, EN_N100, FR_10

PHASE = "Tie-Breaker"
DIFF = "competition"


def items():
    out = []
    n = [0]

    def add(aoc, topic, subtopic, skill,
            prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure=None, counts=None):
        n[0] += 1
        it = item(f"G1-C-TB-{n[0]:02d}", aoc, topic, subtopic, skill, DIFF,
                  prompt_en, prompt_fr, opts_en, opts_fr, answer, sol_en, sol_fr, figure)
        if counts is not None:
            it["figure_counts"] = counts
        out.append(it)

    # 1 — reversed digits are a different number (place value)
    add(EN_N100, EN_N100, "Reversing the digits",
        "Recognise the number of tens versus ones when digits are read in order.",
        "I have 5 tens and 2 ones. If the two digits are swapped, what number do I have?",
        "J'ai 5 dizaines et 2 unités. Si on inverse les deux chiffres, quel nombre obtient-on ?",
        ["25", "52", "50", "27"], ["25", "52", "50", "27"], 0,
        "5 tens and 2 ones make 52. Swapping the digits puts the 2 in the tens and the 5 "
        "in the ones: 25.",
        "5 dizaines et 2 unités font 52. En inversant, le 2 passe aux dizaines et le 5 "
        "aux unités : 25.")

    # 2 — difference invariant, both up (a different instance of the idea, applied backwards)
    add(EN_S20, EN_S20, "A gap that survives a change",
        "Use the invariance of a difference to identify the matching pair.",
        "Which subtraction has the same answer as 13 - 7?",
        "Quelle soustraction a le même résultat que 13 - 7 ?",
        ["12 - 7", "14 - 8", "13 - 6", "15 - 7"],
        ["12 - 7", "14 - 8", "13 - 6", "15 - 7"], 1,
        "13 - 7 = 6. In 14 - 8 both numbers are 1 more than in 13 - 7, so the gap is "
        "unchanged: 14 - 8 = 6. 12 - 7 = 5, 13 - 6 = 7 and 15 - 7 = 8.",
        "13 - 7 = 6. Dans 14 - 8, les deux nombres valent 1 de plus que dans 13 - 7, "
        "donc l'écart ne change pas : 14 - 8 = 6. 12 - 7 = 5, 13 - 6 = 7 et 15 - 7 = 8.")

    # 3 — counting by fives (English AOC 5, counting in tens / grouping)
    add(EN_N100, EN_N100, "Counting in fives to a hundred",
        "Continue a sequence that goes up in fives and crosses a ten.",
        "What comes next: 75, 80, 85, ...?",
        "Quel nombre vient ensuite : 75, 80, 85, ... ?",
        ["86", "90", "95", "91"], ["86", "90", "95", "91"], 1,
        "Each number is 5 more than the one before. 85 + 5 = 90. The ones digit alternates "
        "5 and 0, so after 85 comes 90.",
        "Chaque nombre vaut 5 de plus que le précédent. 85 + 5 = 90. Le chiffre des unités "
        "alterne 5 et 0, donc après 85 vient 90.")

    # 4 — a figure where the count must be built, not read
    add(EN_A20, EN_A20, "Reaching a target from a figure",
        "Find how many more are needed to reach a target, from a structured figure.",
        "The picture shows counters. How many more counters are needed to reach 25?",
        "L'image montre des jetons. Combien de jetons faut-il encore pour atteindre 25 ?",
        ["8", "9", "10", "11"], ["8", "9", "10", "11"], 1,
        "The counters are 4 columns of 4, which is 16. Count on from 16 to 25: "
        "17, 18, 19, 20, 21, 22, 23, 24, 25 is 9 more.",
        "Les jetons forment 4 colonnes de 4, soit 16. Compte de 16 jusqu'à 25 : "
        "cela fait 9 de plus.",
        F.dots([4, 4, 4, 4]), counts=[16])

    # 5 — an odd number of odd numbers
    add(EN_N50, EN_N50, "Three odd numbers",
        "Extend parity reasoning from two addends to three.",
        "Three odd numbers are added together. Is the total odd or even?",
        "On additionne trois nombres impairs. Le total est-il impair ou pair ?",
        ["Always odd", "Always even", "Zero", "It cannot be decided"],
        ["Toujours impair", "Toujours pair", "Zéro", "On ne peut pas décider"], 0,
        "Two odd numbers make an even number. Adding a third odd number to an even one "
        "leaves one over, which is odd. Try 1 + 3 + 5 = 9 and 3 + 5 + 7 = 15.",
        "Deux impairs donnent un pair. En ajoutant un troisième impair à un pair, il reste "
        "un de trop : le total est impair. Essaie 1 + 3 + 5 = 9 et 3 + 5 + 7 = 15.")

    # 6 — the number line with two blank ticks
    add(EN_N100, EN_N100, "Two missing marks on a hundred line",
        "Deduce two consecutive missing multiples of ten.",
        "The line counts in tens. Two ticks have no labels and they are next to each other. "
        "Which pair of numbers belongs on them?",
        "La droite compte de dix en dix. Deux repères voisins n'ont pas d'étiquette. "
        "Quel couple de nombres leur correspond ?",
        ["40 and 50", "50 and 60", "60 and 70", "70 and 80"],
        ["40 and 50", "50 et 60", "60 et 70", "70 et 80"], 0,
        "The tick before the pair is labelled 30 and the tick after is labelled 60. "
        "Counting in tens: 30, then 40, then 50, then 60. The pair is 40 and 50.",
        "Le repère avant le couple porte 30 et celui d'après porte 60. En comptant de dix "
        "en dix : 30, puis 40, puis 50, puis 60. Le couple est 40 et 50.",
        F.number_lines([F.number_line_line("", 100,
            [(0, 0), (10, 10), (20, 20), (30, 30), (40, None), (50, None), (60, 60),
             (70, 70), (80, 80), (90, 90), (100, 100)])]))

    # 7 — a square turned is still a square
    add(EN_SHAPE, EN_SHAPE, "Which property a turn cannot change",
        "Identify the property of a shape that survives being turned.",
        "A square is turned so that one corner points up. Which property is unchanged?",
        "On tourne un carré pour qu'un sommet pointe vers le haut. Quelle propriété ne "
        "change pas ?",
        ["The direction it points", "Its four equal sides",
         "Where it sits on the page", "The way the corners face"],
        ["La direction vers laquelle il pointe", "Ses quatre côtés égaux",
         "Sa place sur la page", "L'orientation de ses angles"], 1,
        "Turning changes direction and position, not measurements. The four sides stay "
        "equal and the four corners stay square, so its four equal sides are unchanged.",
        "Tourner change la direction et la position, pas les mesures. Les quatre côtés "
        "restent égaux et les angles restent droits ; ses quatre côtés égaux ne changent pas.")

    # 8 — a two-step reversal with a comparison
    add(EN_S20, EN_S20, "Two reversals in one story",
        "Recover a starting number when two different amounts were removed.",
        "A tray had some eggs. 4 broke and 9 were used, and 6 are left. "
        "How many eggs were on the tray at the start?",
        "Un plateau contenait des œufs. 4 se sont cassés et 9 ont été utilisés, et il en "
        "reste 6. Combien d'œufs y avait-il au départ sur le plateau ?",
        ["19", "17", "13", "15"], ["19", "17", "13", "15"], 0,
        "Add back everything that left: 6 + 9 + 4 = 19. Check forwards: 19 - 4 = 15, "
        "15 - 9 = 6.",
        "Rajoute tout ce qui est parti : 6 + 9 + 4 = 19. Vérifie dans l'autre sens : "
        "19 - 4 = 15, puis 15 - 9 = 6.")

    # 9 — largest two-digit number with a constraint
    add(EN_N100, EN_N100, "The greatest with a condition",
        "Find the greatest number satisfying two place-value conditions.",
        "What is the greatest two-digit number whose digits add up to 5?",
        "Quel est le plus grand nombre à deux chiffres dont la somme des chiffres fait 5 ?",
        ["50", "41", "32", "23"], ["50", "41", "32", "23"], 0,
        "To make the number as large as possible, put as much as possible in the tens: "
        "5 tens and 0 ones gives 50, and 5 + 0 = 5. 41 is smaller because it has 4 tens.",
        "Pour rendre le nombre le plus grand possible, mets le plus possible dans les "
        "dizaines : 5 dizaines et 0 unité donnent 50, et 5 + 0 = 5. 41 est plus petit "
        "car il n'a que 4 dizaines.")

    # 10 — French AOC strand, hardest: two conditions within ten
    add(FR_10, "Numbers up to 10", "Two conditions within ten",
        "Combine a comparison with a missing-addend condition within ten.",
        "Which number is greater than 6 and makes ? + 2 = 9 true?",
        "Quel nombre est plus grand que 6 et rend vraie l'égalité ? + 2 = 9 ?",
        ["5", "7", "8", "11"], ["5", "7", "8", "11"], 1,
        "For ? + 2 = 9 the missing number is 7, because 7 + 2 = 9. 7 is greater than 6, "
        "so it meets both conditions. 8 would give 10, and 5 is not greater than 6.",
        "Pour ? + 2 = 9, le nombre manquant est 7, car 7 + 2 = 9. 7 est plus grand que 6, "
        "donc les deux conditions sont remplies. 8 donnerait 10, et 5 n'est pas plus grand que 6.")

    return out
