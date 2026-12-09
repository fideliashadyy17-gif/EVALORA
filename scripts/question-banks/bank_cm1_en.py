"""Grade 5 — CM1 · English question bank (204 items).

AOC, as approved (NWACHUKWU GLADYS, 2026-12-03): “Number systems, factors and
multiples, addition and subtraction of numbers, decimals, word problems on
multiplication and division, fractions, percentages”.  The six strands of that
single submission are used as the six AOC tags below.
"""
from __future__ import annotations

from fractions import Fraction
from math import gcd
from typing import Dict

import gen_common as g

N = "Number systems — factors and multiples"
A = "Addition and subtraction of numbers"
D = "Decimals"
W = "Word problems on multiplication and division"
F = "Fractions"
P = "Percentages"


def build() -> Dict:
    b = g.Bank("CM1-EN", "Grade 5", "CM1", "en", [N, A, D, W, F, P], seed=505)

    # ── factors and multiples ─────────────────────────────────────────
    for n in (24, 36, 48, 60, 72, 84, 96, 108):
        facs = [k for k in range(2, n) if n % k == 0]
        pick = facs[len(facs) // 2]
        b.add(N, "easy", f"Which of these numbers is a factor of ${n}$?",
              f"${pick}$",
              [f"${n + pick}$", f"${pick + 1}$", f"${n - 1}$"],
              f"${n} \\div {pick} = {n // pick}$ exactly, with no remainder, so ${pick}$ is a "
              f"factor of ${n}$.",
              "Test whether a number is a factor of another.")

    for a, c in ((6, 8), (9, 12), (10, 15), (14, 21), (12, 18), (8, 20)):
        lcm = a * c // gcd(a, c)
        b.add(N, "medium", f"What is the lowest common multiple of ${a}$ and ${c}$?",
              f"${lcm}$", [f"${a * c}$", f"${lcm + a}$", f"${gcd(a, c)}$"],
              f"List the multiples of ${a}$ and ${c}$; the first one they share is ${lcm}$. "
              f"(${a * c}$ is a common multiple, but not the lowest when the two numbers "
              f"share a factor.)",
              "Find the lowest common multiple of two numbers.")

    for a, c in ((24, 36), (18, 27), (30, 45), (16, 40), (28, 42)):
        h = gcd(a, c)
        b.add(N, "medium", f"What is the highest common factor of ${a}$ and ${c}$?",
              f"${h}$", [f"${a * c // h}$", f"${h * 2}$", f"$1$"],
              f"The factors of ${a}$ and ${c}$ meet at ${h}$, the largest number dividing both.",
              "Find the highest common factor of two numbers.")

    for n in (17, 19, 23, 29, 31, 37):
        b.add(N, "hard", f"Which statement about ${n}$ is true?", "It is a prime number",
              ["It is a square number", "It is a multiple of 3", "It has exactly one factor"],
              f"${n}$ has exactly two factors, $1$ and ${n}$, so it is prime.",
              "Recognise prime numbers up to 40.")

    for n in (4, 9, 16, 25, 36, 49, 64):
        root = int(n ** 0.5)
        b.add(N, "easy", f"Which number multiplied by itself gives ${n}$?",
              f"${root}$", [f"${root + 1}$", f"${root - 1}$", f"${n // 2}$"],
              f"${root} \\times {root} = {n}$, so ${n}$ is a square number and ${root}$ is "
              f"its square root.",
              "Recognise square numbers and their roots.")

    # ── addition and subtraction ──────────────────────────────────────
    sums = [(348, 275), (1264, 879), (4057, 1386), (732, 968), (2015, 1879), (684, 457)]
    for x, y in sums:
        b.add(A, "medium" if x < 2000 else "hard", f"Work out ${x} + {y}$.",
              f"${x + y}$", [f"${x + y - 100}$", f"${x + y + 100}$", f"${abs(x - y)}$"],
              f"Line up the place values and add column by column, carrying where a column "
              f"reaches ten: ${x} + {y} = {x + y}$.",
              "Add whole numbers using column addition.")

    diffs = [(864, 379), (1302, 875), (5000, 2684), (916, 458), (2403, 1697)]
    for x, y in diffs:
        b.add(A, "medium" if x < 2000 else "hard", f"Work out ${x} - {y}$.",
              f"${x - y}$", [f"${x - y + 100}$", f"${x - y - 10}$", f"${x + y}$"],
              f"Borrow from the next column where needed: ${x} - {y} = {x - y}$. "
              f"Check by adding back: ${x - y} + {y} = {x}$.",
              "Subtract whole numbers using column subtraction.")

    for x, y, z in ((120, 245, 310), (68, 174, 256), (405, 90, 187)):
        b.add(A, "hard", f"Work out ${x} + {y} - {z}$.", f"${x + y - z}$",
              [f"${x + y + z}$", f"${abs(x - y - z)}$", f"${x + y - z + 100}$"],
              f"First add: ${x} + {y} = {x + y}$. Then subtract: ${x + y} - {z} = {x + y - z}$.",
              "Combine addition and subtraction in the correct order.")

    # ── decimals ───────────────────────────────────────────────────────
    dec_pairs = [(3.4, 2.7), (5.6, 1.8), (12.35, 4.5), (7.05, 3.9), (9.8, 6.25)]
    for x, y in dec_pairs:
        b.add(D, "medium", f"Work out ${x} + {y}$.", f"${round(x + y, 2)}$",
              [f"${round(x + y + 0.1, 2)}$", f"${round(x + y - 0.1, 2)}$", f"${round(abs(x - y), 2)}$"],
              f"Line up the decimal points: ${x} + {y} = {round(x + y, 2)}$.",
              "Add decimals, aligning the decimal point.")

    dec_sub = [(8.6, 3.75), (14.2, 6.85), (10.04, 2.6)]
    for x, y in dec_sub:
        b.add(D, "hard", f"Work out ${x} - {y}$.", f"${round(x - y, 2)}$",
              [f"${round(x - y + 0.1, 2)}$", f"${round(x + y, 2)}$", f"${round(x - y - 0.01, 2)}$"],
              f"Write both numbers with the same number of decimal places, then subtract: "
              f"${x} - {y} = {round(x - y, 2)}$.",
              "Subtract decimals with different numbers of decimal places.")

    for n, mult in ((4.6, 10), (3.25, 100), (7.8, 10), (0.45, 100), (12.6, 10)):
        ans = round(n * mult, 3)
        b.add(D, "easy", f"What is ${n} \\times {mult}$?", f"${ans}$",
              [f"${round(n * mult / 10, 3)}$", f"${round(n * mult * 10, 3)}$",
               f"${round(n + mult, 3)}$"],
              f"Multiplying by ${mult}$ moves the digits {'one' if mult == 10 else 'two'} "
              f"place(s) left, so ${n} \\times {mult} = {ans}$.",
              "Multiply decimals by 10 or 100.")

    for value in ("0.7", "0.35", "0.09", "2.5"):
        frac = {"0.7": ("$\\frac{7}{10}$", "$\\frac{1}{7}$", "$\\frac{7}{100}$", "$\\frac{70}{10}$"),
                "0.35": ("$\\frac{35}{100}$", "$\\frac{35}{10}$", "$\\frac{3}{5}$", "$\\frac{1}{35}$"),
                "0.09": ("$\\frac{9}{100}$", "$\\frac{9}{10}$", "$\\frac{1}{9}$", "$\\frac{90}{100}$"),
                "2.5": ("$\\frac{25}{10}$", "$\\frac{2}{5}$", "$\\frac{25}{100}$", "$\\frac{5}{2}$")}[value]
        b.add(D, "medium", f"Write ${value}$ as a fraction in its simplest form.", frac[0],
              list(frac[1:]), f"${value}$ means {value.replace('0.','')} hundredths or tenths; "
              f"simplify by dividing the numerator and denominator by their common factor.",
              "Convert a decimal to a fraction in simplest form.")

    # ── multiplication and division word problems ─────────────────────
    mult_stories = [
        ("A box holds $24$ pencils. A shop orders $15$ boxes.", 24, 15, "pencils"),
        ("A bus carries $48$ passengers and makes $12$ trips.", 48, 12, "passengers"),
        ("A packet has $36$ stickers. A class buys $25$ packets.", 36, 25, "stickers"),
        ("A farmer plants $18$ rows with $27$ seeds in each row.", 27, 18, "seeds"),
    ]
    for setup, x, y, unit in mult_stories:
        b.add(W, "medium", f"{setup} How many {unit} are there in total?",
              f"${x * y}$",
              [f"${x * y - y}$", f"${x + y}$", f"${x * y + x}$"],
              f"Multiply: ${x} \\times {y} = {x * y}$. Check with a rough estimate: "
              f"${round(x, -1)}$ times ${round(y, -1)}$ is ${round(x, -1) * round(y, -1)}$, "
              f"which confirms the size of the answer.",
              "Solve a multiplication word problem and check by estimating.")

    div_stories = [
        ("$144$ sweets are shared equally between $12$ children.", 144, 12, "sweets"),
        ("$225$ chairs are arranged in $15$ equal rows.", 225, 15, "chairs"),
        ("$360$ eggs are packed in boxes of $24$.", 360, 24, "eggs"),
        ("$192$ books are shared equally among $16$ shelves.", 192, 16, "books"),
    ]
    for setup, total, each, unit in div_stories:
        b.add(W, "hard", f"{setup} How many {unit} does each group get?",
              f"${total // each}$",
              [f"${total // each + 1}$", f"${total // each - 1}$", f"${total * each}$"],
              f"Divide: ${total} \\div {each} = {total // each}$. Check by multiplying back: "
              f"${total // each} \\times {each} = {total}$.",
              "Solve a division word problem and check by multiplying back.")

    for total, each in ((96, 8), (135, 9), (168, 12)):
        b.add(W, "medium",
              f"A baker makes ${total}$ buns and packs them in bags of ${each}$. How many full "
              f"bags does he fill?", f"${total // each}$",
              [f"${total // each + 1}$", f"${total * each}$", f"${total - each}$"],
              f"${total} \\div {each} = {total // each}$ full bags, because "
              f"${total // each} \\times {each} = {total}$.",
              "Interpret a division as the number of equal groups.")

    for price, qty in ((125, 8), (240, 6), (375, 4)):
        b.add(W, "hard",
              f"A school buys ${qty}$ items at ${price}$ francs each. What is the total cost?",
              f"${price * qty}$ francs",
              [f"${price * qty + price}$ francs", f"${price + qty}$ francs",
               f"${price * qty - 100}$ francs"],
              f"${price} \\times {qty} = {price * qty}$ francs. Estimating "
              f"${round(price, -1)} \\times {qty} = {round(price, -1) * qty}$ confirms the "
              f"size of the answer.",
              "Solve a money multiplication problem.")

    # ── fractions ─────────────────────────────────────────────────────
    for den, num, total in ((4, 3, 20), (5, 2, 35), (8, 5, 40), (3, 2, 27), (6, 5, 42)):
        ans = total * num // den
        b.add(F, "medium", f"What is $\\frac{{{num}}}{{{den}}}$ of ${total}$?", f"${ans}$",
              [f"${total // den}$", f"${ans + num}$", f"${total - ans}$"],
              f"Divide by the denominator, then multiply by the numerator: "
              f"${total} \\div {den} = {total // den}$ and ${total // den} \\times {num} = {ans}$.",
              "Find a fraction of a quantity.")

    for num1, den1, num2, den2 in ((1, 4, 3, 4), (2, 5, 3, 5), (3, 8, 5, 8), (1, 6, 4, 6)):
        s = Fraction(num1, den1) + Fraction(num2, den2)
        b.add(F, "medium",
              f"Work out $\\frac{{{num1}}}{{{den1}}} + \\frac{{{num2}}}{{{den2}}}$.",
              f"$\\frac{{{s.numerator}}}{{{s.denominator}}}$",
              [f"$\\frac{{{num1 + num2}}}{{{den1 + den2}}}$",
               f"$\\frac{{{s.numerator + 1}}}{{{s.denominator}}}$",
               f"$\\frac{{{num1 * num2}}}{{{den1 * den2}}}$"],
              f"The denominators are the same, so add the numerators over that denominator: "
              f"${num1} + {num2} = {s.numerator}$, giving $\\frac{{{s.numerator}}}{{{s.denominator}}}$.",
              "Add fractions with the same denominator.")

    for num, den in ((8, 12), (9, 15), (10, 25), (14, 21)):
        f = Fraction(num, den)
        b.add(F, "hard", f"Write $\\frac{{{num}}}{{{den}}}$ in its simplest form.",
              f"$\\frac{{{f.numerator}}}{{{f.denominator}}}$",
              [f"$\\frac{{{num // 2}}}{{{den // 2}}}$" if num % 2 == 0 else f"$\\frac{{{num}}}{{{den // 3}}}$",
               f"$\\frac{{{f.numerator + 1}}}{{{f.denominator}}}$",
               f"$\\frac{{{f.numerator}}}{{{f.denominator + 1}}}$"],
              f"The highest common factor of ${num}$ and ${den}$ is "
              f"${gcd(num, den)}$; dividing both by it gives "
              f"$\\frac{{{f.numerator}}}{{{f.denominator}}}$.",
              "Simplify a fraction using the highest common factor.")

    for num, den in ((7, 4), (11, 5), (13, 4)):
        whole, rem = divmod(num, den)
        b.add(F, "hard", f"Write $\\frac{{{num}}}{{{den}}}$ as a mixed number.",
              f"${whole}\\frac{{{rem}}}{{{den}}}$",
              [f"${whole + 1}\\frac{{{rem}}}{{{den}}}$", f"${whole}\\frac{{{rem + 1}}}{{{den}}}$",
               f"$\\frac{{{num}}}{{{den * 2}}}$"],
              f"${num} \\div {den} = {whole}$ remainder ${rem}$, so the improper fraction is "
              f"${whole}\\frac{{{rem}}}{{{den}}}$.",
              "Convert an improper fraction to a mixed number.")

    # ── percentages ───────────────────────────────────────────────────
    for pct, total in ((10, 80), (25, 60), (50, 96), (20, 45), (75, 40), (5, 200)):
        ans = Fraction(pct, 100) * total
        b.add(P, "medium", f"What is ${pct}\\%$ of ${total}$?", f"${round(float(ans), 2)}$",
              [f"${round(float(ans) * 10, 2)}$", f"${round(float(ans) / 10, 2)}$",
               f"${total - round(float(ans), 2)}$"],
              f"${pct}\\%$ means $\\frac{{{pct}}}{{100}}$. So "
              f"$\\frac{{{pct}}}{{100}} \\times {total} = {round(float(ans), 2)}$.",
              "Calculate a percentage of a quantity.")

    for part, total in ((15, 60), (12, 40), (18, 90), (7, 20)):
        pct = part / total * 100
        b.add(P, "hard",
              f"A class has ${total}$ pupils and ${part}$ of them walk to school. What "
              f"percentage walk?",
              f"${round(pct)}%$",
              [f"${round(pct) + 10}\\%$", f"${round(pct) - 5}\\%$",
               f"$\\frac{{{part}}}{{{total}}}$"],
              f"The fraction is $\\frac{{{part}}}{{{total}}} = {round(part / total, 2)}$, and "
              f"multiplying by $100$ gives ${round(pct)}\\%$.",
              "Express one quantity as a percentage of another.")

    for price, pct in ((400, 10), (250, 20), (800, 25), (600, 5)):
        disc = price * pct // 100
        b.add(P, "hard",
              f"A shirt costs ${price}$ francs. It is reduced by ${pct}\\%$. What is the new price?",
              f"${price - disc}$ francs",
              [f"${disc}$ francs", f"${price + disc}$ francs", f"${price - disc - 10}$ francs"],
              f"The reduction is ${pct}\\%$ of ${price}$, which is ${disc}$ francs. "
              f"The new price is ${price} - {disc} = {price - disc}$ francs.",
              "Apply a percentage reduction to a price.")

    for idx, (a, c) in enumerate(((10, 90), (25, 80), (50, 62), (20, 150))):
        value = a / 100 * c
        half = c / 2
        if abs(value - half) < 1e-9:
            continue
        correct = f"${a}\\%$ of ${c}$" if value > half else f"half of ${c}$"
        wrong1 = f"half of ${c}$" if value > half else f"${a}\\%$ of ${c}$"
        b.add(P, "hard",
              f"For the number ${c}$, which is larger — ${a}\\%$ of it, or half of it?",
              correct, [wrong1, "They are exactly equal", "Neither can be worked out"],
              f"${a}\\%$ of ${c}$ is ${round(value, 2)}$ and half of ${c}$ is ${round(half, 2)}$, "
              f"so the larger value is the one named in the correct option.",
              "Compare a percentage of a number with half of it.")


    # ── extended coverage of the same six strands ────────────────────
    for n in (12, 18, 20, 28, 30, 40, 45, 50):
        divs = [k for k in range(2, n) if n % k == 0]
        pick = divs[-1]
        b.add(N, "easy", f"How many factors does ${n}$ have (including $1$ and ${n}$)?",
              f"${len(divs) + 2}$", [f"${len(divs) + 1}$", f"${len(divs) + 3}$", f"${n // 2}$"],
              f"The factors of ${n}$ are $1$, " + ", ".join(str(k) for k in divs) + f", ${n}$ — "
              f"that is ${len(divs) + 2}$ factors in all.",
              "Enumerate the factors of a number.")

    for a, c in ((4, 6), (5, 10), (8, 12), (15, 20), (6, 9)):
        lcm = a * c // gcd(a, c)
        b.add(N, "medium", f"Which number is a common multiple of ${a}$ and ${c}$?",
              f"${lcm}$", [f"${lcm + 1}$", f"${a + c}$", f"${a * c + a}$"],
              f"${lcm} \\div {a} = {lcm // a}$ and ${lcm} \\div {c} = {lcm // c}$, so ${lcm}$ "
              f"is a multiple of both — it is the lowest common multiple.",
              "Recognise a common multiple of two numbers.")

    for x, y in ((478, 236), (1536, 749), (824, 569), (3012, 1987), (647, 285)):
        b.add(A, "hard", f"Work out ${x} + {y}$.", f"${x + y}$",
              [f"${x + y - 100}$", f"${x + y + 10}$", f"${abs(x - y)}$"],
              f"Column addition with carrying gives ${x} + {y} = {x + y}$.",
              "Add larger whole numbers.")

    for x, y in ((1004, 638), (2750, 1486), (940, 572), (1830, 967)):
        b.add(A, "hard", f"Work out ${x} - {y}$.", f"${x - y}$",
              [f"${x - y + 100}$", f"${x - y - 10}$", f"${x + y}$"],
              f"Column subtraction with borrowing gives ${x} - {y} = {x - y}$. "
              f"Check: ${x - y} + {y} = {x}$.",
              "Subtract larger whole numbers.")

    for value, frac in (("0.25", "$\\frac{1}{4}$"), ("0.5", "$\\frac{1}{2}$"),
                        ("0.75", "$\\frac{3}{4}$"), ("0.2", "$\\frac{1}{5}$"),
                        ("0.4", "$\\frac{2}{5}$")):
        wrongs = ["$\\frac{1}{4}$", "$\\frac{3}{4}$", "$\\frac{1}{5}$", "$\\frac{2}{5}$",
                  "$\\frac{1}{2}$"]
        wrongs = [w for w in wrongs if w != frac][:3]
        b.add(D, "medium", f"Which fraction is equal to ${value}$?", frac, wrongs,
              f"${value}$ means the fraction with denominator $100$ (or $10$), simplified: "
              f"${value}$ is exactly {frac}.",
              "Match a decimal with its equivalent fraction.")

    for n, mult in ((0.6, 10), (2.75, 100), (9.04, 10), (5.5, 100)):
        b.add(D, "easy", f"Work out ${n} \\div {mult}$.", f"${round(n / mult, 4)}$",
              [f"${round(n * mult, 4)}$", f"${round(n / mult * 10, 4)}$", f"${round(n - mult, 4)}$"],
              f"Dividing by ${mult}$ moves the digits {'one' if mult == 10 else 'two'} place(s) "
              f"right: ${n} \\div {mult} = {round(n / mult, 4)}$.",
              "Divide decimals by 10 or 100.")

    for cost, qty in ((85, 12), (150, 8), (65, 24)):
        b.add(W, "hard",
              f"A pupil saves ${cost}$ francs each week for ${qty}$ weeks. How much does he save?",
              f"${cost * qty}$ francs",
              [f"${cost * qty + cost}$ francs", f"${cost + qty}$ francs",
               f"${cost * qty - 50}$ francs"],
              f"${cost} \\times {qty} = {cost * qty}$ francs.",
              "Solve a repeated-addition money problem by multiplying.")

    for total, each in ((108, 9), (156, 12), (210, 14), (288, 24)):
        b.add(W, "medium",
              f"${total}$ tiles are laid in rows of ${each}$. How many rows are there?",
              f"${total // each}$", [f"${total // each + 1}$", f"${total // each - 1}$",
                                     f"${total * each}$"],
              f"${total} \\div {each} = {total // each}$ rows, since "
              f"${total // each} \\times {each} = {total}$.",
              "Divide to find the number of equal rows.")

    for den, num, total in ((10, 7, 80), (4, 1, 60), (3, 2, 45), (5, 4, 65), (8, 3, 64)):
        ans = total * num // den
        b.add(F, "medium", f"Find $\\frac{{{num}}}{{{den}}}$ of ${total}$.", f"${ans}$",
              [f"${total // den}$", f"${ans + den}$", f"${total - ans}$"],
              f"${total} \\div {den} = {total // den}$, then ${total // den} \\times {num} = {ans}$.",
              "Calculate a fraction of a whole number.")

    for num1, den1, num2, den2 in ((3, 7, 2, 7), (5, 9, 2, 9), (7, 10, 3, 10), (4, 5, 1, 5)):
        diff = Fraction(num1, den1) - Fraction(num2, den2)
        b.add(F, "hard",
              f"Work out $\\frac{{{num1}}}{{{den1}}} - \\frac{{{num2}}}{{{den2}}}$.",
              f"$\\frac{{{diff.numerator}}}{{{diff.denominator}}}$",
              [f"$\\frac{{{num1 - num2}}}{{{den1 + den2}}}$",
               f"$\\frac{{{diff.numerator + 1}}}{{{diff.denominator}}}$",
               f"$\\frac{{{num1 + num2}}}{{{den1}}}$"],
              f"Same denominator: subtract the numerators, ${num1} - {num2} = {diff.numerator}$. "
              f"The denominator ${den1}$ does not change.",
              "Subtract fractions with the same denominator.")

    for pct, total in ((15, 40), (30, 70), (35, 20), (12, 150), (80, 45)):
        ans = round(pct / 100 * total, 2)
        b.add(P, "hard", f"Find ${pct}\\%$ of ${total}$.", f"${ans}$",
              [f"${round(ans + total / 10, 2)}$", f"${round(ans - total / 10, 2)}$",
               f"${round(total - ans, 2)}$"],
              f"$\\frac{{{pct}}}{{100}} \\times {total} = {ans}$.",
              "Calculate a percentage with a non-unit fraction.")

    for n in (60, 45, 80, 120):
        b.add(N, "easy", f"Is ${n}$ a multiple of $5$?", "Yes" if n % 5 == 0 else "No",
              ["No" if n % 5 == 0 else "Yes", "Only when written in words", "Never"],
              f"A multiple of $5$ ends in $0$ or $5$, and ${n}$ does "
              f"{'' if n % 5 == 0 else 'not '}end that way.",
              "Test divisibility by 5.")


    for n in (3, 4, 6, 8, 9, 11):
        b.add(N, "hard",
              f"A number is a multiple of ${n}$. Which of these could it be?",
              f"${n * 7}$", [f"${n * 7 + 1}$", f"${n * 7 + 2}$", f"${n * 7 - 1}$"],
              f"Multiples of ${n}$ are ${n}$, ${2 * n}$, ${3 * n}$ … and ${n * 7}$ is the "
              f"seventh of them.",
              "Recognise members of a multiple set.")

    for x, y in ((246, 178), (391, 254), (1075, 386), (652, 189), (2204, 1376)):
        b.add(A, "medium", f"Work out ${x} + {y}$ and choose the correct total.",
              f"${x + y}$", [f"${x + y - 10}$", f"${x + y + 1}$", f"${abs(x - y)}$"],
              f"${x} + {y} = {x + y}$ by column addition.",
              "Add whole numbers accurately.")

    for x, y in ((721, 348), (1506, 927), (843, 296), (2105, 1189)):
        b.add(A, "medium", f"Work out ${x} - {y}$ and choose the correct difference.",
              f"${x - y}$", [f"${x - y + 10}$", f"${x - y - 1}$", f"${x + y}$"],
              f"${x} - {y} = {x - y}$ by column subtraction. Check: ${x - y} + {y} = {x}$.",
              "Subtract whole numbers accurately.")

    for a, c in ((2.4, 3.65), (5.75, 2.4), (12.06, 3.8), (7.5, 0.65)):
        b.add(D, "hard", f"Work out ${a} + {c}$.", f"${round(a + c, 2)}$",
              [f"${round(a + c + 0.1, 2)}$", f"${round(a + c - 0.01, 2)}$",
               f"${round(abs(a - c), 2)}$"],
              f"Aligning the decimal points gives ${a} + {c} = {round(a + c, 2)}$.",
              "Add decimals with different decimal places.")

    for total, boxes in ((84, 7), (126, 9), (96, 12), (156, 13), (198, 18)):
        b.add(W, "medium",
              f"${total}$ biscuits are packed equally into ${boxes}$ tins. How many biscuits "
              f"per tin?", f"${total // boxes}$",
              [f"${total // boxes + 1}$", f"${total * boxes}$", f"${total - boxes}$"],
              f"${total} \\div {boxes} = {total // boxes}$, since "
              f"${total // boxes} \\times {boxes} = {total}$.",
              "Share a quantity equally and record the result.")

    for num, den in ((4, 12), (10, 15), (6, 20), (9, 24), (14, 35)):
        f = Fraction(num, den)
        b.add(F, "hard", f"Reduce $\\frac{{{num}}}{{{den}}}$ to its lowest terms.",
              f"$\\frac{{{f.numerator}}}{{{f.denominator}}}$",
              [f"$\\frac{{{num // gcd(num, den)}}}{{{den}}}$",
               f"$\\frac{{{num}}}{{{den // gcd(num, den)}}}$",
               f"$\\frac{{{f.numerator + 1}}}{{{f.denominator}}}$"],
              f"Divide the numerator and the denominator by ${gcd(num, den)}$ to obtain "
              f"$\\frac{{{f.numerator}}}{{{f.denominator}}}$.",
              "Simplify fractions completely.")

    for pct, total in ((40, 25), (60, 35), (90, 20), (55, 40)):
        ans = round(pct / 100 * total, 2)
        b.add(P, "medium", f"Calculate ${pct}\\%$ of ${total}$.", f"${ans}$",
              [f"${round(ans * 2, 2)}$", f"${round(ans / 2, 2)}$", f"${total}$"],
              f"$\\frac{{{pct}}}{{100}} \\times {total} = {ans}$; halving ${total}$ and "
              f"taking a part of the result is a quick check.",
              "Evaluate a percentage mentally.")


    for n in (6, 9, 12, 15):
        b.add(N, "easy", f"Which pair are both multiples of ${n // 3}$?" if False else
              f"Is ${n}$ a multiple of $3$?", "Yes" if n % 3 == 0 else "No",
              ["No" if n % 3 == 0 else "Yes", "Only if it is even", "Only if it is odd"],
              f"A number is a multiple of $3$ when the sum of its digits is a multiple of $3$. "
              f"For ${n}$ the digit sum is ${sum(g.digits(n))}$.",
              "Test divisibility by 3 using the digit sum.")

    return b.section()
