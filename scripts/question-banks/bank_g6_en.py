"""Grade 6 / CM2 — MYP 1 · English question bank (200 items).

AOCs, as approved (Oluwole Ayokunmi Esther, 2026-12-06):

    1. Place values of larger numbers and of decimals
    2. Factors: LCM and HCF
    3. Negative and positive numbers
    4. Roots and cube roots
    5. Equations, substitution method, integers
    6. Basic geometrical ideas — lines, point, ray, segment, types of angles
"""
from __future__ import annotations

from math import gcd
from typing import Dict

import gen_common as g

P = "Place values"
F = "Factors: LCM and HCF"
I = "Negative and positive numbers"
R = "Roots and cube roots"
E = "Equations, substitution method, integers"
G = "Basic geometrical ideas"


def build() -> Dict:
    b = g.Bank("G6-EN", "Grade 6", "Grade 6 / CM2 — MYP 1", "en", [P, F, I, R, E, G], seed=606)

    # ── place values ───────────────────────────────────────────────────
    PLACES = ["units", "tens", "hundreds", "thousands", "ten thousands",
              "hundred thousands", "millions"]
    for n in (37_568, 207_431, 5_690_127, 81_704, 47_500):
        digits = str(n)
        if "7" not in digits:
            raise ValueError(f"item needs a 7 in {digits}")
        col = len(digits) - 1 - digits.index("7")
        place = PLACES[col]
        value = 7 * 10 ** col
        b.add(P, "medium", f"What is the value of the digit $7$ in ${n:,}$?",
              f"${value:,}$",
              [f"${7 * 10 ** max(col - 1, 0):,}$", f"$7$", f"${7 * 10 ** (col + 1):,}$"],
              f"In ${n:,}$ the digit $7$ stands in the {place} column, so its value is "
              f"$7 \\times {10 ** col:,} = {value:,}$.",
              "Identify the value of a digit in a large number.")

    for n, shift, ans in ((45_600, 10, 456_000), (3_208, 100, 320_800), (72_500, 1000, 72_500_000)):
        b.add(P, "medium", f"What is ${n:,} \\times {shift:,}$?", f"${ans:,}$",
              [f"${ans // 10:,}$", f"${ans * 10:,}$", f"${n:,}$"],
              f"Multiplying by ${shift:,}$ moves every digit {len(str(shift)) - 1} place(s) "
              f"to the left, so ${n:,} \\times {shift:,} = {ans:,}$.",
              "Multiply by powers of ten.")

    for value, places in ((0.45, 2), (3.067, 3), (12.5, 1), (0.008, 3)):
        b.add(P, "hard", f"How many decimal places does ${value}$ have?", f"${places}$",
              [f"${places + 1}$", f"${max(places - 1, 1)}$", f"${places + 2}$"],
              f"Count the digits after the decimal point in ${value}$: there are ${places}$.",
              "Count decimal places and read decimal fractions.")

    for value, digits, den in (("0.7", "7", 10), ("0.35", "35", 100), ("4.09", "409", 100),
                               ("0.125", "125", 1000)):
        b.add(P, "medium", f"Write ${value}$ as a fraction over a power of ten.",
              f"$\\frac{{{digits}}}{{{den}}}$",
              [f"$\\frac{{{digits}}}{{{den // 10 if den > 10 else den * 10}}}$",
               f"$\\frac{{{digits}}}{{{den * 10}}}$", f"$\\frac{{{digits}}}{{{den // 100 if den > 100 else den}}}$"],
              f"${value}$ has ${len(digits)}$ digit(s) after the decimal point, so the "
              f"denominator is ${den}$ and the numerator is ${digits}$.",
              "Convert a decimal to a fraction over a power of ten.")

    # ── factors, LCM and HCF ──────────────────────────────────────────
    for a, c in ((12, 18), (16, 24), (20, 30), (15, 25), (14, 21), (36, 48), (8, 12), (9, 15)):
        lcm = a * c // gcd(a, c)
        b.add(F, "medium", f"Find the LCM of ${a}$ and ${c}$.", f"${lcm}$",
              [f"${a * c}$", f"${lcm // 2}$", f"${gcd(a, c)}$"],
              f"Prime factors: ${a} = {factorise(a)}$ and ${c} = {factorise(c)}$. Taking the "
              f"highest power of each prime gives ${lcm}$.",
              "Find the LCM from prime factorisation.")

    for a, c in ((48, 60), (36, 54), (72, 90), (24, 36), (45, 75)):
        h = gcd(a, c)
        b.add(F, "medium", f"Find the HCF of ${a}$ and ${c}$.", f"${h}$",
              [f"${a * c // h}$", f"${h * 2}$", f"${h // 2 if h > 1 else 2}$"],
              f"${a} = {factorise(a)}$ and ${c} = {factorise(c)}$. The primes they share, "
              f"to the lowest power, give the HCF ${h}$.",
              "Find the HCF from prime factorisation.")

    for n in (84, 120, 96, 72, 150):
        b.add(F, "hard", f"Write ${n}$ as a product of prime factors.",
              f"${factorise(n, as_dollar=False) if False else factorise(n)}$",
              [f"${factorise(n + 1)}$", f"${factorise(n - 1)}$",
               f"${factorise(n)} \\times 1$"],
              f"Divide ${n}$ repeatedly by its smallest prime factor: ${n} = {factorise(n)}$.",
              "Express a number as a product of primes.")

    for a, c in ((6, 8), (9, 12), (10, 15), (12, 20)):
        lcm = a * c // gcd(a, c)
        b.add(F, "hard",
              f"Two bells ring every ${a}$ minutes and ${c}$ minutes. They ring together now. "
              f"In how many minutes will they next ring together?", f"${lcm}$ minutes",
              [f"${a * c}$ minutes", f"${a + c}$ minutes", f"${abs(a - c)}$ minutes"],
              f"They next coincide after the LCM of ${a}$ and ${c}$, which is ${lcm}$ minutes.",
              "Solve a realistic LCM problem.")

    # ── negative and positive numbers ────────────────────────────────
    for start, delta, ans in ((5, -8, -3), (-4, -3, -7), (-6, 9, 3), (2, -5, -3), (-9, 4, -5)):
        b.add(I, "medium", f"Work out ${start} + ({delta})$.", f"${ans}$",
              [f"${-ans}$", f"${ans + 1}$", f"${ans - 1}$"],
              f"Starting from ${start}$ on the number line, move {abs(delta)} steps "
              f"{'left' if delta < 0 else 'right'} to land on ${ans}$.",
              "Add integers on the number line.")

    for x, y, ans in ((-3, -5, -2), (-8, 3, -11), (4, -9, 13), (-7, -2, -5), (6, -11, 17)):
        b.add(I, "medium", f"Work out ${x} - ({y})$.", f"${ans}$",
              [f"${-ans}$", f"${ans + 2}$", f"${ans - 2}$"],
              f"${x} - ({y}) = {x} + ({-y}) = {ans}$ : subtracting a negative number is the "
              f"same as adding its opposite.",
              "Subtract integers correctly.")

    ordered = [-7, -3, 0, 2, 5, 8]
    b.add(I, "easy", "Which list is in increasing order?",
          ", ".join(f"${v}$" for v in ordered),
          [", ".join(f"${v}$" for v in reversed(ordered)),
           ", ".join(f"${v}$" for v in [-3, -7, 0, 2, 5, 8]),
           ", ".join(f"${v}$" for v in [0, -3, -7, 2, 5, 8])],
          "On a number line the order is left to right: −7, −3, 0, 2, 5, 8.",
          "Order integers.", g.nl({"span": (-10, 10),
                                   "ticks": [(-10, "−10"), (-5, "−5"), (0, "0"), (5, "5"), (10, "10")],
                                   "marks": [-7, -3, 2, 5, 8]}))

    for x, y, ans in ((-4, 3, -12), (-5, -6, 30), (7, -3, -21), (-8, 5, -40)):
        b.add(I, "hard", f"Work out ${x} \\times ({y})$.", f"${ans}$",
              [f"${-ans}$", f"${ans + abs(x)}$", f"${x + y}$"],
              f"Multiply the numbers and decide the sign: two equals give a positive result, "
              f"two different signs give a negative one. Here the answer is ${ans}$.",
              "Multiply integers with correct signs.")

    for temp in (7, -3, -11, 15):
        b.add(I, "medium",
              f"The temperature is ${temp}^\\circ$C. It falls by $5$ degrees. What is the new "
              f"temperature?", f"${temp - 5}^\\circ$C",
              [f"${temp + 5}^\\circ$C", f"${-temp - 5}^\\circ$C" if temp else "$-5^\\circ$C",
               "$0^\\circ$C"],
              f"Falling by $5$ means subtracting $5$: ${temp} - 5 = {temp - 5}$ degrees.",
              "Interpret negative numbers in a real context.")

    # ── roots and cube roots ─────────────────────────────────────────
    squares = [(8, 64), (9, 81), (12, 144), (13, 169), (15, 225), (20, 400), (25, 625)]
    for root, sq in squares:
        b.add(R, "easy", f"What is $\\sqrt{{{sq}}}$?", f"${root}$",
              [f"${root + 1}$", f"${root - 1}$", f"${sq // 2}$"],
              f"${root} \\times {root} = {sq}$, so $\\sqrt{{{sq}}} = {root}$.",
              "Find a square root of a perfect square.")

    cubes = [(3, 27), (4, 64), (5, 125), (6, 216), (7, 343), (10, 1000)]
    for root, cube in cubes:
        b.add(R, "medium", f"What is $\\sqrt[3]{{{cube}}}$?", f"${root}$",
              [f"${root + 1}$", f"${root - 1}$", f"${cube // 3}$"],
              f"${root}^3 = {root} \\times {root} \\times {root} = {cube}$, so "
              f"$\\sqrt[3]{{{cube}}} = {root}$.",
              "Find a cube root of a perfect cube.")

    for idx, n in enumerate((36, 49, 64, 81, 100, 121, 144)):
        b.add(R, "medium", f"Which of these is a square number (test {idx + 1})?",
              f"${n}$", [f"${n + 1}$", f"${n + 2}$", f"${n - 5}$"],
              f"${int(n ** 0.5)}^2 = {n}$, so ${n}$ is a perfect square.",
              "Recognise perfect squares.")

    for n in (2, 3, 5, 7, 10, 15):
        b.add(R, "hard", f"What is $\\sqrt{{{n * n}}}$ + $\\sqrt[3]{{{n ** 3}}}$?".replace("+", "plus")
              if False else f"What is $\\sqrt{{{n * n}}} + \\sqrt[3]{{{n ** 3}}}$?",
              f"${2 * n}$", [f"${n}$", f"${n * n}$", f"${n + n * n}$"],
              f"$\\sqrt{{{n * n}}} = {n}$ and $\\sqrt[3]{{{n ** 3}}} = {n}$, so the sum is ${2 * n}$.",
              "Combine square and cube roots.")

    # ── equations, substitution, integers ────────────────────────────
    for x, ans in ((4, 13), (7, 19), (9, 25), (12, 31), (20, 51)):
        b.add(E, "medium", f"If $x = {x}$, what is the value of $2x + 5$?", f"${ans}$",
              [f"${2 * x + 10}$", f"${x + 5}$", f"${2 * x - 5}$"],
              f"Substitute ${x}$ for $x$: $2 \\times {x} + 5 = {ans}$.",
              "Substitute a value into an expression.")

    for a, c, val in ((3, 4, 2), (5, 2, 3), (4, 4, 5), (6, 1, 4)):
        ans = a * val + c
        b.add(E, "hard", f"Evaluate ${a}x + {c}$ when $x = {val}$.", f"${ans}$",
              [f"${a * (val + 1) + c}$", f"${a * val + c + 10}$", f"${a + c + val}$"],
              f"Replace $x$ with ${val}$: ${a} \\times {val} + {c} = {a * val} + {c} = {ans}$.",
              "Evaluate an algebraic expression by substitution.")

    for ans, add in ((8, 5), (11, 6), (14, 9), (7, 3), (16, 12)):
        b.add(E, "medium", f"Solve $x + {add} = {ans + add}$.", f"$x = {ans}$",
              [f"$x = {ans + 2 * add}$", f"$x = {ans - 1}$", f"$x = {ans + add}$"],
              f"Subtract ${add}$ from both sides: $x = {ans + add} - {add} = {ans}$.",
              "Solve a one-step linear equation.")

    for ans, mult in ((6, 4), (9, 3), (7, 5), (12, 2)):
        total = ans * mult
        b.add(E, "hard", f"Solve ${mult}x = {total}$.", f"$x = {ans}$",
              [f"$x = {total - mult}$", f"$x = {total + mult}$", f"$x = {ans + 1}$"],
              f"Divide both sides by ${mult}$: $x = {total} \\div {mult} = {ans}$.",
              "Solve an equation of the form ax = b.")

    for x, ans in ((3, 11), (5, 17), (8, 26)):
        b.add(E, "hard", f"Solve $2x + 5 = {ans}$.", f"$x = {x}$",
              [f"$x = {ans - 5}$", f"$x = {ans + 5}$", f"$x = {x + 1}$"],
              f"Subtract $5$: $2x = {ans - 5}$. Divide by $2$: $x = {x}$.",
              "Solve a two-step linear equation.")

    # ── basic geometrical ideas ──────────────────────────────────────
    for angle, name in ((35, "acute"), (90, "right"), (128, "obtuse"), (180, "straight"),
                        (75, "acute"), (160, "obtuse")):
        b.add(G, "medium", f"An angle of ${angle}^\\circ$ is which type of angle?",
              name.capitalize(),
              [n.capitalize() for n in ("acute", "right", "obtuse", "straight", "reflex")
               if n != name][:3],
              f"An angle below $90^\\circ$ is acute, exactly $90^\\circ$ is right, between "
              f"$90^\\circ$ and $180^\\circ$ is obtuse. ${angle}^\\circ$ is {name}.",
              "Classify angles by size.",
              ("angle", {"degrees": min(angle, 170) if angle < 180 else 170,
                         "label": f"{angle}°", "size": (360, 210)}))

    for idx, (n, sides) in enumerate(((6, 6), (8, 8))):
        b.add(G, "medium",
              f"Four equal angles are formed around one point (figure {idx + 1}). What is each "
              f"angle?",
              f"${360 // 4}^\\circ$", [f"${180}^\\circ$", f"${360 // 4 + 10}^\\circ$", f"${90 // 2}^\\circ$"],
              f"Four equal angles around a point add to $360^\\circ$, so each is $360^\\circ \\div 4 = 90^\\circ$.",
              "Use the fact that angles at a point total 360°.")

    for a, c in ((40, 50), (25, 65), (70, 20), (15, 75)):
        b.add(G, "hard",
              f"Two angles on a straight line are ${a}^\\circ$ and ${c}^\\circ$. What is the "
              f"third angle needed to complete the straight line?",
              f"${180 - a - c}^\\circ$",
              [f"${90 - a}^\\circ$".replace("-40", "-40"), f"${360 - a - c}^\\circ$",
               f"${180 - a}^\\circ$"],
              f"Angles on a straight line add to $180^\\circ$: $180 - {a} - {c} = {180 - a - c}^\\circ$.",
              "Use the straight-line angle sum.")

    for a, c in ((35, 55), (48, 42), (61, 29), (17, 73)):
        b.add(G, "hard",
              f"Two angles are complementary. One measures ${a}^\\circ$. What does the other "
              f"measure?", f"${90 - a}^\\circ$",
              [f"${180 - a}^\\circ$", f"${90 + a}^\\circ$", f"${a}^\\circ$"],
              f"Complementary angles add to $90^\\circ$: $90 - {a} = {90 - a}^\\circ$.",
              "Use the definition of complementary angles.")

    for a in (30, 45, 120, 75):
        b.add(G, "medium", f"Two angles are supplementary. One measures ${a}^\\circ$. What does "
              f"the other measure?", f"${180 - a}^\\circ$",
              [f"${90 - a}^\\circ$" if a < 90 else f"${a - 90}^\\circ$", f"${180 + a}^\\circ$",
               f"${a}^\\circ$"],
              f"Supplementary angles add to $180^\\circ$: $180 - {a} = {180 - a}^\\circ$.",
              "Use the definition of supplementary angles.")

    for length in (4, 6, 9):
        b.add(G, "hard",
              f"$M$ is the midpoint of a segment $[AB]$ of length ${2 * length}$ cm. What is "
              f"the length of $[AM]$?", f"${length}$ cm",
              [f"${2 * length}$ cm", f"${length + 1}$ cm", f"${length // 2 if length > 1 else 1}$ cm"],
              f"The midpoint divides the segment into two equal parts: "
              f"${2 * length} \\div 2 = {length}$ cm.",
              "Use the definition of a midpoint.")

    for name, desc in (("Ray", "begins at one end and continues for ever in one direction"),
                       ("Line segment", "joins two ends and has a fixed length"),
                       ("Line", "continues for ever in both directions"),
                       ("Point", "marks an exact position and has no size")):
        b.add(G, "medium", f"Which geometrical object {desc}?",
              name, [n for n in ("Ray", "Line segment", "Line", "Point") if n != name][:3],
              f"That is the definition of a {name.lower()} in geometry.",
              "Distinguish a point, a line, a ray and a segment.")


    # ── extension: same six AOCs, fresh contexts ────────────────────
    for n in (45_203, 306_714, 2_740_500, 19_046):
        digits = str(n)
        d = "4"
        if d not in digits:
            raise ValueError(f"needs a 4: {n}")
        col = len(digits) - 1 - digits.index(d)
        value = 4 * 10 ** col
        b.add(P, "hard", f"In ${n:,}$, what is the value of the digit $4$?", f"${value:,}$",
              [f"${4 * 10 ** max(col - 2, 0):,}$", f"${4 * 10 ** (col + 2):,}$", f"$4$"],
              f"The digit $4$ occupies the {PLACES[col]} column, so it is worth ${value:,}$.",
              "Read the value of a digit in a large number.")

    for n in (7_805, 92_046, 1_234_567):
        b.add(P, "medium",
              f"Which digit is in the hundreds column of ${n:,}$?", f"${str(n).zfill(3)[-3]}$",
              [f"${str(n).zfill(3)[-4]}$" if len(str(n)) > 3 else "$0$", f"${str(n).zfill(3)[-2]}$",
               f"${str(n).zfill(3)[-1]}$"],
              f"Counting from the right in ${n:,}$ — units, tens, hundreds — the hundreds digit "
              f"is ${str(n).zfill(3)[-3]}$.",
              "Name the digit in a given column.")

    for value in ("3.8", "0.407", "56.02"):
        b.add(P, "medium", f"Which statement about ${value}$ is true?",
              "It is greater than $3$ but less than $4$" if value.startswith("3") else
              ("Its last digit is thousandths" if "0.407" == value else
               f"Its tenths digit is ${value.split('.')[1][0]}$"),
              ["It has no decimal places", "It equals a whole number", "Its digits sum to zero"],
              f"${value}$ sits between two whole numbers on the number line; the decimal point "
              f"separates whole units from fractions of a unit.",
              "Read decimals on the number line.")

    for a, c in ((10, 14), (22, 33), (26, 39), (18, 45), (16, 28), (54, 72)):
        lcm = a * c // gcd(a, c)
        b.add(F, "hard",
              f"What is the smallest number that is a multiple of both ${a}$ and ${c}$?",
              f"${lcm}$", [f"${a * c}$", f"${lcm + a}$", f"${a + c}$"],
              f"${a} = {factorise(a)}$ and ${c} = {factorise(c)}$; the LCM takes the highest "
              f"power of every prime, giving ${lcm}$.",
              "Find the LCM of two composite numbers.")

    for a, c in ((24, 60), (18, 48), (35, 42), (27, 45), (40, 100)):
        h = gcd(a, c)
        b.add(F, "hard", f"What is the greatest number dividing both ${a}$ and ${c}$ exactly?",
              f"${h}$", [f"${h * 2}$", f"${a * c // h}$", f"${h + 1}$"],
              f"The common divisors of ${a}$ and ${c}$ have ${h}$ as their greatest member.",
              "Determine the HCF of two composite numbers.")

    for n in (16, 24, 30, 36):
        count = len(factorise(n).split(" \\times "))
        b.add(F, "medium",
              f"How many prime factors does ${n}$ have when written in prime factor form?",
              f"${count}$",
              [f"${count + 1}$", f"${max(count - 1, 1)}$", f"$1$"],
              f"${n} = {factorise(n)}$, and that product contains ${count}$ prime factors.",
              "Count prime factors of a composite number.")

    for start, delta, ans in ((-12, 7, -5), (3, -10, -7), (-15, 15, 0), (8, -12, -4), (-2, -6, -8)):
        b.add(I, "medium",
              f"A lift starts at floor ${start}$ and travels {abs(delta)} floors "
              f"{'up' if delta > 0 else 'down'}. Which floor does it reach?", f"${ans}$",
              [f"${ans + 2}$", f"${-ans}$", f"${ans - 2}$"],
              f"Moving {'up' if delta > 0 else 'down'} means adding ${delta}$: "
              f"${start} + ({delta}) = {ans}$.",
              "Model movement with integers.")

    for x, y in ((-6, 4), (7, -3), (-5, -4), (9, -2)):
        b.add(I, "hard", f"Which statement about ${x}$ and ${y}$ is true?",
              f"${x} < {y}$" if x < y else f"${x} > {y}$",
              [f"${x} > {y}$" if x < y else f"${x} < {y}$", f"${x} = {y}$",
               "They are both positive"],
              f"On the number line the larger of the two lies further to the right, so the "
              f"inequality shown in the correct option holds.",
              "Compare integers using inequality signs.")

    for x in (8, 11, 14, 17):
        b.add(I, "hard", f"Work out $(-{x}) + ({x - 5})$.", f"$-5$",
              ["$5$", f"$-{2 * x - 5}$", "$0$"],
              f"$(-{x})$ and $({x - 5})$ have opposite signs; the result is negative because "
              f"${x}$ is larger, and the size is ${x} - {x - 5} = 5$.",
              "Add integers with opposite signs.")

    for root, sq in ((11, 121), (14, 196), (16, 256), (17, 289), (21, 441), (30, 900)):
        b.add(R, "easy", f"$\sqrt{{{sq}}}$ equals which number?", f"${root}$",
              [f"${root + 2}$", f"${root - 2}$", f"${sq // 4}$"],
              f"${root} \\times {root} = {sq}$, so the square root is ${root}$.",
              "Recall square roots of perfect squares.")

    for root, cube in ((2, 8), (8, 512), (9, 729), (11, 1331)):
        b.add(R, "hard", f"$\sqrt[3]{{{cube}}}$ equals which number?", f"${root}$",
              [f"${root + 1}$", f"${cube // 3}$", f"${root * 2}$"],
              f"${root}^3 = {cube}$, so the cube root is ${root}$.",
              "Recall cube roots of perfect cubes.")

    for n in (5, 6, 7, 8):
        b.add(R, "medium",
              f"Is $\sqrt{{{n}}}$ a whole number?", "No" if int(n ** 0.5) ** 2 != n else "Yes",
              ["Yes" if int(n ** 0.5) ** 2 != n else "No", "Only if it is even",
               "Only if it is prime"],
              f"The whole numbers around it are ${int(n ** 0.5)}$ and ${int(n ** 0.5) + 1}$, and "
              f"their squares are ${int(n ** 0.5) ** 2}$ and ${(int(n ** 0.5) + 1) ** 2}$ — "
              f"${n}$ lies between them.",
              "Decide whether a square root is exact.")

    for a, c, val in ((4, 3, 2), (2, 7, 5), (6, 2, 3), (3, 9, 4)):
        ans = a * val - c
        b.add(E, "hard", f"Evaluate ${a}x - {c}$ when $x = {val}$.", f"${ans}$",
              [f"${a * val + c}$", f"${a * (val - 1) - c}$", f"${ans + c}$"],
              f"${a} \\times {val} = {a * val}$, and ${a * val} - {c} = {ans}$.",
              "Substitute into a two-operation expression.")

    for ans, sub in ((9, 4), (12, 7), (15, 6), (20, 9)):
        b.add(E, "medium", f"Solve $x - {sub} = {ans - sub}$.", f"$x = {ans - sub + sub}$",
              [f"$x = {ans - 2 * sub}$", f"$x = {ans - sub - sub}$", f"$x = {ans + sub}$"],
              f"Add ${sub}$ to both sides: $x = {ans - sub} + {sub} = {ans}$.",
              "Solve a subtraction equation.")

    for ans, div in ((5, 3), (8, 4), (6, 7), (9, 5)):
        total = ans * div
        b.add(E, "hard", f"Solve $\\frac{{x}}{{{div}}} = {ans}$.", f"$x = {total}$",
              [f"$x = {ans + div}$", f"$x = {ans}$", f"$x = {total + div}$"],
              f"Multiply both sides by ${div}$: $x = {ans} \\times {div} = {total}$.",
              "Solve an equation involving a fraction.")

    for x in (2, 4, 6):
        ans = 3 * x + 2
        b.add(E, "hard",
              f"A rule turns a number into $3x + 2$. Which output comes from input ${x}$?",
              f"${ans}$", [f"${ans + 1}$", f"${3 * x}$", f"${x + 2}$"],
              f"With $x = {x}$ the rule gives $3 \\times {x} + 2 = {ans}$.",
              "Apply a function rule to an input.")

    for angle, name in ((45, "acute"), (100, "obtuse"), (90, "right"), (20, "acute"),
                        (145, "obtuse")):
        b.add(G, "medium", f"Is an angle of ${angle}^\\circ$ {name}?", "Yes",
              ["No, it is right", "No, it is straight", "No, it is reflex"],
              f"${angle}^\\circ$ falls in the {name} range "
              f"({'under 90°' if name == 'acute' else 'between 90° and 180°' if name == 'obtuse' else 'exactly 90°'}), "
              f"so the statement is true.",
              "Check a claim about an angle type.")

    line_cases = ((20, 70), (45, 45), (110, 40), (15, 165, 0))
    for case in line_cases:
        a, c = case[0], case[1]
        missing = 180 - a - c
        if missing <= 0:
            continue
        b.add(G, "hard",
              f"Two angles of ${a}^\\circ$ and ${c}^\\circ$ sit on a straight line. What is "
              f"the size of the missing angle?", f"${missing}^\\circ$",
              [f"${360 - a - c}^\\circ$", f"${missing + 20}^\\circ$",
               f"$\\frac{{{180 - a}}}{{2}}^\\circ$"],
              f"The three angles on a straight line total $180^\\circ$, so "
              f"$180 - {a} - {c} = {180 - a - c}^\\circ$.",
              "Complete a straight-line angle.")

    for a, c in ((3, 4), (5, 12), (8, 15), (9, 12)):
        b.add(G, "hard",
              f"In a triangle the two acute angles are ${a}x$ and ${c}x$ and the third is a "
              f"right angle. What is $x$?", f"${90 // (a + c)}$" if 90 % (a + c) == 0 else
              f"${round(90 / (a + c), 2)}$",
              [f"${90 // (a + c) + 1}$" if 90 % (a + c) == 0 else "$1$",
               f"${180 // (a + c)}$" if 180 % (a + c) == 0 else "$2$", "$90$"],
              f"The angles of a triangle total $180^\\circ$; with one right angle the other two "
              f"total $90^\\circ$, so ${a + c}x = 90$ and $x = {round(90 / (a + c), 2)}$.",
              "Use the triangle angle sum with a right angle.")

    for figure, sides in (("square", 4), ("rectangle", 4), ("regular hexagon", 6)):
        b.add(G, "medium", f"How many lines of symmetry does a {figure} have?",
              f"${4 if figure != 'regular hexagon' else 6}$",
              [f"${2 if figure != 'regular hexagon' else 3}$",
               f"${sides + 2}$", "$1$"],
              f"A {figure} can be folded onto itself along "
              f"${4 if figure != 'regular hexagon' else 6}$ different axes, and those are its "
              f"lines of symmetry.",
              "Count lines of symmetry of a plane figure.")

    return b.section()


def factorise(n: int, as_dollar: bool = True) -> str:
    """Prime factorisation, with repeated factors written as powers."""
    factors = []
    d = 2
    while d * d <= n:
        while n % d == 0:
            factors.append(d)
            n //= d
        d += 1
    if n > 1:
        factors.append(n)
    counts = {}
    for f in factors:
        counts[f] = counts.get(f, 0) + 1
    parts = []
    for prime in sorted(counts):
        power = counts[prime]
        parts.append(f"{prime}" if power == 1 else f"{prime}^{{{power}}}")
    return " \\times ".join(parts)
