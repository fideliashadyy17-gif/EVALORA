#!/usr/bin/env python3
"""Grade 10 — MYP 5 English papers (sequences & probability balanced in every phase)."""

from common import item, table, term_graph, grid_pattern, number_line, venn, tape

SEQ = "Sequences and series"
PROB = "Probability"

G10 = {
"elimination": [
    item(
        "An arithmetic sequence begins $4,9,14,19,\\ldots$ What is the 10th term?",
        "$49$", ["$44$", "$45$", "$54$"],
        "The common difference is $d=5$ and $u_1=4$, so $u_{10}=4+(10-1)\\times5=4+45=49$.",
        "easy", SEQ, 60, verify=4+9*5,
        figure=term_graph("Arithmetic sequence 4, 9, 14, 19, ...",
                          [(1, 4), (2, 9), (3, 14), (4, 19)], 5, 25),
    ),
    item(
        "A fair coin is tossed twice. What is the probability of obtaining heads on both tosses?",
        r"$\frac{1}{4}$", [r"$\frac{1}{2}$", r"$\frac{3}{4}$", r"$\frac{1}{3}$"],
        "There are four equally likely outcomes: HH, HT, TH, TT. Only HH has two heads, so the probability is $\\frac{1}{4}$.",
        "easy", PROB, 60, verify="1/4",
        figure=table("Two fair coin tosses", ["First \\\\ Second", "H", "T"], [
            ["H", "HH", "HT"], ["T", "TH", "TT"]]),
    ),
    item(
        "A fair six-sided die is rolled once. What is the probability of rolling a prime number?",
        r"$\frac{1}{2}$", [r"$\frac{1}{3}$", r"$\frac{2}{3}$", r"$\frac{1}{6}$"],
        "The prime results on a die are $2,3,5$: three of the six equally likely faces, giving $\\frac{3}{6}=\\frac{1}{2}$.",
        "easy", PROB, 60, verify="1/2",
        figure=grid_pattern("Six equally likely faces", 3, 2),
    ),
    item(
        "A geometric sequence begins $3,6,12,24,\\ldots$ What is the 7th term?",
        "$192$", ["$96$", "$144$", "$384$"],
        "Each term is twice the previous one, so $u_7=u_1\\times r^{6}=3\\times2^6=3\\times64=192$.",
        "easy", SEQ, 65, verify=3*2**6,
        figure=term_graph("Geometric sequence 3, 6, 12, 24, ...",
                          [(1, 3), (2, 6), (3, 12), (4, 24)], 5, 30),
    ),
    item(
        "A bag holds 4 red and 6 blue balls. One ball is drawn at random. What is the probability that it is blue?",
        r"$\frac{3}{5}$", [r"$\frac{2}{5}$", r"$\frac{1}{2}$", r"$\frac{6}{4}$"],
        "There are $4+6=10$ balls, of which 6 are blue, so $P(\\text{blue})=\\frac{6}{10}=\\frac{3}{5}$.",
        "easy", PROB, 60, verify="3/5",
        figure=table("Balls in the bag", ["Colour", "Red", "Blue", "Total"], [
            ["Number", "4", "6", "10"]]),
    ),
    item(
        "Find the sum of the first 8 terms of the arithmetic sequence $5,8,11,14,\\ldots$",
        "$132$", ["$124$", "$128$", "$140$"],
        "Here $a=5$, $d=3$ and $u_8=5+7\\times3=26$. Hence $S_8=\\frac{8}{2}(5+26)=4\\times31=132$.",
        "medium", SEQ, 75, verify=132,
    ),
    item(
        "A spinner has 8 equal sectors: 3 green, 3 yellow and 2 white. What is the probability of landing on a sector that is not white?",
        r"$\frac{3}{4}$", [r"$\frac{1}{4}$", r"$\frac{5}{8}$", r"$\frac{1}{2}$"],
        "Not white means green or yellow: $3+3=6$ of the 8 sectors, so $\\frac{6}{8}=\\frac{3}{4}$.",
        "easy", PROB, 60, verify="3/4",
        figure=table("Spinner sectors", ["Colour", "Green", "Yellow", "White"], [
            ["Sectors", "3", "3", "2"]]),
    ),
    item(
        "The $n$th term of a sequence is $u_n=3n+2$. Which term of the sequence equals 41?",
        "13th term", ["12th term", "14th term", "15th term"],
        "Solve $3n+2=41$: $3n=39$, so $n=13$. Check: $u_{13}=3\\times13+2=41$.",
        "medium", SEQ, 68, verify=(41-2)/3,
        figure=table("Sequence u_n = 3n + 2", ["n", "1", "2", "3", "..." , "?"], [
            ["u_n", "5", "8", "11", "...", "41"]]),
    ),
    item(
        "Two fair dice are rolled and their scores are added. What is the probability that the total is 11?",
        r"$\frac{1}{18}$", [r"$\frac{1}{12}$", r"$\frac{1}{36}$", r"$\frac{2}{11}$"],
        "Of the $6\\times6=36$ equally likely outcomes, only $(5,6)$ and $(6,5)$ total 11, so $P=\\frac{2}{36}=\\frac{1}{18}$.",
        "medium", PROB, 72, verify="1/18",
        figure=table("Ways to roll a total of 11", ["Die 1", "5", "6"], [["Die 2", "6", "5"]]),
    ),
    item(
        "A geometric sequence has $u_1=2$ and common ratio $3$. Find $u_4+u_5$.",
        "$216$", ["$162$", "$108$", "$243$"],
        "$u_4=2\\times3^3=54$ and $u_5=2\\times3^4=162$, so $u_4+u_5=54+162=216$.",
        "medium", SEQ, 72, verify=2*3**3+2*3**4,
    ),
],

"quarter_final": [
    item(
        "The 3rd term of an arithmetic sequence is 11 and the 8th term is 31. Find the first term.",
        "$3$", ["$4$", "$5$", "$7$"],
        "Five steps add $31-11=20$, so $d=4$. Then $u_1=u_3-2d=11-8=3$.",
        "medium", SEQ, 82, verify=11-2*(31-11)/5,
        figure=term_graph("Term values of the arithmetic sequence", [(3, 11), (8, 31)], 9, 36),
    ),
    item(
        "A bag has 5 white and 3 black counters. Two counters are drawn without replacement. What is the probability that both are white?",
        r"$\frac{5}{14}$", [r"$\frac{25}{64}$", r"$\frac{5}{8}$", r"$\frac{3}{14}$"],
        "$P=\\frac{5}{8}\\times\\frac{4}{7}=\\frac{20}{56}=\\frac{5}{14}$.",
        "medium", PROB, 82, verify="5/14",
        figure=table("Without replacement", ["Draw", "White", "Black", "Total"], [
            ["1st", "5", "3", "8"], ["2nd after white", "4", "3", "7"]]),
    ),
    item(
        "The sum of the first $n$ terms of an arithmetic sequence is $S_n=n(2n+1)$. Find the 5th term.",
        "$20$", ["$19$", "$21$", "$22$"],
        "$S_5=5\\times11=55$ and $S_4=4\\times9=36$, so $u_5=S_5-S_4=55-36=20$.",
        "medium", SEQ, 85, verify=20,
        figure=table("Partial sums of S_n = n(2n+1)", ["n", "1", "2", "3", "4", "5"], [
            ["S_n", "3", "10", "21", "36", "55"]]),
    ),
    item(
        "In a class of 30 students, 14 study Chemistry, 17 study Physics and 8 study both. One student is chosen at random. Find the probability that the student studies exactly one of the two subjects.",
        r"$\frac{1}{2}$", [r"$\frac{7}{15}$", r"$\frac{23}{30}$", r"$\frac{4}{15}$"],
        "Chemistry only is $14-8=6$ and Physics only is $17-8=9$, giving 15 students out of 30: $P=\\frac{15}{30}=\\frac{1}{2}$.",
        "medium", PROB, 85, verify="1/2",
        figure=venn("Chemistry and Physics", "30 students", "Chemistry", "Physics", "6", "8", "9", "7"),
    ),
    item(
        "A geometric sequence has $u_2=12$ and $u_5=96$, with positive terms. Find $u_1$.",
        "$6$", ["$4$", "$8$", "$3$"],
        "Three ratio steps give $\\frac{u_5}{u_2}=r^3=\\frac{96}{12}=8$, so $r=2$ and $u_1=12\\div2=6$.",
        "medium", SEQ, 85, verify=12/(96/12)**(1/3),
    ),
    item(
        "A fair coin is tossed until the first head appears. What is the probability that the first head appears on the 4th toss?",
        r"$\frac{1}{16}$", [r"$\frac{1}{8}$", r"$\frac{3}{16}$", r"$\frac{1}{4}$"],
        "The first three tosses must all be tails and the fourth a head: $\\left(\\frac12\\right)^3\\times\\frac12=\\frac{1}{16}$.",
        "hard", PROB, 85, verify="1/16",
        figure=table("Waiting for the first head", ["Toss", "1", "2", "3", "4"], [
            ["Outcome", "T", "T", "T", "H"]]),
    ),
    item(
        "The sequence $2,6,12,20,30,\\ldots$ has $n$th term $n(n+1)$. Find the sum $u_1+u_2+\\cdots+u_{10}$.",
        "$440$", ["$420$", "$430$", "$460$"],
        "The sum is $\\sum_{n=1}^{10}(n^2+n)=\\frac{10\\times11\\times21}{6}+\\frac{10\\times11}{2}=385+55=440$.",
        "hard", SEQ, 95, verify=sum(n*(n+1) for n in range(1, 11)),
        figure=term_graph("u_n = n(n+1)", [(1, 2), (2, 6), (3, 12), (4, 20), (5, 30)], 6, 36),
    ),
    item(
        "A box contains 3 green and 2 orange marbles. Two marbles are drawn with replacement. What is the probability of drawing one green and one orange in any order?",
        r"$\frac{12}{25}$", [r"$\frac{6}{25}$", r"$\frac{9}{25}$", r"$\frac{1}{2}$"],
        "$P(GO)+P(OG)=\\frac35\\times\\frac25+\\frac25\\times\\frac35=\\frac{6}{25}+\\frac{6}{25}=\\frac{12}{25}$.",
        "hard", PROB, 90, verify="12/25",
        figure=table("With replacement: 3 green, 2 orange", ["First \\\\ Second", "G (3/5)", "O (2/5)"], [
            ["G (3/5)", "GG", "GO"], ["O (2/5)", "OG", "OO"]]),
    ),
    item(
        "An infinite geometric series has first term 24 and common ratio $\\frac{1}{3}$. Find its sum to infinity.",
        "$36$", ["$32$", "$48$", "$72$"],
        "Since $|r|<1$, $S_\\infty=\\frac{a}{1-r}=\\frac{24}{1-1/3}=\\frac{24}{2/3}=36$.",
        "hard", SEQ, 92, verify=24/(1-1/3),
        figure=term_graph("First terms of 24, 8, 8/3, ...", [(1, 24), (2, 8), (3, 8/3), (4, 8/9)], 5, 28),
    ),
    item(
        "A biased die lands on 6 with probability $0.3$. It is rolled 5 times independently. What is the probability of getting no sixes?",
        "$0.16807$", ["$0.7$", "$0.343$", "$0.2401$"],
        "Each roll is not a 6 with probability $1-0.3=0.7$, so the probability of five non-sixes is $0.7^5=0.16807$.",
        "hard", PROB, 92, verify="0.16807",
        figure=table("Independent rolls of a biased die", ["Roll", "1", "2", "3", "4", "5"], [
            ["P(not 6)", "0.7", "0.7", "0.7", "0.7", "0.7"]]),
    ),
],

"semi_final": [
    item(
        "The first term of an arithmetic sequence is 7 and the 12th term is 62. Find the sum of the first 12 terms.",
        "$414$", ["$207$", "$420$", "$462$"],
        "Use $S_{12}=\\frac{12}{2}(u_1+u_{12})=6(7+62)=6\\times69=414$. The average of the first and last terms is $34.5$, and $12\\times34.5=414$ as well.",
        "hard", SEQ, 100, verify=6*(7+62),
    ),
    item(
        "A bag contains 6 red and 4 blue discs. Two discs are drawn without replacement. Find the probability that they are of different colours.",
        r"$\frac{8}{15}$", [r"$\frac{12}{25}$", r"$\frac{7}{15}$", r"$\frac{2}{5}$"],
        "$P(RB)+P(BR)=\\frac{6}{10}\\times\\frac49+\\frac{4}{10}\\times\\frac69=\\frac{24}{90}+\\frac{24}{90}=\\frac{48}{90}=\\frac{8}{15}$.",
        "hard", PROB, 100, verify="8/15",
        figure=table("Two draws without replacement", ["First \\\\ Second", "Red", "Blue"], [
            ["Red (6/10)", "5/9", "4/9"], ["Blue (4/10)", "6/9", "3/9"]]),
    ),
    item(
        "A geometric sequence has $u_1=81$ and $u_5=1$. Find the sum of its first 6 terms.",
        r"$121\frac{1}{3}$", [r"$121$", r"$120\frac{1}{3}$", r"$122\frac{1}{3}$"],
        "Four ratio steps satisfy $81r^4=1$, so $r=\\frac13$. Then $S_6=\\frac{81\\left(1-(1/3)^6\\right)}{1-1/3}=\\frac{81\\times728/729}{2/3}=\\frac{728}{9}=121\\frac13$.",
        "hard", SEQ, 110, verify=81*(1-(1/3)**6)/(2/3),
        figure=term_graph("Geometric sequence ratio 1/3", [(1, 81), (2, 27), (3, 9), (4, 3), (5, 1)], 6, 90),
    ),
    item(
        "Events $A$ and $B$ have $P(A)=0.5$, $P(B)=0.4$ and $P(A\\cap B)=0.2$. Find $P(A\\cup B)$ and state whether $A$ and $B$ are independent.",
        "0.7, and they are independent",
        ["0.7, and they are not independent", "0.9, and they are independent", "0.3, and they are independent"],
        "$P(A\\cup B)=0.5+0.4-0.2=0.7$. Also $P(A)P(B)=0.5\\times0.4=0.2=P(A\\cap B)$, so the events are independent.",
        "hard", PROB, 105, verify=0.7,
        figure=venn("Events A and B", "P(ξ) = 1", "A", "B", "0.3", "0.2", "0.2", "0.3"),
    ),
    item(
        "The sequence defined by $u_1=2$ and $u_{n+1}=3u_n-4$ has $u_2=2$ and $u_3=2$. Find $u_{15}$.",
        "$2$", ["$6$", "$14$", "$2 \times 3^{14}$"],
        "If $u_n=2$ then $u_{n+1}=3\\times2-4=2$. Since $u_1=2$, induction gives $u_n=2$ for every $n$, so $u_{15}=2$.",
        "hard", SEQ, 95, verify=2,
        figure=table("Recursive sequence u_{n+1} = 3u_n - 4", ["n", "1", "2", "3", "4", "..."], [
            ["u_n", "2", "2", "2", "2", "..."]]),
    ),
    item(
        "In a survey of 80 pupils, 45 own a bicycle, 34 own a scooter and 20 own both. Given that a pupil owns a bicycle, what is the probability that they also own a scooter?",
        r"$\frac{4}{9}$", [r"$\frac{17}{40}$", r"$\frac{5}{9}$", r"$\frac{1}{4}$"],
        "Conditional on owning a bicycle, restrict to the 45 bicycle owners. Of those, 20 also own a scooter, so the probability is $\\frac{20}{45}=\\frac{4}{9}$.",
        "hard", PROB, 105, verify="4/9",
        figure=venn("Bicycles and scooters", "80 pupils", "Bicycle", "Scooter", "25", "20", "14", "21"),
    ),
    item(
        "Find the smallest positive integer $n$ for which $2+5+8+\\cdots+(3n-1)>1000$.",
        "$26$", ["$25$", "$27$", "$24$"],
        "The arithmetic sum is $S_n=\\frac n2(2+3n-1)=\\frac{n(3n+1)}{2}$. Now $S_{25}=950$ and $S_{26}=1027$, so the smallest $n$ is 26.",
        "hard", SEQ, 110, verify=26,
    ),
    item(
        "A red die and a blue die are fair. Given that the total score is 8, what is the probability that the red die shows 5?",
        r"$\frac{1}{5}$", [r"$\frac{1}{6}$", r"$\frac{1}{3}$", r"$\frac{2}{5}$"],
        "Total 8 occurs for $(2,6),(3,5),(4,4),(5,3),(6,2)$: five equally likely ordered outcomes. Only $(5,3)$ has a red 5, so the probability is $\\frac15$.",
        "hard", PROB, 105, verify="1/5",
        figure=table("Ordered outcomes summing to 8", ["Red die", "2", "3", "4", "5", "6"], [
            ["Blue die", "6", "5", "4", "3", "2"]]),
    ),
    item(
        "An arithmetic sequence has $S_{10}=155$ and $S_6=63$. Find its 11th term.",
        "$29.25$", ["$29$", "$29.75$", "$30$"],
        "Divide the sum formulas by 5 and 3: $2a+9d=31$ from $10a+45d=155$, and $2a+5d=21$ from $6a+15d=63$. Subtracting gives $4d=10$, so $d=2.5$ and $2a=21-12.5=8.5$, hence $a=4.25$. Thus $u_{11}=a+10d=4.25+25=29.25$.",
        "hard", SEQ, 115, verify=29.25,
    ),
    item(
        "A box has 4 green and 2 yellow tokens. Three tokens are taken without replacement. What is the probability of taking exactly two green tokens?",
        r"$\frac{3}{5}$", [r"$\frac{1}{5}$", r"$\frac{2}{5}$", r"$\frac{12}{25}$"],
        "Total ways to choose 3 from 6 is $\\binom63=20$. Favourable ways: $\\binom42\\binom21=6\\times2=12$, so $P=\\frac{12}{20}=\\frac35$.",
        "hard", PROB, 110, verify="3/5",
    ),
],

"final": [
    item(
        r"The sum of the first $n$ terms of a sequence is $S_n=2n^2+3n$. Find the general term $u_n$.",
        r"$u_n=4n+1$", [r"$u_n=4n+3$", r"$u_n=2n+1$", r"$u_n=4n-1$"],
        "$u_n=S_n-S_{n-1}=(2n^2+3n)-\\left(2(n-1)^2+3(n-1)\\right)=4n+1$, which also matches $u_1=S_1=5$.",
        "competition", SEQ, 112, verify="4n+1",
        figure=table("Partial sums of S_n = 2n² + 3n", ["n", "1", "2", "3", "4"], [
            ["S_n", "5", "14", "27", "44"], ["u_n", "5", "9", "13", "17"]]),
    ),
    item(
        "Two events $A$ and $B$ satisfy $P(A)=0.6$ and $P(B\\mid A)=0.5$. If $P(B)=0.35$, find $P(A\\mid B)$.",
        r"$\frac{6}{7}$", [r"$\frac{7}{12}$", r"$\frac{1}{2}$", r"$\frac{5}{7}$"],
        "$P(A\\cap B)=P(A)P(B\\mid A)=0.6\\times0.5=0.3$, so $P(A\\mid B)=\\frac{P(A\\cap B)}{P(B)}=\\frac{0.3}{0.35}=\\frac67$.",
        "competition", PROB, 115, verify="6/7",
        figure=venn("Events A and B", "P(ξ) = 1", "A", "B", "0.3", "0.3", "0.05", "0.35"),
    ),
    item(
        "A geometric series has $u_2=18$ and $u_4=8$, with positive terms. Find the sum to infinity.",
        "$81$", ["$54$", "$72$", "$108$"],
        "Two ratio steps give $r^2=\\frac{8}{18}=\\frac49$, so $r=\\frac23$ and $a=u_1=18\\div\\frac23=27$. Hence $S_\\infty=\\frac{27}{1-2/3}=81$.",
        "competition", SEQ, 115, verify=27/(1-2/3),
        figure=term_graph("Geometric series with ratio 2/3", [(1, 27), (2, 18), (3, 12), (4, 8)], 6, 30),
    ),
    item(
        "A biased coin has $P(H)=0.6$. It is tossed 4 times independently. Find the probability of obtaining exactly two heads.",
        "$0.3456$", ["$0.36$", "$0.1296$", "$0.2304$"],
        "There are $\\binom42=6$ arrangements of two heads and two tails, each with probability $0.6^2\\times0.4^2=0.0576$. Thus $P=6\\times0.0576=0.3456$.",
        "competition", PROB, 115, verify="0.3456",
        figure=table("Binomial terms for 4 tosses", ["Heads", "0", "1", "2", "3", "4"], [
            ["Ways", "1", "4", "6", "4", "1"]]),
    ),
    item(
        "The sum of the first 20 terms of an arithmetic sequence is 630 and the 20th term is 50. Find the first term and the common difference.",
        r"$a=13,\ d=\frac{37}{19}$", ["$a=13,\ d=2$", r"$a=7,\ d=\frac{43}{19}$", r"$a=10,\ d=\frac{40}{19}$"],
        "From $S_{20}=\\frac{20}{2}(a+u_{20})=10(a+50)=630$ we get $a+50=63$, so $a=13$. Then $u_{20}=a+19d$ gives $13+19d=50$, hence $d=\\frac{37}{19}$. Check: $20\\times13+190\\times\\frac{37}{19}=260+370=630$.",
        "competition", SEQ, 120, verify="a=13",
    ),
    item(
        "Two boxes contain tokens: box A has 3 red and 2 blue, box B has 1 red and 4 blue. A box is chosen at random and then one token is drawn from it. What is the probability that the token is red?",
        r"$\frac{2}{5}$", [r"$\frac{1}{2}$", r"$\frac{4}{10}$", r"$\frac{3}{10}$"],
        "$P(R)=\\frac12\\times\\frac35+\\frac12\\times\\frac15=\\frac{3}{10}+\\frac{1}{10}=\\frac{4}{10}=\\frac25$.",
        "competition", PROB, 112, verify="2/5",
        figure=table("Token contents of two boxes", ["Box", "Red", "Blue"], [
            ["A (chosen with probability 1/2)", "3", "2"],
            ["B (chosen with probability 1/2)", "1", "4"]]),
    ),
    item(
        "Find the sum of the arithmetic series $7+11+15+\\cdots+107$.",
        "$1425$", ["$1395$", "$1455$", "$1365$"],
        "The number of terms is $n=\\frac{107-7}{4}+1=26$. Hence $S=\\frac{26}{2}(7+107)=13\\times114=1425$.",
        "competition", SEQ, 108, verify=1425,
        figure=tape("Arithmetic series 7, 11, ..., 107", [{"label": "26 terms", "segments": [
            {"label": "first term 7", "span": 1, "shade": True},
            {"label": "24 middle terms", "span": 24},
            {"label": "last term 107", "span": 1, "shade": True}]}]),
    ),
    item(
        "A bag has 5 red and 3 blue balls. Three balls are drawn without replacement. What is the probability that all three are the same colour?",
        r"$\frac{11}{56}$", [r"$\frac{1}{14}$", r"$\frac{3}{28}$", r"$\frac{5}{28}$"],
        "There are $\\binom83=56$ ways to choose 3 balls. All red: $\\binom53=10$ ways; all blue: $\\binom33=1$ way. Hence $P=\\frac{10+1}{56}=\\frac{11}{56}$, which also follows from $\\frac{5}{8}\\times\\frac{4}{7}\\times\\frac{3}{6}+\\frac{3}{8}\\times\\frac{2}{7}\\times\\frac{1}{6}=\\frac{66}{336}$.",
        "competition", PROB, 118, verify="11/56",
        figure=table("Drawing 3 balls from 5 red and 3 blue", ["Outcome", "Ways", "Probability"], [
            ["3 red", "10", "10/56"], ["3 blue", "1", "1/56"], ["Not all same", "45", "45/56"]]),
    ),
    item(
        "An infinite geometric series has sum to infinity 40 and first term 16. Find its common ratio and its third term.",
        r"$r=\frac{3}{5},\ u_3=\frac{144}{25}$", [r"$r=\frac{2}{5},\ u_3=\frac{64}{25}$", r"$r=\frac{3}{5},\ u_3=\frac{48}{5}$", r"$r=\frac{1}{5},\ u_3=\frac{16}{25}$"],
        "From $\\frac{16}{1-r}=40$ we get $1-r=\\frac{16}{40}=\\frac25$, so $r=\\frac35$. Then $u_3=16\\times\\left(\\frac35\\right)^2=\\frac{144}{25}$.",
        "competition", SEQ, 118, verify="\\frac{144}{25}",
    ),
    item(
        "In a town, 20 % of residents own a car, and 75 % of car owners also own a bicycle. Overall 45 % of residents own a bicycle. Find the probability that a randomly chosen resident owns a car given that they own a bicycle.",
        r"$\frac{1}{3}$", [r"$\frac{3}{4}$", r"$\frac{15}{100}$", r"$\frac{2}{3}$"],
        "$P(C\\cap B)=0.20\\times0.75=0.15$, so $P(C\\mid B)=\\frac{0.15}{0.45}=\\frac13$.",
        "competition", PROB, 115, verify=0.15/0.45,
        figure=table("Residents ownership", ["", "Bicycle", "No bicycle", "Total"], [
            ["Car", "0.15", "?", "0.20"], ["No car", "?", "?", "?"]]),
    ),
],

"tie_breaker": [
    item(
        "An arithmetic sequence has $u_4=17$ and $u_9=42$. Find the sum of the first 15 terms.",
        "$555$", ["$465$", "$540$", "$570$"],
        "Five steps give $d=(42-17)\\div5=5$, so $a=u_4-3d=17-15=2$. Then $u_{15}=2+14\\times5=72$ and $S_{15}=\\frac{15}{2}(2+72)=\\frac{15}{2}\\times74=555$.",
        "competition", SEQ, 115, verify=15/2*(2+72),
        figure=term_graph("Arithmetic sequence u_4 = 17, u_9 = 42",
                          [(1, 2), (4, 17), (9, 42), (15, 72)], 16, 80),
    ),
    item(
        "A fair die is rolled three times. What is the probability that all three outcomes are different?",
        r"$\frac{5}{9}$", [r"$\frac{1}{6}$", r"$\frac{5}{18}$", r"$\frac{2}{3}$"],
        "The first roll is anything (probability 1), the second differs from it with probability $\\frac56$, and the third differs from both with probability $\\frac46$. Hence $1\\times\\frac56\\times\\frac46=\\frac{20}{36}=\\frac59$.",
        "competition", PROB, 115, verify="5/9",
    ),
    item(
        "In a geometric sequence the 2nd term is 6 and the 6th term is 486. Find the sum of the first 7 terms.",
        "$2186$", ["$1093$", "$2187$", "$1458$"],
        "Four ratio steps give $r^4=486\\div6=81$, so $r=3$ and $a=6\\div3=2$. Then $S_7=\\frac{2(3^7-1)}{3-1}=3^7-1=2187-1=2186$.",
        "competition", SEQ, 118, verify=2*(3**7-1)/2,
        figure=term_graph("Geometric sequence ratio 3", [(1, 2), (2, 6), (3, 18), (4, 54)], 5, 60),
    ),
    item(
        "A bag contains 2 red and 3 blue tickets. A ticket is drawn, its colour noted, and it is replaced together with 2 extra tickets of the same colour. A second ticket is then drawn. Find the probability that the second ticket is red.",
        r"$\frac{2}{5}$", [r"$\frac{4}{25}$", r"$\frac{3}{10}$", r"$\frac{1}{2}$"],
        "By the law of total probability: $\\frac25\\times\\frac{4}{7}+\\frac35\\times\\frac{2}{7}=\\frac{8+6}{35}=\\frac{14}{35}=\\frac25$ (the replacement rule leaves the probability unchanged).",
        "competition", PROB, 120, verify="2/5",
        figure=table("Polya urn: add 2 of the drawn colour", ["1st draw", "P", "Bag for 2nd", "P(2nd red)"], [
            ["Red", "2/5", "4 red, 3 blue", "4/7"], ["Blue", "3/5", "2 red, 5 blue", "2/7"]]),
    ),
    item(
        r"The sequence $(u_n)$ satisfies $u_1=1$ and $u_{n+1}=2u_n+1$. Find a closed form for $u_n$ and hence $u_{10}$.",
        r"$u_n=2^n-1$, so $u_{10}=1023$",
        [r"$u_n=2^n+1$, so $u_{10}=1025$", r"$u_n=2^{n-1}-1$, so $u_{10}=511$", r"$u_n=3^n-2$, so $u_{10}=59\,047$"],
        "Let $v_n=u_n+1$; then $v_{n+1}=2u_n+2=2v_n$ with $v_1=2$, so $v_n=2^n$ and $u_n=2^n-1$. Thus $u_{10}=1024-1=1023$.",
        "competition", SEQ, 120, verify=2**10-1,
        figure=table("First terms of u_{n+1} = 2u_n + 1", ["n", "1", "2", "3", "4", "5"], [
            ["u_n", "1", "3", "7", "15", "31"]]),
    ),
],
}
