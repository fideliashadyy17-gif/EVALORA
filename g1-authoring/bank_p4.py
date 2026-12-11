"""Bank part 4 — Shapes and Patterns (24) and Numbers up to 100 (20)."""
from bank2 import Q, F, TSH, T100


def add(out):
    A = lambda *a, **k: Q(out, *a, **k)

    A("G1-BANK-133", TSH, "Naming shapes", "easy",
      "A shape has three straight sides and three corners. What is it called?",
      "A triangle", ["A square", "A circle", "A rectangle"],
      "Three straight sides and three corners is a triangle. A square and a rectangle have "
      "four sides, and a circle has no straight sides at all.")

    A("G1-BANK-134", TSH, "Naming shapes", "easy",
      "Which shape has no corners?",
      "A circle", ["A triangle", "A square", "A rectangle"],
      "A circle is one smooth curve all the way round, so it has no corners. The triangle, "
      "square and rectangle all have corners where their straight sides meet.")

    A("G1-BANK-135", TSH, "Sides and corners", "medium",
      "How many corners does a square have?",
      "4", ["3", "5", "0"],
      "A square has four straight sides meeting at four points, so it has four corners. "
      "Each corner of a square is a square corner.")

    A("G1-BANK-136", TSH, "Sides and corners", "medium",
      "A rectangle and a square both have four sides. What makes a square different?",
      "All four sides of a square are equal", ["A square has more corners",
                                               "A square has curved sides",
                                               "A square has three sides"],
      "Both have four straight sides and four square corners. The difference is the "
      "lengths: in a square all four sides are the same length, while a rectangle can "
      "have two long and two short sides.")

    A("G1-BANK-137", TSH, "Straight and curved", "easy",
      "Which of these is made only of straight lines?",
      "A triangle", ["A circle", "A ball", "A plate rim"],
      "A triangle is drawn with three straight sides. A circle is a single curve, and a "
      "ball and a plate rim are round.")

    A("G1-BANK-138", TSH, "Shapes around us", "medium",
      "A door is most like which shape?",
      "A rectangle", ["A circle", "A triangle", "A ball"],
      "A door has four straight sides with square corners and two long sides — that is a "
      "rectangle. Doors are not round and do not come to a point.")

    A("G1-BANK-139", TSH, "Shapes around us", "medium",
      "Which everyday object is most like a circle?",
      "A coin", ["A book", "A door", "A brick"],
      "A coin is round with no corners, like a circle. A book, a door and a brick are all "
      "rectangles with straight sides and corners.")

    A("G1-BANK-140", TSH, "Shape patterns", "easy",
      "The pattern is circle, square, circle, square, circle, ... What comes next?",
      "A square", ["A circle", "A triangle", "Nothing"],
      "The two shapes take turns: circle, square, circle, square. After a circle comes a "
      "square, because the pattern repeats every two shapes.")

    A("G1-BANK-141", TSH, "Shape patterns", "medium",
      "The pattern is triangle, triangle, circle, triangle, triangle, circle, ... What "
      "comes after the third triangle?",
      "A circle", ["A triangle", "A square", "Nothing"],
      "The pattern repeats in blocks of three: two triangles and then a circle. So after a "
      "triangle that follows another triangle, the next shape is a circle.")

    A("G1-BANK-142", TSH, "Shape patterns", "medium",
      "A pattern is made of 2 red, 1 blue, 2 red, 1 blue... How many red counters are in "
      "the first 9 counters?",
      "6", ["5", "3", "9"],
      "The block is 3 counters: red, red, blue. In 9 counters there are three blocks, and "
      "each block has 2 reds: 3 × 2 = 6.")

    A("G1-BANK-143", TSH, "Size order", "medium",
      "Three squares are drawn: one small, one middle-sized and one big. Which comes in the "
      "middle when they are put in order from smallest to largest?",
      "The middle-sized square", ["The small square", "The big square", "They cannot be ordered"],
      "Ordering from smallest to largest gives small, middle-sized, big, so the one in the "
      "middle is the middle-sized square.")

    A("G1-BANK-144", TSH, "Position and turn", "medium",
      "A square is turned round so that a corner points upward. Has the shape changed?",
      "No, only the way it is turned", ["Yes, it is now a triangle",
                                        "Yes, it has become bigger",
                                        "Yes, it has more sides"],
      "Turning a shape changes only its direction, not its size or its number of sides. "
      "It is still a square; only its position has changed.")

    A("G1-BANK-145", TSH, "Position and turn", "hard",
      "A triangle is turned half way round. How many sides does it have now?",
      "3", ["6", "4", "1"],
      "A turn never changes the number of sides. The triangle still has 3 straight sides; "
      "only the way it points is different.")

    A("G1-BANK-146", TSH, "Making shapes", "hard",
      "Two identical squares are placed side by side, touching along one whole side. What "
      "shape do they make together?",
      "A rectangle", ["A square", "A triangle", "A circle"],
      "Joined along one side the outline is twice as wide as it is tall, with four square "
      "corners. That outline is a rectangle, not a square, because the sides are not all "
      "the same length.")

    A("G1-BANK-147", TSH, "Making shapes", "hard",
      "One square is cut along a line from corner to corner. What two shapes are made?",
      "Two triangles", ["Two squares", "Two circles", "Two rectangles"],
      "Cutting corner to corner splits the four sides into two groups of two, and each "
      "piece has three straight sides. So each piece is a triangle.")

    A("G1-BANK-148", TSH, "Colour and pattern", "easy",
      "Counters lie in the pattern blue, blue, blue, red, blue, blue, blue, red. Which "
      "colour comes after the second red counter?",
      "Blue", ["Red", "Green", "Nothing"],
      "The block is three blues and then a red, repeating. After a red the pattern starts "
      "again with blue.")

    A("G1-BANK-149", TSH, "Counting shapes", "hard",
      "How many squares can you see in a big square that has been divided into four small "
      "equal squares?",
      "5", ["4", "6", "1"],
      "There are the four small squares, plus the one big square that they make together. "
      "Counting both sizes gives 5.")

    A("G1-BANK-150", TSH, "Sides and corners", "medium",
      "Sorting shapes by their number of sides, which does not belong with the others: "
      "square, rectangle, triangle?",
      "The triangle", ["The square", "The rectangle", "They all belong together"],
      "A square and a rectangle both have 4 straight sides, so the triangle, with only 3 "
      "sides, is the odd one out.")

    A("G1-BANK-151", TSH, "Shape patterns", "hard",
      "A pattern grows like this: 1 triangle, then 2 triangles, then 3 triangles. How many "
      "triangles are in the next figure?",
      "4", ["3", "5", "6"],
      "Each figure has one more triangle than the one before. After 3 comes 3 + 1 = 4.")

    A("G1-BANK-152", TSH, "Symmetry", "medium",
      "A square is folded exactly in half along a line through the middle of two opposite "
      "sides. What shape is the fold?",
      "A rectangle", ["A circle", "A triangle", "A square"],
      "Folding the square in half brings two opposite sides together, so the folded shape "
      "is half as wide as the square and still has four square corners: a rectangle.")

    A("G1-BANK-153", TSH, "Shapes around us", "easy",
      "Which of these has a curved surface all the way round, like a ball?",
      "A sphere", ["A cube", "A box", "A book"],
      "A sphere is round in every direction, like a ball. A cube, a box and a book all have "
      "flat faces and straight edges.")

    A("G1-BANK-154", TSH, "Naming shapes", "medium",
      "What do we call a shape with four equal straight sides and four square corners?",
      "A square", ["A rectangle", "A triangle", "A circle"],
      "Four equal straight sides plus four square corners is exactly a square. A rectangle "
      "has square corners but does not need equal sides.")

    A("G1-BANK-155", TSH, "Straight and curved", "hard",
      "A shape is drawn with two straight sides and one curved side. Which is it?",
      "A half circle", ["A square", "A triangle", "A rectangle"],
      "A half circle is made by cutting a circle through its middle: the cut is one straight "
      "side and the round edge stays curved. Squares, triangles and rectangles are all "
      "straight-sided.")

    A("G1-BANK-156", TSH, "Shape patterns", "easy",
      "Which shape comes next: big square, small square, big square, small square, ...?",
      "A big square", ["A small square", "A circle", "A triangle"],
      "The sizes take turns: big, small, big, small. After a small square comes a big "
      "square, because the pattern repeats every two shapes.")

    # ── Numbers up to 100 (G1-BANK-157..176) ──────────────────────────
    A("G1-BANK-157", T100, "Counting in tens", "easy",
      "Counting in tens: 60, 70, 80, ... Which number comes next?",
      "90", ["81", "100", "85"],
      "Each number is one more ten, so 80 + 10 = 90. The ones digit stays 0.")

    A("G1-BANK-158", T100, "Counting in tens", "medium",
      "A hundred chart has ten numbers in each row. What is one number below 34?",
      "44", ["35", "33", "24"],
      "Each row holds ten numbers, so moving down one row adds ten: 34 + 10 = 44. Moving "
      "one place right would have added only 1.")

    A("G1-BANK-159", T100, "Tens and ones", "easy",
      "In the number 84, how many tens are there?",
      "8", ["4", "84", "12"],
      "84 is 80 + 4, so it has 8 tens and 4 ones. The 4 counts the ones, not the tens.")

    A("G1-BANK-160", T100, "Tens and ones", "medium",
      "Which number is 7 tens and 6 ones?",
      "76", ["67", "706", "13"],
      "7 tens are worth 70, and 6 ones add 6: 70 + 6 = 76. 67 would be 6 tens and 7 ones.")

    A("G1-BANK-161", T100, "Tens and ones", "hard",
      "Which number is one ten more than 89?",
      "99", ["90", "90 tens", "89"],
      "One ten more adds 1 to the tens digit: 8 tens become 9 tens, and the 9 ones stay, "
      "giving 99. Adding just one would have given 90.")

    A("G1-BANK-162", T100, "Comparing numbers", "medium",
      "Three children each say a number: Ama says seventy-nine, Ben says seventy-one and "
      "Chidi says sixty-nine. Whose number is the greatest?",
      "Ama", ["Ben", "Chidi", "They are all the same"],
      "Two of the numbers have seven tens and one has six, so sixty-nine is the smallest. "
      "Comparing seventy-nine with seventy-one, the ones decide: 9 is more than 1, so "
      "Ama's number is the greatest.")

    A("G1-BANK-163", T100, "Comparing numbers", "medium",
      "Which number lies between 70 and 80?",
      "75", ["65", "85", "70"],
      "Numbers strictly between 70 and 80 start at 71 and end at 79, so 75 lies inside. "
      "65 is below both and 85 above both.")

    A("G1-BANK-164", T100, "Before and after", "easy",
      "What number comes just before 100?",
      "99", ["101", "90", "98"],
      "One fewer than 100 is 99, because 99 + 1 = 100. Ninety would be ten fewer.")

    A("G1-BANK-165", T100, "Before and after", "medium",
      "What is 10 less than 95?",
      "85", ["94", "105", "75"],
      "Taking away ten changes only the tens digit: 9 tens become 8 tens, so 95 - 10 = 85, "
      "and the 5 ones stay.")

    A("G1-BANK-166", T100, "Counting in fives", "medium",
      "Counting in fives: 85, 90, 95, ... Which number comes next?",
      "100", ["96", "95", "90"],
      "Each step adds 5, and 95 + 5 = 100. That completes the count to one hundred.")

    A("G1-BANK-167", T100, "Number names", "medium",
      "Which of these is the number name for 100?",
      "one hundred", ["ten", "one thousand", "ten tens ten"],
      "One hundred is ten tens: 10 × 10 = 100. Ten is only 10, and one thousand is 1000.")

    A("G1-BANK-168", T100, "Tens and ones", "hard",
      "A number has 9 tens and 10 ones. What is the number?",
      "100", ["910", "99", "91"],
      "Ten ones are worth one more ten, so 9 tens and 10 ones make 10 tens, which is 100. "
      "Writing the digits side by side would wrongly give 910.")

    A("G1-BANK-169", T100, "Comparing numbers", "hard",
      "Which number is greater than 78 but smaller than 82 and has an even ones digit?",
      "80", ["79", "81", "84"],
      "Between 78 and 82 lie 79, 80 and 81. Only 80 ends in an even digit, because 9 and 1 "
      "are odd.")

    A("G1-BANK-170", T100, "Number line", "medium",
      "The number line goes 0, 20, 40, 60 ... What number sits at the next mark?",
      "80", ["70", "61", "100"],
      "Each mark is 20 more than the one before: 60 + 20 = 80. Adding ten would wrongly "
      "give 70.")

    A("G1-BANK-171", T100, "Counting", "medium",
      "How many numbers from 1 to 100 end in 0?",
      "10", ["9", "11", "100"],
      "They are 10, 20, 30, 40, 50, 60, 70, 80, 90 and 100. That is ten numbers, one for "
      "each ten.")

    A("G1-BANK-172", T100, "Tens and ones", "medium",
      "Which number has the same number of tens as 92 but more ones?",
      "98", ["89", "29", "102"],
      "92 has 9 tens. Keeping 9 tens and adding more ones gives 93 up to 99; 98 is 9 tens "
      "and 8 ones, which is more ones than 2.")

    A("G1-BANK-173", T100, "Comparing numbers", "hard",
      "Order these from smallest to largest: 90, 19, 9, 91. Which order is right?",
      "9, 19, 90, 91", ["9, 90, 91, 19", "19, 9, 90, 91", "91, 90, 19, 9"],
      "9 has no tens, 19 has one, and 90 and 91 have nine. Between 90 and 91 the ones "
      "decide: 0 is less than 1. So the order is 9, 19, 90, 91.")

    A("G1-BANK-174", T100, "Counting in tens", "easy",
      "How many tens are there in 100?",
      "10", ["1", "100", "20"],
      "100 is ten tens, because 10 × 10 = 100. It is one hundred, not one ten.")

    A("G1-BANK-175", T100, "Number line", "hard",
      "A jump on the number line starts at 55 and is 30 long, going right. Where does it land?",
      "85", ["25", "75", "95"],
      "Going right means adding the jump: 55 + 30 = 85. That is three tens more, so the "
      "tens digit goes from 5 to 8.")

    A("G1-BANK-176", T100, "Before and after", "medium",
      "Which number is between 40 and 60 and has 5 tens?",
      "52", ["45", "60", "35"],
      "Having 5 tens puts the number between 50 and 59. Of the choices, only 52 has 5 tens "
      "and also lies strictly between 40 and 60.")
