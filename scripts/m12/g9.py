#!/usr/bin/env python3
"""Grade 9 — MYP 4 English papers (statistics early/tie-break; surds & indices late)."""

from common import item, table, stem_leaf, histogram, box_plot, cumulative, number_line, term_graph

STATS = "Statistics and data interpretation"
SURDS = "Surds and laws of indices"

G9 = {
"elimination": [
    item(
        "Find the mean of the data set $6,8,8,10,12,16$.",
        "10", ["9", "11", "12"],
        "The sum is $6+8+8+10+12+16=60$ and there are 6 values, so the mean is $60\\div6=10$.",
        "easy", STATS, 60, verify=60/6,
        figure=table("Six data values", ["Value", "6", "8", "10", "12", "16"],
                     [["Frequency", "1", "2", "1", "1", "1"]]),
    ),
    item(
        "A stem-and-leaf diagram shows the ages of 9 pupils (key: $2\\mid3$ means 23 years). Stems $1,2,3$ have leaves $2\\,5\\,8$, $0\\,3\\,3\\,7$ and $1\\,4$ respectively. What is the median age?",
        "23", ["20", "27", "31"],
        "In order the ages are $12,15,18,20,23,23,27,31,34$. With 9 values the median is the 5th, which is 23.",
        "easy", STATS, 68, verify=23,
        figure=stem_leaf("Ages of 9 pupils", [
            {"stem": "1", "leaves": ["2", "5", "8"]},
            {"stem": "2", "leaves": ["0", "3", "3", "7"]},
            {"stem": "3", "leaves": ["1", "4"]}], key="2 | 3 means 23 years"),
    ),
    item(
        "The histogram shows the times (in minutes) of 40 runners: 0–10 has 6 runners, 10–20 has 14, 20–30 has 12 and 30–40 has 8. How many runners took at least 20 minutes?",
        "20", ["12", "14", "26"],
        "At least 20 minutes means the intervals 20–30 and 30–40: $12+8=20$ runners (and $6+14+12+8=40$ in total).",
        "easy", STATS, 65, verify=12+8,
        figure=histogram("Finishing times of 40 runners",
                         [(0, 10, 6), (10, 20, 14), (20, 30, 12), (30, 40, 8)],
                         0, 40, 16, x_label="Time (min)"),
    ),
    item(
        "The mean of 5 numbers is 18. When a sixth number is added, the mean of all 6 numbers becomes 20. What is the sixth number?",
        "30", ["24", "26", "36"],
        "The first five sum to $5\\times18=90$ and all six sum to $6\\times20=120$. The new number is $120-90=30$.",
        "easy", STATS, 70, verify=6*20-5*18,
    ),
    item(
        "A box plot summarises exam marks with minimum 4, $Q_1=11$, median 16, $Q_3=22$ and maximum 35. What is the interquartile range?",
        "11", ["8", "13", "31"],
        "The interquartile range is $Q_3-Q_1=22-11=11$ marks. The range would be $35-4=31$, a different measure.",
        "medium", STATS, 68, verify=22-11,
        figure=box_plot("Exam marks summary", {"min": 4, "q1": 11, "median": 16, "q3": 22, "max": 35},
                        x_min=0, x_max=40, x_label="Mark"),
    ),
    item(
        "In a survey, scores from 1 to 5 have frequencies 3, 7, 10, 6 and 4 respectively. What is the modal score?",
        "3", ["2", "5", "6"],
        "The highest frequency in the table is 10, and it belongs to score 3. So the mode is 3; the frequency 6 for score 4 is smaller and is therefore not the mode.",
        "medium", STATS, 60, verify=3,
        figure=table("Score frequencies", ["Score", "1", "2", "3", "4", "5"],
                     [["Frequency", "3", "7", "10", "6", "4"]]),
    ),
    item(
        "Find the range of the data set $14,9,21,17,12,25$.",
        "16", ["11", "13", "21"],
        "The smallest value is 9 and the largest is 25, so the range is $25-9=16$.",
        "easy", STATS, 60, verify=25-9,
    ),
    item(
        "A cumulative frequency curve for 40 observations passes through $(10,4)$, $(20,13)$, $(30,25)$, $(40,36)$ and $(50,40)$. How many observations are greater than 30?",
        "15", ["12", "25", "36"],
        "By reading the curve at 30, 25 observations are at most 30. Therefore $40-25=15$ observations are greater than 30.",
        "medium", STATS, 75, verify=40-25,
        figure=cumulative("Cumulative frequency of 40 observations",
                          [(10, 4), (20, 13), (30, 25), (40, 36), (50, 40)],
                          0, 50, 40),
    ),
    item(
        "A class has 12 girls with mean score 15 and 18 boys with mean score 20. What is the mean score of the whole class?",
        "18", ["17", "17.5", "19"],
        "Total marks $=12\\times15+18\\times20=180+360=540$ for $12+18=30$ pupils, giving mean $540\\div30=18$.",
        "medium", STATS, 78, verify=(12*15+18*20)/30,
        figure=table("Two groups", ["Group", "Pupils", "Mean", "Total marks"], [
            ["Girls", "12", "15", "?"], ["Boys", "18", "20", "?"]]),
    ),
    item(
        "The data set $5,7,7,8,9,10,60$ contains an extreme value. Which statistic is most affected if the 60 is removed?",
        "The range", ["The mode", "The median", "The mean"],
        "Removing 60 changes the range from $60-5=55$ to $10-5=5$, a drop of 50. The mean falls by about 7.5 and the median from 8 to 7.5, so the range changes most.",
        "medium", STATS, 75, verify="The range",
    ),
],

"quarter_final": [
    item(
        "Back-to-back stem-and-leaf diagrams compare completion times (key: $2\\mid3=23$ s). Class A has leaves $8\\,5$ at stem 1, $4\\,1$ at stem 2 and $2$ at stem 3. Class B has leaves $2\\,6\\,9$ at stem 1, $0\\,3\\,8$ at stem 2 and $1\\,5$ at stem 3. What is the median time for Class B?",
        "21.5 s", ["20 s", "23 s", "28 s"],
        "Class B's times in order are $12,16,19,20,23,28,31,35$. The median of 8 values is the mean of the 4th and 5th: $(20+23)\\div2=21.5$ s.",
        "medium", STATS, 85, verify=(20+23)/2,
        figure=stem_leaf("Completion times (seconds)", [
            {"stem": "1", "left": ["8", "5"], "leaves": ["2", "6", "9"]},
            {"stem": "2", "left": ["4", "1"], "leaves": ["0", "3", "8"]},
            {"stem": "3", "left": ["2"], "leaves": ["1", "5"]}],
            key="2 | 3 = 23 s", left_title="Class A", right_title="Class B"),
    ),
    item(
        "Two box plots on the same axis have summaries A: $10,14,18,22,30$ and B: $8,16,20,24,28$ (min, $Q_1$, median, $Q_3$, max). How do their interquartile ranges compare?",
        "They are equal, both 8", ["A is larger by 2", "B is larger by 2", "A is larger by 4"],
        "For A, $IQR=22-14=8$; for B, $IQR=24-16=8$. The two interquartile ranges are equal even though their medians differ.",
        "medium", STATS, 85, verify="They are equal, both 8",
        figure=box_plot("Comparing two distributions", plots=[
            {"label": "A", "min": 10, "q1": 14, "median": 18, "q3": 22, "max": 30},
            {"label": "B", "min": 8, "q1": 16, "median": 20, "q3": 24, "max": 28}],
            x_min=0, x_max=35, x_label="Value"),
    ),
    item(
        "A histogram of 40 response times has equal intervals 0–10, 10–20, 20–30 and 30–40 minutes with frequencies 8, 12, 15 and 5. What percentage of responses lie between 10 and 30 minutes?",
        "67.5 %", ["27 %", "62.5 %", "75 %"],
        "Between 10 and 30 minutes there are $12+15=27$ responses out of 40, so the percentage is $\\frac{27}{40}\\times100=67.5\\%$.",
        "medium", STATS, 88, verify=(12+15)/40*100,
        figure=histogram("Response times of 40 pupils",
                         [(0, 10, 8), (10, 20, 12), (20, 30, 15), (30, 40, 5)],
                         0, 40, 18, x_label="Time (min)"),
    ),
    item(
        "A two-way table surveys 50 students: 28 play a sport and 30 play an instrument, with 15 doing both. How many students do neither activity?",
        "7", ["5", "12", "15"],
        "By inclusion–exclusion, $28+30-15=43$ do at least one activity, so $50-43=7$ do neither.",
        "medium", STATS, 85, verify=50-(28+30-15),
        figure=table("Activities (50 students)", ["", "Instrument", "No instrument"], [
            ["Sport", "15", "?"], ["No sport", "?", "?"]]),
    ),
    item(
        "A group of 10 pupils has mean 12 and another group of 15 pupils has mean 20. What is the mean of all 25 pupils?",
        "16.8", ["16", "17.5", "18"],
        "The combined total is $10\\times12+15\\times20=120+300=420$, so the mean is $420\\div25=16.8$.",
        "medium", STATS, 80, verify=(10*12+15*20)/25,
    ),
    item(
        "A cumulative frequency curve joins the points $(0,0)$, $(20,8)$, $(40,24)$, $(60,38)$ and $(80,40)$ for 40 measurements. Estimate the median by linear interpolation on the curve.",
        "35", ["30", "40", "32"],
        "The median is the 20th value. Between $(20,8)$ and $(40,24)$ the gradient is $16/20$, so $x=20+(20-8)\\times\\frac{20}{16}=20+15=35$.",
        "hard", STATS, 95, verify=20+(20-8)*20/(24-8),
        figure=cumulative("Cumulative frequency of 40 measurements",
                          [(0, 0), (20, 8), (40, 24), (60, 38), (80, 40)],
                          0, 80, 40),
    ),
    item(
        "Two tests both have mean 50. Test A has standard deviation 3 and test B has standard deviation 12. Which test has more spread-out marks, and why?",
        "Test B, because its standard deviation is larger",
        ["Test A, because its standard deviation is smaller", "Both have the same spread because the means are equal", "The standard deviation cannot describe spread"],
        "Standard deviation measures the average distance of the marks from the mean. Since $12>3$, test B has the larger standard deviation and therefore the more spread-out marks around the mean of 50.",
        "medium", STATS, 78, verify="Test B, because its standard deviation is larger",
    ),
    item(
        "For a box plot with $Q_1=25$, $Q_3=42$ and maximum 60, what is the upper fence used to test for outliers by the $1.5\\times IQR$ rule?",
        "67.5", ["55.5", "60", "75"],
        "The interquartile range is $42-25=17$, so the upper fence is $Q_3+1.5\\times IQR=42+25.5=67.5$. Since $60<67.5$, the maximum is not an outlier.",
        "hard", STATS, 90, verify=42+1.5*(42-25),
        figure=box_plot("Box plot with outlier fence", {"min": 12, "q1": 25, "median": 30, "q3": 42, "max": 60},
                        x_min=0, x_max=75, x_label="Value"),
    ),
    item(
        "A student surveys 200 members of the robotics club to find the school's favourite subject; 140 of them choose Mathematics. What is the main statistical flaw?",
        "The sample is not representative of the whole school",
        ["The sample size is too small to compute a percentage", "The survey must always have exactly 100 participants", "A percentage cannot be found from a club survey"],
        "Members of a robotics club are likely to prefer Mathematics more than the wider school, so the sample is biased and the result cannot be generalised to all students.",
        "medium", STATS, 80, verify="The sample is not representative of the whole school",
        figure=table("Survey breakdown", ["Group surveyed", "Total", "Chose Mathematics"], [
            ["Robotics club", "200", "140"], ["Whole school", "?", "?"]]),
    ),
    item(
        "Eight ordered data values are $22,25,27,31,33,38,40,44$. Using the lower and upper halves, what is the interquartile range?",
        "13", ["11", "15", "22"],
        "The lower half $22,25,27,31$ has median $Q_1=(25+27)\\div2=26$; the upper half $33,38,40,44$ has median $Q_3=(38+40)\\div2=39$. Hence $IQR=39-26=13$.",
        "hard", STATS, 90, verify=(38+40)/2-(25+27)/2,
        figure=stem_leaf("Ordered data", [
            {"stem": "2", "leaves": ["2", "5", "7"]},
            {"stem": "3", "leaves": ["1", "3", "8"]},
            {"stem": "4", "leaves": ["0", "4"]}], key="2 | 2 means 22"),
    ),
],

"semi_final": [
    item(
        r"Write $\sqrt{72}$ in the form $a\sqrt{b}$ where $b$ is square-free.",
        r"$6\sqrt{2}$", [r"$8\sqrt{2}$", r"$6\sqrt{3}$", r"$12\sqrt{2}$"],
        "$72=36\\times2$, and $\\sqrt{36}=6$, so $\\sqrt{72}=\\sqrt{36}\\times\\sqrt{2}=6\\sqrt{2}$.",
        "hard", SURDS, 88, verify="6\\sqrt{2}",
    ),
    item(
        r"Simplify $\frac{2^7\times2^3}{2^5}$.",
        "$32$", ["$16$", "$64$", "$128$"],
        "Using the index laws, $2^{7+3-5}=2^5=32$.",
        "hard", SURDS, 85, verify=2**(7+3-5),
        figure=table("Powers of 2", ["Power", "$2^3$", "$2^5$", "$2^7$", "$2^{10}$"], [
            ["Value", "8", "32", "128", "1 024"]]),
    ),
    item(
        "The five values $4,6,8,10,12$ have mean 8. What is their population variance?",
        "8", ["4", "6", "16"],
        "The squared deviations from 8 are $16,4,0,4,16$, summing to 40. Dividing by 5 gives variance $\\frac{40}{5}=8$ (and standard deviation $\\sqrt8=2\\sqrt2$).",
        "hard", STATS, 95, verify=(16+4+0+4+16)/5,
        figure=table("Deviations from the mean 8", ["Value", "4", "6", "8", "10", "12"], [
            ["Deviation", "-4", "-2", "0", "2", "4"],
            ["Squared", "16", "4", "0", "4", "16"]]),
    ),
    item(
        r"Rationalise the denominator of $\frac{5}{\sqrt{3}}$.",
        r"$\frac{5\sqrt{3}}{3}$", [r"$\frac{\sqrt{15}}{3}$", r"$\frac{5\sqrt{3}}{9}$", r"$\frac{3\sqrt{5}}{5}$"],
        "Multiply numerator and denominator by $\\sqrt3$: $\\frac{5\\sqrt3}{\\sqrt3\\times\\sqrt3}=\\frac{5\\sqrt3}{3}$.",
        "hard", SURDS, 92, verify="\\frac{5\\sqrt{3}}{3}",
    ),
    item(
        r"Between which two consecutive integers does $\sqrt{55}$ lie?",
        "7 and 8", ["6 and 7", "8 and 9", "5 and 6"],
        "Since $7^2=49<55<64=8^2$, we have $7<\\sqrt{55}<8$.",
        "hard", SURDS, 85, verify="7 and 8",
        figure=number_line("Locating sqrt(55)", 6, 9,
                           ticks=[{"at": 6, "label": "6"}, {"at": 7, "label": "7 ($49$)"},
                                  {"at": 8, "label": "8 ($64$)"}, {"at": 9, "label": "9"}],
                           interval={"from": 7, "to": 8, "fromClosed": False, "toClosed": False}),
    ),
    item(
        r"Evaluate $27^{\frac{2}{3}}$.",
        "$9$", ["$6$", "$18$", "$27$"],
        "Since $27=3^3$, we get $27^{2/3}=(3^3)^{2/3}=3^{3\\times2/3}=3^2=9$.",
        "hard", SURDS, 90, verify=27**(2/3),
        figure=table("Powers of 3", ["Power", "$3^1$", "$3^2$", "$3^3$"], [
            ["Value", "3", "9", "27"]]),
    ),
    item(
        "A box plot has five-number summary $5,9,14,20,26$. What is its interquartile range?",
        "11", ["9", "14", "21"],
        "$Q_1=9$ and $Q_3=20$, so $IQR=20-9=11$.",
        "medium", STATS, 80, verify=20-9,
        figure=box_plot("Five-number summary", {"min": 5, "q1": 9, "median": 14, "q3": 20, "max": 26},
                        x_min=0, x_max=30, x_label="Value"),
    ),
    item(
        r"Simplify $\sqrt{50}+\sqrt{18}-2\sqrt{8}$.",
        r"$4\sqrt{2}$", [r"$2\sqrt{2}$", r"$6\sqrt{2}$", r"$10\sqrt{2}$"],
        "Write each surd in terms of $\\sqrt2$: $5\\sqrt2+3\\sqrt2-2(2\\sqrt2)=5\\sqrt2+3\\sqrt2-4\\sqrt2=4\\sqrt2$.",
        "hard", SURDS, 95, verify="4\\sqrt{2}",
    ),
    item(
        r"If $3^x=81$, what is the value of $x^2$?",
        "$16$", ["$9$", "$12$", "$25$"],
        "Since $81=3^4$, we have $x=4$, so $x^2=16$.",
        "hard", SURDS, 88, verify=4**2,
        figure=term_graph("Powers of 3", [(1, 3), (2, 9), (3, 27), (4, 81)], 5, 90),
    ),
    item(
        r"Simplify $\frac{6}{\sqrt{2}}+\sqrt{18}$.",
        r"$6\sqrt{2}$", [r"$3\sqrt{2}$", r"$9\sqrt{2}$", r"$6\sqrt{3}$"],
        "Rationalising gives $\\frac{6\\sqrt2}{2}=3\\sqrt2$, and $\\sqrt{18}=3\\sqrt2$. Their sum is $3\\sqrt2+3\\sqrt2=6\\sqrt2$.",
        "hard", SURDS, 95, verify="6\\sqrt{2}",
    ),
],

"final": [
    item(
        r"Rationalise the denominator and simplify $\frac{3+\sqrt{2}}{3-\sqrt{2}}$.",
        r"$\frac{11+6\sqrt{2}}{7}$", [r"$\frac{9+6\sqrt{2}}{7}$", r"$\frac{11+3\sqrt{2}}{7}$", r"$\frac{11+6\sqrt{2}}{5}$"],
        "Multiply top and bottom by $3+\\sqrt2$: the denominator is $9-2=7$ and the numerator is $(3+\\sqrt2)^2=9+6\\sqrt2+2=11+6\\sqrt2$.",
        "competition", SURDS, 118, verify="\\frac{11+6\\sqrt{2}}{7}",
    ),
    item(
        r"Simplify $\sqrt{98}-\sqrt{32}+\frac{1}{\sqrt{2}}$.",
        r"$\frac{7\sqrt{2}}{2}$", [r"$\frac{5\sqrt{2}}{2}$", r"$4\sqrt{2}$", r"$\frac{9\sqrt{2}}{2}$"],
        "$\\sqrt{98}=7\\sqrt2$, $\\sqrt{32}=4\\sqrt2$ and $\\frac{1}{\\sqrt2}=\\frac{\\sqrt2}{2}$. Hence $7\\sqrt2-4\\sqrt2+\\frac{\\sqrt2}{2}=3\\sqrt2+\\frac{\\sqrt2}{2}=\\frac{7\\sqrt2}{2}$.",
        "competition", SURDS, 118, verify="\\frac{7\\sqrt{2}}{2}",
    ),
    item(
        "The mean of 30 measurements is 12. One measurement, 18, is discovered to be wrong and replaced by 3. What is the corrected mean?",
        "11.5", ["11", "12", "11.8"],
        "The original total is $30\\times12=360$. Replacing 18 by 3 changes the total by $-15$ to $345$, so the new mean is $345\\div30=11.5$.",
        "competition", STATS, 100, verify=(360-18+3)/30,
        figure=table("Correction to one value", ["", "Count", "Total", "Mean"], [
            ["Original", "30", "360", "12"], ["Corrected", "30", "?", "?"]]),
    ),
    item(
        r"If $2^{x+1}+2^x=48$, what is the value of $x$?",
        "$4$", ["$3$", "$5$", "$6$"],
        "Factorise: $2^x(2+1)=48$, so $3\\times2^x=48$ and $2^x=16=2^4$. Therefore $x=4$.",
        "competition", SURDS, 110, verify=4,
    ),
    item(
        r"Which of $\sqrt{80}$, $3\sqrt{7}$ and $8$ has the greatest value?",
        r"$\sqrt{80}$", [r"$3\sqrt{7}$", r"$8$", r"$3\sqrt{7}$ and $8$ tie"],
        "Write them all as square roots: $\\sqrt{80}$, $3\\sqrt7=\\sqrt{9\\times7}=\\sqrt{63}$ and $4\\sqrt4=8=\\sqrt{64}$. Since $80>64>63$, $\\sqrt{80}$ is greatest.",
        "competition", SURDS, 110, verify="\\sqrt{80}",
        figure=number_line("Comparing surds", 7, 10,
                           ticks=[{"at": 7, "label": "7"}, {"at": 8, "label": "8"},
                                  {"at": 9, "label": "9"}, {"at": 10, "label": "10"}],
                           points=[{"at": 7.937, "label": "3√7"}, {"at": 8, "label": "8"},
                                   {"at": 8.944, "label": "√80"}]),
    ),
    item(
        r"Evaluate $\left(\frac{9}{16}\right)^{-\frac{3}{2}}$.",
        r"$\frac{64}{27}$", [r"$\frac{27}{64}$", r"$\frac{16}{9}$", r"$\frac{8}{27}$"],
        "A negative index inverts the fraction: $\\left(\\frac{16}{9}\\right)^{3/2}=\\left(\\sqrt{\\frac{16}{9}}\\right)^3=\\left(\\frac{4}{3}\\right)^3=\\frac{64}{27}$.",
        "competition", SURDS, 118, verify="64/27",
    ),
    item(
        "A box plot has $Q_1=8$, $Q_3=18$ and maximum 30. By the $1.5\\times IQR$ rule, is 30 an outlier?",
        "No, because the upper fence is 33",
        ["Yes, because the upper fence is 23", "Yes, because the upper fence is 28", "No, because the upper fence is 30"],
        "$IQR=18-8=10$, so the upper fence is $18+1.5\\times10=33$. Since $30<33$, the maximum is not an outlier.",
        "competition", STATS, 105, verify=18+1.5*(18-8),
        figure=box_plot("Checking the upper fence", {"min": 3, "q1": 8, "median": 12, "q3": 18, "max": 30},
                        x_min=0, x_max=38, x_label="Value"),
    ),
    item(
        r"Solve $\sqrt{x+7}=x-5$.",
        "$9$", ["$2$", "$7$", "$11$"],
        "Since the right side must be non-negative, $x\\ge5$. Squaring gives $x+7=(x-5)^2=x^2-10x+25$, so $x^2-11x+18=0=(x-2)(x-9)$. Only $x=9$ satisfies $x\\ge5$ ($x=2$ is extraneous). Check: $\\sqrt{16}=4=9-5$.",
        "competition", SURDS, 120, verify=9,
    ),
    item(
        r"Using the repeating pattern of powers of 3, what is the units digit of $3^{2015}$?",
        "$7$", ["$3$", "$9$", "$1$"],
        "Powers of 3 end in $3,9,7,1,3,9,7,1,\\ldots$, repeating every 4. Since $47=4\\times11+3$, the 47th power has the same units digit as $3^3=27$, namely 7.",
        "competition", SURDS, 110, verify=3**2015 % 10,
        figure=table("Units digits of powers of 3", ["n", "1", "2", "3", "4", "5", "6"], [
            ["Units of $3^n$", "3", "9", "7", "1", "3", "9"]]),
    ),
    item(
        r"Rationalise the denominator of $\frac{4}{\sqrt{5}-\sqrt{3}}$.",
        r"$2\sqrt{5}+2\sqrt{3}$", [r"$2\sqrt{5}-2\sqrt{3}$", r"$4\sqrt{5}+4\sqrt{3}$", r"$\sqrt{5}+\sqrt{3}$"],
        "Multiply by the conjugate $\\sqrt5+\\sqrt3$: the denominator is $5-3=2$, so $\\frac{4(\\sqrt5+\\sqrt3)}{2}=2\\sqrt5+2\\sqrt3$.",
        "competition", SURDS, 120, verify="2\\sqrt{5}+2\\sqrt{3}",
    ),
],

"tie_breaker": [
    item(
        "A stem-and-leaf diagram (key: $4\\mid1=41$) has stem 3 with leaves $2,7,9$, stem 4 with leaves $1,4,4,8$ and stem 5 with leaves $0,3$. What is the median of these 9 values?",
        "44", ["41", "43", "48"],
        "The values in order are $32,37,39,41,44,44,48,50,53$. With 9 values the median is the 5th, which is 44.",
        "competition", STATS, 95, verify=44,
        figure=stem_leaf("Nine data values", [
            {"stem": "3", "leaves": ["2", "7", "9"]},
            {"stem": "4", "leaves": ["1", "4", "4", "8"]},
            {"stem": "5", "leaves": ["0", "3"]}], key="4 | 1 means 41"),
    ),
    item(
        "A histogram of 30 times has frequencies 4, 9, 11 and 6 over the intervals 0–10, 10–20, 20–30 and 30–40. What fraction of the data are below 30?",
        r"$\frac{4}{5}$", [r"$\frac{11}{30}$", r"$\frac{3}{5}$", r"$\frac{13}{30}$"],
        "Below 30 means the first three intervals: $4+9+11=24$ out of 30. In lowest terms $\\frac{24}{30}=\\frac{4}{5}$.",
        "competition", STATS, 95, verify="4/5",
        figure=histogram("Times of 30 trials",
                         [(0, 10, 4), (10, 20, 9), (20, 30, 11), (30, 40, 6)],
                         0, 40, 14, x_label="Time"),
    ),
    item(
        "Class X has box-plot summary $5,12,17,23,35$ and class Y has $8,14,17,20,27$ (min, $Q_1$, median, $Q_3$, max). Which class has the larger range, and by how much?",
        "Class X by 11", ["Class Y by 8", "Class X by 5", "They have the same range"],
        "Range of X is $35-5=30$ and range of Y is $27-8=19$, so the range of X is larger by $30-19=11$.",
        "competition", STATS, 100, verify=30-19,
        figure=box_plot("Comparing ranges", plots=[
            {"label": "X", "min": 5, "q1": 12, "median": 17, "q3": 23, "max": 35},
            {"label": "Y", "min": 8, "q1": 14, "median": 17, "q3": 20, "max": 27}],
            x_min=0, x_max=40, x_label="Score"),
    ),
    item(
        "The mean of 8 numbers is 25. When one number is removed, the mean of the remaining 7 numbers is 24. What number was removed?",
        "32", ["25", "24", "30"],
        "The original total is $8\\times25=200$ and the remaining total is $7\\times24=168$. The removed number is $200-168=32$.",
        "competition", STATS, 110, verify=8*25-7*24,
    ),
    item(
        "A cumulative frequency curve for 40 values joins $(10,5)$, $(20,15)$, $(30,25)$, $(40,35)$ and $(50,40)$. Estimate the 75th percentile (the 30th value).",
        "35", ["30", "40", "37.5"],
        "The 30th cumulative value lies on the straight segment from $(30,25)$ to $(40,35)$. Each unit of cumulative frequency adds 1 unit of $x$, so $x=30+(30-25)=35$.",
        "competition", STATS, 110, verify=35,
        figure=cumulative("Cumulative frequency of 40 values",
                          [(10, 5), (20, 15), (30, 25), (40, 35), (50, 40)],
                          0, 50, 40),
    ),
    item(
        "Back-to-back stem-and-leaf diagrams compare two groups' times (key: $3\\mid4=34$ s). Group A has leaves $9,5$ at stem 2, $4,1$ at stem 3 and $2$ at stem 4. Group B has leaves $1,3,8$ at stem 2, $0,6$ at stem 3 and $1,5$ at stem 4. Which statement about the medians is true?",
        "Group A's median is 1 s larger than Group B's",
        ["Group B's median is 1 s larger than Group A's", "The medians are equal", "Group A's median is 4.5 s larger than Group B's"],
        "Group A in order is $25,29,31,34,42$, so its median is 31 s. Group B in order is $21,23,28,30,36,41,45$, so its median is the 4th value, 30 s. Hence Group A's median exceeds Group B's by $31-30=1$ s.",
        "competition", STATS, 115, verify="Group A's median is 1 s larger than Group B's",
        figure=stem_leaf("Back-to-back times (seconds)", [
            {"stem": "2", "left": ["9", "5"], "leaves": ["1", "3", "8"]},
            {"stem": "3", "left": ["4", "1"], "leaves": ["0", "6"]},
            {"stem": "4", "left": ["2"], "leaves": ["1", "5"]}],
            key="3 | 4 means 34 s", left_title="Group A", right_title="Group B"),
    ),
    item(
        "In a survey of 60 students, 34 study Art, 27 study Music and 11 study both. Given that a student does not study Art, what is the probability that they study Music?",
        r"$\\frac{8}{13}$", [r"$\\frac{16}{27}$", r"$\\frac{4}{15}$", r"$\\frac{11}{26}$"],
        "Students not studying Art number $60-34=26$. Of these, the Music students are the $27-11=16$ who study Music but not Art, so the conditional probability is $\\frac{16}{26}=\\frac{8}{13}$.",
        "competition", STATS, 115, verify="8/13",
        figure=table("Art and Music (60 students)", ["", "Music", "Not Music"], [
            ["Art", "11", "23"], ["Not Art", "16", "10"]]),
    ),
    item(
        "A box plot has $Q_1=18$, median 25, $Q_3=34$ and minimum 2. Using the $1.5\\times IQR$ rule, is the minimum an outlier?",
        "No, because the lower fence is $-6$",
        ["Yes, because the lower fence is 6", "Yes, because the lower fence is 10", "No, because the lower fence is 2"],
        "The interquartile range is $34-18=16$, so the lower fence is $Q_1-1.5\\times IQR=18-24=-6$. Since $2>-6$, the minimum is not an outlier.",
        "competition", STATS, 110, verify=18-1.5*(34-18),
        figure=box_plot("Distribution with Q1 = 18, Q3 = 34", {"min": 2, "q1": 18, "median": 25, "q3": 34, "max": 48},
                        x_min=-10, x_max=55, x_label="Value"),
    ),
    item(
        "A frequency table gives scores $2,3,4,5,6$ with frequencies $5,8,f,7,4$ and a total of 30 observations. What is the mean score?",
        "$3.9$", ["$3.5$", "$3.8$", "$4.0$"],
        "The missing frequency is $f=30-5-8-7-4=6$. The weighted total is $2\\times5+3\\times8+4\\times6+5\\times7+6\\times4=10+24+24+35+24=117$, so the mean is $\\frac{117}{30}=3.9$.",
        "competition", STATS, 115, verify=117/30,
        figure=table("Score frequencies (30 observations)", ["Score", "2", "3", "4", "5", "6"], [
            ["Frequency", "5", "8", "?", "7", "4"]]),
    ),
    item(
        "A data set of 7 numbers has mean 20 and median 22. The largest value is increased by 14. What are the new mean and median?",
        "Mean 22, median 22", ["Mean 22, median 36", "Mean 20, median 22", "Mean 34, median 22"],
        "Increasing one value by 14 raises the total by 14, so the mean rises by $14\\div7=2$ to 22. The largest value stays the largest, so the middle value (the 4th of 7) is unchanged at 22.",
        "competition", STATS, 110, verify="Mean 22, median 22",
        figure=table("Effect of increasing the largest value", ["", "Mean", "Median"], [
            ["Before", "20", "22"], ["After (+14 to max)", "?", "?"]]),
    ),
],
}
