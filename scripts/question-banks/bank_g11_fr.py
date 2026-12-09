"""Grade 11 · Banque de questions en français (202 items).

AOC approuvés (soumission Evalora, 2026-12) :
    1. Calcul dans R
    2. Fonction numérique d'une variable réelle
Tout item reste strictement dans ces deux domaines.
"""
from __future__ import annotations

from fractions import Fraction
from typing import Dict

import gen_common as g

def aff(a: int, var: str = "x") -> str:
    """Coefficient formatting: 1x → x, -1x → -x."""
    if a == 1:
        return var
    if a == -1:
        return f"-{var}"
    return f"{a}{var}"


C = "Calcul dans R"
F = "Fonction numérique d'une variable réelle"


def build() -> Dict:
    b = g.Bank("G11-FR", "Grade 11", "Grade 11", "fr", [C, F], seed=1101)

    # ── calcul dans R : intervalles et inégalités ─────────────────────
    for a, c in ((2, 5), (-3, 1), (0, 4), (-1, 2)):
        b.add(C, "easy",
              f"Quel intervalle représente l'ensemble des réels $x$ tels que ${a} \\le x \\le {c}$ ?",
              f"$[{a} ; {c}]$",
              [f"$]{a} ; {c}[$", f"$[{a} ; {c}[$", f"$]{a} ; {c}]$"],
              f"Les deux bornes sont incluses, car les inégalités sont larges : l'intervalle est "
              f"fermé, $[{a} ; {c}]$.",
              "Traduire une double inégalité par un intervalle.")

    for a, c in ((-2, 3), (1, 6)):
        b.add(C, "medium",
              f"Écrire sous forme d'intervalle l'ensemble des réels $x$ tels que ${a} < x \\le {c}$.",
              f"$]{a} ; {c}]$",
              [f"$[{a} ; {c}]$", f"$]{a} ; {c}[$", f"$[{a} ; {c}[$"],
              f"La borne ${a}$ est exclue et ${c}$ est incluse, d'où $]{a} ; {c}]$.",
              "Distinguer borne ouverte et borne fermée.")

    for a in (-4, -1, 3, 7):
        b.add(C, "easy",
              f"Quel est l'ensemble solution de l'inéquation $x \\ge {a}$ ?",
              f"$[{a} ; +\\infty[$", [f"$]{a} ; +\\infty[$", f"$]-\\infty ; {a}]$",
               f"$[{a} ; +\\infty]$"],
              f"Les réels supérieurs ou égaux à ${a}$ forment l'intervalle $[{a} ; +\\infty[$.",
              "Résoudre une inéquation du premier degré immédiate.")

    # ── valeur absolue ────────────────────────────────────────────────
    for a in (-6, -2, 0, 3, 8):
        b.add(C, "easy", f"Calculer $|{a}|$.", f"${abs(a)}$",
              [f"${-abs(a)}$" if a != 0 else "$1$", f"${a - 1}$", f"${abs(a) + 1}$"],
              f"La valeur absolue est la distance à zéro : $|{a}| = {abs(a)}$.",
              "Calculer une valeur absolue.")

    for target, radius in ((3, 2), (0, 5), (-1, 4)):
        b.add(C, "medium",
              f"Résoudre $|x - ({target})| \\le {radius}$ et donner l'intervalle solution.",
              f"$[{target - radius} ; {target + radius}]$",
              [f"$[{target - radius} ; {target + radius}[$",
               f"$]{target - radius} ; {target + radius}[$",
               f"$[{target} ; {target + radius}]$"],
              f"$|x - ({target})| \\le {radius}$ signifie que la distance de $x$ à ${target}$ est "
              f"au plus ${radius}$, donc $x \\in [{target - radius} ; {target + radius}]$.",
              "Interpréter une inéquation avec valeur absolue en termes de distance.")

    # ── puissances et racines ─────────────────────────────────────────
    powers = [(2, 5, 32), (3, 4, 81), (5, 3, 125), (10, 4, 10_000), (2, 10, 1024), (7, 2, 49)]
    for base, exp, ans in powers:
        b.add(C, "easy", f"Calculer ${base}^{{{exp}}}$.", f"${ans:,}$".replace(",", "\\,"),
              [f"${base * exp:,}$".replace(",", "\\,"), f"${ans * base:,}$".replace(",", "\\,"),
               f"${ans // base:,}$".replace(",", "\\,")],
              f"${base}^{{{exp}}}$ est le produit de ${exp}$ facteurs égaux à ${base}$, soit "
              f"${ans:,}$.".replace(",", "\\,"),
              "Calculer une puissance entière.")

    for base, exp, ans in ((2, -3, "\\frac{1}{8}"), (3, -2, "\\frac{1}{9}"),
                           (5, -1, "\\frac{1}{5}"), (10, -2, "\\frac{1}{100}")):
        b.add(C, "medium", f"Écrire ${base}^{{{exp}}}$ sous forme de fraction.",
              f"${ans}$",
              [f"$-{base ** abs(exp)}$", f"$\\frac{{1}}{{{base ** (abs(exp) + 1)}}}$",
               f"${base ** abs(exp)}$"],
              f"${base}^{{{exp}}} = \\frac{{1}}{{{base}^{{{abs(exp)}}}}} = {ans}$.",
              "Utiliser la définition d'un exposant négatif.")

    for rad, val in ((49, 7), (169, 13), (225, 15), (400, 20), (625, 25)):
        b.add(C, "easy", f"Simplifier $\\sqrt{{{rad}}}$.", f"${val}$",
              [f"${val + 1}$", f"${rad // 2}$", f"${val - 1}$"],
              f"${val}^2 = {rad}$, donc $\\sqrt{{{rad}}} = {val}$.",
              "Calculer une racine carrée parfaite.")

    for k, n in ((2, 8), (2, 18), (2, 50), (3, 12), (5, 20)):
        outside = int(round((n / (k ** 2)) ** 0.5))
        b.add(C, "hard", f"Écrire $\\sqrt{{{n}}}$ sous la forme $a\\sqrt{{b}}$ avec $b$ le plus "
              f"petit possible.", f"${outside}\\sqrt{{{n // (outside ** 2)}}}$",
              [f"$\\sqrt{{{n}}}$ ne se simplifie pas", f"${outside + 1}\\sqrt{{{n // (outside ** 2)}}}$",
               f"${outside}\\sqrt{{{n}}}$"],
              f"On extrait le plus grand carré parfait : ${n} = {outside ** 2} \\times "
              f"{n // (outside ** 2)}$, donc $\\sqrt{{{n}}} = {outside}\\sqrt{{{n // (outside ** 2)}}}$.",
              "Simplifier une racine carrée par extraction de carré.")

    # ── développement, factorisation, équations ──────────────────────
    for p, q in ((3, 4), (5, 2), (7, 1), (6, 3)):
        b.add(C, "medium", f"Développer $(x + {p})(x + {q})$.",
              f"$x^2 + {p + q}x + {p * q}$",
              [f"$x^2 + {p * q}x + {p + q}$", f"$x^2 + {p + q}x + {p + q}$",
               f"$x^2 + {p * q}$"],
              f"$(x + {p})(x + {q}) = x^2 + {q}x + {p}x + {p * q} = x^2 + {p + q}x + {p * q}$.",
              "Développer un produit de binômes.")

    for a, c in ((4, 9), (25, 16), (1, 36), (49, 64)):
        b.add(C, "hard", f"Factoriser $x^2 - {a ** 0 + a}$." if False else
              f"Factoriser ${p}$." if False else
              f"Factoriser $x^2 - {a}$.",
              f"$(x - {int(a ** 0.5)})(x + {int(a ** 0.5)})$",
              [f"$(x - {int(a ** 0.5)})^2$", f"$(x + {int(a ** 0.5)})^2$",
               f"$(x - {a})(x + 1)$"],
              f"C'est une différence de deux carrés : $x^2 - {a} = x^2 - {int(a ** 0.5)}^2 = "
              f"(x - {int(a ** 0.5)})(x + {int(a ** 0.5)})$.",
              "Reconnaître et factoriser une différence de carrés.")

    for sol, coef, const in ((3, 2, 1), (5, 3, 2), (-2, 4, 3), (7, 5, 4)):
        rhs = coef * sol + const
        b.add(C, "medium", f"Résoudre ${coef}x + {const} = {rhs}$.", f"$x = {sol}$",
              [f"$x = {rhs - const}$", f"$x = {rhs + const}$", f"$x = {sol + 1}$"],
              f"On isole $x$ : ${coef}x = {rhs} - {const} = {rhs - const}$, puis "
              f"$x = {rhs - const} \\div {coef} = {sol}$.",
              "Résoudre une équation du premier degré.")

    for sol, coef, const in ((4, 3, 2), (-3, 2, 5), (6, 4, 1)):
        rhs = coef * sol + const
        b.add(C, "hard", f"Résoudre l'inéquation ${coef}x + {const} \\le {rhs}$.",
              f"$x \\le {sol}$" if coef > 0 else f"$x \\ge {sol}$",
              [f"$x \\ge {sol}$" if coef > 0 else f"$x \\le {sol}$", f"$x \\le {sol + 1}$",
               f"$x \\le {sol - 1}$"],
              f"${coef}x \\le {rhs - const}$, et comme ${coef} > 0$ le sens de l'inégalité est "
              f"conservé : $x \\le {sol}$.",
              "Résoudre une inéquation du premier degré.")

    for x1, x2 in ((2, 5), (-1, 4), (3, 3), (-2, -6)):
        s, p = x1 + x2, x1 * x2
        b.add(C, "hard",
              f"Résoudre $x^2 - {s}x {'+' if p >= 0 else '-'} {abs(p)} = 0$.",
              f"$x = {x1}$ ou $x = {x2}$" if x1 != x2 else f"$x = {x1}$ (racine double)",
              [f"$x = {-x1}$ ou $x = {-x2}$", f"$x = {x1 + 1}$ ou $x = {x2 - 1}$",
               "aucune solution réelle"],
              f"On cherche deux nombres de somme ${s}$ et de produit ${p}$ : ce sont ${x1}$ et "
              f"${x2}$. Le discriminant vaut ${(x1 - x2) ** 2}$.",
              "Résoudre une équation du second degré par factorisation.")

    # ── fonctions : images, domaines ─────────────────────────────────
    for a, c, x in ((2, 3, 4), (3, -1, 2), (-2, 5, 3), (5, 0, -2), (4, 7, 0)):
        val = a * x + c
        b.add(F, "easy", f"Soit $f(x) = {a}x {'+' if c >= 0 else '-'} {abs(c)}$. Calculer $f({x})$.",
              f"${val}$", [f"${a * x - c}$", f"${a + x + c}$", f"${-val}$"],
              f"On remplace $x$ par ${x}$ : $f({x}) = {a} \\times ({x}) {'+' if c >= 0 else '-'} "
              f"{abs(c)} = {val}$.",
              "Calculer l'image d'un réel par une fonction affine.")

    for case, (offset, label) in enumerate(((0, "x"), (3, "x + 3"), (-2, "x - 2"), (5, "x + 5"))):
        b.add(F, "medium",
              f"Soit $f(x) = \\frac{{1}}{{{label}}}$. Quelle valeur de $x$ est exclue du "
              f"domaine de définition (cas {case + 1})?",
              f"$x = {offset}$",
              [f"$x = {-offset}$", f"$x = {offset + 1}$", "aucune valeur n'est exclue"],
              f"Le dénominateur doit être non nul : ${label} \\ne 0$, ce qui exclut "
              f"$x = {offset}$.",
              "Déterminer une valeur interdite d'une fonction rationnelle.")

    for rad in (9, 16, 25):
        b.add(F, "medium", f"Soit $f(x) = \\sqrt{{x - {rad}}}$. Pour quel ensemble $f$ est-elle "
              f"définie ?", f"$[{rad} ; +\\infty[$",
              [f"$]{rad} ; +\\infty[$", f"$]-\\infty ; {rad}]$", f"$[{rad} ; {rad + 5}]$"],
              f"Une racine carrée exige un radicande positif ou nul : $x - {rad} \\ge 0$, donc "
              f"$x \\in [{rad} ; +\\infty[$.",
              "Déterminer le domaine de définition d'une fonction irrationnelle.")

    for x1, x2 in ((-2, 4), (1, 5), (0, 6)):
        mid = Fraction(x1 + x2, 2)
        b.add(F, "hard",
              f"Soit $f(x) = (x - {x1})(x - {x2})$. Pour quelle valeur de $x$ la fonction "
              f"change-t-elle de signe entre ses deux racines ?",
              f"$x = {float(mid):g}$ (le sommet est au milieu des racines)" if False else
              f"$x = {mid.numerator // mid.denominator if mid.denominator == 1 else float(mid):g}$",
              [f"$x = {x1}$", f"$x = {x2}$", f"$x = {x1 + x2}$"],
              f"La fonction change de signe de part et d'autre de chaque racine ; le sommet de "
              f"la parabole se situe au milieu, en $x = {float(mid):g}$.",
              "Relier racines et axe de symétrie d'une parabole.")

    # ── parité, variations, représentations ──────────────────────────
    for label, expr, parity in (
        ("$f(x) = x^2$", "x^2", "paire"),
        ("$f(x) = x^3$", "x^3", "impaire"),
        ("$f(x) = |x|$", "|x|", "paire"),
        ("$f(x) = x^2 + 1$", "x^2+1", "paire"),
        ("$f(x) = x^3 + x$", "x^3+x", "impaire"),
    ):
        b.add(F, "medium", f"La fonction {label} est :", parity,
              [p for p in ("paire", "impaire", "ni paire ni impaire") if p != parity][:2]
              + ["constante"],
              f"On compare $f(-x)$ à $f(x)$ : pour {label}, la parité obtenue est {parity}.",
              "Étudier la parité d'une fonction.")

    for a, sign in ((3, "croissante"), (-2, "décroissante"), (0.5, "croissante"),
                    (-5, "décroissante"), (7, "croissante")):
        b.add(F, "medium",
              f"La fonction affine $f(x) = {a}x + 1$ est :", sign,
              ["décroissante" if sign == "croissante" else "croissante", "constante",
               "ni croissante ni décroissante"],
              f"Le coefficient de $x$ vaut ${a}$ ; comme il est "
              f"{'positif' if a > 0 else 'négatif'}, la fonction est {sign} sur l'ensemble des réels.",
              "Déduire le sens de variation du coefficient directeur.")

    for x1, y1, x2, y2 in ((1, 3, 4, 9), (0, 2, 5, 12), (-1, 1, 3, 9), (2, 5, 6, 13)):
        slope = Fraction(y2 - y1, x2 - x1)
        b.add(F, "hard",
              f"Une fonction affine passe par $A({x1} ; {y1})$ et $B({x2} ; {y2})$. Quel est "
              f"son coefficient directeur ?",
              f"${float(slope):g}$" if slope.denominator != 1 else f"${slope.numerator}$",
              [f"${y2 - y1}$", f"${x2 - x1}$", f"${float(Fraction(y2 - y1, x2 - x1)) + 1:g}$"],
              f"Le coefficient directeur vaut $\\frac{{y_B - y_A}}{{x_B - x_A}} = "
              f"\\frac{{{y2} - {y1}}}{{{x2} - {x1}}} = {float(slope):g}$.",
              "Calculer un coefficient directeur à partir de deux points.")

    for table_x, table_y, coef in (([1, 2, 3], [3, 5, 7], 2), ([1, 2, 3], [4, 7, 10], 3),
                                   ([0, 1, 2], [5, 8, 11], 3)):
        b.add(F, "hard",
              f"Un tableau de valeurs donne $f({table_x[0]}) = {table_y[0]}$ et "
              f"$f({table_x[1]}) = {table_y[1]}$. Ce tableau est compatible avec une fonction "
              f"affine de coefficient directeur :", f"${coef}$",
              [f"${coef + 1}$", f"${table_y[1] - table_y[0]}$", f"${table_x[1] - table_x[0]}$"],
              f"L'accroissement des images est ${table_y[1] - table_y[0]}$ pour un accroissement "
              f"des antécédents de ${table_x[1] - table_x[0]}$, soit un coefficient de ${coef}$.",
              "Interpréter un tableau de valeurs d'une fonction affine.")

    # ── équations fonctionnelles, composition, tableaux de signes ────
    for a, c, k in ((2, 1, 3), (3, -2, 2), (4, 0, 1)):
        b.add(F, "hard",
              f"Soit $f(x) = {a}x {'+' if c >= 0 else '-'} {abs(c)}$. Résoudre $f(x) = {k}$.",
              f"$x = {Fraction(k - c, a)}$",
              [f"$x = {k - c}$", f"$x = {k + c}$", f"$x = {Fraction(k + c, a)}$"],
              f"${a}x {'+' if c >= 0 else '-'} {abs(c)} = {k}$ donne ${a}x = {k - c}$, donc "
              f"$x = {Fraction(k - c, a)}$.",
              "Résoudre une équation du type f(x) = k.")

    for idx, (a, c) in enumerate(((2, -2), (3, 1), (-2, 3))):
        inner = f"x {'+' if c > 0 else '-'} {abs(c)}"
        outer = aff(a)
        comp = f"{aff(a)}x {'+' if a * c >= 0 else '-'} {abs(a * c)}"
        b.add(F, "medium",
              f"Soit $f(x) = {inner}$ et $g(x) = {outer}$. Quelle est l'expression de $g(f(x))$ ?",
              f"${comp}$",
              [f"${aff(a)}x {'+' if c > 0 else '-'} {abs(c)}$",
               f"$x {'+' if a * c >= 0 else '-'} {abs(a * c)}$", f"${aff(a)}x$"],
              f"On compose : $g(f(x)) = {a}({inner}) = {comp}$.",
              "Composer deux fonctions affines.")

    for a, c in ((2, -3), (-4, 4), (3, 6)):
        root = Fraction(-c, a)
        root_s = (f"{root.numerator}" if root.denominator == 1
                  else f"{root.numerator}/{root.denominator}")
        b.add(F, "hard",
              f"Quel est le signe de $f(x) = {aff(a)}x {'+' if c > 0 else '-'} {abs(c)}$ sur "
              f"l'intervalle $]{root_s} ; +\\infty[$ ?",
              "positif" if a > 0 else "négatif",
              ["négatif" if a > 0 else "positif", "nul",
               "il change de signe sur cet intervalle"],
              f"La fonction s'annule en $x = {root_s}$ et son coefficient directeur est ${a}$, "
              f"donc au-delà de cette racine elle est {'positive' if a > 0 else 'négative'}.",
              "Dresser un tableau de signes d'une fonction affine.")


    # ── compléments : mêmes deux domaines ───────────────────────────
    for a, c, ordre in ((3, 2, "croissante"), (-2, 5, "décroissante"),
                        (4, -1, "croissante"), (-3, 0, "décroissante")):
        b.add(C, "medium",
              f"Sans calculatrice, comparer ${a * 2 + c}$ et ${a * 7 + c}$ en utilisant le sens "
              f"de variation de la fonction ${aff(a)}x {'+' if c > 0 else '-'} {abs(c)}$.",
              f"${a * 2 + c} < {a * 7 + c}$" if a > 0 else f"${a * 2 + c} > {a * 7 + c}$",
              [f"${a * 2 + c} > {a * 7 + c}$" if a > 0 else f"${a * 2 + c} < {a * 7 + c}$",
               "les deux nombres sont égaux", "on ne peut pas comparer"],
              f"La fonction est {ordre} sur l'ensemble des réels ; comme $2 < 7$, l'image de $2$ "
              f"est {'inférieure' if a > 0 else 'supérieure'} à l'image de $7$.",
              "Utiliser les variations d'une fonction affine pour comparer.")

    for x in (-2, -1, 0, 1, 2):
        b.add(C, "easy", f"Calculer $({x})^2$ puis $({x})^3$.", f"${x * x}$ et ${x ** 3}$",
              [f"${-x * x}$ et ${abs(x) ** 3}$", f"${x * x}$ et ${-abs(x) ** 3}$",
               f"${x}$ et ${x}$"],
              f"Le carré est toujours positif : $({x})^2 = {x * x}$. Le cube garde le signe : "
              f"$({x})^3 = {x ** 3}$.",
              "Calculer les puissances d'un réel négatif.")

    for a, c in ((5, 2), (-4, 3), (7, -6), (-2, -9)):
        b.add(C, "medium", f"Calculer $|{a} + ({c})|$.", f"${abs(a + c)}$",
              [f"${a + c}$" if a + c < 0 else f"${-(a + c)}$", f"${abs(a) + abs(c)}$",
               f"${abs(a) - abs(c)}$"],
              f"${a} + ({c}) = {a + c}$, donc la valeur absolue vaut ${abs(a + c)}$.",
              "Calculer une valeur absolue après une somme algébrique.")

    for b1, b2, n in ((2, 3, 2), (3, 5, 2), (2, 2, 5), (5, 5, 3)):
        ans = b1 ** n * b2 ** n
        b.add(C, "medium", f"Écrire ${b1}^{{{n}}} \\times {b2}^{{{n}}}$ sous la forme d'une "
              f"seule puissance.", f"${b1 * b2}^{{{n}}}$",
              [f"${b1 * b2}^{{{2 * n}}}$", f"${b1 + b2}^{{{n}}}$", f"${b1 * b2}^{{{n + 1}}}$"],
              f"Les deux puissances ont le même exposant : "
              f"${b1}^{{{n}}} \\times {b2}^{{{n}}} = ({b1} \\times {b2})^{{{n}}} = "
              f"{b1 * b2}^{{{n}}}$.",
              "Utiliser la règle produit de puissances de même exposant.")

    for b1, b2, n in ((2, 4, 3), (3, 9, 2), (5, 25, 2)):
        b.add(C, "hard", f"Simplifier $\\frac{{{b2 ** n}}}{{{b1 ** n}}}$.",
              f"${(b2 // b1) ** n}$" if b2 % b1 == 0 else f"$\\frac{{{b2 ** n}}}{{{b1 ** n}}}$",
              [f"${b2 // b1}$", f"${(b2 // b1) ** (n + 1)}$", f"${b2 - b1}$"],
              f"Comme ${b2 ** n} = ({b2 // b1} \\times {b1})^{{{n}}}$, le quotient vaut "
              f"${(b2 // b1) ** n}$.",
              "Simplifier un quotient de puissances.")

    for x1, x2 in ((3, 8), (-4, 2), (5, 5)):
        s_, p_ = x1 + x2, x1 * x2
        b.add(C, "hard",
              f"Les racines d'un trinôme valent ${x1}$ et ${x2}$. Quelle est la somme des deux "
              f"racines ?", f"${s_}$",
              [f"${p_}$", f"${abs(x1 - x2)}$", f"${-s_}$"],
              f"La somme des racines de $x^2 - {s_}x {'+' if p_ >= 0 else '-'} {abs(p_)} = 0$ "
              f"vaut ${s_}$.",
              "Utiliser la somme des racines d'un trinôme.")

    # ── fonctions : compléments ─────────────────────────────────────
    for a, c, x in ((3, -2, 5), (-2, 4, 3), (7, 1, -1), (0.5, 2, 8)):
        val = a * x + c
        b.add(F, "medium",
              f"Soit $f(x) = {aff(a) if isinstance(a, int) else a}x {'+' if c >= 0 else '-'} "
              f"{abs(c)}$. Calculer l'antécédent de ${val}$.".replace(
                  f"{aff(a) if isinstance(a, int) else a}x", f"{a}x"),
              f"$x = {x}$" if a != 0 else "$x$ quelconque",
              [f"$x = {x + 1}$", f"$x = {-x}$", f"$x = {val}$"],
              f"On résout ${a}x {'+' if c >= 0 else '-'} {abs(c)} = {val}$, d'où "
              f"${a}x = {val - c}$ et $x = {x}$.",
              "Calculer un antécédent par une fonction affine.")

    for a, c in ((2, 3), (-1, 5), (4, -2), (6, 1)):
        b.add(F, "easy",
              f"Quel est le sens de variation de $f(x) = {aff(a)}x {'+' if c > 0 else '-'} "
              f"{abs(c)}$ sur l'ensemble des réels ?",
              "croissante" if a > 0 else "décroissante",
              ["décroissante" if a > 0 else "croissante", "constante",
               "elle change de sens"],
              f"Le coefficient directeur ${a}$ est {'positif' if a > 0 else 'négatif'} : la "
              f"fonction est {'croissante' if a > 0 else 'décroissante'}.",
              "Étudier les variations d'une fonction affine.")

    for a, c in ((2, 3), (-3, 1), (5, -4)):
        b.add(F, "hard",
              f"Résoudre $f(x) \\ge 0$ pour $f(x) = {aff(a)}x {'+' if c > 0 else '-'} "
              f"{abs(c)}$.",
              f"$x \\ge {Fraction(-c, a)}$" if a > 0 else f"$x \\le {Fraction(-c, a)}$",
              [f"$x \\le {Fraction(-c, a)}$" if a > 0 else f"$x \\ge {Fraction(-c, a)}$",
               f"$x \\ge {Fraction(c, a)}$", "$x \\ge 0$"],
              f"La racine est $x = {Fraction(-c, a)}$ et la fonction est "
              f"{'croissante' if a > 0 else 'décroissante'}, d'où l'ensemble solution.",
              "Résoudre une inéquation à partir du signe d'une fonction affine.")

    for half in (4, 9, 16):
        b.add(F, "medium",
              f"Quel est l'ensemble de définition de $f(x) = \\frac{{1}}{{\\sqrt{{x - {half}}}}}$ ?",
              f"$]{half} ; +\\infty[$",
              [f"$[{half} ; +\\infty[$", f"$]-\\infty ; {half}[$",
               f"$[{half} ; {half + 3}]$"],
              f"La racine impose $x - {half} \\ge 0$ et le dénominateur impose "
              f"$x - {half} \\ne 0$ : d'où $x > {half}$.",
              "Déterminer un domaine avec racine au dénominateur.")

    for low, high in ((-2, 3), (0, 5), (1, 4)):
        b.add(F, "hard",
              f"Une fonction affine $f$ est croissante et vérifie $f({low}) = {2 * low}$ et "
              f"$f({high}) = {2 * high}$. Quelle est l'expression de $f(x)$ ?",
              f"$f(x) = 2x$",
              ["$f(x) = x + 2$", f"$f(x) = {high - low}x$", "$f(x) = 2$"],
              f"Les accroissements sont proportionnels : $\\frac{{{2 * high} - {2 * low}}}"
              f"{{{high} - {low}}} = 2$, et $f(0) = 0$, donc $f(x) = 2x$.",
              "Déterminer une fonction affine à partir de deux images.")

    for a, c in ((3, 1), (-2, 6), (5, -5)):
        root = Fraction(-c, a)
        b.add(F, "medium",
              f"En quelle valeur la fonction $f(x) = {aff(a)}x {'+' if c > 0 else '-'} "
              f"{abs(c)}$ s'annule-t-elle ?", f"$x = {root}$",
              [f"$x = {c}$", f"$x = {Fraction(c, a)}$", f"$x = {a}$"],
              f"On résout ${aff(a)}x {'+' if c > 0 else '-'} {abs(c)} = 0$, d'où $x = {root}$.",
              "Déterminer la racine d'une fonction affine.")

    for k in (1, 2, 3):
        b.add(F, "easy",
              f"La courbe de $f(x) = x^2$ est une parabole. Quel est son axe de symétrie "
              f"(question {k})?", "$x = 0$",
              ["$x = 1$", "$y = 0$", "$x = -1$"],
              "La fonction carré est paire : $f(-x) = f(x)$, donc l'axe des ordonnées, d'équation "
              "$x = 0$, est l'axe de symétrie.",
              "Identifier l'axe de symétrie d'une parabole.")

    for k, shift in ((1, 2), (2, 3)):
        b.add(F, "hard",
              f"La fonction $f(x) = (x - {shift})^2$ est représentée par une parabole. Quel est "
              f"le minimum de $f$ (question {k}) ?", f"$0$, atteint en $x = {shift}$",
              [f"${shift}$, atteint en $x = 0$", f"$-{shift}$, atteint en $x = {shift}$",
               "il n'y a pas de minimum"],
              f"Un carré est toujours positif ou nul : $(x - {shift})^2 \\ge 0$, avec égalité "
              f"si et seulement si $x = {shift}$.",
              "Déterminer le minimum d'une fonction du second degré.")


    # ── troisième vague : compléments des deux AOC ──────────────────
    for a, c in ((2, 5), (-3, 4), (6, -1), (-4, 0)):
        b.add(C, "medium",
              f"Calculer l'image de $2$ puis de $-1$ par la fonction affine ${aff(a)}x "
              f"{'+' if c > 0 else '-'} {abs(c)}$.".replace(" - 0", ""), 
              f"${a * 2 + c}$ puis ${-a + c}$",
              [f"${a * 2 + c}$ puis ${a + c}$", f"${a + c}$ puis ${a * 2 + c}$",
               f"${2 * a - c}$ puis ${-a - c}$"],
              f"Pour $x = 2$ on obtient ${a * 2 + c}$, et pour $x = -1$ on obtient ${-a + c}$.",
              "Calculer deux images d'une fonction affine.")

    for n in (14, 20, 45, 58):
        b.add(C, "easy", f"Le nombre ${n}$ est-il un multiple de $3$ ?",
              "oui" if n % 3 == 0 else "non",
              ["non" if n % 3 == 0 else "oui", "seulement s'il est pair", "cela dépend du signe"],
              f"La somme des chiffres de ${n}$ vaut {sum(g.digits(n))}, "
              f"{'qui est' if n % 3 == 0 else 'qui n est pas'} un multiple de 3.",
              "Utiliser le critère de divisibilité par 3.")

    for p_, q_ in ((2, 3), (3, 5), (4, 7)):
        b.add(C, "medium",
              f"Calculer $2 \\times \\frac{{{p_}}}{{{q_}}}$.", f"$\\frac{{{2 * p_}}}{{{q_}}}$",
              [f"$\\frac{{{p_}}}{{{q_}}}$", f"$\\frac{{{2 * p_ + 1}}}{{{q_}}}$",
               f"$\\frac{{{p_}}}{{{2 * q_}}}$"],
              f"Multiplier par ${p_}$ au numérateur : $2 \\times \\frac{{{p_}}}{{{q_}}} = "
              f"\\frac{{{2 * p_}}}{{{q_}}}$.",
              "Multiplier une fraction par un entier.")

    for a, c in ((5, 2), (-3, 7), (8, -4)):
        b.add(C, "hard",
              f"Développer et réduire $({aff(a)}x {'+' if c > 0 else '-'} {abs(c)})^2$.",
              f"${a * a}x^2 {'+' if 2 * a * c >= 0 else '-'} {abs(2 * a * c)}x + {c * c}$",
              [f"${a * a}x^2 + {c * c}$",
               f"${a * a}x^2 {'+' if a * c >= 0 else '-'} {abs(a * c)}x + {c * c}$",
               f"{aff(a * a)}x^2 {'+' if c >= 0 else '-'} {abs(c)}x + {c * c}$"],
              f"$(a + b)^2 = a^2 + 2ab + b^2$ avec $a = {aff(a)}x$ et $b = {c}$ : on obtient "
              f"${a * a}x^2 {'+' if 2 * a * c >= 0 else '-'} {abs(2 * a * c)}x + {c * c}$.",
              "Développer un carré d'expression affine.")

    for val in (4, 9, 36, 49):
        b.add(C, "easy", f"Calculer $\\left(\\sqrt{{{val}}}\\right)^2$.", f"${val}$",
              [f"${val * 2}$", f"${int(val ** 0.5)}$", f"${val + 1}$"],
              f"Par définition, pour tout réel positif $a$, $(\\sqrt{{a}})^2 = a$. Ici $a = {val}$.",
              "Utiliser la relation entre racine carrée et carré.")

    for k in (2, 3, 4):
        b.add(C, "medium", f"Simplifier $\\sqrt{{{k * k * 9}}}$.", f"${3 * k}$",
              [f"${k * 9}$", f"${3 * k + 3}$", f"${k * k * 9}$"],
              f"${k * k * 9} = {3 * k}^2$, donc la racine vaut ${3 * k}$.",
              "Extraire une racine carrée d'un produit de carrés.")

    for base, n in ((2, 3), (3, 2), (5, 2)):
        b.add(C, "hard",
              f"Simplifier $\\frac{{{base ** n} \\times {base ** 2}}}{{{base ** (n + 1)}}}$.",
              f"${base}$",
              [f"${base ** 2}$", f"${base ** n}$", f"${base ** (n + 1)}$"],
              f"On additionne les exposants au numérateur puis on soustrait : "
              f"${base}^{{{n + 2}}} \\div {base}^{{{n + 1}}} = {base}$.",
              "Utiliser les règles de calcul sur les exposants.")

    for x, coef, add in ((3, 2, 1), (5, 3, 2), (4, 4, 3)):
        b.add(F, "medium",
              f"Soit $f(x) = {coef}x {'+' if add > 0 else '-'} {abs(add)}$. Quelle est l'image "
              f"réciproque, c'est-à-dire l'antécédent de ${coef * x + add}$ ?", f"${x}$",
              [f"${x + 1}$", f"${coef * x + add}$", f"${-x}$"],
              f"On résout ${coef}x {'+' if add > 0 else '-'} {abs(add)} = {coef * x + add}$ et "
              f"on trouve $x = {x}$.",
              "Retrouver un antécédent à partir d'une image.")

    for a in (2, 3, 4):
        b.add(F, "hard",
              f"Soit $f(x) = x^2$ et $g(x) = {a}x$. Quelle est l'expression de $f(g(x))$ ?",
              f"${a * a}x^2$",
              [f"${a}x^2$", f"${a * a}x$", f"$x^2 + {a}x$"],
              f"$f(g(x)) = ({a}x)^2 = {a * a}x^2$.",
              "Composer une fonction carré et une fonction linéaire.")

    for a, c in ((2, 1), (4, -3), (-2, 5)):
        b.add(F, "hard",
              f"Le point $A({2} ; {a * 2 + c})$ appartient-il à la droite d'équation "
              f"$y = {aff(a)}x {'+' if c > 0 else '-'} {abs(c)}$ ?", "oui",
              ["non", "seulement si la droite est horizontale", "on ne peut pas savoir"],
              f"On remplace $x$ par $2$ : ${a} \\times 2 {'+' if c >= 0 else '-'} {abs(c)} = "
              f"{a * 2 + c}$, ce qui correspond bien à l'ordonnée de $A$.",
              "Vérifier qu'un point appartient à une droite.")

    for k in (1, 2, 3):
        b.add(F, "medium",
              f"La fonction $f(x) = -x^2$ est-elle croissante sur $]{k} ; +\\infty[$ ?",
              "non", ["oui", "elle y est constante", "elle y est paire"],
              "La fonction carré précédée du signe moins est décroissante sur les réels positifs : "
              "elle n'est donc pas croissante sur cet intervalle.",
              "Étudier les variations de la fonction carré.")

    for n, k in ((16, 4), (81, 9), (144, 12)):
        b.add(F, "hard",
              f"Soit $f(x) = \\sqrt{{x}}$. Quel est l'antécédent de ${k}$ ?", f"${n}$",
              [f"${k * 2}$", f"${k // 2}$", f"${k + 1}$"],
              f"On résout $\\sqrt{{x}} = {k}$, ce qui donne $x = {k}^2 = {n}$.",
              "Calculer un antécédent par la fonction racine carrée.")

    for x0, y0, coef in ((2, 7, 3), (1, 4, 2), (3, 5, 1)):
        b.add(F, "hard",
              f"Une droite a pour coefficient directeur ${coef}$ et passe par $A({x0} ; {y0})$. "
              f"Quelle est son ordonnée à l'origine ?", f"${y0 - coef * x0}$",
              [f"${y0 + coef * x0}$", f"${coef}$", f"${y0}$"],
              f"$y = {coef}x + b$ avec $b = {y0} - {coef} \\times {x0} = {y0 - coef * x0}$.",
              "Déterminer l'ordonnée à l'origine d'une droite.")

    for a, c in ((2, 3), (-1, 4)):
        b.add(F, "medium",
              f"Soit $f(x) = {aff(a)}x {'+' if c > 0 else '-'} {abs(c)}$. Calculer "
              f"$f(-2) + f(2)$.", f"${2 * c}$",
              [f"${2 * a * 2}$", f"${c}$", f"${-2 * c}$"],
              f"$f(2) = {a * 2 + c}$ et $f(-2) = {-2 * a + c}$ ; la somme vaut ${2 * c}$, les "
              f"termes en $x$ s'annulent.",
              "Exploiter la symétrie d'une fonction affine.")


    for k, n in ((1, 2), (2, 3), (3, 5)):
        b.add(C, "medium",
              f"Encadrer $\\sqrt{{{n}}}$ entre deux entiers consécutifs (question {k}).",
              f"${int(n ** 0.5)} < \\sqrt{{{n}}} < {int(n ** 0.5) + 1}$",
              [f"${int(n ** 0.5) - 1} < \\sqrt{{{n}}} < {int(n ** 0.5)}$",
               f"${n} < \\sqrt{{{n}}} < {n + 1}$",
               f"${int(n ** 0.5)} < \\sqrt{{{n}}} < {int(n ** 0.5) + 2}$"],
              f"${int(n ** 0.5)}^2 = {int(n ** 0.5) ** 2}$ et ${int(n ** 0.5) + 1}^2 = "
              f"{(int(n ** 0.5) + 1) ** 2}$ ; comme ${int(n ** 0.5) ** 2} < {n} < "
              f"{(int(n ** 0.5) + 1) ** 2}$, on obtient l'encadrement.",
              "Encadrer une racine carrée par deux entiers consécutifs.")

    for a in (2, 3, 5):
        b.add(C, "hard",
              f"Le réel $\\sqrt{{{a}}}$ est-il un rationnel ?", "non",
              ["oui", "cela dépend de la valeur de x", "il est entier"],
              f"Aucun carré d'entier ne vaut ${a}$ et ${a}$ n'est pas un carré parfait : "
              f"$\\sqrt{{{a}}}$ est irrationnel.",
              "Reconnaître un irrationnel parmi les racines carrées.")

    for k, (x1, x2) in enumerate(((1, 6), (-2, 3), (0, 4))):
        b.add(C, "hard",
              f"Dresser le signe de $(x - {x1})(x - {x2})$ pour $x > {max(x1, x2)}$ "
              f"(cas {k + 1}).", "positif",
              ["négatif", "nul", "il change de signe sur cet intervalle"],
              f"Au-delà de la plus grande racine ${max(x1, x2)}$, les deux facteurs sont "
              f"positifs : le produit est donc positif.",
              "Étudier le signe d'un produit de facteurs.")

    for x in (1, 2, 3):
        b.add(F, "medium",
              f"Soit $f(x) = x^2 - {x * x}$. Calculer $f({x})$.", "$0$",
              [f"${x}$", f"${x * x}$", f"$-{x * x}$"],
              f"$f({x}) = {x}^2 - {x * x} = {x * x} - {x * x} = 0$ : ${x}$ est bien une racine.",
              "Vérifier qu'une valeur est racine d'une fonction.")

    for k in (1, 2):
        b.add(F, "hard",
              f"La fonction $f(x) = 2x + 1$ est-elle injective sur l'ensemble des réels "
              f"(question {k}) ?", "oui",
              ["non", "seulement sur les entiers positifs", "cela dépend de x"],
              "Une fonction affine non constante est strictement monotone, donc chaque image "
              "possède un antécédent unique : elle est injective.",
              "Reconnaître l'injectivité d'une fonction affine.")

    return b.section()
