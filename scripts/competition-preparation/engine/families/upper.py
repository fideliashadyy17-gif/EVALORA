"""Upper-grade families: Grade 9, Grade 10 (EN + FR)."""

from __future__ import annotations

import math
import random

from ..common import frac_text, question
from .figures import bar_chart, right_triangle, thales_figure
from . import family  # noqa: E402

from .early import T


# ---------------------------------------------------------------------------
# Grade 9 — data & statistics
# ---------------------------------------------------------------------------

@family("data_types")
def data_types(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    pairs = [
        ("eye colour of 40 students", "categorical"),
        ("shoe sizes of a basketball team", "numerical"),
        ("days of the week when it rained", "categorical"),
        ("scores in a spelling test", "numerical"),
        ("types of phones in a shop", "categorical"),
        ("heights of seedlings after one week", "numerical"),
        ("blood groups of blood donors", "categorical"),
        ("time taken to run 100 m", "numerical"),
        ("nationalities of the school choir", "categorical"),
        ("number of books read per month", "numerical"),
        ("languages spoken by the teachers", "categorical"),
        ("mass of parcels posted each day", "numerical"),
        ("brands of bicycles in the parking lot", "categorical"),
        ("daily minutes spent on homework", "numerical"),
        ("animals seen on the nature walk", "categorical"),
        ("litres of water used per shower", "numerical"),
        ("music genres chosen by the club", "categorical"),
        ("finishing times of the swimmers", "numerical"),
    ]
    item, kind = rng.choice(pairs)
    intro = rng.choice([
        "Data was collected on",
        "A survey recorded",
        "The class collected data about",
    ] if lang == "en" else [
        "On a collecté des données sur",
        "Une enquête a porté sur",
        "La classe a relevé des données sur",
    ])
    wrong = "numerical" if kind == "categorical" else "categorical"
    wl = ("numerical (quantitative)" if wrong == "numerical" else "categorical") if lang == "en" else (
        "numérique (quantitatif)" if wrong == "numerical" else "catégoriel")
    kl = "numerical (quantitative)" if kind == "numerical" else "categorical" if lang == "en" else (
        "numérique (quantitatif)" if kind == "numerical" else "catégoriel")
    if lang == "en":
        stem = (f"{intro}: {item}. "
                f"Is this data categorical or numerical? Answer categorical or numerical.")
        sol = ["Categorical data sorts items into groups/labels; numerical data measures a quantity.",
               f"Measuring or counting a quantity gives numbers, so “{item}” is {kl}."]
        ans = "categorical" if kind == "categorical" else "numerical"
    else:
        stem = (f"{intro} : {item}. "
                f"Ces données sont-elles catégorielles ou numériques ? Réponds par catégoriel ou numérique.")
        sol = ["Les données catégorielles rangent les éléments en groupes ; les données numériques mesurent une quantité.",
               f"Mesurer ou compter une quantité donne des nombres, donc « {item} » est {kl}."]
        ans = "catégoriel" if kind == "categorical" else "numérique"
    return question(stem, sol, ans, tier=tier)


@family("data_display")
def data_display(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    items = [
        ("compare how many students chose each of four favourite fruits",
         "a bar chart", "a bar chart lets us compare four separate categories side by side"),
        ("show how a whole budget splits into five spending areas",
         "a pie chart", "a pie chart shows parts of one whole adding to 100%"),
        ("show the trend of temperature over twelve months",
         "a line graph", "a line graph connects points in time so trends are visible"),
        ("display the number of goals scored by each player in a team",
         "a bar chart", "each player is a category, best compared with bars"),
        ("show the frequency of test scores in equal intervals",
         "a histogram", "a histogram groups numerical scores into intervals"),
        ("compare two groups on the same test",
         "a double bar chart", "a double bar chart places the two groups' bars side by side"),
    ]
    if lang == "en":
        goal, best, why = rng.choice(items)
        others = rng.sample([b for _, b, _ in items if b != best], 3)
        ask = rng.choice(["Which display is most suitable", "Which chart should be used"])
        stem = (f"A surveyor must {goal}. {ask}: "
                f"{best} or {', '.join(others)}?")
        sol = ["Match the purpose of the display to the shape of the data.",
               f"Because we must {goal}, the best choice is {best} — {why}."]
        return question(stem, sol, best, tier=tier)
    fr_items = [
        ("comparer le nombre d'élèves ayant choisi chacun de quatre fruits préférés",
         "un diagramme en barres", "le diagramme en barres compare quatre catégories côte à côte"),
        ("montrer comment un budget se répartit en cinq postes",
         "un diagramme circulaire", "le diagramme circulaire montre les parts d'un tout qui fait100 %"),
        ("suivre l'évolution de la température sur douze mois",
         "un graphique", "le graphique relie les points dans le temps et fait apparaître l'évolution"),
        ("afficher le nombre de buts marqués par chaque joueur d'une équipe",
         "un diagramme en barres", "chaque joueur est une catégorie, comparée par des barres"),
        ("montrer la fréquence des notes par intervalles",
         "un histogramme", "l'histogramme regroupe les notes numériques en intervalles"),
        ("comparer deux groupes au même test",
         "un double diagramme en barres", "le double diagramme place les barres des deux groupes côte à côte"),
    ]
    goal, best, why = rng.choice(fr_items)
    others = rng.sample([b for _, b, _ in fr_items if b != best], 3)
    ask = rng.choice(["Quel est le plus adapté", "Quel graphique faut-il utiliser"])
    stem = (f"Un enquêteur doit {goal}. {ask} : "
            f"{best} ou {', '.join(others)} ?")
    sol = ["On associe le but du graphique à la forme des données.",
           f"Pour {goal}, le meilleur choix est {best} — {why}."]
    return question(stem, sol, best, tier=tier)


@family("stats_tendency")
def stats_tendency(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["mean", "median", "mode"] if tier >= 2 else ["mean", "mode"])
    if mode == "mean":
        k = rng.choice([5, 6, 7])
        base = rng.randint(20, 60)
        vals = [base + rng.randint(-8, 8) for _ in range(k)]
        total = sum(vals)
        # adjust so mean is an integer
        while total % k != 0:
            vals[-1] += 1
            total = sum(vals)
        mean = total // k
        labels = [str(v) for v in vals]
        fig = bar_chart(list(zip([f"S{i + 1}" for i in range(k)], vals)), unit="points")
        if lang == "en":
            stem = (f"{k} students scored {', '.join(labels)} points in a quiz. "
                    f"What is their mean score?")
            sol = [f"Mean = (sum of all scores) ÷ number of students.",
                   f"Sum = {total}, so mean = {total} ÷ {k} = {mean}."]
        else:
            stem = (f"{k} élèves ont obtenu {', '.join(labels)} points à un contrôle. "
                    f"Quelle est leur moyenne ?")
            sol = [f"Moyenne = (somme de toutes les notes) ÷ nombre d'élèves.",
                   f"Somme = {total}, donc moyenne = {total} ÷ {k} = {mean}."]
        return question(stem, sol, str(mean), figure=fig, tier=tier)
    if mode == "median":
        k = 6
        base = rng.randint(30, 70)
        vals = sorted(base + rng.randint(-10, 10) for _ in range(k))
        med = (vals[2] + vals[3]) / 2
        med_s = f"{med:g}"
        if lang == "en":
            stem = (f"The number of books read this term by six students is "
                    f"{', '.join(str(v) for v in vals)}. What is the median?")
            sol = ["The median is the middle of the ordered data (average of the 3rd and 4th).",
                   f"Middle values are {vals[2]} and {vals[3]}, so median = ({vals[2]} + {vals[3]}) ÷ 2 = {med_s}."]
        else:
            stem = (f"Le nombre de livres lus ce semestre par six élèves est "
                    f"{', '.join(str(v) for v in vals)}. Quelle est la médiane ?")
            sol = ["La médiane est le milieu des données ordonnées (moyenne du 3ᵉ et du 4ᵉ).",
                   f"Les valeurs du milieu sont {vals[2]} et {vals[3]}, donc médiane = ({vals[2]} + {vals[3]}) ÷ 2 = {med_s}."]
        return question(stem, sol, med_s, tier=tier)
    # mode
    pool = [rng.randint(10, 40) for _ in range(6)]
    the_mode = rng.choice(pool)
    pool = [the_mode, the_mode, the_mode] + [x for x in pool if x != the_mode][:3]
    rng.shuffle(pool)
    if lang == "en":
        stem = (f"Each pupil in a small club reported a favourite number: "
                f"{', '.join(str(v) for v in pool)}. What is the mode?")
        sol = ["The mode is the value that occurs most often.",
               f"{the_mode} appears 3 times — more than any other value."]
    else:
        stem = (f"Chaque élève d'un petit club a donné son nombre préféré : "
                f"{', '.join(str(v) for v in pool)}. Quel est le mode ?")
        sol = ["Le mode est la valeur qui apparaît le plus souvent.",
               f"{the_mode} apparaît 3 fois — plus que toute autre valeur."]
    return question(stem, sol, str(the_mode), tier=tier)


@family("stats_spread")
def stats_spread(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["range", "mad", "compare"] if tier >= 2 else ["range", "compare"])
    if mode == "range":
        k = rng.choice([6, 7, 8])
        lo = rng.randint(10, 40)
        vals = sorted({lo + rng.randint(0, 30) for _ in range(k)})
        while len(vals) < k:
            vals = sorted({lo + rng.randint(0, 30) for _ in range(k)})
        rng_val = vals[-1] - vals[0]
        if lang == "en":
            stem = (f"A data set is {', '.join(str(v) for v in vals)}. What is its range?")
            sol = ["Range = greatest value − smallest value.",
                   f"{vals[-1]} − {vals[0]} = {rng_val}."]
        else:
            stem = (f"Une série de données est {', '.join(str(v) for v in vals)}. Quelle est son étendue ?")
            sol = ["Étendue = valeur maximale − valeur minimale.",
                   f"{vals[-1]} − {vals[0]} = {rng_val}."]
        return question(stem, sol, str(rng_val), tier=tier)
    if mode == "mad":
        # small set with integer mean & integer mean absolute deviation
        mean_candidates = [
            [4, 6, 8, 10], [3, 5, 7, 9], [10, 12, 14, 16],
            [5, 7, 9, 11, 13], [2, 4, 6, 8, 10, 12],
        ]
        vals = rng.choice(mean_candidates)
        shift = rng.randint(0, 20)
        vals = [v + shift for v in vals]
        k = len(vals)
        mean = sum(vals) / k
        mad = sum(abs(v - mean) for v in vals) / k
        mad_s = f"{mad:g}"
        if lang == "en":
            stem = (f"The data set {', '.join(str(v) for v in vals)} has mean {mean:g}. "
                    f"Find the mean absolute deviation (MAD).")
            sol = [f"Find each |value − mean| and average them.",
                   f"Distances: {', '.join(f'{abs(v - mean):g}' for v in vals)}; average = {mad_s}."]
        else:
            stem = (f"La série {', '.join(str(v) for v in vals)} a pour moyenne {mean:g}. "
                    f"Trouve l'écart absolu moyen (EAM).")
            sol = [f"On calcule chaque |valeur − moyenne| puis leur moyenne.",
                   f"Distances : {', '.join(f'{abs(v - mean):g}' for v in vals)} ; moyenne = {mad_s}."]
        return question(stem, sol, mad_s, tier=tier)
    a = [rng.randint(5, 20) for _ in range(5)]
    b = [v + rng.randint(8, 15) for v in a]
    # make b clearly more spread
    b[0] -= 6
    b[-1] += 6
    pick = "B" if (max(b) - min(b)) > (max(a) - min(a)) else "A"
    if lang == "en":
        stem = (f"Set A = {', '.join(str(v) for v in a)} and set B = {', '.join(str(v) for v in b)}. "
                f"Which set is more spread out? Answer A or B.")
        sol = ["Compare the ranges of the two sets.",
               f"Range A = {max(a) - min(a)}, range B = {max(b) - min(b)}, so the more spread out set is {pick}."]
    else:
        stem = (f"Série A = {', '.join(str(v) for v in a)} et série B = {', '.join(str(v) for v in b)}. "
                f"Quelle série est plus dispersée ? Réponds A ou B.")
        sol = ["On compare les étendues des deux séries.",
               f"Étendue A = {max(a) - min(a)}, étendue B = {max(b) - min(b)}, donc la série plus dispersée est {pick}."]
    return question(stem, sol, pick, tier=tier)


@family("distribution_judge")
def distribution_judge(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    items = [
        ("Which question would give an unbiased sample for “do students prefer online or paper homework?”",
         "asking every 10th student leaving the library at random times",
         "sampling students at random times and places avoids only hearing from one group"),
        ("A teacher asks only the chess club “should chess be a school subject?” What is wrong?",
         "the sample only covers chess-club members, so it is biased",
         "the sample excludes students who are not in the club"),
        ("Which is the best way to estimate favourite sports in the school?",
         "randomly select 100 students across all grades",
         "a random cross-grade sample represents the whole school"),
        ("A poll on school lunches only surveys students who packed lunch. Why is it biased?",
         "it leaves out the students who buy lunch, who may disagree",
         "the excluded group's opinion is missing from the data"),
        ("How should the school measure interest in a new robotics club?",
         "invite a random sample of students from every grade to a briefing",
         "a random sample across grades includes shy and keen students alike"),
        ("A newspaper asks readers online “is public transport reliable?” What is the flaw?",
         "online readers are not all transport users, so the sample is skewed",
         "people without internet access or who do not read the paper are missing"),
        ("Which sample best represents patients of a clinic?",
         "record the first 30 patients arriving on a weekday morning",
         "a arrival-time sample across a normal morning covers many patient types"),
        ("A sports survey counts only players in the school league. Why is that biased?",
         "students who play casually or not at all are excluded",
         "the excluded group may hold different opinions about sports"),
    ]
    fr = [
        ("Quelle question permettrait un échantillon non biaisé pour « les élèves préfèrent-ils les devoirs en ligne ou sur papier ? »",
         "demander au hasard un élève sur dix sortant de la bibliothèque à des heures variées",
         "interroger au hasard, à des heures variées, évite de n'écouter qu'un seul groupe"),
        ("Un enseignant demande seulement au club d'échecs « les échecs devraient-ils être une matière ? ». Quel est le problème ?",
         "l'échantillon ne couvre que les membres du club, donc il est biaisé",
         "l'échantillon exclut les élèves qui ne sont pas au club"),
        ("Quelle est la meilleure façon d'estimer le sport préféré dans l'école ?",
         "sélectionner au hasard 100 élèves de tous les niveaux",
         "un échantillon aléatoire tous niveaux représente toute l'école"),
        ("Un sondage sur la cantine n'interroge que les élèves qui apportent leur repas. Pourquoi est-ce biaisé ?",
         "il laisse de côté les élèves qui achètent leur repas, qui peuvent être en désaccord",
         "l'opinion du groupe exclu manque dans les données"),
        ("Comment mesurer l'intérêt pour un nouveau club de robotique ?",
         "inviter un échantillon aléatoire d'élèves de chaque niveau à une séance",
         "un échantillon aléatoire tous niveaux inclut les timides comme les motivés"),
        ("Un journal interroge ses lecteurs en ligne : « les transports publics sont-ils fiables ? ». Quel est le défaut ?",
         "les lecteurs en ligne ne sont pas tous des usagers, l'échantillon est biaisé",
         "les personnes sans internet ou qui ne lisent pas le journal manquent"),
        ("Quel échantillon représente le mieux les patients d'un dispensaire ?",
         "noter les30 premiers patients arrivés un matin de semaine",
         "un échantillon horaire sur une matinée couvre plusieurs types de patients"),
        ("Un sondage sportif ne compte que les joueurs du championnat de l'école. Pourquoi est-ce biaisé ?",
         "les élèves qui jouent occasionnellement ou pas du tout sont exclus",
         "le groupe exclu peut avoir des avis différents sur le sport"),
    ]
    q, correct, why = rng.choice(items if lang == "en" else fr)
    wrongs = rng.sample([c for _, c, _ in (items if lang == "en" else fr)
                         if c != correct], 2)
    ask = ("Choose:" if lang == "en" else "Choisis :")
    stem = f"{q} {ask} {correct} / {' / '.join(wrongs)}"
    sol = ["Look for sampling bias: who is left out of the sample?",
           f"{why}."]
    return question(stem, sol, correct, tier=tier)


# ---------------------------------------------------------------------------
# Grade 9 — number & algebra
# ---------------------------------------------------------------------------

@family("number_kinds")
def number_kinds(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["classify", "between_rationals", "abs_value_num"] if tier >= 2 else ["classify", "abs_value_num"])
    if mode == "classify":
        pool = [
            (T(lang, "√49", "√49"), T(lang, "rational", "rationnel")),
            (T(lang, "√50", "√50"), T(lang, "irrational", "irrationnel")),
            (T(lang, "0.333… (repeating)", "0,333… (périodique)"), T(lang, "rational", "rationnel")),
            (T(lang, "π", "π"), T(lang, "irrational", "irrationnel")),
            (T(lang, "−7/8", "−7/8"), T(lang, "rational", "rationnel")),
            (T(lang, "√17", "√17"), T(lang, "irrational", "irrationnel")),
            (T(lang, "3.14 (terminating)", "3,14 (finie)"), T(lang, "rational", "rationnel")),
            (T(lang, "∛12", "∛12"), T(lang, "irrational", "irrationnel")),
            (T(lang, "√81", "√81"), T(lang, "rational", "rationnel")),
            (T(lang, "√75", "√75"), T(lang, "irrational", "irrationnel")),
            (T(lang, "22/7", "22/7"), T(lang, "rational", "rationnel")),
            (T(lang, "0.1010010001…", "0,1010010001…"), T(lang, "irrational", "irrationnel")),
            (T(lang, "−13/4", "−13/4"), T(lang, "rational", "rationnel")),
            (T(lang, "√2", "√2"), T(lang, "irrational", "irrationnel")),
            (T(lang, "5.25 (terminating)", "5,25 (finie)"), T(lang, "rational", "rationnel")),
            (T(lang, "∛64", "∛64"), T(lang, "rational", "rationnel")),
            (T(lang, "e", "e"), T(lang, "irrational", "irrationnel")),
            (T(lang, "41/5", "41/5"), T(lang, "rational", "rationnel")),
        ]
        x, kind = rng.choice(pool)
        wrong = T(lang, "irrational", "irrationnel") if kind == T(lang, "rational", "rationnel") else T(lang, "rational", "rationnel")
        stem = T(lang,
                 f"Is {x} rational or irrational? Answer rational or irrational.",
                 f"{x} est-il rationnel ou irrationnel ? Réponds par rationnel ou irrationnel.")
        if lang == "en":
            sol = ["A rational number can be written as a fraction of integers (its decimal either terminates or repeats).",
                   f"{x} {'can' if kind == 'rational' else 'cannot'} be written as such a fraction, so it is {kind}."]
        else:
            sol = ["Un nombre rationnel s'écrit comme un quotient d'entiers (sa décimale se termine ou est périodique).",
                   f"{x} {'peut' if kind == 'rationnel' else 'ne peut pas'} s'écrire ainsi, donc il est {kind}."]
        return question(stem, sol, kind, tier=tier)
    if mode == "between_rationals":
        d1, d2 = rng.sample([2, 3, 4, 5, 6, 8, 10], 2)
        a, b = rng.randint(1, d1 - 1), rng.randint(1, d2 - 1)
        A, B = a / d1, b / d2
        if A > B:
            A, B, a, b, d1, d2 = B, A, b, a, d2, d1
        num, den = 1, d1 * d2
        val = (A + B) / 2
        stem = T(lang,
                 f"Find a rational number strictly between {a}/{d1} and {b}/{d2}. Give your answer as a fraction.",
                 f"Trouve un nombre rationnel strictement compris entre {a}/{d1} et {b}/{d2}. Donne ta réponse sous forme de fraction.")
        # average of the two
        s_num = a * d2 + b * d1
        s_den = d1 * d2 * 2
        g = math.gcd(s_num, s_den)
        ans = f"{s_num // g}/{s_den // g}"
        sol = [T(lang, "Add the two fractions and divide by 2 (their average lies strictly between them).",
                         "On additionne les deux fractions et on divise par 2 (leur moyenne est strictement entre elles)."),
               T(lang, f"({a}/{d1} + {b}/{d2}) ÷ 2 = {ans}.",
                         f"({a}/{d1} + {b}/{d2}) ÷ 2 = {ans}.")]
        return question(stem, sol, ans, tier=tier)
    n = rng.randint(-15, 15)
    k = rng.randint(2, 6)
    res = abs(k * n)
    stem = T(lang, f"Evaluate: {k} × |{n}|.",
                     f"Calcule : {k} × |{n}|.")
    sol = [T(lang, f"|{n}| = {abs(n)} (absolute value makes it non-negative).",
                     f"|{n}| = {abs(n)} (la valeur absolue rend le nombre non négatif)."),
           T(lang, f"{k} × {abs(n)} = {res}.", f"{k} × {abs(n)} = {res}.")]
    return question(stem, sol, str(res), tier=tier)


@family("fractional_exp")
def fractional_exp(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["evaluate", "rewrite"] if tier >= 2 else ["evaluate"])
    bases_powers = [(27, 2, 3), (16, 3, 4), (81, 3, 4), (32, 3, 5), (64, 2, 3), (125, 2, 3)]
    b, num, den = rng.choice(bases_powers)
    # b = base^den exactly
    root = round(b ** (1 / den))
    res = root ** num
    if mode == "evaluate":
        stem = T(lang, f"Evaluate: {b}^({num}/{den}).",
                         f"Calcule : {b}^({num}/{den}).")
        sol = [T(lang, f"{b}^({num}/{den}) = (∛… root) first: the {den}th root of {b} is {root}.",
                         f"{b}^({num}/{den}) = d'abord la racine {den} : la racine {den} de {b} est {root}."),
               T(lang, f"Then raise to the power {num}: {root}^{num} = {res}.",
                         f"Puis on met à la puissance {num} : {root}^{num} = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    stem = T(lang,
             f"Write {b}^({num}/{den}) as a single power of {root}.",
             f"Réécris {b}^({num}/{den}) sous la forme d'une puissance unique de {root}.")
    ans = f"{root}^{num}"
    sol = [T(lang, f"The {den}th root of {b} is {root}, so the fractional power becomes a power of {root}.",
                     f"La racine {den} de {b} est {root}, donc la puissance fractionnaire devient une puissance de {root}."),
           T(lang, f"{b}^({num}/{den}) = {root}^{num} = {res}.",
                     f"{b}^({num}/{den}) = {root}^{num} = {res}.")]
    return question(stem, sol, ans, tier=tier)


@family("abs_value")
def abs_value(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["compute", "equation", "inequality"] if tier >= 2 else ["compute", "compute"])
    if mode == "compute":
        k = 4 if tier <= 3 else 5
        terms = [rng.randint(-20, 20) for _ in range(k)]
        while all(t == 0 for t in terms):
            terms = [rng.randint(-20, 20) for _ in range(k)]
        expr = " + ".join(f"|{t}|" for t in terms)
        res = sum(abs(t) for t in terms)
        stem = T(lang, f"Evaluate: {expr}.", f"Calcule : {expr}.")
        sol = [T(lang, "Each absolute value turns its term into a non-negative number.",
                         "Chaque valeur absolue rend son terme non négatif."),
               T(lang, f"{expr} = {res}.", f"{expr} = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    if mode == "equation":
        a = rng.randint(3, 25)
        b = rng.randint(-15, 15)
        if tier >= 3:
            stem = T(lang, f"Solve for x: |x − {b}| = {a}. Give the two solutions separated by a comma.",
                             f"Résous pour x : |x − {b}| = {a}. Donne les deux solutions séparées par une virgule.")
            s1, s2 = sorted([b - a, b + a])
            sol = [T(lang, f"|x − {b}| = {a} means the distance from x to {b} is {a}.",
                             f"|x − {b}| = {a} signifie que la distance de x à {b} vaut {a}."),
                   T(lang, f"x = {b} − {a} or x = {b} + {a}, so x = {s1} or {s2}.",
                             f"x = {b} − {a} ou x = {b} + {a}, donc x = {s1} ou x = {s2}.")]
            return question(stem, sol, f"{s1}, {s2}", tier=tier)
        c = abs(rng.randint(-20, 20))
        if c == a:
            c = a + 2
        stem = T(lang, f"Solve for x: |x| = {c}. Give the two solutions separated by a comma.",
                         f"Résous pour x : |x| = {c}. Donne les deux solutions séparées par une virgule.")
        sol = [T(lang, f"Two numbers are at distance {c} from 0.",
                         f"Deux nombres sont à distance {c} de 0."),
               T(lang, f"x = {c} or x = −{c}.", f"x = {c} ou x = −{c}.")]
        return question(stem, sol, f"{-c}, {c}", tier=tier)
    a = rng.randint(2, 12)
    lo = rng.randint(-15, 5)
    # |x| < a  => -a < x < a
    stem = T(lang,
             f"Which integers satisfy |x| < {a}? List them from smallest to largest separated by commas.",
             f"Quels entiers vérifient |x| < {a} ? Donne-les du plus petit au plus grand, séparés par des virgules.")
    ints = list(range(-a + 1, a))
    sol = [T(lang, f"|x| < {a} means x is within {a} of 0, not touching the ends.",
                         f"|x| < {a} signifie que x est à moins de {a} de 0, sans toucher les bornes."),
           T(lang, f"The integers are {', '.join(str(v) for v in ints)}.",
                         f"Les entiers sont {', '.join(str(v) for v in ints)}.")]
    return question(stem, sol, ", ".join(str(v) for v in ints), tier=tier)


@family("quadratic_forms")
def quadratic_forms(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["expand", "complete", "vertex"] if tier >= 2 else ["expand", "vertex"])
    if mode in ("expand", "complete"):
        h = rng.randint(-6, 6)
        k = rng.randint(-8, 8)
        # (x - h)^2 + k  expanded: x^2 - 2hx + h^2 + k
        b_coef = -2 * h
        c_coef = h * h + k
        def poly(b, c):
            parts = ["x²"]
            if b:
                parts.append(f"{'+' if b > 0 else '−'} {abs(b)}x" if abs(b) != 1 else f"{'+' if b > 0 else '−'} x")
            if c:
                parts.append(f"{'+' if c > 0 else '−'} {abs(c)}")
            return " ".join(parts)
        if mode == "expand":
            inner = f"(x {'−' if h >= 0 else '+'} {abs(h)})²" if h != 0 else "x²"
            if h == 0:
                inner = "x²"
            stem = T(lang, f"Expand and simplify: ({'x ' + ('−' if h >= 0 else '+') + f' {abs(h)}' if h != 0 else 'x'})² {'+' if k >= 0 else '−'} {abs(k)}.",
                             f"Développe et réduis : ({'x ' + ('−' if h >= 0 else '+') + f' {abs(h)}' if h != 0 else 'x'})² {'+' if k >= 0 else '−'} {abs(k)}.")
            ans = poly(b_coef, c_coef)
            sol = [T(lang, "(x + p)² = x² + 2px + p², then add the constant.",
                             "(x + p)² = x² + 2px + p², puis on ajoute la constante."),
                   T(lang, f"Result: {ans}.", f"Résultat : {ans}.")]
            return question(stem, sol, ans, tier=tier)
        # give expanded form, ask for vertex form
        stem = T(lang,
                 f"Write {poly(b_coef, c_coef)} in the form (x − p)² + q. Give p and q separated by a comma.",
                 f"Écris {poly(b_coef, c_coef)} sous la forme (x − p)² + q. Donne p et q séparés par une virgule.")
        # (kept for 'complete' mode)
        sol = [T(lang, "Complete the square: take half of the x-coefficient and square it.",
                         "On complète le carré : on prend la moitié du coefficient de x et on l'élève au carré."),
               T(lang, f"p = {h} and q = {k}, so the form is (x − {h})² {'+' if k >= 0 else '−'} {abs(k)}.",
                         f"p = {h} et q = {k}, donc la forme est (x − {h})² {'+' if k >= 0 else '−'} {abs(k)}.")]
        return question(stem, sol, f"{h}, {k}", tier=tier)
    h = rng.randint(-5, 5)
    k = rng.randint(-10, 10)
    b_coef, c_coef = -2 * h, h * h + k
    parts = ["x²"]
    if b_coef:
        parts.append(f"{'+' if b_coef > 0 else '−'} {abs(b_coef)}x")
    if c_coef:
        parts.append(f"{'+' if c_coef > 0 else '−'} {abs(c_coef)}")
    expr = " ".join(parts)
    stem = T(lang,
             f"What are the coordinates of the minimum point of y = {expr}?",
             f"Quelles sont les coordonnées du point minimum de y = {expr} ?")
    sol = [T(lang, "The minimum of a parabola opening upward sits at x = −b/(2a) (or complete the square).",
                     "Le minimum d'une parabole tournée vers le haut se situe en x = −b/(2a) (ou en complétant le carré)."),
           T(lang, f"x = {h}; substituting gives y = {k}, so the minimum is ({h}, {k}).",
                     f"x = {h} ; en remplaçant on obtient y = {k}, donc le minimum est ({h}, {k}).")]
    return question(stem, sol, f"({h}, {k})", tier=tier)


# ---------------------------------------------------------------------------
# Grade 9 — geometry & trigonometry
# ---------------------------------------------------------------------------

TRIPLES = [
    (3, 4, 5), (6, 8, 10), (5, 12, 13), (9, 12, 15), (8, 15, 17),
    (7, 24, 25), (10, 24, 26), (12, 16, 20), (9, 12, 15), (12, 35, 37),
    (20, 21, 29), (15, 20, 25), (18, 24, 30), (14, 48, 50), (16, 30, 34),
    (21, 28, 35), (24, 32, 40), (10, 24, 26), (7, 24, 25), (20, 48, 52),
    (12, 35, 37), (15, 36, 39), (18, 80, 82), (16, 63, 65), (27, 36, 45),
    (30, 40, 50), (11, 60, 61), (28, 45, 53), (33, 56, 65), (48, 55, 73),
    (13, 84, 85), (36, 77, 85), (39, 80, 89), (65, 72, 97), (20, 99, 101),
    (24, 43, 49), (17, 144, 145), (19, 180, 181), (25, 312, 313),
]


@family("trig_ratios")
def trig_ratios(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    a, b, c = rng.choice(TRIPLES)
    # sides: a = opposite to angle A, b = adjacent, c hypotenuse
    kind = rng.choice(["sin", "cos", "tan"] if tier >= 2 else ["sin", "cos"])
    if kind == "sin":
        stem = T(lang,
                 f"In the right triangle shown, the legs are {a} and {b} cm and the hypotenuse is {c} cm. "
                 f"Find {kind} of the angle opposite the {a} cm side. Give a fraction in simplest form.",
                 f"Dans le triangle rectangle montré, les côtés de l'angle droit mesurent {a} et {b} cm et l'hypoténuse {c} cm. "
                 f"Trouve le {kind} de l'angle opposé au côté de {a} cm. Donne une fraction irréductible.")
        g = math.gcd(a, c)
        ans = f"{a // g}/{c // g}"
        sol = [T(lang, f"sin = opposite ÷ hypotenuse = {a}/{c}.",
                         f"sin = opposé ÷ hypoténuse = {a}/{c}."),
               T(lang, f"Simplifying by {g}: {ans}.", f"En simplifiant par {g} : {ans}.")]
    elif kind == "cos":
        stem = T(lang,
                 f"In the right triangle shown, the legs are {a} and {b} cm and the hypotenuse is {c} cm. "
                 f"Find {kind} of the angle adjacent to the {b} cm side. Give a fraction in simplest form.",
                 f"Dans le triangle rectangle montré, les côtés de l'angle droit mesurent {a} et {b} cm et l'hypoténuse {c} cm. "
                 f"Trouve le {kind} de l'angle adjacent au côté de {b} cm. Donne une fraction irréductible.")
        g = math.gcd(b, c)
        ans = f"{b // g}/{c // g}"
        sol = [T(lang, f"cos = adjacent ÷ hypotenuse = {b}/{c}.",
                         f"cos = adjacent ÷ hypoténuse = {b}/{c}."),
               T(lang, f"Simplifying by {g}: {ans}.", f"En simplifiant par {g} : {ans}.")]
    else:
        g = math.gcd(a, b)
        ans = f"{a // g}/{b // g}"
        stem = T(lang,
                 f"In the right triangle shown, the legs are {a} and {b} cm and the hypotenuse is {c} cm. "
                 f"Find {kind} of the angle opposite the {a} cm side. Give a fraction in simplest form.",
                 f"Dans le triangle rectangle montré, les côtés de l'angle droit mesurent {a} et {b} cm et l'hypoténuse {c} cm. "
                 f"Trouve le {kind} de l'angle opposé au côté de {a} cm. Donne une fraction irréductible.")
        sol = [T(lang, f"tan = opposite ÷ adjacent = {a}/{b}.",
                         f"tan = opposé ÷ adjacent = {a}/{b}."),
               T(lang, f"Simplifying by {g}: {ans}.", f"En simplifiant par {g} : {ans}.")]
    fig = right_triangle((f"{a} cm", f"{b} cm"), f"{c} cm")
    return question(stem, sol, ans, figure=fig, tier=tier)


@family("pythagoras")
def pythagoras(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["hyp", "leg"] if tier >= 2 else ["hyp", "hyp"])
    a, b, c = rng.choice(TRIPLES)
    if mode == "hyp":
        stem = T(lang,
                 f"A right triangle has legs {a} cm and {b} cm. How long is the hypotenuse?",
                 f"Un triangle rectangle a pour côtés de l'angle droit {a} cm et {b} cm. Quelle est la longueur de l'hypoténuse ?")
        sol = [T(lang, "Pythagoras: hyp² = leg₁² + leg₂².",
                         "Pythagore : hyp² = côté₁² + côté₂²."),
               T(lang, f"{a}² + {b}² = {a * a} + {b * b} = {c * c}, so hyp = {c} cm.",
                         f"{a}² + {b}² = {a * a} + {b * b} = {c * c}, donc hyp = {c} cm.")]
        fig = right_triangle((f"{a} cm", f"{b} cm"), "?")
        return question(stem, sol, f"{c} cm", figure=fig, tier=tier)
    leg = a
    hyp = c
    other = b
    stem = T(lang,
             f"A right triangle has a leg of {other} cm and a hypotenuse of {hyp} cm. "
             f"What is the other leg?",
             f"Un triangle rectangle a un côté de {other} cm et une hypoténuse de {hyp} cm. "
             f"Quel est l'autre côté ?")
    sol = [T(lang, "leg² = hyp² − other leg².",
                     "côté² = hyp² − autre côté²."),
           T(lang, f"{hyp}² − {other}² = {hyp * hyp} − {other * other} = {leg * leg}, so the leg is {leg} cm.",
                     f"{hyp}² − {other}² = {hyp * hyp} − {other * other} = {leg * leg}, donc le côté vaut {leg} cm.")]
    fig = right_triangle((f"? cm", f"{other} cm"), f"{hyp} cm")
    return question(stem, sol, f"{leg} cm", figure=fig, tier=tier)


# ---------------------------------------------------------------------------
# Grade 10 — sequences, exponentials, probability
# ---------------------------------------------------------------------------

@family("seq_patterns")
def seq_patterns(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["next", "missing", "classify"] if tier >= 2 else ["next", "classify"])
    if mode == "next":
        start = rng.randint(-6, 20)
        step = rng.choice([3, 4, 5, 6, 7, 9])
        seq = [start + i * step for i in range(5)]
        if rng.random() < 0.5:
            # geometric
            r = rng.choice([2, 3, -2])
            start = rng.choice([1, 2, 3, 4, 5])
            if r < 0:
                start = rng.choice([2, 4, 6, 8])
            seq = [start * (r ** i) for i in range(5)]
        shown = ", ".join(str(v) for v in seq)
        nxt = seq[-1] + (seq[-1] - seq[-2]) if seq[-1] - seq[-2] == seq[-2] - seq[-3] else seq[-1] * (seq[-1] // seq[-2] if seq[-2] else 1)
        # safer: compute from rule
        if seq[2] - seq[1] == seq[1] - seq[0]:
            nxt = seq[-1] + (seq[1] - seq[0])
        else:
            r = seq[1] // seq[0] if seq[0] else 2
            nxt = seq[-1] * r
        stem = T(lang, f"Continue the pattern: {shown}, … What comes next?",
                         f"Poursuis le motif : {shown}, … Quel terme vient ensuite ?")
        sol = [T(lang, "Check whether the terms grow by a common difference or a common ratio.",
                         "On vérifie si les termes augmentent d'une différence commune ou d'un quotient commun."),
               T(lang, f"Applying the rule once more gives {nxt}.",
                         f"En appliquant encore la règle, on obtient {nxt}.")]
        return question(stem, sol, str(nxt), tier=tier)
    if mode == "missing":
        start = rng.randint(1, 15)
        step = rng.randint(3, 9)
        seq = [start + i * step for i in range(5)]
        pos = rng.randint(1, 4)
        shown = [str(v) for v in seq]
        hidden = shown[pos]
        shown[pos] = "?"
        stem = T(lang, f"A pattern continues: {', '.join(shown)}. Which number is missing?",
                         f"Un motif continue : {', '.join(shown)}. Quel nombre manque ?")
        sol = [T(lang, "The terms increase by a constant difference.",
                         "Les termes augmentent d'une différence constante."),
               T(lang, f"The common difference is {step}, so the missing term is {hidden}.",
                         f"La différence commune vaut {step}, donc le terme manquant est {hidden}.")]
        return question(stem, sol, hidden, tier=tier)
    # classify
    if rng.random() < 0.5:
        start, step = rng.randint(2, 10), rng.randint(3, 9)
        seq = [start + i * step for i in range(4)]
        kind = "arithmetic" if lang == "en" else "arithmétique"
        other = "geometric" if lang == "en" else "géométrique"
    else:
        start, r = rng.randint(2, 6), rng.choice([2, 3])
        seq = [start * (r ** i) for i in range(4)]
        kind = "geometric" if lang == "en" else "géométrique"
        other = "arithmetic" if lang == "en" else "arithmétique"
    shown = ", ".join(str(v) for v in seq)
    stem = T(lang,
             f"The sequence {shown}, … is arithmetic or geometric? Answer arithmetic or geometric.",
             f"La suite {shown}, … est-elle arithmétique ou géométrique ? Réponds par arithmétique ou géométrique.")
    if lang == "en":
        sol = ["An arithmetic sequence adds the same difference; a geometric sequence multiplies by the same ratio.",
               f"Here each term is obtained the same way, so the sequence is {kind}."]
    else:
        sol = ["Une suite arithmétique ajoute la même différence ; une suite géométrique multiplie par le même rapport.",
               f"Ici chaque terme s'obtient de la même façon, donc la suite est {kind}."]
    return question(stem, sol, kind, tier=tier)


@family("seq_nth")
def seq_nth(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["arith", "geom"] if tier >= 2 else ["arith", "arith"])
    if mode == "arith":
        start = rng.randint(-5, 15)
        step = rng.randint(3, 12)
        seq = [start + i * step for i in range(5)]
        if lang == "en":
            stem = (f"Give a rule for term n of the sequence {', '.join(str(v) for v in seq)}, … "
                    f"(write your rule using n)")
            sol = ["An arithmetic rule has the form aₙ = start + (n − 1) × difference.",
                   f"aₙ = {start} + (n − 1) × {step} = {step}n {'+' if start - step >= 0 else '−'} {abs(start - step)}."]
            ans = f"{step}n {'+' if start - step >= 0 else '−'} {abs(start - step)}" if start - step != 0 else f"{step}n"
        else:
            stem = (f"Donne une règle pour le terme de rang n de la suite {', '.join(str(v) for v in seq)}, … "
                    f"(écris ta règle avec n)")
            sol = ["Une règle arithmétique de la forme aₙ = premier terme + (n − 1) × différence.",
                   f"aₙ = {start} + (n − 1) × {step} = {step}n {'+' if start - step >= 0 else '−'} {abs(start - step)}."]
            ans = f"{step}n {'+' if start - step >= 0 else '−'} {abs(start - step)}" if start - step != 0 else f"{step}n"
        # verify equivalence: a_n = start + (n-1)step = step*n + (start - step)
        return question(stem, sol, ans, tier=tier)
    start = rng.choice([2, 3, 4, 5])
    r = rng.choice([2, 3])
    seq = [start * (r ** i) for i in range(5)]
    if lang == "en":
        stem = (f"Give a rule for term n of the geometric sequence {', '.join(str(v) for v in seq)}, … "
                f"(write your rule using n)")
        sol = ["A geometric rule has the form aₙ = first term × ratio^(n − 1).",
               f"aₙ = {start} × {r}^(n − 1)."]
        ans = f"{start} × {r}^(n−1)"
    else:
        stem = (f"Donne une règle pour le terme de rang n de la suite géométrique {', '.join(str(v) for v in seq)}, … "
                f"(écris ta règle avec n)")
        sol = ["Une règle géométrique de la forme aₙ = premier terme × rapport^(n − 1).",
               f"aₙ = {start} × {r}^(n − 1)."]
        ans = f"{start} × {r}^(n−1)"
    return question(stem, sol, ans, tier=tier)


@family("seq_sum")
def seq_sum(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["arith_count", "arith_sum"] if tier >= 2 else ["arith_sum", "arith_count"])
    start = rng.randint(1, 10)
    step = rng.randint(2, 8)
    n_terms = rng.choice([10, 12, 15, 20])
    if mode == "arith_sum":
        # sum of first n terms
        last = start + (n_terms - 1) * step
        total = n_terms * (start + last) // 2
        if lang == "en":
            stem = (f"An arithmetic sequence starts at {start} and increases by {step} each time. "
                    f"What is the sum of its first {n_terms} terms?")
            sol = [f"Last term = {start} + ({n_terms} − 1) × {step} = {last}.",
                   f"Sum = n × (first + last) ÷ 2 = {n_terms} × ({start} + {last}) ÷ 2 = {total}."]
        else:
            stem = (f"Une suite arithmétique commence à {start} et augmente de {step} à chaque terme. "
                    f"Quelle est la somme de ses {n_terms} premiers termes ?")
            sol = [f"Dernier terme = {start} + ({n_terms} − 1) × {step} = {last}.",
                   f"Somme = n × (premier + dernier) ÷ 2 = {n_terms} × ({start} + {last}) ÷ 2 = {total}."]
        return question(stem, sol, str(total), tier=tier)
    # how many terms to reach/exceed
    target = start + rng.randint(4, 12) * step
    count = (target - start) // step + 1
    if lang == "en":
        stem = (f"An arithmetic sequence starts at {start} and increases by {step}. "
                f"How many terms are needed to reach exactly {target} (including the first term)?")
        sol = [f"The terms are start + (k − 1) × step.",
               f"{target} = {start} + (k − 1) × {step} gives k − 1 = {(target - start) // step}, so k = {count} terms."]
    else:
        stem = (f"Une suite arithmétique commence à {start} et augmente de {step}. "
                f"Combien de termes faut-il pour atteindre exactement {target} (le premier compris) ?")
        sol = [f"Les termes sont premier + (k − 1) × différence.",
               f"{target} = {start} + (k − 1) × {step} donne k − 1 = {(target - start) // step}, donc k = {count} termes."]
    return question(stem, sol, str(count), tier=tier)


@family("exp_change")
def exp_change(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["compare", "expression"] if tier >= 2 else ["compare", "expression"])
    if mode == "compare":
        a1, d1 = rng.randint(2, 6), rng.randint(2, 9)
        a2, d2 = rng.randint(2, 6), rng.randint(2, 9)
        # decide which grows faster over 5 steps: ratio^5 vs additive
        base1, base2 = 10, 10
        v1 = base1
        v2 = base2
        for _ in range(5):
            v1 = v1 * a1 + d1
            v2 = v2 * a2 + d2
        pick = "A" if v1 > v2 else "B"
        if lang == "en":
            stem = (f"Sequence A: start 10, each term = previous × {a1} + {d1}. "
                    f"Sequence B: start 10, each term = previous × {a2} + {d2}. "
                    f"After five steps which sequence is larger? Answer A or B.")
            sol = [f"Compute step by step from10 for both sequences.",
                   f"After five steps, A reaches {v1} and B reaches {v2}, so the larger is {pick}."]
        else:
            stem = (f"Suite A : départ 10, chaque terme = précédent × {a1} + {d1}. "
                    f"Suite B : départ 10, chaque terme = précédent × {a2} + {d2}. "
                    f"Après cinq étapes, quelle suite est la plus grande ? Réponds A ou B.")
            sol = [f"On calcule pas à pas depuis 10 pour les deux suites.",
                   f"Après cinq étapes, A vaut {v1} et B vaut {v2}, donc la plus grande est {pick}."]
        return question(stem, sol, pick, tier=tier)
    base = rng.randint(2, 5)
    e1 = rng.randint(2, 4)
    e2 = e1 + rng.randint(1, 3)
    expr = f"{base}^{e1} × {base}^{e2}"
    res = base ** (e1 + e2)
    stem = T(lang, f"Simplify: {expr}. Give your answer as a single power.",
                     f"Simplifie : {expr}. Donne ta réponse sous la forme d'une puissance unique.")
    ans = f"{base}^{e1 + e2}"
    sol = [T(lang, "When multiplying powers with the same base, add the exponents.",
                     "Quand on multiplie des puissences de même base, on additionne les exposants."),
           T(lang, f"{expr} = {base}^{e1 + e2} = {res}.",
                     f"{expr} = {base}^{e1 + e2} = {res}.")]
    return question(stem, sol, ans, tier=tier)


@family("exp_eval")
def exp_eval(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["value", "zero_neg"] if tier >= 2 else ["value", "value"])
    if mode == "value":
        base = rng.randint(2, 6)
        e = rng.randint(3, 5)
        expr = f"{base}^{e}"
        res = base ** e
        stem = T(lang, f"Evaluate: {expr}.", f"Calcule : {expr}.")
        sol = [T(lang, f"Multiply {base} by itself {e} times.",
                         f"On multiplie {base} par lui-même {e} fois."),
               T(lang, f"{expr} = {res}.", f"{expr} = {res}.")]
        return question(stem, sol, str(res), tier=tier)
    kind = rng.choice(["zero", "negative"])
    base = rng.randint(2, 6)
    if kind == "zero":
        stem = T(lang, f"Evaluate: {base}^0.", f"Calcule : {base}^0.")
        sol = [T(lang, "Any non-zero number raised to the power 0 equals 1.",
                         "Tout nombre non nul élevé à la puissance 0 vaut 1."),
               T(lang, f"{base}^0 = 1.", f"{base}^0 = 1.")]
        return question(stem, sol, "1", tier=tier)
    e = rng.randint(1, 3)
    expr = f"{base}^(−{e})"
    res = 1 / (base ** e)
    ans = frac_text(1, base ** e, lang)
    stem = T(lang, f"Evaluate: {expr}. Give a fraction.",
                     f"Calcule : {expr}. Donne une fraction.")
    sol = [T(lang, f"A negative exponent means the reciprocal: {expr} = 1 ÷ {base}^{e}.",
                     f"Un exposant négatif signifie l'inverse : {expr} = 1 ÷ {base}^{e}."),
           T(lang, f"{expr} = {ans}.", f"{expr} = {ans}.")]
    return question(stem, sol, ans, tier=tier)


@family("prob_systems")
def prob_systems(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["independent", "either_or"] if tier >= 2 else ["independent", "independent"])
    if mode == "independent":
        p1_n, p1_d = rng.choice([(1, 2), (1, 3), (2, 5), (3, 4), (1, 4), (2, 3)])
        p2_n, p2_d = rng.choice([(1, 2), (1, 3), (2, 5), (3, 4), (1, 4), (2, 3)])
        num, den = p1_n * p2_n, p1_d * p2_d
        g = math.gcd(num, den)
        ans = f"{num // g}/{den // g}"
        if lang == "en":
            stem = (f"Event A has probability {p1_n}/{p1_d} and independent event B has probability "
                    f"{p2_n}/{p2_d}. What is the probability that both A and B occur? "
                    "Give a fraction in simplest form.")
            sol = ["For independent events, P(A and B) = P(A) × P(B).",
                   f"{p1_n}/{p1_d} × {p2_n}/{p2_d} = {num}/{den}" + (f" = {ans}." if g > 1 else ".")]
        else:
            stem = (f"L'événement A a pour probabilité {p1_n}/{p1_d} et l'événement indépendant B a pour probabilité "
                    f"{p2_n}/{p2_d}. Quelle est la probabilité que A et B se produisent tous les deux ? "
                    "Donne une fraction irréductible.")
            sol = ["Pour des événements indépendants, P(A et B) = P(A) × P(B).",
                   f"{p1_n}/{p1_d} × {p2_n}/{p2_d} = {num}/{den}" + (f" = {ans}." if g > 1 else ".")]
        return question(stem, sol, ans, tier=tier)
    n1, n2 = rng.randint(2, 6), rng.randint(2, 6)
    d = n1 + n2
    g = math.gcd(n1, d)
    if lang == "en":
        stem = (f"A bag holds {n1} green tokens and {n2} yellow tokens. One token is drawn. "
                f"What is the probability of green or yellow? Give a fraction in simplest form.")
        sol = ["Every token is either green or yellow, so the event is certain.",
               f"Favorable outcomes = {n1} + {n2} = {d}; total = {d}; probability = {d}/{d} = 1."]
        ans = "1"
    else:
        stem = (f"Un sac contient {n1} jetons verts et {n2} jetons jaunes. On en tire un. "
                f"Quelle est la probabilité d'obtenir un vert ou un jaune ? Donne une fraction irréductible.")
        sol = ["Tout jeton est vert ou jaune, donc l'événement est certain.",
               f"Favorables = {n1} + {n2} = {d} ; total = {d} ; probabilité = {d}/{d} = 1."]
        ans = "1"
    return question(stem, sol, ans, tier=tier)


@family("conditional_prob")
def conditional_prob(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["draw", "given"] if tier >= 2 else ["draw", "draw"])
    if mode == "draw":
        good, bad = rng.randint(4, 9), rng.randint(1, 4)
        total = good + bad
        # P(first good, second good) without replacement
        num = good * (good - 1)
        den = total * (total - 1)
        g = math.gcd(num, den)
        ans = f"{num // g}/{den // g}"
        if lang == "en":
            stem = (f"A box holds {good} good pens and {bad} defective pens. Two pens are drawn one after "
                    f"another without replacement. What is the probability both pens are good? "
                    "Give a fraction in simplest form.")
            sol = [f"P(first good) = {good}/{total}; after one good pen is removed, P(second good) = {good - 1}/{total - 1}.",
                   f"Multiply: {good}/{total} × {good - 1}/{total - 1} = {num}/{den}" + (f" = {ans}." if g > 1 else ".")]
        else:
            stem = (f"Une boîte contient {good} stylos conformes et {bad} stylos défectueux. On tire deux stylos "
                    f"l'un après l'autre sans remise. Quelle est la probabilité que les deux soient conformes ? "
                    "Donne une fraction irréductible.")
            sol = [f"P(premier conforme) = {good}/{total} ; après retrait, P(deuxième conforme) = {good - 1}/{total - 1}.",
                   f"On multiplie : {good}/{total} × {good - 1}/{total - 1} = {num}/{den}" + (f" = {ans}." if g > 1 else ".")]
        return question(stem, sol, ans, tier=tier)
    a, b, both = rng.randint(8, 20), rng.randint(6, 15), rng.randint(2, 6)
    total = max(a, b) + rng.randint(5, 12)
    while a + b - both > total:
        total = a + b - both + rng.randint(1, 8)
    g = math.gcd(both, a)
    ans = f"{both // g}/{a // g}"
    if lang == "en":
        stem = (f"In a class, {a} students play tennis, {b} swim, and {both} do both. "
                f"A student who plays tennis is chosen at random. What is the probability this student also swims? "
                "Give a fraction in simplest form.")
        sol = ["Condition on the tennis players only: the sample space shrinks to the {a} tennis players.".replace("{a}", str(a)),
               f"Those who also swim: {both}. So P = {both}/{a}" + (f" = {ans}." if g > 1 else ".")]
    else:
        stem = (f"Dans une classe, {a} élèves pratiquent le tennis, {b} la natation, et {both} les deux. "
                f"On choisit au hasard un élève qui joue au tennis. Quelle est la probabilité qu'il nage aussi ? "
                "Donne une fraction irréductible.")
        sol = [f"On se restreint aux {a} joueurs de tennis seulement.",
               f"Ceux qui nagent aussi : {both}. Donc P = {both}/{a}" + (f" = {ans}." if g > 1 else ".")]
    return question(stem, sol, ans, tier=tier)


# ---------------------------------------------------------------------------
# Grade 10 FR — intervals, Thalès
# ---------------------------------------------------------------------------

@family("intervals")
def intervals(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["read", "solve"] if tier >= 2 else ["read", "solve"])
    if mode == "read":
        lo = rng.randint(-10, 5)
        hi = lo + rng.randint(3, 12)
        closed = rng.random() < 0.5
        if lang == "fr":
            br_l = "[" if closed else "]"
            br_r = "]" if closed else "["
        else:
            br_l = "[" if closed else "("
            br_r = "]" if closed else ")"
        interval = f"{br_l}{lo}, {hi}{br_r}"
        if lang == "fr":
            stem = (f"L'intervalle {interval} est-il fermé ou ouvert ? "
                    f"Puis donne le plus petit entier de l'intervalle et le plus grand, séparés par une virgule.")
            sol = [f"Les crochets [ ] signifient que les bornes sont comprises ; les accolades ] [ excluent les bornes.",
                   f"Entiers de {interval} : de {lo} à {hi}." + (" (bornes comprises)" if closed else " (bornes exclues : " + str(lo + 1) + " à " + str(hi - 1) + ")")]
            if closed:
                ans = f"{lo}, {hi}"
            else:
                ans = f"{lo + 1}, {hi - 1}"
        else:
            stem = (f"Interval {interval}: is it closed or open? Then give the smallest and largest integers "
                    f"in the interval, separated by a comma.")
            sol = [f"Square brackets [ ] include the endpoints; reversed brackets ] [ exclude them.",
                   f"Integers in {interval}: from {lo} to {hi}" + (" (endpoints included)." if closed else f" (endpoints excluded: {lo + 1} to {hi - 1}).")]
            ans = f"{lo}, {hi}" if closed else f"{lo + 1}, {hi - 1}"
        return question(stem, sol, ans, tier=tier)
    # solve simple linear inequality
    a = rng.choice([1, 1, 2, 3])
    b = rng.randint(-12, 12)
    c = rng.randint(-10, 20)
    # ax + b <= c  => x <= (c-b)/a
    bound_num = c - b
    if a != 1 and bound_num % a != 0:
        c = b + a * rng.randint(-4, 8)
        bound_num = c - b
    bound = bound_num // a
    sign = rng.choice(["≤", "<", "≥", ">"])
    if a == 1:
        left = f"x + {b}" if b >= 0 else f"x − {abs(b)}"
    else:
        left = f"{a}x + {b}" if b >= 0 else f"{a}x − {abs(b)}"
    if lang == "fr":
        if sign in ("≤", "<"):
            stem = (f"Résous : {left} {sign} {c}. Donne la plus grande entière solution (ou la plus petite si le sens est inversé).")
        else:
            stem = (f"Résous : {left} {sign} {c}. Donne la plus petite entière solution.")
        sol = [f"On isole x en retranchant {b} puis en divisant par {a} : x {sign} {bound}.",
               f"Donc l'ensemble des solutions est x {sign} {bound}."]
    else:
        stem = (f"Solve: {left} {sign} {c}. Give the largest integer solution "
                f"(or the smallest if the inequality is reversed).")
        sol = [f"Isolate x: subtract {b} then divide by {a}: x {sign} {bound}.",
               f"So the solution set is x {sign} {bound}."]
    if sign in ("≤", "<"):
        ans = str(bound)
    else:
        ans = str(bound)
    return question(stem, sol, ans, tier=tier)


@family("thales")
def thales(rng: random.Random, tier: int, lang: str, grade: str) -> dict:
    mode = rng.choice(["find_mn", "find_ac", "ratio"] if tier >= 2 else ["find_mn", "ratio"])
    # AM = p, MB = q, MN // BC => MN = BC * AM/AB
    p = rng.randint(3, 9)
    q = rng.randint(2, 8)
    k = rng.randint(2, 5)
    ab = p + q
    ac = ab * k
    g_pm = math.gcd(p, ab)
    bc_step = ab // g_pm  # bc must be a multiple of this for MN to be a whole number
    bc = bc_step * rng.randint(1, max(1, 30 // bc_step))
    mn = bc * p // ab
    nc = ac - ac * p // ab if (ac * p) % ab == 0 else None
    fig = thales_figure()
    if mode == "find_mn":
        if lang == "fr":
            stem = (f"Sur la figure, MN est parallèle à BC. AM = {p} cm, MB = {q} cm, BC = {bc} cm. "
                    f"Calcule MN (figure : triangle ABC, M sur AB, N sur AC).")
            sol = [f"Par Thalès : MN/BC = AM/AB avec AB = AM + MB = {ab}.",
                   f"MN = {bc} × {p}/{ab} = {mn} cm."]
        else:
            stem = (f"In the figure, MN is parallel to BC. AM = {p} cm, MB = {q} cm, BC = {bc} cm. "
                    f"Find MN (triangle ABC, M on AB, N on AC).")
            sol = [f"Thales: MN/BC = AM/AB with AB = AM + MB = {ab}.",
                   f"MN = {bc} × {p}/{ab} = {mn} cm."]
        return question(stem, sol, f"{mn} cm", figure=fig, tier=tier)
    if mode == "find_ac":
        # give AM, MB, AC? no — find AB from AM and ratio
        ratio_num = p
        ratio_den = ab
        if lang == "fr":
            stem = (f"Sur la figure, MN // BC, avec AM = {p} cm et MB = {q} cm. "
                    f"Quelle est la longueur AB ?")
            sol = [f"AB = AM + MB.", f"AB = {p} + {q} = {ab} cm."]
        else:
            stem = (f"In the figure, MN is parallel to BC, with AM = {p} cm and MB = {q} cm. "
                    f"What is the length of AB?")
            sol = ["AB = AM + MB.", f"AB = {p} + {q} = {ab} cm."]
        return question(stem, sol, f"{ab} cm", figure=fig, tier=tier)
    # ratio question
    if lang == "fr":
        stem = (f"Sur la figure, MN // BC, M sur AB et N sur AC. AM = {p} cm, MB = {q} cm. "
                f"Écris le rapport AM/AB sous forme irréductible.")
        sol = [f"AB = AM + MB = {ab} cm.",
               f"AM/AB = {p}/{ab}" + (f" = {p // math.gcd(p, ab)}/{ab // math.gcd(p, ab)}." if math.gcd(p, ab) > 1 else ".")]
        g = math.gcd(p, ab)
        ans = f"{p // g}/{ab // g}"
    else:
        stem = (f"In the figure, MN is parallel to BC, M on AB and N on AC. "
                f"AM = {p} cm, MB = {q} cm. Write the ratio AM/AB in simplest form.")
        sol = [f"AB = AM + MB = {ab} cm.",
               f"AM/AB = {p}/{ab}" + (f" = {p // math.gcd(p, ab)}/{ab // math.gcd(p, ab)}." if math.gcd(p, ab) > 1 else ".")]
        g = math.gcd(p, ab)
        ans = f"{p // g}/{ab // g}"
    return question(stem, sol, ans, figure=fig, tier=tier)
