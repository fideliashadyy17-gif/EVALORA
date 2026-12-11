"""Bank part 2 — Numbers up to 50 (28 more) and Addition up to 20 (24)."""
from bank2 import Q, F, T50, TA

def add(out):
    A = lambda *a, **k: Q(out, *a, **k)

    # ── Numbers up to 50, continued (G1-BANK-035..062) ────────────────
    A("G1-BANK-035", T50, "Ordering", "medium",
      "Four children hold cards: Ama has 29, Ben has 31, Chidi has 30 and Dara has 28. Who holds the greatest number?",
      "Ben", ["Ama", "Chidi", "Dara"],
      "Compare the tens: 29, 30 and 31 all sit around three tens, but 31 has 3 tens and "
      "1 one, which is the largest. 28 and 29 have only two tens.")

    A("G1-BANK-036", T50, "Tens and ones", "medium",
      "Which number has 5 ones and the same number of tens as 27?",
      "25", ["52", "75", "15"],
      "27 has 2 tens. Five ones and 2 tens gives 25. 52 has 5 tens, 75 has 7 tens and 15 "
      "has only 1 ten.")

    A("G1-BANK-037", T50, "Counting", "easy",
      "Which number is missing: 44, 45, ___, 47?",
      "46", ["43", "48", "45"],
      "The numbers count in ones, so after 45 comes 46 and then 47. The gap is exactly "
      "one number.")

    A("G1-BANK-038", T50, "Counting", "hard",
      "Count backwards in fives from 50: 50, 45, 40, ... What do you say after 30?",
      "25", ["35", "29", "20"],
      "Each step takes away 5: 30 - 5 = 25. The ones digits alternate 0 and 5, so after "
      "30 comes 25 rather than 29.")

    A("G1-BANK-039", T50, "Number names", "medium",
      "Which number is 'thirty'?",
      "30", ["13", "3", "300"],
      "Thirty means three tens: 3 × 10 = 30. Thirteen is 13 — one ten and three ones — "
      "and 300 is three hundred.")

    A("G1-BANK-040", T50, "Number names", "hard",
      "Two numbers share the word 'forty'. One is 40 and the other has 4 tens and 9 ones. Which is the other?",
      "49", ["94", "44", "409"],
      "4 tens and 9 ones make 49, which reads forty-nine. 94 has 9 tens, 44 has 4 ones "
      "not 9, and 409 is four hundred and nine.")

    A("G1-BANK-041", T50, "Before and after", "easy",
      "A lift is on floor eleven and goes down one floor. Which floor is it on now?",
      "10", ["12", "1", "21"],
      "Going down one floor takes one away: 11 - 1 = 10. Going up would have given 12.")

    A("G1-BANK-042", T50, "Before and after", "medium",
      "A lift goes from floor 12 up to floor 19 without stopping. Which floors does it pass?",
      "13, 14, 15, 16, 17, 18", ["13, 15, 17, 19", "12, 13, 14, 15", "14, 16, 18, 20"],
      "The lift passes every floor strictly between 12 and 19: 13, 14, 15, 16, 17 and 18. "
      "It does not stop at 12 or 19 because it starts and ends there.")

    A("G1-BANK-043", T50, "Comparing numbers", "hard",
      "Two numbers have the same ones digit, 7. One number is 27. The other is exactly ten more. Which is the other number?",
      "37", ["17", "28", "47"],
      "Ten more than 27 adds one to the tens digit but leaves the ones alone: 27 + 10 = 37. "
      "17 is ten less, and 28 changes the ones digit.")

    A("G1-BANK-044", T50, "Odd and even", "easy",
      "Which of these numbers is odd: twelve, twenty-four, thirty-five or forty?",
      "35", ["12", "24", "40"],
      "An odd number ends in 1, 3, 5, 7 or 9. 35 ends in 5, so it is odd; 12, 24 and 40 "
      "all end in even digits.")

    A("G1-BANK-045", T50, "Odd and even", "medium",
      "Start at 1 and add 2 each time: 1, 3, 5, 7, ... Which number will come after 9?",
      "11", ["10", "12", "13"],
      "Adding 2 to an odd number gives the next odd number: 9 + 2 = 11. 10 would be only "
      "one more.")

    A("G1-BANK-046", T50, "Number line", "medium",
      "On the number line the marks are 10, 20, 30 ... A point sits halfway between 20 and 30. Which number is it?",
      "25", ["24", "26", "15"],
      "Halfway between 20 and 30 is the middle of the ten steps: 20 + 5 = 25. The point "
      "is exactly in the centre.")

    A("G1-BANK-047", T50, "Number line", "hard",
      "A jump on the number line starts at 18 and lands on 31. How long is the jump?",
      "13", ["12", "14", "49"],
      "A jump length is the difference between the ends: 31 - 18 = 13. Check by counting "
      "on: 18 + 13 = 31.")

    A("G1-BANK-048", T50, "Equal groups", "easy",
      "Six counters are put into 2 equal groups. How many counters are in each group?",
      "3", ["2", "4", "12"],
      "Share 6 between 2 groups: 3 in each, because 3 + 3 = 6.")

    A("G1-BANK-049", T50, "Equal groups", "medium",
      "Three plates hold 6 biscuits each. How many biscuits are there altogether?",
      "18", ["9", "12", "16"],
      "Three groups of 6: 6, 12, 18. So there are 18 biscuits. Adding 3 and 6 gives 9, "
      "which is what you get by mistake.")

    A("G1-BANK-050", T50, "Tens and ones", "easy",
      "Which is the same as 3 tens and 10 ones?",
      "40", ["13", "31", "310"],
      "Ten ones are worth one ten, so 3 tens and 10 ones make 4 tens, which is 40. "
      "Writing the digits side by side gives the wrong 310.")

    A("G1-BANK-051", T50, "Counting", "medium",
      "A page is numbered 1 to 30. How many numbers on the page have a 2 in the tens place?",
      "10", ["9", "11", "3"],
      "The numbers 20 to 29 all have 2 in the tens place: 20, 21, 22, 23, 24, 25, 26, 27, "
      "28, 29. That is ten numbers.")

    A("G1-BANK-052", T50, "Comparing numbers", "medium",
      "Which of these groups has the most counters: three tens, 2 tens and 9 ones, or 4 tens?",
      "4 tens", ["three tens", "2 tens and 9 ones", "They are all equal"],
      "4 tens is 40. Three tens is 30, and 2 tens and 9 ones is 29. So 4 tens is the "
      "largest group.")

    A("G1-BANK-053", T50, "Before and after", "hard",
      "Sara writes a number, then 1 more, then 1 more again, and the last number is 40. What was her first number?",
      "38", ["39", "41", "37"],
      "Work backwards: the number before 40 is 39, and the number before that is 38. So "
      "the first number was 38, and 38, 39, 40 follow each other.")

    A("G1-BANK-054", T50, "Number names", "easy",
      "Which of these number names belongs to 41?",
      "forty-one", ["fourteen", "four-one", "forty-four"],
      "41 is 4 tens and 1 one, so it reads forty-one. Fourteen is 14 where the digits are "
      "the other way round.")

    A("G1-BANK-055", T50, "Tens and ones", "medium",
      "In 47, which digit tells you how many loose ones there are?",
      "The 7", ["The 4", "Both digits", "Neither digit"],
      "47 is 4 tens and 7 ones, so the 7 counts the loose ones and the 4 counts the tens.")

    A("G1-BANK-056", T50, "Odd and even", "hard",
      "Two even numbers are added. Is the answer odd or even?",
      "Always even", ["Always odd", "Sometimes odd", "Always zero"],
      "Each even number pairs up with no leftover, so putting two of them together still "
      "has no leftover. Try 4 + 6 = 10 and 8 + 2 = 10: both even.")

    A("G1-BANK-057", T50, "Counting", "easy",
      "Which number comes next: 10, 20, 30, 40, ...?",
      "50", ["41", "45", "60"],
      "Each number is one more ten. 40 + 10 = 50, and the ones digit stays 0.")

    A("G1-BANK-058", T50, "Estimating", "medium",
      "A jar holds about 10 sweets. About how many sweets are in 3 such jars?",
      "About 30", ["About 13", "About 3", "About 100"],
      "Three jars of about 10 sweets each hold about 10 + 10 + 10 = 30 sweets. Thirteen "
      "would be adding 3 and 10.")

    A("G1-BANK-059", T50, "Comparing numbers", "hard",
      "Which number is greater than 45 but smaller than 50 and has an odd ones digit?",
      "47", ["46", "48", "52"],
      "Between 45 and 50 lie 46, 47, 48 and 49. Their ones digits are 6, 7, 8 and 9, and "
      "the odd ones are 7 and 9 — 47 is the only choice offered.")

    A("G1-BANK-060", T50, "Tens and ones", "medium",
      "A bundle holds 10 sticks. Two bundles and 8 single sticks make which number?",
      "28", ["82", "20", "18"],
      "Two bundles make 20 sticks, and the 8 single sticks add 8: 20 + 8 = 28. 82 would "
      "be 8 bundles and 2 sticks.")

    A("G1-BANK-061", T50, "Number line", "easy",
      "A counter stands on 12 and jumps 5 places to the left. Which number does it reach?",
      "7", ["17", "8", "6"],
      "Moving left means taking away, so 12 - 5 = 7. Moving right would have given 17.")

    A("G1-BANK-062", T50, "Before and after", "medium",
      "Which number lies between 33 and 36 but is not 34?",
      "35", ["34", "32", "37"],
      "The numbers strictly between 33 and 36 are 34 and 35. Since 34 is excluded, the "
      "answer is 35.")

    # ── Addition up to 20 (G1-BANK-063..086) ──────────────────────────
    A("G1-BANK-063", TA, "Adding zero", "easy",
      "A basket holds nine oranges and nothing more is put in. How many oranges are in the basket now?",
      "9", ["0", "10", "18"],
      "Adding nothing changes nothing, so the basket still holds 9 oranges. This is the "
      "same as 9 + 0 = 9.")

    A("G1-BANK-064", TA, "Adding one", "easy",
      "Ama has 7 marbles and finds 1 more. How many marbles does she have?",
      "8", ["6", "7", "9"],
      "One more than 7 is 8, because 7 + 1 = 8. Six would be one fewer.")

    A("G1-BANK-065", TA, "Doubles", "easy",
      "Two hands each hold 5 fingers up. How many fingers are held up in all?",
      "10", ["5", "9", "11"],
      "Two groups of 5 make 10, because 5 + 5 = 10. This is the double of 5.")

    A("G1-BANK-066", TA, "Doubles", "medium",
      "You know that 6 + 6 = 12. What is 6 + 7?",
      "13", ["12", "14", "11"],
      "7 is one more than 6, so 6 + 7 is one more than 6 + 6. 12 + 1 = 13.")

    A("G1-BANK-067", TA, "Doubles", "medium",
      "You know that 8 + 8 = 16. What is 8 + 9?",
      "17", ["16", "18", "15"],
      "9 is one more than 8, so the total is one more than the double: 16 + 1 = 17.")

    A("G1-BANK-068", TA, "Making ten", "medium",
      "What must be added to 7 to make 10?",
      "3", ["2", "4", "7"],
      "Count on from 7 to 10: 8, 9, 10 — that is 3 steps. So 7 + 3 = 10.")

    A("G1-BANK-069", TA, "Making ten", "medium",
      "To work out 9 + 5, a child splits the 5 into 1 and 4. What is the answer?",
      "14", ["13", "15", "5"],
      "9 + 1 = 10, then 10 + 4 = 14. Splitting the 5 lets the 9 be completed to a ten "
      "first, which is easier than counting on five times.")

    A("G1-BANK-070", TA, "Making ten", "hard",
      "Which addition would you solve by first making a ten?",
      "8 + 6", ["5 + 5", "7 + 7", "10 + 3"],
      "8 + 6 is solved by splitting the 6 into 2 and 4: 8 + 2 = 10, then 10 + 4 = 14. "
      "5 + 5 and 7 + 7 are doubles, and 10 + 3 already has its ten.")

    A("G1-BANK-071", TA, "Adding single digits", "easy",
      "There are 4 red beads and 6 blue beads on a string. How many beads are there?",
      "10", ["9", "2", "11"],
      "Put the two groups together: 4 + 6 = 10. Counting on from 6 four times gives the "
      "same answer.")

    A("G1-BANK-072", TA, "Adding single digits", "medium",
      "A box has 8 crayons and another has 7. How many crayons are there altogether?",
      "15", ["13", "14", "16"],
      "8 + 7 can be done by making ten: 8 + 2 = 10 and 7 is 2 and 5, so 10 + 5 = 15.")

    A("G1-BANK-073", TA, "Adding single digits", "medium",
      "Which of these sums gives the same answer as 6 + 9?",
      "9 + 6", ["6 + 6", "9 + 9", "10 + 9"],
      "Adding in the other order does not change the total, so 6 + 9 = 9 + 6 = 15. "
      "The others all give different totals.")

    A("G1-BANK-074", TA, "Missing addend", "medium",
      "? + 5 = 12. Which number belongs in the box?",
      "7", ["6", "8", "17"],
      "Count on from 5 to 12: 6, 7, 8, 9, 10, 11, 12 — seven steps. Check: 7 + 5 = 12.")

    A("G1-BANK-075", TA, "Missing addend", "hard",
      "A bucket has 8 stones. How many more stones are needed to make 15?",
      "7", ["6", "8", "23"],
      "The question is 8 + ? = 15. Counting on from 8 to 15 gives 7 steps, so 7 more "
      "stones are needed.")

    A("G1-BANK-076", TA, "Adding to a teen", "medium",
      "A tray holds 10 eggs. 4 more eggs are put on it. How many eggs are on the tray?",
      "14", ["13", "15", "40"],
      "Ten and four more make 14, because 10 + 4 = 14. Writing the digits side by side "
      "as 40 mixes up tens and ones.")

    A("G1-BANK-077", TA, "Adding to a teen", "hard",
      "A child has 13 stickers and gets 6 more. How many stickers does the child have now?",
      "19", ["17", "18", "20"],
      "13 + 6 counts on from 13: 14, 15, 16, 17, 18, 19. Another way is to add the ones: "
      "3 + 6 = 9, so 13 + 6 = 19.")

    A("G1-BANK-078", TA, "Adding three numbers", "hard",
      "Three friends have 4, 5 and 6 sweets. How many sweets do they have altogether?",
      "15", ["14", "11", "16"],
      "Add the first two: 4 + 5 = 9, then add the third: 9 + 6 = 15. A quick route is "
      "4 + 6 = 10, then 10 + 5 = 15.")

    A("G1-BANK-079", TA, "Adding three numbers", "hard",
      "Which pair of numbers from 3, 7 and 2 makes a ten first?",
      "3 and 7", ["3 and 2", "7 and 2", "No pair makes ten"],
      "3 + 7 = 10 exactly. 3 + 2 = 5 and 7 + 2 = 9, so neither of those reaches ten. "
      "Pairing 3 and 7 leaves the 2 to be added afterwards.")

    A("G1-BANK-080", TA, "Number line", "easy",
      "On the number line a counter stands on 6 and jumps 8 places to the right. Which number does it reach?",
      "14", ["13", "15", "2"],
      "Jumping right means adding: 6 + 8 = 14. Count on to check: 7, 8, 9, 10, 11, 12, "
      "13, 14 — eight jumps.")

    A("G1-BANK-081", TA, "Number line", "medium",
      "A number line shows 10, then 13, then 16. How big is each step?",
      "3", ["2", "4", "13"],
      "From 10 to 13 is 3 steps of one, and 13 to 16 is another 3, so each jump is "
      "worth 3.")

    A("G1-BANK-082", TA, "Story sums", "medium",
      "Nana buys 7 bananas in the morning and 8 in the evening. How many bananas does she buy?",
      "15", ["14", "1", "16"],
      "The two groups are added: 7 + 8. Counting on from 7: 8, 9, 10, 11, 12, 13, 14, 15, "
      "so she buys 15 bananas. Taking away would give 1.")

    A("G1-BANK-083", TA, "Story sums", "hard",
      "A class has 9 girls and 9 boys. Two more children join the class. How many children are there now?",
      "20", ["18", "19", "22"],
      "First find the class: 9 + 9 = 18. Two more children make 18 + 2 = 20.")

    A("G1-BANK-084", TA, "Story sums", "hard",
      "A shop sells 6 pens before lunch and 5 after lunch. It started the day with 20 pens. How many pens are left?",
      "9", ["11", "5", "7"],
      "Work out the sales first: 6 + 5 = 11. Then take them from the stock: 20 - 11 = 9 "
      "pens left. Check: 9 + 11 = 20.")

    A("G1-BANK-085", TA, "Equality", "medium",
      "Which number makes 5 + 4 = 6 + ? true?",
      "3", ["4", "5", "9"],
      "5 + 4 = 9. The right side is 6 + ?, so ? must be 3 to make 6 + 3 = 9. Adding 4 "
      "would make 10.")

    A("G1-BANK-086", TA, "Doubles", "hard",
      "An even number is doubled. Is the answer odd or even?",
      "Always even", ["Always odd", "Sometimes odd", "Always zero"],
      "Doubling means adding a number to itself, and an even number plus an even number "
      "is even. Try 4 + 4 = 8 and 10 + 10 = 20.")
