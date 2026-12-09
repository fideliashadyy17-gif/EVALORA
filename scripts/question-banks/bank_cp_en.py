"""Grade 2 — CP · English question bank (200 items).

AOCs, exactly as submitted by Arhewoh Amanda (approved 2026-12-03):

    1. Number up to 200 — number names, place value, comparing, even and odd
    2. Addition — adding three 2-digit numbers, regrouping to ten and beyond ten
    3. Subtraction — counting back to 50, the number line, 2-digit − 2-digit,
       subtraction with 0 and 1 in the ones place
    4. Numbers up to 1000 — hundreds, number names, 10/100 more or less,
       building numbers, comparing, ordering, 3-digit numbers
"""
from __future__ import annotations

from typing import Dict, List

import gen_common as g

A1 = "Number up to 200"
A2 = "Addition"
A3 = "Subtraction"
A4 = "Numbers up to 1000"


def build() -> Dict:
    b = g.Bank("CP-EN", "Grade 2", "CP", "en", [A1, A2, A3, A4], seed=202)

    # ── AOC 1 · Number up to 200 ───────────────────────────────────────
    names = [
        (14, "fourteen"), (23, "twenty-three"), (40, "forty"), (57, "fifty-seven"),
        (68, "sixty-eight"), (81, "eighty-one"), (99, "ninety-nine"),
        (105, "one hundred and five"), (118, "one hundred and eighteen"),
        (126, "one hundred and twenty-six"), (140, "one hundred and forty"),
        (173, "one hundred and seventy-three"), (190, "one hundred and ninety"),
    ]
    for i, (n, word) in enumerate(names):
        # reasoned distractors: a swapped digit, ten too many, ten too few
        swapped = int(str(n)[::-1]) if n >= 10 and str(n) != str(n)[::-1] else n + 1
        cands = [swapped, n + 10, n - 10, n + 1, n - 1]
        wrong = []
        for c in cands:
            if c == n or c < 0 or c > 200:
                continue
            w = g.en_number(c)
            if w != word and w not in wrong:
                wrong.append(w)
            if len(wrong) == 3:
                break
        b.add(A1, "easy" if n < 100 else "medium",
              f"Which word name matches the number ${n}$?",
              word, wrong,
              f"The number ${n}$ has tens digit ${n // 10 % 10}$ and ones digit ${n % 10}$"
              + (f", with ${n // 100}$ hundred" if n >= 100 else "")
              + f", so it is read “{word}”. The other options name different numbers: "
              + ", ".join(f"${c}$ is “{g.en_number(c)}”" for c in [swapped, n + 10, n - 10]
                          if 0 <= c <= 200)[:160] + ".",
              "Read and write numbers to 200 in words and digits.")

    for n in (36, 48, 74, 92, 105, 137, 168, 194):
        tens, ones = divmod(n, 10)
        b.add(A1, "medium",
              f"In the number ${n}$, what is the value of the digit ${tens % 10}$ in the tens place?",
              f"${tens % 10 * 10}$",
              [f"${tens % 10}$", f"${ones}$", f"${n}$"],
              f"The tens digit of ${n}$ is ${tens % 10}$, so its value is "
              f"${tens % 10} \\times 10 = {tens % 10 * 10}$.",
              "Identify the value of a digit by its place.")

    for n in (127, 158, 183, 116):
        h, r = divmod(n, 100)
        t, o = divmod(r, 10)
        b.add(A1, "hard",
              f"A number is made of ${h}$ hundred, ${t}$ tens and ${o}$ ones. What is the number?",
              f"${n}$",
              [f"${h * 100 + t + o}$", f"${t * 100 + o}$", f"${h * 10 + t * 10 + o}$"],
              f"${h}$ hundred is ${h * 100}$, ${t}$ tens is ${t * 10}$ and ${o}$ ones is ${o}$, "
              f"so the number is ${h * 100} + {t * 10} + {o} = {n}$.",
              "Build a number from hundreds, tens and ones.")

    compare_pairs = [(87, 78), (134, 143), (120, 102), (199, 190), (156, 165), (108, 118)]
    for a, c in compare_pairs:
        b.add(A1, "easy",
              f"Which sign makes the statement true? ${a} \\;\\square\\; {c}$",
              "<" if a < c else ">",
              [">" if a < c else "<", "=", "Cannot tell"],
              f"Compare the hundreds first, then the tens. ${a}$ and ${c}$ differ "
              f"in the {'tens' if a // 100 == c // 100 else 'hundreds'} place, and the smaller "
              f"number is ${min(a, c)}$.",
              "Compare numbers using place value.")

    evens = [26, 40, 58, 74, 92, 106, 124, 138, 160, 198]
    odds = [27, 41, 59, 75, 93, 107, 125, 139, 161, 199]
    for i in range(6):
        e, o = evens[i], odds[i]
        want_even = i % 2 == 0
        target = e if want_even else o
        others = [o if want_even else e, target + 2 if want_even else target - 2,
                  (target + 10) if want_even else (target - 10)]
        sets = [target] + others[:3]
        listed = ", ".join(f"${v}$" for v in sets)
        b.add(A1, "easy",
              f"Which number is {'even' if want_even else 'odd'}? Choose from {listed}.",
              f"${target}$", [f"${v}$" for v in others[:3]],
              f"Look at the ones digit. ${target}$ ends in ${target % 10}$, and a number "
              f"ending in {'0, 2, 4, 6 or 8' if want_even else '1, 3, 5, 7 or 9'} is "
              f"{'even' if want_even else 'odd'}.",
              "Separate even from odd numbers by the ones digit.")

    line_specs = [
        (0, 20, [(0, "0"), (5, "5"), (10, "10"), (15, "15"), (20, "20")], 12,
         "Which number does the empty marker point to?", "12"),
        (0, 20, [(0, "0"), (5, "5"), (10, "10"), (15, "15"), (20, "20")], 18,
         "Which number does the empty marker point to?", "18"),
    ]
    for idx, (lo, hi, ticks, val, stem, _) in enumerate(line_specs):
        b.add(A1, "medium", f"{stem} (marker {'M' if idx == 0 else 'N'})", f"${val}$",
              [f"${val + 1}$", f"${val - 2}$", f"${val + 4}$"],
              f"Each labelled step on the line is $5$. The marker sits "
              f"{'before' if val < (lo + hi) / 2 else 'after'} the middle label, "
              f"so it points to ${val}$.",
              "Read whole numbers on a graduated line.",
              g.nl({"span": (lo, hi), "ticks": ticks, "ask": [val]}))

    # 10 more / 100 less items
    for n, delta, word in ((156, 10, "10 more than"), (172, 10, "10 less than"),
                           (108, 100, "100 more than"), (191, 100, "100 less than")):
        target = n + delta if "more" in word else n - delta
        b.add(A1, "medium", f"What is {word} ${n}$?", f"${target}$",
              [f"${n - delta if 'more' in word else n + delta}$", f"${target + 1}$", f"${target - 10}$"],
              "Adding or subtracting one ten changes only the tens digit; one hundred "
              f"changes only the hundreds digit. So {word} ${n}$ is ${target}$.",
              "Find 10 more or less and 100 more or less.")

    # ── AOC 2 · Addition ───────────────────────────────────────────────
    triples = [(24, 13, 18), (36, 27, 15), (48, 12, 29), (17, 34, 26), (25, 38, 19),
               (44, 16, 27), (53, 18, 24), (29, 31, 17)]
    for k, (x, y, z) in enumerate(triples):
        total = x + y + z
        b.add(A2, "medium" if k < 5 else "hard",
              f"Add the three numbers: ${x} + {y} + {z}$.",
              f"${total}$",
              [f"${total - 10}$", f"${x + y + (z + 10)}$", f"${total + 1}$"],
              f"Add the tens first: ${x // 10 * 10} + {y // 10 * 10} + {z // 10 * 10} = "
              f"{(x // 10 + y // 10 + z // 10) * 10}$, then the ones: "
              f"${x % 10} + {y % 10} + {z % 10} = {x % 10 + y % 10 + z % 10}$. "
              f"The total is ${total}$.",
              "Add three two-digit numbers.")

    regroup = [(28, 15), (37, 26), (49, 23), (56, 18), (67, 25), (38, 44), (59, 34), (46, 39)]
    for x, y in regroup:
        total = x + y
        b.add(A2, "medium",
              f"${x} + {y} = ?$  (Regroup the ones.)",
              f"${total}$",
              [f"${total - 10}$", f"${total + 10}$", f"${x + (y - 10)}$"],
              f"The ones add to ${x % 10} + {y % 10} = {x % 10 + y % 10}$, which is more than "
              f"ten: keep ${(x % 10 + y % 10) % 10}$ ones and carry $1$ ten. "
              f"The tens become ${x // 10} + {y // 10} + 1$, giving ${total}$.",
              "Add two-digit numbers with regrouping.")

    tens_only = [(30, 40, 20), (50, 20, 30), (60, 30, 10), (40, 40, 20), (70, 20, 10)]
    for x, y, z in tens_only:
        total = x + y + z
        b.add(A2, "easy", f"What is ${x} + {y} + {z}$?", f"${total}$",
              [f"${total + 10}$", f"${total - 10}$", f"${x + y}$"],
              f"${x // 10} + {y // 10} + {z // 10} = {x // 10 + y // 10 + z // 10}$ tens, "
              f"and ${x // 10 + y // 10 + z // 10}$ tens make ${total}$.",
              "Add multiples of ten mentally.")

    # word problems (addition)
    stories = [
        ("A shop sells $27$ red pencils and $18$ blue pencils in the morning.", 27, 18,
         "How many pencils does the shop sell altogether?"),
        ("Aminata reads $34$ pages on Monday and $29$ pages on Tuesday.", 34, 29,
         "How many pages does she read in the two days?"),
        ("A basket holds $46$ mangoes. $27$ more mangoes are added.", 46, 27,
         "How many mangoes are in the basket now?"),
        ("A class library has $58$ story books and $36$ science books.", 58, 36,
         "How many books are in the library?"),
        ("A farmer plants $65$ tomato plants and then $27$ more.", 65, 27,
         "How many tomato plants are planted in total?"),
        ("There are $38$ boys and $45$ girls in the hall.", 38, 45,
         "How many children are in the hall?"),
    ]
    for k, (setup, x, y, question) in enumerate(stories):
        total = x + y
        b.add(A2, "medium" if k < 4 else "hard",
              f"{setup} {question}", f"${total}$",
              [f"${x + (y - 10)}$", f"${total - 10}$", f"${abs(x - y)}$"],
              f"Add the two amounts: ${x} + {y}$. The ones give ${x % 10} + {y % 10} = "
              f"{x % 10 + y % 10}$, so carry one ten. The answer is ${total}$.",
              "Solve a one-step addition story problem.")

    # missing addend
    for x, y in ((24, 16), (35, 27), (48, 13), (56, 29), (43, 38)):
        total = x + y
        b.add(A2, "hard",
              f"$\\square + {y} = {total}$. Which number belongs in the box?",
              f"${x}$", [f"${x + 10}$", f"${x - 1}$", f"${total + y}$"],
              f"The box plus ${y}$ makes ${total}$, so the box is ${total} - {y} = {x}$. "
              f"Check: ${x} + {y} = {total}$.",
              "Find a missing addend.")

    # near doubles
    for n in (14, 18, 23, 27, 31):
        total = n + (n + 2)
        b.add(A2, "easy",
              f"Use the double of ${n}$ to work out ${n} + {n + 2}$.",
              f"${total}$",
              [f"${2 * n}$", f"${total + 2}$", f"${total - 2}$"],
              f"Double ${n}$ is ${2 * n}$. Adding $2$ more gives ${total}$.",
              "Use doubles to add near doubles.")

    # ── AOC 3 · Subtraction ────────────────────────────────────────────
    back = [(50, 7, 43), (46, 8, 38), (40, 6, 34), (35, 9, 26), (48, 5, 43), (42, 13, 29)]
    for start, step, ans in back:
        b.add(A3, "easy",
              f"Count back ${step}$ from ${start}$ on the number line. Where do you land?",
              f"${ans}$", [f"${ans - 1}$", f"${ans + 2}$", f"${start + step}$"],
              f"Counting back ${step}$ means moving left ${step}$ steps: "
              f"${start} - {step} = {ans}$.",
              "Count back to subtract within 50.",
              g.nl({"span": (0, 50), "ticks": [(0, "0"), (10, "10"), (20, "20"), (30, "30"),
                                               (40, "40"), (50, "50")], "ask": [start]}))

    twodigit = [(78, 26), (64, 38), (92, 47), (85, 29), (71, 34), (56, 27), (90, 53), (83, 45)]
    for x, y in twodigit:
        ans = x - y
        b.add(A3, "medium" if y % 10 <= x % 10 else "hard",
              f"${x} - {y} = ?$",
              f"${ans}$", [f"${ans + 10}$", f"${ans - 10}$", f"${y - x + 20 if y > x else x + y}$"],
              f"Subtract the tens: ${x} - {y // 10 * 10} = {x - y // 10 * 10}$, then subtract "
              f"the ones: ${x - y // 10 * 10} - {y % 10} = {ans}$.",
              "Subtract a two-digit number from a two-digit number.")

    zeros = [(40, 3, 37), (60, 8, 52), (50, 4, 46), (70, 6, 64), (80, 9, 71), (30, 2, 28)]
    for x, y, ans in zeros:
        b.add(A3, "easy",
              f"${x} - {y} = ?$  (Subtract from a number with $0$ in the ones place.)",
              f"${ans}$", [f"${ans + 10}$", f"${x - y - 1}$", f"${x + y}$"],
              f"There are no ones to subtract, so take one ten apart: ${x}$ becomes "
              f"${x - 10} + 10$. Then $10 - {y} = {10 - y}$, and ${x - 10} + {10 - y} = {ans}$.",
              "Subtract across a zero in the ones place.")

    ones_ones = [(27, 1, 26), (35, 1, 34), (48, 1, 47), (56, 0, 56), (64, 0, 64), (73, 1, 72)]
    for x, y, ans in ones_ones:
        b.add(A3, "easy", f"${x} - {y} = ?$", f"${ans}$",
              [f"${ans + 1}$", f"${ans - 1 if ans > 0 else 2}$", f"${x + y}$"],
              f"Subtracting ${y}$ changes only the ones digit: ${x % 10} - {y} = {x % 10 - y}$, "
              f"so the answer is ${ans}$.",
              "Subtract 0 or 1 in the ones place.")

    sub_stories = [
        ("A shop has $82$ exercise books and sells $47$ of them.", 82, 47,
         "How many exercise books are left?"),
        ("Kofi has $93$ stamps and gives $58$ to his brother.", 93, 58,
         "How many stamps does Kofi keep?"),
        ("There are $76$ seats on a bus and $39$ are taken.", 76, 39,
         "How many seats are free?"),
        ("A tank holds $95$ litres and $67$ litres are used.", 95, 67,
         "How many litres remain?"),
        ("Aminata has $84$ beads and uses $56$ for a necklace.", 84, 56,
         "How many beads are left?"),
    ]
    for k, (setup, x, y, q) in enumerate(sub_stories):
        b.add(A3, "medium" if k < 3 else "hard",
              f"{setup} {q}", f"${x - y}$",
              [f"${x - y + 10}$", f"${abs(x - y - 10)}$", f"${x + y}$"],
              f"Subtract in two steps: ${x} - {y // 10 * 10} = {x - y // 10 * 10}$, then "
              f"${x - y // 10 * 10} - {y % 10} = {x - y}$.",
              "Solve a one-step subtraction story problem.")

    missing = [(70, 24, 46), (85, 37, 48), (62, 28, 34), (94, 59, 35)]
    for total, y, x in missing:
        b.add(A3, "hard",
              f"${total} - \\square = {y}$. Which number belongs in the box?",
              f"${x}$", [f"${y}$", f"${total + y}$", f"${x + 10}$"],
              f"The box is what is taken away: ${total} - {y} = {x}$. Check: "
              f"${total} - {x} = {y}$.",
              "Find a missing subtrahend.")

    # number-line jumps
    for start, end in ((12, 27), (35, 48), (58, 71), (76, 90)):
        b.add(A3, "medium",
              f"A counter moves from ${start}$ to ${end}$ on the number line. By how much does it move?",
              f"${end - start}$",
              [f"${end - start + 1}$", f"${end - start - 2}$", f"${end + start}$"],
              f"The move is ${end} - {start} = {end - start}$. Jump to the next ten, then "
              f"count the remaining tens and ones.",
              "Measure a jump between two numbers on a line.",
              g.nl({"span": (0, 100), "ticks": [(0, "0"), (20, "20"), (40, "40"), (60, "60"),
                                                (80, "80"), (100, "100")],
                    "marks": [start, end]}))

    # ── AOC 4 · Numbers up to 1000 ─────────────────────────────────────
    hundreds = [(200, "two hundred"), (300, "three hundred"), (450, "four hundred and fifty"),
                (605, "six hundred and five"), (718, "seven hundred and eighteen"),
                (840, "eight hundred and forty"), (909, "nine hundred and nine"),
                (1000, "one thousand")]
    for i, (n, word) in enumerate(hundreds):
        others = [hundreds[(i + k) % len(hundreds)][1] for k in (2, 4, 6)]
        b.add(A4, "medium" if i < 4 else "hard",
              f"Write ${n}$ in words.", word, others,
              f"${n}$ has {n // 100 if n < 1000 else 10} hundreds"
              + (f", ${n // 10 % 10}$ tens and ${n % 10}$ ones" if n < 1000 and n % 10 else "")
              + f", so it is “{word}”.",
              "Read and write numbers to 1000 in words.")

    for n in (365, 472, 608, 731, 894, 150):
        h, r = divmod(n, 100)
        t, o = divmod(r, 10)
        b.add(A4, "easy",
              f"How many hundreds, tens and ones are in ${n}$?",
              f"${h}$ hundreds, ${t}$ tens and ${o}$ ones",
              [f"${h}$ hundreds, ${o}$ tens and ${t}$ ones",
               f"${r}$ hundreds, ${t}$ tens and ${o}$ ones",
               f"${h}$ hundreds, ${t}$ tens and ${o + 1}$ ones"],
              f"Split ${n}$: the hundreds digit is ${h}$, the tens digit is ${t}$ and the ones "
              f"digit is ${o}$. So ${n} = {h} \\times 100 + {t} \\times 10 + {o}$.",
              "Identify hundreds, tens and ones.")

    for n in (436, 583, 720, 905, 264):
        b.add(A4, "medium",
              f"What is ${n}$ written in expanded form?",
              expanded(n),
              [expanded_swap(n, 0, 1), expanded_swap(n, 1, 2), expanded(n + 100)],
              f"Each digit is multiplied by its place value: ${n} = {expanded(n, as_dollar=False)}$.",
              "Write a three-digit number in expanded form.")

    for n, d, word in ((486, 10, "10 more than"), (523, 10, "10 less than"),
                       (674, 100, "100 more than"), (812, 100, "100 less than"),
                       (295, 10, "10 more than"), (1000, 100, "100 less than")):
        target = n + d if "more" in word else n - d
        b.add(A4, "medium", f"What number is {word} ${n}$?", f"${target}$",
              [f"${n - d if 'more' in word else n + d}$", f"${target + 10}$", f"${target - 1}$"],
              f"{'Add' if 'more' in word else 'Subtract'} ${d}$: ${n} {'+' if 'more' in word else '-'} {d} = {target}$. "
              f"Only the {'tens' if d == 10 else 'hundreds'} digit changes.",
              "Find 10 or 100 more or less than a 3-digit number.")

    orders = [[372, 327, 273, 237], [508, 580, 805, 850], [193, 319, 139, 913],
              [645, 654, 564, 456]]
    for group in orders:
        ascending = sorted(group)
        b.add(A4, "hard",
              "Put these numbers in order from smallest to largest: "
              + ", ".join(f"${v}$" for v in group) + ".",
              "Smallest first: " + ", ".join(f"${v}$" for v in ascending),
              ["Smallest first: " + ", ".join(f"${v}$" for v in sorted(group, reverse=True)),
               "Smallest first: " + ", ".join(f"${v}$" for v in [ascending[1], ascending[0], ascending[2], ascending[3]]),
               "Smallest first: " + ", ".join(f"${v}$" for v in [ascending[0], ascending[2], ascending[1], ascending[3]])],
              "Compare the hundreds digit first; when it is equal, compare the tens, then "
              f"the ones. The order is {', '.join(str(v) for v in ascending)}.",
              "Order three-digit numbers.")

    comparators = [(456, 465), (780, 708), (999, 1000), (312, 321), (604, 640), (888, 878)]
    for a, c in comparators:
        b.add(A4, "easy", f"Which sign makes this true? ${a} \\;\\square\\; {c}$",
              "<" if a < c else ">",
              [">" if a < c else "<", "=", "It is impossible to tell"],
              f"Compare place by place: {'the hundreds are equal, so compare the tens' if a // 100 == c // 100 else 'the hundreds differ'}; "
              f"the smaller number is ${min(a, c)}$.",
              "Compare three-digit numbers.")

    build_items = [(4, 2, 7), (6, 0, 5), (3, 8, 0), (9, 9, 9), (5, 4, 6)]
    for h, t, o in build_items:
        n = h * 100 + t * 10 + o
        b.add(A4, "easy",
              f"Make a number with ${h}$ hundreds, ${t}$ tens and ${o}$ ones.",
              f"${n}$",
              [f"${h * 100 + t + o}$", f"${t * 100 + h * 10 + o}$", f"${h * 100 + o * 10 + t}$"],
              f"${h}$ hundreds is ${h * 100}$, ${t}$ tens is ${t * 10}$ and ${o}$ ones is ${o}$; "
              f"their sum is ${n}$.",
              "Build numbers from hundreds, tens and ones.")

    # digit-value questions on 3-digit numbers
    for n in (472, 638, 805, 291):
        ds = g.digits(n)
        b.add(A4, "medium",
              f"In ${n}$, which digit is in the tens place and what is it worth?",
              f"${ds[1]}$, worth ${ds[1] * 10}$",
              [f"${ds[0]}$, worth ${ds[0] * 100}$", f"${ds[2]}$, worth ${ds[2]}$",
               f"${ds[1]}$, worth ${ds[1]}$"],
              f"Reading ${n}$ from the left: ${ds[0]}$ hundreds, ${ds[1]}$ tens, ${ds[2]}$ ones. "
              f"The tens digit is ${ds[1]}$ and it is worth ${ds[1]} \\times 10 = {ds[1] * 10}$.",
              "State the value of a digit in a three-digit number.")

    # rounding-free mental 100s arithmetic kept inside the AOC
    for a, c in ((200, 300), (400, 500), (600, 200), (800, 100)):
        b.add(A4, "easy",
              f"What is ${a} + {c}$?", f"${a + c}$",
              [f"${a + c - 100}$", f"${a + c + 100}$", f"${abs(a - c)}$"],
              f"${a // 100} + {c // 100} = {(a + c) // 100}$ hundreds, so the sum is ${a + c}$.",
              "Add multiples of one hundred.")



    # ── additional coverage ────────────────────────────────────────────
    # number names, reverse direction
    rev = [("twenty-three", 23), ("fifty-seven", 57), ("eighty-one", 81),
           ("one hundred and eighteen", 118), ("one hundred and forty", 140),
           ("one hundred and seventy-three", 173)]
    for idx, (word, n) in enumerate(rev):
        b.add(A1, "medium", f"Which number is written “{word}” (item {idx + 1})?", f"${n}$",
              [f"${n + 10}$", f"${n - 10}$", f"${int(''.join(reversed(str(n))))}$"],
              "“" + word + "” is built from its place values: "
              + (f"${n // 100}$ hundreds, " if n >= 100 else "")
              + f"${n // 10 % 10}$ tens and ${n % 10}$ ones, so the number is ${n}$.",
              "Match a written number name to its digits.")

    for n in (63, 88, 147, 199):
        b.add(A1, "medium", f"What comes immediately after ${n}$?", f"${n + 1}$",
              [f"${n - 1}$", f"${n + 10}$", f"${n + 2}$"],
              f"The number just after ${n}$ is one more, so it is ${n + 1}$.",
              "Name the number just after a given number.")

    for n in (35, 60, 112, 200):
        b.add(A1, "medium", f"What comes immediately before ${n}$?", f"${n - 1}$",
              [f"${n + 1}$", f"${n - 10}$", f"${n - 2}$"],
              f"The number just before ${n}$ is one less, so it is ${n - 1}$.",
              "Name the number just before a given number.")

    for n, step, ans in ((148, 5, 153), (162, 4, 166), (187, 3, 190)):
        b.add(A1, "hard", f"Count on ${step}$ from ${n}$. Which number do you reach?",
              f"${ans}$", [f"${ans - 1}$", f"${ans + 10}$", f"${n - step}$"],
              f"Counting on ${step}$ gives ${n} + {step} = {ans}$.",
              "Count on in steps within 200.")

    # missing addends, reverse
    for total, y, x in ((57, 28, 29), (72, 35, 37), (91, 46, 45), (84, 57, 27)):
        b.add(A2, "hard", f"$\\square + {y} = {total}$. What is the missing number?",
              f"${x}$", [f"${y}$", f"${total + y}$", f"${x + 10}$"],
              f"Subtract: ${total} - {y} = {x}$. Check ${x} + {y} = {total}$.",
              "Find a missing addend by subtracting.")

    for x, y in ((8, 7), (9, 6), (7, 8), (6, 9)):
        b.add(A2, "medium",
              f"Adam works out ${x} + {y}$ and then ${y} + {x}$. What should he notice?",
              "Both totals are equal", ["The second total is larger", "The second total is smaller",
                                        "It depends on which number is first"],
              f"Addition can be done in either order, so ${x} + {y}$ and ${y} + {x}$ give the "
              f"same total, ${x + y}$.",
              "Use the commutative property of addition.")

    for x, y in ((26, 37), (45, 28), (59, 16)):
        b.add(A2, "hard",
              f"Which pair of numbers adds to ${x + y}$?",
              f"${x}$ and ${y}$",
              [f"${x + 10}$ and ${y}$", f"${x}$ and ${y + 10}$", f"${x - 1}$ and ${y - 1}$"],
              f"${x} + {y} = {x + y}$, so this is the pair. "
              f"${x + 10} + {y} = {x + y + 10}$ is ten too many.",
              "Identify a pair with a given total.")

    # subtraction additions
    for total, y, x in ((62, 27, 35), (91, 48, 43), (74, 39, 35)):
        b.add(A3, "hard", f"${total} - {x} = ?$", f"${y}$",
              [f"${y + 10}$", f"${y - 10}$", f"${total + x}$"],
              f"${total} - {x} = {y}$. Check by adding back: ${y} + {x} = {total}$.",
              "Check a subtraction by adding back.")

    for start, step in ((45, 12), (38, 15), (49, 23)):
        b.add(A3, "medium",
              f"Start at ${start}$, count back ${step}$. Where do you stop?",
              f"${start - step}$",
              [f"${start - step + 10}$", f"${start - step - 1}$", f"${start + step}$"],
              f"${start} - {step} = {start - step}$, so you stop at ${start - step}$.",
              "Count back to subtract.")

    for x, y in ((64, 41), (85, 52), (97, 73)):
        b.add(A3, "medium", f"${x} - {y} = ?$", f"${x - y}$",
              [f"${x - y + 10}$", f"${x - y - 1}$", f"${x + y}$"],
              f"Subtract the tens and then the ones: ${x} - {y // 10 * 10} = {x - y // 10 * 10}$, "
              f"and ${x - y // 10 * 10} - {y % 10} = {x - y}$.",
              "Subtract without regrouping when the ones allow it.")

    # hundreds more
    for n in (250, 470, 630, 890):
        b.add(A4, "medium", f"How many hundreds are in ${n}$?", f"${n // 100}$",
              [f"${n // 10}$", f"${n // 100 + 1}$", f"${n % 10}$"],
              f"${n} = {n // 100}$ hundreds and ${n % 100}$ left over, so there are "
              f"${n // 100}$ full hundreds.",
              "Count hundreds inside a three-digit number.")

    for n, word in ((724, "seven hundred and twenty-four"),
                    (408, "four hundred and eight"),
                    (916, "nine hundred and sixteen")):
        b.add(A4, "hard", f"Write ${n}$ in words.", word,
              [word.replace("hundred and ", "hundred "), f"{n // 100} hundreds and {n % 100}",
               "nine hundred and sixty-one" if n != 961 else "six hundred and ninety-one"],
              f"${n}$ is ${n // 100}$ hundreds, ${n // 10 % 10}$ tens and ${n % 10}$ ones: “{word}”.",
              "Read three-digit numbers in words.")

    for total, x, y in ((900, 350, 550), (700, 240, 460), (600, 380, 220)):
        b.add(A4, "hard", f"${x} + \\square = {total}$. What is the missing number?",
              f"${y}$", [f"${total + x}$", f"${y + 100}$", f"${y - 10}$"],
              f"The missing part is ${total} - {x} = {y}$. Check: ${x} + {y} = {total}$.",
              "Find a missing part of a three-digit total.")

    return b.section()


def expanded(n: int, as_dollar: bool = True) -> str:
    h, r = divmod(n, 100)
    t, o = divmod(r, 10)
    parts = []
    if h:
        parts.append(f"{h} \\times 100")
    if t:
        parts.append(f"{t} \\times 10")
    if o or not parts:
        parts.append(f"{o}")
    body = " + ".join(f"${p}$" if as_dollar else p for p in parts)
    return body


def expanded_swap(n: int, i: int, j: int) -> str:
    ds = g.digits(n)
    ds[i], ds[j] = ds[j], ds[i]
    h, t, o = ds
    return f"${h} \\times 100 + {t} \\times 10 + {o}$"
