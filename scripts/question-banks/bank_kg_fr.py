"""KG · Banque de questions en français (200 items).

AOC approuvés (soumission Evalora, classe KG) : le nombre qui vient immédiatement
avant / entre / après, comparaison, suite numérique, dénombrement des quantités,
les formes géométriques, compter à rebours, les solides, ordonner les nombres par
ordre croissant, identification des nombres parmi d'autres, addition, soustraction.

Tout est traité à l'oral et visuellement : les nombres restent petits, chaque
solution renvoie à une manipulation concrète (compter, montrer, ranger).
"""
from __future__ import annotations

from typing import Dict

import gen_common as g

AV = "Le nombre qui vient immédiatement avant, entre, après"
CP = "Comparaison des nombres"
SU = "Suite numérique"
DE = "Dénombrement des quantités"
FO = "Les formes géométriques"
RE = "Compter à rebours"
SO = "Les solides"
OR = "Ordonner les nombres par ordre croissant"
ID = "Identification des nombres parmi d'autres"
AD = "Addition"
SS = "Soustraction"


def build() -> Dict:
    b = g.Bank("KG-FR", "KG", "KG", "fr",
               [AV, CP, SU, DE, FO, RE, SO, OR, ID, AD, SS], seed=901)

    # ── avant / entre / après ────────────────────────────────────────
    for n in (2, 3, 4, 5, 6, 7, 8, 9):
        b.add(AV, "easy", f"Quel nombre vient juste après ${n}$ ?", f"${n + 1}$",
              [f"${n - 1}$", f"${n + 2}$", f"${n}$"],
              f"On récite la comptine : après ${n}$ vient ${n + 1}$.",
              "Dire le nombre qui suit un nombre donné.")

    for n in (3, 4, 5, 6, 7, 8):
        b.add(AV, "easy", f"Quel nombre vient juste avant ${n}$ ?", f"${n - 1}$",
              [f"${n + 1}$", f"${n}$", f"${n - 2}$"],
              f"En comptant on dit ${n - 1}$ puis ${n}$ : le nombre juste avant est ${n - 1}$.",
              "Dire le nombre qui précède un nombre donné.")

    for a in (1, 2, 3, 4, 5):
        b.add(AV, "medium", f"Quel nombre se trouve entre ${a}$ et ${a + 2}$ ?", f"${a + 1}$",
              [f"${a}$", f"${a + 2}$", f"${a + 3}$"],
              f"On compte ${a}$, puis ${a + 1}$, puis ${a + 2}$ : le nombre du milieu est "
              f"${a + 1}$.",
              "Trouver le nombre situé entre deux nombres.",
              g.nl({"span": (0, 8), "ticks": [(k, str(k)) for k in range(0, 9)],
                    "marks": [a, a + 1, a + 2]}))

    # ── comparaison ──────────────────────────────────────────────────
    pairs = [(2, 5), (4, 3), (6, 2), (7, 2), (1, 8), (5, 4)]
    for x, y in pairs:
        if x == y:
            correct = "les deux nombres sont égaux"
            wrongs = [f"${x}$ est plus grand", f"${y}$ est plus grand", "on ne peut pas savoir"]
        elif x > y:
            correct = f"${x}$ est plus grand"
            wrongs = [f"${y}$ est plus grand", "les deux nombres sont égaux",
                      "on ne peut pas savoir"]
        else:
            correct = f"${y}$ est plus grand"
            wrongs = [f"${x}$ est plus grand", "les deux nombres sont égaux",
                      "on ne peut pas savoir"]
        b.add(CP, "easy", f"Entre ${x}$ et ${y}$, quel nombre est le plus grand ?", correct,
              wrongs,
              f"On compte jusqu'à ${max(x, y)}$ : le nombre atteint en dernier est le plus "
              f"grand. Ici la comparaison donne la réponse proposée.",
              "Comparer deux quantités de 1 à 9.")

    for x, y in ((3, 8), (6, 2), (5, 5), (1, 4)):
        b.add(CP, "medium",
              f"Place le bon signe entre ${x}$ et ${y}$ : $<$ , $>$ ou $=$.",
              f"${x} < {y}$" if x < y else (f"${x} > {y}$" if x > y else f"${x} = {y}$"),
              [f"${x} > {y}$" if x < y else f"${x} < {y}$", f"${x} = {y}$",
               f"${x} + {y}$"],
              f"Le nombre le plus petit est celui que l'on atteint en premier en comptant ; "
              f"le signe s'ouvre toujours vers le plus grand.",
              "Utiliser les signes de comparaison.")

    # ── suite numérique ──────────────────────────────────────────────
    for start, step in ((1, 1), (2, 2), (5, 1), (0, 2), (3, 3)):
        seq = [start + k * step for k in range(4)]
        b.add(SU, "medium",
              f"Quel nombre continue la suite : ${seq[0]}$, ${seq[1]}$, ${seq[2]}$, ${seq[3]}$, … ?",
              f"${start + 4 * step}$",
              [f"${start + 3 * step}$", f"${start + 5 * step + 1}$", f"${start + 2 * step}$"],
              f"À chaque fois on ajoute ${step}$ : le nombre suivant est "
              f"${seq[3]} + {step} = {start + 4 * step}$.",
              "Continuer une suite numérique régulière.")

    for start in (9, 10, 12, 15):
        b.add(SU, "medium", f"Quel nombre continue la suite : ${start}$, ${start + 1}$, "
              f"${start + 2}$, … ?", f"${start + 3}$",
              [f"${start + 2}$", f"${start + 4}$", f"${start - 1}$"],
              f"On ajoute $1$ à chaque étape, donc après ${start + 2}$ vient ${start + 3}$.",
              "Poursuivre une suite de un en un.")

    for k in (1, 2, 3):
        b.add(SU, "hard",
              f"Observe la suite $2$, $4$, $6$, $8$ … Quel est le nombre suivant "
              f"(question {k}) ?", "$10$",
              ["$9$", "$11$", "$12$"],
              "On saute de deux en deux : $8$ et encore deux font $10$.",
              "Reconnaître une suite de deux en deux.")

    # ── dénombrement ─────────────────────────────────────────────────
    for n in (3, 4, 5, 6, 7, 8):
        b.add(DE, "easy", f"Combien y a-t-il de jetons sur la figure ${n}$ ?", f"${n}$",
              [f"${n + 1}$", f"${n - 1}$", f"${n + 2}$"],
              f"On pointe chaque jeton en comptant : il y en a exactement ${n}$.",
              "Dénombrer une collection de jetons.",
              g.geom("dot_pair", {"left": n, "right": 0, "caption": "compte les jetons"}))

    for left, right in ((2, 3), (3, 4), (1, 5), (4, 2)):
        b.add(DE, "medium",
              f"Combien de jetons en tout ? (${left}$ jetons et ${right}$ jetons)",
              f"${left + right}$",
              [f"${left + right + 1}$", f"${abs(left - right)}$", f"${left + right - 1}$"],
              f"On compte les deux groupes ensemble : ${left} + {right} = {left + right}$.",
              "Dénombrer la réunion de deux collections.",
              g.geom("dot_pair", {"left": left, "right": right, "caption": "combien en tout ?"}))

    for n in (4, 5, 6):
        b.add(DE, "medium",
              f"Associe chaque jeton à un doigt. Combien de jetons peut-on encore ajouter si "
              f"on a ${n}$ jetons sur $10$ doigts ?", f"${10 - n}$",
              [f"${n}$", f"${10 - n + 1}$", f"${10 - n - 1}$"],
              f"Il reste ${10} - {n} = {10 - n}$ places libres.",
              "Compléter une collection pour aller jusqu'à dix.")

    # ── formes géométriques ──────────────────────────────────────────
    shapes = [("carré", "quatre côtés de même longueur"), ("triangle", "trois côtés"),
              ("rectangle", "quatre côtés et quatre angles droits"), ("cercle", "aucun côté droit")]
    for name, desc in shapes:
        b.add(FO, "easy", f"Quelle figure a {desc} ?", name.capitalize(),
              [n.capitalize() for n, _ in shapes if n != name][:3],
              f"La figure décrite est le {name} : c'est sa définition.",
              "Reconnaître les figures planes usuelles.")

    for name, sides in (("carré", 4), ("triangle", 3), ("rectangle", 4)):
        b.add(FO, "medium", f"Combien de côtés possède un {name} ?", f"${sides}$",
              [f"${sides + 1}$", f"${sides - 1}$", f"$0$"],
              f"On compte les côtés du {name} en suivant son contour : il y en a ${sides}$.",
              "Compter les côtés d'une figure plane.")

    for idx, kind in enumerate(("square", "triangle", "rectangle", "circle")):
        b.add(FO, "medium",
              f"Regarde la figure {idx + 1}. Combien de côtés a-t-elle ?",
              "$4$" if kind in ("square", "rectangle") else ("$3$" if kind == "triangle" else "$0$"),
              ["$0$" if kind != "circle" else "$4$", "$5$",
               "$4$" if kind == "triangle" else "$3$"],
              "Un carré et un rectangle ont quatre côtés, un triangle en a trois, un cercle "
              "n'a pas de côté droit.",
              "Décrire une figure à partir de son dessin.",
              g.geom("polygon", {"kind": kind, "size": (200, 200)}))

    # ── compter à rebours ────────────────────────────────────────────
    for n in (10, 9, 8, 7, 6, 5):
        b.add(RE, "medium", f"Quel nombre dit-on juste après ${n}$ quand on compte à rebours ?",
              f"${n - 1}$", [f"${n + 1}$", f"${n - 2}$", f"${n}$"],
              f"À rebours on recule de un : après ${n}$ on dit ${n - 1}$.",
              "Réciter la comptine numérique à rebours.")

    for n in (5, 6, 7, 8):
        b.add(RE, "medium",
              f"On a ${n}$ cubes et on en retire un. Combien en reste-t-il ?", f"${n - 1}$",
              [f"${n + 1}$", f"${n - 2}$", f"${n}$"],
              f"Retirer un cube, c'est reculer d'une place : il en reste ${n - 1}$.",
              "Relier le retrait d'un objet et le recul de un.")

    # ── solides ──────────────────────────────────────────────────────
    solids = [("le cube", "six faces carrées"), ("la boule", "peut rouler dans tous les sens"),
              ("le cylindre", "peut rouler et a deux faces rondes"),
              ("le pavé droit", "a six faces rectangulaires")]
    for name, desc in solids:
        b.add(SO, "medium", f"Quel solide {desc} ?", name.capitalize(),
              [n.capitalize() for n, _ in solids if n != name][:3],
              f"C'est bien {name} : on le reconnaît en le touchant et en le faisant rouler.",
              "Reconnaître les solides usuels.")

    for name, faces in (("cube", 6), ("pavé droit", 6), ("cylindre", 3)):
        b.add(SO, "hard", f"Combien de faces possède un {name} ?", f"${faces}$",
              [f"${faces + 1}$", f"${faces - 1}$" if faces > 1 else "$1$", "$0$"],
              f"On compte les faces du {name} en le faisant tourner : il y en a ${faces}$.",
              "Compter les faces d'un solide.")

    for idx in range(3):
        b.add(SO, "easy",
              f"Quel objet de la classe ressemble le plus à un cube (question {idx + 1}) ?",
              "un dé", ["une balle", "une boîte de conserve", "une feuille de papier"],
              "Un dé a six faces carrées, comme un cube ; la balle est une boule, la boîte de "
              "conserve un cylindre.",
              "Associer un solide à un objet du quotidien.",
              g.geom("cuboid", {"dims": (150, 130, 130), "labels": {"a": "", "b": "", "c": ""},
                                "size": (400, 280)}))

    # ── ordre croissant ─────────────────────────────────────────────
    orders = ([3, 5, 7], [1, 4, 8], [2, 3, 6], [4, 6, 9], [0, 2, 5])
    for vals in orders:
        b.add(OR, "medium",
              f"Range ces nombres du plus petit au plus grand : ${vals[1]}$, ${vals[2]}$, "
              f"${vals[0]}$.", " ; ".join(f"${v}$" for v in vals),
              [" ; ".join(f"${v}$" for v in reversed(vals)),
               " ; ".join(f"${v}$" for v in [vals[1], vals[0], vals[2]]),
               " ; ".join(f"${v}$" for v in [vals[2], vals[0], vals[1]])],
              f"On compare les trois nombres et on les place du plus petit au plus grand : "
              f"{' puis '.join(str(v) for v in vals)}.",
              "Ranger trois nombres en ordre croissant.")

    for vals in ([6, 4, 9, 2], [1, 7, 3, 5]):
        b.add(OR, "hard",
              f"Quel nombre est le plus petit de la liste : ${vals[0]}$, ${vals[1]}$, "
              f"${vals[2]}$, ${vals[3]}$ ?", f"${min(vals)}$",
              [f"${max(vals)}$", f"${sorted(vals)[1]}$", f"${vals[0]}$"],
              f"En comparant les quatre nombres, le plus petit est ${min(vals)}$.",
              "Repérer le plus petit élément d'une liste.")

    # ── identification des nombres ──────────────────────────────────
    for target, pool in ((6, (9, 6, 3, 8)), (4, (1, 7, 4, 2)), (7, (3, 5, 9, 7)),
                         (2, (8, 2, 5, 6)), (5, (4, 5, 1, 3))):
        idx = pool.index(target)
        b.add(ID, "easy",
              f"Dans la liste ${pool[0]}$, ${pool[1]}$, ${pool[2]}$, ${pool[3]}$, quel est le "
              f"nombre ${target}$ ?", f"le ${idx + 1}e nombre",
              [f"le {k + 1}e nombre" for k in range(4) if k != idx],
              f"En lisant la liste de gauche à droite, ${target}$ occupe la place numéro "
              f"{idx + 1}.",
              "Retrouver un nombre écrit parmi d'autres.")

    for target in (3, 6, 9):
        b.add(ID, "medium",
              f"Parmi ces écritures, laquelle représente le nombre ${target}$ ?",
              f"{target}", [f"{target + 1}", f"{target - 1}", f"{target}{target}"],
              f"Le nombre ${target}$ s'écrit avec le chiffre ${target}$.",
              "Reconnaître l'écriture chiffrée d'un nombre.")

    # ── addition ─────────────────────────────────────────────────────
    sums = [(1, 2), (2, 3), (4, 1), (3, 3), (5, 2), (2, 6), (4, 4), (1, 8)]
    for x, y in sums:
        b.add(AD, "medium", f"Combien font ${x}$ jetons et ${y}$ jetons ?", f"${x + y}$",
              [f"${x + y + 1}$", f"${abs(x - y)}$", f"${x + y - 1}$"],
              f"On réunit les deux groupes et on compte tout : ${x} + {y} = {x + y}$.",
              "Additionner deux petites quantités en les réunissant.",
              g.geom("dot_pair", {"left": x, "right": y, "caption": "combien en tout ?"}))

    for x, y in ((1, 1), (2, 2), (3, 1), (4, 5)):
        b.add(AD, "easy", f"Calcule ${x} + {y}$.", f"${x + y}$",
              [f"${x + y + 1}$", f"${x + y - 1}$", f"${x * y}$"],
              f"${x} + {y} = {x + y}$ : on avance de ${y}$ places à partir de ${x}$.",
              "Calculer une somme de petits nombres.")

    # ── soustraction ─────────────────────────────────────────────────
    diffs = [(5, 2), (6, 3), (7, 4), (8, 1), (9, 5), (4, 2)]
    for total, removed in diffs:
        b.add(SS, "medium",
              f"On a ${total}$ jetons et on en enlève ${removed}$. Combien en reste-t-il ?",
              f"${total - removed}$",
              [f"${total + removed}$", f"${total - removed + 1}$", f"${total - removed - 1}$"],
              f"Enlever ${removed}$ jetons revient à compter à rebours de ${removed}$ places : "
              f"il reste ${total - removed}$.",
              "Soustraire en enlevant des objets.")

    for total, removed in ((3, 1), (6, 4), (8, 6), (9, 9)):
        b.add(SS, "medium", f"Calcule ${total} - {removed}$.", f"${total - removed}$",
              [f"${total + removed}$", f"${total - removed + 1}$" if total - removed + 1 != total else "$1$",
               f"${removed}$"],
              f"${total} - {removed} = {total - removed}$ : on recule de ${removed}$ places.",
              "Calculer une différence de petits nombres.")


    # ── compléments : mêmes AOC, situations concrètes ───────────────
    for n in (1, 2, 3, 4, 5, 6, 7):
        b.add(AV, "easy",
              f"Sur la file numérique, quel nombre est écrit juste après ${n}$ ?", f"${n + 1}$",
              [f"${n - 1}$", f"${n + 2}$", f"${n + 3}$"],
              f"En avançant d'une case sur la file numérique on trouve ${n + 1}$.",
              "Lire le successeur sur une file numérique.",
              g.nl({"span": (0, 10), "ticks": [(k, str(k)) for k in range(11)], "marks": [n, n + 1]}))

    for n in (2, 3, 4, 5, 6):
        b.add(AV, "medium",
              f"Le nombre ${n}$ est-il entre ${n - 1}$ et ${n + 1}$ ?", "oui",
              ["non, il est plus grand", "non, il est plus petit", "on ne peut pas savoir"],
              f"En comptant on passe par ${n - 1}$, puis ${n}$, puis ${n + 1}$ : ${n}$ est bien "
              f"entre les deux.",
              "Vérifier qu'un nombre est encadré par deux autres.")

    for x, y in ((7, 3), (2, 6), (8, 8), (5, 1), (4, 9)):
        b.add(CP, "medium",
              f"Quel nombre est le plus petit : ${x}$ ou ${y}$ ?", f"${min(x, y)}$",
              [f"${max(x, y)}$", f"${x + y}$", f"${abs(x - y)}$"],
              f"En comptant, on atteint ${min(x, y)}$ avant ${max(x, y)}$ : le plus petit est "
              f"${min(x, y)}$.",
              "Repérer le plus petit de deux nombres.")

    for start, count in ((1, 4), (0, 5), (2, 3), (5, 4)):
        b.add(SU, "medium",
              f"On compte à partir de ${start}$ : quel nombre dit-on en {count + 1}e position ?",
              f"${start + count}$",
              [f"${start + count + 1}$", f"${start + count - 1}$", f"${count}$"],
              f"On dit ${start}$ en premier, puis on avance de ${count}$ pas : on arrive sur "
              f"${start + count}$.",
              "Avancer d'un nombre donné de pas dans la comptine.")

    for n in (2, 3, 4, 5, 6, 7):
        b.add(DE, "easy",
              f"Compte les points de la figure numéro {n} : combien en trouves-tu ?", f"${n}$",
              [f"${n + 1}$", f"${n - 1}$", f"${n + 2}$"],
              f"Chaque point est compté une seule fois : il y en a ${n}$.",
              "Compter des points disposés en collection.",
              g.geom("dot_pair", {"left": n, "right": 0, "caption": "compte les points"}))

    for idx, (n, kind) in enumerate(((0, "circle"), (1, "triangle"), (2, "square"),
                                     (3, "rectangle"))):
        b.add(FO, "medium",
              f"Figure {idx + 1} : de quelle forme s'agit-il ?",
              {"circle": "un cercle", "triangle": "un triangle", "square": "un carré",
               "rectangle": "un rectangle"}[kind],
              [v for k, v in (("circle", "un cercle"), ("triangle", "un triangle"),
                              ("square", "un carré"), ("rectangle", "un rectangle")) if k != kind][:3],
              "On observe le contour : le nombre de côtés et leur longueur donnent le nom de la "
              "figure.",
              g.geom("polygon", {"kind": kind, "size": (190, 190)}))

    for n in (10, 9, 8, 7, 6, 5, 4):
        b.add(RE, "easy",
              f"En comptant à rebours, quel nombre vient avant ${n}$ ?" if n < 10 else
              f"En comptant à rebours à partir de $10$, quel nombre dit-on en premier ?",
              f"${n - 1}$" if n < 10 else "$9$",
              [f"${n + 1}$" if n < 10 else "$10$", f"${n - 2}$" if n > 1 else "$0$",
               f"${n}$" if n < 10 else "$8$"],
              f"À rebours on recule de un à chaque étape : après ${n}$ vient ${n - 1}$."
              if n < 10 else "On commence par dire $10$, puis $9$, puis $8$ : le premier nombre "
                             "après le départ est $9$.",
              "Reculer de un dans la comptine.")

    for name, rolls in (("la boule", True), ("le cube", False), ("le pavé droit", False),
                        ("le cylindre", True)):
        b.add(SO, "medium",
              f"Est-ce que {name} peut rouler ?", "oui" if rolls else "non",
              ["non" if rolls else "oui", "seulement sur le sable", "seulement s'il est petit"],
              f"{name} a des faces courbes" if rolls else
              f"{name} n'a que des faces planes : il ne peut pas rouler.",
              "Observer les faces d'un solide pour savoir s'il roule.")

    for vals in ([2, 4, 6], [1, 3, 5], [3, 4, 8], [0, 1, 9]):
        b.add(OR, "easy",
              f"Quel est le plus grand nombre de la liste : ${vals[0]}$, ${vals[1]}$, "
              f"${vals[2]}$ ?", f"${max(vals)}$",
              [f"${min(vals)}$", f"${sorted(vals)[1]}$", f"${vals[0]}$"],
              f"En comparant les trois nombres, le plus grand est ${max(vals)}$.",
              "Repérer le plus grand élément d'une liste.")

    for target in (2, 4, 6, 8):
        b.add(ID, "medium",
              f"Combien de fois vois-tu le chiffre ${target}$ dans la liste "
              f"${target}$, ${target + 1}$, ${target}$, ${target - 1}$ ?", "$2$",
              ["$1$", "$3$", "$0$"],
              f"Le chiffre ${target}$ apparaît deux fois : en première et en troisième position.",
              "Repérer les occurrences d'un même chiffre.")

    for x, y in ((2, 4), (3, 5), (1, 6), (4, 3), (2, 7)):
        b.add(AD, "medium",
              f"Sur les doigts, ${x}$ doigts levés puis ${y}$ doigts levés : combien de doigts "
              f"levés en tout ?", f"${x + y}$",
              [f"${x + y + 1}$", f"${x + y - 1}$", f"${abs(x - y)}$"],
              f"On réunit les doigts levés et on compte : ${x} + {y} = {x + y}$.",
              "Additionner en comptant sur ses doigts.")

    for total, keep in ((6, 2), (7, 3), (8, 4), (9, 2), (5, 1)):
        b.add(SS, "medium",
              f"On a ${total}$ cubes, on en cache ${total - keep}$. Combien en reste-t-il "
              f"visible ?", f"${keep}$",
              [f"${total}$", f"${keep + 1}$", f"${keep - 1}$" if keep > 0 else "$0$"],
              f"Il reste ce qui n'a pas été caché : ${total} - {total - keep} = {keep}$.",
              "Retrouver une quantité après un retrait.")


    for n in (1, 2, 3, 4, 5):
        b.add(AV, "medium",
              f"Le facteur dépose un courrier au numéro ${n + 1}$, puis au numéro ${n + 2}$. "
              f"Quel numéro vient juste avant ${n + 2}$ ?", f"${n + 1}$",
              [f"${n + 3}$", f"${n}$", f"${n + 2}$"],
              f"Les numéros se suivent : avant ${n + 2}$ on trouve ${n + 1}$.",
              "Retrouver le prédécesseur dans une situation de la vie quotidienne.")

    for x, y in ((6, 4), (7, 5), (8, 3), (5, 2)):
        b.add(CP, "easy",
              f"Range ces deux nombres du plus petit au plus grand : ${x}$ et ${y}$.",
              f"${min(x, y)}$ puis ${max(x, y)}$",
              [f"${max(x, y)}$ puis ${min(x, y)}$", f"${x}$ puis ${x}$",
               f"${y}$ puis ${y}$"],
              f"On compare les deux nombres : le plus petit se dit en premier, donc "
              f"${min(x, y)}$ vient avant ${max(x, y)}$.",
              "Ordonner deux nombres.")

    for start in (1, 2, 3):
        b.add(SU, "easy",
              f"Voici une file de nombres : ${start}$, ${start + 1}$, ${start + 2}$, … . Quel "
              f"nombre vient après ${start + 2}$ ?", f"${start + 3}$",
              [f"${start + 4}$", f"${start + 1}$", f"${start}$"],
              f"La file avance de un en un : après ${start + 2}$ vient ${start + 3}$.",
              "Prolonger une file numérique de un en un.")

    for idx, n in enumerate((3, 4, 5, 6)):
        b.add(DE, "medium",
              f"Série {idx + 1} : chaque panier contient deux jetons. Combien de jetons dans "
              f"${n}$ paniers ?", f"${2 * n}$", [f"${n}$", f"${2 * n + 2}$", f"${2 * n - 1}$"],
              f"On compte de deux en deux : ${n} \\times 2 = {2 * n}$ jetons.",
              "Compter par groupes de deux.")

    b.add(FO, "easy", "Quelle figure est entièrement ronde et n'a aucun sommet ?",
          "le cercle", ["le carré", "le triangle", "le rectangle"],
          "Le cercle n'a ni côté droit ni sommet : son contour est une courbe fermée.",
          "Reconnaître le cercle par son contour.")

    for idx, (name, vertices) in enumerate((("le carré", 4), ("le triangle", 3),
                                            ("le rectangle", 4))):
        b.add(FO, "medium",
              f"Question {idx + 1} : combien de sommets possède {name} ?", f"${vertices}$",
              [f"${vertices + 1}$", f"${vertices - 1}$", "$0$"],
              f"On compte les coins de {name} : il y a ${vertices}$ sommets.",
              "Compter les sommets d'une figure plane.")

    for n in (10, 9, 8, 7, 6):
        b.add(RE, "medium",
              f"On récite la comptine à rebours : $10$, $9$, $8$ … Quel nombre vient après "
              f"${n}$ ?" if n < 10 else
              f"On récite la comptine à rebours à partir de $10$. Quel nombre dit-on en troisième "
              f"position ?",
              f"${n - 1}$" if n < 10 else "$8$",
              [f"${n + 1}$" if n < 10 else "$9$", f"${n - 2}$" if n > 1 else "$0$",
               f"${n}$" if n < 10 else "$10$"],
              "À rebours chaque étape retire un : on descend donc de un à chaque nombre dit.",
              "Suivre une comptine à rebours.")

    for idx, name in enumerate(("le cube", "le pavé droit", "la boule", "le cylindre")):
        b.add(SO, "medium",
              f"Série {idx + 1} : {name} a-t-il des faces planes ?",
              "non" if name == "la boule" else "oui",
              ["oui" if name == "la boule" else "non", "seulement une",
               "seulement s'il est transparent"],
              f"{name} possède des faces planes" if name != "la boule"
              else f"{name} n'a aucune face plane : sa surface est entièrement courbe.",
              "Distinguer faces planes et surfaces courbes.")

    for vals in ([3, 2, 5], [1, 6, 4], [7, 3, 9], [8, 5, 2]):
        b.add(OR, "medium",
              f"Dans la liste ${vals[0]}$, ${vals[1]}$, ${vals[2]}$, quel nombre est au milieu "
              f"quand on range du plus petit au plus grand ?", f"${sorted(vals)[1]}$",
              [f"${min(vals)}$", f"${max(vals)}$", f"${vals[0]}$"],
              f"Dans l'ordre croissant on écrit {' puis '.join(str(v) for v in sorted(vals))} : "
              f"le nombre du milieu est ${sorted(vals)[1]}$.",
              "Trouver la valeur médiane de trois nombres.")

    for target in (1, 5, 9):
        b.add(ID, "easy",
              f"Montre le nombre ${target}$. Combien de doigts lèverais-tu (deux mains) ?",
              f"${target}$", [f"${target + 1}$", f"${target - 1}$" if target > 1 else "$2$",
                              f"${10 - target}$"],
              f"Le nombre {target} se montre en levant autant de doigts.",
              "Associer un nombre à une quantité de doigts.")

    for x, y in ((3, 2), (4, 4), (6, 2), (5, 4)):
        b.add(AD, "easy",
              f"Il y a ${x}$ filles et ${y}$ garçons dans le groupe. Combien d'enfants en tout ?",
              f"${x + y}$", [f"${x + y + 1}$", f"${abs(x - y)}$", f"${x + y - 1}$"],
              f"On réunit les deux groupes : ${x} + {y} = {x + y}$ enfants.",
              "Additionner deux effectifs dans une situation concrète.")

    for total, gone in ((5, 3), (6, 1), (7, 5), (8, 2), (9, 4)):
        b.add(SS, "easy",
              f"Il y avait ${total}$ oiseaux, ${gone}$ se sont envolés. Combien en reste-t-il ?",
              f"${total - gone}$",
              [f"${total + gone}$", f"${total - gone + 1}$", f"${gone}$"],
              f"Ceux qui restent, ce sont ceux qui ne se sont pas envolés : "
              f"${total} - {gone} = {total - gone}$.",
              "Soustraire dans une situation de retrait.")

    return b.section()
