"""Middle-grade families: Grade 5, Grade 6, Grade 7 (EN + FR)."""

from __future__ import annotations

import random

from ..common import frac_text, question, words_en, words_fr
from .figures import (
    angle_figure, bar_chart, cone_iso, cube_iso, cuboid_iso, number_line,
    straight_angle_figure, venn2,
)
from . import family  # noqa: E402

from .early import NAMES_EN, NAMES_FR, T, grade_max


# ---------------------------------------------------------------------------
# Grade 5
# ---------------------------------------------------------------------------

@family("place_decimals")
def place_decimals(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["value", "read", "build"] if tier >= 2 else ["value", "build"])
    if mode == "value":
        n = round(rng.uniform(0.1, 99.9), 2)
        s = f"{n:.2f}".rstrip("0").rstrip(".")
        digits = s.replace(".", "")
        dot = s.index(".") if "." in s else len(s)
        pos = rng.randrange(len(digits))
        d = int(digits[pos])
        decimals = len(digits) - dot if "." in s else 0
        place_idx = len(digits) - pos - 1  # 0 = units going left; right of dot = 1,10,...
        if place_idx >= 0:
            power = 10 ** place_idx
            place = [T(lang, "ones", "unités"), T(lang, "tens", "dizaines"),
                     T(lang, "hundreds", "centaines"), T(lang, "thousands", "milliers")][min(place_idx, 3)]
            value = d * power
        else:
            k = -place_idx
            power = 10 ** -k
            place = [T(lang, "tenths", "dixièmes"), T(lang, "hundredths", "centièmes"),
                     T(lang, "thousandths", "millièmes")][min(k - 1, 2)]
            value = round(d * power, 6)
            ans = frac_text(d, 10 ** k, lang) if d else "0"
            stem = T(lang,
                     f"In the number {s}, what is the value of the digit {d} in the {place} place? (give a fraction)",
                     f"Dans le nombre {s}, quelle est la valeur du chiffre {d} dans les {place} ? (donne une fraction)")
            sol = [T(lang, f"The {place} place is worth {power} per unit.",
                             f"Les {place} valent {power} l'unité."),
                   T(lang, f"{d} × {power} = {ans}.", f"{d} × {power} = {ans}.")]
            return question(stem, sol, ans, tier=tier)
        stem = T(lang,
                 f"In the number {s}, what is the value of the digit {d} in the {place} place?",
                 f"Dans le nombre {s}, quelle est la valeur du chiffre {d} dans les {place} ?")
        sol = [T(lang, f"The {place} place is worth {power} per unit.",
                         f"Les {place} valent {power} l'unité."),
               T(lang, f"{d} × {power} = {value}.", f"{d} × {power} = {value}.")]
        return question(stem, sol, f"{value:g}", tier=tier)
    if mode == "read":
        n = round(rng.uniform(1, 9) + rng.uniform(0, 0.99), 2)
        while n == int(n):
            n = round(rng.uniform(1, 9) + rng.uniform(0.05, 0.95), 2)
        s = f"{n:.2f}"
        stem = T(lang, f"Write {s} in words.", f"Écris {s} en lettres.")
        w = words_en(int(n)) + " point " + " ".join(
            words_en(int(c)) for c in s.split(".")[1].rstrip("0")) if lang == "en" else words_fr(int(n)) + " virgule " + " ".join(
            words_fr(int(c)) for c in s.split(".")[1].rstrip("0"))
        sol = [T(lang, "Read the whole part first, then each decimal digit.",
                         "On lit d'abord la partie entière, puis chaque chiffre décimal."),
               T(lang, f"{s} is written “{w}”.", f"{s} s'écrit « {w} ».")]
        return question(stem, sol, w, tier=tier)
    a, b, c = rng.randint(1, 9), rng.randint(0, 9), rng.randint(0, 9)
    stem = T(lang,
             f"Build a number with {a} in the ones place, {b} in the tenths place and {c} in the hundredths place.",
             f"Construis un nombre ayant {a} aux unités, {b} aux dixièmes et {c} aux centièmes.")
    val = f"{a}.{b}{c}"
    sol = [T(lang, "Place each digit after the decimal point in order: tenths, then hundredths.",
                         "Place chaque chiffre après la virgule, dans l'ordre : dixièmes, puis centièmes."),
           T(lang, f"The number is {val}.", f"Le nombre est {val}.")]
    return question(stem, sol, val, tier=tier)


@family("factors_multiples")
def factors_multiples(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["factors", "multiple_check", "list_multiple"] if tier >= 2 else ["factors", "multiple_check"])
    if mode == "factors":
        pool = [36, 48, 56, 60, 72, 84, 90, 96, 100, 108, 120, 144]
        n = rng.choice(pool)
        fs = sorted(x for x in range(1, n + 1) if n % x == 0)
        stem = T(lang, f"List all the factors of {n}.",
                         f"Liste tous les diviseurs de {n}.")
        sol = [T(lang, f"Test each whole number up to √{n} and pair it with its partner.",
                         f"On teste chaque entier jusqu'à √{n} et on associe le couple correspondant."),
               T(lang, "The factors are " + ", ".join(str(x) for x in fs) + ".",
                         "Les diviseurs sont " + ", ".join(str(x) for x in fs) + ".")]
        return question(stem, sol, ", ".join(str(x) for x in fs), tier=tier)
    if mode == "multiple_check":
        n = rng.choice([7, 9, 12, 15, 18, 21, 24, 25, 28, 30])
        k = rng.randint(2, 9)
        cand = n * k
        wrong = cand + rng.choice([n, -n, n + 1, 2])
        pick = rng.choice([cand, wrong])
        stem = T(lang, f"Is {pick} a multiple of {n}? Answer yes or no.",
                         f"{pick} est-il un multiple de {n} ? Réponds par oui ou non.")
        ok = pick % n == 0
        sol = [T(lang, f"Divide {pick} by {n}.",
                         f"On divise {pick} par {n}."),
               T(lang, f"{pick} ÷ {n} = {pick / n:.4g}" + (", a whole number, so yes." if ok else
                          f", not a whole number ({pick} = {n} × {pick // n} + {pick % n}), so no.".replace("so no.", "so no.")),
                         f"{pick} ÷ {n} = {pick / n:.4g}" + (", entier, donc oui." if ok else
                          f", pas entier ({pick} = {n} × {pick // n} + {pick % n}), donc non."))]
        return question(stem, sol, T(lang, "yes" if ok else "no", "oui" if ok else "non"), tier=tier)
    n = rng.choice([6, 8, 12, 15, 20])
    k = rng.randint(3, 6)
    stem = T(lang, f"Write the first {k} multiples of {n} in order.",
                         f"Écris les {k} premiers multiples de {n} dans l'ordre.")
    mults = [n * i for i in range(1, k + 1)]
    sol = [T(lang, f"Multiples are obtained by repeated addition of {n}.",
                         f"Les multiples s'obtiennent en ajoutant {n} successivement."),
           T(lang, " → ".join(str(m) for m in mults) + ".", " → ".join(str(m) for m in mults) + ".")]
    return question(stem, sol, ", ".join(str(m) for m in mults), tier=tier)


@family("decimal_ops")
def decimal_ops(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["add", "sub", "money"] if tier >= 2 else ["add", "money"])
    if mode == "money":
        a = rng.randint(3, 45) * 50
        b = rng.randint(2, 25) * 50
        if tier >= 3 and rng.random() < 0.5:
            stem = T(lang, f"A notebook costs {a} FCFA and a ruler costs {b} FCFA. What is the total cost in FCFA?",
                             f"Un cahier coûte {a} FCFA et une règle coûte {b} FCFA. Quel est le coût total en FCFA ?")
            res = a + b
            sol = [T(lang, "Add the two prices column by column.",
                             "On additionne les deux prix colonne par colonne."),
                   T(lang, f"{a} + {b} = {res} FCFA.",
                             f"{a} + {b} = {res} FCFA.")]
            return question(stem, sol, str(res), tier=tier)
        stem = T(lang, f"You have {a} FCFA. You spend {b} FCFA. How much is left?",
                         f"Tu as {a} FCFA. Tu dépenses {b} FCFA. Combien te reste-t-il ?")
        res = a - b
        sol = [T(lang, "Subtract the amount spent from the amount owned.",
                         "On retire la dépense de la somme possédée."),
               T(lang, f"{a} − {b} = {res} FCFA.",
                         f"{a} − {b} = {res} FCFA.")]
        return question(stem, sol, str(res), tier=tier)
    places = rng.choice([1, 2])
    a = round(rng.uniform(1, 80), places)
    b = round(rng.uniform(1, 40), places)
    if mode == "add":
        res = round(a + b, places)
        stem = T(lang, f"Calculate: {a} + {b}.", f"Additionne : {a} + {b}.")
        sol = [T(lang, "Line up the decimal points and add.",
                         "On aligne les virgules et on additionne."),
               T(lang, f"{a} + {b} = {res}.", f"{a} + {b} = {res}.")]
    else:
        if b > a:
            a, b = b, a
        res = round(a - b, places)
        stem = T(lang, f"Calculate: {a} − {b}.", f"Soustrais : {a} − {b}.")
        sol = [T(lang, "Line up the decimal points and subtract.",
                         "On aligne les virgules et on soustrait."),
               T(lang, f"{a} − {b} = {res}.", f"{a} − {b} = {res}.")]
    return question(stem, sol, f"{res:g}", tier=tier)


@family("fraction_basics")
def fraction_basics(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["of_amount", "simplify", "compare"] if tier >= 3 else ["of_amount", "simplify"])
    if mode == "of_amount":
        d = rng.choice([2, 3, 4, 5, 6, 8])
        n = rng.randint(1, d - 1)
        amount = d * rng.randint(3, 15)
        res = amount * n // d
        ctx = rng.choice(["pupils", "shells", "seats"]) if lang == "en" else ["élèves", "coquillages", "places"]
        word = rng.choice(ctx)
        stem = T(lang,
                 f"In a group of {amount} {word}, {n}/{d} take part in a game. How many {word} take part?",
                 f"Dans un groupe de {amount} {word}, {n}/{d} participent à un jeu. Combien de {word} participent ?")
        sol = [T(lang, f"Find {n}/{d} of {amount}: first divide by {d}, then multiply by {n}.",
                         f"Trouve {n}/{d} de {amount} : d'abord on divise par {d}, puis on multiplie par {n}."),
               T(lang, f"{amount} ÷ {d} = {amount // d}, and {amount // d} × {n} = {res}.",
                         f"{amount} ÷ {d} = {amount // d}, et {amount // d} × {n} = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    if mode == "simplify":
        d = rng.choice([6, 8, 9, 10, 12, 14, 15, 16, 18, 20, 24])
        g = rng.choice([x for x in range(2, d) if d % x == 0])
        n = rng.choice([x for x in range(1, d) if x % g == 0 and x < d])
        if n >= d:
            n = g
        res_n, res_d = n // g, d // g
        if res_d == 1:
            res_n, res_d = 1, 2
        stem = T(lang, f"Simplify the fraction {n}/{d}.",
                         f"Simplifie la fraction {n}/{d}.")
        sol = [T(lang, f"Divide the numerator and denominator by their highest common factor.",
                         "On divise le numérateur et le dénominateur par leur plus grand commun diviseur."),
               T(lang, f"{n}/{d} = {res_n}/{res_d} in simplest form.",
                         f"{n}/{d} = {res_n}/{res_d} sous la forme irréductible.")]
        return question(stem, sol, f"{res_n}/{res_d}", tier=tier)
    a_n, a_d = rng.sample([2, 3, 4, 5, 6, 8, 10, 12], 2)
    b_n, b_d = rng.sample([2, 3, 4, 5, 6, 8, 10, 12], 2)
    A, B = a_n / a_d, b_n / b_d
    pick = "A" if A > B else "B"
    stem = T(lang,
             f"Which is larger: A = {a_n}/{a_d} or B = {b_n}/{b_d}? Answer A or B.",
             f"Lequel est le plus grand : A = {a_n}/{a_d} ou B = {b_n}/{b_d} ? Réponds A ou B.")
    sol = [T(lang, f"Give both fractions the same denominator ({a_d * b_d}).",
                         f"On donne le même dénominateur aux deux fractions ({a_d * b_d})."),
           T(lang, f"A = {a_n * b_d}/{a_d * b_d} and B = {b_n * a_d}/{a_d * b_d}, so the larger one is {pick}.",
                         f"A = {a_n * b_d}/{a_d * b_d} et B = {b_n * a_d}/{a_d * b_d}, donc le plus grand est {pick}.")]
    return question(stem, sol, pick, tier=tier)


@family("mult_div_story")
def mult_div_story(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["mul", "div_equal", "div_remainder"] if tier >= 2 else ["mul", "div_equal"])
    rows = rng.randint(4, 12)
    per = rng.randint(3, 9)
    if mode == "mul":
        if lang == "en":
            stem = (f"The school garden has {rows} rows of {per} maize plants each. "
                    f"How many maize plants are there altogether?")
            sol = [f"{rows} rows × {per} plants per row.",
                   f"{rows} × {per} = {rows * per} plants."]
            ans = str(rows * per)
        else:
            stem = (f"L'école a {rows} rangées de {per} plants de maïs chacune. "
                    f"Combien de plants de maïs y a-t-il en tout ?")
            sol = [f"{rows} rangées × {per} plants par rangée.",
                   f"{rows} × {per} = {rows * per} plants."]
            ans = str(rows * per)
    elif mode == "div_equal":
        total = rows * per + rng.randint(0, per - 1)
        groups = rng.choice([4, 5, 6, 7, 8])
        while total % groups != 0:
            groups = rng.choice([4, 5, 6, 7, 8])
            total = rng.randint(groups * 3, groups * 15)
        if lang == "en":
            stem = (f"{total} exercise books are shared equally among {groups} groups. "
                    f"How many books does each group receive?")
            sol = [f"Sharing equally means division: {total} ÷ {groups}.",
                   f"{total} ÷ {groups} = {total // groups} books per group."]
            ans = str(total // groups)
        else:
            stem = (f"{total} cahiers sont partagés également entre {groups} groupes. "
                    f"Combien de cahiers chaque groupe reçoit-il ?")
            sol = [f"Partager également, c'est diviser : {total} ÷ {groups}.",
                   f"{total} ÷ {groups} = {total // groups} cahiers par groupe."]
            ans = str(total // groups)
    else:
        total = rng.randint(40, 200)
        groups = rng.randint(5, 12)
        if lang == "en":
            stem = (f"{total} beads are packed into bags of {groups}. "
                    f"How many beads are left over, and how many full bags?")
            sol = [f"Divide to find the number of bags: {total} ÷ {groups} = {total // groups} r {total % groups}.",
                   f"There are {total // groups} full bags and {total % groups} beads left over."]
            ans = f"{total // groups} bags, {total % groups} left"
        else:
            stem = (f"{total} perles sont mises dans des sachets de {groups}. "
                    f"Combien de sachets pleins et combien de perles reste-t-il ?")
            sol = [f"On divise : {total} ÷ {groups} = {total // groups} reste {total % groups}.",
                   f"Il y a {total // groups} sachets pleins et {total % groups} perles restantes."]
            ans = f"{total // groups} sachets, {total % groups} restantes"
    return question(stem, sol, ans, tier=tier)


@family("percent_basics")
def percent_basics(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["of", "change", "is_what"] if tier >= 2 else ["of", "change"])
    if mode == "of":
        p = rng.choice([5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80])
        base = rng.choice([80, 120, 160, 200, 240, 300, 400, 500])
        res = base * p // 100
        stem = T(lang, f"What is {p}% of {base}?",
                         f"Combien fait {p} % de {base} ?")
        sol = [T(lang, f"{p}% = {p}/100, so multiply {base} by {p}/100.",
                         f"{p} % = {p}/100, on multiplie donc {base} par {p}/100."),
               T(lang, f"{base} × {p}/100 = {res}.", f"{base} × {p}/100 = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    if mode == "change":
        p = rng.choice([10, 20, 25, 50])
        base = rng.choice([200, 400, 600, 800, 1000])
        res = base + base * p // 100
        stem = T(lang, f"A number increases by {p}%. The original number is {base}. What is the new number?",
                         f"Un nombre augmente de {p} %. Le nombre de départ est {base}. Quel est le nouveau nombre ?")
        sol = [T(lang, f"Increase = {base} × {p}/100 = {base * p // 100}.",
                         f"Augmentation = {base} × {p}/100 = {base * p // 100}."),
               T(lang, f"{base} + {base * p // 100} = {res}.",
                         f"{base} + {base * p // 100} = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    p = rng.choice([10, 20, 25, 50])
    res = rng.choice([30, 50, 60, 80, 120, 150])
    base = res * 100 // p
    stem = T(lang, f"{base} is {p}% of which number?",
                         f"{base} représente {p} % de quel nombre ?")
    sol = [T(lang, f"Let the number be x: {p}/100 × x = {base}.",
                         f"Soit x le nombre : {p}/100 × x = {base}."),
           T(lang, f"x = {base} × 100/{p} = {base * 100 // p}.",
                         f"x = {base} × 100/{p} = {base * 100 // p}.")]
    return question(stem, sol, str(base * 100 // p), tier=tier)


# ---------------------------------------------------------------------------
# Grade 6
# ---------------------------------------------------------------------------

@family("lcm_hcf")
def lcm_hcf(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["hcf", "lcm"] if tier >= 3 else ["hcf", "lcm"])
    pairs = [(12, 18), (15, 20), (24, 36), (8, 12), (9, 15), (14, 21),
             (16, 24), (18, 30), (20, 30), (21, 28), (45, 60), (36, 48),
             (10, 15), (12, 30), (18, 24), (22, 33), (26, 39), (28, 42),
             (32, 48), (33, 44), (40, 55), (44, 66), (50, 70), (54, 72),
             (56, 84), (60, 84), (63, 84), (66, 99), (70, 90), (72, 96),
             (75, 100), (78, 104), (80, 120), (85, 102), (88, 110), (90, 120),
             (96, 120), (100, 125), (105, 135), (110, 130)]
    a, b = rng.choice(pairs)
    if mode == "hcf":
        import math
        r = math.gcd(a, b)
        stem = T(lang, f"What is the greatest common divisor of {a} and {b}?",
                         f"Quel est le plus grand commun diviseur de {a} et {b} ?")
        sol = [T(lang, f"Prime-factorise: {a} = {' × '.join(map(str, _pf(a)))}, {b} = {' × '.join(map(str, _pf(b)))}.",
                         f"Décomposition : {a} = {' × '.join(map(str, _pf(a)))}, {b} = {' × '.join(map(str, _pf(b)))}."),
               T(lang, f"Take the common primes with their smallest powers: HCF = {r}.",
                         f"On prend les facteurs communs avec la plus petite puissance : PGCD = {r}.")]
        return question(stem, sol, str(r), tier=tier)
    r = a * b // __import__("math").gcd(a, b)
    stem = T(lang, f"What is the smallest positive number that is a multiple of both {a} and {b}?",
                     f"Quel est le plus petit commun multiple de {a} et {b} ?")
    sol = [T(lang, f"Use LCM = (a × b) ÷ HCF with HCF = {__import__('math').gcd(a, b)}.",
                     f"On utilise PPCM = (a × b) ÷ PGCD avec PGCD = {__import__('math').gcd(a, b)}."),
           T(lang, f"({a} × {b}) ÷ {__import__('math').gcd(a, b)} = {r}.",
                     f"({a} × {b}) ÷ {__import__('math').gcd(a, b)} = {r}.")]
    return question(stem, sol, str(r), tier=tier)


def _pf(n: int) -> list[int]:
    out, d = [], 2
    while d * d <= n:
        while n % d == 0:
            out.append(d)
            n //= d
        d += 1
    if n > 1:
        out.append(n)
    return out


@family("prime_factor")
def prime_factor(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    n = rng.choice([60, 72, 84, 90, 96, 100, 108, 120, 126, 144, 180, 210, 240, 360])
    fs = _pf(n)
    stem = T(lang, f"Which primes, multiplied together, give {n}? Write the full product.",
                     f"Quels facteurs premiers, multipliés entre eux, donnent {n} ? Écris le produit complet.")
    prod = " × ".join(str(x) for x in fs)
    sol = [T(lang, "Divide n by its smallest prime factor repeatedly.".replace("n", str(n)),
                     f"On divise successivement {n} par ses plus petits facteurs premiers."),
           T(lang, f"{prod} = {n}.", f"{prod} = {n}.")]
    return question(stem, sol, prod, tier=tier)


@family("signed_ops")
def signed_ops(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if tier <= 2:
        a, b = rng.randint(-15, -2), rng.randint(1, 15)
        op = rng.choice(["+", "−"])
        if op == "+":
            res = a + b
            expr = f"{a} + {b}"
        else:
            res = a - b
            expr = f"{a} − {b}"
    else:
        k = 4 if tier == 3 else 5
        terms = []
        for _ in range(k):
            v = rng.randint(-20, 20)
            while v == 0:
                v = rng.randint(-20, 20)
            terms.append(v)
        expr = f"{terms[0]}"
        res = terms[0]
        for v in terms[1:]:
            sign = rng.choice(["+", "−"])
            expr += f" {sign} {abs(v)}"
            res += abs(v) if sign == "+" else -abs(v)
    stem = T(lang, f"Simplify: {expr}.", f"Fais le calcul : {expr}.")
    sol = [T(lang, "Group the positive terms and the negative terms separately.",
                         "On regroupe séparément les termes positifs et négatifs."),
           T(lang, f"{expr} = {res}.", f"{expr} = {res}.")]
    return question(stem, sol, str(res), tier=tier)


@family("story_signed")
def story_signed(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    depth0 = rng.randint(10, 60)
    down = rng.randint(5, 30)
    up = rng.randint(5, 30)
    final = depth0 + down - up
    if lang == "en":
        stem = (f"A diver starts {depth0} m below the surface. She goes {down} m deeper, "
                f"then rises {up} m. What is her depth now (below the surface)?")
        sol = [f"Going deeper adds to the depth: {depth0} + {down} = {depth0 + down} m.",
               f"Then rising subtracts: {depth0 + down} − {up} = {final} m below the surface."]
    else:
        stem = (f"Un plongeur se trouve à {depth0} m sous la surface. Il descend encore de {down} m, "
                f"puis remonte de {up} m. Quelle est maintenant sa profondeur (sous la surface) ?")
        sol = [f"Descendre ajoute à la profondeur : {depth0} + {down} = {depth0 + down} m.",
               f"Ensuite remonter retire : {depth0 + down} − {up} = {final} m sous la surface."]
    return question(stem, sol, str(final) + " m", tier=tier)


@family("signed_chain")
def signed_chain(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    k = 4 if tier <= 3 else 5
    nums = [rng.randint(-12, 12) for _ in range(k)]
    while all(n == 0 for n in nums):
        nums = [rng.randint(-12, 12) for _ in range(k)]
    expr = " + ".join(f"({n})" if n < 0 else str(n) for n in nums)
    res = sum(nums)
    stem = T(lang, f"Evaluate: {expr}.", f"Calcule : {expr}.")
    sol = [T(lang, "Add the numbers from left to right, keeping their signs.",
                         "On additionne de gauche à droite en gardant les signes."),
           T(lang, f"{expr} = {res}.", f"{expr} = {res}.")]
    return question(stem, sol, str(res), tier=tier)


@family("roots")
def roots(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    perfect_sq = [4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225,
                  256, 289, 324, 361, 400, 441, 484, 529, 576, 625, 676, 729,
                  784, 841, 900, 961, 1024, 1089, 1156, 1225, 1296, 1369,
                  1444, 1521, 1600, 1681, 1764, 1849, 1936, 2025, 2116, 2209,
                  2304, 2401, 2500]
    perfect_cu = [8, 27, 64, 125, 216, 343, 512, 729, 1000, 1331, 1728, 2197,
                  2744, 3375, 4096, 4913, 5832, 6859, 8000]
    mode = rng.choice(["square", "cube"] if tier >= 2 else ["square", "square", "cube"])
    if mode == "square":
        n = rng.choice(perfect_sq)
        r = int(n ** 0.5)
        stem = T(lang, f"What is √{n}?",
                         f"Calcule √{n}.")
        sol = [T(lang, f"Ask: which whole number multiplied by itself gives {n} ?",
                         f"On demande : quel nombre entier multiplié par lui-même donne {n} ?"),
               T(lang, f"{r} × {r} = {n}, so √{n} = {r}.",
                         f"{r} × {r} = {n}, donc √{n} = {r}.")]
        return question(stem, sol, str(r), tier=tier)
    n = rng.choice(perfect_cu)
    r = round(n ** (1 / 3))
    stem = T(lang, f"What number multiplied by itself three times gives {n}?",
                     f"Quel nombre multiplié par lui-même trois fois donne {n} ?")
    sol = [T(lang, f"Ask: which whole number multiplied by itself three times gives {n} ?",
                     f"On demande : quel nombre entier multiplié par lui-même trois fois donne {n} ?"),
           T(lang, f"{r} × {r} × {r} = {n}, so ∛{n} = {r}.",
                     f"{r} × {r} × {r} = {n}, donc ∛{n} = {r}.")]
    return question(stem, sol, str(r), tier=tier)


@family("real_roots")
def real_roots(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    perfect_sq = [9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225,
                  256, 289, 324, 361, 400, 441, 484, 529, 576, 625, 676, 729,
                  784, 841, 900, 961, 1024, 1089, 1156, 1225, 1296, 1369,
                  1444, 1521, 1600, 1681, 1764, 1849, 1936, 2025, 2116, 2209,
                  2304, 2401, 2500]
    n = rng.choice(perfect_sq)
    r = int(n ** 0.5)
    mode = rng.choice(["value", "compare", "between"] if tier >= 2 else ["value", "between"])
    if mode == "value":
        k = rng.choice([2, 3, 4, 5])
        expr = f"{k}√{n}"
        res = k * r
        stem = T(lang, f"Calculate: {expr}.", f"Calcule : {expr}.")
        sol = [T(lang, f"√{n} = {r}.", f"√{n} = {r}."),
               T(lang, f"{k} × {r} = {res}.", f"{k} × {r} = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    if mode == "compare":
        other = rng.choice([x for x in perfect_sq if x != n])
        A, B = r, int(other ** 0.5)
        pick = "A" if A > B else "B"
        stem = T(lang, f"Which is larger: A = √{n} or B = √{other}? Answer A or B.",
                         f"Lequel est le plus grand : A = √{n} ou B = √{other} ? Réponds A ou B.")
        sol = [T(lang, "Compare the radicands: the larger radicand gives the larger square root.",
                         "On compare les radicands : le plus grand radicand donne la plus grande racine."),
               T(lang, f"A = {A} and B = {B}, so the larger is {pick}.",
                         f"A = {A} et B = {B}, donc le plus grand est {pick}.")]
        return question(stem, sol, pick, tier=tier)
    lo = r * r
    hi = (r + 1) * (r + 1)
    stem = T(lang, f"Between which two consecutive whole numbers does √{n} lie? Give them as a, b with a < b.",
                     f"Entre quels deux entiers consécutifs se trouve √{n} ? Donne-les sous la forme a, b avec a < b.")
    sol = [T(lang, f"{r}² = {lo} and {r + 1}² = {hi}.",
                         f"{r}² = {lo} et {r + 1}² = {hi}."),
           T(lang, f"Since {lo} < {n} < {hi}, we have {r} < √{n} < {r + 1}.",
                         f"Comme {lo} < {n} < {hi}, on a {r} < √{n} < {r + 1}.")]
    return question(stem, sol, f"{r}, {r + 1}", tier=tier)


@family("equation_linear")
def equation_linear(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if tier <= 2:
        a = rng.randint(2, 9)
        x = rng.randint(-6, 9) if tier >= 3 else rng.randint(1, 9)
        b = rng.randint(-15, 15)
        res = a * x
        # form ax + b = res
        c = res + b
        if b >= 0:
            stem = T(lang, f"Solve for x: {a}x + {b} = {c}.",
                             f"Calcule x : {a}x + {b} = {c}.")
        else:
            stem = T(lang, f"Solve for x: {a}x − {abs(b)} = {c}.",
                             f"Calcule x : {a}x − {abs(b)} = {c}.")
        sol = [T(lang, f"Undo the constant first: {a}x = {c} {'−' if b >= 0 else '+'} {abs(b)} = {res}.",
                         f"D'abord on élimine la constante : {a}x = {c} {'−' if b >= 0 else '+'} {abs(b)} = {res}."),
               T(lang, f"Then divide by {a}: x = {res} ÷ {a} = {x}.",
                         f"Puis on divise par {a} : x = {res} ÷ {a} = {x}.")]
        return question(stem, sol, str(x), tier=tier)
    # ax + b = cx + d
    a = rng.randint(2, 6)
    c = rng.choice([x for x in range(1, 7) if x != a])
    x = rng.randint(-5, 8)
    b = rng.randint(-10, 10)
    d = a * x + b - c * x
    if b >= 0 and d >= 0:
        stem = T(lang, f"Solve for x: {a}x + {b} = {c}x + {d}.",
                         f"Calcule x : {a}x + {b} = {c}x + {d}.")
    else:
        def f(v, coef):
            if coef >= 0 and v >= 0:
                return f"{coef}x + {v}"
            if v < 0:
                return f"{coef}x − {abs(v)}" if coef else f"{v}"
            return f"{coef}x + {v}"
        stem = T(lang, f"Solve for x: {f(b, a)} = {f(d, c)}.",
                         f"Calcule x : {f(b, a)} = {f(d, c)}.")
    sol = [T(lang, f"Move the x terms to one side and the constants to the other: {a - c}x = {d - b}.",
                         f"On regroupe les termes en x d'un côté et les constantes de l'autre : {a - c}x = {d - b}."),
           T(lang, f"x = {d - b} ÷ {a - c} = {x}.",
                         f"x = {d - b} ÷ {a - c} = {x}.")]
    return question(stem, sol, str(x), tier=tier)


@family("substitution_eval")
def substitution_eval(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    a = rng.randint(-9, 12)
    b = rng.randint(-9, 12)
    c = rng.randint(-6, 9)
    if tier <= 2:
        expr_a, expr_b = rng.randint(2, 6), rng.randint(-5, 5)
        res = expr_a * a + expr_b * b
        e = f"{expr_a}a {'+' if expr_b >= 0 else '−'} {abs(expr_b)}b"
        stem = T(lang, f"If a = {a} and b = {b}, find {e}.",
                         f"Soit a = {a} et b = {b}. Calcule {e}.")
        sol = [T(lang, f"Replace a by {a} and b by {b}: {expr_a}×({a}) {'+' if expr_b >= 0 else '−'} {abs(expr_b)}×({b}).",
                         f"On remplace a par {a} et b par {b} : {expr_a}×({a}) {'+' if expr_b >= 0 else '−'} {abs(expr_b)}×({b})."),
               T(lang, f"{expr_a * a} {'+' if expr_b >= 0 else '−'} {abs(expr_b * b)} = {res}.",
                         f"{expr_a * a} {'+' if expr_b >= 0 else '−'} {abs(expr_b * b)} = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    k1, k2, k3 = rng.randint(2, 5), rng.randint(-4, 4), rng.randint(-6, 6)
    res = k1 * a + k2 * b + k3 * c
    e = f"{k1}a {'+' if k2 >= 0 else '−'} {abs(k2)}b {'+' if k3 >= 0 else '−'} {abs(k3)}c"
    stem = T(lang, f"If a = {a}, b = {b} and c = {c}, find {e}.",
                     f"Soit a = {a}, b = {b} et c = {c}. Calcule {e}.")
    sol = [T(lang, "Substitute each letter by its value, keeping the signs careful.",
                     "On remplace chaque lettre par sa valeur en veillant aux signes."),
           T(lang, f"{k1}×({a}) + ({k2})×({b}) + ({k3})×({c}) = {res}.",
                     f"{k1}×({a}) + ({k2})×({b}) + ({k3})×({c}) = {res}.")]
    return question(stem, sol, str(res), tier=tier)


@family("story_equation")
def story_equation(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    a = rng.randint(2, 7)
    x = rng.randint(3, 12)
    b = rng.randint(-8, 12)
    res = a * x + b
    if lang == "en":
        verb = "multiplied by" if a != 1 else "the same as"
        if b >= 0:
            stem = (f"A number is {verb} {a} and then increased by {b}. The result is {res}. What is the number?")
            sol = [f"Let the number be x: {a}x + {b} = {res}.",
                   f"{a}x = {res} − {b} = {res - b}, so x = {res - b} ÷ {a} = {x}."]
        else:
            stem = (f"A number is {verb} {a} and then decreased by {abs(b)}. The result is {res}. What is the number?")
            sol = [f"Let the number be x: {a}x − {abs(b)} = {res}.",
                   f"{a}x = {res} + {abs(b)} = {res - b}, so x = {res - b} ÷ {a} = {x}."]
    else:
        if b >= 0:
            stem = (f"Un nombre, multiplié par {a}, puis augmenté de {b}, donne {res}. Quel est ce nombre ?")
            sol = [f"Soit x le nombre : {a}x + {b} = {res}.",
                   f"{a}x = {res} − {b} = {res - b}, donc x = {res - b} ÷ {a} = {x}."]
        else:
            stem = (f"Un nombre, multiplié par {a}, puis diminué de {abs(b)}, donne {res}. Quel est ce nombre ?")
            sol = [f"Soit x le nombre : {a}x − {abs(b)} = {res}.",
                   f"{a}x = {res} + {abs(b)} = {res - b}, donc x = {res - b} ÷ {a} = {x}."]
    return question(stem, sol, str(x), tier=tier)


@family("geometry_basics")
def geometry_basics(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    items = {
        "en": [
            ("A segment joins two points. At how many points does it stop?",
             "A segment joins two points, so it stops at both ends.", "2"),
            ("A ray starts at one point and goes on for ever one way. At how many points does it stop?",
             "A ray has only its starting point, so it stops at 1 point.", "1"),
            ("How many lines pass through two distinct points?",
             "Two distinct points determine exactly one straight line.", "1"),
            ("A line extends for ever in how many directions?",
             "A straight line continues for ever at both ends.", "2"),
            ("Which figure has a definite length: a line or a line segment?",
             "Only a segment has two ends, so only it has a measurable length.", "line segment"),
            ("Two lines that never meet are called what?",
             "Such lines stay the same distance apart for ever.", "parallel lines"),
        ],
        "fr": [
            ("Combien d'extrémités a un segment ?", "Un segment relie deux points : il s'arrête aux deux bouts.", "2"),
            ("Une demi-droite a combien d'extrémités ?", "Une demi-droite part d'un point et continue sans fin dans un seul sens.", "1"),
            ("Combien de droites passent par deux points distincts ?", "Deux points distincts déterminent exactement une droite.", "1"),
            ("Une droite se prolonge sans fin dans combien de sens ?", "Une droite se prolonge sans fin aux deux bouts.", "2"),
            ("Quelle figure a une longueur précise : la droite ou le segment ?", "Seul le segment a deux bouts, donc lui seul se mesure.", "segment"),
            ("Deux droites qui ne se rencontrent jamais portent quel nom ?", "Elles restent à distance constante pour toujours.", "droites parallèles"),
        ],
    }
    q = rng.choice(items[lang])
    return question(q[0], [q[1], T(lang, f"Reading the definition carefully gives {q[2]}.",
                                     f"Lecture attentive de la définition : {q[2]}.")],
                    q[2], tier=tier)


@family("angle_classify")
def angle_classify(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    kinds = {
        "en": [(rng.randint(1, 89), "acute angle"), (90, "right angle"),
               (rng.randint(91, 179), "obtuse angle"), (180, "straight angle")],
        "fr": [(rng.randint(1, 89), "angle aigu"), (90, "angle droit"),
               (rng.randint(91, 179), "angle obtus"), (180, "angle plat")],
    }
    val, label = rng.choice(kinds[lang])
    others = [l for _, l in kinds[lang] if l != label][:3]
    stem = T(lang,
             f"An angle measures {val}°. Which kind is it: {label} or {', '.join(others)}?",
             f"Un angle mesure {val}°. De quel type est-il : {label} ou {', '.join(others)} ?")
    fig = angle_figure(val)
    if lang == "en":
        sol = [f"An angle smaller than 90° is acute, exactly 90° is right, between 90° and 180° is obtuse, and 180° is straight.",
               f"{val}° fits the definition of an {label}."]
    else:
        sol = [f"Un angle plus petit que 90° est aigu, exactement 90° est droit, entre 90° et 180° est obtus, et 180° est plat.",
               f"{val}° correspond à la définition d'un angle {label}."]
    return question(stem, sol, label, figure=fig, tier=tier)


@family("angle_calc_basic")
def angle_calc_basic(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["supplement", "complement", "around_point"] if tier >= 2 else ["supplement", "complement"])
    if mode == "supplement":
        a = rng.randint(25, 150)
        b = 180 - a
        stem = T(lang,
                 f"Two angles lie on a straight line and are supplementary. One measures {a}°. What is the other?",
                 f"Deux angles sont supplémentaires et sont alignés sur une droite. L'un mesure {a}°. Quel est l'autre ?")
        sol = [T(lang, "Supplementary angles add up to 180°.",
                         "Deux angles supplémentaires font 180° en tout."),
               T(lang, f"180 − {a} = {b}.", f"180 − {a} = {b}.")]
        fig = straight_angle_figure(a, b)
        return question(stem, sol, f"{b}°", figure=fig, tier=tier)
    if mode == "complement":
        a = rng.randint(10, 80)
        b = 90 - a
        stem = T(lang,
                 f"Two angles are complementary. One measures {a}°. What does the other measure?",
                 f"Deux angles sont complémentaires. L'un mesure {a}°. Que mesure l'autre ?")
        sol = [T(lang, "Complementary angles add up to 90°.",
                         "Deux angles complémentaires font 90° en tout."),
               T(lang, f"90 − {a} = {b}.", f"90 − {a} = {b}.")]
        fig = angle_figure(90, "O", "A", "B")
        return question(stem, sol, f"{b}°", figure=fig, tier=tier)
    # angles around a point
    k = 3
    vals = [rng.randint(40, 120) for _ in range(k - 1)]
    last = 360 - sum(vals)
    if last <= 0:
        vals = [60, 90]
        last = 210
    parts = ", ".join(f"{v}°" for v in vals)
    stem = T(lang,
             f"Several angles meet at a point: {parts} and one unknown angle complete a full turn. What is the unknown angle?",
             f"Plusieurs angles se rencontrent en un point : {parts} et un angle inconnu forment un tour complet. Quel est l'angle inconnu ?")
    sol = [T(lang, "Angles around a point add up to 360°.",
                         "Les angles en un point font 360° en tout."),
           T(lang, f"360 − ({' + '.join(str(v) for v in vals)}) = {last}.",
                         f"360 − ({' + '.join(str(v) for v in vals)}) = {last}.")]
    return question(stem, sol, f"{last}°", tier=tier)


# ---------------------------------------------------------------------------
# Grade 7
# ---------------------------------------------------------------------------

@family("ratio_rate")
def ratio_rate(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["simplify", "unit_rate", "find_amount"] if tier >= 2 else ["simplify", "unit_rate"])
    if mode == "simplify":
        k = rng.randint(2, 6)
        a, b = rng.randint(2, 9) * k, rng.randint(2, 9) * k
        g = __import__("math").gcd(a, b)
        stem = T(lang, f"Reduce the ratio {a} : {b} to its lowest terms.",
                         f"Écris le rapport {a} : {b} sous la forme la plus simple.")
        sol = [T(lang, f"Divide both parts by their highest common factor ({g}).",
                         f"On divise les deux termes par leur plus grand commun diviseur ({g})."),
               T(lang, f"{a} : {b} = {a // g} : {b // g}.",
                         f"{a} : {b} = {a // g} : {b // g}.")]
        return question(stem, sol, f"{a // g} : {b // g}", tier=tier)
    if mode == "unit_rate":
        n = rng.randint(3, 9)
        cost = n * rng.choice([150, 250, 350, 450])
        per = cost // n
        if lang == "en":
            stem = f"{n} notebooks cost {cost} FCFA. What is the unit price of one notebook in FCFA?"
            sol = [f"Unit price = total cost ÷ number of items.",
                   f"{cost} ÷ {n} = {per} FCFA."]
        else:
            stem = f"{n} cahiers coûtent {cost} FCFA. Quel est le prix unitaire d'un cahier en FCFA ?"
            sol = [f"Prix unitaire = coût total ÷ nombre d'articles.",
                   f"{cost} ÷ {n} = {per} FCFA."]
        return question(stem, sol, str(per), tier=tier)
    k = rng.randint(3, 8)
    a, b = rng.randint(2, 6), rng.randint(2, 6)
    total = (a + b) * k
    if lang == "en":
        stem = (f"In a painting mix, blue and yellow paints are in the ratio {a} : {b}. "
                f"{total} litres of mix are needed. How many litres of blue paint?")
        sol = [f"Total shares = {a} + {b} = {a + b}.",
               f"One share = {total} ÷ {a + b} = {k} litres, so blue = {a} × {k} = {a * k} litres."]
        ans = f"{a * k} litres"
    else:
        stem = (f"Dans un mélange de peinture, les peintures bleue et jaune sont dans le rapport {a} : {b}. "
                f"Il faut {total} litres de mélange. Combien de litres de peinture bleue ?")
        sol = [f"Nombre de parts = {a} + {b} = {a + b}.",
               f"Une part = {total} ÷ {a + b} = {k} litres, donc bleue = {a} × {k} = {a * k} litres."]
        ans = f"{a * k} litres"
    return question(stem, sol, ans, tier=tier)


@family("proportion_direct")
def proportion_direct(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["direct", "inverse"] if tier >= 3 else ["direct"])
    if mode == "direct":
        a = rng.randint(3, 9)
        b = rng.randint(2, 8)
        k = rng.randint(2, 6)
        # a -> b, find c -> ?
        c = a * k
        res = b * k
        if lang == "en":
            stem = (f"{a} machines produce {b} boards in one hour (at the same rate). "
                    f"How many boards do {c} machines produce in one hour?")
            sol = [f"One machine makes {b} ÷ {a} boards per hour.",
                   f"{c} machines make {b} ÷ {a} × {c} = {res} boards."]
        else:
            stem = (f"{a} machines fabriquent {b} planches en une heure (à la même cadence). "
                    f"Combien de planches {c} machines fabriquent-elles en une heure ?")
            sol = [f"Une machine fabrique {b} ÷ {a} planches par heure.",
                   f"{c} machines fabriquent {b} ÷ {a} × {c} = {res} planches."]
        return question(stem, sol, str(res), tier=tier)
    k = rng.randint(2, 6)
    a = rng.randint(3, 8)
    b = rng.randint(2, 6) * k
    c = a * k
    res = b // k if b % k == 0 else b
    # workers/days style inverse
    days_a = rng.randint(4, 12)
    people_a = rng.randint(3, 8)
    people_b = rng.randint(3, 12)
    while people_b == people_a:
        people_b = rng.randint(3, 12)
    if people_b < people_a and (people_a * days_a) % people_b != 0:
        people_b = people_a + 1 if (people_a * days_a) % (people_a + 1) == 0 else people_a * 2
    days_b = people_a * days_a // people_b
    if lang == "en":
        stem = (f"A job takes {people_a} workers {days_a} days at the same pace. "
                f"How many days would {people_b} workers take?")
        sol = [f"Total work = {people_a} × {days_a} = {people_a * days_a} worker-days.",
               f"{people_b} workers take {people_a * days_a} ÷ {people_b} = {days_b} days."]
    else:
        stem = (f"Un travail demande {people_a} ouvriers pendant {days_a} jours au même rythme. "
                f"Combien de jours faut-il à {people_b} ouvriers ?")
        sol = [f"Travail total = {people_a} × {days_a} = {people_a * days_a} journées-ouvriers.",
               f"{people_b} ouvriers mettent {people_a * days_a} ÷ {people_b} = {days_b} jours."]
    return question(stem, sol, str(days_b), tier=tier)


@family("currency_units")
def currency_units(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["fcfa_to_eur", "eur_to_fcfa", "unit"] if tier >= 2 else ["fcfa_to_eur", "unit"])
    rate = 655.957
    if mode == "fcfa_to_eur":
        eur = rng.choice([5, 10, 20, 50, 100])
        fcfa = round(eur * rate, 3)
        stem = T(lang,
                 f"Using 1 € = 655.957 FCFA, express {fcfa} FCFA in euros.",
                 f"En prenant 1 € = 655.957 FCFA, exprime {fcfa} FCFA en euros.")
        sol = [T(lang, "To go from FCFA to euros, divide by the rate.",
                         "Pour convertir des FCFA en euros, on divise par le taux."),
               T(lang, f"{fcfa} ÷ 655.957 = {eur} €.", f"{fcfa} ÷ 655.957 = {eur} €.")]
        return question(stem, sol, f"{eur} €", tier=tier)
    if mode == "eur_to_fcfa":
        eur = rng.choice([5, 10, 15, 25, 40, 60])
        fcfa = round(eur * rate, 3)
        stem = T(lang,
                 f"Using 1 € = 655.957 FCFA, convert {eur} € to FCFA (to 3 decimals).",
                 f"En prenant 1 € = 655.957 FCFA, convertis {eur} € en FCFA (à 3 décimales).")
        sol = [T(lang, "To go from euros to FCFA, multiply by the rate.",
                         "Pour convertir des euros en FCFA, on multiplie par le taux."),
               T(lang, f"{eur} × 655.957 = {fcfa} FCFA.", f"{eur} × 655.957 = {fcfa} FCFA.")]
        return question(stem, sol, f"{fcfa} FCFA", tier=tier)
    km = rng.choice([1, 5, 10])
    m = km * 1000
    stem = T(lang, f"Convert {km} km into metres.",
                     f"Convertis {km} km en mètres.")
    sol = [T(lang, "1 km = 1000 m.", "1 km = 1000 m."),
           T(lang, f"{km} × 1000 = {m} m.", f"{km} × 1000 = {m} m.")]
    return question(stem, sol, f"{m} m", tier=tier)


@family("pattern_flows")
def pattern_flows(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    from .figures import flow_diagram
    ops = []
    x = rng.randint(2, 12)
    start = x
    labels = []
    for _ in range(3):
        kind = rng.choice(["+n", "×n", "−n"])
        if kind == "+n":
            v = rng.randint(2, 15)
            start += v
            labels.append(f"+{v}")
        elif kind == "−n":
            v = rng.randint(1, 8)
            start -= v
            labels.append(f"−{v}")
        else:
            v = rng.randint(2, 5)
            start *= v
            labels.append(f"×{v}")
    if start <= 0 or start > 5000:
        return pattern_flows(rng, tier, lang, grade)
    fig = flow_diagram(labels, x)
    stem = T(lang,
             "Follow the flow: an unknown number goes through the boxes and the final result is "
             f"{start}. What was the starting number? Boxes: " + " → ".join(labels),
             "Suis le flux : un nombre inconnu passe dans les cases et le résultat final est "
             f"{start}. Quel était le nombre de départ ? Cases : " + " → ".join(labels))
    sol = [T(lang, "Work backwards from the final result, reversing each operation.",
                         "On repart du résultat final en inversant chaque opération."),
           T(lang, "Reversing " + " then ".join(labels) + f" gives {x}.",
                         "En inversant " + " puis ".join(labels) + f", on trouve {x}.")]
    return question(stem, sol, str(x), figure=fig, tier=tier)


@family("set_venn")
def set_venn(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    total = rng.randint(24, 40)
    a = rng.randint(10, total - 8)
    b = rng.randint(10, total - 8)
    both = rng.randint(3, min(a, b) - 1)
    only_a = a - both
    only_b = b - both
    neither = total - (only_a + only_b + both)
    if neither < 0:
        return set_venn(rng, tier, lang, grade)
    labels = ("football", "basketball") if lang == "en" else ("football", "basketball")
    mode = rng.choice(["only_a", "total_union", "neither"] if tier >= 3 else ["only_a", "total_union"])
    fig = venn2(("A", "B"), (only_a, both, only_b, neither))
    if mode == "only_a":
        stem = T(lang,
                 f"A survey of {total} pupils: {a} play {labels[0]}, {b} play {basketball(lang)}, {both} play both. "
                 f"How many play {labels[0]} only?",
                 f"Une enquête auprès de {total} élèves : {a} pratiquent le {labels[0]}, {b} pratiquent le {basketball(lang)}, {both} pratiquent les deux. "
                 f"Combien pratiquent le {labels[0]} seulement ?")
        sol = [T(lang, f"Only {labels[0]} = {a} − {both}.",
                         f"Seulement {labels[0]} = {a} − {both}."),
               T(lang, f"{a} − {both} = {only_a}.", f"{a} − {both} = {only_a}.")]
        ans = str(only_a)
    elif mode == "total_union":
        stem = T(lang,
                 f"A survey of {total} pupils: {a} play {labels[0]}, {b} play {basketball(lang)}, {both} play both. "
                 f"How many play at least one of the two sports?",
                 f"Une enquête auprès de {total} élèves : {a} pratiquent le {labels[0]}, {b} pratiquent le {basketball(lang)}, {both} pratiquent les deux. "
                 f"Combien pratiquent au moins un des deux sports ?")
        sol = [T(lang, "Union = a + b − both (the both-group was counted twice).",
                         "Union = a + b − les deux (le groupe commun est compté deux fois)."),
               T(lang, f"{a} + {b} − {both} = {only_a + both + only_b}.",
                         f"{a} + {b} − {both} = {only_a + both + only_b}.")]
        ans = str(only_a + both + only_b)
    else:
        stem = T(lang,
                 f"A survey of {total} pupils: {a} play {labels[0]}, {b} play {basketball(lang)}, {both} play both. "
                 f"How many play neither sport?",
                 f"Une enquête auprès de {total} élèves : {a} pratiquent le {labels[0]}, {b} pratiquent le {basketball(lang)}, {both} pratiquent les deux. "
                 f"Combien ne pratiquent aucun des deux sports ?")
        sol = [T(lang, f"Neither = total − (only A + both + only B) = {total} − {only_a + both + only_b}.",
                         f"Aucun = total − (seulement A + les deux + seulement B) = {total} − {only_a + both + only_b}."),
               T(lang, f"Neither = {neither}.", f"Aucun = {neither}.")]
        ans = str(neither)
    return question(stem, sol, ans, figure=fig, tier=tier)


def basketball(lang: str) -> str:
    return "basketball" if lang == "en" else "basket-ball"


@family("probability_simple")
def probability_simple(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["dice", "cards", "spinner"] if tier >= 2 else ["dice", "spinner"])
    if mode == "dice":
        favorable = rng.randint(1, 4)
        total = 6
        stem = T(lang,
                 f"A fair six-sided die is thrown once. What is the probability of getting a number from 1 to {favorable}? "
                 "Write the answer as a fraction in its simplest form.",
                 f"On lance un dé cubique équilibré une fois. Quelle est la probabilité d'obtenir un nombre de 1 à {favorable} ? "
                 "Écris la réponse sous forme de fraction irréductible.")
        sol = [T(lang, f"Favorable outcomes: {favorable} (namely 1, 2, …, {favorable}); total outcomes: 6.",
                         f"Sorties favorables : {favorable} (à savoir 1, 2, …, {favorable}) ; sorties possibles : 6."),
               T(lang, f"The probability is {favorable}/6" + (f" = {favorable // __import__('math').gcd(favorable, 6)}/{6 // __import__('math').gcd(favorable, 6)}." if __import__("math").gcd(favorable, 6) > 1 else "."),
                         f"La probabilité est {favorable}/6" + (f" = {favorable // __import__('math').gcd(favorable, 6)}/{6 // __import__('math').gcd(favorable, 6)}." if __import__("math").gcd(favorable, 6) > 1 else "."))]
        g = __import__("math").gcd(favorable, 6)
        return question(stem, sol, f"{favorable // g}/{6 // g}", tier=tier)
    if mode == "cards":
        red, black = rng.randint(4, 10), rng.randint(4, 10)
        total = red + black
        pick_color = "red" if rng.random() < 0.5 else "black"
        fav = red if pick_color == "red" else black
        g = __import__("math").gcd(fav, total)
        stem = T(lang,
                 f"A box holds {red} red cards and {black} black cards, all alike except colour. "
                 f"One card is drawn at random. What is the probability it is {pick_color}? "
                 "Give a fraction in simplest form.",
                 f"Une boîte contient {red} cartes rouges et {black} cartes noires, identiques sauf la couleur. "
                 f"On tire une carte au hasard. Quelle est la probabilité qu'elle soit {pick_color} ? "
                 "Donne une fraction irréductible.")
        sol = [T(lang, f"Total cards = {red} + {black} = {total}; favorable = {fav}.",
                         f"Total des cartes = {red} + {black} = {total} ; favorables = {fav}."),
               T(lang, f"The probability is {fav}/{total}" + (f" = {fav // g}/{total // g}." if g > 1 else "."),
                         f"La probabilité est {fav}/{total}" + (f" = {fav // g}/{total // g}." if g > 1 else "."))]
        return question(stem, sol, f"{fav // g}/{total // g}", tier=tier)
    sectors = [rng.choice([2, 3, 4, 6]) for _ in range(2)]
    red_s, blue_s = sectors[0], sectors[1]
    total = red_s + blue_s
    g = __import__("math").gcd(blue_s, total)
    stem = T(lang,
             f"A spinner has {red_s} equal red sectors and {blue_s} equal blue sectors. "
             f"What is the probability the arrow lands on blue? Give a fraction in simplest form.",
             f"Une flèche a {red_s} secteurs rouges égaux et {blue_s} secteurs bleus égaux. "
             f"Quelle est la probabilité que la flèche s'arrête sur le bleu ? Donne une fraction irréductible.")
    sol = [T(lang, f"Total sectors = {total}; blue sectors = {blue_s}.",
                     f"Total des secteurs = {total} ; secteurs bleus = {blue_s}."),
           T(lang, f"The probability is {blue_s}/{total}" + (f" = {blue_s // g}/{total // g}." if g > 1 else "."),
                     f"La probabilité est {blue_s}/{total}" + (f" = {blue_s // g}/{total // g}." if g > 1 else "."))]
    return question(stem, sol, f"{blue_s // g}/{total // g}", tier=tier)


@family("integers_ops")
def integers_ops(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    if tier <= 2:
        a = rng.randint(-25, -1)
        b = rng.randint(-25, 25)
        op = rng.choice(["+", "−"])
        res = a + b if op == "+" else a - b
        expr = f"{a} {op} {b}"
    else:
        terms = [rng.randint(-30, 30) for _ in range(4)]
        while all(t == 0 for t in terms):
            terms = [rng.randint(-30, 30) for _ in range(4)]
        expr = f"({terms[0]})"
        res = terms[0]
        for v in terms[1:]:
            sign = rng.choice(["+", "−"])
            expr += f" {sign} ({v})"
            res += v if sign == "+" else -v
    stem = T(lang, f"Evaluate: {expr}.", f"Calcule : {expr}.")
    sol = [T(lang, "Apply the rules: same signs add, different signs subtract (keep the sign of the larger).",
                         "On applique les règles : signes identiques on additionne, signes différents on soustrait (on garde le signe du plus grand)."),
           T(lang, f"{expr} = {res}.", f"{expr} = {res}.")]
    return question(stem, sol, str(res), tier=tier)


# ---------------------------------------------------------------------------
# Grade 7 solids (FR)
# ---------------------------------------------------------------------------

@family("solid_cube")
def solid_cube(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["volume", "edge", "properties"] if tier >= 2 else ["volume", "properties"])
    if mode == "volume":
        edge = rng.randint(2, 12)
        vol = edge ** 3
        stem = T(lang, f"A cube has an edge of {edge} cm. What is its volume?",
                         f"Un cube a une arête de {edge} cm. Quel est son volume ?")
        sol = [T(lang, "Volume of a cube = edge × edge × edge.",
                         "Volume du cube = arête × arête × arête."),
               T(lang, f"{edge} × {edge} × {edge} = {vol} cm³.",
                         f"{edge} × {edge} × {edge} = {vol} cm³.")]
        fig = cube_iso(f"{edge} cm")
        return question(stem, sol, f"{vol} cm³", figure=fig, tier=tier)
    if mode == "edge":
        vol = rng.choice([8, 27, 64, 125, 216, 343, 512, 729, 1000])
        edge = round(vol ** (1 / 3))
        stem = T(lang, f"A cubic tank holds {vol} cm³ of water. What is the length of its edge?",
                         f"Un réservoir cubique contient {vol} cm³ d'eau. Quelle est la longueur de son arête ?")
        sol = [T(lang, "edge³ = volume, so the edge is the cube root of the volume.",
                         "arête³ = volume, donc l'arête est la racine cubique du volume."),
               T(lang, f"∛{vol} = {edge} cm.", f"∛{vol} = {edge} cm.")]
        fig = cube_iso(f"{edge} cm")
        return question(stem, sol, f"{edge} cm", figure=fig, tier=tier)
    n_faces, n_vertices, n_edges = 6, 8, 12
    stem = T(lang, "How many faces, vertices and edges does a cube have? Give the three numbers.",
                     "Combien de faces, de sommets et d'arêtes a un cube ? Donne les trois nombres.")
    sol = [T(lang, "A cube is a special cuboid with 6 square faces.",
                     "Le cube est un pavé droit particulier avec 6 faces carrées."),
           T(lang, f"Faces: {n_faces}, vertices: {n_vertices}, edges: {n_edges}.",
                     f"Faces : {n_faces}, sommets : {n_vertices}, arêtes : {n_edges}.")]
    fig = cube_iso()
    return question(stem, sol, f"{n_faces}, {n_vertices}, {n_edges}", figure=fig, tier=tier)


@family("solid_cuboid")
def solid_cuboid(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["volume", "lwh"] if tier >= 2 else ["volume", "lwh"])
    if mode == "volume":
        l, w, h = rng.randint(3, 15), rng.randint(2, 10), rng.randint(2, 10)
        vol = l * w * h
        stem = T(lang, f"A rectangular box measures {l} cm long, {w} cm wide and {h} cm high. What is its volume?",
                         f"Un pavé droit mesure {l} cm de long, {w} cm de large et {h} cm de haut. Quel est son volume ?")
        sol = [T(lang, "Volume of a cuboid = length × width × height.",
                         "Volume du pavé droit = longueur × largeur × hauteur."),
               T(lang, f"{l} × {w} × {h} = {vol} cm³.", f"{l} × {w} × {h} = {vol} cm³.")]
        fig = cuboid_iso((f"{l} cm", f"{w} cm", f"{h} cm"))
        return question(stem, sol, f"{vol} cm³", figure=fig, tier=tier)
    l, w, h = rng.randint(2, 12), rng.randint(2, 9), rng.randint(2, 9)
    area = 2 * (l * w + l * h + w * h)
    stem = T(lang, f"A cuboid has dimensions {l} cm × {w} cm × {h} cm. What is its total surface area?",
                     f"Un pavé droit a pour dimensions {l} cm × {w} cm × {h} cm. Quelle est sa surface totale ?")
    sol = [T(lang, "A cuboid has 3 pairs of equal faces: lw, lh and wh.",
                     "Un pavé droit a 3 paires de faces égales : lw, lh et wh."),
           T(lang, f"2 × ({l}×{w} + {l}×{h} + {w}×{h}) = {area} cm².",
                     f"2 × ({l}×{w} + {l}×{h} + {w}×{h}) = {area} cm².")]
    fig = cuboid_iso((f"{l} cm", f"{w} cm", f"{h} cm"))
    return question(stem, sol, f"{area} cm²", figure=fig, tier=tier)


@family("solid_cone")
def solid_cone(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["volume", "height_from_volume"] if tier >= 2 else ["volume", "properties"])
    if mode == "volume":
        r = rng.randint(3, 9)
        h = rng.randint(4, 15)
        vol_text = f"({1/3:.4g})π × {r}² × {h}"
        vol = 1 / 3 * 3.14 * r * r * h
        stem = T(lang,
                 f"A cone has base radius {r} cm and height {h} cm. Taking π ≈ 3.14, what is its volume (to 1 decimal place)?",
                 f"Un cône a pour rayon de base {r} cm et pour hauteur {h} cm. En prenant π ≈ 3.14, quel est son volume (à 1 décimale près) ?")
        sol = [T(lang, "Volume of a cone = (1/3) × π × r² × h.",
                         "Volume du cône = (1/3) × π × r² × h."),
               T(lang, f"(1/3) × 3.14 × {r}² × {h} = {(1/3) * 3.14 * r * r * h:.1f} cm³.",
                         f"(1/3) × 3.14 × {r}² × {h} = {(1/3) * 3.14 * r * r * h:.1f} cm³.")]
        fig = cone_iso((f"r = {r} cm", f"h = {h} cm"))
        return question(stem, sol, f"{(1/3) * 3.14 * r * r * h:.1f} cm³", figure=fig, tier=tier)
    if mode == "height_from_volume":
        r = rng.randint(3, 8)
        # choose h so volume is clean-ish with pi=3.14
        h = rng.randint(5, 15)
        vol = 1 / 3 * 3.14 * r * r * h
        vs = f"{vol:.1f}"
        if vs.endswith(".0"):
            vs = vs[:-2]
        stem = T(lang,
                 f"A cone of base radius {r} cm has volume {vs} cm³ (π ≈ 3.14). What is its height?",
                 f"Un cône de rayon de base {r} cm a pour volume {vs} cm³ (π ≈ 3.14). Quelle est sa hauteur ?")
        sol = [T(lang, "From V = (1/3)πr²h we get h = 3V ÷ (πr²).",
                         "De V = (1/3)πr²h on tire h = 3V ÷ (πr²)."),
               T(lang, f"h = 3 × {vs} ÷ (3.14 × {r}²) ≈ {h} cm.",
                         f"h = 3 × {vs} ÷ (3.14 × {r}²) ≈ {h} cm.")]
        fig = cone_iso((f"r = {r} cm", ""))
        return question(stem, sol, f"{h} cm", figure=fig, tier=tier)
    props = [("How many flat faces does a cone have?", "1 (the circular base)", "1"),
             ("How many vertices does a cone have?", "1 (the apex)", "1"),
             ("How many curved surfaces does a cone have?", "1 (the lateral surface)", "1")]
    fr = [("Combien de faces planes a un cône ?", "1 (la base circulaire)", "1"),
          ("Combien de sommets a un cône ?", "1 (le sommet)", "1"),
          ("Combien de faces courbes a un cône ?", "1 (la surface latérale)", "1")]
    q = rng.choice(props if lang == "en" else fr)
    fig = cone_iso()
    return question(q[0], [q[1], T(lang, f"Counting the parts of the cone gives {q[2]}.",
                                     f"En comptant les éléments du cône, on obtient {q[2]}.")],
                    q[2], figure=fig, tier=tier)


@family("lines_fr")
def lines_fr(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["points_segments", "identify", "count"] if tier >= 2 else ["points_segments", "identify"])
    if mode == "points_segments":
        k = rng.randint(2, 4)
        segs = k * (k - 1) // 2
        rays = k * (k - 1)  # each ordered pair gives a ray between two points on a line
        stem = (f"Sur une droite, {k} points distincts sont tracés. "
                f"Combien de segments ces points déterminent-ils ?")
        sol = [f"Chaque paire de points détermine exactement un segment.",
               f"Nombre de paires = {k} × {k - 1} ÷ 2 = {segs} segments."]
        return question(stem, sol, str(segs), tier=tier)
    if mode == "identify":
        items = [
            ("Une figure part d'un point et se prolonge sans fin dans un seul sens s'appelle…",
             "Une telle figure est une demi-droite (ray).", "demi-droite"),
            ("Une figure limitée par deux points extrémités s'appelle…",
             "Une telle figure est un segment.", "segment"),
            ("Deux droites qui ne se rencontrent jamais sont…",
             "Elles restent à distance constante : ce sont des droites parallèles.", "droites parallèles"),
            ("Deux droites qui se croisent forment quatre angles droits si elles sont…",
             "Si les angles formés sont droits, les droites sont perpendiculaires.", "perpendiculaires"),
        ]
        q = rng.choice(items)
        return question(q[0], [q[1], T(lang, f"Using the definition of the figure gives {q[2]}.",
                                         f"En utilisant la définition de la figure, on obtient {q[2]}.")],
                        q[2], tier=tier)
    # count rays on a line through labelled points
    stem = ("Une droite porte les points A, B et C (dans cet ordre). "
            "Combien de demi-droites ces trois points font-ils naître ?")
    sol = ["Chaque point est le départ d'une demi-droite dans chaque direction, "
           "mais sur une droite il y a deux directions seulement.",
           "Trois points donnent 3 demi-droites vers la droite et 3 vers la gauche… "
           "en comptant chaque origine et chaque sens : 6 demi-droites."]
    return question(stem, sol, "6", tier=tier)


@family("angles_fr")
def angles_fr(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["complement", "supplement", "alignes", "autour"] if tier >= 2 else ["complement", "supplement"])
    if mode == "complement":
        a = rng.randint(12, 78)
        b = 90 - a
        stem = (f"Deux angles sont complémentaires. L'un mesure {a}°. "
                f"Que mesure l'autre ?")
        sol = ["Deux angles complémentaires ont pour somme 90°.",
               f"90 − {a} = {b}°."]
        fig = angle_figure(90)
        return question(stem, sol, f"{b}°", figure=fig, tier=tier)
    if mode == "supplement":
        a = rng.randint(30, 150)
        b = 180 - a
        stem = (f"Deux angles sont supplémentaires. L'un mesure {a}°. "
                f"Que mesure l'autre ?")
        sol = ["Deux angles supplémentaires ont pour somme 180°.",
               f"180 − {a} = {b}°."]
        fig = straight_angle_figure(a, b)
        return question(stem, sol, f"{b}°", figure=fig, tier=tier)
    if mode == "alignes":
        a = rng.randint(35, 145)
        b = 180 - a
        stem = (f"Sur une figure, deux angles adjacents sont alignés sur une droite. "
                f"Le premier mesure {a}°. Combien mesure le second ?")
        sol = ["Deux angles adjacents sur une droite sont supplémentaires : leur somme est 180°.",
               f"180 − {a} = {b}°."]
        fig = straight_angle_figure(a, b)
        return question(stem, sol, f"{b}°", figure=fig, tier=tier)
    k = rng.choice([3, 4])
    if k == 3:
        v1 = rng.randint(70, 130)
        v2 = rng.randint(60, 120)
        v3 = 360 - v1 - v2
        if v3 <= 0:
            v1, v2, v3 = 90, 120, 150
        stem = (f"Trois angles se rencontrent en un point et forment un tour complet : "
                f"{v1}°, {v2}° et un troisième angle. Quel est ce troisième angle ?")
        sol = ["Les angles en un point ont pour somme 360°.",
               f"360 − {v1} − {v2} = {v3}°."]
        return question(stem, sol, f"{v3}°", tier=tier)
    v1, v2, v3 = rng.randint(50, 100), rng.randint(50, 100), rng.randint(50, 100)
    v4 = 360 - v1 - v2 - v3
    if v4 <= 0:
        v1, v2, v3, v4 = 80, 90, 100, 90
    stem = (f"Quatre angles se rencontrent en un point : {v1}°, {v2}°, {v3}° et un quatrième. "
            f"Combien mesure le quatrième angle ?")
    sol = ["Les angles en un point ont pour somme 360°.",
           f"360 − {v1} − {v2} − {v3} = {v4}°."]
    return question(stem, sol, f"{v4}°", tier=tier)
