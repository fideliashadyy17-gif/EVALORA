"""Grade 12 · Banque de questions en français (200 items).

AOC approuvés (soumission Evalora, 2026-12) :
    1. Droites et plans de l'espace
    2. Vecteurs de l'espace
    3. Équations et inéquations du second degré
"""
from __future__ import annotations

from fractions import Fraction
from itertools import permutations
from math import gcd, isqrt
from typing import Dict, List, Sequence, Tuple

import gen_common as g

D = "Droites et plans de l'espace"
V = "Vecteurs de l'espace"
S = "Équations et inéquations du second degré"


# ── petites aides vectorielles ───────────────────────────────────────
def fmt_num(x: Fraction | int) -> str:
    if isinstance(x, Fraction):
        if x.denominator == 1:
            return str(x.numerator)
        return f"\\frac{{{x.numerator}}}{{{x.denominator}}}"
    return str(x)


def vec(xs: Sequence) -> str:
    """(1 ; -2 ; 3) with proper minus signs."""
    return "(" + " \\; ; \\; ".join(fmt_num(Fraction(x)).replace("-", "-") for x in xs) + ")"


def cross(u: Sequence[int], v: Sequence[int]) -> Tuple[int, int, int]:
    return (u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0])


def dot(u: Sequence[int], v: Sequence[int]) -> int:
    return sum(a * b for a, b in zip(u, v))


def norm_sq(u: Sequence[int]) -> int:
    return sum(a * a for a in u)


def nice_vecs(n: int) -> List[Tuple[int, int, int]]:
    """Small vectors, no zero vector, distinct and not proportional."""
    out: List[Tuple[int, int, int]] = []
    for u in permutations([1, 2, 3, -1, 0, 0], 3):
        pass
    candidates = [(a, b, c) for a in (-2, -1, 0, 1, 2)
                  for b in (-2, -1, 0, 1, 2) for c in (-2, -1, 0, 1, 2)
                  if (a, b, c) != (0, 0, 0)]
    for u in candidates:
        if all(cross(u, w) != (0, 0, 0) for w in out) and len(out) < n:
            out.append(u)
    return out


def build() -> Dict:
    b = g.Bank("G12-FR", "Grade 12", "Grade 12", "fr", [D, V, S], seed=1201)

    # ══ vecteurs de l'espace ═══════════════════════════════════════════
    for u, v in (((2, -1, 3), (1, 4, -2)), ((-3, 2, 0), (1, 1, 5)),
                 ((4, 0, -1), (0, 2, 3)), ((1, 2, 3), (-1, 0, 1))):
        s = tuple(a + c for a, c in zip(u, v))
        b.add(V, "easy", f"Soient $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$. Calculer "
              f"$\\bar{{u}} + \\bar{{v}}$.", f"${vec(s)}$",
              [f"${vec(tuple(a - c for a, c in zip(u, v)))}$",
               f"${vec(tuple(a - 2 * c for a, c in zip(u, v)))}$",
               f"${vec(tuple(2 * a + c for a, c in zip(u, v)))}$"],
              f"On ajoute coordonnée par coordonnée : "
              f"${u[0]} + {v[0]} = {s[0]}$, ${u[1]} + {v[1]} = {s[1]}$, "
              f"${u[2]} + {v[2]} = {s[2]}$.",
              "Additionner deux vecteurs de l'espace.")

    for u, k in (((2, -1, 3), 3), ((-1, 4, 2), 2), ((3, 0, -2), -2), ((1, 1, -4), 5)):
        p = tuple(k * a for a in u)
        b.add(V, "easy", f"Soit $\\bar{{u}}{vec(u)}$. Calculer ${k}\\bar{{u}}$.",
              f"${vec(p)}$",
              [f"${vec(tuple(k * a + 1 for a in u))}$",
               f"${vec(tuple(-k * a for a in u))}$",
               f"${vec(tuple(a // k if k else 0 for a in u))}$"],
              f"On multiplie chaque coordonnée par ${k}$.",
              "Multiplier un vecteur par un réel.")

    for u, v in (((1, 2, -1), (3, -1, 2)), ((2, 0, 1), (-1, 4, 3)),
                 ((3, -2, 1), (1, 1, -1)), ((0, 2, 3), (4, -1, 2))):
        dp = dot(u, v)
        b.add(V, "medium", f"Calculer le produit scalaire $\\bar{{u}} \\cdot \\bar{{v}}$ avec "
              f"$\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$.", f"${dp}$",
              [f"${dp + 2}$", f"${-dp}$", f"${norm_sq(u)}$"],
              f"$\\bar{{u}} \\cdot \\bar{{v}} = {u[0]}\\times({v[0]}) + {u[1]}\\times({v[1]}) + "
              f"{u[2]}\\times({v[2]}) = {dp}$.",
              "Calculer un produit scalaire dans l'espace.")

    for u in ((1, 2, 2), (2, -3, 6), (3, 0, 4), (1, 1, 1), (2, 4, 4)):
        ns = norm_sq(u)
        n = isqrt(ns)
        b.add(V, "medium", f"Calculer la norme de $\\bar{{u}}{vec(u)}$.",
              f"${n}$" if n * n == ns else f"$\\sqrt{{{ns}}}$",
              [f"${ns}$", f"$\\sqrt{{{max(ns - 1, 1)}}}$", f"${n + 1}$"],
              f"On calcule ${u[0]}^2 + {u[1]}^2 + {u[2]}^2 = {ns}$, donc la norme vaut "
              f"$\\sqrt{{{ns}}}"
              + (f" = {n}$." if n * n == ns else "$."),
              "Calculer la norme d'un vecteur de l'espace.")

    for u, v in (((2, 1, 0), (1, 2, 0)), ((1, 0, 2), (2, 0, 4)),
                 ((3, 1, 1), (1, 3, 1))):
        b.add(V, "hard",
              f"Les vecteurs $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$ sont-ils colinéaires ?",
              "oui" if cross(u, v) == (0, 0, 0) else "non",
              ["non" if cross(u, v) == (0, 0, 0) else "oui", "seulement si leur norme est égale",
               "cela dépend du repère"],
              ("On vérifie que les coordonnées sont proportionnelles : "
               f"$\\bar{{v}} = 2\\bar{{u}}$." if cross(u, v) == (0, 0, 0) else
               f"Le produit vectoriel $\\bar{{u}} \\times \\bar{{v}} = {vec(cross(u, v))}$ n'est "
               f"pas nul, donc les vecteurs ne sont pas colinéaires."),
              "Reconnaître des vecteurs colinéaires.")

    for u, v in (((2, 1, 0), (0, 1, 3)), ((1, -1, 2), (3, 1, -1)),
                 ((4, 0, 1), (1, 2, 0))):
        w = cross(u, v)
        b.add(V, "hard",
              f"Donner un vecteur normal au plan dirigé par $\\bar{{u}}{vec(u)}$ et "
              f"$\\bar{{v}}{vec(v)}$.", f"${vec(w)}$",
              [f"${vec(tuple(a + c for a, c in zip(u, v)))}$",
               f"${vec(tuple(a * c + 1 for a, c in zip(u, v)))}$",
               f"${vec(tuple(a - c - 1 for a, c in zip(u, v)))}$"],
              f"Le vecteur $\\bar{{u}} \\times \\bar{{v}}$ est orthogonal aux deux vecteurs "
              f"directeurs, donc normal au plan : on obtient ${vec(w)}$.",
              "Déterminer un vecteur normal à un plan à partir de deux vecteurs directeurs.")

    for u, v in (((1, 2, 0), (0, 3, 1)), ((2, -1, 1), (1, 1, 0))):
        b.add(V, "hard",
              f"Le point $M{vec(u)}$ et le point $N{vec(v)}$ sont donnés dans un repère. "
              f"Quelles sont les coordonnées du vecteur $\\bar{{MN}}$ ?",
              f"${vec(tuple(c - a for a, c in zip(u, v)))}$",
              [f"${vec(tuple(a + c for a, c in zip(u, v)))}$",
               f"${vec(tuple(a for a in v))}$".replace(vec(v), "(0 \; ; \; 0 \; ; \; 0)"),
               f"${vec(tuple(2 * c for c in v))}$"],
              f"$\\bar{{MN}}$ a pour coordonnées « arrivée moins départ » : "
              f"${vec(tuple(c - a for a, c in zip(u, v)))}$.",
              "Calculer les coordonnées d'un vecteur défini par deux points.")

    for a, c in ((2, 4), (3, 6), (-2, 5)):
        b.add(V, "medium",
              f"Soit $\\bar{{u}}{vec((1, a, c))}$ et $\\bar{{v}}{vec((2, 2 * a, 2 * c))}$. "
              f"Que peut-on dire de ces deux vecteurs ?", "ils sont colinéaires",
              ["ils sont orthogonaux", "ils sont égaux", "ils n'ont aucun rapport"],
              f"$\\bar{{v}} = 2\\bar{{u}}$, donc les deux vecteurs sont colinéaires.",
              "Utiliser la proportionnalité des coordonnées.")

    for u in ((1, 1, 0), (2, 0, 1), (0, 1, 1)):
        b.add(V, "easy",
              f"Quel est le vecteur opposé de $\\bar{{u}}{vec(u)}$ ?",
              f"${vec(tuple(-a for a in u))}$",
              [f"${vec(tuple(a + 1 for a in u))}$", f"${vec(tuple(2 * a for a in u))}$",
               f"${vec(tuple(a - 1 for a in u))}$"],
              "L'opposé a les coordonnées changées de signe.",
              "Déterminer le vecteur opposé.")

    for k, (x1, y1, z1, x2, y2, z2) in enumerate(((1, 2, 3, 4, 6, 5), (0, 1, 2, 3, 5, 6))):
        dx, dy, dz = x2 - x1, y2 - y1, z2 - z1
        d = (dx * dx + dy * dy + dz * dz) ** 0.5
        b.add(V, "hard",
              f"Calculer la distance $AB$ avec $A{vec((x1, y1, z1))}$ et $B{vec((x2, y2, z2))}$ "
              f"(question {k + 1}).",
              f"${round(d, 2)}$",
              [f"${round(d + 1, 2)}$", f"${abs(dx) + abs(dy) + abs(dz)}$",
               f"${round(d * 2, 2)}$"],
              f"$AB = \\sqrt{{({dx})^2 + ({dy})^2 + ({dz})^2}} = \\sqrt{{{dx * dx + dy * dy + dz * dz}}} "
              f"\\approx {round(d, 2)}$.",
              "Calculer une distance entre deux points de l'espace.")

    # ══ droites et plans de l'espace ═══════════════════════════════════
    for a, c, d in ((1, -2, 3), (2, 1, -1), (-1, 3, 2), (3, 0, 1)):
        n = (a, c, d)
        b.add(D, "easy",
              f"Le plan d'équation ${a}x {'+' if c >= 0 else '-'} {abs(c)}y "
              f"{'+' if d >= 0 else '-'} {abs(d)}z = 5$ a pour vecteur normal :",
              f"${vec(n)}$",
              [f"${vec((c, a, d))}$", f"${vec((a, c + 1, d))}$",
               f"${vec(tuple(-t for t in n))}$".replace("(-", "(−")],
              f"Les coefficients de $x$, $y$ et $z$ donnent directement un vecteur normal : "
              f"${vec(n)}$.",
              "Lire un vecteur normal sur l'équation cartésienne d'un plan.")

    for a, c, d, k in ((2, -1, 1, 4), (1, 2, -2, 3), (-1, 1, 3, 0)):
        b.add(D, "medium",
              f"Le point $A{vec((1, 1, k - a - c - d))}$ appartient-il au plan "
              f"${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = {k}$ ?",
              "oui",
              ["non", "seulement si le plan passe par l'origine", "il faut connaître le repère"],
              f"On remplace : ${a}\\times 1 {'+' if c >= 0 else '-'} {abs(c)}\\times 1 "
              f"{'+' if d >= 0 else '-'} {abs(d)}\\times {k - a - c - d} = {k}$, l'égalité est "
              f"vérifiée.",
              "Vérifier qu'un point appartient à un plan.")

    for x0, y0, z0, a, c, d in ((1, 2, 3, 1, 1, 1), (2, 0, 1, 3, -1, 2), (0, 1, 0, 2, 2, -3)):
        rhs = a * x0 + c * y0 + d * z0
        b.add(D, "hard",
              f"Quelle est l'équation cartésienne du plan passant par $A{vec((x0, y0, z0))}$ et "
              f"de vecteur normal ${vec((a, c, d))}$ ?",
              f"${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = {rhs}$",
              [f"${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = 0$",
               f"${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = {rhs + 1}$",
               f"{a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = {rhs}$"],
              f"Un plan de vecteur normal ${vec((a, c, d))}$ a une équation de la forme "
              f"${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = k$ ; "
              f"en remplaçant par $A$ on trouve $k = {rhs}$.",
              "Déterminer l'équation cartésienne d'un plan.")

    for u, v in (((1, 0, 0), (0, 1, 0)), ((1, 1, 0), (0, 0, 1)), ((2, 0, 1), (0, 1, 1))):
        w = cross(u, v)
        b.add(D, "hard",
              f"Le plan passant par $O$ et dirigé par $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$ "
              f"a pour équation :",
              f"${w[0]}x {'+' if w[1] >= 0 else '-'} {abs(w[1])}y {'+' if w[2] >= 0 else '-'} "
              f"{abs(w[2])}z = 0$",
              [f"${u[0]}x {'+' if u[1] >= 0 else '-'} {abs(u[1])}y {'+' if u[2] >= 0 else '-'} "
               f"{abs(u[2])}z = 0$",
               f"${v[0]}x {'+' if v[1] >= 0 else '-'} {abs(v[1])}y {'+' if v[2] >= 0 else '-'} "
               f"{abs(v[2])}z = 0$",
               f"${w[0]}x {'+' if w[1] >= 0 else '-'} {abs(w[1])}y {'+' if w[2] >= 0 else '-'} "
               f"{abs(w[2])}z = 1$"],
              f"Un vecteur normal est $\\bar{{u}} \\times \\bar{{v}} = {vec(w)}$ ; le plan passe "
              f"par l'origine, donc le second membre est nul.",
              "Trouver l'équation d'un plan défini par un point et deux vecteurs.")

    for idx, (p1, p2) in enumerate((((1, 1, 1), (4, 1, 1)),
                                    ((2, 3, 0), (2, 7, 0)),
                                    ((0, 0, 2), (3, 3, 2)),
                                    ((-1, 2, 1), (1, 5, 3)))):
        d = tuple(c - a for a, c in zip(p1, p2))
        b.add(D, "medium",
              f"La droite $(AB)$ passe par $A{vec(p1)}$ et $B{vec(p2)}$ (cas {idx + 1}). Quel "
              f"vecteur dirige cette droite ?", f"${vec(d)}$",
              [f"${vec(tuple(a + c for a, c in zip(p1, p2)))}$",
               f"${vec(tuple(a - c - 1 for a, c in zip(p2, p1)))}$",
               f"${vec(tuple(2 * (c - a) + 1 for a, c in zip(p1, p2)))}$"],
              f"Le vecteur $\\bar{{AB}}$ a pour coordonnées « arrivée moins départ » : "
              f"${vec(d)}$, et il dirige la droite $(AB)$.",
              "Déterminer un vecteur directeur à partir de deux points.")

    for a1, c1, d1, a2, c2, d2 in ((1, 2, 0, 2, 4, 0), (1, 0, 1, 0, 1, 1),
                                   (3, 1, 2, 1, 2, 3)):
        w = cross((a1, c1, d1), (a2, c2, d2))
        b.add(D, "hard",
              f"Deux plans ont pour vecteurs normaux ${vec((a1, c1, d1))}$ et "
              f"${vec((a2, c2, d2))}$. Quelle est la direction de leur droite d'intersection ?",
              f"${vec(w)}$" if w != (0, 0, 0) else "aucune : les plans sont parallèles",
              [f"${vec((a1 + a2, c1 + c2, d1 + d2))}$",
               f"${vec((a1 * a2, c1 * c2, d1 * d2))}$",
               f"${vec((a1 - a2, c1 - c2, d1 - d2))}$"],
              (f"La droite d'intersection est orthogonale aux deux vecteurs normaux, donc "
               f"dirigée par leur produit vectoriel ${vec(w)}$." if w != (0, 0, 0) else
               f"Les vecteurs normaux sont colinéaires : les plans sont parallèles, ils n'ont "
               f"pas de droite d'intersection unique."),
              "Déterminer la direction de l'intersection de deux plans.")

    for a, c, d in ((1, 1, 1), (2, -1, 1), (1, 0, 2)):
        b.add(D, "medium",
              f"Le plan d'équation ${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} "
              f"{abs(d)}z = {a + c + d}$ passe-t-il par le point $I(1 ; 1 ; 1)$ ?", "oui",
              ["non", "seulement si $z = 0$", "on ne peut pas savoir sans repère"],
              f"En $I$ : ${a} + {c} + {d} = {a + c + d}$, donc l'égalité est vérifiée.",
              "Tester l'appartenance d'un point à un plan.")

    for k, (a, c, d) in enumerate(((2, 1, 0), (1, -1, 2), (0, 3, 1))):
        b.add(D, "hard",
              f"Les plans ${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} "
              f"{abs(d)}z = 1$ et ${2 * a}x {'+' if c >= 0 else '-'} {abs(2 * c)}y "
              f"{'+' if d >= 0 else '-'} {abs(2 * d)}z = 4$ sont : (cas {k + 1})",
              "strictement parallèles",
              ["sécants selon une droite", "confondus", "orthogonaux"],
              "Les vecteurs normaux sont colinéaires (l'un est le double de l'autre) mais les "
              "seconds membres ne sont pas proportionnels : les plans sont strictement parallèles.",
              "Étudier la position relative de deux plans.")

    for idx in range(4):
        b.add(D, "easy",
              f"Quelle est la position relative de deux droites de l'espace non coplanaires "
              f"(question {idx + 1}) ?", "elles ne sont ni sécantes ni parallèles",
              ["elles sont sécantes", "elles sont parallèles", "elles sont confondues"],
              "Deux droites non coplanaires ne peuvent se couper, sinon elles définiraient un "
              "plan : elles sont dites gauches.",
              "Reconnaître des droites non coplanaires.")

    # ══ second degré ══════════════════════════════════════════════════
    for a, c, k in ((1, -5, 6), (1, -7, 12), (2, -5, 2), (1, 3, -4), (3, -2, -1),
                    (1, -9, 20), (2, 3, 1)):
        # a x^2 + c x + k = 0
        disc = c * c - 4 * a * k
        roots = None
        if disc > 0:
            sq = isqrt(disc)
            roots = sorted([Fraction(-c - sq, 2 * a), Fraction(-c + sq, 2 * a)])
        elif disc == 0:
            roots = [Fraction(-c, 2 * a)]
        correct = ("pas de solution réelle" if roots is None else
                   ", ".join(f"x = {fmt_num(r)}" for r in roots))
        b.add(S, "medium",
              f"Résoudre ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x {'+' if k >= 0 else '-'} "
              f"{abs(k)} = 0$.", correct,
              ["pas de solution réelle" if roots else "x = 0",
               ", ".join(f"x = {fmt_num(-r)}" for r in (roots or [Fraction(1)]))[:60],
               ", ".join(f"x = {fmt_num(r)}" for r in ((roots or [Fraction(1)])[:1])) + " (racine unique)"],
              f"Le discriminant vaut $\\Delta = {c}^2 - 4 \\times {a} \\times ({k}) = {disc}$"
              + (f" ; ses racines sont {correct}." if roots else
                 " ; il est strictement négatif, donc il n'y a pas de racine réelle."),
              "Résoudre une équation du second degré à l'aide du discriminant.")

    for a, c, k in ((1, 2, 1), (1, -6, 9), (4, 4, 1), (9, -12, 4)):
        root = Fraction(-c, 2 * a)
        b.add(S, "medium",
              f"Quel est le discriminant de ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x "
              f"{'+' if k >= 0 else '-'} {abs(k)} = 0$, et combien de solutions réelles "
              f"l'équation a-t-elle ?", f"$\\Delta = 0$, une solution double $x = {fmt_num(root)}$",
              [f"$\\Delta = {c * c + 4 * a * k}$, deux solutions",
               f"$\\Delta = {c * c - 2 * a * k}$, aucune solution", "$\\Delta = 0$, aucune solution"],
              f"$\\Delta = {c}^2 - 4 \\times {a} \\times {k} = 0$ : l'équation admet la racine "
              f"double $x = {-c} \\div {2 * a} = {fmt_num(root)}$.",
              "Interpréter un discriminant nul.")

    for a, c, k in ((1, 1, 1), (2, 1, 3), (1, -2, 5), (3, 1, 2)):
        disc = c * c - 4 * a * k
        b.add(S, "medium",
              f"L'équation ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x {'+' if k >= 0 else '-'}"
              f" {abs(k)} = 0$ a-t-elle des solutions réelles ?",
              "non" if disc < 0 else "oui",
              ["oui" if disc < 0 else "non", "une infinité", "autant que l'on veut"],
              f"$\\Delta = {c}^2 - 4 \\times {a} \\times {k} = {disc}$, qui est "
              f"{'négatif : aucune solution' if disc < 0 else 'positif ou nul : il y a des solutions'}.",
              "Décider de l'existence de racines réelles.")

    for x1, x2 in ((3, 5), (-2, 7), (1, 1), (-4, -1)):
        s_, p_ = x1 + x2, x1 * x2
        b.add(S, "hard",
              f"Deux nombres ont pour somme ${s_}$ et pour produit ${p_}$. Quels sont-ils ?",
              f"${x1}$ et ${x2}$" if x1 != x2 else f"${x1}$ (double)",
              [f"${-x1}$ et ${-x2}$", f"${x1 + 1}$ et ${x2 - 1}$",
               f"${p_}$ et ${s_}$"],
              f"Ils sont les racines de $x^2 - {s_}x {'+' if p_ >= 0 else '-'} {abs(p_)} = 0$, "
              f"dont le discriminant vaut ${(x1 - x2) ** 2}$.",
              "Retrouver deux nombres à partir de leur somme et de leur produit.")

    for a, c, k in ((1, -4, 3), (1, -1, -6), (2, -3, 1), (-1, 2, 3)):
        disc = c * c - 4 * a * k
        sq = isqrt(disc) if disc > 0 else 0
        if disc <= 0:
            continue
        r1, r2 = sorted([Fraction(-c - sq, 2 * a), Fraction(-c + sq, 2 * a)])
        # sign of a x^2 + c x + k : positive outside the roots when a > 0
        if a > 0:
            answer = f"$x \\in ]-\\infty ; {fmt_num(r1)}[ \\cup ]{fmt_num(r2)} ; +\\infty[$"
            wrongs = [f"$x \\in ]{fmt_num(r1)} ; {fmt_num(r2)}[$",
                      f"$x \\in [{fmt_num(r1)} ; {fmt_num(r2)}]$",
                      "$x \\in \\mathbb{R}$".replace("\\mathbb{R}", "l'ensemble des réels")]
        else:
            answer = f"$x \\in ]{fmt_num(r1)} ; {fmt_num(r2)}[$"
            wrongs = [f"$x \\in ]-\\infty ; {fmt_num(r1)}[ \\cup ]{fmt_num(r2)} ; +\\infty[$",
                      f"$x \\in [{fmt_num(r1)} ; {fmt_num(r2)}]$", "aucune solution"]
        b.add(S, "hard",
              f"Résoudre l'inéquation ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x "
              f"{'+' if k >= 0 else '-'} {abs(k)} > 0$." if a > 0 else
              f"Résoudre l'inéquation ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x "
              f"{'+' if k >= 0 else '-'} {abs(k)} > 0$.",
              answer, wrongs,
              f"$\\Delta = {disc} > 0$ : les racines sont {fmt_num(r1)} et {fmt_num(r2)}. Le "
              f"coefficient dominant vaut {a} : le trinôme est donc du signe de ce coefficient "
              f"à l'extérieur des racines.",
              "Résoudre une inéquation du second degré.")

    for a, c, k in ((1, -2, 3), (1, 1, 1), (2, -1, 4)):
        disc = c * c - 4 * a * k
        b.add(S, "hard",
              f"Résoudre ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x {'+' if k >= 0 else '-'} "
              f"{abs(k)} > 0$.",
              "l'ensemble des réels" if disc < 0 and a > 0 else "aucune solution",
              ["aucune solution" if disc < 0 and a > 0 else "l'ensemble des réels",
               "$x = 0$", "deux solutions distinctes"],
              f"$\\Delta = {disc} < 0$ : le trinôme garde le signe de $a = {a}$ partout, "
              f"il est donc toujours " + ("strictement positif." if a > 0 else "strictement négatif."),
              "Utiliser le signe d'un trinôme sans racine réelle.")

    for a, c, k, s_ in ((1, -5, 6, 5), (2, -7, 3, 3.5), (1, 3, 2, -3)):
        b.add(S, "hard",
              f"Dans l'équation ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x {'+' if k >= 0 else '-'} "
              f"{abs(k)} = 0$, quelle est la somme des racines (lorsqu'elles existent) ?",
              f"${s_}$",
              [f"${k / a}$", f"${-s_}$", f"${c}$"],
              f"La somme des racines vaut $-b/a = {-c} \\div {a} = {s_}$.",
              "Utiliser la relation somme des racines = −b/a.")


    # ══ deuxième vague : mêmes trois AOC ══════════════════════════════
    for u, v, k in (((1, 2, 3), (2, 4, 6), 2), ((3, -1, 2), (-6, 2, -4), -2),
                    ((0, 2, 1), (0, 4, 2), 2)):
        b.add(V, "easy",
              f"Quel réel $k$ rend les vecteurs $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$ "
              f"colinéaires avec $\\bar{{v}} = k\\bar{{u}}$ ?", f"${k}$",
              [f"${-k}$", f"${k + 1}$", f"$1$"],
              f"Chaque coordonnée de $\\bar{{v}}$ est ${k}$ fois la coordonnée correspondante de "
              f"$\\bar{{u}}$.",
              "Déterminer le coefficient de colinéarité.")

    for u in ((1, 2, 2), (3, 0, 4), (2, 3, 6)):
        b.add(V, "medium",
              f"Quel est le vecteur unitaire de même sens que $\\bar{{u}}{vec(u)}$ ?",
              f"$\\frac{{1}}{{{isqrt(norm_sq(u))}}}{vec(u)}$",
              [f"$\\frac{{1}}{{{norm_sq(u)}}}{vec(u)}$",
               f"$\\frac{{1}}{{{isqrt(norm_sq(u)) + 1}}}{vec(u)}$",
               f"${vec(tuple(-a for a in u))}$"],
              f"On divise par la norme $\\sqrt{{{norm_sq(u)}}}$ : le vecteur obtenu a pour norme "
              f"$1$ et garde le même sens.",
              "Calculer un vecteur unitaire.")

    for idx, (u, v) in enumerate((((1, 2, 0), (2, 1, 0)),
                                  ((1, 1, 1), (1, -2, 1)),
                                  ((3, 0, 1), (1, 1, 0)))):
        dp = dot(u, v)
        prod = norm_sq(u) * norm_sq(v)
        sq = isqrt(prod)
        cos_s = fmt_num(Fraction(dp, sq)) if sq * sq == prod else \
            f"\\frac{{{dp}}}{{\\sqrt{{{prod}}}}}"
        b.add(V, "hard",
              f"Cas {idx + 1} : avec $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$, quel est "
              f"le cosinus de l'angle entre ces deux vecteurs ?",
              f"${cos_s}$",
              [f"${dp}$", f"${isqrt(prod)}$", f"${prod}$"],
              f"Le produit scalaire vaut ${dp}$ et le produit des normes vaut "
              f"$\\sqrt{{{prod}}}$ : le cosinus est donc ${cos_s}$.",
              "Calculer le cosinus d'un angle entre deux vecteurs.")

    for p1, p2 in (((1, 2, 3), (2, 4, 6)), ((0, 1, 1), (3, 1, 4))):
        b.add(V, "easy",
              f"Les points $A{vec(p1)}$, $B{vec(p2)}$ et $C{vec(tuple(3 * c for c in p2))}$ "
              f"sont-ils alignés ?",
              "non" if cross(tuple(c - a for a, c in zip(p1, p2)),
                             tuple(3 * c - a for a, c in zip(p1, p2))) != (0, 0, 0) else "oui",
              ["oui" if cross(tuple(c - a for a, c in zip(p1, p2)),
                              tuple(3 * c - a for a, c in zip(p1, p2))) != (0, 0, 0) else "non",
               "seulement si le repère est orthonormé", "cela dépend de l'origine"],
              "On compare les vecteurs $\\bar{AB}$ et $\\bar{AC}$ : s'ils ne sont pas "
              "colinéaires, les trois points ne sont pas alignés.",
              "Tester l'alignement de trois points de l'espace.")

    for a, c, d, x0, y0, z0 in ((1, 1, 1, 2, 1, 1), (2, -1, 1, 1, 1, 2), (1, 0, 3, 0, 4, 1)):
        k = a * x0 + c * y0 + d * z0
        b.add(D, "medium",
              f"Quel est le coefficient manquant ? Le plan ${a}x {'+' if c >= 0 else '-'} {abs(c)}y "
              f"{'+' if d >= 0 else '-'} {abs(d)}z = k$ contient $M{vec((x0, y0, z0))}$.",
              f"$k = {k}$", [f"$k = {k + 2}$", f"$k = 0$", f"$k = {a + c + d}$"],
              f"En remplaçant $x$, $y$, $z$ par les coordonnées de $M$ on obtient "
              f"$k = {a}\\times {x0} {'+' if c >= 0 else '-'} {abs(c)}\\times {y0} "
              f"{'+' if d >= 0 else '-'} {abs(d)}\\times {z0} = {k}$.",
              "Déterminer le second membre de l'équation d'un plan.")

    for idx in range(4):
        b.add(D, "medium",
              f"Une droite de l'espace est l'intersection de deux plans sécants (question "
              f"{idx + 1}). Combien de points contient-elle ?", "une infinité",
              ["exactement un", "exactement deux", "aucun"],
              "L'intersection de deux plans sécants est une droite, qui contient une infinité de "
              "points.",
              "Connaître la nature de l'intersection de deux plans.")

    for a, c, d in ((1, 2, 2), (2, -1, 2), (3, 1, 1)):
        b.add(D, "hard",
              f"Quelle est la distance du point $O(0 ; 0 ; 0)$ au plan "
              f"${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = "
              f"{a * a + c * c + d * d}$ ?", f"${isqrt(a * a + c * c + d * d)}$",
              [f"${a * a + c * c + d * d}$", f"${isqrt(a * a + c * c + d * d) + 1}$",
               f"${a + c + d}$"],
              f"La distance de l'origine au plan $ax + by + cz = k$ vaut "
              f"$|k| \\div \\sqrt{{a^2 + b^2 + c^2}} = {a * a + c * c + d * d} \\div "
              f"{isqrt(a * a + c * c + d * d)} = {isqrt(a * a + c * c + d * d)}$.",
              "Calculer la distance d'un point à un plan.")

    for a, c, k in ((1, -3, 2), (2, -7, 6), (1, 1, -6), (3, -4, 1), (2, -2, -3),
                    (1, -8, 15), (4, 4, 1), (5, -6, 1), (1, 0, -9), (2, 1, -6),
                    (1, 5, 6), (3, -2, -5)):
        disc = c * c - 4 * a * k
        sq = isqrt(disc) if disc > 0 else 0
        roots = []
        if disc > 0 and sq * sq == disc:
            roots = sorted([Fraction(-c - sq, 2 * a), Fraction(-c + sq, 2 * a)])
        elif disc == 0:
            roots = [Fraction(-c, 2 * a)]
        if roots:
            correct = " ou ".join(f"x = {fmt_num(r)}" for r in roots) if len(roots) > 1 else \
                f"x = {fmt_num(roots[0])} (racine double)"
            wrongs = [", ".join(f"x = {fmt_num(-r)}" for r in roots),
                      f"x = {-c}", "pas de solution réelle"]
        else:
            correct = "pas de solution réelle"
            wrongs = [f"x = {fmt_num(Fraction(-c, 2 * a))}",
                      f"x = {fmt_num(Fraction(-c, a))}", "une infinité de solutions"]
        b.add(S, "hard",
              f"Déterminer les solutions réelles de ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x "
              f"{'+' if k >= 0 else '-'} {abs(k)} = 0$.", correct, wrongs,
              f"$\\Delta = {c}^2 - 4\\times{a}\\times({k}) = {disc}$ ; "
              + (f"les racines valent {correct}." if roots else
                 "comme il est négatif, l'équation n'a pas de solution réelle."),
              "Résoudre complètement une équation du second degré.")

    for x1, x2 in ((2, 6), (-3, 5), (1, 4)):
        b.add(S, "medium",
              f"La parabole d'équation $y = (x - {x1})(x - {x2})$ coupe l'axe des abscisses en "
              f"deux points. Quelles sont leurs abscisses ?", f"${x1}$ et ${x2}$",
              [f"${-x1}$ et ${-x2}$", f"${x1 + x2}$ et ${x1 * x2}$", "aucune : elle ne coupe pas l'axe"],
              f"Un produit de facteurs est nul si l'un des facteurs est nul : $x = {x1}$ ou "
              f"$x = {x2}$.",
              "Lire les racines sur la forme factorisée.",
              g.geom("parabola", {"f": (lambda x1c, x2c: (lambda t: (t - x1c) * (t - x2c)))(x1, x2),
                                  "span": (min(x1, x2) - 1, max(x1, x2) + 1),
                                  "points": [{"x": x1, "y": 0, "label": f"{x1}"},
                                             {"x": x2, "y": 0, "label": f"{x2}"}],
                                  "size": (420, 290)}))

    for a, c, k in ((1, -4, 3), (2, -3, 1), (1, 2, -3)):
        disc = c * c - 4 * a * k
        sq = isqrt(disc) if disc > 0 else 0
        if disc <= 0 or sq * sq != disc:
            continue
        r1, r2 = sorted([Fraction(-c - sq, 2 * a), Fraction(-c + sq, 2 * a)])
        b.add(S, "hard",
              f"Résoudre ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x {'+' if k >= 0 else '-'} "
              f"{abs(k)} \\le 0$.",
              f"$x \in [{fmt_num(r1)} ; {fmt_num(r2)}]$",
              [f"$x \in ]-\\infty ; {fmt_num(r1)}] \\cup [{fmt_num(r2)} ; +\\infty[$",
               f"$x \in ]{fmt_num(r1)} ; {fmt_num(r2)}[$", "aucune solution"],
              f"Le trinôme est du signe de $a = {a}$ à l'extérieur des racines et du signe opposé "
              f"entre elles ; il est négatif ou nul entre {fmt_num(r1)} et {fmt_num(r2)}.",
              "Résoudre une inéquation du second degré avec racines.")

    for k in (1, 2):
        b.add(S, "hard",
              f"Une parabole d'équation $y = ax^2 + bx + c$ possède un discriminant négatif "
              f"(question {k}). Combien de fois coupe-t-elle l'axe des abscisses ?", "aucune fois",
              ["une fois", "deux fois", "une infinité de fois"],
              "Un discriminant strictement négatif signifie qu'il n'y a pas de racine réelle : la "
              "parabole ne coupe pas l'axe des abscisses.",
              "Relier discriminant et intersection avec l'axe des abscisses.")

    for s_, p_ in ((7, 12), (-1, -6), (5, 6)):
        roots = sorted([r for r in range(-12, 13) if r * r - s_ * r + p_ == 0])
        if len(roots) != 2:
            continue
        b.add(S, "medium",
              f"Les racines de $x^2 - {s_}x {'+' if p_ >= 0 else '-'} {abs(p_)} = 0$ sont deux "
              f"entiers. Lequel des couples suivants convient ?",
              f"${roots[0]}$ et ${roots[1]}$",
              [f"${-roots[0]}$ et ${-roots[1]}$", f"${roots[0] + 1}$ et ${roots[1] + 1}$",
               f"${roots[0] * roots[1]}$ et ${roots[0] + roots[1]}$"],
              f"Les deux nombres ont pour somme ${s_}$ et pour produit ${p_}$ : ce sont "
              f"${roots[0]}$ et ${roots[1]}$.",
              "Retrouver les racines entières d'un trinôme.")


    # ══ troisième vague ══════════════════════════════════════════════
    for idx, (a, c, d) in enumerate(((1, 2, -1), (2, 0, 3), (-1, 1, 4), (0, 2, 5))):
        b.add(D, "easy",
              f"Cas {idx + 1} : le plan ${a}x {'+' if c >= 0 else '-'} {abs(c)}y "
              f"{'+' if d >= 0 else '-'} {abs(d)}z = 7$ est-il parallèle au plan "
              f"${3 * a}x {'+' if c >= 0 else '-'} {abs(3 * c)}y {'+' if d >= 0 else '-'} "
              f"{abs(3 * d)}z = 1$ ?", "oui",
              ["non, ils sont sécants", "non, ils sont confondus", "cela dépend du repère"],
              "Les vecteurs normaux sont colinéaires (l'un est le triple de l'autre) : les deux "
              "plans sont parallèles, et comme les seconds membres ne sont pas dans le même "
              "rapport, ils sont strictement parallèles.",
              "Reconnaître deux plans parallèles.")

    for idx, (x0, y0, z0, a, c, d, k) in enumerate(((1, 0, 2, 1, 1, 1, 3),
                                                    (0, 2, 1, 2, -1, 1, 2),
                                                    (3, 1, 0, 1, 2, -1, 4))):
        # point not on the plane, distance along the normal direction
        dist_num = abs(a * x0 + c * y0 + d * z0 - k)
        nn = isqrt(norm_sq((a, c, d)))
        b.add(D, "hard",
              f"Cas {idx + 1} : quelle est la distance du point $M{vec((x0, y0, z0))}$ au plan "
              f"${a}x {'+' if c >= 0 else '-'} {abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = {k}$ ?",
              f"$\\frac{{{dist_num}}}{{{nn}}}$",
              [f"$\\frac{{{dist_num + 1}}}{{{nn}}}$", f"${dist_num}$", f"${nn}$"],
              f"La distance vaut $\\frac{{|{a}x_M {'+' if c >= 0 else '-'} {abs(c)}y_M "
              f"{'+' if d >= 0 else '-'} {abs(d)}z_M - {k}|}}{{\\sqrt{{{norm_sq((a, c, d))}}}}} = "
              f"\\frac{{{dist_num}}}{{{nn}}}$.",
              "Appliquer la formule de distance d'un point à un plan.")

    for idx, (p1, p2, p3) in enumerate((((0, 0, 0), (1, 0, 0), (0, 1, 0)),
                                       ((1, 1, 1), (2, 1, 1), (1, 3, 1)))):
        u = tuple(c - a for a, c in zip(p1, p2))
        v = tuple(c - a for a, c in zip(p1, p3))
        w = cross(u, v)
        b.add(D, "hard",
              f"Cas {idx + 1} : un vecteur normal au plan $(ABC)$ avec $A{vec(p1)}$, "
              f"$B{vec(p2)}$ et $C{vec(p3)}$ est :", f"${vec(w)}$",
              [f"${vec(cand)}$" for cand in
               [t for t in ((5, 1, 1), (1, 5, 1), (1, 1, 5), (3, 3, 1)) if t != w][:3]],
              f"$\\bar{{AB}}{vec(u)}$ et $\\bar{{AC}}{vec(v)}$ dirigent le plan ; leur produit "
              f"vectoriel ${vec(w)}$ est normal au plan.",
              "Déterminer un vecteur normal à un plan défini par trois points.")

    for idx, (u, v) in enumerate((((1, 0, 0), (0, 1, 0)), ((1, 1, 0), (1, -1, 0)),
                                  ((2, 1, 1), (1, -1, 0)))):
        b.add(V, "medium",
              f"Cas {idx + 1} : les vecteurs $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$ "
              f"sont-ils orthogonaux ?",
              "oui" if dot(u, v) == 0 else "non",
              ["non" if dot(u, v) == 0 else "oui", "seulement si leurs normes sont égales",
               "cela dépend de l'orientation du repère"],
              "On calcule le produit scalaire des deux vecteurs ; le résultat "
              + ("est nul, donc les vecteurs sont orthogonaux." if dot(u, v) == 0
                 else "n'est pas nul, donc les vecteurs ne sont pas orthogonaux."),
              "Tester l'orthogonalité par le produit scalaire.")

    for idx, (u, k) in enumerate((((1, 2, 2), 3), ((2, 3, 6), 1), ((1, 1, 1), 2))):
        n = isqrt(norm_sq(u))
        b.add(V, "medium",
              f"Cas {idx + 1} : quel est le réel $k$ tel que le vecteur $k\\bar{{u}}$, avec "
              f"$\\bar{{u}}{vec(u)}$, ait pour norme ${k * n}$ ?", f"${k}$",
              [f"${-k}$", f"${k * k}$", f"${n}$"],
              f"La norme de $\\bar{{u}}$ vaut ${n}$ ; en multipliant le vecteur par ${k}$ on "
              f"multiplie la norme par ${k}$, ce qui donne ${k * n}$.",
              "Relier norme et multiplication par un réel.")

    for x1, x2 in ((2, 5), (-1, 6), (3, 3)):
        s_ = x1 + x2
        p_ = x1 * x2
        b.add(S, "medium",
              f"Quel trinôme a pour racines ${x1}$ et ${x2}$ ?",
              f"$x^2 - {s_}x {'+' if p_ >= 0 else '-'} {abs(p_)} = 0$",
              [f"$x^2 + {s_}x {'+' if p_ >= 0 else '-'} {abs(p_)} = 0$",
               f"$x^2 - {s_}x {'+' if -p_ >= 0 else '-'} {abs(p_)} = 0$",
               f"$x^2 + {abs(p_)}x - {abs(s_)} = 0$"],
              f"On utilise somme et produit des racines : $x^2 - (somme)x + (produit) = 0$ avec "
              f"somme ${s_}$ et produit ${p_}$.",
              "Reconstruire un trinôme à partir de ses racines.")

    for a, c, k in ((2, -1, -6), (3, 2, -1), (1, -4, 4), (4, -4, 1)):
        disc = c * c - 4 * a * k
        b.add(S, "medium",
              f"Quel est le signe du discriminant de ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x "
              f"{'+' if k >= 0 else '-'} {abs(k)} = 0$ ?",
              "nul" if disc == 0 else ("strictement positif" if disc > 0 else "strictement négatif"),
              [t for t in ("strictement positif", "strictement négatif", "nul")
               if t != ("nul" if disc == 0 else ("strictement positif" if disc > 0 else "strictement négatif"))][:3],
              f"$\\Delta = {c}^2 - 4\\times{a}\\times({k}) = {disc}$.",
              "Calculer et interpréter le signe du discriminant.")

    for idx, (a, c, d) in enumerate(((1, 1, 1), (2, -1, 3), (0, 1, 4), (3, 0, -2))):
        b.add(D, "easy",
              f"Cas {idx + 1} : quel point appartient au plan ${a}x {'+' if c >= 0 else '-'} "
              f"{abs(c)}y {'+' if d >= 0 else '-'} {abs(d)}z = 0$ ?",
              f"${vec((0, 0, 0))}$",
              [f"${vec((1, 1, 1))}$", f"${vec((2, 0, 1))}$", f"${vec((0, 1, 2))}$"],
              f"Un plan dont le second membre est nul passe par l'origine $O{vec((0, 0, 0))}$.",
              "Reconnaître un plan passant par l'origine.")

    for idx, (u, v) in enumerate((((1, 2, 0), (2, 4, 0)), ((1, 0, 1), (3, 0, 3)))):
        b.add(V, "medium",
              f"Cas {idx + 1} : deux vecteurs $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$ "
              f"sont colinéaires. Que peut-on dire de leur produit scalaire ?",
              "il est différent de zéro", ["il est toujours nul", "il est négatif",
                                           "il n'est pas défini"],
              f"Si les vecteurs sont colinéaires de même sens, le cosinus de l'angle vaut $1$ et "
              f"le produit scalaire est le produit des normes, donc non nul (sauf vecteur nul).",
              "Relier colinéarité et produit scalaire.")

    for idx, (a, c, k) in enumerate(((1, -6, 5), (2, -4, 2), (1, 1, -6))):
        disc = c * c - 4 * a * k
        sq = isqrt(disc) if disc > 0 else 0
        if disc <= 0 or sq * sq != disc:
            continue
        r1, r2 = sorted([Fraction(-c - sq, 2 * a), Fraction(-c + sq, 2 * a)])
        b.add(S, "hard",
              f"Cas {idx + 1} : que vaut le produit des racines de ${a}x^2 "
              f"{'+' if c >= 0 else '-'} {abs(c)}x {'+' if k >= 0 else '-'} {abs(k)} = 0$ ?",
              f"${fmt_num(Fraction(k, a))}$",
              [f"${fmt_num(Fraction(-c, a))}$", f"${fmt_num(Fraction(c, a))}$",
               f"${fmt_num(Fraction(-k, a))}$"],
              f"Le produit des racines vaut $c/a$, c'est-à-dire ${k} \\div {a} = "
              f"{fmt_num(Fraction(k, a))}$ ; les racines sont {fmt_num(r1)} et {fmt_num(r2)}.",
              "Utiliser la relation produit des racines = c/a.")

    for idx, (x1, x2, k) in enumerate(((1, 3, 2), (-2, 4, 1), (2, 5, -1))):
        a = k
        c = -k * (x1 + x2)
        d = k * x1 * x2
        b.add(S, "medium",
              f"Cas {idx + 1} : les racines de ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x "
              f"{'+' if d >= 0 else '-'} {abs(d)} = 0$ sont :", f"${x1}$ et ${x2}$",
              [f"${-x1}$ et ${-x2}$", f"${x1 + 1}$ et ${x2 - 1}$", "aucune : pas de racine réelle"],
              f"Le discriminant vaut ${c * c - 4 * a * d}$ et les racines obtenues sont "
              f"${x1}$ et ${x2}$.",
              "Vérifier les racines d'un trinôme donné.")


    # ══ quatrième vague : consolidation ═══════════════════════════════
    for idx, (u, v) in enumerate((((2, -1, 3), (1, 2, 0)), ((-1, 3, 2), (2, 1, 1)),
                                  ((4, 1, 0), (0, 1, 5)), ((1, -1, 0), (2, 0, 3)))):
        dd = dot(u, v)
        b.add(V, "medium",
              f"Cas {idx + 1} : calculer $2\\bar{{u}} \\cdot \\bar{{v}}$ avec "
              f"$\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$.", f"${2 * dd}$",
              [f"${dd}$", f"${-2 * dd}$", f"${2 * dd + 2}$"],
              f"Le produit scalaire vaut ${dd}$ ; en doublant le premier vecteur on double le "
              f"produit : ${2 * dd}$.",
              "Utiliser la bilinéarité du produit scalaire.")

    for idx, (a, c, d, x0, y0, z0) in enumerate(((1, 1, 0, 2, 3, 0), (2, 1, 1, 1, 1, 1),
                                                 (1, -1, 2, 0, 2, 1))):
        rhs = a * x0 + c * y0 + d * z0
        b.add(D, "medium",
              f"Cas {idx + 1} : le plan ${a}x {'+' if c >= 0 else '-'} {abs(c)}y "
              f"{'+' if d >= 0 else '-'} {abs(d)}z = {rhs}$ contient-il le point "
              f"$M{vec((x0, y0, z0))}$ ?", "oui",
              ["non", "seulement si $M$ est l'origine", "cela dépend de l'orientation"],
              f"En remplaçant les coordonnées de $M$ on retrouve exactement ${rhs}$.",
              "Vérifier l'appartenance d'un point à un plan donné.")

    for idx, (u, v) in enumerate((((1, 2, 2), (2, 1, -2)), ((3, 0, 4), (0, 2, 1)))):
        b.add(V, "hard",
              f"Cas {idx + 1} : les vecteurs $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$ "
              f"sont-ils orthogonaux ?",
              "oui" if dot(u, v) == 0 else "non",
              ["non" if dot(u, v) == 0 else "oui", "ils sont colinéaires",
               "on ne peut pas savoir"],
              "On calcule le produit scalaire des deux vecteurs ; "
              + ("il est nul, donc ils sont orthogonaux." if dot(u, v) == 0
                 else "il n'est pas nul, donc ils ne sont pas orthogonaux."),
              "Décider de l'orthogonalité de deux vecteurs donnés.")

    for idx, (a, c, k) in enumerate(((1, -2, -3), (2, -5, 3), (1, 4, 4), (3, -1, -2))):
        disc = c * c - 4 * a * k
        sq = isqrt(disc) if disc > 0 else 0
        if disc <= 0 or sq * sq != disc:
            continue
        r1, r2 = sorted([Fraction(-c - sq, 2 * a), Fraction(-c + sq, 2 * a)])
        b.add(S, "medium",
              f"Cas {idx + 1} : l'équation ${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x "
              f"{'+' if k >= 0 else '-'} {abs(k)} = 0$ a pour solutions :",
              f"${fmt_num(r1)}$ et ${fmt_num(r2)}$",
              [f"${fmt_num(-r1)}$ et ${fmt_num(-r2)}$",
               f"${fmt_num(r1 + 1)}$ et ${fmt_num(r2 - 1)}$", "pas de solution réelle"],
              f"$\\Delta = {disc}$, donc les racines sont ${fmt_num(r1)}$ et ${fmt_num(r2)}$.",
              "Résoudre une équation du second degré factorisable.")

    for idx, (u, v) in enumerate((((1, 1, 0), (0, 0, 2)), ((2, 0, 1), (0, 3, 0)))):
        w = cross(u, v)
        b.add(V, "hard",
              f"Cas {idx + 1} : $\\bar{{u}}{vec(u)}$ et $\\bar{{v}}{vec(v)}$ dirigent un plan. "
              f"Quel vecteur est normal à ce plan ?", f"${vec(w)}$",
              [f"${vec((1, 1, 1))}$", f"${vec((2, 2, 2))}$", f"${vec((0, 0, 0))}$"],
              f"Un vecteur normal est le produit vectoriel des deux vecteurs directeurs : "
              f"${vec(w)}$.",
              "Calculer un vecteur normal par produit vectoriel.")

    for idx, k in enumerate((1, 2, 3, 4)):
        b.add(D, "easy",
              f"Combien de coordonnées possède un point de l'espace (question {idx + 1}) ?",
              "$3$", ["$2$", "$4$", "$1$"],
              "Un repère de l'espace est formé de trois axes : chaque point a donc trois "
              "coordonnées (abscisse, ordonnée, cote).",
              "Connaître la structure d'un repère de l'espace.")

    for idx, (a, c, d) in enumerate(((2, 2, 1), (1, 2, 2), (3, 4, 0))):
        b.add(D, "hard",
              f"Cas {idx + 1} : quelle est la distance de l'origine au point "
              f"$M{vec((a, c, d))}$ ?", f"${isqrt(a * a + c * c + d * d)}$",
              [f"${a + c + d}$", f"${a * a + c * c + d * d}$",
               f"${isqrt(a * a + c * c + d * d) + 1}$"],
              f"$OM = \\sqrt{{{a}^2 + {c}^2 + {d}^2}} = \\sqrt{{{a * a + c * c + d * d}}}$, "
              f"soit ${isqrt(a * a + c * c + d * d)}$.",
              "Calculer la distance d'un point à l'origine.")

    for idx, (a, c, k) in enumerate(((1, -2, 3), (1, 2, 3), (2, -4, 3))):
        disc = c * c - 4 * a * k
        b.add(S, "medium",
              f"Cas {idx + 1} : combien de solutions réelles possède l'équation "
              f"${a}x^2 {'+' if c >= 0 else '-'} {abs(c)}x {'+' if k >= 0 else '-'} {abs(k)} = 0$ ?",
              "aucune" if disc < 0 else ("une" if disc == 0 else "deux"),
              [t for t in ("aucune", "une", "deux") if t !=
               ("aucune" if disc < 0 else ("une" if disc == 0 else "deux"))][:3],
              f"Le discriminant vaut {disc} : son signe fixe le nombre de solutions.",
              "Compter les solutions d'une équation du second degré.")

    for idx, (u, k) in enumerate((((1, 2, 2), 2), ((2, 3, 6), 3), ((-1, 2, 2), 2))):
        b.add(V, "medium",
              f"Cas {idx + 1} : quelle est la norme du vecteur $k\\bar{{u}}$ avec "
              f"$k = {k}$ et $\\bar{{u}}{vec(u)}$ ?",
              f"${k * isqrt(norm_sq(u))}$",
              [f"${isqrt(norm_sq(u))}$", f"${k * norm_sq(u)}$", f"${k + isqrt(norm_sq(u))}$"],
              f"La norme de $\\bar{{u}}$ vaut ${isqrt(norm_sq(u))}$ ; en multipliant par ${k}$ "
              f"elle devient ${k * isqrt(norm_sq(u))}$.",
              "Calculer la norme d'un multiple d'un vecteur.")

    for idx in range(4):
        b.add(S, "easy",
              f"Quelle est la forme générale d'une équation du second degré en $x$ "
              f"(question {idx + 1}) ?", "$ax^2 + bx + c = 0$ avec $a \\ne 0$",
              ["$ax + b = 0$ avec $a \\ne 0$", "$ax^3 + bx^2 + c = 0$",
               "$ax^2 + bx + c = 0$ avec $a = 0$"],
              "Le terme de plus haut degré doit être en $x^2$ et son coefficient doit être non "
              "nul, sinon l'équation n'est plus du second degré.",
              "Reconnaître la forme canonique d'une équation du second degré.")

    return b.section()
