#!/usr/bin/env python3
"""Grade 7 — MYP 2 English papers (original IMC/SMC-style items)."""

from common import item, tape, venn, table, number_line

RATIO = "Ratio, proportion and rate"
SETS = "Sets, Venn diagrams and notation"
ALG = "Integers and algebraic expressions"

G7 = {
"elimination": [
    item(
        r"A library has fiction and non-fiction books in the ratio $3:5$, with 64 books in total. How many fiction books are there?",
        "24", ["20", "32", "40"],
        "The total number of parts is $3+5=8$. One part is $64\div8=8$ books, so fiction is $3\times8=24$ books (and non-fiction $5\times8=40$).",
        "easy", RATIO, 60, verify=3/(3+5)*64,
        figure=tape("Fiction and non-fiction books", [{"label": "64 books", "segments": [
            {"label": "3 parts", "span": 3, "shade": True}, {"label": "5 parts", "span": 5}]}]),
    ),
    item(
        "Seven identical notebooks cost 2 100 F. At the same unit price, what do four notebooks cost?",
        "1 200 F", ["1 000 F", "1 400 F", "1 500 F"],
        "One notebook costs $2100\div7=300$ F. Four notebooks therefore cost $4\times300=1200$ F.",
        "easy", RATIO, 60, verify=2100/7*4,
    ),
    item(
        "In a year group of 36 pupils, 20 join the choir, 14 join the band and 8 join both. How many pupils join neither group?",
        "10", ["8", "12", "14"],
        "The diagram gives $12$ choir-only, $8$ in both and $6$ band-only pupils, so $12+8+6=26$ join at least one group. Hence $36-26=10$ join neither.",
        "easy", SETS, 65, verify=36-(20+14-8),
        figure=venn("Choir and band", "36 pupils", "Choir", "Band", "12", "8", "6", "?"),
    ),
    item(
        r"Let $A=\{3,6,9,12\}$ and $B=\{4,8,12,16\}$. What is $A\cap B$?",
        r"$\{12\}$", [r"$\{4,8\}$", r"$\{3,6,9\}$", r"$\{3,4,6,8,9,12,16\}$"],
        r"The intersection $A\cap B$ contains only the elements in both sets. The only number appearing in $A$ and in $B$ is $12$, so $A\cap B=\{12\}$.",
        "easy", SETS, 60, verify="\\{12\\}",
    ),
    item(
        "A cyclist covers 18 km in 45 minutes at a steady speed. What is the speed in km/h?",
        "24 km/h", ["18 km/h", "20 km/h", "36 km/h"],
        "45 minutes is $\\frac{3}{4}$ of an hour, so the speed is $18\\div\\frac{3}{4}=18\\times\\frac{4}{3}=24$ km/h.",
        "easy", RATIO, 68, verify=18/(45/60),
        figure=table("Distance and time at constant speed", ["Time", "Distance"], [["45 min", "18 km"], ["60 min", "?"]]),
    ),
    item(
        r"Write the ratio $18:24:30$ in its simplest form.",
        r"$3:4:5$", [r"$2:3:4$", r"$3:5:6$", r"$9:12:15$"],
        "The greatest common divisor of $18$, $24$ and $30$ is $6$. Dividing each part by $6$ gives $3:4:5$.",
        "easy", RATIO, 60, verify="3:4:5",
    ),
    item(
        r"Two positive numbers are in the ratio $4:7$ and their difference is 18. What is the larger number?",
        "42", ["24", "36", "48"],
        "Write the numbers as $4k$ and $7k$. Their difference is $3k=18$, so $k=6$ and the larger number is $7\times6=42$.",
        "medium", RATIO, 72, verify=7*(18/(7-4)),
        figure=tape("Two numbers in the ratio 4 : 7", [{"label": "difference = 18", "segments": [
            {"label": "4 parts", "span": 4}, {"label": "extra 18", "span": 3, "shade": True}]}]),
    ),
    item(
        r"In a survey of 40 pupils, $|A|=21$, $|B|=16$ and $|A\cap B|=7$, where $A$ and $B$ are two clubs. How many pupils belong to $A\setminus B$ (club $A$ only)?",
        "14", ["7", "9", "21"],
        "The $21$ pupils in $A$ include the $7$ who are also in $B$. Removing the overlap gives $|A\\setminus B|=21-7=14$ pupils in $A$ only.",
        "medium", SETS, 70, verify=21-7,
        figure=venn("Clubs A and B", "40 pupils", "A", "B", "?", "7", "9", "10"),
    ),
    item(
        "A printer produces 120 pages in 4 minutes. At the same rate, how many pages does it produce in 15 minutes?",
        "450", ["360", "420", "480"],
        "The rate is $120\\div4=30$ pages per minute. In 15 minutes the printer produces $30\\times15=450$ pages.",
        "medium", RATIO, 65, verify=120/4*15,
    ),
    item(
        "A recipe for 4 servings needs 300 g of flour and 2 eggs. How many grams of flour are needed for 10 servings?",
        "750 g", ["600 g", "700 g", "800 g"],
        "One serving needs $300\\div4=75$ g of flour. For 10 servings that is $10\\times75=750$ g; the number of eggs scales in the same ratio ($5$ eggs).",
        "medium", RATIO, 68, verify=300/4*10,
        figure=table("Scaling the recipe", ["Servings", "Flour", "Eggs"], [["4", "300 g", "2"], ["10", "?", "?"]]),
    ),
],

"quarter_final": [
    item(
        "Three shops sell the same pen: shop A sells 5 for 1 250 F, shop B sells 8 for 1 840 F and shop C sells 3 for 780 F. Which shop has the lowest price per pen?",
        "Shop B, 230 F per pen", ["Shop A, 250 F per pen", "Shop C, 260 F per pen", "Shop A and shop B tie"],
        "Compare unit prices: A is $1250\\div5=250$ F, B is $1840\\div8=230$ F and C is $780\\div3=260$ F. The smallest unit price is B at $230$ F.",
        "medium", RATIO, 82, verify=1840/8,
        figure=table("Price comparisons", ["Shop", "Pens", "Total", "Price per pen"], [
            ["A", "5", "1 250 F", "?"], ["B", "8", "1 840 F", "?"], ["C", "3", "780 F", "?"]]),
    ),
    item(
        r"An amount of 280 F is shared in the ratio $3:4:7$. What is the largest share?",
        "140 F", ["60 F", "80 F", "120 F"],
        "There are $3+4+7=14$ parts, each worth $280\\div14=20$ F. The largest share is $7\\times20=140$ F.",
        "medium", RATIO, 75, verify=280*7/14,
    ),
    item(
        "In a club of 48 members, 28 play tennis, 20 swim and 10 do both. How many members take part in at least one of the two activities?",
        "38", ["28", "34", "46"],
        "By inclusion–exclusion, $|T\\cup S|=|T|+|S|-|T\\cap S|=28+20-10=38$. Equivalently, $18+10+10=38$ in the diagram.",
        "medium", SETS, 80, verify=28+20-10,
        figure=venn("Tennis and swimming", "48 members", "Tennis", "Swim", "18", "10", "10", "10"),
    ),
    item(
        "Six taps fill a tank in 20 minutes. How many minutes would eight identical taps take to fill the same tank?",
        "15 minutes", ["12 minutes", "18 minutes", "24 minutes"],
        "The tank needs $6\\times20=120$ tap-minutes of work. With 8 taps the time is $120\\div8=15$ minutes.",
        "medium", RATIO, 80, verify=6*20/8,
        figure=tape("Tap-minutes needed", [{"label": "6 taps × 20 min", "segments": [
            {"label": "120 tap-min", "span": 6, "shade": True}]},
            {"label": "8 taps × ? min", "segments": [{"label": "120 tap-min", "span": 8}]}]),
    ),
    item(
        "A jacket rises in price from 1 200 F to 1 380 F. What is the percentage increase?",
        "15 %", ["12 %", "18 %", "20 %"],
        "The increase is $1380-1200=180$ F. As a fraction of the original price, $180\\div1200=0.15=15\\%$.",
        "medium", RATIO, 78, verify=(1380-1200)/1200*100,
    ),
    item(
        "On a map, 1 cm represents 2.5 km. Two towns are 7.2 cm apart on the map. What is the real distance between them?",
        "18 km", ["15 km", "17.5 km", "20 km"],
        "Multiply the map distance by the scale: $7.2\\times2.5=18$ km.",
        "medium", RATIO, 72, verify=7.2*2.5,
        figure=table("Map scale", ["Map distance", "Real distance"], [["1 cm", "2.5 km"], ["7.2 cm", "?"]]),
    ),
    item(
        r"For two sets $A$ and $B$ inside a universal set of 60 pupils, $|A|=34$, $|B|=27$ and $|A\cup B|=45$. Find $|A\cap B|$.",
        "16", ["11", "17", "19"],
        "Using $|A\\cup B|=|A|+|B|-|A\\cap B|$, we get $|A\\cap B|=34+27-45=16$. The diagram checks this: $18+16+11=45$ and $45+15=60$.",
        "hard", SETS, 88, verify=34+27-45,
        figure=venn("Sets A and B", "60 pupils", "A", "B", "18", "?", "11", "15"),
    ),
    item(
        "A train travels 135 km in 1 hour 30 minutes at a constant speed. How far does it travel in 2 hours 40 minutes?",
        "240 km", ["210 km", "225 km", "270 km"],
        "1 h 30 min is $1.5$ h, so the speed is $135\\div1.5=90$ km/h. In 2 h 40 min ($2\\frac{2}{3}$ h) it covers $90\\times\\frac{8}{3}=240$ km.",
        "hard", RATIO, 90, verify=135/1.5*(2+40/60),
    ),
    item(
        r"Two positive numbers are in the ratio $5:8$ and their difference is 21. What is the sum of the two numbers?",
        "91", ["42", "77", "104"],
        "Let the numbers be $5k$ and $8k$. Then $3k=21$, so $k=7$. Their sum is $5k+8k=13k=13\\times7=91$.",
        "hard", RATIO, 85, verify=(5+8)*(21/(8-5)),
        figure=tape("Numbers in the ratio 5 : 8", [{"label": "difference = 21", "segments": [
            {"label": "5 parts", "span": 5}, {"label": "extra 21", "span": 3, "shade": True}]}]),
    ),
    item(
        "A bottle-filling machine makes 45 bottles in 3 minutes of work, then stops for 2 minutes. It repeats this cycle. How many bottles does it fill in 14 minutes from a fresh start?",
        "150 bottles", ["135 bottles", "180 bottles", "225 bottles"],
        "Working intervals are 0–3, 5–8 and 10–13 min (three full blocks of $45$ bottles) plus 1 minute of the next block, which makes $45\\div3=15$ bottles. Total $=45+45+45+15=150$.",
        "hard", RATIO, 90, verify=45*3+45/3*1,
        figure=table("Production timeline", ["Minutes", "0–3", "3–5", "5–8", "8–10", "10–13", "13–14"], [
            ["Activity", "work", "stop", "work", "stop", "work", "work"],
            ["Bottles", "45", "0", "45", "0", "45", "?"]]),
    ),
],

"semi_final": [
    item(
        r"Evaluate $-4\times(3-8)+(-18)\div3$.",
        "14", ["-14", "26", "-26"],
        "First the bracket: $3-8=-5$. Then $-4\\times(-5)=20$ and $(-18)\\div3=-6$, so $20+(-6)=14$.",
        "hard", ALG, 90, verify=-4*(3-8)+(-18)/3,
    ),
    item(
        "A submarine is at $-45$ m. It rises 18 m, dives 27 m and then rises 11 m. At what depth is it now?",
        "$-43$ m", ["$-27$ m", "$-39$ m", "$-54$ m"],
        "Track the signed changes: $-45+18=-27$, then $-27-27=-54$, then $-54+11=-43$ m.",
        "hard", ALG, 92, verify=-45+18-27+11,
        figure=number_line("Submarine depth changes (metres)", -60, 10,
                           ticks=[{"at": -60, "label": "-60"}, {"at": -45, "label": "-45"},
                                  {"at": -30, "label": "-30"}, {"at": -15, "label": "-15"},
                                  {"at": 0, "label": "0"}], unit="m"),
    ),
    item(
        r"In a class of 42 pupils, 26 belong to club $A$, 19 belong to club $B$ and 7 belong to neither. Find $|A\cap B|$.",
        "10", ["7", "12", "16"],
        "The union has $42-7=35$ pupils. Since $|A\\cup B|=|A|+|B|-|A\\cap B|$, we get $|A\\cap B|=26+19-35=10$.",
        "hard", SETS, 98, verify=26+19-(42-7),
        figure=venn("Clubs A and B", "42 pupils", "A", "B", "?", "?", "?", "7"),
    ),
    item(
        r"Simplify $3(2x-5)-2(x-4)$.",
        r"$4x-7$", [r"$4x-23$", r"$8x-7$", r"$4x+7$"],
        "Expand both brackets: $6x-15-2x+8$. Combine like terms: $(6x-2x)+(-15+8)=4x-7$.",
        "hard", ALG, 90, verify="4x-7",
    ),
    item(
        r"The length and width of a rectangle are in the ratio $5:3$ and its perimeter is 64 cm. What is its area?",
        "240 cm²", ["180 cm²", "216 cm²", "320 cm²"],
        "Let the sides be $5k$ and $3k$. Then $2(5k+3k)=16k=64$, so $k=4$. The sides are 20 cm and 12 cm, giving area $20\\times12=240$ cm².",
        "hard", RATIO, 100, verify=(5*(64/16))*(3*(64/16)),
        figure=tape("Rectangle sides", [{"label": "Length", "segments": [
            {"label": "5 parts", "span": 5, "shade": True}]}, {"label": "Width", "segments": [
            {"label": "3 parts", "span": 3}]}]),
    ),
    item(
        r"Solve the equation $4x+7=3(x-2)+1$.",
        "$-12$", ["$-6$", "6", "12"],
        "Expand the right side: $3x-6+1=3x-5$. Then $4x+7=3x-5$ gives $x=-12$ after subtracting $3x$ and $7$.",
        "hard", ALG, 90, verify=-12,
    ),
    item(
        "A car uses 6 L of petrol per 100 km. It drives 250 km and then a further 150 km at the same rate. How many litres does it use altogether?",
        "24 L", ["18 L", "21 L", "30 L"],
        "The total distance is $250+150=400$ km, which is 4 groups of 100 km. Fuel used $=4\\times6=24$ L.",
        "hard", RATIO, 90, verify=6*(250+150)/100,
        figure=table("Fuel at 6 L per 100 km", ["Distance", "100 km", "250 km", "150 km"], [
            ["Petrol", "6 L", "?", "?"]]),
    ),
    item(
        "A group of 50 pupils is split into sets $P$ and $Q$: 17 are in $P$ only, 8 are in both, 15 are in $Q$ only and the rest are in neither. One pupil is chosen at random. What is $P(P\\cup Q)$?",
        r"$\frac{4}{5}$", [r"$\frac{3}{5}$", r"$\frac{17}{25}$", r"$\frac{9}{10}$"],
        "The union contains $17+8+15=40$ pupils out of 50, so $P(P\\cup Q)=\\frac{40}{50}=\\frac{4}{5}$.",
        "hard", SETS, 95, verify="4/5",
        figure=venn("Sets P and Q", "50 pupils", "P", "Q", "17", "8", "15", "10", shaded="union"),
    ),
    item(
        r"Evaluate $(-2)^4-(-3)^3+(-1)^9$.",
        "42", ["-12", "40", "44"],
        "$(-2)^4=16$, $(-3)^3=-27$ and $(-1)^9=-1$, so $16-(-27)+(-1)=16+27-1=42$.",
        "hard", ALG, 95, verify=(-2)**4-(-3)**3+(-1)**9,
    ),
    item(
        r"Three numbers are in the ratio $2:3:5$ and their sum is 90. What is twice the middle number?",
        "54", ["36", "45", "60"],
        "The $2+3+5=10$ parts give $90\\div10=9$ per part. The middle number is $3\\times9=27$, so twice it is $54$.",
        "hard", RATIO, 92, verify=2*(3*(90/10)),
        figure=table("Three shares", ["Part", "First", "Middle", "Third"], [["Ratio", "2", "3", "5"], ["Value", "?", "?", "?"]]),
    ),
],

"final": [
    item(
        r"Simplify $2(x-3)^2-(x-2)(x+2)$.",
        r"$x^2-12x+22$", [r"$x^2-12x+14$", r"$x^2-6x+22$", r"$3x^2-12x+22$"],
        "$2(x^2-6x+9)-(x^2-4)=2x^2-12x+18-x^2+4=x^2-12x+22$.",
        "competition", ALG, 110, verify="x^2-12x+22",
    ),
    item(
        r"Red and blue counters are in the ratio $3:5$, and blue and green counters in the ratio $2:7$. If there are 51 counters in total, how many are green?",
        "35", ["10", "6", "30"],
        "Make the blue parts match: $3:5$ equals $6:10$ and $2:7$ equals $10:35$, so red:blue:green is $6:10:35$. There are $51$ parts in total and $51$ counters, so each part is 1 counter and green $=35$.",
        "competition", RATIO, 115, verify=35,
        figure=tape("Combined ratio 6 : 10 : 35", [{"label": "51 counters", "segments": [
            {"label": "6 red", "span": 6}, {"label": "10 blue", "span": 10}, {"label": "35 green", "span": 35, "shade": True}]}]),
    ),
    item(
        "At a school of 120 pupils, 65 study French, 55 study Spanish and 40 study both. How many pupils study exactly one of the two languages?",
        "40", ["25", "80", "45"],
        "French only is $65-40=25$ and Spanish only is $55-40=15$, so exactly one language is $25+15=40$ pupils.",
        "competition", SETS, 105, verify=(65-40)+(55-40),
        figure=venn("French and Spanish", "120 pupils", "French", "Spanish", "25", "40", "15", "?"),
    ),
    item(
        "The sum of three consecutive odd integers is $-21$. What is the largest of the three?",
        "$-5$", ["$-11$", "$-9$", "$-3$"],
        "Let them be $n$, $n+2$ and $n+4$. Then $3n+6=-21$, so $3n=-27$ and $n=-9$. The integers are $-9,-7,-5$ and the largest is $-5$.",
        "competition", ALG, 105, verify=-21/3+2,
    ),
    item(
        "On a number line, $P=-14$ and $Q=22$. Point $R$ is the midpoint of $P$ and $Q$, and point $S$ is 9 units to the left of $R$. What is the coordinate of $S$?",
        "$-5$", ["$-13$", "4", "5"],
        "The midpoint is $R=\\frac{-14+22}{2}=4$. Moving 9 units left gives $S=4-9=-5$.",
        "competition", ALG, 100, verify=(-14+22)/2-9,
        figure=number_line("Points P, Q, R and S", -20, 30,
                           ticks=[{"at": -20, "label": "-20"}, {"at": -10, "label": "-10"},
                                  {"at": 0, "label": "0"}, {"at": 10, "label": "10"},
                                  {"at": 20, "label": "20"}, {"at": 30, "label": "30"}]),
    ),
    item(
        "Cyclist A rides 42 km in 1 h 45 min; cyclist B rides 35 km in 1 h 24 min. Who has the greater average speed and by how much?",
        "Cyclist B by 1 km/h", ["Cyclist A by 1 km/h", "Cyclist A by 3 km/h", "Cyclist B by 3 km/h"],
        "A's speed is $42\\div1.75=24$ km/h. B's speed is $35\\div1.4=25$ km/h. So B is faster by $25-24=1$ km/h.",
        "competition", RATIO, 115, verify="Cyclist B by 1 km/h",
        figure=table("Cyclists' times and distances", ["Cyclist", "Distance", "Time", "Speed"], [
            ["A", "42 km", "1 h 45 min", "?"], ["B", "35 km", "1 h 24 min", "?"]]),
    ),
    item(
        r"Solve $\frac{3x-1}{2}-\frac{x-2}{3}=6$.",
        "$5$", ["$3$", "$4$", "$7$"],
        "Multiply by 6: $3(3x-1)-2(x-2)=36$, so $9x-3-2x+4=36$ and $7x+1=36$. Hence $7x=35$ and $x=5$.",
        "competition", ALG, 110, verify=5,
    ),
    item(
        r"For sets $A$ and $B$ with $|\xi|=70$, $|A|=38$, $|B|=31$ and $|A\cap B|=14$, find $|A'\cap B|$.",
        "17", ["14", "24", "31"],
        r"$A'\cap B$ is the part of $B$ outside $A$: $|B|-|A\cap B|=31-14=17$ pupils.",
        "competition", SETS, 110, verify=31-14,
        figure=venn("Sets A and B", "70 pupils", "A", "B", "?", "14", "?", "?"),
    ),
    item(
        "A grocer mixes coffee worth 1 800 F/kg with coffee worth 3 000 F/kg in the ratio $2:3$. What is the value of 1 kg of the mixture?",
        "2 520 F", ["2 400 F", "2 280 F", "2 700 F"],
        "Two kg of the first and three kg of the second cost $2\\times1800+3\\times3000=3600+9000=12\\,600$ F for 5 kg, so 1 kg is worth $12\\,600\\div5=2520$ F.",
        "competition", RATIO, 120, verify=(2*1800+3*3000)/5,
        figure=tape("Coffee blend (2 : 3)", [{"label": "5 kg total", "segments": [
            {"label": "2 kg at 1 800 F", "span": 2}, {"label": "3 kg at 3 000 F", "span": 3, "shade": True}]}]),
    ),
    item(
        r"Evaluate $-2^3+(-2)^4-(-3)^2$.",
        "$-1$", ["$-25$", "$1$", "$17$"],
        "Note that $-2^3=-(2^3)=-8$, while $(-2)^4=16$ and $(-3)^2=9$. Thus $-8+16-9=-1$.",
        "competition", ALG, 105, verify=-(2**3)+(-2)**4-(-3)**2,
    ),
],

"tie_breaker": [
    item(
        "Of 60 pupils, 35 join the maths club, 28 join the coding club and 12 join both. How many pupils join exactly one club?",
        "39", ["27", "51", "23"],
        "Maths only is $35-12=23$ and coding only is $28-12=16$, so exactly one club has $23+16=39$ pupils. The 12 in both and the 9 in neither account for the remaining 21 of the 60 pupils.",
        "competition", SETS, 105, verify=(35-12)+(28-12),
        figure=venn("Maths club and coding club", "60 pupils", "Maths", "Coding", "23", "12", "16", "?"),
    ),
    item(
        r"Two numbers are in the ratio $5:3$ and their sum is 64. If 12 is transferred from the larger number to the smaller, what is the new ratio smaller : larger?",
        r"$13:7$", [r"$7:13$", r"$5:8$", r"$3:2$"],
        "The numbers are $40$ and $24$ (5 and 3 parts of $64\div8=8$). After the transfer they are $52$ and $28$; dividing by 4 gives $13:7$ for smaller : larger.",
        "competition", RATIO, 115, verify="13:7",
        figure=tape("Before and after the transfer", [
            {"label": "Before (64)", "segments": [{"label": "40", "span": 5, "shade": True}, {"label": "24", "span": 3}]},
            {"label": "After (64)", "segments": [{"label": "52", "span": 13}, {"label": "28", "span": 7, "shade": True}]}]),
    ),
    item(
        "A bus travels 60 km in 50 minutes, stops for 10 minutes, then travels 45 km in 45 minutes. What is its average speed in km/h for the whole journey including the stop?",
        "60 km/h", ["54 km/h", "66 km/h", "70 km/h"],
        "Total distance is $60+45=105$ km and total time is $50+10+45=105$ minutes $=1.75$ h. Average speed $=105\div1.75=60$ km/h.",
        "competition", RATIO, 115, verify=105/(105/60),
        figure=table("Journey sections", ["Section", "Distance", "Time"], [
            ["1", "60 km", "50 min"], ["Stop", "0 km", "10 min"], ["2", "45 km", "45 min"]]),
    ),
    item(
        r"If $a=-3$ and $b=2$, what is the value of $2a^2-3ab-b^2$?",
        "32", ["20", "28", "44"],
        "Substitute the values: $2(-3)^2-3(-3)(2)-(2)^2=2\times9+18-4=18+18-4=32$. Mind the signs: $(-3)^2=9$ and $-3ab=-3\times(-6)=+18$.",
        "competition", ALG, 105, verify=2*(-3)**2-3*(-3)*2-2**2,
    ),
    item(
        r"In a group of 50 pupils, $|A|=32$, $|B|=25$ and $|A\cup B|=48$. What is the probability that a randomly chosen pupil belongs to $A\cap B$?",
        r"$\frac{9}{50}$", [r"$\frac{9}{25}$", r"$\frac{1}{2}$", r"$\frac{23}{50}$"],
        "By inclusion–exclusion, $|A\cap B|=|A|+|B|-|A\cup B|=32+25-48=9$. Hence the probability is $\frac{9}{50}$.",
        "competition", SETS, 120, verify="9/50",
        figure=venn("Sets A and B", "50 pupils", "A", "B", "23", "?", "16", "2"),
    )
],
}
