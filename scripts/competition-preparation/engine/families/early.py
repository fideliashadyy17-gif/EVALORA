"""Early-grade families: KG, Grade 1, Grade 2, Grade 3 (EN + FR)."""

from __future__ import annotations

import random

from ..common import (
    int_with_commas, question, words_en, words_fr, words_fr_100,
)
from .figures import (
    blocks_hundreds, cube_iso, dots_grid, hop_line, shape_strip, subitize_dots,
)
from . import family  # noqa: E402  (registry decorator)


def T(lang: str, en: str, fr: str) -> str:
    return en if lang == "en" else fr


MAXN = {"KG": 20, "G1": 10, "G2": 300, "G3": 1000, "G5": 100000,
        "G6": 1000000, "G7": 100000, "G9": 1000000, "G10": 1000000}


def grade_max(grade: str) -> int:
    return MAXN.get(grade, 100)


def tier_band(tier: int, lo: int, hi: int) -> tuple[int, int]:
    """Narrow the range for easier tiers."""
    span = hi - lo
    if tier <= 1:
        return lo, lo + max(1, span // 4)
    if tier == 2:
        return lo, lo + max(2, span // 2)
    if tier == 3:
        return lo, lo + max(3, (3 * span) // 4)
    return lo, hi


NAMES_EN = ["Amara", "Daniel", "Ruth", "Tobi", "Grace", "Emmanuel", "Prisca",
            "Joel", "Bella", "Chinedu", "Ngozi", "Esther"]
NAMES_FR = ["Adjo", "Kouassi", "Fatou", "Salif", "Nadège", "Marc", "Rokia",
            "Ismaël", "Clarisse", "Serge", "Bintou", "Youssouf"]
ITEMS_EN = ["stickers", "marbles", "crayons", "cards", "beads", "shells",
            "pencils", "coins", "tiles", "badges"]
ITEMS_FR = ["pastilles", "perles", "cartes", "jetons", "timbres", "cailloux",
            "dessins", "noix", "fleurs", "pieces"]


# ---------------------------------------------------------------------------
# KG / Grade 1 foundations
# ---------------------------------------------------------------------------

@family("before_after")
def before_after(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else grade_max(grade))
    lo = 1 if grade == "G1" else 0
    a, b = tier_band(tier, lo, hi)
    n = rng.randint(max(a, 1), max(b, 2))
    mode = rng.choice(["after", "before", "between"] if tier >= 2 else ["after", "before"])
    if n >= hi:
        mode = "before"
    elif n <= lo:
        mode = "after"
    if mode == "after":
        stem = T(lang,
                 f"Which number comes immediately after {n}?",
                 f"Quel nombre vient immédiatement après {n} ?")
        sol = [
            T(lang, f"Counting one step forward from {n}:",
               f"On compte un pas en avant à partir de {n} :"),
            T(lang, f"{n} + 1 gives the next number.",
               f"{n} + 1 donne le nombre suivant."),
        ]
        ans = str(n + 1)
    elif mode == "before":
        stem = T(lang,
                 f"Which number comes immediately before {n}?",
                 f"Quel nombre vient immédiatement avant {n} ?")
        sol = [
            T(lang, f"Counting one step back from {n}:",
               f"On recule d'un pas à partir de {n} :"),
            T(lang, f"{n} − 1 gives the previous number.",
               f"{n} − 1 donne le nombre précédent."),
        ]
        ans = str(n - 1) if n > 0 else "0"
        if n == 0:
            sol.append(T(lang, "Before 0 there is no smaller whole number; we answer 0.",
                         "Avant 0 il n'y a pas de plus petit entier ; on répond 0."))
    else:
        x = rng.randint(max(a, 1), max(b - 2, 2))
        y = x + 2
        stem = T(lang,
                 f"Which number lies between {x} and {y}?",
                 f"Quel nombre se trouve entre {x} et {y} ?")
        sol = [
            T(lang, f"The two neighbours are {x} and {y}.",
               f"Les deux voisins sont {x} et {y}."),
            T(lang, f"The number exactly in the middle is {x} + 1.",
               f"Le nombre exactement au milieu est {x} + 1."),
        ]
        ans = str(x + 1)
    return question(stem, sol, ans, tier=tier)


@family("compare_sign")
def compare_sign(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = grade_max(grade)
    a, b = tier_band(tier, 0, hi)
    if tier >= 3 and grade in ("G2", "G3", "G5", "G6"):
        x = rng.randint(a, b)
        y = rng.randint(a, b)
        while y == x:
            y = rng.randint(a, b)
        op = ">" if x > y else "<"
        stem = T(lang,
                 f"Compare: {x} $\\square$ {y}. Write $>$, $<$ or $=$.",
                 f"Compare : {x} $\\square$ {y}. Écris $>$, $<$ ou $=$.")
        sol = [
            T(lang, f"Look at the two numbers {x} and {y}.",
               f"Regarde les deux nombres {x} et {y}."),
            T(lang, f"{x} is {'greater than' if x > y else 'smaller than'} {y}, so the sign is {op}.",
               f"{x} est {'plus grand' if x > y else 'plus petit'} que {y}, donc le signe est {op}."),
        ]
        return question(stem, sol, op, tier=tier)
    x = rng.randint(a, b)
    y = rng.randint(a, b)
    if rng.random() < 0.3:
        y = x
    op = "=" if x == y else (">" if x > y else "<")
    stem = T(lang,
             f"Compare: {x} $\\square$ {y}. Write $>$, $<$ or $=$.",
             f"Compare : {x} $\\square$ {y}. Écris $>$, $<$ ou $=$.")
    sol = [
        T(lang, f"Compare the two numbers digit by digit (or count on the number line).",
           f"Compare les deux nombres chiffre par chiffre (ou compte sur la droite numérique)."),
        T(lang, f"{x} is {('equal to' if x == y else ('greater than' if x > y else 'smaller than'))} {y}.",
           f"{x} est {('égal à' if x == y else ('plus grand que' if x > y else 'plus petit que'))} {y}."),
    ]
    return question(stem, sol, op, tier=tier)


@family("count_dots")
def count_dots(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade == "KG":
        rows = [rng.randint(1, 4) for _ in range(rng.randint(2, 3))]
    elif grade == "G1":
        rows = [rng.randint(1, 5) for _ in range(rng.randint(2, 3))]
    else:
        rows = [rng.randint(2, 9) for _ in range(rng.randint(2, 4))]
    total = sum(rows)
    mode = rng.choice(["total", "most", "more"] if tier >= 2 else ["total"])
    if mode == "most":
        while len(set(rows)) != len(rows):
            rows = [rng.randint(1, 9) for _ in range(len(rows))]
    fig = dots_grid(rows)
    if mode == "total":
        stem = T(lang, "How many counters are there in total?",
                 "Combien y a-t-il de jetons en tout ?")
        sol = [
            T(lang, "Count the counters row by row.",
               "Compte les jetons rangée par rangée."),
            T(lang, " + ".join(str(r) for r in rows) + f" = {total}.",
               " + ".join(str(r) for r in rows) + f" = {total}."),
        ]
        ans = str(total)
    elif mode == "most":
        mx = max(rows)
        idx = rows.index(mx)
        stem = T(lang, "Which row has the greatest number of counters? (answer with its position, starting at 1)",
                 "Quelle rangée contient le plus de jetons ? (réponds par sa position, en commençant à 1)")
        sol = [
            T(lang, "Read the number of counters in each row: " + ", ".join(str(r) for r in rows) + ".",
               "Lis le nombre de jetons de chaque rangée : " + ", ".join(str(r) for r in rows) + "."),
            T(lang, f"The greatest number is {mx}, in row {idx + 1}.",
               f"Le plus grand nombre est {mx}, dans la rangée {idx + 1}."),
        ]
        ans = str(idx + 1)
    else:
        if len(set(rows)) == 1:
            rows[0] += 1
        hi_i = rows.index(max(rows))
        lo_i = rows.index(min(rows))
        if hi_i == lo_i:
            lo_i = (hi_i + 1) % len(rows)
        diff = rows[hi_i] - rows[lo_i]
        stem = T(lang, f"How many more counters are in row {hi_i + 1} than in row {lo_i + 1}?",
                 f"Combien de jetons de plus y a-t-il dans la rangée {hi_i + 1} que dans la rangée {lo_i + 1} ?")
        sol = [
            T(lang, f"Row {hi_i + 1} has {rows[hi_i]} counters and row {lo_i + 1} has {rows[lo_i]}.",
               f"La rangée {hi_i + 1} a {rows[hi_i]} jetons et la rangée {lo_i + 1} a {rows[lo_i]}."),
            T(lang, f"{rows[hi_i]} − {rows[lo_i]} = {diff}.",
               f"{rows[hi_i]} − {rows[lo_i]} = {diff}."),
        ]
        ans = str(diff)
    return question(stem, sol, ans, figure=fig, tier=tier)


@family("subitize")
def subitize(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 6 if tier <= 2 and grade in ("KG", "G1") else (10 if grade in ("KG", "G1") else 14)
    n = rng.randint(3, hi)
    fig = subitize_dots(n, cols=5 if n > 6 else 4)
    stem = T(lang, "How many gold dots do you see?",
             "Combien de points dorés vois-tu ?")
    sol = [
        T(lang, "Group the dots to count them quickly (for example pairs of two).",
           "Regroupe les points pour les compter vite (par exemple deux par deux)."),
        T(lang, f"Counting all the dots gives {n}.",
           f"En comptant tous les points, on obtient {n}."),
    ]
    return question(stem, sol, str(n), figure=fig, tier=tier)


@family("shape_solid")
def shape_solid(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    flat = [("square", T(lang, "square", "carré")),
            ("circle", T(lang, "circle", "cercle")),
            ("triangle", T(lang, "triangle", "triangle")),
            ("rectangle", T(lang, "rectangle", "rectangle")),
            ("oval", T(lang, "oval", "ovale")),
            ("star", T(lang, "star", "étoile")),
            ("hexagon", T(lang, "hexagon", "hexagone"))]
    solids = [(T(lang, "cube", "cube"), 6, 8, 12),
              (T(lang, "cuboid (rectangular box)", "pavé droit"), 6, 8, 12),
              (T(lang, "sphere", "sphère"), 1, 0, 0),
              (T(lang, "cylinder", "cylindre"), 3, 0, 2),
              (T(lang, "cone", "cône"), 2, 1, 1),
              (T(lang, "square-based pyramid", "pyramide à base carrée"), 5, 5, 8)]
    if tier <= 2 or grade in ("KG", "G1"):
        name, lab = rng.choice(flat)
        fig = shape_strip([name])
        others = [l for _, l in flat if l != lab]
        wrong = rng.sample(others, 2)
        sol = [
            T(lang, f"A {lab} is a flat shape with its own special look.",
               f"Un {lab} est une forme plane avec son apparence propre."),
            T(lang, f"The picture shows exactly a {lab}: " +
               (T(lang, "4 equal sides and 4 right angles.", "4 côtés égaux et 4 angles droits.")
                if name == "square" else
                T(lang, "it is perfectly round with no corner.", "il est parfaitement rond, sans coin.")
                if name == "circle" else
                T(lang, "it has 3 sides and 3 corners.", "il a 3 côtés et 3 coins.")
                if name == "triangle" else
                T(lang, "it has 4 sides with 4 right angles.", "il a 4 côtés et 4 angles droits.")
                if name == "rectangle" else
                T(lang, "it is a long rounded shape.", "c'est une forme allongée et arrondie.")
                if name == "oval" else
                T(lang, "it has 5 points.", "il a 5 pointes.")
                if name == "star" else
                T(lang, "it has 6 sides.", "il a 6 côtés.")),
               f"La figure montre exactement un {lab}."),
        ]
        stem = T(lang, f"Name the shape shown: {lab} or {', '.join(wrong)}?",
                 f"Nomme la forme montrée : {lab} ou {', '.join(wrong)} ?")
        return question(stem, sol, lab, figure=fig, tier=tier)
    name, faces, verts, edges = rng.choice(solids)
    others = [s[0] for s in solids if s[0] != name][:3]
    stem = T(lang,
             f"A solid has {faces} flat faces, {verts} vertices and {edges} edges. Which solid is it: {name} or {', '.join(others)}?",
             f"Un solide a {faces} faces plates, {verts} sommets et {edges} arêtes. Quel est-ce solide : {name} ou {', '.join(others)} ?")
    sol = [
        T(lang, f"Match the three properties with the list of solids.",
           "Associe les trois propriétés à la liste des solides."),
        T(lang, f"Only the {name} has exactly {faces} faces, {vertices_txt(lang, verts)} vertices and {edges} edges.",
           f"Seul le {name} a exactement {faces} faces, {vertices_txt(lang, verts)} sommets et {edges} arêtes."),
    ]
    fig = cube_iso() if "cube" in name or "pav" in name or "box" in name else None
    return question(stem, sol, name, figure=fig, tier=tier)


def vertices_txt(lang: str, n: int) -> str:
    return str(n)


@family("pattern_tiles")
def pattern_tiles(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    shapes = ["square", "circle", "triangle", "diamond", "star", "oval", "hexagon"]
    if tier <= 2:
        unit = rng.sample(shapes, 2)
        reps = 4
        seq = (unit * reps)[: reps * len(unit)]
    elif tier == 3:
        unit = rng.sample(shapes, 3)
        seq = unit * 3
    else:
        unit = rng.sample(shapes, 2)
        seq = [unit[0]] * 2 + [unit[1]] + [unit[0]] * 2 + [unit[1]] + [unit[0]] * 2
        seq = seq[:8]
    blank = len(seq) - 1
    fig = shape_strip(seq + [seq[blank]], blank_at=len(seq))
    stem = T(lang, "Which shape completes the pattern? Draw it or name it.",
             "Quelle forme complète le dessin ? Dessine-la ou nomme-la.")
    key = seq[blank]
    sol = [
        T(lang, "Look at how the shapes repeat from left to right.",
           "Regarde comment les formes se répètent de gauche à droite."),
        T(lang, f"The unit of the pattern repeats, so the next shape must be the {key}.",
           f"L'unité du motif se répète, donc la forme suivante doit être le {key}."),
    ]
    return question(stem, sol, key, figure=fig, tier=tier)


@family("story_small")
def story_small(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else min(grade_max(grade), 100))
    a, b = tier_band(tier, 2, max(hi, 4))
    x = rng.randint(max(a, 2), max(b, 3))
    y = rng.randint(1, max(2, min(x, b)))
    kind = rng.choice(["add", "sub"])
    cap = 10 if grade == "G1" else (20 if grade == "KG" else None)
    if kind == "add" and cap:
        x = rng.randint(2, max(3, cap - 2))
        y = rng.randint(1, max(1, cap - x))
        if x + y > cap:
            x, y = max(2, cap - 3), min(3, cap - 2)
    if lang == "en":
        name = rng.choice(NAMES_EN)
        item = rng.choice(ITEMS_EN)
        if kind == "add":
            stem = (f"The top shelf of the display holds {x} {item} and the shelf below holds {y} more. "
                    f"How many {item} are on the two shelves altogether?")
            sol = [f"Altogether means we add the two quantities.",
                   f"{x} + {y} = {x + y} {item}."]
            ans = str(x + y)
        else:
            y = rng.randint(1, x - 1)
            stem = (f"There were {x} {item} in the box. {y} of them were used for a project. "
                    f"How many {item} remain in the box?")
            sol = [f"Using up some of the {item} means subtracting.",
                   f"{x} − {y} = {x - y} {item} remain."]
            ans = str(x - y)
    else:
        name = rng.choice(NAMES_FR)
        item = rng.choice(ITEMS_FR)
        if kind == "add":
            stem = (f"Sur l'étagère du haut il y a {x} {item} ; sur l'étagère du bas il y en a {y} de plus. "
                    f"Combien de {item} y a-t-il sur les deux étagères en tout ?")
            sol = [f"« En tout », c'est additionner les deux quantités.",
                   f"{x} + {y} = {x + y} {item}."]
            ans = str(x + y)
        else:
            y = rng.randint(1, x - 1)
            stem = (f"Il y avait {x} {item} dans la boîte. {y} d'entre eux ont été utilisés pour un projet. "
                    f"Combien de {item} restent-ils dans la boîte ?")
            sol = [f"Utiliser une partie, c'est soustraire.",
                   f"{x} − {y} = {x - y} {item} restent."]
            ans = str(x - y)
    return question(stem, sol, ans, tier=tier)


@family("order_numbers_kg")
def order_numbers_kg(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else min(grade_max(grade), 100))
    k = 3 if tier <= 2 else 4
    lo = 1 if grade in ("KG", "G1") else 0
    nums = rng.sample(range(lo, hi + 1), k)
    direction = rng.choice(["asc", "desc"] if tier >= 2 else ["asc"])
    guard = 0
    while True:
        ordered = sorted(nums, reverse=(direction == "desc"))
        if ordered != nums or guard > 6:
            break
        nums = rng.sample(range(lo, hi + 1), k)
        guard += 1
    stem = T(lang,
             f"Class these numbers (small → large): " + ", ".join(str(n) for n in nums) + "."
             if direction == "asc" else
             f"Class these numbers (large → small): " + ", ".join(str(n) for n in nums) + ".",
             f"Classe ces nombres (petit → grand) : " + ", ".join(str(n) for n in nums) + "."
             if direction == "asc" else
             f"Classe ces nombres (grand → petit) : " + ", ".join(str(n) for n in nums) + ".")
    sol = [
        T(lang, "Compare the numbers starting from the largest place value (or simply count).",
           "Compare les nombres en commençant par la plus grande valeur de position (ou compte simplement)."),
        T(lang, "The correct order is " + ", ".join(str(n) for n in ordered) + ".",
           "L'ordre correct est " + ", ".join(str(n) for n in ordered) + "."),
    ]
    return question(stem, sol, ", ".join(str(n) for n in ordered), tier=tier)


@family("count_back")
def count_back(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade == "KG":
        start, step = rng.randint(8, 20), rng.choice([1, 1, 2])
    elif grade == "G1":
        start, step = rng.randint(6, 10), 1
    else:
        start = rng.randint(20, min(grade_max(grade), 200))
        step = rng.choice([1, 2, 5, 10])
    count = 4 if tier <= 2 else 5
    seq = [start - i * step for i in range(count + 1)]
    if seq[-1] < 0:
        start = (count + 1) * step
        seq = [start - i * step for i in range(count + 1)]
    pos = rng.randint(1, count - 1) if tier >= 3 else count
    shown = [str(n) for n in seq]
    shown[pos] = "?"
    stem = T(lang,
             f"The series decreases by {step}: " + ", ".join(shown) + ". Which number is missing?",
             f"La suite diminue de {step} en {step} : " + ", ".join(shown) + ". Quel nombre manque ?")
    sol = [
        T(lang, f"Each step goes down by {step}.",
           f"Chaque pas diminue de {step}."),
        T(lang, f"Starting from {seq[pos - 1]} and going down {step} gives {seq[pos]}.",
           f"En partant de {seq[pos - 1]} et en descendant de {step}, on obtient {seq[pos]}."),
    ]
    return question(stem, sol, str(seq[pos]), tier=tier)


@family("missing_small")
def missing_small(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else min(grade_max(grade), 300 if grade == "G2" else 1000))
    a, b = tier_band(tier, 2, hi)
    kind = rng.choice(["add", "sub"])
    if kind == "add":
        x = rng.randint(1, max(2, b - 1))
        y = rng.randint(1, max(1, b - x))
        if x + y > b:
            x, y = max(1, b - 1), 1
        z = x + y
        box = rng.choice(["□", "?"])
        if rng.random() < 0.5:
            stem = T(lang, f"Complete the equality: {box} + {y} = {z}.",
                     f"Complète l'égalité : {box} + {y} = {z}.")
            sol = [T(lang, f"The missing number plus {y} must give {z}.",
                     f"Le nombre manquant plus {y} doit donner {z}."),
                   T(lang, f"So the missing number is {z} − {y} = {x}.",
                     f"Donc le nombre manquant est {z} − {y} = {x}.")]
            ans = str(x)
        else:
            stem = T(lang, f"Complete the equality: {x} + {box} = {z}.",
                     f"Complète l'égalité : {x} + {box} = {z}.")
            sol = [T(lang, f"{x} plus the missing number must give {z}.",
                     f"{x} plus le nombre manquant doit donner {z}."),
                   T(lang, f"So the missing number is {z} − {x} = {y}.",
                     f"Donc le nombre manquant est {z} − {x} = {y}.")]
            ans = str(y)
    else:
        x = rng.randint(3, max(4, b))
        y = rng.randint(1, x - 1)
        z = x - y
        box = rng.choice(["□", "?"])
        if rng.random() < 0.5:
            stem = T(lang, f"Complete the equality: {x} − {box} = {z}.",
                     f"Complète l'égalité : {x} − {box} = {z}.")
            sol = [T(lang, f"{x} minus the missing number leaves {z}.",
                     f"{x} moins le nombre manquant laisse {z}."),
                   T(lang, f"The missing number is {x} − {z} = {y}.",
                     f"Le nombre manquant est {x} − {z} = {y}.")]
            ans = str(y)
        else:
            stem = T(lang, f"Complete the equality: {box} − {y} = {z}.",
                     f"Complète l'égalité : {box} − {y} = {z}.")
            sol = [T(lang, f"The missing number minus {y} must leave {z}.",
                     f"Le nombre manquant moins {y} doit laisser {z}."),
                   T(lang, f"So the missing number is {z} + {y} = {x}.",
                     f"Donc le nombre manquant est {z} + {y} = {x}.")]
            ans = str(x)
    return question(stem, sol, ans, tier=tier)


@family("add_chain_small")
def add_chain_small(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else min(grade_max(grade), 100))
    k = 3 if tier <= 2 else 4
    if grade == "G1":
        while True:
            nums = [rng.randint(1, 5) for _ in range(k)]
            if sum(nums) <= 10:
                break
    else:
        lo = 5 if grade != "KG" else 2
        nums = [rng.randint(lo, max(lo + 1, hi // (k + 1))) for _ in range(k)]
    total = sum(nums)
    stem = T(lang, "Calculate: " + " + ".join(str(n) for n in nums) + ".",
             "Additionne : " + " + ".join(str(n) for n in nums) + ".")
    sol = [
        T(lang, "Add the numbers from left to right.",
           "Additionne les nombres de gauche à droite."),
        T(lang, " + ".join(str(n) for n in nums) + f" = {total}.",
           " + ".join(str(n) for n in nums) + f" = {total}."),
    ]
    return question(stem, sol, str(total), tier=tier)


@family("true_false_math")
def true_false_math(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else min(grade_max(grade), 200))
    lo = 2 if grade in ("KG", "G1") else 5
    max_sum = 10 if grade == "G1" else (20 if grade == "KG" else 200)
    lo = 2 if grade in ("KG", "G1") else 5
    # Build 4 statements; the answer counts how many are true.
    statements: list[tuple[str, bool]] = []
    tries = 0
    while len(statements) < 4 and tries < 80:
        tries += 1
        a = rng.randint(lo, max(lo + 1, min(hi, max_sum - 1)))
        b = rng.randint(1, max(2, min(max_sum - a, max_sum // 2)))
        if a + b > max_sum:
            continue
        correct = rng.random() < 0.5
        val = a + b
        if not correct:
            val = val + rng.choice([-2, -1, 1, 2])
            if val < 0 or val > max_sum + 10:
                continue
        text = f"{a} + {b} = {val}"
        statements.append((text, correct))
    n_true = sum(1 for _, ok in statements if ok)
    # ensure the count value never appears inside the statements (leak guard)
    guard = 0
    while str(n_true) in " ".join(s for s, _ in statements).split() and guard < 40:
        guard += 1
        statements = []
        tries = 0
        while len(statements) < 4 and tries < 80:
            tries += 1
            a = rng.randint(lo, max(lo + 1, min(hi, max_sum - 1)))
            b = rng.randint(1, max(2, min(max_sum - a, max_sum // 2)))
            if a + b > max_sum:
                continue
            correct = rng.random() < 0.5
            val = a + b
            if not correct:
                val = val + rng.choice([-3, -2, 2, 3])
                if val < 0 or val > max_sum + 10:
                    continue
            statements.append((f"{a} + {b} = {val}", correct))
        n_true = sum(1 for _, ok in statements if ok)
    numbered = "\n".join(f"({i + 1}) {s}" for i, (s, _) in enumerate(statements))
    stem = T(lang,
             f"How many of these four statements are correct?\n{numbered}",
             f"Combien de ces quatre affirmations sont correctes ?\n{numbered}")
    sol = [
        T(lang, "Check each statement one by one.",
           "Vérifie chaque affirmation une par une."),
        T(lang, "Correct: " + ", ".join(f"({i + 1})" for i, (_, ok) in enumerate(statements) if ok)
           + f" — that is {n_true} correct statement(s).",
           "Correctes : " + ", ".join(f"({i + 1})" for i, (_, ok) in enumerate(statements) if ok)
           + f" — donc {n_true} affirmation(s) correcte(s)."),
    ]
    return question(stem, sol, str(n_true), tier=tier)


@family("number_riddle_kg")
def number_riddle_kg(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else min(grade_max(grade), 100))
    lo = 2 if grade in ("KG", "G1") else 5
    n = rng.randint(max(lo, 3), max(lo + 2, hi - 1))
    style = rng.randint(1, 3)
    if style == 1:
        stem = T(lang,
                 f"I am a number. I am greater than {n - 1} and smaller than {n + 1}. What number am I?",
                 f"Je suis un nombre. Je suis plus grand que {n - 1} et plus petit que {n + 1}. Quel suis-je ?")
        sol = [T(lang, f"The whole numbers between {n - 1} and {n + 1} are examined.",
                 f"On regarde les entiers entre {n - 1} et {n + 1}."),
               T(lang, f"The only number strictly between them is {n}.",
                 f"Le seul nombre strictement entre eux est {n}.")]
    elif style == 2:
        dbl = n * 2
        stem = T(lang,
                 f"Double my number and you get {dbl}. What is my number?",
                 f"Si tu doubles mon nombre, tu obtiens {dbl}. Quel est mon nombre ?")
        sol = [T(lang, f"Double means multiply by 2: 2 × ? = {dbl}.",
                 "Doubler, c'est multiplier par 2 : 2 × ? = " + str(dbl) + "."),
               T(lang, f"So my number is {dbl} ÷ 2 = {n}.",
                 f"Donc mon nombre est {dbl} ÷ 2 = {n}.")]
    else:
        # reverse two-step chain (kept away from existing "add N then get N" templates)
        cap = 10 if grade == "G1" else (20 if grade == "KG" else 100)
        step1 = 2 if cap <= 20 else rng.randint(2, 6)
        step2 = 1 if cap <= 20 else rng.randint(1, 5)
        while n * step1 + step2 > cap:
            n = rng.randint(max(lo, 3), max(lo + 2, min(n, cap - 1)))
        final = n * step1 + step2
        stem = T(lang,
                 f"Start with a number, multiply it by {step1}, then add {step2}. The result is {final}. What was the number?",
                 f"On part d'un nombre, on le multiplie par {step1}, puis on ajoute {step2}. Le résultat est {final}. Quel était ce nombre ?")
        sol = [T(lang, f"Work backwards: first remove the {step2}: {final} − {step2} = {final - step2}.",
                 f"On revient en arrière : d'abord on retire {step2} : {final} − {step2} = {final - step2}."),
               T(lang, f"Then divide by {step1}: {final - step2} ÷ {step1} = {n}.",
                 f"Puis on divise par {step1} : {final - step2} ÷ {step1} = {n}.")]
    return question(stem, sol, str(n), tier=tier)


@family("number_letters")
def number_letters(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 10 if grade == "G1" else min(grade_max(grade), 99)
    n = rng.randint(0 if tier >= 3 else 1, hi)
    to_words = rng.random() < 0.5
    if to_words:
        w = words_fr_100(n)
        stem = T(lang, f"How do you write {n} in words?",
                 f"Comment écrit-on {n} en lettres ?")
        sol = [T(lang, f"Split the number into tens and units if needed.",
                 f"Si besoin, décompose le nombre en dizaines et unités."),
               T(lang, f"{n} is written « {w} ».",
                 f"{n} s'écrit « {w} ».")]
        ans = w
    else:
        w = words_fr_100(n)
        stem = T(lang, f"Write as a numeral: « {w} ».",
                 f"Écris en chiffres : « {w} ».")
        sol = [T(lang, "Read the tens first, then the units.",
                 "On lit d'abord les dizaines, puis les unités."),
               T(lang, f"« {w} » is written {n}.",
                 f"« {w} » s'écrit {n}.")]
        ans = str(n)
    return question(stem, sol, ans, tier=tier)


@family("family_neighbours")
def family_neighbours(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 10 if grade == "G1" else min(grade_max(grade), 100)
    n = rng.randint(2, max(3, hi - 1))
    mode = rng.choice(["pair", "between"])
    if mode == "pair":
        stem = T(lang, f"Write the family of {n}: the number just before and the number just after.",
                 f"Écris la famille de {n} : le nombre juste avant et le nombre juste après.")
        sol = [T(lang, f"The neighbours of {n} are found by counting back 1 and forward 1.",
                 f"Les voisins de {n} se trouvent en reculant de 1 et en avançant de 1."),
               T(lang, f"Before: {n - 1}; after: {n + 1}.",
                 f"Avant : {n - 1} ; après : {n + 1}.")]
        ans = f"{n - 1}, {n + 1}"
    else:
        stem = T(lang, f"Which number is exactly between {n - 1} and {n + 1}?",
                 f"Quel nombre est exactement entre {n - 1} et {n + 1} ?")
        sol = [T(lang, f"The two neighbours differ by 2.",
                 "Les deux voisins diffèrent de 2."),
               T(lang, f"The middle number is {n - 1} + 1 = {n}.",
                 f"Le nombre du milieu est {n - 1} + 1 = {n}.")]
        ans = str(n)
    return question(stem, sol, ans, tier=tier)


# ---------------------------------------------------------------------------
# Grade 2 building blocks
# ---------------------------------------------------------------------------

@family("add_vertical")
def add_vertical(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    carry = grade != "G1" and (tier >= 2 or rng.random() < 0.4)
    if grade == "G1":
        a = rng.randint(1, 9)
        b = rng.randint(1, 9 - a) if 9 - a >= 1 else 1
        carry = False
    elif grade == "G2":
        if carry:
            while True:
                a = rng.randint(25, 89)
                if a % 10 == 0:
                    continue
                b = rng.randint(5, 99 - a)
                if (a % 10) + (b % 10) >= 10:
                    break
        else:
            while True:
                a = rng.randint(11, 79)
                b = rng.randint(11, 99 - a) if 99 - a >= 11 else 10
                if (a % 10) + (b % 10) < 10:
                    break
    else:  # G3
        a = rng.randint(101, 799)
        b = rng.randint(101, min(999 - a, 999)) if 999 - a >= 101 else 101
    total = a + b
    stem = T(lang, f"Calculate: {a} + {b}.",
             f"Fais le calcul : {a} + {b}.")
    carry_txt = T(lang,
                  "Add the ones first; if they make 10 or more, regroup one ten into the tens column.",
                  "On additionne d'abord les unités ; si elles font 10 ou plus, on regroupe une dizaine.")
    sol = [
        carry_txt if (a % 10 + b % 10) >= 10 else T(
            lang, "Add the units column first, then the tens column.",
            "On additionne d'abord les unités, puis les dizaines."),
        T(lang, f"{a} + {b} = {total}.",
          f"{a} + {b} = {total}."),
    ]
    return question(stem, sol, str(total), tier=tier)


@family("place_hundreds")
def place_hundreds(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade in ("KG", "G1"):
        h, t, o = 0, rng.randint(1, 9), rng.randint(1, 9)
    else:
        h = rng.randint(1, 9) if tier >= 2 or grade >= "G2" else 0
        t, o = rng.randint(0, 9), rng.randint(0, 9)
        if h == 0 and t == 0:
            t = rng.randint(1, 9)
    n = h * 100 + t * 10 + o
    mode = rng.choice(["build", "read"] if tier >= 2 else ["build"])
    fig = blocks_hundreds(h, t, o)
    if mode == "build":
        stem = T(lang,
                 f"The place-value blocks show {h} hundreds, {t} tens and {o} ones. What number do they show?",
                 f"Les blocs montrent {h} centaines, {t} dizaines et {o} unités. Quel nombre représentent-ils ?")
        sol = [T(lang, f"{h} hundreds = {h * 100}, {t} tens = {t * 10}, {o} ones = {o}.",
                 f"{h} centaines = {h * 100}, {t} dizaines = {t * 10}, {o} unités = {o}."),
               T(lang, f"{h * 100} + {t * 10} + {o} = {n}.",
                 f"{h * 100} + {t * 10} + {o} = {n}.")]
        ans = str(n)
    else:
        stem = T(lang,
                 f"In the number {n}, how many hundreds, tens and ones are there?",
                 f"Dans le nombre {n}, combien y a-t-il de centaines, de dizaines et d'unités ?")
        sol = [T(lang, f"Read the digits from left to right: {h}, {t}, {o}.",
                 f"On lit les chiffres de gauche à droite : {h}, {t}, {o}."),
               T(lang, f"So there are {h} hundreds, {t} tens and {o} ones.",
                 f"Donc il y a {h} centaines, {t} dizaines et {o} unités.")]
        ans = f"{h}, {t}, {o}"
    return question(stem, sol, ans, figure=fig, tier=tier)


@family("ten_more_less")
def ten_more_less(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    cap = grade_max(grade)
    if cap < 50:
        base = rng.randint(2, max(3, cap - 10))
        kind = rng.choice(["10m", "10l"])
    else:
        base = rng.randint(11, max(12, min(cap, 900) - 100))
        kind = rng.choice(["10m", "10l", "100m", "100l"] if tier >= 2 and grade != "G1" else ["10m", "10l"])
    if kind == "10m":
        ans_n, label = base + 10, T(lang, "10 more than", "10 de plus que")
        sol = [T(lang, "Adding 10 increases the tens digit by one.",
                 "Ajouter 10 augmente le chiffre des dizaines d'une unité."),
               T(lang, f"{base} + 10 = {ans_n}.", f"{base} + 10 = {ans_n}.")]
    elif kind == "10l":
        ans_n, label = base - 10, T(lang, "10 less than", "10 de moins que")
        sol = [T(lang, "Subtracting 10 decreases the tens digit by one.",
                 "Retirer 10 diminue le chiffre des dizaines d'une unité."),
               T(lang, f"{base} − 10 = {ans_n}.", f"{base} − 10 = {ans_n}.")]
    elif kind == "100m":
        ans_n, label = base + 100, T(lang, "100 more than", "100 de plus que")
        sol = [T(lang, "Adding 100 increases the hundreds digit by one.",
                 "Ajouter 100 augmente le chiffre des centaines d'une unité."),
               T(lang, f"{base} + 100 = {ans_n}.", f"{base} + 100 = {ans_n}.")]
    else:
        ans_n, label = base - 100, T(lang, "100 less than", "100 de moins que")
        sol = [T(lang, "Subtracting 100 decreases the hundreds digit by one.",
                 "Retirer 100 diminue le chiffre des centaines d'une unité."),
               T(lang, f"{base} − 100 = {ans_n}.", f"{base} − 100 = {ans_n}.")]
    stem = T(lang, f"What is {label} {base}?",
             f"Quel est le nombre {label} {base} ?")
    return question(stem, sol, str(ans_n), tier=tier)


@family("expanded_form")
def expanded_form(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 999 if grade in ("G2", "G3") else grade_max(grade)
    if hi < 100:
        return number_letters(rng, tier, lang, grade)
    n = rng.randint(11 if tier <= 2 else 101, min(hi, 999))
    h, t, o = n // 100, (n // 10) % 10, n % 10
    parts = [p for p in (h * 100, t * 10, o) if p]
    to_std = rng.random() < 0.5
    if to_std:
        expr = " + ".join(str(p) for p in parts)
        stem = T(lang, f"Write as a standard number: {expr}.",
                 f"Écris ce nombre en chiffres : {expr}.")
        sol = [T(lang, "Add the place-value parts together.",
                 "Additionne les valeurs de position."),
               T(lang, " + ".join(str(p) for p in parts) + f" = {n}.",
                 " + ".join(str(p) for p in parts) + f" = {n}.")]
        ans = str(n)
    else:
        expr = " + ".join(str(p) for p in parts)
        stem = T(lang, f"Write {n} in expanded form.",
                 f"Écris {n} sous forme décomposée.")
        sol = [T(lang, f"{n} = {h} hundred(s), {t} ten(s), {o} one(s).",
                 f"{n} = {h} centaine(s), {t} dizaine(s), {o} unité(s)."),
               T(lang, f"Expanded form: {expr}.",
                 f"Forme décomposée : {expr}.")]
        ans = expr
    return question(stem, sol, ans, tier=tier)


@family("order_big")
def order_big(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 999 if grade in ("G2", "G3") else grade_max(grade)
    k = 4 if tier <= 3 else 5
    lo = 10 if tier <= 2 else (100 if grade in ("G2", "G3") else 1000)
    if lo >= hi:
        lo = max(1, hi - k - 2)
    if hi - lo + 1 < k:
        lo = max(1, hi - k)
    nums = rng.sample(range(lo, hi + 1), k)
    direction = rng.choice(["asc", "desc"])
    guard = 0
    while True:
        ordered = sorted(nums, reverse=(direction == "desc"))
        if ordered != nums or guard > 6:
            break
        nums = rng.sample(range(lo, hi + 1), k)
        guard += 1
    stem = T(lang,
             "Class these numbers (small → large): " + ", ".join(str(n) for n in nums) + "."
             if direction == "asc" else
             "Class these numbers (large → small): " + ", ".join(str(n) for n in nums) + ".",
             "Classe ces nombres (petit → grand) : " + ", ".join(str(n) for n in nums) + "."
             if direction == "asc" else
             "Classe ces nombres (grand → petit) : " + ", ".join(str(n) for n in nums) + ".")
    sol = [T(lang, "Compare the hundreds, then the tens, then the ones.",
             "On compare les centaines, puis les dizaines, puis les unités."),
           T(lang, "The order is " + "; ".join(str(n) for n in ordered) + ".",
             "L'ordre est " + "; ".join(str(n) for n in ordered) + ".")]
    return question(stem, sol, "; ".join(str(n) for n in ordered), tier=tier)


@family("number_line_hops")
def number_line_hops(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    lo = 0
    hi = 50 if grade in ("KG", "G1") else (100 if grade == "G2" else 200)
    start = rng.randint(2, hi // 2)
    hop1 = rng.choice([2, 5, 10] if tier >= 2 else [1, 2, 5])
    hop2 = rng.choice([2, 5, 10]) if tier >= 3 else 0
    end = start + hop1 + hop2
    if end > hi:
        start = max(1, hi - hop1 - hop2 - 1)
        end = start + hop1 + hop2
    hops = [(start, start + hop1, f"+{hop1}")]
    if hop2:
        hops.append((start + hop1, end, f"+{hop2}"))
    fig = hop_line(lo, min(hi, end + 10), hops)
    if hop2:
        stem = T(lang,
                 f"Walk along the number line: start at {start}, advance by {hop1}, then advance by {hop2}. Where do you arrive?",
                 f"Marche sur la droite numérique : on part de {start}, on avance de {hop1}, puis de {hop2}. Où arrive-t-on ?")
        sol = [T(lang, f"First jump: {start} + {hop1} = {start + hop1}.",
                 f"Premier pas : {start} + {hop1} = {start + hop1}."),
               T(lang, f"Second jump: {start + hop1} + {hop2} = {end}.",
                 f"Second pas : {start + hop1} + {hop2} = {end}.")]
    else:
        stem = T(lang,
                 f"Walk along the number line: start at {start} and advance by {hop1}. Where do you arrive?",
                 f"Marche sur la droite numérique : on part de {start} et on avance de {hop1}. Où arrive-t-on ?")
        sol = [T(lang, f"Jump forward means adding: {start} + {hop1}.",
                 "Avancer, c'est additionner : " + str(start) + " + " + str(hop1) + "."),
               T(lang, f"You land on {end}.", f"On atterrit sur {end}.")]
    return question(stem, sol, str(end), figure=fig, tier=tier)


@family("riddle_digits")
def riddle_digits(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade in ("KG", "G1"):
        return number_riddle_kg(rng, tier, lang, grade)
    if grade in ("G2", "G3"):
        hi = 999
        n = rng.randint(101 if tier >= 2 else 11, hi)
    else:
        n = rng.randint(11, min(grade_max(grade), 9999))
    digits = [int(c) for c in str(n)]
    style = rng.randint(1, 3) if tier >= 2 else 1
    if style == 1 and len(digits) == 3:
        h, t, o = digits
        stem = T(lang,
                 f"A three-digit number has {h} in the hundreds place, {t} in the tens place and {o} in the ones place. What is the number?",
                 f"Un nombre à trois chiffres a {h} aux centaines, {t} aux dizaines et {o} aux unités. Quel est ce nombre ?")
        sol = [T(lang, f"Place each digit in its column: {h} | {t} | {o}.",
                 f"Place chaque chiffre dans sa colonne : {h} | {t} | {o}."),
               T(lang, f"Reading the columns gives {n}.",
                 f"En lisant les colonnes, on obtient {n}.")]
        ans = str(n)
    elif style == 2:
        s = sum(digits)
        stem = T(lang,
                 f"The digits of a number add up to {s}. The number has {len(digits)} digits and uses only the digits "
                 + ", ".join(str(d) for d in digits) + " exactly once. What is the number?",
                 f"Les chiffres d'un nombre ont pour somme {s}. Ce nombre a {len(digits)} chiffres et utilise exactement les chiffres "
                 + ", ".join(str(d) for d in digits) + " une fois chacun. Quel est ce nombre ?")
        sol = [T(lang, "Rebuild the number from its digits in the given order.",
                 "Reconstruis le nombre à partir de ses chiffres dans l'ordre donné."),
               T(lang, f"The digits in order give {n}, and { ' + '.join(str(d) for d in digits) } = {s}.",
                 f"Les chiffres dans l'ordre donnent {n}, et { ' + '.join(str(d) for d in digits) } = {s}.")]
        ans = str(n)
    else:
        tens, ones = digits[0], digits[1] if len(digits) > 1 else 0
        target = tens * 10 + ones
        other = (ones * 10 + tens) if ones > 0 else None
        stem = T(lang,
                 f"A two-digit number has {tens} as its tens digit and {ones} as its ones digit. "
                 f"Reversing its digits gives " + (f"{other}" if other else "a one-digit number") + ". What is the original number?",
                 f"Un nombre à deux chiffres a {tens} aux dizaines et {ones} aux unités. "
                 f"En inversant ses chiffres, on obtient " + (f"{other}" if other else "un nombre d'un chiffre") + ". Quel est ce nombre ?")
        sol = [T(lang, f"The tens digit is {tens} and the ones digit is {ones}, so the number is built as {tens} tens and {ones} ones.",
                 f"Le chiffre des dizaines vaut {tens} et celui des unités vaut {ones}, donc le nombre s'écrit {tens} dizaines et {ones} unités."),
               T(lang, f"Placing the digits gives {target}.",
                 f"En plaçant les chiffres, on obtient {target}.")]
        ans = str(target)
    return question(stem, sol, ans, tier=tier)


@family("digit_value")
def digit_value(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 9999 if tier >= 3 else 999
    n = rng.randint(101, hi)
    s = str(n)
    pos = rng.randrange(len(s))
    d = int(s[pos])
    power = 10 ** (len(s) - pos - 1)
    value = d * power
    place = [T(lang, "ones", "unités"), T(lang, "tens", "dizaines"),
             T(lang, "hundreds", "centaines"), T(lang, "thousands", "milliers")][len(s) - pos - 1]
    stem = T(lang,
             f"In the number {n}, what is the value of the digit {d} in the {place} place?",
             f"Dans le nombre {n}, quelle est la valeur du chiffre {d} dans les {place} ?")
    sol = [T(lang, f"The digit {d} sits in the {place} place, worth {power} per unit there.",
                 f"Le chiffre {d} est dans les {place}, qui valent {power} l'unité."),
           T(lang, f"{d} × {power} = {value}.", f"{d} × {power} = {value}.")]
    return question(stem, sol, str(value), tier=tier)


@family("count_range")
def count_range(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    lo = rng.randint(1, 50 if grade in ("G2", "G3") else 500)
    hi = lo + rng.choice([10, 20, 30, 50]) if tier <= 2 else lo + rng.choice([30, 50, 100])
    prop = rng.choice(["even", "odd"] if tier <= 2 else ["even", "odd", "multiple"])
    if prop == "even":
        cnt = len([x for x in range(lo, hi + 1) if x % 2 == 0])
        label = T(lang, "even numbers", "nombres pairs")
    elif prop == "odd":
        cnt = len([x for x in range(lo, hi + 1) if x % 2 == 1])
        label = T(lang, "odd numbers", "nombres impairs")
    else:
        m = rng.choice([3, 4, 5, 6, 7, 8, 9])
        cnt = len([x for x in range(lo, hi + 1) if x % m == 0])
        label = T(lang, f"multiples of {m}", f"multiples de {m}")
    stem = T(lang,
             f"How many {label} are there from {lo} to {hi} inclusive?",
             f"Combien de {label} y a-t-il de {lo} à {hi} compris ?")
    if prop in ("even", "odd"):
        total = hi - lo + 1
        sol = [T(lang, f"There are {total} whole numbers in the range.",
                         f"Il y a {total} entiers dans l'intervalle."),
               T(lang, f"Even and odd numbers alternate, so we take half of {total} — counting carefully gives {cnt}.",
                         f"Les pairs et les impairs s'alternent, on prend donc la moitié de {total} — en comptant bien : {cnt}.")]
    else:
        first = ((lo + m - 1) // m) * m
        sol = [T(lang, f"The first multiple of {m} in the range is {first}.",
                         f"Le premier multiple de {m} dans l'intervalle est {first}."),
               T(lang, f"The multiples are {first}, {first + m}, … up to {hi}; there are {cnt} of them.",
                         f"Les multiples sont {first}, {first + m}, … jusqu'à {hi} ; il y en a {cnt}.")]
    return question(stem, sol, str(cnt), tier=tier)


@family("word_names_1000")
def word_names_1000(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 1000 if grade in ("G2", "G3") else grade_max(grade)
    if hi < 100:
        n = rng.randint(1, max(2, hi))
    else:
        n = rng.choice([rng.randint(100, min(hi, 999)), rng.randint(11, 99)]) if tier >= 2 else rng.randint(11, min(hi, 999))
    if lang == "en":
        w = words_en(n)
        stem = f"How is {int_with_commas(n)} written in words?"
        sol = [f"Split {n} into its place-value parts.",
               f"{n} is written “{w}”."]
        ans = w
    else:
        w = words_fr(n)
        stem = f"Comment écrit-on {int_with_commas(n)} en lettres ?"
        sol = [f"Décompose {n} selon ses valeurs de position.",
               f"{n} s'écrit « {w} »."]
        ans = w
    return question(stem, sol, ans, tier=tier)


@family("round_place")
def round_place(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    cap = grade_max(grade)
    candidates = [t for t in (10, 100, 1000) if t // 10 + 2 <= min(cap, t * 9 - 1)]
    if not candidates:
        return before_after(rng, tier, lang, grade)
    target = rng.choice(candidates if grade != "G3" else [t for t in candidates if t <= 1000])
    n = rng.randint(target // 10 + 1, min(cap, target * 9 - 1))
    # avoid exact halfway ambiguity and the trivial "already a multiple" case
    r = int(round(n / target)) * target
    while n % target == 0 or n % target == target // 2:
        n = rng.randint(target // 10 + 1, target * 9 - 1)
        r = int(round(n / target)) * target
        if n % target != 0 and n % target != target // 2:
            break
    sol_last = T(lang,
                 f"Look at the digit right after the {target}s place: it decides to round up or down.",
                 f"Regarde le chiffre juste après les {target} : il décide d'arrondir au-dessus ou en dessous.")
    sol = [sol_last,
           T(lang, f"{n} is closer to {r} than to its neighbouring multiple of {target}.",
                         f"{n} est plus proche de {r} que du multiple de {target} voisin.")]
    stem = T(lang, f"Round {n} to the nearest {target}.",
                         f"Arrondis {n} au nombre entier le plus proche des {target}.")
    return question(stem, sol, str(r), tier=tier)


@family("even_odd_range")
def even_odd_range(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    lo = rng.randint(2, 40 if grade in ("G2", "G3") else 500)
    hi = lo + rng.choice([8, 10, 20])
    mode = rng.choice(["identify", "count"] if tier >= 2 else ["identify"])
    if mode == "identify":
        x = rng.randint(lo, hi)
        is_even = x % 2 == 0
        stem = T(lang, f"Is {x} even or odd? Explain how you know.",
                         f"{x} est-il pair ou impair ? Explique comment tu le sais.")
        sol = [T(lang, f"Look at the last digit of {x}.",
                         f"Regarde le dernier chiffre de {x}."),
               T(lang, f"{x} ends in {x % 10}, which is {'even' if is_even else 'odd'}, so {x} is {'even' if is_even else 'odd'}.",
                         f"{x} se termine par {x % 10}, qui est {'pair' if is_even else 'impair'}, donc {x} est {'pair' if is_even else 'impair'}.")]
        ans = T(lang, "even" if is_even else "odd", "pair" if is_even else "impair")
    else:
        cnt = len([v for v in range(lo, hi + 1) if v % 2 == 0])
        stem = T(lang, f"How many even numbers are there from {lo} to {hi} inclusive?",
                         f"Combien de nombres pairs y a-t-il de {lo} à {hi} compris ?")
        sol = [T(lang, f"Even numbers in the range start at {lo if lo % 2 == 0 else lo + 1} and increase by 2.",
                         f"Les pairs de l'intervalle commencent à {lo if lo % 2 == 0 else lo + 1} et augmentent de 2."),
               T(lang, f"Listing them and counting gives {cnt}.",
                         f"En les listant et en les comptant, on obtient {cnt}.")]
        ans = str(cnt)
    return question(stem, sol, ans, tier=tier)


@family("ordinal_position")
def ordinal_position(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    names = ["Adjo", "Kouassi", "Fatou", "Ibrahim", "Salif", "Nadège", "Marc",
             "Rokia", "Ismaël", "Clarisse"]
    k = rng.randint(5, len(names))
    lineup = names[:k]
    pos = rng.randint(1, k)
    if lang == "en":
        ordinal = ["first", "second", "third", "fourth", "fifth", "sixth",
                   "seventh", "eighth", "ninth", "tenth"][pos - 1]
        stem = (f"Children stand in a line: {', '.join(lineup)}. "
                f"Who is {ordinal} in the line?")
        sol = [f"Count the children from the front of the line.",
               f"Counting {pos} children from the front lands on {lineup[pos - 1]}."]
        ans = lineup[pos - 1]
    else:
        ordinal = ["premier", "deuxième", "troisième", "quatrième", "cinquième",
                   "sixième", "septième", "huitième", "neuvième", "dixième"][pos - 1]
        stem = (f"Des enfants sont rangés ainsi : {', '.join(lineup)}. "
                f"Qui est {ordinal} de la ligne ?")
        sol = [f"On compte les enfants à partir du début de la ligne.",
               f"En comptant {pos} enfants depuis le début, on tombe sur {lineup[pos - 1]}."]
        ans = lineup[pos - 1]
    return question(stem, sol, ans, tier=tier)


# ---------------------------------------------------------------------------
# Grade 2/3 operations
# ---------------------------------------------------------------------------

@family("compare_expr")
def compare_expr(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 20 if grade == "KG" else (10 if grade == "G1" else min(grade_max(grade), 300 if grade == "G2" else 1000))
    style = rng.randint(1, 3) if tier >= 2 else 1
    if style == 1:
        a1 = rng.randint(2, max(3, hi // 2))
        a2 = rng.randint(2, max(3, hi // 2))
        b = rng.randint(1, max(2, hi // 3))
        left, right = a1 + b, a2 + b
        expr1, expr2 = f"{a1} + {b}", f"{a2} + {b}"
    elif style == 2:
        a1 = rng.randint(3, max(4, hi // 2))
        a2 = rng.randint(1, max(2, a1 - 1))
        b = rng.randint(2, max(3, hi // 4))
        left, right = a1 - b, a2 + b
        expr1, expr2 = f"{a1} − {b}", f"{a2} + {b}"
    else:
        k = rng.randint(2, 6)
        a = rng.randint(2, max(3, hi // (k + 1)))
        b = rng.randint(2, max(3, hi // (k + 1)))
        left, right = a * k, b * k
        expr1, expr2 = f"{a} × {k}", f"{b} × {k}"
    op = ">" if left > right else ("<" if left < right else "=")
    stem = T(lang,
             f"Compare the two expressions: {expr1} $\\square$ {expr2}. Write $>$, $<$ or $=$.",
             f"Compare les deux expressions : {expr1} $\\square$ {expr2}. Écris $>$, $<$ ou $=$.")
    sol = [
        T(lang, f"Evaluate each side: {expr1} = {left} and {expr2} = {right}.",
               f"Calcule chaque membre : {expr1} = {left} et {expr2} = {right}."),
        T(lang, f"Since {left} is {'greater than' if left > right else ('smaller than' if left < right else 'equal to')} {right}, the sign is {op}.",
               f"Comme {left} est {'plus grand que' if left > right else ('plus petit que' if left < right else 'égal à')} {right}, le signe est {op}."),
    ]
    return question(stem, sol, op, tier=tier)


@family("add_three")
def add_three(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade == "G1":
        nums = [rng.randint(1, 4) for _ in range(3)]
        while sum(nums) > 10:
            nums = [rng.randint(1, 4) for _ in range(3)]
    else:
        nums = [rng.randint(12, 59) for _ in range(3)]
        if tier >= 3:
            nums = [rng.randint(25, 89) for _ in range(3)]
    total = sum(nums)
    stem = T(lang, "Calculate: " + " + ".join(str(n) for n in nums) + ".",
             "Calcule : " + " + ".join(str(n) for n in nums) + ".")
    sol = [T(lang, "Add the first two numbers, then add the third.",
             "Additionne les deux premiers nombres, puis le troisième."),
           T(lang, f"{nums[0]} + {nums[1]} = {nums[0] + nums[1]}, then {nums[0] + nums[1]} + {nums[2]} = {total}.",
             f"{nums[0]} + {nums[1]} = {nums[0] + nums[1]}, puis {nums[0] + nums[1]} + {nums[2]} = {total}.")]
    return question(stem, sol, str(total), tier=tier)


@family("vertical_fill")
def vertical_fill(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    kind = rng.choice(["add", "sub"])
    if grade == "G1":
        a, b = rng.randint(2, 8), rng.randint(1, 5)
        if kind == "sub" and b > a:
            a, b = b, a
    elif grade == "G2":
        a = rng.randint(21, 89)
        b = rng.randint(11, min(99 - a, 60)) if kind == "add" else rng.randint(11, a - 1)
        if kind == "add" and a + b > 99:
            a, b = 45, 34
    else:
        a = rng.randint(101, 799)
        b = rng.randint(51, min(199, a - 1)) if kind == "sub" else rng.randint(101, min(199, 999 - a))
    res = a + b if kind == "add" else a - b
    # hide one digit of the result
    rs = str(res)
    hide = rng.randrange(len(rs))
    shown = list(rs)
    shown[hide] = "□"
    sym = "+" if kind == "add" else "−"
    stem = T(lang,
             f"In this calculation one digit of the result is hidden. Find it.\n{a}\n{sym} {b}\n—————\n{''.join(shown)}",
             f"Dans ce calcul, un chiffre du résultat est caché. Trouve-le.\n{a}\n{sym} {b}\n—————\n{''.join(shown)}")
    place = 10 ** (len(rs) - hide - 1)
    sol = [T(lang, f"Compute the full result first: {a} {sym} {b} = {res}.",
             f"Calcule d'abord le résultat complet : {a} {sym} {b} = {res}."),
           T(lang, f"The hidden digit is in the {'ones' if place == 1 else ('tens' if place == 10 else 'hundreds')} place: it is {int(rs[hide])}.",
             f"Le chiffre caché est dans les {'unités' if place == 1 else ('dizaines' if place == 10 else 'centaines')} : c'est {int(rs[hide])}.")]
    return question(stem, sol, rs[hide], tier=tier)


@family("make_target")
def make_target(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    hi = 100 if grade in ("G2", "G3") else grade_max(grade)
    if hi < 30:
        target = rng.randint(max(4, hi // 2), hi)
    else:
        target = rng.randint(30, hi) if tier >= 2 else rng.randint(10, hi)
    x = rng.randint(3, target - 3)
    y = target - x
    mode = rng.choice(["add", "sub"] if tier >= 3 else ["add"])
    if mode == "add":
        stem = T(lang, f"Complete the number sentence: {x} + □ = {target}.",
                 f"Complète la phrase numérique : {x} + □ = {target}.")
        sol = [T(lang, f"The missing addend makes the total {target}.",
                 "Le nombre manquant complète le total " + str(target) + "."),
               T(lang, f"{target} − {x} = {y}, so the box holds {y}.",
                 f"{target} − {x} = {y}, donc la case contient {y}.")]
        ans = str(y)
    else:
        stem = T(lang, f"Complete the number sentence: {target} − □ = {x}.",
                 f"Complète la phrase numérique : {target} − □ = {x}.")
        sol = [T(lang, f"The missing part taken away leaves {x}.",
                 f"La partie retirée laisse {x}."),
               T(lang, f"{target} − {x} = {y}, so the box holds {y}.",
                 f"{target} − {x} = {y}, donc la case contient {y}.")]
        ans = str(y)
    return question(stem, sol, ans, tier=tier)


@family("sub_vertical")
def sub_vertical(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    borrow = tier >= 2 and grade != "G1"
    if grade == "G1":
        a = rng.randint(3, 10)
        b = rng.randint(1, a - 1)
    elif grade == "G2":
        while True:
            if borrow:
                a = rng.randint(41, 98)
                if a % 10 == 9:
                    continue
                b = rng.randint(12, a - 1)
                if b < a and (a % 10) < (b % 10):
                    break
            else:
                a = rng.randint(31, 99)
                b = rng.randint(5, max(6, a - 20))
                if b < a and (a % 10) >= (b % 10):
                    break
    else:
        a = rng.randint(201, 999)
        b = rng.randint(51, a - 51)
    diff = a - b
    needs_borrow = (a % 10) < (b % 10)
    stem = T(lang, f"Calculate: {a} − {b}.", f"Soustrais : {a} − {b}.")
    sol = [
        T(lang, "Subtract the units first; regroup a ten if needed.",
           "On soustrait d'abord les unités ; on emprunte une dizaine si besoin.")
        if needs_borrow else
        T(lang, "Subtract the units column, then the tens column.",
           "On soustrait la colonne des unités, puis celle des dizaines."),
        T(lang, f"{a} − {b} = {diff}.", f"{a} − {b} = {diff}."),
    ]
    return question(stem, sol, str(diff), tier=tier)


@family("sub_zero_ones")
def sub_zero_ones(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade == "G1":
        a = rng.randint(5, 10)
        b = rng.randint(1, a - 1)
    else:
        # ones digit of the subtrahend is 0 or 1 (the AOC's special cases)
        a = rng.randint(45, 99)
        candidates = [t for t in range(10, a) if t % 10 in (0, 1)]
        b = rng.choice(candidates)
    diff = a - b
    ones = b % 10
    stem = T(lang, f"Calculate carefully: {a} − {b}.",
             f"Calcule avec attention : {a} − {b}.")
    sol = [T(lang, f"The ones digit of {b} is {ones}, so we must check the ones column carefully "
                   f"({'regrouping' if a % 10 < ones else 'no regrouping needed'}).",
             f"Le chiffre des unités de {b} est {ones}, il faut donc vérifier la colonne des unités "
             f"({'on regroupe' if a % 10 < ones else 'sans regrouper'})."),
           T(lang, f"{a} − {b} = {diff}.", f"{a} − {b} = {diff}.")]
    return question(stem, sol, str(diff), tier=tier)


@family("add_chain_ops")
def add_chain_ops(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade in ("KG", "G1"):
        return add_chain_small(rng, tier, lang, grade)
    hi = 100 if grade == "G2" else (1000 if grade == "G3" else grade_max(grade))
    a = rng.randint(20, hi // 4)
    b = rng.randint(5, hi // 5)
    c = rng.randint(3, min(b + 10, hi // 6))
    res = a + b - c
    if res < 0:
        a, b, c = 50, 10, 5
        res = a + b - c
    stem = T(lang, f"Calculate: {a} + {b} − {c}.",
             f"Fais le calcul : {a} + {b} − {c}.")
    sol = [T(lang, f"Work from left to right: first {a} + {b} = {a + b}.",
             f"On travaille de gauche à droite : d'abord {a} + {b} = {a + b}."),
           T(lang, f"Then {a + b} − {c} = {res}.",
             f"Puis {a + b} − {c} = {res}.")]
    return question(stem, sol, str(res), tier=tier)


@family("sub_chain_ops")
def sub_chain_ops(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade in ("KG", "G1"):
        return count_back(rng, tier, lang, grade)
    hi = 100 if grade == "G2" else (1000 if grade == "G3" else grade_max(grade))
    a = rng.randint(50, hi)
    b = rng.randint(5, a // 3)
    c = rng.randint(3, max(4, a // 6))
    res = a - b - c
    if res <= 0:
        a, b, c = 90, 10, 5
        res = a - b - c
    stem = T(lang, f"Calculate: {a} − {b} − {c}.",
             f"Fais le calcul : {a} − {b} − {c}.")
    sol = [T(lang, f"First {a} − {b} = {a - b}.", f"D'abord {a} − {b} = {a - b}."),
           T(lang, f"Then {a - b} − {c} = {res}.", f"Puis {a - b} − {c} = {res}.")]
    return question(stem, sol, str(res), tier=tier)


@family("story_multistep")
def story_multistep(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if grade in ("KG", "G1"):
        return story_small(rng, tier, lang, grade)
    hi = 100 if grade == "G2" else (1000 if grade in ("G3", "G5") else grade_max(grade))
    x = rng.randint(30, max(40, hi // 3))
    y = rng.randint(5, max(6, x // 3))
    z = rng.randint(4, max(5, x // 4))
    scenes = (
        [
            ("At the school canteen, {x} plates were used at the first service and {y} at the second. "
             "Then {z} plates were washed away for repair. How many plates are still in use?",
             "First service: {x} plates. Second service: {y} plates → {x} + {y} = {t}.",
             "Then {z} leave: {t} − {z} = {r}."),
            ("A reading club finished {x} pages on Monday, {y} pages on Tuesday and then reviewed {z} pages. "
             "How many pages did they read in total before the review?",
             "Monday {x} + Tuesday {y} = {t} pages.",
             "The {z} reviewed pages are counted too: {t} + {z} = {r}."),
            ("The market stall received {x} mangoes in the morning and {y} in the afternoon. "
             "It sold {z} mangoes before closing. How many mangoes remain?",
             "Morning {x} + afternoon {y} = {t} mangoes.",
             "Selling {z}: {t} − {z} = {r} mangoes remain."),
        ] if lang == "en" else
        [
            ("Au cantinier, {x} assiettes ont été utilisées au premier service et {y} au second. "
             "Ensuite {z} assiettes sont parties à la réparation. Combien d'assiettes sont encore en service ?",
             "Premier service : {x} assiettes. Second service : {y} assiettes → {x} + {y} = {t}.",
             "Ensuite {z} partent : {t} − {z} = {r}."),
            ("Un club de lecture a lu {x} pages lundi, {y} pages mardi, puis a révisé {z} pages. "
             "Combien de pages ont-ils lues en tout avant la révision ?",
             "Lundi {x} + mardi {y} = {t} pages.",
             "Les {z} pages révisées sont aussi comptées : {t} + {z} = {r}."),
            ("Le étal du marché a reçu {x} mangues le matin et {y} l'après-midi. "
             "Il a vendu {z} mangues avant la fermeture. Combien de mangues restent-elles ?",
             "Matin {x} + après-midi {y} = {t} mangues.",
             "En vendant {z} : {t} − {z} = {r} mangues restent."),
        ]
    )
    tpl = rng.choice(scenes)
    mode = rng.choice(["sum_then_remove", "sum_then_add"] if tier >= 3 else ["sum_then_remove", "sum_then_add"])
    if mode == "sum_then_remove":
        t = x + y
        r = t - z
        stem = tpl[0].format(x=x, y=y, z=z)
        sol = [tpl[1].format(x=x, y=y, t=t, z=z, r=r),
               tpl[2].format(x=x, y=y, t=t, z=z, r=r)]
    else:
        t = x + y
        r = t + z
        base = tpl[0].format(x=x, y=y, z=z)
        # flip the last operation by rewording
        if lang == "en":
            stem = base.replace(f"Then {z} plates were washed away for repair.",
                                f"Then {z} more plates arrived from the store.")\
                       .replace(f"and then reviewed {z} pages",
                                f"and then read {z} more pages")\
                       .replace(f"It sold {z} mangoes before closing",
                                f"It received {z} more mangoes from a farm")
            sol = [tpl[1].format(x=x, y=y, t=t, z=z, r=r),
                   f"Adding the extra {z}: {t} + {z} = {r}."]
        else:
            stem = base.replace(f"Ensuite {z} assiettes sont parties à la réparation.",
                                f"Ensuite {z} assiettes sont arrivées du magasin.")\
                       .replace(f"puis a révisé {z} pages",
                                f"puis a lu {z} pages de plus")\
                       .replace(f"Il a vendu {z} mangues avant la fermeture",
                                f"Il a reçu {z} mangues d'une ferme")
            sol = [tpl[1].format(x=x, y=y, t=t, z=z, r=r),
                   f"On ajoute les {z} de plus : {t} + {z} = {r}."]
        assert "{" not in stem, stem
    return question(stem, sol, str(r), tier=tier)


@family("decompose_recompose")
def decompose_recompose(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    n = rng.randint(101, 999)
    h, t, o = n // 100, (n // 10) % 10, n % 10
    mode = rng.choice(["decompose", "recompose"] if tier >= 2 else ["decompose", "recompose"])
    if mode == "decompose":
        parts = [p for p in (h * 100, t * 10, o) if p]
        stem = T(lang, f"Décompose {n} en sommes de valeurs de position.",
                 f"Décompose {n} en sommes de valeurs de position.")
        sol = [T(lang, f"{n} contient {h} centaine(s), {t} dizaine(s) et {o} unité(s).",
                 f"{n} contient {h} centaine(s), {t} dizaine(s) et {o} unité(s)."),
               T(lang, " + ".join(str(p) for p in parts) + f" = {n}.",
                 " + ".join(str(p) for p in parts) + f" = {n}.")]
        ans = " + ".join(str(p) for p in parts)
    else:
        a = rng.randint(2, 8) * 100
        b = rng.randint(1, 9) * 10
        c = rng.randint(1, 9)
        total = a + b + c
        stem = T(lang, f"Recompose : {a} + {b} + {c} = ?",
                 f"Recompose : {a} + {b} + {c} = ?")
        sol = [T(lang, "On additionne d'abord les centaines, puis les dizaines, puis les unités.",
                 "On additionne d'abord les centaines, puis les dizaines, puis les unités."),
               T(lang, f"{a} + {b} + {c} = {total}.", f"{a} + {b} + {c} = {total}.")]
        ans = str(total)
    return question(stem, sol, ans, tier=tier)


@family("length_measure")
def length_measure(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["convert", "compare", "total"] if tier >= 2 else ["convert", "total"])
    if mode == "convert":
        m = rng.randint(1, 9)
        cm = rng.randint(0, 90)
        if lang == "en":
            stem = f"Express {m} m {cm} cm in centimetres."
            sol = [f"1 metre = 100 centimetres, so {m} m = {m * 100} cm.",
                   f"{m * 100} + {cm} = {m * 100 + cm} cm."]
            ans = f"{m * 100 + cm} cm"
        else:
            stem = f"Exprime {m} m {cm} cm en centimètres."
            sol = [f"1 mètre = 100 centimètres, donc {m} m = {m * 100} cm.",
                   f"{m * 100} + {cm} = {m * 100 + cm} cm."]
            ans = f"{m * 100 + cm} cm"
    elif mode == "compare":
        a_m, a_cm = rng.randint(1, 5), rng.randint(0, 90)
        b_m, b_cm = rng.randint(1, 5), rng.randint(0, 90)
        A, B = a_m * 100 + a_cm, b_m * 100 + b_cm
        big = "A" if A > B else "B"
        if lang == "en":
            stem = (f"Rope A measures {a_m} m {a_cm} cm. Rope B measures {b_m} m {b_cm} cm. "
                    f"Which rope is longer (answer A or B)?")
            sol = [f"Rope A = {A} cm, rope B = {B} cm.",
                   f"Since {A} {'>' if A > B else '<'} {B}, rope {big} is longer."]
        else:
            stem = (f"La corde A mesure {a_m} m {a_cm} cm. La corde B mesure {b_m} m {b_cm} cm. "
                    f"Quelle corde est la plus longue (réponds A ou B) ?")
            sol = [f"La corde A = {A} cm, la corde B = {B} cm.",
                   f"Comme {A} {'>' if A > B else '<'} {B}, la corde {big} est la plus longue."]
        ans = big
    else:
        x_m, x_cm = rng.randint(1, 4), rng.randint(0, 80)
        y_cm = rng.randint(10, 90)
        total = x_m * 100 + x_cm + y_cm
        if lang == "en":
            stem = (f"A string measures {x_m} m {x_cm} cm. Another string measures {y_cm} cm. "
                    f"What is their total length in centimetres?")
            sol = [f"First string = {x_m * 100 + x_cm} cm.",
                   f"{x_m * 100 + x_cm} + {y_cm} = {total} cm."]
            ans = f"{total} cm"
        else:
            stem = (f"Un fil mesure {x_m} m {x_cm} cm. Un autre fil mesure {y_cm} cm. "
                    f"Quelle est leur longueur totale en centimètres ?")
            sol = [f"Premier fil = {x_m * 100 + x_cm} cm.",
                   f"{x_m * 100 + x_cm} + {y_cm} = {total} cm."]
            ans = f"{total} cm"
    return question(stem, sol, ans, tier=tier)
