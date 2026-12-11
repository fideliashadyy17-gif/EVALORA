"""Bank part 1 — Numbers up to 50 (34 items, G1-BANK-001..034)."""
from bank2 import Q, F, T50

def add(out):
    A = lambda *a, **k: Q(out, *a, **k)

    A("G1-BANK-001", T50, "Tens and ones", "easy",
      "A child says that 34 means 3 ones and 4 tens. What has the child mixed up?",
      "The tens and the ones are the wrong way round",
      ["Nothing, the child is right", "The number is really 43", "34 has no tens"],
      "In 34 the left-hand digit counts tens and the right-hand digit counts ones, so 34 "
      "is 3 tens and 4 ones. The child has swapped the two places.")

    A("G1-BANK-002", T50, "Tens and ones", "easy",
      "Which of these is another way of writing 40 + 6?",
      "46", ["64", "406", "11"],
      "40 is four tens and 6 is six ones. Four tens and six ones together make 46. "
      "64 would be 60 + 4, and 11 would be adding the digits instead of the values.")

    A("G1-BANK-003", T50, "Tens and ones", "medium",
      "A number is made of 2 tens and 9 ones. One more one is added. What is the number now?",
      "30", ["29", "31", "39"],
      "2 tens and 9 ones make 29. Adding one more one makes ten ones, and ten ones are "
      "worth one ten: 2 tens + 1 ten = 3 tens, so the number becomes 30.")

    A("G1-BANK-004", T50, "Tens and ones", "medium",
      "If you swap the two digits of 27, which number do you get?",
      "72", ["27", "29", "9"],
      "In 27 the tens digit is 2 and the ones digit is 7. Swapping puts the 7 in the tens "
      "and the 2 in the ones, giving 72 — much larger than 27.")

    A("G1-BANK-005", T50, "Tens and ones", "easy",
      "In the number 45, what is the 4 worth?",
      "40", ["4", "400", "45"],
      "45 is 40 + 5. The 4 sits in the tens place, so it is worth 4 tens, which is 40. "
      "The 5 is only worth 5.")

    A("G1-BANK-006", T50, "Tens and ones", "medium",
      "Which pair of numbers both have exactly 3 tens?",
      "30 and 38", ["13 and 18", "30 and 83", "3 and 8"],
      "30 is 3 tens and 0 ones; 38 is 3 tens and 8 ones. 13 and 18 have only 1 ten, and "
      "83 has 8 tens.")

    A("G1-BANK-007", T50, "Counting", "easy",
      "Counting in fives: 5, 10, 15, 20, 25, 30, ... Which number comes next?",
      "35", ["31", "36", "40"],
      "Each number is 5 more than the one before. 30 + 5 = 35. Counting in ones would "
      "have given 31.")

    A("G1-BANK-008", T50, "Counting", "easy",
      "Three full columns of ten counters and 4 single counters are shown. Which number do they make?",
      "34", ["43", "14", "3"],
      "Three columns of ten make 30. The 4 single counters add 4 more: 30 + 4 = 34.",
      F.dots([10, 10, 10, 4]))

    A("G1-BANK-009", T50, "Counting", "medium",
      "You count in twos from 30: 30, 32, 34, ... Which number do you say straight after 44?",
      "46", ["45", "48", "54"],
      "Counting in twos adds 2 each time, so after 44 comes 44 + 2 = 46. 45 would only "
      "be one more.")

    A("G1-BANK-010", T50, "Counting", "medium",
      "How many numbers are there from 20 to 24 if you count both 20 and 24?",
      "5", ["4", "6", "3"],
      "Count them out: 20, 21, 22, 23, 24. That is five numbers. Taking 24 - 20 = 4 "
      "misses the fact that both ends count.")

    A("G1-BANK-011", T50, "Number names", "easy",
      "Which of these is the number name for 46?",
      "forty-six", ["sixty-four", "forty-four", "six-four"],
      "46 is 4 tens and 6 ones. Four tens are called forty, so 46 is forty-six. "
      "Sixty-four is 64, where the digits are the other way round.")

    A("G1-BANK-012", T50, "Number names", "easy",
      "Which of these words means the number 50?",
      "fifty", ["fifteen", "five", "five hundred"],
      "50 is five tens, which is called fifty. Fifteen is 15 — one ten and five ones — "
      "and five is just 5.")

    A("G1-BANK-013", T50, "Number names", "medium",
      "Which reading of 22 is correct?",
      "twenty-two", ["twelve", "two hundred and two", "twenty-twenty"],
      "22 is 2 tens and 2 ones, so it reads twenty-two. Twelve is 12, which is only one "
      "ten and two ones.")

    A("G1-BANK-014", T50, "Before and after", "easy",
      "Maya is thinking of the number that comes straight after 39. Which number is it?",
      "40", ["38", "41", "49"],
      "One more than 39 makes the nine ones into ten ones, which is one more ten: "
      "3 tens and 10 ones = 4 tens = 40. 38 comes before and 41 skips 40.")

    A("G1-BANK-015", T50, "Before and after", "easy",
      "Which number sits exactly between 20 and 22 in the counting order?",
      "21", ["23", "19", "11"],
      "Counting on from 20 gives 21 and then 22, so 21 is the number between them.")

    A("G1-BANK-016", T50, "Before and after", "medium",
      "Three numbers follow each other and the middle one is 30. What is the largest of the three?",
      "31", ["29", "32", "40"],
      "Numbers that follow each other go up by one, so the three are 29, 30 and 31. The "
      "largest is 31, only one more than the middle number.")

    A("G1-BANK-017", T50, "Before and after", "medium",
      "A number is 1 more than 35. What number is 10 more than that number?",
      "46", ["36", "45", "55"],
      "The first number is 36, because 35 + 1 = 36. Ten more than 36 adds one to the tens "
      "digit: 36 + 10 = 46, and the ones digit stays 6.")

    A("G1-BANK-018", T50, "Comparing numbers", "easy",
      "Which statement about 38 and 42 is true?",
      "42 is greater than 38", ["38 is greater than 42", "They are equal",
                                "38 is ten more than 42"],
      "Compare the tens first: 42 has 4 tens and 38 has only 3. Four tens is more than "
      "three tens, so 42 is greater; the ones digits do not need checking.")

    A("G1-BANK-019", T50, "Comparing numbers", "medium",
      "Which of these numbers is closest to 30?",
      "29", ["25", "36", "20"],
      "29 is 1 away from 30, 25 is 5 away, 36 is 6 away and 20 is 10 away. The smallest "
      "gap is 1, so 29 is closest.")

    A("G1-BANK-020", T50, "Comparing numbers", "medium",
      "Which list is in order from smallest to largest?",
      "18, 41, 44", ["41, 44, 18", "44, 41, 18", "18, 44, 41"],
      "18 has one ten while 41 and 44 have four, so 18 is smallest. Between 41 and 44 the "
      "ones decide: 1 is less than 4. The order is 18, 41, 44.")

    A("G1-BANK-021", T50, "Comparing numbers", "hard",
      "I am a two-digit number greater than 30 and smaller than 34, and my ones digit is even. Which number am I?",
      "32", ["31", "33", "30"],
      "The numbers strictly between 30 and 34 are 31, 32 and 33. Of those only 32 ends in "
      "an even digit, because 1 and 3 are odd.")

    A("G1-BANK-022", T50, "Odd and even", "easy",
      "The counters are paired up and one is left without a partner. Is the number of counters odd or even?",
      "Odd", ["Even", "It is zero", "It cannot be decided"],
      "There are 3 + 3 + 3 = 9 counters. Pairing them leaves one over, and any number "
      "that leaves one over when paired is odd.", F.dots([3, 3, 3]))

    A("G1-BANK-023", T50, "Odd and even", "medium",
      "Which of these is an even number?",
      "34", ["27", "41", "19"],
      "An even number ends in 0, 2, 4, 6 or 8. 34 ends in 4, so it is even. The others "
      "end in 7, 1 and 9, which are odd digits.")

    A("G1-BANK-024", T50, "Odd and even", "medium",
      "Counting in twos from 10: 10, 12, 14, ... Will you ever say 17?",
      "No, because every number you say is even", ["Yes, straight after 16", "Yes, after 18",
                                                   "No, because counting in twos stops at 14"],
      "Adding 2 to an even number always gives another even number, so every number in "
      "this sequence is even. 17 is odd, so it is never said: you go 16, then 18.")

    A("G1-BANK-025", T50, "Number line", "easy",
      "A marker on the number line sits on 24 and moves 3 places to the right. Which number does it reach?",
      "27", ["21", "26", "34"],
      "Moving right means counting on. Three places from 24: 25, 26, 27. Moving left "
      "would have reached 21.")

    A("G1-BANK-026", T50, "Number line", "medium",
      "The number line jumps from 30 to 45 in equal jumps of five. How many jumps are there?",
      "3", ["15", "4", "2"],
      "Each jump adds 5: 30 to 35, 35 to 40, 40 to 45. That is three jumps, because "
      "30 + 5 + 5 + 5 = 45.")

    A("G1-BANK-027", T50, "Equal groups", "medium",
      "12 counters are shared equally between 3 children. How many does each child get?",
      "4", ["3", "6", "9"],
      "Share them out: each child gets 4, because 4 + 4 + 4 = 12. Three children with 4 "
      "each uses up all 12 counters.")

    A("G1-BANK-028", T50, "Equal groups", "medium",
      "There are 4 bags and each bag holds 5 marbles. How many marbles are there in all?",
      "20", ["9", "16", "25"],
      "Four groups of 5: 5, 10, 15, 20. So there are 20 marbles. Adding 4 and 5 would "
      "give 9, which is not how equal groups work.")

    A("G1-BANK-029", T50, "Equal groups", "hard",
      "A teacher has 18 pencils and gives every child 2. How many children get pencils?",
      "9", ["8", "16", "20"],
      "Count how many twos are in 18: 2, 4, 6, 8, 10, 12, 14, 16, 18. That is nine "
      "children, because 9 × 2 = 18.")

    A("G1-BANK-030", T50, "Ten more, ten less", "easy",
      "What is 10 less than 47?",
      "37", ["46", "57", "36"],
      "Taking away ten changes only the tens digit: 4 tens become 3 tens, so 47 becomes "
      "37. The ones digit stays 7.")

    A("G1-BANK-031", T50, "Ten more, ten less", "medium",
      "Which of these is 10 more than 26?",
      "36", ["27", "16", "46"],
      "Adding ten puts one more in the tens place: 2 tens become 3 tens, giving 36. "
      "27 would be only 1 more.")

    A("G1-BANK-032", T50, "Ten more, ten less", "medium",
      "A number becomes 40 after ten is taken away. What was the number?",
      "50", ["30", "41", "4"],
      "Undo the taking away by adding the ten back: 40 + 10 = 50. Check: 50 - 10 = 40.")

    A("G1-BANK-033", T50, "Tens and ones", "hard",
      "I have 4 tens and some ones. My number is greater than 44, my ones digit is even, and it is less than 47. What number am I?",
      "46", ["45", "47", "48"],
      "With 4 tens the numbers run 40, 41, 42, 43, 44, 45, 46, 47. Larger than 44 and "
      "smaller than 47 leaves 45 and 46. Of those only 46 ends in an even digit.")

    A("G1-BANK-034", T50, "Counting", "medium",
      "A bag has 4 tens of beads and 3 loose beads. Two loose beads are added. How many beads are there?",
      "45", ["43", "63", "47"],
      "4 tens of beads is 40, and 3 loose beads makes 43. Adding 2 more loose beads: "
      "40 + 5 = 45.")
