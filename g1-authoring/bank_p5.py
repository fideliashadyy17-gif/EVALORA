"""Bank part 5 — the remaining 24 Addition items (G1-BANK-177..200) and the
assembly module that exposes the finished 200-item bank."""
from bank2 import Q, F, TA, TOPIC_COUNTS
import bank_p1, bank_p2, bank_p3, bank_p4


def _extra(out):
    A = lambda *a, **k: Q(out, *a, **k)

    A("G1-BANK-177", TA, "Doubles", "easy",
      "A domino has 4 spots on one half and 4 on the other. How many spots does it have?",
      "8", ["4", "7", "9"],
      "Two halves with 4 spots each: 4 + 4 = 8, which is the double of 4. The spots on the "
      "two halves are added, not subtracted.")

    A("G1-BANK-178", TA, "Doubles", "medium",
      "Which of these sums is a double?",
      "7 + 7", ["7 + 8", "7 + 6", "7 + 1"],
      "A double adds a number to itself, so 7 + 7 is the double of 7. The others add two "
      "different numbers, which are near doubles at best.")

    A("G1-BANK-179", TA, "Doubles", "hard",
      "You know that 9 + 9 = 18. What is 9 + 10?",
      "19", ["18", "20", "17"],
      "10 is one more than 9, so the total is one more than the double: 18 + 1 = 19.")

    A("G1-BANK-180", TA, "Making ten", "easy",
      "Which pair of numbers adds up to 10?",
      "6 and 4", ["6 and 5", "7 and 4", "8 and 3"],
      "6 + 4 = 10 exactly. 6 + 5 = 11, 7 + 4 = 11 and 8 + 3 = 11, so only the first pair "
      "makes a ten.")

    A("G1-BANK-181", TA, "Making ten", "hard",
      "A child wants to work out 8 + 7 by making ten. How much should be taken from the 7?",
      "2", ["3", "1", "7"],
      "8 needs 2 more to reach 10. So 2 is split off the 7, leaving 5: 8 + 2 = 10, then "
      "10 + 5 = 15.")

    A("G1-BANK-182", TA, "Missing addend", "medium",
      "A bag has 9 apples. How many more apples must be put in to have 14?",
      "5", ["4", "6", "23"],
      "The question is 9 + ? = 14. Counting on from 9 to 14 gives 10, 11, 12, 13, 14 — "
      "five steps, so 5 more apples are needed.")

    A("G1-BANK-183", TA, "Missing addend", "medium",
      "? + 7 = 13. Which number belongs in the box?",
      "6", ["7", "5", "20"],
      "Count on from 7 to 13: 8, 9, 10, 11, 12, 13 — six steps. Check: 6 + 7 = 13.")

    A("G1-BANK-184", TA, "Adding to a teen", "medium",
      "A box has 11 crayons and 5 more are put in. How many crayons are in the box?",
      "16", ["15", "17", "6"],
      "11 + 5 counts on from 11: 12, 13, 14, 15, 16. Adding the ones gives the same: "
      "1 + 5 = 6, so 11 + 5 = 16.")

    A("G1-BANK-185", TA, "Adding to a teen", "hard",
      "There are 14 children in a room. 7 more come in. How many children are there now?",
      "21", ["20", "19", "7"],
      "14 + 7: the ones are 4 and 7, which make 11, so the ten is carried. 14 + 6 = 20 and "
      "one more makes 21.")

    A("G1-BANK-186", TA, "Adding to a teen", "hard",
      "A shelf holds 9 books. Another identical shelf is added and both are filled. How "
      "many books is that?",
      "18", ["9", "17", "19"],
      "Two shelves with 9 books each: 9 + 9 = 18, which is the double of 9.")

    A("G1-BANK-187", TA, "Adding three numbers", "medium",
      "A child has 2 red, 3 blue and 5 green bricks. How many bricks does the child have?",
      "10", ["9", "11", "15"],
      "A quick route is 2 + 3 = 5, then 5 + 5 = 10. Adding in any order gives the same "
      "total because the order does not change a sum.")

    A("G1-BANK-188", TA, "Adding three numbers", "hard",
      "Three boxes hold 7, 8 and 3 balls. How many balls are there altogether?",
      "18", ["17", "19", "11"],
      "Look for a pair that makes ten: 7 + 3 = 10. Then add the 8: 10 + 8 = 18.")

    A("G1-BANK-189", TA, "Adding three numbers", "hard",
      "Which two of 6, 4 and 9 make a ten, so the rest is easy to add?",
      "6 and 4", ["6 and 9", "4 and 9", "No pair makes ten"],
      "6 + 4 = 10 exactly, leaving the 9 to add: 10 + 9 = 19. The other pairs give 15 and "
      "13, so they do not reach a ten.")

    A("G1-BANK-190", TA, "Number line", "easy",
      "On the number line a counter stands on 3 and jumps 9 places right. Where does it land?",
      "12", ["11", "13", "6"],
      "Jumping right means adding: 3 + 9 = 12. Counting on from 3 nine times lands on 12.")

    A("G1-BANK-191", TA, "Number line", "medium",
      "On the number line each jump is worth 3. A counter starts at 2 and makes three "
      "jumps to the right. Where does it land?",
      "11", ["8", "9", "5"],
      "Three jumps of 3 add 3 + 3 + 3 = 9. Starting at 2 gives 2 + 9 = 11. Counting on in "
      "threes: 5, 8, 11.")

    A("G1-BANK-192", TA, "Story sums", "medium",
      "A shop sells 8 ice creams in the morning and 9 in the afternoon. How many ice "
      "creams does it sell?",
      "17", ["16", "18", "1"],
      "The two amounts are added: 8 + 9. Making ten first: 8 + 2 = 10 and 9 is 2 and 7, so "
      "10 + 7 = 17.")

    A("G1-BANK-193", TA, "Story sums", "hard",
      "A team scores 6 goals in the first half and 5 in the second. Two of the goals are "
      "later taken away. How many goals does the team have?",
      "9", ["11", "13", "7"],
      "First add the goals: 6 + 5 = 11. Then take away the two disallowed: 11 - 2 = 9.")

    A("G1-BANK-194", TA, "Story sums", "hard",
      "A basket has 13 eggs. 4 more eggs are added and then 6 are used. How many eggs are "
      "left?",
      "11", ["15", "3", "10"],
      "Add first: 13 + 4 = 17. Then take away what was used: 17 - 6 = 11.")

    A("G1-BANK-195", TA, "Equality", "medium",
      "Which number makes 8 + 5 = 10 + ? true?",
      "3", ["5", "8", "13"],
      "8 + 5 = 13. The right side is 10 + ?, and 10 + 3 = 13, so ? is 3. Putting 5 there "
      "would make 15.")

    A("G1-BANK-196", TA, "Equality", "hard",
      "Which sign of comparison makes this true: 7 + 6 __ 8 + 6?",
      "Less than", ["Greater than", "Equal to", "No sign works"],
      "Both sides add 6, so the sides compare in the same way as 7 and 8. Since 7 is less "
      "than 8, 7 + 6 = 13 is less than 8 + 6 = 14.")

    A("G1-BANK-197", TA, "Adding zero", "medium",
      "A tin holds fourteen biscuits. An empty plate is put beside it. How many biscuits "
      "are there on the plate and in the tin altogether?",
      "14", ["0", "15", "28"],
      "The plate holds nothing, so adding it changes nothing: 14 + 0 = 14.")

    A("G1-BANK-198", TA, "Adding one", "medium",
      "Which of these totals is one more than 17?",
      "18", ["16", "27", "17"],
      "One more than 17 is 18, because 17 + 1 = 18. Twenty-seven would be ten more.")

    A("G1-BANK-199", TA, "Doubles", "hard",
      "A number is doubled and the answer is 14. What was the number?",
      "7", ["28", "6", "8"],
      "Doubling means the number was added to itself: ? + ? = 14. Half of 14 is 7, because "
      "7 + 7 = 14.")

    A("G1-BANK-200", TA, "Story sums", "hard",
      "A class collects 9 tins on Monday, 6 on Tuesday and 4 on Wednesday. How many tins "
      "are collected in all?",
      "19", ["18", "17", "20"],
      "Look for a ten: 6 + 4 = 10. Then add the 9: 10 + 9 = 19. The order of adding does "
      "not change the total.")


_CACHE = {}


def items():
    if "out" not in _CACHE:
        out = []
        bank_p1.add(out)
        bank_p2.add(out)
        bank_p3.add(out)
        bank_p4.add(out)
        _extra(out)
        for i, it in enumerate(out, 1):
            assert it["ident"] == f"G1-BANK-{i:03d}", (i, it["ident"])
        _CACHE["out"] = out
    return _CACHE["out"]


def topic_counts():
    counts = {t: 0 for t in TOPIC_COUNTS}
    for it in items():
        counts[it["topic"]] += 1
    return counts
