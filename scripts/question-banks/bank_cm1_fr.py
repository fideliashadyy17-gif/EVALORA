"""Grade 5 — CM1 · Banque de questions en français (200 items).

Domaines de concentration, tels qu'approuvés (soumission `01b27879`, Grade 5 /
CM1, français) :

    1. L'addition, la soustraction, la multiplication et la division des nombres
    2. Les fractions, la comparaison des fractions, addition et soustraction des
       fractions, prendre la dixième d'un nombre
    3. Les périmètres du carré, du rectangle. Les droites parallèles et
       perpendiculaires
    4. Les nombres complexes. Le calcul de la durée, l'heure d'arrivée, l'heure
       du départ, addition et soustraction des nombres complexes

Ces quatre domaines sont la seule source autorisée : aucun contenu hors de ce
périmètre n'est ajouté, et aucun item n'est la traduction d'une question
anglaise. La banque anglaise de CM1 reste intacte et n'est pas touchée.

« Les nombres complexes » au sens de ce domaine de concentration est la
notation sexagésimale française des durées et des horaires — les nombres
concrets composés d'unités différentes (heures, minutes, secondes) que l'on
additionne et soustrait avec des retenues de 60, et non les nombres complexes
de l'algèbre du secondaire. Tous les items de ce domaine portent sur des
durées, des horaires et leur arithmétique.
"""
from __future__ import annotations

import re
from fractions import Fraction
from math import gcd
from typing import Dict, List

import gen_common as g

# ── les quatre domaines approuvés ─────────────────────────────────────────
O = "L'addition, la soustraction, la multiplication et la division des nombres"
F = "Les fractions, la comparaison des fractions, addition et soustraction des fractions, prendre la dixième d'un nombre"
P = "Les périmètres du carré, du rectangle. Les droites parallèles et perpendiculaires"
C = "Les nombres complexes. Le calcul de la durée, l'heure d'arrivée, l'heure du départ, addition et soustraction des nombres complexes"


def _fill(correct, primary, fallbacks, want=3):
    """Three distinct distractors that are never the correct answer.

    The bank's option setter tops a short list up with a filler such as
    « Aucune de ces réponses », which is a poor distractor: it is either
    trivially wrong or arguably right. Each item therefore offers more reasoned
    distractors than it needs, and this trims the list — dropping anything equal
    to the correct option, which would otherwise collapse the option set.
    """
    out = []
    for cand in list(primary) + list(fallbacks):
        if cand == correct or cand in out:
            continue
        out.append(cand)
        if len(out) == want:
            return out
    return out


# Étiquettes de position pour les questions « laquelle est la plus grande ? ».
PASSES = ("La première proposition", "La deuxième proposition")


_VOWELS = "aàâeéèêëiîïoôuùûüy"


def _de(phrase: str) -> str:
    """Contraction correcte de « de » devant un groupe nominal.

    « de le poteau » est fautif : on écrit « du poteau ».  De même « de les »
    devient « des », et « de un / de une » s'élident en « d'un / d'une ».
    """
    words = phrase.split(" ", 1)
    head, tail = words[0], (words[1] if len(words) > 1 else "")
    low = head.lower()
    if low == "le":
        merged = "du"
    elif low == "les":
        merged = "des"
    elif low in ("un", "une"):
        merged = "d'" + head
    elif low[:2] in ("l'", "la") and low[0] in "l" and low[1:2] in ("'",):
        merged = "de " + head
    else:
        return "de " + phrase
    if head[:1].isupper():
        merged = merged[0].upper() + merged[1:]
    return merged + ((" " + tail) if tail else "")


def _a(phrase: str) -> str:
    """Contraction correcte de « à » : « à le » → « au », « à les » → « aux »."""
    words = phrase.split(" ", 1)
    head, tail = words[0], (words[1] if len(words) > 1 else "")
    low = head.lower()
    if low == "le":
        merged = "au"
    elif low == "les":
        merged = "aux"
    else:
        return "à " + phrase
    if head[:1].isupper():
        merged = merged[0].upper() + merged[1:]
    return merged + ((" " + tail) if tail else "")


def _frb(x: Fraction) -> str:
    """Une fraction en LaTeX, *sans* les délimiteurs $ — pour composer."""
    if x.denominator == 1:
        return f"{x.numerator}"
    return f"\\frac{{{x.numerator}}}{{{x.denominator}}}"


def _fr(x: Fraction) -> str:
    """Une fraction en LaTeX, réduite, entière si le dénominateur vaut 1."""
    return f"${_frb(x)}$"


def _num(x: Fraction) -> str:
    """Une valeur numérique : entier, ou écriture décimale exacte sinon."""
    if x.denominator == 1:
        return f"${x.numerator}$"
    # un dénominateur qui ne contient que des 2 et des 5 donne un décimal exact
    d = x.denominator
    for p in (2, 5):
        while d % p == 0:
            d //= p
    if d == 1:
        val = x.numerator / x.denominator
        # En français, la virgule est le séparateur décimal : 7,5 et non 7.5.
        txt = ("%.4f" % val).rstrip("0").rstrip(".").replace(".", ",")
        return f"${txt}$"
    return _fr(x)


def _hm(total_minutes: int) -> str:
    """Des minutes écoulées → « 2 h 45 »."""
    h, m = divmod(total_minutes, 60)
    if h and m:
        return f"${h}$ h ${m:02d}$"
    if h:
        return f"${h}$ h"
    return f"${m}$ min"


# Étiquettes courtes : le domaine approuvé est long, on l'affiche en entier une
# seule fois, sur la couverture, puis on n'utilise plus que ces titres.
SHORT = {
    O: "Opérations sur les nombres",
    F: "Fractions et dixième d'un nombre",
    P: "Périmètres et droites",
    C: "Durées et horaires",
}


def build() -> Dict:
    b = g.Bank("CM1-FR", "Grade 5", "CM1", "fr", [O, F, P, C], seed=515)

    # ══════════════════════════════════════════════════════════════════════
    # 1 · ADDITION ET SOUSTRACTION
    # ══════════════════════════════════════════════════════════════════════

    # addition posée, avec retenues enchaînées
    for x, y in ((3_486, 2_757), (12_640, 8_795), (40_570, 13_864),
                 (7_325, 9_680), (20_150, 18_799), (6_840, 4_575),
                 (58_409, 7_696), (96_050, 4_975)):
        t = x + y
        units = f"{x % 10} + {y % 10} = {x % 10 + y % 10}"
        b.add(O, "medium" if x < 20_000 else "hard",
              f"Calcule ${x} + {y}$.",
              f"${t}$",
              [f"${t - 100}$", f"${t + 100}$", f"${abs(x - y)}$"],
              f"On aligne les unités sous les unités, les dizaines sous les dizaines, etc. "
              f"On commence par la droite : ${units}$, "
              f"on écrit ${(x % 10 + y % 10) % 10}$ et on retient "
              f"${(x % 10 + y % 10) // 10}$. On poursuit colonne par colonne avec cette "
              f"retenue. On obtient ${t}$. "
              f"Vérification par ordre de grandeur : ${x} \\approx {round(x, -3)}$ et "
              f"${y} \\approx {round(y, -3)}$, donc la somme doit être proche de "
              f"${round(x, -3) + round(y, -3)}$ — ${t}$ est cohérent.",
              "Additionner deux grands nombres en colonnes, avec retenues.")

    # soustraction avec emprunt
    for x, y in ((8_642, 3_795), (13_025, 8_756), (50_004, 26_847),
                 (9_163, 4_587), (24_030, 16_974), (70_500, 8_625),
                 (31_206, 9_478)):
        d = x - y
        b.add(O, "medium" if x < 20_000 else "hard",
              f"Calcule ${x} - {y}$.",
              f"${d}$",
              [f"${d + 100}$", f"${d - 10}$", f"${x + y}$"],
              f"On pose la soustraction en alignant les chiffres de même rang. "
              f"Quand le chiffre du haut est plus petit que celui du bas, on emprunte une "
              f"unité au rang supérieur : elle vaut $10$ au rang inférieur. "
              f"En procédant de la droite vers la gauche, on obtient ${d}$. "
              f"Contrôle : ${d} + {y} = {d + y}$, on retrouve bien ${x}$.",
              "Soustraire deux grands nombres en colonnes, avec emprunts.")

    # problèmes à deux étapes — additions et soustractions mêlées
    stories = [
        ("Une coopérative scolaire reçoit $12\\,450$ F le lundi et $8\\,975$ F le mardi. "
         "Elle dépense ensuite $6\\,300$ F pour acheter des livres.",
         12_450 + 8_975 - 6_300, "Combien lui reste-t-il ?",
         "On additionne d'abord les deux rentrées : $12\\,450 + 8\\,975 = 21\\,425$. "
         "On retire ensuite la dépense : $21\\,425 - 6\\,300 = 15\\,125$."),
        ("Un libraire commande $2\\,500$ cahiers. Il en vend $1\\,875$ le premier mois, "
         "puis reçoit $1\\,200$ nouveaux cahiers.",
         2_500 - 1_875 + 1_200, "Combien de cahiers a-t-il alors ?",
         "Il reste $2\\,500 - 1\\,875 = 625$ cahiers après le premier mois. "
         "La livraison porte le stock à $625 + 1\\,200 = 1\\,825$ cahiers."),
        ("Un champ produit $34\\,780$ kg de maïs. La récolte est vendue en deux lots de "
         "$12\\,640$ kg et $9\\,850$ kg.",
         34_780 - 12_640 - 9_850, "Quelle quantité de maïs reste-t-il ?",
         "Les deux lots vendus représentent $12\\,640 + 9\\,850 = 22\\,490$ kg. "
         "Il reste donc $34\\,780 - 22\\,490 = 12\\,290$ kg."),
        ("Une école compte $1\\,248$ élèves. $596$ sont des filles ; $72$ nouvelles "
         "élèves arrivent à la rentrée.",
         596 + 72, "Combien y a-t-il alors de filles ?",
         "Les filles déjà présentes sont $596$. Les $72$ nouvelles élèves sont des filles, "
         "elles s'ajoutent donc à ce nombre : $596 + 72 = 668$ filles. "
         "Le nombre total d'élèves, $1\\,248$, ne sert pas ici : "
         "il permettrait seulement de calculer le nombre de garçons, $1\\,248 - 596 = 652$, "
         "ce que la question ne demande pas."),
    ]
    for setup, ans, q, sol in stories:
        b.add(O, "hard", f"{setup} {q}", f"${ans}$",
              [f"${ans + 100}$", f"${ans - 100}$", f"${abs(ans - 1_000)}$"],
              sol + " On vérifie l'ordre de grandeur avant de conclure.",
              "Résoudre un problème à deux étapes mêlant addition et soustraction.")

    # ══════════════════════════════════════════════════════════════════════
    # 2 · MULTIPLICATION ET DIVISION
    # ══════════════════════════════════════════════════════════════════════

    for a, c in ((347, 26), (1_264, 35), (805, 47), (2_318, 24), (675, 38), (4_092, 17)):
        p = a * c
        b.add(O, "medium" if a < 1_000 else "hard",
              f"Calcule ${a} \\times {c}$.",
              f"${p}$",
              [f"${p + 10 * c}$", f"${p - a}$", f"${a + c}$"],
              f"On décompose le multiplicateur : ${c} = {c // 10 * 10} + {c % 10}$. "
              f"${a} \\times {c // 10 * 10} = {a * (c // 10 * 10)}$ et "
              f"${a} \\times {c % 10} = {a * (c % 10)}$. "
              f"On additionne : ${a * (c // 10 * 10)} + {a * (c % 10)} = {p}$.",
              "Multiplier par un nombre à deux chiffres en décomposant.")

    for a, c in ((48, 60), (125, 40), (207, 300), (16, 250), (45, 400)):
        p = a * c
        b.add(O, "medium",
              f"Calcule ${a} \\times {c}$.",
              f"${p}$",
              [f"${p // 10}$", f"${p * 10}$", f"${a + c}$"],
              f"On multiplie par ${c // 10}$ puis par $10$ : "
              f"${a} \\times {c // 10} = {a * (c // 10)}$, et "
              f"${a * (c // 10)} \\times 10 = {p}$. "
              f"Multiplier par $10$ décale les chiffres d'un rang vers la gauche.",
              "Utiliser le décalage de zéro pour multiplier par 10, 20, 300…")

    # division exacte et division avec reste
    for total, dvs in ((1_638, 6), (4_725, 15), (8_064, 24), (3_591, 9), (2_856, 12)):
        q_ = total // dvs
        b.add(O, "medium",
              f"Calcule ${total} \\div {dvs}$.",
              f"${q_}$",
              [f"${q_ + 1}$", f"${q_ * 10}$", f"${total - dvs}$"],
              f"On cherche combien de fois ${dvs}$ tient dans ${total}$. "
              f"Comme ${q_} \\times {dvs} = {q_ * dvs} = {total}$, le quotient exact est ${q_}$ : "
              f"il n'y a pas de reste.",
              "Effectuer une division exacte.")

    for total, dvs in ((2_475, 8), (3_164, 7), (5_298, 6), (1_907, 9)):
        q_, r = divmod(total, dvs)
        b.add(O, "hard",
              f"Quel est le reste de la division de ${total}$ par ${dvs}$ ?",
              f"${r}$",
              [f"${r + 1}$", f"${dvs - r}$", f"${q_}$"],
              f"${dvs} \\times {q_} = {dvs * q_}$, et ${total} - {dvs * q_} = {r}$. "
              f"Le reste est ${r}$, toujours strictement inférieur au diviseur ${dvs}$. "
              f"On écrit ${total} = {dvs} \\times {q_} + {r}$.",
              "Trouver le reste d'une division euclidienne.")

    # problèmes de multiplication et de division
    word = [
        ("Une salle compte $24$ rangées de $35$ sièges.", 24 * 35,
         "Combien de sièges la salle compte-t-elle ?",
         f"On multiplie le nombre de rangées par le nombre de sièges par rangée : "
         f"$24 \\times 35 = {24 * 35}$."),
        ("$1\\,872$ mangues sont réparties équitablement dans $24$ paniers.",
         1_872 // 24, "Combien de mangues contient chaque panier ?",
         f"On partage la quantité totale en $24$ parts égales : "
         f"$1\\,872 \\div 24 = {1_872 // 24}$, car "
         f"${1_872 // 24} \\times 24 = 1\\,872$."),
        ("Un camion transporte $48$ caisses de $25$ kg chacune.", 48 * 25,
         "Quelle masse transporte-t-il ?",
         f"$48 \\times 25 = {48 * 25}$ kg. On peut aussi calculer "
         f"$48 \\times 100 \\div 4$, car $25$ est le quart de $100$."),
        ("Un commerçant achète $15$ cartons à $12\\,500$ F l'un.", 15 * 12_500,
         "Combien paie-t-il en tout ?",
         f"$15 \\times 12\\,500 = {15 * 12_500}$ F. "
         f"On peut décomposer : $10 \\times 12\\,500 = 125\\,000$ et "
         f"$5 \\times 12\\,500 = 62\\,500$, dont la somme vaut ${15 * 12_500}$."),
        ("$3\\,150$ stylos sont conditionnés par boîtes de $18$.", 3_150 // 18,
         "Combien de boîtes remplit-on ?",
         f"$3\\,150 \\div 18 = {3_150 // 18}$, car "
         f"${3_150 // 18} \\times 18 = {18 * (3_150 // 18)}$ ; il reste "
         f"${3_150 - 18 * (3_150 // 18)}$ stylo(s) qui ne remplissent pas une boîte."),
    ]
    for setup, ans, q_, sol in word:
        b.add(O, "medium", f"{setup} {q_}", f"${ans}$",
              [f"${ans + 10}$", f"${ans - 10}$", f"${ans * 2}$"], sol,
              "Choisir entre multiplication et division dans un problème.")

    # ══════════════════════════════════════════════════════════════════════
    # 3 · FRACTIONS : LECTURE ET COMPARAISON
    # ══════════════════════════════════════════════════════════════════════

    # comparer deux fractions de même dénominateur, puis de dénominateurs différents
    same = [(3, 8, 5, 8), (7, 12, 5, 12), (4, 9, 8, 9), (11, 15, 6, 15), (2, 7, 6, 7)]
    for n1, d, n2, d2 in same:
        bigger = n2 if n2 > n1 else n1
        smaller = n1 if n2 > n1 else n2
        # Les options ne recopient jamais les fractions de l'énoncé : le
        # candidat doit désigner sa réponse par sa position, pas la relire.
        b.add(F, "easy",
              f"Quelle fraction est la plus grande : $\\frac{{{n1}}}{{{d}}}$ ou "
              f"$\\frac{{{n2}}}{{{d2}}}$ ?",
              PASSES[0] if bigger == n1 else PASSES[1],
              [PASSES[1] if bigger == n1 else PASSES[0],
               "Elles sont exactement égales", "On ne peut pas comparer"],
              f"Les deux fractions ont le même dénominateur ${d}$ : elles partagent donc "
              f"la même unité de partage. On compare alors les numérateurs. "
              f"Comme ${bigger} > {smaller}$, la plus grande est "
              f"$\\frac{{{bigger}}}{{{d}}}$"
              f"{' : c’est la première proposition.' if bigger == n1 else ' : c’est la deuxième proposition.'} "
              f"Elle prend plus de parts de même taille.",
              "Comparer deux fractions de même dénominateur.")

    cross = [(3, 4, 2, 3), (5, 8, 2, 3), (7, 10, 3, 4), (4, 5, 5, 6), (5, 6, 7, 9),
             (2, 3, 5, 8)]
    for n1, d1, n2, d2 in cross:
        f1, f2 = Fraction(n1, d1), Fraction(n2, d2)
        if f1 == f2:
            continue
        big, small = ((n1, d1), (n2, d2)) if f1 > f2 else ((n2, d2), (n1, d1))
        b.add(F, "medium",
              f"Quelle fraction est la plus grande : $\\frac{{{n1}}}{{{d1}}}$ ou "
              f"$\\frac{{{n2}}}{{{d2}}}$ ?",
              PASSES[0] if (n1, d1) == big else PASSES[1],
              [PASSES[1] if (n1, d1) == big else PASSES[0],
               "Elles sont exactement égales", "On ne peut pas comparer"],
              f"Méthode du produit en croix : on calcule "
              f"${n1} \\times {d2} = {n1 * d2}$ et ${n2} \\times {d1} = {n2 * d1}$. "
              f"Le produit du côté de $\\frac{{{big[0]}}}{{{big[1]}}}$ est le plus grand, "
              f"donc $\\frac{{{big[0]}}}{{{big[1]}}} > \\frac{{{small[0]}}}{{{small[1]}}}$ : "
              f"c'est "
              f"{'la première proposition' if (n1, d1) == big else 'la deuxième proposition'}. "
              f"Autre méthode : on met les deux fractions au même dénominateur ${d1 * d2}$, "
              f"ce qui donne $\\frac{{{n1 * d2}}}{{{d1 * d2}}}$ et "
              f"$\\frac{{{n2 * d1}}}{{{d1 * d2}}}$, et on compare les numérateurs.",
              "Comparer deux fractions par le produit en croix.")

    # fractions équivalentes / réduction
    for n, d in ((12, 18), (15, 25), (24, 36), (21, 28), (18, 45), (30, 42)):
        f_ = Fraction(n, d)
        b.add(F, "medium",
              f"Écris $\\frac{{{n}}}{{{d}}}$ sous forme irréductible.",
              f"$\\frac{{{f_.numerator}}}{{{f_.denominator}}}$",
              [f"$\\frac{{{n // gcd(n, d)}}}{{{d}}}$",
               f"$\\frac{{{n}}}{{{d // gcd(n, d)}}}$",
               f"$\\frac{{{f_.numerator + 1}}}{{{f_.denominator}}}$"],
              f"Le plus grand diviseur commun de ${n}$ et ${d}$ est "
              f"${gcd(n, d)}$. On divise le numérateur et le dénominateur par "
              f"${gcd(n, d)}$ : $\\frac{{{n} \\div {gcd(n, d)}}}{{{d} \\div {gcd(n, d)}}} = "
              f"\\frac{{{f_.numerator}}}{{{f_.denominator}}}$. "
              f"Cette fraction ne peut plus être simplifiée, car ${f_.numerator}$ et "
              f"${f_.denominator}$ n'ont plus de diviseur commun autre que $1$.",
              "Simplifier une fraction en divisant par le PGCD.")

    # prendre la dixième d'un nombre
    for n in (40, 250, 380, 1_460, 75, 6_320, 905):
        tenth = Fraction(n, 10)
        b.add(F, "easy" if n % 10 == 0 else "medium",
              f"Prends la dixième de ${n}$.",
              _num(tenth),
              _fill(_num(tenth),
                    [_num(Fraction(n, 100)), f"${n * 10}$", _num(Fraction(n, 5)),
                     _num(Fraction(n, 2))],
                    [_num(Fraction(n * 2, 10)), f"${n}$", _num(Fraction(n, 20))]),
              f"Prendre la dixième d'un nombre, c'est le partager en $10$ parts égales : "
              f"${n} \\div 10 = {_num(tenth).strip('$')}$. "
              f"{'Comme le nombre se termine par zéro, il suffit de supprimer ce zéro.' if n % 10 == 0 else 'Le chiffre des unités passe alors après la virgule : ' + str(n) + ' devient ' + _num(tenth).strip('$') + '.'}",
              "Calculer la dixième d'un nombre.")

    # ══════════════════════════════════════════════════════════════════════
    # 4 · FRACTIONS : ADDITION ET SOUSTRACTION
    # ══════════════════════════════════════════════════════════════════════

    same_den = [((3, 9), (2, 9)), ((5, 12), (4, 12)), ((7, 15), (3, 15)),
                ((9, 20), (6, 20)), ((11, 18), (5, 18)), ((13, 24), (7, 24))]
    for (n1, d), (n2, _) in same_den:
        s = Fraction(n1 + n2, d)
        b.add(F, "easy",
              f"Calcule $\\frac{{{n1}}}{{{d}}} + \\frac{{{n2}}}{{{d}}}$.",
              _fr(s),
              [_fr(Fraction(n1 + n2, d * 2)), _fr(Fraction(n1 * n2, d)),
               _fr(Fraction(abs(n1 - n2), d))],
              f"Les deux fractions ont le même dénominateur ${d}$ : on additionne "
              f"uniquement les numérateurs. ${n1} + {n2} = {n1 + n2}$, donc "
              f"$\\frac{{{n1}}}{{{d}}} + \\frac{{{n2}}}{{{d}}} = "
              f"\\frac{{{n1 + n2}}}{{{d}}}{' = ' + _frb(s) if s.denominator != d else ''}$. "
              f"On ne doit surtout pas additionner les dénominateurs : l'unité de partage "
              f"reste ${d}$.",
              "Additionner deux fractions de même dénominateur.")

    for (n1, d), (n2, _) in same_den:
        diff = Fraction(n1 - n2, d)
        if diff.numerator <= 0:
            continue
        b.add(F, "easy",
              f"Calcule $\\frac{{{n1}}}{{{d}}} - \\frac{{{n2}}}{{{d}}}$.",
              _fr(diff),
              # erreurs fréquentes : soustraire aussi les dénominateurs,
              # additionner au lieu de soustraire, ou mal recopier le numérateur
              _fill(_fr(diff),
                    [_fr(Fraction(abs(n1 - n2), d + 1)),
                     _fr(Fraction(n1 + n2, d)),
                     _fr(Fraction(abs(n1 - n2) + 1, d))],
                    [_fr(Fraction(abs(n1 - n2), d * 2)),
                     _fr(Fraction(max(n1, n2), d)), _fr(Fraction(n1, d))]),
              f"Le dénominateur est commun : on soustrait les numérateurs. "
              f"${n1} - {n2} = {n1 - n2}$, donc le résultat est "
              f"$\\frac{{{n1 - n2}}}{{{d}}}{' = ' + _frb(diff) if diff.denominator != d else ''}$. "
              f"Le dénominateur ${d}$ ne change pas : il indique la taille des parts.",
              "Soustraire deux fractions de même dénominateur.")

    # dénominateurs différents
    diff_pairs = [((1, 2), (1, 3)), ((1, 4), (1, 6)), ((2, 3), (1, 4)),
                  ((3, 5), (1, 2)), ((1, 3), (1, 6)), ((3, 8), (1, 4)),
                  ((5, 6), (1, 4)), ((7, 10), (2, 5))]
    for (n1, d1), (n2, d2) in diff_pairs:
        s = Fraction(n1, d1) + Fraction(n2, d2)
        lcm_ = d1 * d2 // gcd(d1, d2)
        a1, a2 = lcm_ // d1, lcm_ // d2
        b.add(F, "medium",
              f"Calcule $\\frac{{{n1}}}{{{d1}}} + \\frac{{{n2}}}{{{d2}}}$.",
              _fr(s),
              # erreurs fréquentes : additionner les dénominateurs, réduire sur
              # le produit sans simplifier, ou multiplier les numérateurs
              _fill(_fr(s),
                    [_fr(Fraction(n1 + n2, d1 + d2)), _fr(Fraction(n1 + n2, d1 * d2)),
                     _fr(Fraction(n1 * n2, max(d1 + d2, 1))),
                     _fr(Fraction(n1 + n2, max(d1, d2)))],
                    [_fr(Fraction(n1 * d2 + n2 * d1, d1 * d2 + 1)),
                     _fr(Fraction(n1 * n2, d1 * d2)), _fr(Fraction(n1, d1)),
                     _fr(Fraction(n1 + n2 + 1, lcm_))]),
              f"On réduit d'abord au même dénominateur. Le plus petit commun multiple de "
              f"${d1}$ et ${d2}$ est ${lcm_}$. "
              f"$\\frac{{{n1}}}{{{d1}}} = \\frac{{{n1} \\times {a1}}}{{{lcm_}}} = "
              f"\\frac{{{n1 * a1}}}{{{lcm_}}}$ et "
              f"$\\frac{{{n2}}}{{{d2}}} = \\frac{{{n2} \\times {a2}}}{{{lcm_}}} = "
              f"\\frac{{{n2 * a2}}}{{{lcm_}}}$. "
              f"On additionne les numérateurs : ${n1 * a1} + {n2 * a2} = {n1 * a1 + n2 * a2}$, "
              f"d'où $\\frac{{{n1 * a1 + n2 * a2}}}{{{lcm_}}}"
              f"{' = ' + _frb(s) if s.denominator != lcm_ else ''}$. "
              f"Une erreur fréquente consiste à additionner les dénominateurs : "
              f"$\\frac{{{n1 + n2}}}{{{d1 + d2}}}$ est faux.",
              "Additionner deux fractions de dénominateurs différents.")

    for (n1, d1), (n2, d2) in [((3, 4), (1, 2)), ((5, 6), (1, 3)), ((7, 8), (1, 4)),
                               ((2, 3), (1, 6)), ((9, 10), (2, 5))]:
        s = Fraction(n1, d1) - Fraction(n2, d2)
        lcm_ = d1 * d2 // gcd(d1, d2)
        a1, a2 = lcm_ // d1, lcm_ // d2
        b.add(F, "medium",
              f"Calcule $\\frac{{{n1}}}{{{d1}}} - \\frac{{{n2}}}{{{d2}}}$.",
              _fr(s),
              # erreurs fréquentes : soustraire les dénominateurs, réduire sur
              # le produit des dénominateurs sans simplifier, ou additionner
              _fill(_fr(s),
                    [_fr(Fraction(n1 - n2, max(d1 - d2, 1))), _fr(Fraction(n1 - n2, d1 * d2)),
                     _fr(Fraction(n1 + n2, lcm_)), _fr(Fraction(abs(n1 - n2), max(d1, d2)))],
                    [_fr(Fraction(n1 * d2 - n2 * d1, d1 * d2 + 1)),
                     _fr(Fraction(n1, d1)), _fr(Fraction(abs(n1 - n2) + 1, lcm_))]),
              f"On écrit les deux fractions avec le dénominateur ${lcm_}$, le plus petit "
              f"commun multiple de ${d1}$ et ${d2}$ : "
              f"$\\frac{{{n1 * a1}}}{{{lcm_}}} - \\frac{{{n2 * a2}}}{{{lcm_}}}$. "
              f"On soustrait les numérateurs : ${n1 * a1} - {n2 * a2} = {n1 * a1 - n2 * a2}$, "
              f"donc le résultat est $\\frac{{{n1 * a1 - n2 * a2}}}{{{lcm_}}}"
              f"{' = ' + _frb(s) if s.denominator != lcm_ else ''}$.",
              "Soustraire deux fractions de dénominateurs différents.")

    # problèmes avec fractions
    frac_stories = [
        ("Un réservoir est rempli aux $\\frac{3}{8}$ le matin et aux $\\frac{2}{8}$ "
         "l'après-midi.", Fraction(5, 8),
         "Quelle fraction du réservoir est remplie en tout ?",
         "Les dénominateurs sont identiques : on additionne les numérateurs, "
         "$3 + 2 = 5$, donc $\\frac{5}{8}$ du réservoir est rempli. "
         "Il reste $\\frac{3}{8}$ pour le remplir complètement."),
        ("Un champ est semé aux $\\frac{5}{6}$ ; la sécheresse détruit "
         "$\\frac{1}{6}$ de la surface.", Fraction(4, 6),
         "Quelle fraction du champ reste cultivable ?",
         "$\\frac{5}{6} - \\frac{1}{6} = \\frac{4}{6}$, que l'on peut simplifier en "
         "$\\frac{2}{3}$ en divisant numérateur et dénominateur par $2$."),
        ("Awa a lu $\\frac{1}{3}$ d'un livre lundi et $\\frac{1}{4}$ mardi.",
         Fraction(7, 12), "Quelle fraction du livre a-t-elle lue ?",
         "On réduit au dénominateur $12$ : $\\frac{1}{3} = \\frac{4}{12}$ et "
         "$\\frac{1}{4} = \\frac{3}{12}$. Alors "
         "$\\frac{4}{12} + \\frac{3}{12} = \\frac{7}{12}$. "
         "Il lui reste $\\frac{5}{12}$ du livre."),
        ("Koffi a bu $\\frac{3}{4}$ d'une bouteille, puis $\\frac{1}{8}$ de plus.",
         Fraction(7, 8), "Quelle fraction de la bouteille a-t-il bue ?",
         "$\\frac{3}{4} = \\frac{6}{8}$, donc "
         "$\\frac{6}{8} + \\frac{1}{8} = \\frac{7}{8}$. "
         "Il reste $\\frac{1}{8}$ dans la bouteille."),
    ]
    for setup, ans, q_, sol in frac_stories:
        b.add(F, "hard", f"{setup} {q_}", _fr(ans),
              # erreurs fréquentes : oublier de réduire, soustraire au lieu
              # d’additionner, ou prendre le complément à l'unité
              _fill(_fr(ans),
                    [_fr(Fraction(1, 1)), _fr(abs(Fraction(1, 1) - ans)),
                     _fr(Fraction(ans.numerator, ans.denominator + 1))],
                    [_fr(ans + Fraction(1, 8)), _fr(ans - Fraction(1, 8)),
                     _fr(Fraction(ans.numerator + 1, ans.denominator))]),
              sol, "Résoudre un problème additif avec des fractions.")

    # ══════════════════════════════════════════════════════════════════════
    # 5 · PÉRIMÈTRES
    # ══════════════════════════════════════════════════════════════════════

    for cote in (7, 12, 25, 34, 48, 9, 63, 105):
        b.add(P, "easy" if cote < 30 else "medium",
              f"Un carré a des côtés de ${cote}$ cm. Quel est son périmètre ?",
              f"${4 * cote}$ cm",
              [f"${cote * cote}$ cm", f"${2 * cote}$ cm", f"${4 * cote + 4}$ cm"],
              f"Un carré a quatre côtés de même longueur. Son périmètre vaut donc "
              f"$4 \\times \\text{{côté}} = 4 \\times {cote} = {4 * cote}$ cm. "
              f"Attention : ${cote} \\times {cote} = {cote * cote}$ est l'aire, "
              f"une surface mesurée en cm², et non un périmètre.",
              "Calculer le périmètre d'un carré.")

    for L, l in ((12, 7), (25, 14), (36, 18), (9, 5), (48, 27), (15, 15), (60, 35)):
        per = 2 * (L + l)
        kind = "carré" if L == l else "rectangle"
        b.add(P, "easy" if L < 25 else "medium",
              f"Un rectangle mesure ${L}$ m de longueur et ${l}$ m de largeur. "
              f"Quel est son périmètre ?",
              f"${per}$ m",
              [f"${L * l}$ m", f"${L + l}$ m", f"${2 * L + l}$ m"],
              f"Un rectangle a deux longueurs et deux largeurs. "
              f"On additionne un tour complet : ${L} + {l} + {L} + {l} = {per}$ m. "
              f"On peut aussi écrire $2 \\times ({L} + {l}) = 2 \\times {L + l} = {per}$ m. "
              f"Le produit ${L} \\times {l} = {L * l}$ donnerait l'aire, pas le périmètre.",
              "Calculer le périmètre d'un rectangle.")

    # périmètre donné → retrouver un côté (raisonnement inverse)
    for cote, per in ((16, 64), (23, 92), (41, 164), (7, 28)):
        b.add(P, "hard",
              f"Le périmètre d'un carré est de ${per}$ cm. Quelle est la longueur d'un côté ?",
              f"${cote}$ cm",
              [f"${per * 2}$ cm", f"${per - 4}$ cm", f"${per // 2}$ cm"],
              f"Le périmètre d'un carré vaut $4 \\times \\text{{côté}}$. Pour retrouver le "
              f"côté, on fait l'opération inverse, une division par $4$ : "
              f"${per} \\div 4 = {cote}$ cm. Vérification : "
              f"$4 \\times {cote} = {4 * cote} = {per}$.",
              "Retrouver le côté d'un carré à partir de son périmètre.")

    for L, l, per in ((18, 12, 60), (25, 15, 80), (34, 21, 110)):
        b.add(P, "hard",
              f"Le périmètre d'un rectangle est de ${per}$ m et sa longueur de ${L}$ m. "
              f"Quelle est sa largeur ?",
              f"${l}$ m",
              [f"${per - L}$ m", f"${per // 2}$ m", f"${L * 2}$ m"],
              f"Le périmètre vaut $2 \\times (L + l)$, donc $L + l = {per} \\div 2 = {per // 2}$ m. "
              f"La largeur est alors ${per // 2} - {L} = {l}$ m. "
              f"Vérification : $2 \\times ({L} + {l}) = 2 \\times {L + l} = {per}$ m.",
              "Retrouver la largeur d'un rectangle à partir de son périmètre.")

    # périmètre d'une figure composée, avec figure
    b.add(P, "hard",
          "Un terrain rectangulaire mesure $40$ m sur $25$ m. Une maison de $15$ m sur "
          "$10$ m est construite à l'intérieur. Quel est le périmètre du terrain ?",
          "$130$ m",
          ["$1\\,000$ m", "$50$ m", "$180$ m"],
          "Le périmètre du terrain est celui de son contour extérieur. "
          "La maison est à l'intérieur : elle ne modifie pas le contour du terrain. "
          "On applique donc la formule du rectangle : "
          "$2 \\times (40 + 25) = 2 \\times 65 = 130$ m. "
          "Le calcul $40 \\times 25 = 1\\,000$ donnerait l'aire en m², et "
          "$2 \\times (40 + 25) + 2 \\times (15 + 10) = 130 + 50$ est le piège de "
          "celui qui ajoute le périmètre de la maison.",
          "Distinguer le contour d'une figure de ce qu'elle contient.",
          figure=g.geom("plan_figure", {
              "caption": "Le terrain et la maison",
              "shapes": [
                  {"x": 0, "y": 0, "w": 40, "h": 25, "unit": "m",
                   "label_top": "40 m", "label_left": "25 m",
                   "fill": "#f3f8f4", "width": 2.4},
                  {"x": 10, "y": 6, "w": 15, "h": 10, "unit": "m",
                   "label_top": "15 m", "label_inner_bottom": "10 m",
                   "fill": "#e8eef0", "stroke": "#6b7d72", "width": 1.8},
              ]}))

    b.add(P, "hard",
          "Une cour carrée de $18$ m de côté est entourée d'une clôture, sauf sur une "
          "ouverture de $4$ m qui sert de portail. Quelle longueur de clôture faut-il ?",
          "$68$ m",
          ["$72$ m", "$76$ m", "$324$ m"],
          "Le périmètre complet du carré est $4 \\times 18 = 72$ m. "
          "Le portail de $4$ m n'est pas clôturé : on retire cette longueur. "
          "$72 - 4 = 68$ m de clôture sont nécessaires. "
          f"Le calcul $18 \\times 18 = 324$ donnerait l'aire en m².",
          "Déduire une ouverture du périmètre d'une figure.")

    # ══════════════════════════════════════════════════════════════════════
    # 6 · DROITES PARALLÈLES ET PERPENDICULAIRES
    # ══════════════════════════════════════════════════════════════════════

    perp_contexts = (
        ("Sur un plan, deux rails de chemin de fer sont parallèles. Un poteau est "
         "planté perpendiculairement au premier rail.",
         "le poteau", "le second rail",
         "Les deux rails ont la même direction. Le poteau forme un angle droit avec le "
         "premier : il forme donc le même angle droit avec le second."),
        ("Deux étagères sont fixées parallèlement. Une équerre est posée "
         "perpendiculairement à l'étagère du haut.",
         "l'équerre", "l'étagère du bas",
         "Les deux étagères sont parallèles. L'équerre est perpendiculaire à celle du "
         "haut, elle l'est donc aussi à celle du bas."),
        ("Deux rues sont parallèles. Une troisième rue coupe la première à angle droit.",
         "la troisième rue", "la seconde rue",
         "La troisième rue est perpendiculaire à la première, et la seconde est parallèle "
         "à la première : la troisième rue est donc perpendiculaire à la seconde."),
        ("Deux lignes d'un cahier sont parallèles. Une marge verticale est tracée "
         "perpendiculairement à la première ligne.",
         "la marge", "la seconde ligne",
         "Les deux lignes du cahier sont parallèles. La marge est perpendiculaire à la "
         "première ligne, donc également à la seconde."),
        ("Deux bords d'une fenêtre sont parallèles. Un montant est fixé "
         "perpendiculairement au bord supérieur.",
         "le montant", "le bord inférieur",
         "Les deux bords sont parallèles. Le montant, perpendiculaire au bord supérieur, "
         "est perpendiculaire au bord inférieur par la même propriété."),
    )
    for ctx, element, other, why in perp_contexts:
        b.add(P, "medium",
              f"{ctx} Que peut-on dire {_de(element)} par rapport {_a(other)} ?",
              f"{element.capitalize()} est aussi perpendiculaire",
              [f"{element.capitalize()} est parallèle",
               f"{element.capitalize()} est oblique",
               "On ne peut rien affirmer sans mesurer"],
              f"{why} Propriété à retenir : si deux droites sont parallèles, toute droite "
              f"perpendiculaire à l'une est perpendiculaire à l'autre.",
              "Utiliser la propriété des parallèles et d'une perpendiculaire commune.")

    b.add(P, "easy",
          "Comment appelle-t-on deux droites qui se coupent en formant quatre angles droits ?",
          "Des droites perpendiculaires",
          ["Des droites parallèles", "Des droites sécantes quelconques",
           "Des droites confondues"],
          "Deux droites qui se coupent en formant un angle droit sont perpendiculaires. "
          "On note $(d_1) \\perp (d_2)$. Deux droites parallèles, elles, ne se coupent "
          "jamais : on note $(d_1) \\parallel (d_2)$.",
          "Reconnaître des droites perpendiculaires.")

    b.add(P, "easy",
          "Deux droites parallèles peuvent-elles se couper ?",
          "Non, jamais",
          ["Oui, en un seul point", "Oui, en deux points", "Seulement si elles sont verticales"],
          "Par définition, deux droites parallèles ont la même direction et ne se "
          "rencontrent pas, quelle que soit la distance à laquelle on les prolonge. "
          "La distance entre elles reste constante.",
          "Connaître la définition de droites parallèles.")

    b.add(P, "medium",
          "Un rectangle $ABCD$ a ses côtés $(AB)$ et $(CD)$ parallèles. "
          "Que peut-on dire des côtés $(AB)$ et $(BC)$ ?",
          "Ils sont perpendiculaires",
          ["Ils sont parallèles", "Ils sont de même longueur", "Ils ne se coupent pas"],
          "Dans un rectangle, chaque angle est droit. Les côtés $(AB)$ et $(BC)$ se "
          "rencontrent au sommet $B$ en formant un angle droit : ils sont donc "
          "perpendiculaires. Deux côtés consécutifs d'un rectangle sont toujours "
          "perpendiculaires, tandis que deux côtés opposés sont parallèles.",
          "Relier les droites perpendiculaires aux propriétés du rectangle.")

    b.add(P, "medium",
          "Une droite $(d)$ est perpendiculaire à $(d_1)$ et à $(d_2)$. "
          "Que peut-on dire de $(d_1)$ et $(d_2)$ ?",
          "Elles sont parallèles",
          ["Elles sont perpendiculaires", "Elles sont sécantes", "On ne peut rien affirmer"],
          "Si deux droites sont perpendiculaires à une même troisième, elles forment avec "
          "elle le même angle droit : elles ont donc la même direction et sont parallèles. "
          "C'est la réciproque de la propriété vue plus haut.",
          "Utiliser la propriété de deux perpendiculaires à une même droite.")

    b.add(P, "hard",
          "ABCD est un rectangle. On trace la diagonale $[AC]$. "
          "Les droites $(AB)$ et $(DC)$ sont-elles parallèles ?",
          "Oui, car ce sont deux côtés opposés du rectangle",
          ["Non, elles se coupent en $A$", "Non, elles sont perpendiculaires",
           "Oui, car la diagonale les rejoint"],
          "Dans un rectangle, les côtés opposés sont parallèles et de même longueur : "
          "$(AB) \\parallel (DC)$ et $(AD) \\parallel (BC)$. La diagonale $[AC]$ n'y change "
          "rien — elle traverse le rectangle sans modifier ses côtés.",
          "Identifier les côtés opposés parallèles d'un rectangle.")

    b.add(P, "hard",
          "Le périmètre d'un rectangle est de $2 \\times (L + l)$. Si on double la "
          "longueur et la largeur, que devient le périmètre ?",
          "Il double",
          ["Il reste le même", "Il est multiplié par 4", "Il augmente de 2"],
          "Appelons $P$ le périmètre initial : $P = 2 \\times (L + l)$. "
          "Avec les nouvelles dimensions on obtient "
          "$P' = 2 \\times (2L + 2l) = 2 \\times 2 \\times (L + l) = 2P$. "
          "Le périmètre double. Attention : c'est l'aire, et non le périmètre, qui est "
          "multipliée par $4$.",
          "Étudier l'effet d'un agrandissement sur le périmètre.")

    # ══════════════════════════════════════════════════════════════════════
    # 7 · LES NOMBRES COMPLEXES : DURÉES ET HORAIRES
    # ══════════════════════════════════════════════════════════════════════

    # addition de durées (retenue de 60)
    for h1, m1, h2, m2 in ((2, 45, 1, 30), (1, 50, 2, 25), (3, 40, 2, 35),
                           (0, 55, 1, 10), (4, 35, 3, 50), (2, 20, 5, 55)):
        total = (h1 * 60 + m1) + (h2 * 60 + m2)
        b.add(C, "medium",
              f"Une séance dure ${h1}$ h ${m1:02d}$ et une autre ${h2}$ h ${m2:02d}$. "
              f"Quelle est la durée totale ?",
              _hm(total),
              [_hm(h1 + h2 + (m1 + m2)), _hm(total - 60), _hm(total + 60)],
              f"On additionne les minutes ensemble puis les heures ensemble : "
              f"${m1} + {m2} = {m1 + m2}$ minutes. "
              f"Comme $60$ minutes font une heure, on convertit : "
              f"${m1 + m2}$ min $= {_hm(m1 + m2).replace('$', '') if m1 + m2 >= 60 else 'aucune heure'}$"
              f"{' et ' + str((m1 + m2) % 60) + ' min' if m1 + m2 >= 60 else ''}. "
              f"Les heures donnent ${h1} + {h2} = {h1 + h2}$ h, plus la retenue, soit "
              f"{_hm(total).replace('$', '')}. "
              f"On ne pose jamais ${m1} + {m2}$ comme un nombre ordinaire : la base de "
              f"numération des minutes est $60$.",
              "Additionner deux durées avec conversion des minutes en heures.")

    # soustraction de durées
    for h1, m1, h2, m2 in ((3, 20, 1, 45), (5, 10, 2, 35), (4, 15, 1, 40),
                           (2, 30, 0, 55), (6, 5, 3, 20)):
        total = (h1 * 60 + m1) - (h2 * 60 + m2)
        naive = abs((h1 - h2) * 60 + (m1 - m2))
        b.add(C, "hard",
              f"Calcule ${h1}$ h ${m1:02d}$ moins ${h2}$ h ${m2:02d}$.",
              _hm(total),
              # erreurs fréquentes : soustraire les minutes sans emprunter une
              # heure, se tromper d'une heure dans un sens ou dans l'autre, ou
              # écrire les minutes sans les convertir
              _fill(_hm(total),
                    [_hm(naive if naive != total else total + 60), _hm(total + 60),
                     _hm(total + 30)],
                    [_hm(total - 30), _hm(total + 90), _hm(total - 60), _hm(total + 45)]),
              f"On ne peut pas retirer ${m2}$ minutes de ${m1}$ minutes directement. "
              f"On emprunte une heure, soit $60$ minutes : ${h1}$ h ${m1:02d}$ devient "
              f"{h1 - 1} h {m1 + 60} minutes. "
              f"Minutes : ${m1 + 60} - {m2} = {m1 + 60 - m2}$, "
              f"heures : ${h1 - 1} - {h2} = {h1 - 1 - h2}$. "
              f"La durée cherchée est donc de {_hm(total).replace('$', '')}.",
              "Soustraire deux durées en empruntant une heure.")

    # heure d'arrivée et heure de départ
    for start_h, start_m, dur in ((8, 45, 95), (7, 30, 145), (13, 20, 75),
                                  (9, 50, 130), (14, 35, 100)):
        end = start_h * 60 + start_m + dur
        end_h, end_m = divmod(end, 60)
        b.add(C, "medium",
              f"Un car part à {start_h} h {start_m:02d} et roule pendant "
              f"{_hm(dur).replace('$', '')}. À quelle heure arrive-t-il ?",
              f"${end_h}$ h ${end_m:02d}",
              [f"{start_h + 1} h {end_m:02d}", f"{end_h} h {start_m:02d}",
               f"{end_h + 1} h {end_m:02d}"],
              f"On ajoute la durée à l'heure de départ. "
              f"${start_m}$ min $+$ {dur} min $=$ {start_m + dur} min. "
              f"Or ${start_m + dur}$ min $=$ {(start_m + dur) // 60} h {(start_m + dur) % 60} min. "
              f"Heures : ${start_h} + {(start_m + dur) // 60} = {end_h}$. "
              f"Le car arrive à {end_h} h {end_m:02d}. "
              f"On vérifie que le résultat reste cohérent : la durée ajoutée est bien "
              f"de {_hm(dur).replace('$', '')}.",
              "Calculer une heure d'arrivée à partir d'une heure de départ et d'une durée.")

    for start_h, start_m, dur in ((10, 25, 3 * 60 + 20), (15, 40, 2 * 60 + 50),
                                  (18, 15, 4 * 60 + 10)):
        end = start_h * 60 + start_m - dur
        end_h, end_m = divmod(end, 60)
        b.add(C, "hard",
              f"Un train arrive à {start_h} h {start_m:02d} après un trajet de "
              f"{_hm(dur).replace('$', '')}. À quelle heure est-il parti ?",
              f"${end_h}$ h ${end_m:02d}",
              [f"${end_h + 1}$ h ${end_m:02d}", f"${start_h - 1}$ h ${start_m:02d}",
               f"${end_h}$ h ${(end_m + 30) % 60:02d}"],
              f"L'heure de départ est l'heure d'arrivée diminuée de la durée du trajet. "
              f"On retire d'abord les heures : ${start_h} - {dur // 60} = {start_h - dur // 60}$. "
              f"Il reste à retirer ${dur % 60}$ minutes à ${start_m}$ minutes : "
              f"on emprunte une heure, ce qui donne ${start_m + 60} - {dur % 60} = "
              f"{(start_m + 60 - dur % 60) % 60}$ minutes. "
              f"Le train est donc parti à {end_h} h {end_m:02d}. "
              f"Contrôle : {end_h} h {end_m:02d} $+$ {_hm(dur).replace('$', '')} "
              f"redonne {start_h} h {start_m:02d}.",
              "Calculer une heure de départ à partir d'une heure d'arrivée.")

    # calcul de durée entre deux horaires
    for h1, m1, h2, m2 in ((8, 15, 11, 45), (9, 40, 14, 25), (7, 55, 10, 20),
                           (13, 5, 16, 50), (6, 30, 9, 15)):
        a_ = h1 * 60 + m1
        c_ = h2 * 60 + m2
        dur = c_ - a_
        b.add(C, "medium",
              f"Un atelier commence à ${h1}$ h ${m1:02d}$ et se termine à "
              f"${h2}$ h ${m2:02d}$. Combien de temps dure-t-il ?",
              _hm(dur),
              [_hm(abs(dur - 60)), _hm(dur + 60), _hm(h2 - h1)],
              f"On calcule la durée qui sépare les deux horaires. "
              f"Des minutes : ${m2} - {m1} = {m2 - m1}$"
              f"{' — négatif, on emprunte une heure' if m2 < m1 else ''}. "
              f"Des heures : ${h2} - {h1} = {h2 - h1}$"
              f"{' moins l’heure empruntée' if m2 < m1 else ''}. "
              f"En regroupant, la durée vaut {_hm(dur).replace('$', '')}.",
              "Calculer la durée entre deux horaires.")

    # problèmes de durées à plusieurs étapes
    b.add(C, "hard",
          "Un élève quitte la maison à $7$ h $20$, marche $25$ minutes jusqu'à l'arrêt, "
          "attend le bus $10$ minutes, puis roule $35$ minutes. À quelle heure arrive-t-il ?",
          "$8$ h $30$",
          ["$8$ h $20$", "$8$ h $70$", "$7$ h $90$"],
          "On additionne les trois durées : $25 + 10 + 35 = 70$ minutes. "
          "Or $70$ min $= 1$ h $10$ min, car $60$ minutes font une heure. "
          "Partir à $7$ h $20$ et avancer de $1$ h $10$ donne $8$ h $30$. "
          "$8$ h $70$ est impossible à écrire : les minutes ne dépassent jamais $59$.",
          "Enchaîner plusieurs durées puis convertir en heures et minutes.")

    b.add(C, "hard",
          "Une émission commence à $20$ h $45$ et dure $1$ h $35$. "
          "Elle est suivie d'un journal de $25$ minutes. À quelle heure le journal "
          "se termine-t-il ?",
          "$22$ h $45$",
          ["$22$ h $05$", "$23$ h $45$", "$21$ h $45$"],
          "La durée totale est $1$ h $35$ min $+$ $25$ min $=$ $1$ h $60$ min $=$ $2$ h. "
          "Commencer à $20$ h $45$ et ajouter $2$ h donne $22$ h $45$. "
          "On a d'abord converti les $35 + 25 = 60$ minutes en une heure avant de les "
          "ajouter aux heures.",
          "Convertir un total de minutes supérieur à 60 avant de conclure.")

    b.add(C, "hard",
          "Un film de $2$ h $15$ commence à $18$ h $50$. "
          "La séance est interrompue par $15$ minutes de publicité. "
          "À quelle heure le film se termine-t-il ?",
          "$21$ h $20$",
          ["$21$ h $05$", "$20$ h $65$", "$21$ h $50$"],
          "Le film dure $2$ h $15$ et la publicité $15$ min, soit au total "
          "$2$ h $30$. On part de $18$ h $50$ : ajouter $10$ minutes donne $19$ h, "
          "puis ajouter les $2$ h $20$ restantes donne $21$ h $20$. "
          "Une autre façon : $18$ h $50$ $+$ $2$ h $=$ $20$ h $50$, puis "
          "$20$ h $50$ $+$ $30$ min $=$ $21$ h $20$.",
          "Additionner une durée en passant par l'heure ronde.")

    b.add(C, "medium",
          "Combien de minutes y a-t-il dans $2$ h $45$ ?",
          "$165$",
          ["$245$", "$105$", "$120$"],
          "Une heure vaut $60$ minutes. On convertit les heures : "
          "$2 \\times 60 = 120$ minutes. On ajoute les minutes déjà présentes : "
          "$120 + 45 = 165$ minutes. Réponse : $165$ min. "
          "Écrire $245$ reviendrait à traiter l'heure comme une centaine, alors qu'elle "
          "vaut soixante.",
          "Convertir des heures et des minutes en minutes.")

    b.add(C, "medium",
          "Combien d'heures et de minutes font $200$ minutes ?",
          "$3$ h $20$",
          ["$2$ h $00$", "$3$ h $40$", "$20$ h $00$"],
          "On cherche combien de fois $60$ minutes tiennent dans $200$ minutes. "
          "$3 \\times 60 = 180$, et $200 - 180 = 20$. "
          "Donc $200$ min $= 3$ h $20$ min. "
          "Le quotient $3$ donne les heures, le reste $20$ donne les minutes : "
          "c'est exactement une division euclidienne par $60$.",
          "Convertir des minutes en heures et minutes.")

    # ══════════════════════════════════════════════════════════════════════
    # 8 · APPROFONDISSEMENT : RAISONNEMENT ET STRATÉGIES DE COMPÉTITION
    # ══════════════════════════════════════════════════════════════════════

    # — multiplication : distributivité et calcul astucieux
    for a, c, d in ((25, 16, 4), (125, 24, 8), (15, 36, 6), (35, 22, 2), (45, 18, 9)):
        p_ = a * c
        b.add(O, "hard",
              f"Calcule de deux façons différentes ${a} \\times {c}$, puis choisis le "
              f"résultat exact.",
              f"${p_}$",
              [f"${p_ + a}$", f"${p_ - a}$", f"${a * (c + 10)}$"],
              f"Méthode 1, décomposition : ${c} = {c // 10 * 10} + {c % 10}$, donc "
              f"${a} \\times {c} = {a * (c // 10 * 10)} + {a * (c % 10)} = {p_}$. "
              f"Méthode 2, calcul astucieux : on remarque que ${c} = {c // d} \\times {d}$, "
              f"donc ${a} \\times {c} = ({a} \\times {d}) \\times {c // d} = "
              f"{a * d} \\times {c // d} = {p_}$. "
              f"Les deux méthodes donnent le même résultat : c'est le meilleur contrôle.",
              "Multiplier par un chemin détourné pour vérifier un résultat.")

    # — division : partage et groupement, deux sens de l'opération
    for n, k in ((84, 7), (126, 9), (144, 12), (180, 15)):
        b.add(O, "medium",
              f"Dans un problème de partage, on répartit ${n}$ objets en ${k}$ groupes "
              f"identiques. Quelle opération faut-il effectuer, et quel est le résultat ?",
              f"Une division : ${n} \\div {k} = {n // k}$",
              [f"Une multiplication : ${n} \\times {k} = {n * k}$",
               f"Une soustraction : ${n} - {k} = {n - k}$",
               f"Une addition : ${n} + {k} = {n + k}$"],
              f"Partager en groupes identiques revient à chercher la taille d'un groupe : "
              f"c'est le sens « partage » de la division. ${n} \\div {k} = {n // k}$ "
              f"objets par groupe, car ${n // k} \\times {k} = {n}$. "
              f"La multiplication donnerait le total de ${k}$ groupes de ${n}$, ce qui "
              f"n'est pas la question posée.",
              "Choisir l'opération adaptée au sens d'un problème de partage.")

    # — fractions : comparer à l'unité
    for n, d in ((7, 5), (9, 4), (11, 8), (13, 10), (5, 3)):
        b.add(F, "medium",
              f"La fraction $\\frac{{{n}}}{{{d}}}$ est-elle inférieure ou supérieure à $1$ ?",
              "Plus grande que 1",
              ["Plus petite que 1", "Exactement égale à 1", "Cela dépend du nombre"],
              f"Une fraction vaut $1$ lorsque son numérateur est égal à son dénominateur. "
              f"Ici ${n} > {d}$, donc la fraction est plus grande que $1$ : "
              f"$\\frac{{{n}}}{{{d}}} = 1 + \\frac{{{n - d}}}{{{d}}}$. "
              f"Elle représente plus d'un tout, c'est-à-dire plus d'une unité complète.",
              "Situer une fraction par rapport à l'unité.")

    for n, d in ((3, 8), (5, 12), (4, 9), (7, 15)):
        comp = Fraction(1, 2) - Fraction(n, d) if Fraction(n, d) < Fraction(1, 2) else Fraction(n, d) - Fraction(1, 2)
        b.add(F, "hard",
              f"La fraction $\\frac{{{n}}}{{{d}}}$ est-elle inférieure ou supérieure à "
              f"$\\frac{{1}}{{2}}$ ?",
              "Plus petite que la moitié" if Fraction(n, d) < Fraction(1, 2)
              else "Plus grande que la moitié",
              ["Plus grande que la moitié" if Fraction(n, d) < Fraction(1, 2)
               else "Plus petite que la moitié",
               "Exactement la moitié", "Cela dépend de la fraction"],
              f"On compare $\\frac{{{n}}}{{{d}}}$ à $\\frac{{1}}{{2}}$ par le produit en "
              f"croix : ${n} \\times 2 = {n * 2}$ et ${d} \\times 1 = {d}$. "
              f"Comme ${n * 2} {'<' if n * 2 < d else '>'} {d}$ et que ${n * 2} \\ne {d}$, "
              f"la fraction est "
              f"{'inférieure' if Fraction(n, d) < Fraction(1, 2) else 'supérieure'} à "
              f"$\\frac{{1}}{{2}}$, avec un écart de "
              f"$\\frac{{{comp.numerator}}}{{{comp.denominator}}}$.",
              "Comparer une fraction à un demi par le produit en croix.")

    # — prendre une fraction d'une quantité (avec la dixième comme cas particulier)
    for frac, total in ((Fraction(1, 10), 350), (Fraction(1, 10), 1_240),
                        (Fraction(3, 10), 450), (Fraction(1, 4), 240),
                        (Fraction(3, 4), 480), (Fraction(2, 5), 355)):
        ans = frac * total
        b.add(F, "hard",
              f"Calcule $\\frac{{{frac.numerator}}}{{{frac.denominator}}}$ de ${total}$.",
              _num(ans),
              _fill(_num(ans),
                    [_num(ans * 10), _num(Fraction(total, 10)),
                     _num(Fraction(total, frac.denominator)),
                     _num(ans + Fraction(1, frac.denominator) * total)],
                    [_num(ans * 2), _num(Fraction(total, 100)), _num(total), _num(ans / 10)]),
              f"Prendre $\\frac{{{frac.numerator}}}{{{frac.denominator}}}$ de ${total}$, c'est "
              f"partager ${total}$ en ${frac.denominator}$ parts égales, puis en prendre "
              f"${frac.numerator}$. "
              f"Une part vaut ${total} \\div {frac.denominator} = {total // frac.denominator}$. "
              f"On multiplie par ${frac.numerator}$ : "
              f"${total // frac.denominator} \\times {frac.numerator} = {_num(ans).strip('$')}$. "
              f"{'La dixième d’un nombre est le cas où l’on divise par 10.' if frac == Fraction(1, 10) else ''}",
              "Calculer une fraction simple d'une quantité.")

    # — périmètres : comparaison de figures
    b.add(P, "hard",
          "Deux rectangles ont le même périmètre de $48$ m. Le premier mesure $15$ m de "
          "longueur, le second $16$ m. Quelle est la largeur de chacun ?",
          "$9$ m et $8$ m",
          ["$33$ m et $32$ m", "$24$ m et $24$ m", "$9$ m et $9$ m"],
          "Pour un rectangle de périmètre $P$, on a $L + l = P \\div 2 = 48 \\div 2 = 24$ m. "
          "Premier rectangle : $l = 24 - 15 = 9$ m. "
          "Second rectangle : $l = 24 - 16 = 8$ m. "
          "Vérification : $2 \\times (15 + 9) = 48$ et $2 \\times (16 + 8) = 48$. "
          "Deux rectangles de même périmètre n'ont donc pas forcément les mêmes dimensions.",
          "Retrouver les dimensions de deux rectangles de même périmètre.")

    b.add(P, "hard",
          "Le périmètre d'un rectangle est de $60$ m. Sa longueur dépasse sa largeur de "
          "$6$ m. Quelles sont ses dimensions ?",
          "$18$ m et $12$ m",
          ["$30$ m et $24$ m", "$21$ m et $15$ m", "$15$ m et $9$ m"],
          "$L + l = 60 \\div 2 = 30$ m. On sait aussi que $L - l = 6$ m. "
          "Retirons l'écart au total : $30 - 6 = 24$, que l'on partage en deux parts égales, "
          "$24 \\div 2 = 12$ m pour la largeur. La longueur vaut alors $12 + 6 = 18$ m. "
          "Vérification : $2 \\times (18 + 12) = 2 \\times 30 = 60$ m, et $18 - 12 = 6$ m.",
          "Résoudre un problème de périmètre avec une différence entre les côtés.")

    b.add(P, "medium",
          "Une figure est composée de deux carrés de $8$ m de côté accolés. "
          "Quel est le périmètre de la figure obtenue ?",
          "$48$ m",
          ["$64$ m", "$32$ m", "$128$ m"],
          "Deux carrés accolés forment un rectangle de $16$ m de longueur et $8$ m de "
          "largeur. Son périmètre est $2 \\times (16 + 8) = 2 \\times 24 = 48$ m. "
          "La somme des deux périmètres, $32 + 32 = 64$ m, compte deux fois le côté "
          "commun ; celui-ci est à l'intérieur de la figure et ne fait pas partie du contour.",
          "Calculer le périmètre d'une figure composée.")

    # — durées : raisonnement sur les horaires
    b.add(C, "hard",
          "Une horloge sonne $6$ coups à $6$ h, $7$ coups à $7$ h, et ainsi de suite. "
          "Combien de coups sonne-t-elle entre $6$ h et $8$ h inclus, si elle sonne "
          "à chaque heure pleine ?",
          "$21$",
          ["$15$", "$13$", "$6$"],
          "Entre $6$ h et $8$ h inclus, l'horloge sonne à $6$ h, $7$ h puis $8$ h. "
          "On additionne : $6 + 7 + 8 = 21$. "
          "$13$ correspondrait à $6 + 7$ seulement, en oubliant que la borne de $8$ h "
          "est incluse.",
          "Additionner des durées exprimées en heures pleines.")

    extra_c = [
        ("Un atelier commence à $8$ h $30$ et dure $1$ h $45$. Il est suivi d'une pause de "
         "$20$ minutes, puis d'un second atelier de $55$ minutes. À quelle heure le second "
         "atelier se termine-t-il ?",
         "$11$ h $30$",
         ["$11$ h $10$", "$10$ h $90$", "$12$ h $30$"],
         "Durées totales : $1$ h $45$ $+$ $20$ min $+$ $55$ min. "
         "Minutes : $45 + 20 + 55 = 120$ min $= 2$ h exactement. "
         "Heures : $1$ h $+$ $2$ h $=$ $3$ h. "
         "Partir de $8$ h $30$ et ajouter $3$ h donne $11$ h $30$."),
        ("Un aller-retour dure $2$ h $40$ à l'aller et $2$ h $55$ au retour. "
         "Quelle est la durée totale du trajet ?",
         "$5$ h $35$",
         ["$4$ h $95$", "$5$ h $95$", "$4$ h $35$"],
         "$2$ h $40$ $+$ $2$ h $55$ : les minutes donnent $40 + 55 = 95$ min, "
         "soit $1$ h $35$ min. Les heures donnent $2 + 2 = 4$ h, plus la retenue d'une "
         "heure, soit $5$ h. Total : $5$ h $35$. On n'écrit jamais $4$ h $95$ : "
         "les minutes ne dépassent pas $59$."),
        ("Une montre indique $9$ h $50$. Elle avance de $12$ minutes. "
         "Quelle heure indique-t-elle réellement ?",
         "$9$ h $38$",
         ["$10$ h $02$", "$9$ h $62$", "$8$ h $38$"],
         "Si la montre avance, elle affiche une heure plus avancée que l'heure réelle. "
         "Il faut donc retirer les $12$ minutes de retard : "
         "$9$ h $50$ $-$ $12$ min $=$ $9$ h $38$. "
         "$10$ h $02$ est le piège de l'addition : avancer signifie afficher trop, "
         "donc l'heure réelle est en arrière."),
    ]
    for stem, ans, opts, sol in extra_c:
        b.add(C, "hard", stem, ans, opts, sol,
              "Résoudre un problème de durées à plusieurs étapes.")

    # — contrôle de cohérence : unités et ordres de grandeur
    for dvs, q_ in ((35, 137), (15, 429), (24, 384), (45, 126)):
        total = dvs * q_
        b.add(O, "hard",
              f"Un entier divisé par ${dvs}$ donne ${q_}$. Quel était le dividende ?",
              f"${total}$",
              [f"${q_ + dvs}$", f"${q_ * dvs // 10}$", f"${q_ - dvs}$"],
              f"Le dividende est le produit du diviseur et du quotient : "
              f"${dvs} \\times {q_} = {total}$. "
              f"On vérifie en divisant : ${total} \\div {dvs} = {q_}$. "
              f"C'est l'opération inverse de la division, utile pour contrôler un calcul.",
              "Retrouver un dividende à partir du diviseur et du quotient.")

    # — quatre items de synthèse : une par domaine, pour clore la banque
    b.add(O, "hard",
          "Un commerçant achète $25$ cartons de $48$ savons chacun. Il en vend $900$. "
          "Combien lui en reste-t-il ?",
          "$300$",
          ["$1\,200$", "$852$", "$875$"],
          "On calcule d'abord la quantité achetée : $25 \\times 48 = 1\,200$ savons. "
          "On retire ensuite les ventes : $1\,200 - 900 = 300$. "
          "L'opération $25 \\times 48$ se fait facilement en remarquant que "
          "$25 \\times 4 = 100$, donc $25 \\times 48 = 100 \\times 12 = 1\,200$.",
          "Enchaîner une multiplication puis une soustraction dans un problème.")

    b.add(F, "hard",
          "Un réservoir contient $\\frac{3}{4}$ d'eau. On en retire $\\frac{1}{3}$. "
          "Quelle fraction du réservoir reste-t-il ?",
          "$\\frac{5}{12}$",
          ["$\\frac{2}{1}$", "$\\frac{1}{12}$", "$\\frac{7}{12}$"],
          "On réduit au dénominateur commun $12$ : "
          "$\\frac{3}{4} = \\frac{9}{12}$ et $\\frac{1}{3} = \\frac{4}{12}$. "
          "Alors $\\frac{9}{12} - \\frac{4}{12} = \\frac{5}{12}$ du réservoir reste. "
          "Contrôle : $\\frac{5}{12} + \\frac{4}{12} = \\frac{9}{12} = \\frac{3}{4}$, "
          "on retrouve bien la quantité de départ.",
          "Soustraire deux fractions de dénominateurs différents.")

    b.add(P, "hard",
          "Une piscine rectangulaire mesure $25$ m de longueur et $12$ m de largeur. "
          "Quelle longueur de bordure faut-il pour en faire le tour complet ?",
          "$74$ m",
          ["$300$ m", "$37$ m", "$148$ m"],
          "Le tour complet est le périmètre du rectangle : "
          "$2 \\times (L + l) = 2 \\times (25 + 12) = 2 \\times 37 = 74$ m. "
          "$300$ m correspond à $25 \\times 12$, c'est-à-dire l'aire en m². "
          "$148$ m est le double du résultat, obtenu en oubliant que la formule "
          "compte déjà les deux longueurs et les deux largeurs.",
          "Distinguer périmètre et aire dans un problème concret.")

    b.add(C, "hard",
          "Une bibliothèque ouvre à $13$ h $30$ et ferme à $18$ h $15$. "
          "Elle est fermée $15$ minutes dans l'après-midi pour le nettoyage. "
          "Combien de temps est-elle réellement ouverte ?",
          "$4$ h $30$",
          ["$5$ h $15$", "$4$ h $45$", "$4$ h $15$"],
          "La durée d'ouverture affichée est de $18$ h $15$ $-$ $13$ h $30$. "
          "Des minutes : $15 - 30$ est impossible, on emprunte une heure : "
          "$75 - 30 = 45$ min. Des heures : $17 - 13 = 4$ h. "
          "Soit $4$ h $45$ au total, dont on retire les $15$ minutes de nettoyage : "
          "$4$ h $45$ $-$ $15$ min $=$ $4$ h $30$.",
          "Calculer une durée réelle en retirant une interruption.")

    section = b.section()

    # Typographie française : l'apostrophe droite (') est remplacée par
    # l'apostrophe typographique (’), et l'espace insécable est placée avant
    # « ? », « ! », « : » et « ; ».  Sans cela, un même recueil mélangeait les
    # deux formes d'apostrophe selon la ligne de code qui avait produit le texte.
    def _group(t: str) -> str:
        """Groupe les milliers : 18750 → 18\,750 (usage français).

        Les nombres situés dans un argument de \\frac, de \\sqrt ou dans un
        exposant ne sont pas touchés : le vérificateur les relit avec une
        expression régulière qui attend des chiffres nus.
        """
        def repl(m):
            whole, start, end = m.group(0), m.start(), m.end()
            before = t[:start][-8:]
            if "\\frac{" in before or "\\sqrt{" in before or "^" in before[-2:]:
                return whole
            neg = whole.startswith("-")
            digits = whole.lstrip("-")
            out = ""
            for i, ch in enumerate(reversed(digits)):
                if i and i % 3 == 0:
                    out = "\\," + out
                out = ch + out
            return ("-" if neg else "") + out

        return re.sub(r"(?<![\d.,\\])\d{4,}(?![\d])", repl, t)

    def _typo(t: str) -> str:
        if not isinstance(t, str):
            return t
        t = t.replace("'", "\u2019")
        for mark in ("?", "!", ":", ";"):
            t = t.replace(" " + mark, "\u00a0" + mark)
        return _group(t)

    for it in section["items"]:
        it["stem"] = _typo(it["stem"])
        it["solution"] = _typo(it["solution"])
        it["skill"] = _typo(it["skill"])
        it["options"] = [_typo(o) for o in it["options"]]

    section["short_aoc"] = SHORT
    # The French volume asks the renderer for the tighter, flowed layout (see
    # build_pdf._questions_section).  Publishing the flag here keeps the English
    # volume byte-identical, because only this bank sets it.
    section["layout"] = "flowed"
    return section
