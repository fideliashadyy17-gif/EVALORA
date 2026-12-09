"""Grade 2 (CP) — ABACUS Mental Math Competition, all five phases.

Range: numbers to 200 and to 1 000, place value, addition and subtraction with
and without exchanging, counting on and back, ordering. Each item asks for one
or two steps of reasoning in the child's own number range; the distractors are
the errors a 7-year-old really makes (ignoring the carry, subtracting the smaller
digit from the larger, reading 407 as 47, counting both ends when measuring a
gap). French items sit exactly where the published paper has French.
"""

from schema import Item, Phase

GRADE2: dict[str, Phase] = {}

GRADE2["elimination"] = Phase("CP", "elimination", [
    Item(
        aoc="number200", difficulty="easy", topic="Place value to 200",
        stem="Zara builds a number on her abacus: 1 bead on the hundreds rod, 4 beads on the tens rod and 7 beads on the ones rod. What number has she built?",
        answer="$147$", distractors=["$174$", "$417$", "$47$"],
        explanation="Each rod is worth ten times the rod on its right. Hundreds: $1\\times100=100$. Tens: $4\\times10=40$. Ones: $7$. The number is $100+40+7=147$. The tempting answer $174$ swaps the beads on the tens and ones rods, $417$ puts the single bead in the units place, and $47$ forgets the hundred bead altogether.",
        figure={"kind": "table", "version": 1, "title": "Beads on each rod", "columns": ["Hundreds", "Tens", "Ones"], "rows": [["1", "4", "7"]]},
    ),
    Item(
        aoc="number200", difficulty="easy", topic="Reading an abacus",
        stem="On an abacus the tens rod holds 13 beads and the ones rod holds 5 beads. What number do the beads show?",
        answer="$135$", distractors=["$18$", "$45$", "$1305$"],
        explanation="Each bead on the tens rod is worth 10, so 13 beads are worth $13\\times10=130$. Add the 5 ones: $130+5=135$. Adding $13+5=18$ treats the rods as ordinary counters, $45$ swaps the two rods, and $1305$ writes the rod counts side by side instead of exchanging ten tens for one hundred.",
    ),
    Item(
        aoc="number200", difficulty="easy", topic="Value of a digit",
        stem="In the number 174, what is the digit 7 worth?",
        answer="$70$", distractors=["$7$", "$700$", "$17$"],
        explanation="Read the places from the right: 4 is in the ones place, 7 is in the tens place, 1 is in the hundreds place. A digit in the tens place is worth ten times its face value, so $7\\times10=70$. The answer $7$ uses the face value and ignores the place, $700$ moves the digit one place to the left, and $17$ adds the hundreds digit to the tens digit.",
    ),
    Item(
        aoc="order", difficulty="easy", topic="Comparing numbers",
        stem="Quel est le plus grand de ces nombres ?",
        answer="$192$", distractors=["$129$", "$219$", "$91$"],
        explanation="On compare d'abord les centaines : $219$ et $192$ ont 2 centaines contre 1 pour $129$ ; $91$ n'a aucune centaine, donc il est le plus petit. Entre $219$ et $192$, les centaines sont égales, on compare alors les dizaines : $219$ a 2 dizaines et $192$ a 9 dizaines. Le plus grand est donc $192$. $219$ paraît plus grand parce qu'il contient un 9, mais ses dizaines ne valent que 2.",
    ),
    Item(
        aoc="add_carry", difficulty="easy", topic="Addition avec retenue",
        stem="Un panier contient 68 oranges et un autre en contient 47. Combien d'oranges y a-t-il en tout ?",
        answer="$115$", distractors=["$105$", "$151$", "$95$"],
        explanation="On additionne les unités : $8+7=15$, soit 1 dizaine et 5 unités ; on écrit 5 et on retient 1 dizaine. On additionne les dizaines : $6+4=10$ dizaines, plus la dizaine retenue, cela fait $11$ dizaines, c'est-à-dire 1 centaine et 1 dizaine. Le total est $115$. $105$ oublie la retenue, $151$ inverse les chiffres et $95$ perd une dizaine.",
        figure={"kind": "tape", "version": 1, "title": "Les deux paniers", "tapeRows": [{"label": "Oranges", "segments": [{"label": "68", "span": 68}, {"label": "47", "span": 47, "shade": True}]}]},
    ),
    Item(
        aoc="subtraction", difficulty="easy", topic="Subtraction by counting on",
        stem="Amina has 82 stickers and gives 37 to her brother. How many stickers does she have left?",
        answer="$45$", distractors=["$55$", "$119$", "$51$"],
        explanation="Count on from 37 to 82 in easy jumps: $37+3=40$, then $40+40=80$, then $80+2=82$. The jumps are $3+40+2=45$, so $82-37=45$ stickers are left. $55$ comes from working digit by digit as $8-3=5$ and $7-2=5$ without exchanging a ten; $119$ adds instead of subtracts; $51$ slips while exchanging the ten.",
    ),
    Item(
        aoc="number1000", difficulty="medium", topic="Partitioning to 1 000",
        stem="Which description of 506 is correct?",
        answer="$5$ hundreds, $0$ tens and $6$ ones",
        distractors=["$5$ hundreds, $6$ tens and $0$ ones", "$50$ tens and $6$ ones", "$5$ hundreds and $6$ tens"],
        explanation="The hundreds digit is 5, so the number holds $5\\times100=500$. The tens digit is 0, so there are no tens at all. The ones digit is 6. That is 5 hundreds, 0 tens and 6 ones, and $500+0+6=506$. Reading the digits out of order gives 5 hundreds, 6 tens and 0 ones, which is $560$; $50$ tens and $6$ ones is $500+6$, but it regroups the 0 tens into hundreds, so it is not the partition of 506 into its three places.",
    ),
    Item(
        aoc="count", difficulty="easy", topic="Rounding to the nearest hundred",
        stem="Quel nombre est le plus proche de 300 ?",
        answer="$298$", distractors=["$248$", "$352$", "$262$"],
        explanation="On mesure l'écart entre chaque nombre et 300 : $300-298=2$, $300-248=52$, $352-300=52$ et $300-262=38$. Le plus petit écart est 2, donc $298$ est le plus proche. $352$ paraît proche parce qu'il commence par 3, mais la centaine ne suffit pas : il faut compter l'écart.",
    ),
    Item(
        aoc="addition", difficulty="easy", topic="Missing addend",
        stem="Tom has some marbles. His friend gives him 26 more and now Tom has 75. How many marbles did Tom start with?",
        answer="$49$", distractors=["$101$", "$59$", "$51$"],
        explanation="The starting amount plus 26 equals 75, so the starting amount is $75-26$. Subtract the tens: $75-20=55$. Subtract the ones: $55-6=49$. Check by adding back: $49+26=75$. $101$ adds the two numbers instead of subtracting, $59$ loses a ten while exchanging, and $51$ is $75-24$.",
    ),
    Item(
        aoc="subtraction", difficulty="easy", topic="Subtraction across a ten",
        stem="A book has 143 pages. Kwame has read 96 pages. How many pages are left?",
        answer="$47$", distractors=["$57$", "$53$", "$239$"],
        explanation="For $143-96$ exchange one ten: the 4 tens become 3 tens and the ones become $13-6=7$. The tens are now $3-9$, so exchange one hundred: $13-9=4$ tens. The answer is $47$. Check: $96+47=143$. $57$ forgets the first exchange, $53$ subtracts $4-3$ in the wrong order, and $239$ adds instead of subtracts.",
    ),
    Item(
        aoc="order", difficulty="easy", topic="Ordering numbers",
        stem="Range ces nombres du plus petit au plus grand. Quel ordre est correct ? 187, 178, 218, 108",
        answer="$108,\\ 178,\\ 187,\\ 218$",
        distractors=["$108,\\ 187,\\ 178,\\ 218$", "$218,\\ 187,\\ 178,\\ 108$", "$178,\\ 108,\\ 187,\\ 218$"],
        explanation="On compare d'abord les centaines : $108$, $178$ et $187$ ont 1 centaine et $218$ en a 2, donc $218$ est le plus grand. Parmi les trois autres, on compare les dizaines : $108$ a 0 dizaine, $178$ en a 7 et $187$ en a 8. L'ordre croissant est donc $108,\\ 178,\\ 187,\\ 218$. Le deuxième choix inverse 178 et 187 en comparant les unités avant les dizaines.",
    ),
    Item(
        aoc="count", difficulty="easy", topic="Counting in steps",
        stem="Continue the pattern: 12, 17, 22, 27, ... What are the next two numbers?",
        answer="$32$ and $37$", distractors=["$28$ and $29$", "$33$ and $44$", "$37$ and $47$"],
        explanation="Find the step between neighbours: $17-12=5$, $22-17=5$ and $27-22=5$. The rule is add 5 each time, so after 27 comes $27+5=32$, then $32+5=37$. Counting on by 1 gives 28 and 29, the third choice changes the step partway, and the fourth jumps by 10.",
    ),
    Item(
        aoc="sub_carry", difficulty="medium", topic="Deux soustractions successives",
        stem="Imen a 90 crayons. Elle donne 23 crayons au groupe A et 18 crayons au groupe B. Combien de crayons lui reste-t-il ?",
        answer="$49$", distractors=["$31$", "$67$", "$59$"],
        explanation="On commence par réunir ce qui est donné : $23+18=41$ crayons. On retire ensuite ce total de 90 : $90-41=49$. Il reste donc 49 crayons. $67$ ne retire que les 23 crayons et oublie le groupe B, $31$ se trompe sur la retenue des dizaines et $59$ perd une dizaine en soustrayant les unités d'abord.",
    ),
    Item(
        aoc="addition", difficulty="easy", topic="Bridging the next hundred",
        stem="Which sum is exactly 200?",
        answer="$128+72$", distractors=["$128+78$", "$172+72$", "$128+27$"],
        explanation="Complete the next hundred first: from 128 you need $200-128=72$, so $128+72=200$. Check the others: $128+78=206$, $172+72=244$ and $128+27=155$. Comparing only the tens column ($20+70=90$, so 12 tens and 7 tens) shows at once that only the first pair fills the second hundred exactly.",
        figure={"kind": "double_number_line", "version": 1, "title": "De 128 à 200", "lines": [
            {"label": "add", "unit": "", "max": 210, "ticks": [{"at": 128, "label": "128"}, {"at": 200, "label": "200"}]},
            {"label": "add", "unit": "", "max": 210, "ticks": [{"at": 128, "label": "128"}, {"at": 206, "label": "206"}]},
        ]},
    ),
    Item(
        aoc="number1000", difficulty="easy", topic="Number after and before",
        stem="Quel nombre vient juste après 399 et juste avant 401 ?",
        answer="$400$", distractors=["$401$", "$390$", "$410$"],
        explanation="Compter un de plus à partir de 399 donne $399+1=400$, et $400+1=401$ : le nombre 400 se trouve donc bien entre 399 et 401. $401$ est le nombre qui suit 400, $390$ a déjà été dépassé et $410$ saute dix nombres.",
    ),
    Item(
        aoc="number1000", difficulty="medium", topic="Exchanging ten tens",
        stem="An abacus shows 2 beads on the hundreds rod, 13 beads on the tens rod and 4 beads on the ones rod. What number is shown?",
        answer="$334$", distractors=["$234$", "$350$", "$344$"],
        explanation="Thirteen tens are worth $130$, and $130+4=134$ for the two lower rods; the two hundreds add $200$, so the number is $334$. This is the same as exchanging ten tens for one more hundred: 13 tens are 1 hundred and 3 tens, which gives 3 hundreds, 3 tens and 4 ones. $234$ keeps the 13 without exchanging, $350$ exchanges but drops the 4 ones, and $344$ leaves 4 tens instead of 3.",
    ),
    Item(
        aoc="number1000", difficulty="medium", topic="Greatest number from given digits",
        stem="Avec les chiffres 3, 0 et 5, chacun utilisé une seule fois, quel est le plus grand nombre que l'on peut écrire ?",
        answer="$530$", distractors=["$503$", "$350$", "$505$"],
        explanation="Pour obtenir le plus grand nombre, on place le plus grand chiffre dans les centaines : le 5. Il reste 3 et 0 ; on met le plus grand des deux dans les dizaines, donc le 3, et le 0 dans les unités. On obtient $530$. $503$ gaspille la place des dizaines avec un 0, $350$ met 3 dans les centaines et $505$ utilise deux fois le 5.",
    ),
    Item(
        aoc="addition", difficulty="easy", topic="Adding a round hundred",
        stem="How much is $243+100$?",
        answer="$343$", distractors=["$253$", "$344$", "$443$"],
        explanation="Adding one hundred changes only the hundreds digit, because a hundred is worth exactly one bead on the hundreds rod: $2+1=3$ hundreds. The tens and ones stay as they are, so $243+100=343$. $253$ adds ten instead of a hundred, $344$ sends the 100 into the tens column, and $443$ adds two hundreds.",
    ),
    Item(
        aoc="sub_no_carry", difficulty="easy", topic="Mesurer un écart",
        stem="Un trajet en bus commence au repère 128 km et se termine au repère 205 km. Quelle distance le bus a-t-il parcourue ?",
        answer="$77$ km", distractors=["$87$ km", "$133$ km", "$333$ km"],
        explanation="La distance parcourue est l'écart entre les deux repères : $205-128$. On avance de 128 à 200, soit $72$, puis de 200 à 205, soit $5$. L'écart total est $72+5=77$ km. $133$ additionne les deux repères, $87$ se trompe en passant les dizaines et $333$ inverse des chiffres.",
    ),
    Item(
        aoc="number200", difficulty="easy", topic="Even and odd",
        stem="Which of these numbers is even?",
        answer="$138$", distractors=["$173$", "$181$", "$107$"],
        explanation="A number is even when it can be shared into two equal whole groups, and that happens exactly when its last digit is 0, 2, 4, 6 or 8. The last digit of 138 is 8, so 138 is even. The other numbers end in 3, 1 and 7, so they are odd.",
    ),
])

GRADE2["quarter_final"] = Phase("CP", "quarter_final", [
    Item(
        aoc="addition", difficulty="medium", topic="Two-step subtraction from tens",
        stem="A shopkeeper has 4 boxes of 10 pencils and 6 loose pencils. She sells 2 boxes and 9 loose pencils. How many pencils does she have left?",
        answer="$17$", distractors=["$27$", "$23$", "$19$"],
        explanation="Start from the total: $4$ boxes of ten is $40$, plus 6 loose pencils gives $46$. Sold: 2 boxes is $20$, plus 9 loose pencils gives $29$. Left: $46-29=17$. $27$ forgets to take the 9 loose pencils into account, $23$ subtracts 23 instead of 29, and $19$ mixes up the loose pencils.",
    ),
    Item(
        aoc="count", difficulty="medium", topic="Continuing a step pattern",
        stem="The pattern 4, 9, 14, 19, ... continues in the same way. What is the 10th number?",
        answer="$49$", distractors=["$45$", "$44$", "$54$"],
        explanation="The step is $9-4=5$. The first number is 4 and to reach the 10th you take 9 steps: $4+9\\times5=4+45=49$. $45$ forgets to add the starting 4, $44$ counts only 8 steps, and $54$ takes 10 steps instead of 9.",
    ),
    Item(
        aoc="add_no_carry", difficulty="medium", topic="Deux étapes : descentes et montées",
        stem="Un bus part avec 64 passagers. Au premier arrêt, 18 passagers descendent et 9 montent. Combien de passagers y a-t-il dans le bus après cet arrêt ?",
        answer="$55$", distractors=["$73$", "$37$", "$46$"],
        explanation="On retire d'abord ceux qui descendent : $64-18=46$. On ajoute ensuite ceux qui montent : $46+9=55$. Il y a donc 55 passagers. $73$ ajoute 18 et 9 au lieu de les traiter séparément, $37$ soustrait 9 en plus et $46$ oublie simplement ceux qui montent.",
    ),
    Item(
        aoc="order", difficulty="medium", topic="Ranger avec des nombres de tailles différentes",
        stem="Range ces nombres du plus petit au plus grand : 305, 350, 30, 53. Quel ordre est correct ?",
        answer="$30,\\ 53,\\ 305,\\ 350$",
        distractors=["$30,\\ 53,\\ 350,\\ 305$", "$305,\\ 350,\\ 53,\\ 30$", "$53,\\ 30,\\ 305,\\ 350$"],
        explanation="On compare le nombre de chiffres : $30$ et $53$ ont deux chiffres, $305$ et $350$ en ont trois, donc les nombres à deux chiffres sont les plus petits. Entre $30$ et $53$, $30<53$. Entre $305$ et $350$, les centaines sont égales et $305$ a 0 dizaine contre 5, donc $305<350$. L'ordre est $30,\\ 53,\\ 305,\\ 350$.",
    ),
    Item(
        aoc="subtraction", difficulty="medium", topic="Subtracting a round number",
        stem="What is $1\\,000-250$?",
        answer="$750$", distractors=["$850$", "$650$", "$1\\,250$"],
        explanation="Subtract in two friendly steps: $1\\,000-200=800$, then $800-50=750$. Check by adding back: $750+250=1\\,000$. $850$ subtracts only 150, $650$ subtracts 350 and $1\\,250$ adds instead of subtracts.",
    ),
    Item(
        aoc="sub_carry", difficulty="medium", topic="Mesurer une longueur restante",
        stem="Une corde mesure 148 cm. On en coupe 59 cm. Quelle longueur de corde reste-t-il ?",
        answer="$89$ cm", distractors=["$99$ cm", "$207$ cm", "$91$ cm"],
        explanation="Il faut calculer $148-59$. On retire 50 : $148-50=98$. On retire encore 9 : $98-9=89$ cm. Vérification : $89+59=148$. $207$ additionne au lieu de soustraire, $99$ oublie de retirer les 9 unités et $91$ se trompe de 2 en passant la dizaine.",
    ),
    Item(
        aoc="count", difficulty="medium", topic="Compter de 6 en 6",
        stem="Zara compte de 6 en 6 : 6, 12, 18, 24, ... Quel est le 9e nombre qu'elle dit ?",
        answer="$54$", distractors=["$48$", "$60$", "$42$"],
        explanation="Chaque nombre est 6 de plus que le précédent. Le 9e nombre vaut donc $9\\times6=54$ : 6, 12, 18, 24, 30, 36, 42, 48, 54. $48$ est le 8e nombre et $42$ le 7e : ils comptent un cran trop tôt. $60$ serait le 10e nombre.",
    ),
    Item(
        aoc="number1000", difficulty="easy", topic="Comparing three-digit numbers",
        stem="Which number is greater, 486 or 468?",
        answer="$486$", distractors=["$468$", "They are equal", "$864$"],
        explanation="Both numbers have the same hundreds digit, 4, so compare the tens: 486 has 8 tens and 468 has 6 tens. Since $8>6$, $486$ is greater. The order of the last two digits does not make the numbers equal, and $864$ is a different number made of the same digits.",
    ),
    Item(
        aoc="subtraction", difficulty="medium", topic="Money change",
        stem="I have 200 F. I buy a book for 135 F and a pen for 45 F. How much money do I have left?",
        answer="$20$ F", distractors=["$30$ F", "$120$ F", "$25$ F"],
        explanation="Add the two prices: $135+45=180$ F. Subtract from 200: $200-180=20$ F left. $30$ F comes from subtracting only the book, $120$ F from subtracting only the pen, and $25$ F from a slip while completing 180 to 200.",
    ),
    Item(
        aoc="add_carry", difficulty="medium", topic="Addition en situation",
        stem="Dans une boîte, il y a 45 crayons rouges et 38 crayons bleus. Combien de crayons y a-t-il en tout ?",
        answer="$83$", distractors=["$73$", "$93$", "$713$"],
        explanation="On additionne les unités : $5+8=13$, soit 1 dizaine et 3 unités ; on écrit 3 et on retient 1 dizaine. On additionne les dizaines : $4+3=7$, plus la retenue, cela fait $8$ dizaines. Le total est $83$. $73$ oublie la retenue, $93$ retient une dizaine de trop et $713$ juxtapose les chiffres au lieu d'additionner.",
    ),
    Item(
        aoc="sub_carry", difficulty="hard", topic="Trois étapes en contexte",
        stem="Un fermier a 125 œufs. Il en casse 17 et en vend 68. Combien d'œufs lui reste-t-il ?",
        answer="$40$", distractors=["$74$", "$57$", "$50$"],
        explanation="On réunit les œufs perdus : $17+68=85$. On les retire du stock : $125-85=40$. Il reste 40 œufs. $74$ ne retire que les œufs vendus, $57$ ne retire que les œufs cassés et $50$ se trompe de 10 dans la dernière soustraction.",
    ),
    Item(
        aoc="number1000", difficulty="hard", topic="Regrouping on the abacus",
        stem="An abacus shows 1 bead on the hundreds rod, 15 beads on the tens rod and 3 beads on the ones rod. What number is shown?",
        answer="$253$", distractors=["$153$", "$163$", "$235$"],
        explanation="Fifteen tens are worth $15\\times10=150$, so the tens rod alone is worth more than one hundred. The number is $100+150+3=253$, which is also 2 hundreds, 5 tens and 3 ones after exchanging ten tens for a hundred. $153$ keeps the 15 without exchanging, $163$ exchanges but keeps 6 tens, and $235$ swaps the tens and ones counts.",
    ),
    Item(
        aoc="count", difficulty="medium", topic="Counting back in tens",
        stem="Starting from 100, how many tens must I remove to reach 40?",
        answer="$6$ tens", distractors=["$4$ tens", "$7$ tens", "$60$ tens"],
        explanation="Each ten removed lowers the number by 10. The gap is $100-40=60$, and $60$ is $6$ tens, so six tens must be removed. Check: $100-10-10-10-10-10-10=40$. $4$ tens would stop at 60, $7$ tens would go below 40, and $60$ is the size of the gap, not the number of tens.",
    ),
    Item(
        aoc="place_value", difficulty="medium", topic="Chiffre des dizaines",
        stem="Dans le nombre 278, quel est le chiffre des dizaines ?",
        answer="$7$", distractors=["$2$", "$8$", "$27$"],
        explanation="On lit les rangs en partant de la droite : 8 est le chiffre des unités, 7 celui des dizaines, 2 celui des centaines. Le chiffre des dizaines est donc 7, et il vaut en réalité $7\\times10=70$. $2$ est le chiffre des centaines, $8$ celui des unités et $27$ n'est pas un chiffre.",
    ),
    Item(
        aoc="addition", difficulty="medium", topic="Adding in a shop",
        stem="A school tuck shop sells 4 bottles of juice at 25 F each and 3 packets of biscuits at 15 F each. How much money does the shop take?",
        answer="145 F", distractors=["160 F", "135 F", "85 F"],
        explanation="Start with the juice: $4\times25=100$ F. Then the biscuits: $3\times15=45$ F. Add the two amounts: $100+45=145$ F. 160 F comes from charging five bottles, 135 F from charging only two packets of biscuits, and 85 F from adding the prices without multiplying.",
    ),
    Item(
        aoc="number200", difficulty="easy", topic="Odd and even",
        stem="Which of these numbers is odd?",
        answer="$137$", distractors=["$48$", "$62$", "$90$"],
        explanation="An odd number cannot be shared into two equal whole groups, and its last digit is 1, 3, 5, 7 or 9. The last digit of 137 is 7, so 137 is odd. The other numbers end in 8, 2 and 0, which are all even endings.",
    ),
    Item(
        aoc="place_value", difficulty="hard", topic="Building a number from clues",
        stem="A number has 4 hundreds, twice as many tens as hundreds, and 3 ones. What is the number?",
        answer="$483$", distractors=["$443$", "$843$", "$438$"],
        explanation="The tens digit is twice the hundreds digit: $2\\times4=8$. With 4 hundreds, 8 tens and 3 ones the number is $400+80+3=483$. $443$ doubles nothing, $843$ puts the 8 in the hundreds place, and $438$ swaps the tens and ones digits.",
    ),
    Item(
        aoc="number1000", difficulty="medium", topic="Nombre juste avant",
        stem="Quel nombre vient juste avant 700 ?",
        answer="$699$", distractors=["$701$", "$690$", "$600$"],
        explanation="Le nombre juste avant 700 s'obtient en retirant 1 : $700-1=699$. $701$ est le nombre juste après, $690$ recule de dix et $600$ recule de cent.",
    ),
    Item(
        aoc="addition", difficulty="medium", topic="Missing part of a hundred",
        stem="Two numbers add up to 100. One of them is 37. What is the other one?",
        answer="$63$", distractors=["$73$", "$53$", "$137$"],
        explanation="The other number is $100-37$. Subtract the tens first: $100-30=70$. Then subtract the ones: $70-7=63$. Check: $37+63=100$. $73$ is $100-27$, $53$ subtracts ten too many, and $137$ adds the numbers.",
    ),
    Item(
        aoc="order", difficulty="easy", topic="Plus petit nombre",
        stem="Quel est le plus petit de ces nombres ? 128, 182, 218, 108",
        answer="$108$", distractors=["$128$", "$182$", "$218$"],
        explanation="Tous ces nombres ont trois chiffres ; on compare donc les centaines. $218$ a 2 centaines : c'est le plus grand. Les trois autres ont 1 centaine, on compare leurs dizaines : $108$ a 0 dizaine, $128$ en a 2 et $182$ en a 8. Le plus petit est donc $108$.",
    ),
])

GRADE2["semi_final"] = Phase("CP", "semi_final", [
    Item(
        aoc="number1000", difficulty="medium", topic="Place value with a zero",
        stem="What is the value of the digit 0 in the number 407?",
        answer="It means there are no tens, and the number is worth $400+7$",
        distractors=["It means the number is worth 47", "It means the number is worth $4\\,070$", "It has no value at all, so the number is 47 hundreds"],
        explanation="The digits of 407 are 4 hundreds, 0 tens and 7 ones, so the number is $400+0+7=407$. The zero holds the tens place open: without it the digits 4 and 7 would slide into the tens and ones places and read as 47. It is a real placeholder, not an empty space, and it does not add a place at the end either.",
    ),
    Item(
        aoc="subtraction", difficulty="hard", topic="Trouver un nombre de départ",
        stem="Un nombre diminué de 38 donne 47. Quel est ce nombre ?",
        answer="$85$", distractors=["$9$", "$75$", "$95$"],
        explanation="Si retirer 38 donne 47, alors le nombre de départ est $47+38$. On additionne les unités : $7+8=15$, on écrit 5 et on retient 1 dizaine. On additionne les dizaines : $4+3+1=8$. Le nombre est $85$. Vérification : $85-38=47$. $9$ soustrait au lieu d'additionner, $75$ oublie la retenue et $95$ retient une dizaine de trop.",
    ),
    Item(
        aoc="addition", difficulty="medium", topic="Completing to the next hundred",
        stem="What must be added to 268 to reach 300?",
        answer="$32$", distractors=["$42$", "$132$", "$22$"],
        explanation="The gap to the next hundred is $300-268$. Subtract 200: $100-68=32$. So $268+32=300$. $42$ overshoots to 310, $132$ would give 400, and $22$ stops at 290.",
    ),
    Item(
        aoc="add_carry", difficulty="hard", topic="Somme de trois nombres",
        stem="Un libraire reçoit 148 livres lundi, 96 livres mardi et 57 livres mercredi. Combien de livres a-t-il reçus en trois jours ?",
        answer="$301$", distractors=["$291$", "$311$", "$244$"],
        explanation="On additionne d'abord les deux premiers jours : $148+96=244$. On ajoute ensuite mercredi : $244+57=301$. Vérification par les unités : $8+6+7=21$, on écrit 1 et on retient 2 dizaines ; $4+9+5+2=20$ dizaines, on écrit 0 et on retient 2 centaines ; $1+2=3$ centaines. Le total est $301$. $291$ perd une dizaine, $311$ retient une dizaine de trop et $244$ oublie mercredi.",
    ),
    Item(
        aoc="number1000", difficulty="medium", topic="Rounding to the nearest ten",
        stem="Which number rounds to 350 when rounded to the nearest ten?",
        answer="$347$", distractors=["$344$", "$356$", "$341$"],
        explanation="Rounding to the nearest ten keeps the tens digit and looks at the ones digit: 0–4 rounds down, 5–9 rounds up. $347$ has ones digit 7, so it rounds up to 350. $344$ rounds down to 340, $356$ rounds up to 360, and $341$ rounds down to 340.",
    ),
    Item(
        aoc="sub_carry", difficulty="medium", topic="Différence entre deux nombres",
        stem="Quelle est la différence entre 402 et 178 ?",
        answer="$224$", distractors=["$234$", "$324$", "$280$"],
        explanation="On calcule $402-178$. On retire 100 : $302$. On retire 70 : $232$. On retire 8 : $224$. Vérification : $224+178=402$. $234$ retire 168, $324$ retire seulement 78 et $280$ arrondit 178 à 122, ce qui n'est pas la différence exacte.",
    ),
    Item(
        aoc="count", difficulty="medium", topic="Pattern with two rules",
        stem="The pattern goes 2, 4, 8, 16, ... doubling each time. What is the next number?",
        answer="$32$", distractors=["$18$", "$24$", "$64$"],
        explanation="Each number is twice the one before: $2\\times2=4$, $4\\times2=8$, $8\\times2=16$. The next number is $16\\times2=32$. $18$ adds 2 as if the rule were adding, $24$ adds 8, and $64$ doubles twice.",
    ),
    Item(
        aoc="addition", difficulty="easy", topic="Column addition check",
        stem="Which calculation is correct?",
        answer="$356+27=383$", distractors=["$356+27=373$", "$356+27=323$", "$356+27=683$"],
        explanation="Add the ones: $6+7=13$, write 3 and carry 1 ten. Add the tens: $5+2+1=8$ tens. The hundreds stay at 3, so $356+27=383$. $373$ forgets the carried ten, $323$ subtracts the 27 in the tens column, and $683$ adds a hundred that was never there.",
    ),
    Item(
        aoc="sub_no_carry", difficulty="hard", topic="Deux étapes : reste après deux ventes",
        stem="Une boulangère a préparé 300 pains. Elle en vend 128 le matin et 97 l'après-midi. Combien de pains reste-t-il le soir ?",
        answer="$75$", distractors=["$85$", "$175$", "$65$"],
        explanation="On réunit les pains vendus : $128+97=225$. On les retire de la production : $300-225=75$ pains. $175$ ne retire que la vente du matin, $85$ se trompe de 10 dans la dernière soustraction et $65$ retire 235 au lieu de 225.",
    ),
    Item(
        aoc="number200", difficulty="medium", topic="Ordering with a repeated digit",
        stem="These numbers all use the digits 2, 5 and 8 once: 258, 285, 528, 582, 825, 852. Which is the second greatest?",
        answer="$825$", distractors=["$852$", "$582$", "$528$"],
        explanation="Order by place value, starting with the hundreds: 8 hundreds gives the largest two numbers, 5 hundreds the next two, 2 hundreds the smallest two. Among 825 and 852, compare the tens: 852 has 5 tens and 825 has 2 tens, so 852 is greatest and 825 is second. $582$ is only third because it has 5 hundreds.",
    ),
    Item(
        aoc="sub_carry", difficulty="medium", topic="Écart entre deux quantités",
        stem="Dans la classe A il y a 63 élèves, dans la classe B il y en a 48. Combien d'élèves la classe A a-t-elle de plus ?",
        answer="$15$", distractors=["$115$", "$25$", "$11$"],
        explanation="On cherche l'écart : $63-48$. On retire 40 : $23$. On retire 8 : $15$. La classe A a 15 élèves de plus, car $48+15=63$. $115$ additionne les deux effectifs, $25$ oublie de retirer les unités et $11$ se trompe en passant la dizaine.",
    ),
    Item(
        aoc="addition", difficulty="hard", topic="Adding three two-digit numbers",
        stem="What is $47+38+26$?",
        answer="$111$", distractors=["$101$", "$121$", "$95$"],
        explanation="Add the tens: $40+30+20=90$. Add the ones: $7+8+6=21$. Together $90+21=111$. Doing it in columns: ones give 21, write 1 carry 2; tens give $4+3+2+2=11$ tens, write 1 carry 1 hundred, so the total is $111$. $101$ drops the carried ten, $121$ carries one too many, and $95$ drops the final 16.",
    ),
    Item(
        aoc="count", difficulty="medium", topic="Nombres pairs dans une suite",
        stem="Combien y a-t-il de nombres pairs entre 10 et 30 inclus ?",
        answer="$11$", distractors=["$10$", "$12$", "$9$"],
        explanation="Les nombres pairs de 10 à 30 sont 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30. On les compte : il y en a 11. On peut aussi calculer $(30-10)\\div2+1=10+1=11$ : le $+1$ compte les deux extrémités. $10$ oublie une borne, $12$ compte un nombre impair en trop et $9$ oublie les deux extrémités.",
    ),
    Item(
        aoc="number1000", difficulty="hard", topic="A number between two hundreds",
        stem="I am a number greater than 250 and less than 260. My ones digit is 4. What number am I?",
        answer="$254$", distractors=["$264$", "$244$", "$284$"],
        explanation="The number must have 2 hundreds and 5 tens to lie between 250 and 260. Its ones digit is 4, so the number is $254$. Check: $250<254<260$. $264$ is above 260, $244$ is below 250, and $284$ has 8 tens.",
    ),
    Item(
        aoc="add_carry", difficulty="medium", topic="Compléter un total",
        stem="J'ai déjà 68 timbres. Combien de timbres dois-je encore acheter pour en avoir 150 ?",
        answer="$82$", distractors=["$92$", "$72$", "$218$"],
        explanation="Il faut compléter 68 jusqu'à 150 : $150-68$. On complète d'abord jusqu'à 70, soit $2$, puis de 70 à 150, soit $80$. Le total à acheter est $2+80=82$. Vérification : $68+82=150$. $92$ dépasse de 10, $72$ oublie les unités et $218$ additionne les deux nombres.",
    ),
    Item(
        aoc="subtraction", difficulty="hard", topic="Two subtractions with exchange",
        stem="A tank holds 500 litres. 176 litres are used on Monday and 149 litres on Tuesday. How many litres are left?",
        answer="$175$ litres", distractors=["$185$ litres", "$275$ litres", "$325$ litres"],
        explanation="Add what was used: $176+149=325$ litres. Subtract from the tank: $500-325=175$ litres. $325$ is the amount used, not what is left; $275$ subtracts only Monday's use; $185$ slips by ten in the final subtraction.",
    ),
    Item(
        aoc="number1000", difficulty="medium", topic="Comparer des nombres",
        stem="Quel nombre est compris entre 489 et 512 ?",
        answer="$499$", distractors=["$479$", "$521$", "$589$"],
        explanation="$499$ a 4 centaines et 9 dizaines, donc il est plus grand que 489 et plus petit que 500, lui-même plus petit que 512. $479$ est inférieur à 489, $521$ est supérieur à 512 et $589$ aussi. Un seul nombre se trouve donc dans l'intervalle.",
    ),
    Item(
        aoc="number200", difficulty="easy", topic="Ten more, ten less",
        stem="What is 10 less than 173?",
        answer="$163$", distractors=["$172$", "$183$", "$73$"],
        explanation="Subtracting ten lowers only the tens digit, because ten is one step down the tens rod: $7-1=6$ tens. The hundreds and ones stay, so $173-10=163$. $172$ subtracts one unit, $183$ adds ten, and $73$ removes a hundred instead.",
    ),
    Item(
        aoc="number1000", difficulty="medium", topic="Halfway between two numbers",
        stem="Which number lies exactly halfway between 340 and 400?",
        answer="$370$", distractors=["$360$", "$380$", "$390$"],
        explanation="The halfway point is the mean of the two ends: add them and halve, $(340+400)\div2=740\div2=370$. Check the gaps: $370-340=30$ and $400-370=30$, equal on both sides. $360$ and $380$ sit 20 away from one end and 40 from the other, and $390$ is only 10 from 400.",
    ),
    Item(
        aoc="sub_carry", difficulty="competition", topic="Two constraints at once",
        stem="A bag holds 240 marbles. I take out 3 tens of them, then put back 4 single marbles. How many marbles are in the bag now?",
        answer="$214$", distractors=["$274$", "$204$", "$243$"],
        explanation="Taking out 3 tens means taking out 30: $240-30=210$. Putting back 4 single marbles gives $210+4=214$ marbles. $274$ adds the 30 instead of removing it, $204$ forgets the 4 marbles put back, and $243$ treats 3 tens as 3 single units.",
    ),
])

GRADE2["final"] = Phase("CP", "final", [
    Item(
        aoc="number1000", difficulty="hard", topic="Place value reasoning",
        stem="In the number 1 704, what is the digit 7 worth?",
        answer="$700$", distractors=["$70$", "$7\\,000$", "$704$"],
        explanation="Reading from the right: 4 is ones, 0 is tens, 7 is hundreds, 1 is thousands. A digit in the hundreds place is worth a hundred times its face value, so $7\\times100=700$. $70$ puts the digit one place too far right, $7\\,000$ one place too far left, and $704$ adds the rest of the number instead of giving the value of one digit.",
    ),
    Item(
        aoc="sub_carry", difficulty="hard", topic="Problème à trois étapes",
        stem="Un magasin reçoit 450 cahiers. Il en vend 128 le premier jour et 97 le deuxième jour. Combien de cahiers lui reste-t-il ?",
        answer="$225$", distractors=["$235$", "$325$", "$215$"],
        explanation="On réunit les ventes : $128+97=225$. On les retire du stock : $450-225=225$ cahiers restants. Vérification : $225+225=450$. $235$ se trompe de 10 dans l'addition des ventes, $325$ ne retire que la première vente et $215$ retire 235 au lieu de 225.",
    ),
    Item(
        aoc="addition", difficulty="hard", topic="Missing addend in three parts",
        stem="Three numbers add up to 500. Two of them are 168 and 197. What is the third?",
        answer="$135$", distractors=["$145$", "$235$", "$365$"],
        explanation="Add the two known numbers: $168+197=365$. The third number is $500-365=135$. Check: $168+197+135=500$. $145$ makes the total 510, $235$ is $400-165$, and $365$ is the sum of the two known numbers, not the missing one.",
    ),
    Item(
        aoc="order", difficulty="hard", topic="Classement avec des contraintes",
        stem="Range ces nombres du plus grand au plus petit : 908, 890, 980, 809. Quel ordre est correct ?",
        answer="$980,\\ 908,\\ 890,\\ 809$",
        distractors=["$980,\\ 908,\\ 809,\\ 890$", "$908,\\ 980,\\ 890,\\ 809$", "$890,\\ 908,\\ 980,\\ 809$"],
        explanation="Les quatre nombres ont 9 centaines, sauf $890$ et $809$ qui ont 8 centaines : ces deux-là sont donc les plus petits. Parmi $980$ et $908$, on compare les dizaines : $980$ en a 8 et $908$ en a 0, donc $980>908$. Parmi $890$ et $809$, $890$ a 9 dizaines contre 0, donc $890>809$. L'ordre décroissant est $980,\\ 908,\\ 890,\\ 809$."
    ),
    Item(
        aoc="number200", difficulty="hard", topic="Two clues, one number",
        stem="A two-digit number is a multiple of 10 when 6 is added. Its tens digit is 7. Which number is it?",
        answer="$74$", distractors=["$73$", "$76$", "$84$"],
        explanation="$74+6=80$, and 80 is a multiple of 10. Check the tens digit: 74 has 7 tens, which matches. $73+6=79$ is not a multiple of ten, $76+6=82$ is not either, and $84+6=90$ is a multiple of ten but its tens digit is 8, not 7.",
    ),
    Item(
        aoc="add_carry", difficulty="hard", topic="Somme de nombres à trois chiffres",
        stem="Une école commande 275 stylos en septembre et 168 en octobre. Combien de stylos a-t-elle commandés au total ?",
        answer="$443$", distractors=["$333$", "$453$", "$433$"],
        explanation="On additionne les unités : $5+8=13$, on écrit 3 et on retient 1 dizaine. On additionne les dizaines : $7+6+1=14$, on écrit 4 et on retient 1 centaine. On additionne les centaines : $2+1+1=4$. Le total est $443$. $333$ oublie les deux retenues, $453$ retient une dizaine de trop et $433$ perd la retenue des dizaines.",
    ),
    Item(
        aoc="subtraction", difficulty="hard", topic="Comparing two differences",
        stem="Which difference is greater: $600-247$ or $500-138$?",
        answer="$500-138$", distractors=["$600-247$", "The two differences are equal", "$600-247$ is greater by 9"],
        explanation="Compute both: $600-247=353$ (since $353+247=600$) and $500-138=362$ (since $362+138=500$). Compare: $362>353$, so $500-138$ is greater by $362-353=9$. The two numbers being subtracted are not the ones compared; the results decide.",
    ),
    Item(
        aoc="addition", difficulty="hard", topic="Compléter à 1 000",
        stem="Combien faut-il ajouter à 638 pour obtenir 1 000 ?",
        answer="$362$", distractors=["$372$", "$462$", "$352$"],
        explanation="On complète 638 jusqu'à 1 000 : d'abord jusqu'à 700, soit $62$, puis de 700 à 1 000, soit $300$. Le total est $62+300=362$. Vérification : $638+362=1\\,000$. $372$ dépasse de 10, $462$ retient une centaine de trop et $352$ se trompe de 10 dans la complétion à 700.",
    ),
    Item(
        aoc="number1000", difficulty="hard", topic="Number patterns with a change",
        stem="Look at this pattern: 5, 10, 20, 40, ... Each number is double the one before. What is the 7th number?",
        answer="$320$", distractors=["$160$", "$280$", "$80$"],
        explanation="Continue by doubling: 5, 10, 20, 40, 80, 160, 320. The 7th number is 320. $160$ is only the 6th number, $280$ adds a fixed 60 instead of doubling, and $80$ is the 5th number.",
    ),
    Item(
        aoc="sub_carry", difficulty="competition", topic="Problème de monnaie à deux achats",
        stem="Maman part avec 1 000 F. Elle achète du riz à 475 F et du savon à 225 F. Combien lui reste-t-il ?",
        answer="$300$", distractors=["$400$", "$200$", "$700$"],
        explanation="On additionne les deux achats : $475+225=700$ F. On retire ce total de 1 000 F : $1\\,000-700=300$ F. $700$ est la somme dépensée, pas ce qui reste ; $400$ se trompe de 100 dans la soustraction et $200$ arrondit 475 à 500 puis oublie le savon.",
    ),
    Item(
        aoc="number200", difficulty="hard", topic="Comparing products of beads",
        stem="On an abacus, rod A holds 9 beads in the tens place and rod B holds 2 beads in the hundreds place. How many more is B worth than A?",
        answer="$110$", distractors=["$190$", "$290$", "$20$"],
        explanation="Rod A is worth $9\\times10=90$ and rod B is worth $2\\times100=200$. The difference is $200-90=110$. $20$ compares the bead counts instead of their values, $190$ subtracts 10 instead of 90, and $290$ adds the two values.",
    ),
    Item(
        aoc="addition", difficulty="hard", topic="Somme de trois nombres proches de 100",
        stem="Calcule $98+99+97$.",
        answer="$294$", distractors=["$284$", "$304$", "$292$"],
        explanation="On remarque que chaque nombre est proche de 100 : $98+99+97=(100-2)+(100-1)+(100-3)=300-6=294$. $304$ ajoute 4 au lieu de retirer 6, $284$ retire 16 et $292$ retire 8 au lieu de 6.",
    ),
    Item(
        aoc="subtraction", difficulty="hard", topic="Two-step difference",
        stem="A library has 800 books. It lends 265 books and then receives 140 new books. How many books does it have now?",
        answer="$675$", distractors=["$395$", "$535$", "$685$"],
        explanation="After lending: $800-265=535$. After receiving: $535+140=675$. $395$ subtracts 265 and 140 both, $535$ stops after the lending, and $685$ slips by ten in the addition.",
    ),
    Item(
        aoc="count", difficulty="competition", topic="Cercles autour d'un nombre",
        stem="Starting at 250, I count on in steps of 50. Which number do I say fourth?",
        answer="$400$", distractors=["$350$", "$450$", "$200$"],
        explanation="The counting goes 250 (first), 300 (second), 350 (third), 400 (fourth). The fourth number is $250+3\\times50=400$: three steps, because the starting number is already the first. $350$ is the third number, $450$ the fifth, and $200$ counts backwards.",
    ),
    Item(
        aoc="add_carry", difficulty="competition", topic="Problème de partage inégal",
        stem="Deux amis se partagent 360 billes. Le premier en reçoit 40 de plus que le second. Combien de billes le second reçoit-il ?",
        answer="$160$", distractors=["$200$", "$180$", "$120$"],
        explanation="On retire d'abord les 40 billes qui font la différence : $360-40=320$. Il reste deux parts égales, donc $320\\div2=160$ billes pour le second. Le premier en reçoit $160+40=200$. Vérification : $160+200=360$. $200$ est la part du premier, $180$ coupe la différence en deux et $120$ retire 120 au lieu de 40.",
    ),
    Item(
        aoc="number1000", difficulty="hard", topic="Le nombre caché derrière un zéro",
        stem="Écris le nombre qui a 6 centaines, 0 dizaine et 9 unités.",
        answer="$609$", distractors=["$69$", "$690$", "$906$"],
        explanation="6 centaines valent 600, 0 dizaine vaut 0 et 9 unités valent 9 : le nombre est $600+0+9=609$. Le zéro est indispensable pour garder la place des dizaines. $69$ perd la place des dizaines, $690$ met 9 dans les dizaines et $906$ inverse centaines et unités.",
    ),
    Item(
        aoc="order", difficulty="hard", topic="Voisins d'un nombre dans une liste",
        stem="Voici une liste : 214, 241, 412, 421, 124. Quel est le troisième nombre en partant du plus petit ?",
        answer="$241$", distractors=["$214$", "$412$", "$124$"],
        explanation="On range du plus petit au plus grand : $124$ (1 centaine), puis $214$ et $241$ (2 centaines, $214<241$ car 1 dizaine contre 4), puis $412$ et $421$. Le troisième nombre est donc $241$. $214$ est le deuxième, $412$ le quatrième et $124$ le premier.",
    ),
    Item(
        aoc="subtraction", difficulty="hard", topic="Everyday total and change",
        stem="Nana buys a bag of rice for 425 F and a tin of oil for 275 F. She pays with a 1 000 F note. How much change does she get?",
        answer="300 F", distractors=["400 F", "200 F", "700 F"],
        explanation="Add the two prices: $425+275=700$ F. The change is what is left of the note: $1\,000-700=300$ F. Check: $700+300=1\,000$. 700 F is the amount spent, not the change; 400 F loses a hundred in the subtraction; 200 F rounds 275 up to 300 and overshoots.",
    ),
    Item(
        aoc="sub_carry", difficulty="hard", topic="Différence de deux écarts",
        stem="Town A is 236 km from Town B, and Town C is 178 km from Town B in the same direction. How far is Town A from Town C?",
        answer="$58$ km", distractors=["$414$ km", "$158$ km", "$68$ km"],
        explanation="Both towns lie on the same straight road from B, so the distance between them is the difference of the two distances: $236-178=58$ km. Check: $178+58=236$. $414$ adds the distances, which would only be right if they lay on opposite sides; $158$ subtracts 78 instead of 178; $68$ slips by ten.",
    ),
    Item(
        aoc="number200", difficulty="competition", topic="Reasoning about parity",
        stem="I add two odd numbers together. What kind of number do I always get?",
        answer="An even number", distractors=["An odd number", "Sometimes odd, sometimes even", "A number ending in 5"],
        explanation="An odd number is one more than an even number, so an odd number plus an odd number is (even + even) + 1 + 1 = even + 2, which is even. Example: $7+9=16$, $13+25=38$. Each odd number leaves one unit over when shared in pairs, and the two leftover units make one more pair, so nothing is left over.",
    ),
])

GRADE2["tie_breaker"] = Phase("CP", "tie_breaker", [
    Item(
        aoc="number1000", difficulty="hard", topic="Balanced place value",
        stem="A three-digit number has digits that add up to 15. Its hundreds digit is 6 and its ones digit is 4. What is the number?",
        answer="$654$", distractors=["$645$", "$564$", "$664$"],
        explanation="The digits add up to 15 and two of them are 6 and 4, so the tens digit is $15-6-4=5$. With 6 hundreds, 5 tens and 4 ones the number is $654$. $645$ swaps the tens and ones digits, $564$ puts 5 in the hundreds place, and $664$ repeats the 6 so the digits add to 16.",
    ),
    Item(
        aoc="add_carry", difficulty="competition", topic="Two-step total",
        stem="A stall sells 3 crates of 25 mangoes and 2 crates of 18 mangoes. How many mangoes does it sell?",
        answer="$111$", distractors=["$93$", "$121$", "$101$"],
        explanation="Three crates of 25 hold $25+25+25=75$ mangoes. Two crates of 18 hold $18+18=36$ mangoes. Together: $75+36=111$. $93$ counts only the crates of 25 plus one crate of 18, $121$ adds ten too many, and $101$ loses a ten in the addition.",
    ),
    Item(
        aoc="sub_carry", difficulty="hard", topic="Missing starting amount",
        stem="After giving away 249 stamps, Lena has 176 stamps left. How many stamps did she start with?",
        answer="$425$", distractors=["$73$", "$415$", "$325$"],
        explanation="The starting amount is what is left plus what was given away: $176+249$. Ones: $6+9=15$, write 5 carry 1. Tens: $7+4+1=12$, write 2 carry 1 hundred. Hundreds: $1+2+1=4$. She started with $425$ stamps. $73$ subtracts, $415$ forgets a carry and $325$ forgets the hundreds carry.",
    ),
    Item(
        aoc="number200", difficulty="hard", topic="Comparaison de valeurs de chiffres",
        stem="Which digit has the greatest value in the number 5 802?",
        answer="The digit 5", distractors=["The digit 8", "The digit 2", "The digit 0"],
        explanation="In 5 802 the digit 5 is in the thousands place, so it is worth $5\\,000$; the 8 is worth $800$; the 0 is worth 0; the 2 is worth 2. The greatest value belongs to the digit 5, even though 8 is the largest face value. The place a digit sits in decides its worth.",
    ),
    Item(
        aoc="addition", difficulty="competition", topic="Total on the abacus",
        stem="On an abacus, a number shows 3 beads on the hundreds rod, 12 beads on the tens rod and 5 beads on the ones rod. What number is shown?",
        answer="$425$", distractors=["$325$", "$432$", "$317$"],
        explanation="Twelve tens are worth $120$, so the rods give $300+120+5=425$. That is the same as exchanging ten tens for one hundred: 12 tens are 1 hundred and 2 tens, giving 4 hundreds, 2 tens and 5 ones. $325$ keeps the 12 without exchanging, $432$ moves a ten into the ones place, and $317$ treats 12 tens as 12 units.",
    ),
    Item(
        aoc="subtraction", difficulty="hard", topic="Working backwards twice",
        stem="I think of a number, add 85 to it and get 300. What number did I think of?",
        answer="$215$", distractors=["$385$", "$225$", "$125$"],
        explanation="The starting number is $300-85$. Subtract 100 and add back 15: $300-100=200$, then $200+15=215$. Check: $215+85=300$. $385$ adds instead of subtracting, $225$ subtracts 75, and $125$ removes two hundreds.",
    ),
    Item(
        aoc="number1000", difficulty="hard", topic="Counting in a pattern",
        stem="Which number comes next: 940, 890, 840, 790, ...?",
        answer="$740$", distractors=["$750$", "$730$", "$690$"],
        explanation="The step between neighbours is $890-940=-50$, and $840-890=-50$, so each number is 50 less than the one before. The next number is $790-50=740$. $750$ subtracts only 40, $730$ subtracts 60, and $690$ subtracts 100.",
    ),
    Item(
        aoc="addition", difficulty="competition", topic="Finding a missing part of a total",
        stem="Three classes collect 750 cans altogether. Class A collects 268 and class B collects 197. How many does class C collect?",
        answer="$285$", distractors=["$465$", "$275$", "$385$"],
        explanation="Classes A and B together collect $268+197=465$ cans. Class C collects $750-465=285$ cans. Check: $268+197+285=750$. $465$ is A and B's total, $275$ slips by ten in the subtraction, and $385$ subtracts 365 instead of 465.",
    ),
    Item(
        aoc="sub_carry", difficulty="hard", topic="Comparer deux chemins",
        stem="Ali runs 300 m, then 275 m. Bea runs 620 m in one go. Who runs further, and by how much?",
        answer="Bea, by 45 m", distractors=["Ali, by 45 m", "Bea, by 55 m", "They run the same distance"],
        explanation="Ali runs $300+275=575$ m. Bea runs 620 m. Bea runs further because $620-575=45$ m. Check: $575+45=620$. Saying Ali is further reverses the comparison, 55 m slips by ten, and they are not equal because 575 is 45 less than 620.",
    ),
    Item(
        aoc="number1000", difficulty="competition", topic="Place value with four digits",
        stem="What number is 100 more than 1 950?",
        answer="$2\\,050$", distractors=["$1\\,960$", "$2\\,950$", "$1\\,150$"],
        explanation="Adding 100 raises the hundreds digit by one: 1 950 has 9 hundreds, and 9 hundreds plus 1 hundred makes 10 hundreds, which exchanges for one more thousand. The number becomes $1\\,950+100=2\\,050$. $1\\,960$ adds ten, $2\\,950$ adds a thousand, and $1\\,150$ adds 200 to the wrong place.",
    ),
])
