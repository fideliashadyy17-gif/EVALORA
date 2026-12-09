"""Grade 2 — CP · Banque de questions en français (200 items).

Domaines de concentration, tels qu'approuvés (Jérémia Azandegbe, 2026-12-05) :

    1. Addition sans retenue, des nombres de 0 à 300
    2. Addition avec retenue, des nombres de 0 à 300
    3. Soustraction sans retenue, des nombres de 0 à 300
    4. Soustraction avec retenue, des nombres de 0 à 300
    5. Ranger les nombres dans l'ordre croissant et décroissant
    6. Comptage et décomptage des nombres
"""
from __future__ import annotations

from typing import Dict

import gen_common as g

F1 = "Addition sans retenue, des nombres de 0 à 300"
F2 = "Addition avec retenue, des nombres de 0 à 300"
F3 = "Soustraction sans retenue, des nombres de 0 à 300"
F4 = "Soustraction avec retenue, des nombres de 0 à 300"
F5 = "Ranger les nombres dans l'ordre croissant et décroissant"
F6 = "Comptage et décomptage des nombres"


def build() -> Dict:
    b = g.Bank("CP-FR", "Grade 2", "CP", "fr", [F1, F2, F3, F4, F5, F6], seed=203)

    # ── 1 · addition sans retenue ──────────────────────────────────────

    pairs = [(24, 35), (42, 16), (53, 24), (61, 28), (37, 41), (126, 143), (214, 35),
             (152, 26), (203, 74), (118, 61), (271, 18), (60, 129)]
    for x, y in pairs:
        total = x + y
        b.add(F1, "easy" if total < 100 else "medium",
              f"Calcule ${x} + {y}$.",
              f"${total}$",
              [f"${total - 10}$", f"${total + 10}$", f"${abs(x - y)}$"],
              f"On additionne les dizaines puis les unités, sans retenue : "
              f"${x // 10 * 10} + {y // 10 * 10} = {(x // 10 + y // 10) * 10}$ et "
              f"${x % 10} + {y % 10} = {x % 10 + y % 10}$, donc ${total}$. "
              f"Les unités ne dépassent pas $9$, il n'y a rien à retenir.",
              "Additionner deux nombres sans retenue (0 à 300).")

    for x, y, z in ((21, 34, 12), (43, 25, 11), (112, 43, 24), (201, 52, 36)):
        total = x + y + z
        b.add(F1, "medium",
              f"Calcule ${x} + {y} + {z}$.",
              f"${total}$",
              [f"${total - 10}$", f"${x + y}$", f"${total + 10}$"],
              f"On regroupe les centaines, les dizaines et les unités : "
              f"${x} + {y} + {z} = {total}$. Les unités donnent "
              f"${x % 10} + {y % 10} + {z % 10} = {x % 10 + y % 10 + z % 10}$, sans retenue.",
              "Additionner trois nombres sans retenue.")

    stories = [
        ("Un fleuriste a $124$ roses blanches et $152$ roses rouges.", 124, 152,
         "Combien de roses a-t-il en tout ?"),
        ("Une bibliothèque possède $203$ livres de contes et $145$ livres de poésie.", 203, 145,
         "Combien de livres possède-t-elle en tout ?"),
        ("Un bus transporte $112$ adultes et $76$ enfants.", 112, 76,
         "Combien de personnes transporte-t-il ?"),
        ("Awa collectionne $134$ timbres et sa sœur lui en donne $45$.", 134, 45,
         "Combien de timbres a-t-elle maintenant ?"),
        ("Un marchand vend $231$ oranges le matin et $58$ l'après-midi.", 231, 58,
         "Combien d'oranges a-t-il vendues dans la journée ?"),
    ]
    for setup, x, y, q in stories:
        b.add(F1, "medium", f"{setup} {q}", f"${x + y}$",
              [f"${x + y - 10}$", f"${abs(x - y)}$", f"${x + y + 10}$"],
              f"On additionne les deux quantités : ${x} + {y} = {x + y}$. "
              f"Les unités ne dépassent pas $9$, donc il n'y a pas de retenue.",
              "Résoudre un problème additif simple.")

    # ── 2 · addition avec retenue ──────────────────────────────────────
    carry = [(28, 15), (37, 26), (49, 23), (56, 18), (67, 25), (38, 44), (59, 34), (46, 39),
             (147, 36), (258, 17), (163, 29), (286, 14)]
    for x, y in carry:
        total = x + y
        b.add(F2, "medium",
              f"Calcule ${x} + {y}$. (Attention à la retenue.)",
              f"${total}$",
              [f"${total - 10}$", f"${total + 10}$", f"${x + (y % 10)}$"],
              f"Les unités donnent ${x % 10} + {y % 10} = {x % 10 + y % 10}$, soit "
              f"${x % 10 + y % 10 - 10}$ unités et $1$ dizaine à retenir. "
              f"Les dizaines deviennent ${x // 10} + {y // 10} + 1$, d'où ${total}$.",
              "Additionner avec retenue (0 à 300).")

    for x, y, z in ((27, 18, 16), (45, 29, 13), (136, 28, 17), (214, 39, 26)):
        total = x + y + z
        b.add(F2, "hard",
              f"Calcule ${x} + {y} + {z}$.",
              f"${total}$",
              [f"${total - 10}$", f"${total - 1}$", f"${total + 10}$"],
              f"Unités : ${x % 10} + {y % 10} + {z % 10} = {x % 10 + y % 10 + z % 10}$, "
              f"soit ${(x % 10 + y % 10 + z % 10) % 10}$ unités et "
              f"${(x % 10 + y % 10 + z % 10) // 10}$ dizaine(s) de retenue. Le total est ${total}$.",
              "Additionner trois nombres avec retenue.")

    carry_stories = [
        ("Un magasin reçoit $148$ cahiers puis $76$ autres.", 148, 76,
         "Combien de cahiers le magasin a-t-il reçus ?"),
        ("Un joueur marque $57$ points puis $38$ points.", 57, 38,
         "Quel est son score total ?"),
        ("Un champ produit $269$ kg de maïs et un autre $48$ kg.", 269, 48,
         "Quelle est la production totale ?"),
        ("Une école compte $176$ filles et $59$ garçons.", 176, 59,
         "Combien d'élèves compte l'école ?"),
    ]
    for setup, x, y, q in carry_stories:
        b.add(F2, "medium", f"{setup} {q}", f"${x + y}$",
              [f"${x + y - 10}$", f"${x + y + 10}$", f"${abs(x - y)}$"],
              f"${x} + {y} = {x + y}$ : les unités ${x % 10} + {y % 10}$ dépassent $9$, "
              f"on retient une dizaine.",
              "Résoudre un problème additif avec retenue.")

    missing = [(84, 57, 27), (152, 68, 84), (213, 47, 166)]
    for total, y, x in missing:
        b.add(F2, "hard", f"$\\square + {y} = {total}$. Quel nombre manque-t-il ?",
              f"${x}$", [f"${y}$", f"${total + y}$", f"${x + 10}$"],
              f"Le nombre cherché vaut ${total} - {y} = {x}$. Vérification : "
              f"${x} + {y} = {total}$.",
              "Trouver un terme manquant dans une addition.")

    # ── 3 · soustraction sans retenue ──────────────────────────────────
    simple = [(78, 26), (96, 43), (154, 32), (287, 45), (269, 128), (175, 63),
              (238, 114), (199, 87)]
    for x, y in simple:
        ans = x - y
        b.add(F3, "easy" if x < 100 else "medium",
              f"Calcule ${x} - {y}$.",
              f"${ans}$",
              [f"${ans + 10}$", f"${ans - 10 if ans >= 10 else ans + 2}$", f"${x + y}$"],
              f"On soustrait les dizaines puis les unités : ${x} - {y // 10 * 10} = "
              f"{x - y // 10 * 10}$, puis ${x - y // 10 * 10} - {y % 10} = {ans}$. "
              f"Aucune unité n'est plus grande que l'autre : pas de retenue.",
              "Soustraire sans retenue (0 à 300).")

    for x, y in ((60, 20), (145, 25), (280, 60), (73, 40)):
        b.add(F3, "easy", f"Calcule ${x} - {y}$.", f"${x - y}$",
              [f"${x - y + 10}$", f"${x - y - 10 if x - y > 10 else x - y + 2}$", f"${x + y}$"],
              f"${x} - {y} = {x - y}$ : on retire ${y // 10}$ dizaines, sans toucher aux unités.",
              "Soustraire des dizaines entières.")

    sub_stories = [
        ("Une fermière a $248$ œufs et en casse $36$.", 248, 36,
         "Combien d'œufs lui reste-t-il ?"),
        ("Une classe a $186$ crayons et en distribue $54$.", 186, 54,
         "Combien de crayons reste-t-il ?"),
        ("Un libraire a $275$ livres et en vend $132$.", 275, 132,
         "Combien de livres lui reste-t-il ?"),
        ("Un réservoir contient $159$ litres et on en retire $47$.", 159, 47,
         "Combien de litres reste-t-il ?"),
    ]
    for setup, x, y, q in sub_stories:
        b.add(F3, "medium", f"{setup} {q}", f"${x - y}$",
              [f"${x - y + 10}$", f"${x + y}$", f"${x - y - 10 if x - y > 10 else x - y + 2}$"],
              f"On retire ${y}$ de ${x}$ : ${x} - {y} = {x - y}$.",
              "Résoudre un problème de soustraction sans retenue.")

    # ── 4 · soustraction avec retenue ──────────────────────────────────
    borrow = [(82, 47), (93, 58), (164, 78), (251, 36), (273, 149), (205, 67), (180, 92)]
    for x, y in borrow:
        ans = x - y
        b.add(F4, "hard" if x < 200 else "medium",
              f"Calcule ${x} - {y}$. (Attention à la retenue.)",
              f"${ans}$",
              [f"${ans + 10}$", f"${abs(x - y - 10)}$", f"${x + y}$"],
              f"Les unités de ${y}$ sont plus grandes que celles de ${x}$ : on emprunte une "
              f"dizaine. ${x}$ devient ${x - 10} + 10$, donc $10 - {y % 10} = {10 - y % 10}$ et "
              f"${x - 10} - {y // 10 * 10} + {10 - y % 10} = {ans}$.",
              "Soustraire avec retenue (0 à 300).")

    for total, y, x in ((84, 39, 45), (170, 76, 94), (263, 48, 215)):
        b.add(F4, "hard", f"${total} - \\square = {y}$. Quel nombre manque-t-il ?",
              f"${x}$", [f"${y}$", f"${total + y}$", f"${x - 10 if x > 10 else x + 1}$"],
              f"Le nombre retiré est ${total} - {y} = {x}$. Vérification : "
              f"${total} - {x} = {y}$.",
              "Trouver un nombre retiré dans une soustraction.")

    borrow_stories = [
        ("Un commerçant a $243$ boîtes et en vend $68$.", 243, 68,
         "Combien de boîtes reste-t-il ?"),
        ("Un cycliste doit parcourir $182$ km et en a fait $57$.", 182, 57,
         "Combien de kilomètres lui reste-t-il ?"),
        ("Une caisse contient $275$ oranges et $89$ sont vendues.", 275, 89,
         "Combien d'oranges reste-t-il ?"),
        ("Un cahier a $96$ pages et $47$ sont écrites.", 96, 47,
         "Combien de pages sont encore vierges ?"),
    ]
    for setup, x, y, q in borrow_stories:
        b.add(F4, "medium", f"{setup} {q}", f"${x - y}$",
              [f"${x - y + 10}$", f"${x + y}$", f"${abs(x - y - 10)}$"],
              f"Il faut emprunter une dizaine : ${x} - {y} = {x - y}$. "
              f"Vérification : ${x - y} + {y} = {x}$.",
              "Résoudre un problème de soustraction avec retenue.")

    # ── 5 · rangement ─────────────────────────────────────────────────
    groups = [
        [148, 184, 108, 180], [236, 263, 223, 262], [97, 79, 109, 190],
        [250, 205, 260, 206], [156, 165, 150, 160], [288, 208, 280, 228],
    ]
    for idx, group in enumerate(groups):
        asc = sorted(group)
        desc = sorted(group, reverse=True)
        listed = ", ".join(f"${v}$" for v in group)
        if idx % 2 == 0:
            b.add(F5, "medium", f"Range ces nombres du plus petit au plus grand : {listed}.",
                  "Ordre croissant : " + ", ".join(f"${v}$" for v in asc),
                  ["Ordre croissant : " + ", ".join(f"${v}$" for v in desc),
                   "Ordre croissant : " + ", ".join(f"${v}$" for v in asc[1:] + asc[:1]),
                   "Ordre croissant : " + ", ".join(f"${v}$" for v in [asc[0], asc[2], asc[1], asc[3]])],
                  "On compare d'abord les centaines, puis les dizaines, puis les unités. "
                  f"L'ordre croissant est {', '.join(str(v) for v in asc)}.",
                  "Ranger des nombres dans l'ordre croissant.")
        else:
            b.add(F5, "hard", f"Range ces nombres du plus grand au plus petit : {listed}.",
                  "Ordre décroissant : " + ", ".join(f"${v}$" for v in desc),
                  ["Ordre décroissant : " + ", ".join(f"${v}$" for v in asc),
                   "Ordre décroissant : " + ", ".join(f"${v}$" for v in desc[1:] + desc[:1]),
                   "Ordre décroissant : " + ", ".join(f"${v}$" for v in [desc[0], desc[2], desc[1], desc[3]])],
                  "On compare chiffre par chiffre en partant des centaines. "
                  f"L'ordre décroissant est {', '.join(str(v) for v in desc)}.",
                  "Ranger des nombres dans l'ordre décroissant.")

    for a, c in ((156, 165), (208, 280), (99, 101), (274, 247), (130, 103)):
        b.add(F5, "easy", f"Quel signe rend l'énoncé vrai ? ${a} \\;\\square\\; {c}$",
              "<" if a < c else ">",
              [">" if a < c else "<", "=", "Impossible à savoir"],
              f"On compare les centaines, puis les dizaines : le plus petit nombre est "
              f"${min(a, c)}$.",
              "Comparer deux nombres à trois chiffres.")

    for idx, group in enumerate(([45, 145, 245], [78, 178, 278], [62, 162, 262])):
        nxt = group[1] + 100
        b.add(F5, "medium",
              f"Dans la suite {', '.join(str(v) for v in group)}, quel nombre vient ensuite "
              f"(on ajoute toujours la même quantité) ?",
              f"${nxt}$", [f"${nxt + 10}$", f"${nxt - 100}$", f"${nxt + 1}$"],
              f"On ajoute $100$ à chaque étape : ${group[-1]} + 100 = {nxt}$.",
              "Compléter une suite croissante régulière.")

    # ── 6 · comptage et décomptage ────────────────────────────────────
    for start, step, ans in ((120, 10, 160), (185, 5, 205), (234, 10, 274), (92, 10, 132)):
        b.add(F6, "medium",
              f"En comptant de ${step}$ en ${step}$ à partir de ${start}$, quel nombre "
              f"obtient-on après quatre bonds ?",
              f"${ans}$",
              [f"${ans - 10}$", f"${ans + 10}$", f"${start + 4}$"],
              f"Quatre bonds de ${step}$ font ${4 * step}$. Donc ${start} + {4 * step} = {ans}$.",
              "Compter de proche en proche par bonds réguliers.")

    for start, step, ans in ((280, 10, 240), (255, 5, 235), (196, 10, 156), (300, 20, 220)):
        b.add(F6, "hard",
              f"En décomptant de ${step}$ en ${step}$ à partir de ${start}$, quel nombre "
              f"obtient-on après quatre bonds ?",
              f"${ans}$",
              [f"${ans + 10}$", f"${ans - 10}$", f"${start - 4}$"],
              f"Quatre bonds de ${step}$ retirent ${4 * step}$. Donc ${start} - {4 * step} = {ans}$.",
              "Décompter de proche en proche par bonds réguliers.")

    for n in (147, 208, 263, 119, 290):
        b.add(F6, "medium", f"Quel nombre vient immédiatement après ${n}$ ?", f"${n + 1}$",
              [f"${n - 1}$", f"${n + 10}$", f"${n + 2}$"],
              f"Le nombre suivant s'obtient en ajoutant $1$ : ${n + 1}$.",
              "Nommer le nombre suivant.")

    for n in (130, 200, 271, 156):
        b.add(F6, "medium", f"Quel nombre vient immédiatement avant ${n}$ ?", f"${n - 1}$",
              [f"${n + 1}$", f"${n - 10}$", f"${n - 2}$"],
              f"Le nombre précédent s'obtient en retirant $1$ : ${n - 1}$.",
              "Nommer le nombre précédent.")

    for n, tens, ones in ((186, 8, 6), (247, 4, 7), (305 if False else 295, 9, 5)):
        b.add(F6, "medium",
              f"Dans ${n}$, combien y a-t-il de dizaines et d'unités ?",
              f"${tens}$ dizaines et ${ones}$ unités",
              [f"${ones}$ dizaines et ${tens}$ unités", f"${tens}$ dizaines et ${ones + 1}$ unités",
               f"${tens + 1}$ dizaines et ${ones}$ unités"],
              f"${n} = {n // 100} \\times 100 + {tens} \\times 10 + {ones}$ : "
              f"il y a ${tens}$ dizaines et ${ones}$ unités.",
              "Décomposer un nombre en dizaines et unités.")

    for n, word in ((87, "quatre-vingt-sept"), (145, "cent quarante-cinq"),
                    (208, "deux cent huit"), (263, "deux cent soixante-trois")):
        b.add(F6, "hard", f"Comment écrit-on ${n}$ en lettres ?", word,
              [g.fr_number(n + 10), g.fr_number(n - 10), word.replace("cent", "cent et")],
              f"${n}$ s'écrit « {word} ». On lit les centaines, puis les dizaines, puis les unités.",
              "Écrire un nombre en lettres.")


    # ── compléments ───────────────────────────────────────────────────
    for x, y in ((132, 47), (215, 63), (174, 25), (261, 38), (186, 53)):
        b.add(F1, "medium", f"Calcule ${x} + {y}$.", f"${x + y}$",
              [f"${x + y - 10}$", f"${x + y + 10}$", f"${abs(x - y)}$"],
              f"${x} + {y} = {x + y}$ : on additionne les centaines, les dizaines et les unités "
              f"en restant sous $9$ à chaque rang.",
              "Additionner sans retenue des nombres à trois chiffres.")

    for x, y in ((64, 29), (85, 37), (103, 49), (228, 55)):
        b.add(F2, "hard", f"Calcule ${x} + {y}$ en posant l'opération.", f"${x + y}$",
              [f"${x + y - 10}$", f"${x + y + 1}$", f"${x + (y - 10)}$"],
              f"Unités : ${x % 10} + {y % 10} = {x % 10 + y % 10}$, on écrit "
              f"${(x % 10 + y % 10) % 10}$ et on retient $1$ dizaine. Total : ${x + y}$.",
              "Poser une addition avec retenue.")

    for x, y in ((257, 143), (294, 152), (230, 118), (188, 73)):
        b.add(F3, "medium", f"Calcule ${x} - {y}$.", f"${x - y}$",
              [f"${x - y + 10}$", f"${x - y - 10 if x - y > 10 else x - y + 2}$", f"${x + y}$"],
              f"${x} - {y} = {x - y}$ : chaque chiffre du nombre retiré est plus petit que "
              f"celui du nombre de départ, il n'y a pas de retenue.",
              "Soustraire sans retenue des nombres à trois chiffres.")

    for x, y in ((214, 87), (173, 96), (262, 148), (241, 135), (295, 176)):
        b.add(F4, "hard", f"Calcule ${x} - {y}$ en posant l'opération.", f"${x - y}$",
              [f"${x - y + 10}$", f"${x - y - 10 if x - y > 10 else x - y + 1}$", f"${x + y}$"],
              f"On emprunte une dizaine aux unités : ${x} - {y} = {x - y}$. "
              f"Vérification : ${x - y} + {y} = {x}$.",
              "Poser une soustraction avec retenue.")

    for a, c in ((275, 257), (149, 194), (300, 299), (212, 221)):
        b.add(F5, "easy", f"Quel est le plus grand des deux nombres : ${a}$ ou ${c}$ ?",
              f"${max(a, c)}$", [f"${min(a, c)}$", f"${a + c}$", "Ils sont égaux"],
              f"On compare les centaines puis les dizaines : ${max(a, c)}$ est le plus grand.",
              "Comparer deux nombres.")

    for n in (240, 275, 190, 260):
        b.add(F6, "medium", f"En comptant de $100$ en $100$ à partir de ${n}$, quel nombre "
              f"vient ensuite ?", f"${n + 100}$",
              [f"${n + 10}$", f"${n - 100}$", f"${n + 1000}$"],
              f"Un bond de $100$ ajoute une centaine : ${n} + 100 = {n + 100}$.",
              "Compter de cent en cent.")

    for n in (300, 250, 210):
        b.add(F6, "hard", f"En décomptant de $10$ en $10$ à partir de ${n}$, quel nombre "
              f"vient après trois bonds ?", f"${n - 30}$",
              [f"${n - 10}$", f"${n - 40}$", f"${n + 30}$"],
              f"Trois bonds de $10$ retirent $30$ : ${n} - 30 = {n - 30}$.",
              "Décompter de dix en dix.")

    for x, y in ((43, 26), (58, 17), (72, 19), (86, 28), (65, 37)):
        b.add(F2, "medium", f"${x} + {y} = ?$", f"${x + y}$",
              [f"${x + y - 10}$", f"${x + y - 1}$", f"${abs(x - y)}$"],
              f"${x % 10} + {y % 10} = {x % 10 + y % 10}$ : on retient une dizaine, "
              f"d'où ${x + y}$.",
              "Additionner deux nombres à deux chiffres avec retenue.")

    for x, y in ((94, 58), (83, 47), (76, 39), (91, 64), (88, 59)):
        b.add(F4, "medium", f"${x} - {y} = ?$", f"${x - y}$",
              [f"${x - y + 10}$", f"${abs(x - y - 10)}$", f"${x + y}$"],
              f"${x} - {y} = {x - y}$ : on emprunte une dizaine car ${x % 10}$ est plus petit "
              f"que ${y % 10}$.",
              "Soustraire deux nombres à deux chiffres avec retenue.")

    for x, y in ((56, 23), (78, 45), (125, 104), (203, 71)):
        b.add(F1, "easy", f"${x} + {y} = ?$", f"${x + y}$",
              [f"${x + y + 10}$", f"${x + y - 1}$", f"${abs(x - y)}$"],
              f"${x} + {y} = {x + y}$, sans retenue aux unités.",
              "Additionner deux nombres sans retenue.")

    for x, y in ((164, 42), (238, 115), (287, 63)):
        b.add(F3, "easy", f"${x} - {y} = ?$", f"${x - y}$",
              [f"${x - y + 10}$", f"${x + y}$", f"${x - y + 1}$"],
              f"${x} - {y} = {x - y}$, sans emprunt.",
              "Soustraire sans retenue.")

    for start, step in ((75, 10), (168, 10), (243, 10), (35, 5)):
        b.add(F6, "medium", f"Compte de ${step}$ en ${step}$ : ${start}$, "
              f"${start + step}$, ${start + 2 * step}$, ${start + 3 * step}$ … "
              f"Quel nombre vient après ${start + 3 * step}$ ?", f"${start + 4 * step}$",
              [f"${start + 5 * step}$", f"${start + 3 * step + 1}$", f"${start + 2 * step}$"],
              f"Chaque bond ajoute ${step} : depuis ${start + 3 * step} on obtient ${start + 4 * step}$.",
              "Poursuivre un comptage régulier.")


    # ── derniers compléments (couverture fine des six domaines) ───────
    for x, y in ((104, 82), (216, 61), (173, 24), (252, 36), (128, 51)):
        b.add(F1, "easy", f"Effectue l'addition : ${x} + {y}$.", f"${x + y}$",
              [f"${x + y + 10}$", f"${x + y - 1}$", f"${abs(x - y)}$"],
              f"${x} + {y} = {x + y}$ : aucune colonne ne dépasse $9$, donc pas de retenue.",
              "Additionner deux nombres sans retenue.")

    for x, y in ((47, 38), (68, 26), (89, 17), (155, 47)):
        b.add(F2, "medium", f"Effectue l'addition : ${x} + {y}$.", f"${x + y}$",
              [f"${x + y - 10}$", f"${x + y + 10}$", f"${abs(x - y)}$"],
              f"${x % 10} + {y % 10} = {x % 10 + y % 10}$ : on retient une dizaine, "
              f"le total est ${x + y}$.",
              "Additionner deux nombres avec retenue.")

    for x, y in ((275, 152), (296, 183), (240, 126), (183, 62)):
        b.add(F3, "medium", f"Effectue la soustraction : ${x} - {y}$.", f"${x - y}$",
              [f"${x - y + 10}$", f"${x + y}$", f"${x - y + 1}$"],
              f"${x} - {y} = {x - y}$ : chaque chiffre reste positif, sans emprunt.",
              "Soustraire deux nombres sans retenue.")

    for x, y in ((143, 76), (182, 95), (254, 137), (206, 158)):
        b.add(F4, "hard", f"Effectue la soustraction : ${x} - {y}$.", f"${x - y}$",
              [f"${x - y + 10}$", f"${x + y}$", f"${x - y - 10 if x - y > 20 else x - y + 1}$"],
              f"${x} - {y} = {x - y}$ : on emprunte une dizaine pour pouvoir soustraire les unités.",
              "Soustraire deux nombres avec retenue.")

    for group in ([128, 218, 182, 281], [234, 243, 324 if False else 298, 289]):
        asc = sorted(group)
        listed = ", ".join(f"${v}$" for v in group)
        b.add(F5, "hard", f"Range ces nombres du plus petit au plus grand : {listed}.",
              "Croissant : " + ", ".join(f"${v}$" for v in asc),
              ["Croissant : " + ", ".join(f"${v}$" for v in sorted(group, reverse=True)),
               "Croissant : " + ", ".join(f"${v}$" for v in [asc[1], asc[0], asc[2], asc[3]]),
               "Croissant : " + ", ".join(f"${v}$" for v in [asc[0], asc[2], asc[1], asc[3]])],
              "On compare d'abord les centaines, puis les dizaines, puis les unités : "
              + ", ".join(str(v) for v in asc) + ".",
              "Ranger quatre nombres dans l'ordre croissant.")

    for n in (150, 225, 275, 200, 190):
        b.add(F6, "easy", f"Quel nombre est égal à ${n}$ unités de dix ajoutées à zéro ?"
              if False else f"Combien de dizaines contient ${n}$ ?", f"${n // 10}$",
              [f"${n // 100}$", f"${n // 10 + 1}$", f"${n % 10}$"],
              f"${n} = {n // 10} \\times 10$, donc ${n}$ contient ${n // 10}$ dizaines.",
              "Dénombrer les dizaines dans un nombre.")


    # ── complément final ─────────────────────────────────────────────
    for x, y in ((91, 43), (167, 28), (246, 53), (118, 61), (284, 15), (73, 26), (152, 47)):
        b.add(F2, "medium", f"Quel est le résultat de ${x} + {y}$ ?", f"${x + y}$",
              [f"${x + y - 10}$", f"${x + y + 10}$", f"${abs(x - y)}$"],
              f"Les unités donnent ${x % 10} + {y % 10} = {x % 10 + y % 10}$ : on retient une "
              f"dizaine et le total est ${x + y}$.",
              "Additionner avec retenue.")


    for x, y in ((86, 47), (129, 56), (205, 88), (174, 39), (248, 67), (163, 45), (292, 18)):
        b.add(F2, "hard", f"Quel est le résultat de ${x} + {y}$ ?", f"${x + y}$",
              [f"${x + y - 10}$", f"${x + y + 10}$", f"${abs(x - y)}$"],
              f"${x} + {y} = {x + y}$ : on retient une dizaine après l'addition des unités.",
              "Additionner avec retenue.")

    return b.section()
