"""Bank part 3 — Subtraction within 20 (G1-BANK-087..132)."""
from bank2 import Q, F, TS


def add(out):
    A = lambda *a, **k: Q(out, *a, **k)

    A("G1-BANK-087", TS, "Subtracting zero", "easy",
      "There are thirteen sweets in a tin and none are eaten. How many sweets are in the tin?",
      "13", ["0", "11", "24"],
      "Taking away nothing leaves the tin as it was: 13 - 0 = 13.")

    A("G1-BANK-088", TS, "Subtracting one", "easy",
      "A row has 9 chairs. One chair is taken away. How many chairs are left?",
      "8", ["9", "10", "1"],
      "One fewer than 9 is 8, because 9 - 1 = 8. Adding one would give 10.")

    A("G1-BANK-089", TS, "Subtracting from itself", "easy",
      "A plate has 7 biscuits. All 7 are eaten. How many biscuits are left?",
      "0", ["7", "1", "14"],
      "When everything is taken away nothing remains, so 7 - 7 = 0.")

    A("G1-BANK-090", TS, "Counting back", "medium",
      "A child has 15 balloons and 6 fly away. How many balloons does the child still hold?",
      "9", ["8", "10", "21"],
      "Count back six from 15: 14, 13, 12, 11, 10, 9. So 15 - 6 = 9, and 9 + 6 = 15.")

    A("G1-BANK-091", TS, "Counting back", "medium",
      "A jar holds 14 buttons. 5 buttons are taken out. How many buttons are still in the jar?",
      "9", ["10", "8", "19"],
      "14 - 5 = 9, because counting back five from 14 gives 13, 12, 11, 10, 9. Adding the "
      "5 would give 19 instead.")

    A("G1-BANK-092", TS, "Teen minus a single digit", "medium",
      "There are 13 windows in a house and 8 of them are open. How many windows are closed?",
      "5", ["6", "4", "21"],
      "The closed windows are what is left: 13 - 8 = 5. Check by adding back: 5 + 8 = 13.")

    A("G1-BANK-093", TS, "Teen minus a single digit", "medium",
      "Which subtraction gives the same answer as 17 - 8?",
      "16 - 7", ["17 - 7", "16 - 8", "15 - 2"],
      "17 - 8 = 9. 16 - 7 = 9 as well, because both numbers went down by one, so the gap "
      "stayed the same. The others give 10, 8 and 13.")

    A("G1-BANK-094", TS, "Teen minus a single digit", "hard",
      "A boy has 12 toy cars and gives 7 of them away. How many does he keep?",
      "5", ["6", "19", "7"],
      "12 - 7 = 5, because 5 + 7 = 12. Counting back seven from 12 lands on 5.")

    A("G1-BANK-095", TS, "Subtracting ten", "medium",
      "What is 20 - 10?",
      "10", ["11", "30", "0"],
      "Taking ten away from two tens leaves one ten, which is 10. Adding would give 30.")

    A("G1-BANK-096", TS, "Subtracting ten", "medium",
      "A bus holds 25 children and 10 get off. How many children are still on the bus?",
      "15", ["35", "24", "5"],
      "Taking away ten changes only the tens digit: 2 tens become 1 ten, so 25 - 10 = 15, "
      "and the 5 ones stay.")

    A("G1-BANK-097", TS, "Missing number", "hard",
      "A number has 9 taken away and 6 is left. What was the number?",
      "15", ["3", "14", "16"],
      "Add back what was taken: 6 + 9 = 15. Check: 15 - 9 = 6.")

    A("G1-BANK-098", TS, "Missing number", "hard",
      "14 - ? = 8. Which number belongs in the box?",
      "6", ["7", "5", "22"],
      "The question asks what must be taken from 14 to leave 8. Count up from 8 to 14: "
      "9, 10, 11, 12, 13, 14 — that is 6. Check: 14 - 6 = 8.")

    A("G1-BANK-099", TS, "Missing number", "hard",
      "A jug holds 16 cups and 7 cups are poured out. How many cups are still in the jug?",
      "9", ["8", "10", "23"],
      "16 - 7 = 9, because counting back seven from 16 gives 15, 14, 13, 12, 11, 10, 9. "
      "Check: 9 + 7 = 16.")

    A("G1-BANK-100", TS, "Two take-aways", "hard",
      "A box holds 18 pencils. 5 are taken, then 4 more. How many pencils are left?",
      "9", ["10", "13", "8"],
      "Take them one after the other: 18 - 5 = 13, then 13 - 4 = 9. The same answer comes "
      "from 5 + 4 = 9 and 18 - 9 = 9.")

    A("G1-BANK-101", TS, "Two take-aways", "hard",
      "A tree has 20 mangoes. 6 fall and 9 are picked. How many mangoes are still on the tree?",
      "5", ["8", "13", "6"],
      "Total taken away: 6 + 9 = 15. Left on the tree: 20 - 15 = 5. Check: 5 + 6 + 9 = 20.")

    A("G1-BANK-102", TS, "Comparing", "medium",
      "Which is greater: 15 - 6 or 15 - 9?",
      "15 - 6", ["15 - 9", "They are equal", "It cannot be decided"],
      "Both start with 15. Taking away fewer leaves more, so 15 - 6 = 9 is greater than "
      "15 - 9 = 6.")

    A("G1-BANK-103", TS, "Comparing", "hard",
      "A basket has 17 apples. 8 are sold in the morning. How many apples must be sold in "
      "the afternoon for the basket to be empty?",
      "9", ["8", "7", "25"],
      "After the morning 17 - 8 = 9 apples remain, so selling 9 empties the basket. "
      "Check: 8 + 9 = 17.")

    A("G1-BANK-104", TS, "Number line", "easy",
      "A counter stands on 16 and moves 9 places to the left. Which number does it reach?",
      "7", ["25", "8", "6"],
      "Moving left means taking away, so 16 - 9 = 7. Moving right would have given 25.")

    A("G1-BANK-105", TS, "Number line", "medium",
      "On a number line a jump of 7 starts at 13 and goes left. Where does it land?",
      "6", ["20", "7", "5"],
      "Going left means subtracting the jump: 13 - 7 = 6. Check: 6 + 7 = 13.")

    A("G1-BANK-106", TS, "Story sums", "medium",
      "There are 11 birds on a wire and 3 fly away. How many birds stay on the wire?",
      "8", ["9", "14", "7"],
      "Birds leaving means taking away: 11 - 3 = 8. Check: 8 + 3 = 11.")

    A("G1-BANK-107", TS, "Story sums", "medium",
      "A vase has 9 flowers. 4 wilt and are removed. How many flowers are still in the vase?",
      "5", ["6", "13", "4"],
      "Removing wilted flowers is taking away: 9 - 4 = 5. Check: 5 + 4 = 9.")

    A("G1-BANK-108", TS, "Story sums", "hard",
      "Lina has 10 sweets. She gives 3 to her brother and 2 to her sister. How many does she keep?",
      "5", ["6", "7", "15"],
      "Add what she gave away: 3 + 2 = 5. Then take it from her sweets: 10 - 5 = 5.")

    A("G1-BANK-109", TS, "Story sums", "hard",
      "A bag holds 14 oranges. Some are eaten and 6 remain. How many were eaten?",
      "8", ["7", "9", "20"],
      "The eaten oranges are the difference between what there was and what is left: "
      "14 - 6 = 8. Check: 8 + 6 = 14.")

    A("G1-BANK-110", TS, "Comparing", "medium",
      "Two children start with 12 stickers each. Ali gives away 5 and Bea gives away 3. Who has more left?",
      "Bea", ["Ali", "They have the same", "Neither has any"],
      "Ali keeps 12 - 5 = 7 and Bea keeps 12 - 3 = 9. Nine is more than seven, so Bea has "
      "more left.")

    A("G1-BANK-111", TS, "Subtraction facts", "easy",
      "What is 6 - 6?",
      "0", ["1", "6", "12"],
      "A number minus itself is always zero, because nothing is left of the six that were "
      "taken away.")

    A("G1-BANK-112", TS, "Subtraction facts", "medium",
      "Which of these is the same as 10 - 4?",
      "9 - 3", ["10 - 5", "8 - 3", "7 - 7"],
      "10 - 4 = 6 and 9 - 3 = 6. The gap is 6 in both, because both numbers went down by "
      "one. The others give 5, 5 and 0.")

    A("G1-BANK-113", TS, "Subtraction facts", "medium",
      "Which subtraction has the greatest answer: 12 - 3, 12 - 7 or 12 - 9?",
      "12 - 3", ["12 - 7", "12 - 9", "They are all equal"],
      "All three start at 12, so taking away the smallest amount leaves the most. "
      "12 - 3 = 9, 12 - 7 = 5 and 12 - 9 = 3.")

    A("G1-BANK-114", TS, "Parts and whole", "hard",
      "A whole is 16. One part is 7. What is the other part?",
      "9", ["8", "7", "23"],
      "The two parts must add up to the whole: 7 + ? = 16, so the other part is 9. "
      "Check: 7 + 9 = 16.")

    A("G1-BANK-115", TS, "Parts and whole", "hard",
      "A whole is 13. One part is 8. What is the other part?",
      "5", ["6", "4", "21"],
      "13 - 8 = 5, because 8 + 5 = 13. The two parts together rebuild the whole.")

    A("G1-BANK-116", TS, "Parts and whole", "medium",
      "A class has nineteen children and nine are boys. How many are girls?",
      "10", ["9", "11", "28"],
      "The class splits into two parts that make 19. If one part is 9, the other is "
      "19 - 9 = 10, so there are 10 girls.")

    A("G1-BANK-117", TS, "Estimating", "medium",
      "A shelf holds 20 books. About 10 are taken down. About how many are left?",
      "About 10", ["About 20", "About 30", "About 0"],
      "Twenty minus about ten leaves about ten. Adding would have given about 30, which "
      "cannot be right after taking books away.")

    A("G1-BANK-118", TS, "Two take-aways", "hard",
      "What is 20 - 5 - 5?",
      "10", ["15", "20", "5"],
      "Take them one after the other: 20 - 5 = 15, then 15 - 5 = 10. Both fives together "
      "make 10, and 20 - 10 = 10.")

    A("G1-BANK-119", TS, "Story sums", "hard",
      "A hen lays 9 eggs on Monday, 4 break and 3 are used. How many eggs are left?",
      "2", ["5", "6", "16"],
      "Total taken: 4 + 3 = 7. From the 9 eggs: 9 - 7 = 2 left. Check: 2 + 4 + 3 = 9.")

    A("G1-BANK-120", TS, "Comparing numbers", "medium",
      "Aya starts with 17 stickers and Ben starts with 19. Each of them gives 6 away. "
      "Who has fewer stickers left?",
      "Aya", ["Ben", "They have the same", "Neither has any"],
      "Aya keeps 17 - 6 = 11 and Ben keeps 19 - 6 = 13. Taking the same amount from a "
      "smaller start leaves less, so Aya has fewer.")

    A("G1-BANK-121", TS, "Subtraction facts", "easy",
      "Which number must be added to 7 to make 12?",
      "5", ["4", "6", "19"],
      "The question is 7 + ? = 12. Counting on from 7 to 12 gives 8, 9, 10, 11, 12 — five "
      "steps, so the number is 5.")

    A("G1-BANK-122", TS, "Subtraction facts", "medium",
      "There were 20 seats and 12 are taken. How many seats are empty?",
      "8", ["9", "32", "12"],
      "Empty seats are the ones not taken: 20 - 12 = 8. Check: 12 + 8 = 20.")

    A("G1-BANK-123", TS, "Number line", "hard",
      "A number line counts back in threes from 20: 20, 17, 14, ... What comes after 11?",
      "8", ["10", "9", "7"],
      "Each step takes away 3, so 11 - 3 = 8. Taking away one would wrongly give 10.")

    A("G1-BANK-124", TS, "Missing number", "medium",
      "A pencil case holds 15 pencils. Some are lost and 8 remain. How many were lost?",
      "7", ["8", "6", "23"],
      "Lost pencils are the difference: 15 - 8 = 7. Check: 7 lost plus 8 left makes 15.")

    A("G1-BANK-125", TS, "Tens and ones", "medium",
      "What is 40 - 10?",
      "30", ["50", "31", "4"],
      "Four tens take away one ten leaves three tens, which is 30. Adding would give 50.")

    A("G1-BANK-126", TS, "Tens and ones", "hard",
      "A farmer has 30 eggs. 10 are eaten and 5 are sold. How many eggs are left?",
      "15", ["20", "25", "5"],
      "Fifteen eggs leave altogether (10 eaten + 5 sold). From 30: 30 - 15 = 15 left.")

    A("G1-BANK-127", TS, "Story sums", "medium",
      "A bus has 16 people. 7 get off and 2 get on. How many people are on the bus now?",
      "11", ["7", "21", "9"],
      "Take the ones who left: 16 - 7 = 9. Then add the two who boarded: 9 + 2 = 11.")

    A("G1-BANK-128", TS, "Story sums", "hard",
      "A shop had 25 bottles. 9 were sold and 4 were broken. How many are still drinkable?",
      "12", ["13", "11", "38"],
      "Altogether 9 + 4 = 13 bottles left the shelf. From 25: 25 - 13 = 12. Check: "
      "12 + 9 + 4 = 25.")

    A("G1-BANK-129", TS, "Subtraction facts", "easy",
      "Which is the correct answer to 8 - 3?",
      "5", ["11", "4", "3"],
      "Counting back three from 8 gives 7, 6, 5. So 8 - 3 = 5. Adding would have given 11.")

    A("G1-BANK-130", TS, "Subtraction facts", "medium",
      "A number goes down by 5 and becomes 9. What was the number?",
      "14", ["4", "13", "15"],
      "Add the 5 back: 9 + 5 = 14. Check: 14 - 5 = 9.")

    A("G1-BANK-131", TS, "Parts and whole", "hard",
      "A whole is 19. One part is 9. What is the other part?",
      "10", ["9", "11", "28"],
      "The parts add to the whole: 9 + ? = 19, so the other part is 10, because 9 + 10 = 19.")

    A("G1-BANK-132", TS, "Story sums", "medium",
      "A farmer picks eighteen tomatoes and gives eight to a neighbour. How many "
      "tomatoes does the farmer keep?",
      "10", ["9", "11", "26"],
      "Giving away means taking away: 18 - 8 = 10. Check: the 10 kept plus the 8 "
      "given away make 18.")
