"""Grade 3 (CE1) — ABACUS Mental Math Competition, all five phases.

Strand: numbers to 1 000, place value and decomposition, addition and
subtraction with and without carrying, comparing and ordering, the sub-multiples
of the metre. The published papers get the same language sequence; difficulty
climbs phase by phase so the semi-final is measurably harder than the
quarter-final and the final harder again.
"""

from schema import Item, Phase

GRADE3: dict[str, Phase] = {}

GRADE3["elimination"] = Phase("CE1", "elimination", [
    Item(
        aoc="place_value", difficulty="easy", topic="Value of a digit",
        stem="In the number 742, what is the digit 7 worth?",
        answer="$700$", distractors=["$7$", "$70$", "$742$"],
        explanation="Read the places from the right: 2 is ones, 4 is tens, 7 is hundreds. A digit in the hundreds place is worth a hundred times its face value, so $7\times100=700$. The answer $70$ puts the digit in the tens place, $7$ ignores the place entirely, and $742$ gives the value of the whole number.",
    ),
    Item(
        aoc="decomp", difficulty="easy", topic="Décomposer un nombre",
        stem="Quelle décomposition correspond à 506 ?",
        answer="$500+6$", distractors=["$50+6$", "$500+60$", "$5+0+6$"],
        explanation="Dans 506, le 5 est le chiffre des centaines : il vaut $5\times100=500$. Le 0 est le chiffre des dizaines, il compte pour 0. Le 6 est le chiffre des unités : il vaut 6. La décomposition est donc $500+0+6=500+6$. $50+6$ perd une centaine, $500+60$ met le 6 dans les dizaines et $5+0+6$ prend les chiffres au lieu de leur valeur.",
    ),
    Item(
        aoc="add_sub", difficulty="easy", topic="Addition with carrying",
        stem="What is $268+57$?",
        answer="$325$", distractors=["$315$", "$225$", "$335$"],
        explanation="Add the ones: $8+7=15$, write 5 and carry 1 ten. Add the tens: $6+5+1=12$, write 2 and carry 1 hundred. Add the hundreds: $2+1=3$. The answer is $325$. $315$ loses one of the carries, $225$ forgets both carries, and $335$ carries two tens instead of one.",
    ),
    Item(
        aoc="ordering", difficulty="easy", topic="Ordering three-digit numbers",
        stem="Which of these numbers is the smallest: 489, 498, 849, 409?",
        answer="$409$", distractors=["$489$", "$498$", "$849$"],
        explanation="All four numbers have three digits, so compare the hundreds first. 849 has 8 hundreds, so it is the greatest. The other three have 4 hundreds, so compare their tens: 409 has 0, 489 has 8 and 498 has 9. The smallest is therefore 409.",
    ),
    Item(
        aoc="add_sub", difficulty="easy", topic="Subtraction with borrowing",
        stem="What is $403-178$?",
        answer="$225$", distractors=["$235$", "$325$", "$225$ is not the only answer"],
        explanation="Subtract in friendly steps: $403-100=303$, then $303-70=233$, then $233-8=225$. Check by adding back: $225+178=403$. $235$ slips by ten while subtracting the 70, $325$ subtracts only the 78, and the third option doubts a result that the check confirms.",
    ),
    Item(
        aoc="length", difficulty="easy", topic="Conversion de longueur",
        stem='Combien de centimètres y a-t-il dans 3 mètres et 45 centimètres ?',
        answer='345 cm', distractors=['3450 cm', '48 cm', '3045 cm'],
        explanation='Un mètre vaut 100 centimètres, donc 3 mètres valent $3\\times100=300$ cm. On ajoute les 45 cm : $300+45=345$, donc la longueur vaut 345 cm. $3450$ cm multiplie encore par 10, $48$ cm additionne les nombres au lieu de convertir, et $3045$ cm colle les chiffres sans convertir.',
    ),
    Item(
        aoc="place_value", difficulty="easy", topic="Number of hundreds",
        stem="How many hundreds are there in 830?",
        answer="$8$", distractors=["$83$", "$3$", "$830$"],
        explanation="The hundreds digit is 8, and $8\times100=800$, so there are 8 full hundreds (with 30 left over). $83$ counts tens instead of hundreds, $3$ reads the tens digit, and $830$ gives the whole number rather than the count of hundreds.",
    ),
    Item(
        aoc="ordering", difficulty="easy", topic="Ordre croissant",
        stem="Range ces nombres du plus petit au plus grand : 617, 671, 607, 706.",
        answer="$607,\\ 617,\\ 671,\\ 706$", distractors=["$607,\\ 671,\\ 617,\\ 706$", "$706,\\ 671,\\ 617,\\ 607$", "$617,\\ 607,\\ 671,\\ 706$"],
        explanation="On compare les centaines : $607$, $617$ et $671$ ont 6 centaines et $706$ en a 7, c'est le plus grand. Parmi les trois autres, on compare les dizaines : $607 < 617$ car 0 dizaine contre 1, et $617 < 671$ car 1 dizaine contre 7. L'ordre croissant est donc $607 < 617 < 671 < 706$, soit $607,\\ 617,\\ 671,\\ 706$. Le deuxième choix compare les unités avant les dizaines.",
    ),
    Item(
        aoc="add_sub", difficulty="easy", topic="Missing addend",
        stem="What must be added to 275 to make 400?",
        answer="$125$", distractors=["$135$", "$225$", "$175$"],
        explanation="The gap is $400-275$. Complete to the next hundred first: from 275 to 300 is $25$. From 300 to 400 is $100$. Together $25+100=125$. Check: $275+125=400$. $135$ overshoots by ten, $225$ forgets the hundred, and $175$ subtracts 225 instead of 275.",
    ),
    Item(
        aoc="compare", difficulty="easy", topic="Comparer deux nombres",
        stem="Quel nombre est le plus grand : 693 ou 639 ?",
        answer="$693$", distractors=["$639$", "Les deux sont égaux", "$963$"],
        explanation="Les deux nombres ont 6 centaines, on compare donc les dizaines : $693$ en a 9 et $639$ en a 3. Comme $9>3$, $693$ est le plus grand et il dépasse $639$ de $693-639=54$. L'ordre des derniers chiffres ne rend pas les nombres égaux, et $963$ est un autre nombre.",
    ),
    Item(
        aoc="add_sub", difficulty="medium", topic="Two-step word problem",
        stem="A shop receives 480 notebooks. It sells 156 on Monday and 129 on Tuesday. How many notebooks are left?",
        answer="$195$", distractors=["$205$", "$225$", "$325$"],
        explanation="Add the sales: $156+129=285$. Subtract from the delivery: $480-285=195$. Check: $195+285=480$. $205$ slips by ten in the subtraction, $225$ adds ten too many, and $325$ subtracts only Monday's sales, and the third option is a placeholder that cannot be right because the total must fall.",
    ),
    Item(
        aoc="decomp", difficulty="medium", topic="Recomposer un nombre",
        stem="J'ai 4 centaines, 13 dizaines et 2 unités. Quel nombre cela fait-il ?",
        answer="$532$", distractors=["$432$", "$442$", "$4132$"],
        explanation="Quatre centaines valent 400 et 13 dizaines valent $13\times10=130$ ; avec 2 unités, le total est $400+130+2=532$. C'est aussi échanger dix dizaines contre une centaine : il reste 3 dizaines. $432$ garde 13 dizaines sans échanger, $442$ se trompe dans l'échange et $4132$ juxtapose les chiffres.",
    ),
    Item(
        aoc="add_sub", difficulty="medium", topic="Addition of three numbers",
        stem="Calcule $187+206+95$.",
        answer="$488$", distractors=["$478$", "$498$", "$388$"],
        explanation="On additionne les unités : $7+6+5=18$, on écrit 8 et on retient 1 dizaine. On additionne les dizaines : $8+0+9+1=18$, on écrit 8 et on retient 1 centaine. On additionne les centaines : $1+2+1=4$. Le total est $488$. $478$ perd la retenue des dizaines, $498$ retient une dizaine de trop et $388$ oublie une centaine.",
    ),
    Item(
        aoc="length", difficulty="medium", topic="Mesure et conversion",
        stem="Une table mesure 1 m 25 cm et une autre 98 cm. Quelle est la différence de longueur en centimètres ?",
        answer="$27$ cm", distractors=["$223$ cm", "$37$ cm", "$17$ cm"],
        explanation="On convertit d'abord : 1 m 25 cm $=125$ cm. On calcule ensuite l'écart : $125-98=27$ cm. Vérification : $98+27=125$. $223$ cm additionne les deux longueurs, $37$ se trompe de 10 dans la soustraction et $17$ retire 108 au lieu de 98.",
    ),
    Item(
        aoc="ordering", difficulty="medium", topic="Comparing numbers close to 800",
        stem='Which of these numbers is the greatest?',
        answer='798', distractors=['789', '790', '709'],
        explanation='All four have 7 hundreds, so the tens decide. 798 and 790 have 9 tens, 789 has 8 and 709 has 0. Between 798 and 790 the ones settle it: 798 has 8 against 0, so 798 is greatest.',
    ),
    Item(
        aoc="add_sub", difficulty="medium", topic="Somme en situation",
        stem="Un libraire vend 3 livres à 45 F chacun. Combien encaisse-t-il ?",
        answer="$135$ F", distractors=["$48$ F", "$125$ F", "$145$ F"],
        explanation="Il vend trois livres au même prix, il faut donc multiplier : $3\times45=135$ F. On peut aussi ajouter : $45+45+45=135$. $48$ F additionne le prix et la quantité au lieu de multiplier, $125$ F perd une dizaine et $145$ F en ajoute une.",
    ),
    Item(
        aoc="place_value", difficulty="medium", topic="Regrouping ten tens",
        stem="An abacus shows 3 hundreds, 14 tens and 5 ones. What number does it show?",
        answer="$445$", distractors=["$345$", "$455$", "$3145$"],
        explanation="Fourteen tens are worth $140$, so the beads show $300+140+5=445$. The same number is 4 hundreds, 4 tens and 5 ones after exchanging ten tens for one hundred. $345$ keeps the 14 without exchanging, $455$ exchanges but leaves 5 tens, and $3145$ writes the counts side by side.",
    ),
    Item(
        aoc="add_sub", difficulty="medium", topic="Problème de comparaison",
        stem="La classe A a 128 livres et la classe B en a 175. Combien de livres la classe B a-t-elle de plus ?",
        answer="$47$", distractors=["$53$", "$303$", "$57$"],
        explanation="On cherche l'écart : $175-128$. On retire 100 : $75$. On retire 20 : $55$. On retire 8 : $47$. La classe B a donc 47 livres de plus. Vérification : $128+47=175$. $303$ additionne les deux quantités, $53$ se trompe en passant la dizaine et $57$ retire 118 au lieu de 128.",
    ),
    Item(
        aoc="add_sub", difficulty="easy", topic="Doubling",
        stem="What is double 348?",
        answer="$696$", distractors=["$686$", "$648$", "$796$"],
        explanation="Double means add the number to itself: $348+348$. Ones: $8+8=16$, write 6 carry 1. Tens: $4+4+1=9$. Hundreds: $3+3=6$. The answer is $696$. $686$ forgets the carry, $648$ doubles only the tens and ones, and $796$ adds a hundred too many.",
    ),
    Item(
        aoc="length", difficulty="easy", topic="Le mètre et ses sous-multiples",
        stem="Combien de millimètres y a-t-il dans 2 centimètres ?",
        answer="$20$ mm", distractors=["$2$ mm", "$200$ mm", "$12$ mm"],
        explanation="Un centimètre vaut 10 millimètres, donc 2 centimètres valent $2\times10=20$ mm. $2$ mm confond les deux unités, $200$ mm multiplie par 100 comme pour passer au mètre, et $12$ mm additionne au lieu de multiplier.",
    ),
])

GRADE3["quarter_final"] = Phase("CE1", "quarter_final", [
    Item(
        aoc="add_sub", difficulty="medium", topic="Missing starting number",
        stem="I think of a number, subtract 168 from it and get 275. What number did I think of?",
        answer="$443$", distractors=["$107$", "$433$", "$453$"],
        explanation="Undo the subtraction by adding: $275+168$. Ones: $5+8=13$, write 3 carry 1. Tens: $7+6+1=14$, write 4 carry 1. Hundreds: $2+1+1=4$. The number is $443$. $107$ subtracts instead of adding, $433$ loses a carry and $453$ carries one too many.",
    ),
    Item(
        aoc="decomp", difficulty="medium", lang="fr", topic="Écrire en chiffres",
        stem='Écris en chiffres : sept cent quatre-vingt-quinze.',
        answer='795', distractors=['705', '759', '7 095'],
        explanation='Sept cents valent 700. Quatre-vingt-quinze vaut $80+15=95$. En réunissant les deux parties on obtient $700+95=795$. $705$ oublie les dizaines de 95, $759$ place le 9 dans les dizaines et $7\\,095$ ajoute un chiffre de trop.',
    ),
    Item(
        aoc="place_value", difficulty="medium", topic="Number built from clues",
        stem="A number has 6 hundreds, and its tens digit is 3 less than its hundreds digit. Its ones digit is 4. What is the number?",
        answer="$634$", distractors=["$664$", "$364$", "$634$ is impossible"],
        explanation="The tens digit is $6-3=3$. With 6 hundreds, 3 tens and 4 ones the number is $600+30+4=634$. $664$ subtracts nothing, $364$ moves the 3 into the hundreds place, and the last option rejects a perfectly consistent number.",
    ),
    Item(
        aoc="compare", difficulty="medium", topic="Comparer des expressions",
        stem="Quelle expression est la plus grande : $175+225$ ou $200+215$ ?",
        answer="$200+215$", distractors=["$175+225$", "Les deux sont égales", "$175+225$ dépasse de 15"],
        explanation="On calcule les deux : $175+225=400$ et $200+215=415$. Comme $415>400$, c'est $200+215$ qui est la plus grande, de $415-400=15$. Une somme qui paraît équilibrée ne l'est pas forcément : ce sont les résultats qu'il faut comparer.",
    ),
    Item(
        aoc="add_sub", difficulty="medium", topic="Subtraction with two steps",
        stem="A tank holds 500 litres. 168 litres are used and then 235 litres. How much is left?",
        answer="$97$ litres", distractors=["$205$", "$107$ litres", "$403$ litres"],
        explanation="Add the amounts used: $168+235=403$ litres. Subtract from the tank: $500-403=97$ litres. $403$ litres is what was used, not what is left; $107$ loses ten in the last subtraction; the placeholder cannot be right because the tank empties partly.",
    ),
    Item(
        aoc="ordering", difficulty="medium", topic="Ordre décroissant",
        stem="Range ces nombres du plus grand au plus petit : 246, 264, 426, 462.",
        answer="$462,\\ 426,\\ 264,\\ 246$",
        distractors=["$462,\\ 426,\\ 246,\\ 264$", "$246,\\ 264,\\ 426,\\ 462$", "$426,\\ 462,\\ 264,\\ 246$"],
        explanation="On compare les centaines : $462$ et $426$ ont 4 centaines, $264$ et $246$ en ont 2, donc les deux premiers sont les plus grands. Entre $462$ et $426$, on compare les dizaines : $462$ a 6. Entre $264$ et $246$, $264$ a 6. L'ordre décroissant est $462,\\ 426,\\ 264,\\ 246$. Le premier choix inverse les deux derniers.",
    ),
    Item(
        aoc="add_sub", difficulty="medium", topic="Multiplication and place value",
        stem="What is $4\times26$?",
        answer="$104$", distractors=["$84$", "$94$", "$114$"],
        explanation="Split the 26 into tens and ones: $4\times20=80$ and $4\times6=24$, then $80+24=104$. 84 multiplies only the tens, 94 replaces the missing 24 by a single ten, and 114 multiplies the ones digit by 5 instead of 4.",
    ),
    Item(
        aoc="length", difficulty="medium", topic="Addition de longueurs",
        stem="Trouve la longueur totale : 2 m 40 cm + 1 m 75 cm.",
        answer="$4$ m $15$ cm", distractors=["$3$ m $115$ cm", "$4$ m $05$ cm", "$3$ m $15$ cm"],
        explanation="On convertit en centimètres : 2 m 40 cm $=240$ cm et 1 m 75 cm $=175$ cm. Leur somme est $240+175=415$ cm. Or 400 cm font 4 m, il reste 15 cm : le total est 4 m 15 cm. $3$ m $115$ cm n'a pas échangé cent centimètres contre un mètre, $4$ m $05$ cm perd une dizaine et $3$ m $15$ cm oublie un mètre.",
    ),
    Item(
        aoc="place_value", difficulty="medium", topic="Zeros in a number",
        stem="What is $700-68$?",
        answer="$632$", distractors=["$642$", "$768$", "$532$"],
        explanation="Take away 100 and add back 32: $700-100=600$, then $600+32=632$. Check: $632+68=700$. $642$ adds only 58, $768$ adds instead of subtracts, and $532$ removes two hundreds.",
    ),
    Item(
        aoc="ordering", difficulty="medium", topic="Comparing with different digit counts",
        stem="Which number is greatest: 999, 1 001, 990, 1 010?",
        answer="$1\,010$", distractors=["$1\,001$", "$999$", "$990$"],
        explanation="A four-digit number is always greater than a three-digit one, so among 999 and 990 the four-digit numbers win. Compare 1 001 and 1 010: both have 1 thousand and 0 hundreds, and 1 010 has 1 ten against 0. The greatest is 1 010. 999 looks large because all its digits are 9, but it has no thousands.",
    ),
    Item(
        aoc="add_sub", difficulty="medium", topic="Deux opérations successives",
        stem="Un bus part avec 72 passagers. À l'arrêt, 28 descendent et 15 montent. Combien de passagers y a-t-il ensuite ?",
        answer="$59$", distractors=["$85$", "$29$", "$44$"],
        explanation="On retire ceux qui descendent : $72-28=44$. On ajoute ceux qui montent : $44+15=59$. Il y a donc 59 passagers. $85$ additionne les deux nombres au lieu de retirer puis ajouter, $29$ retire aussi les 15 et $44$ oublie ceux qui montent.",
    ),
    Item(
        aoc="decomp", difficulty="hard", topic="Décomposition avec échange",
        stem="Quelle décomposition de 360 utilise le plus petit nombre de centaines possible ?",
        answer="$2$ centaines, $16$ dizaines, $0$ unité", distractors=["$3$ centaines, $6$ dizaines, $0$ unité", "$36$ dizaines, $0$ unité", "$0$ centaine, $36$ dizaines, $0$ unité"],
        explanation="$2$ centaines, $16$ dizaines et $0$ unité donnent $200+160+0=360$ : c'est bien 360, obtenu en changeant une centaine en dix dizaines. $3$ centaines et $6$ dizaines donnent aussi 360 mais avec trois centaines, donc plus. $36$ dizaines et $0$ centaine donnent également 360, mais avec zéro centaine, ce qui sort du cadre demandé.",
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Écart entre deux sommes",
        stem="Ahmed a 3 billets de 200 F et 2 pièces de 100 F. Fatou a 4 billets de 100 F et 5 pièces de 50 F. Qui a le plus d'argent, et combien de plus ?",
        answer="Ahmed, 150 F de plus", distractors=["Fatou, 50 F de plus", "Ahmed, 50 F de plus", "Ils ont la même somme"],
        explanation="Ahmed a $3\times200+2\times100=600+200=800$ F. Fatou a $4\times100+5\times50=400+250=650$ F. La différence est $800-650=150$ F, donc Ahmed a 150 F de plus. Comparer seulement le nombre de pièces ou de billets ne dit rien sur les sommes.",
    ),
    Item(
        aoc="length", difficulty="hard", topic="Périmètre d'un rectangle",
        stem="Un rectangle mesure 45 cm de long et 28 cm de large. Quel est son périmètre ?",
        answer="$146$ cm", distractors=["$73$ cm", "$126$ cm", "$292$ cm"],
        explanation="Le périmètre fait le tour du rectangle : deux longueurs et deux largeurs, donc $2\times(45+28)$. On calcule $45+28=73$, puis $2\times73=146$ cm. $73$ cm est seulement la moitié du tour, $126$ oublie une largeur et $292$ compte deux fois le tour.",
    ),
    Item(
        aoc="place_value", difficulty="hard", topic="Numération et chiffres",
        stem="In 4 080, how many tens are there in total?",
        answer="$408$", distractors=["$8$", "$4080$", "$40$"],
        explanation="A ten is worth 10, so the number of tens is $4\,080\\div10=408$. Check: $408\times10=4\,080$. The digit 8 counts the ones only, $4\,080$ is the whole number, and $40$ counts the hundreds.",
    ),
    Item(
        aoc="ordering", difficulty="hard", topic="Counting whole numbers in an interval",
        stem="How many whole numbers lie strictly between 297 and 305?",
        answer="$7$", distractors=["$8$", "$9$", "$6$"],
        explanation="List them: 298, 299, 300, 301, 302, 303 and 304, which is 7 numbers. Check by subtraction: $305-297=8$ counts the steps between the two ends, and the values strictly inside are one fewer, $8-1=7$. 8 counts an end point and 6 drops one of them.",
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Problème de partage",
        stem="Trois amis se partagent équitablement 285 billes. Combien chacun en reçoit-il ?",
        answer="$95$", distractors=["$85$", "$282$", "$105$"],
        explanation="On divise le total par le nombre d'amis : $285\\div3$. Or $3\times90=270$ et $285-270=15$, et $15\\div3=5$. Chacun reçoit donc $90+5=95$ billes. Vérification : $95\times3=285$. $85$ perd une dizaine, $282$ soustrait au lieu de diviser et $105$ en donne dix de trop.",
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Compléter un total",
        stem="Une caisse contient 350 oranges. Combien faut-il en ajouter pour en avoir 500 ?",
        answer="$150$", distractors=["$250$", "$160$", "$850$"],
        explanation="On complète 350 jusqu'à 500 : d'abord jusqu'à 400, soit $50$, puis de 400 à 500, soit $100$. Le total à ajouter est $50+100=150$. Vérification : $350+150=500$. $250$ oublie une centaine, $160$ dépasse de 10 et $850$ additionne les deux nombres.",
    ),
    Item(
        aoc="decomp", difficulty="hard", topic="Missing digit from a digit sum",
        stem="In the number 7 _ 4 the digits add up to 18. What is the missing digit?",
        answer="$7$", distractors=["$5$", "$8$", "$6$"],
        explanation="Add the digits you know: $7+4=11$. The missing digit is $18-11=7$, which makes the number 774. Check the alternatives: 5 gives 16, 8 gives 19 and 6 gives 17, so none of them reaches 18.",
    ),
    Item(
        aoc="length", difficulty="hard", topic="Unités et conversions",
        stem="Quelle longueur est la plus grande : 1 200 mm, 105 cm ou 1 m 5 cm ?",
        answer="$1\,200$ mm", distractors=["$105$ cm", "$1$ m $5$ cm", "Les trois sont égales"],
        explanation="On convertit tout en centimètres : $1\,200$ mm $=120$ cm, $105$ cm reste $105$ cm, et 1 m 5 cm $=100+5=105$ cm. La plus grande est donc $1\,200$ mm, soit 120 cm. Les deux autres mesures sont égales entre elles, mais plus courtes que 120 cm.",
    ),
    Item(
        aoc="place_value", difficulty="medium", topic="Reading a number written in words",
        stem='Write seven hundred and ninety-five in digits.',
        answer='795', distractors=['705', '759', '7 095'],
        explanation='Seven hundred is 700, and ninety-five is $90+5=95$. Joining the two parts gives $700+95=795$. The answer 705 drops the tens of 95, 759 puts the 9 in the tens place, and 7 095 adds one digit too many.',
    ),
])

GRADE3["semi_final"] = Phase("CE1", "semi_final", [
    Item(
        aoc="add_sub", difficulty="hard", topic="Three-step problem",
        stem="A farmer has 425 eggs. He sells 168 on Saturday, breaks 37, and collects 240 more on Sunday. How many eggs does he have now?",
        answer="$460$", distractors=["$450$", "$220$", "$530$"],
        explanation="Start from 425 and take away what left the farm: $425-168=257$, then $257-37=220$. Add Sunday's collection: $220+240=460$. $220$ stops before the collection, $450$ slips by ten in the addition, and $530$ adds the 37 instead of removing it.",
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Exchanging hundreds and tens",
        stem='I have 2 hundreds, 24 tens and 7 ones. What number is that, written with as few hundreds as possible after exchanging?',
        answer='$447$', distractors=['$247$', '$2247$', '$267$'],
        explanation='$2$ hundreds are worth 200 and $24$ tens are worth 240; with 7 ones the total is $200+240+7=447$. After exchanging ten tens for one hundred that is 4 hundreds, 4 tens and 7 ones, still $447$. $247$ keeps the 24 tens without exchanging, $2247$ writes the counts side by side, and $267$ makes an error in the exchange.',
    ),
    Item(
        aoc="ordering", difficulty="hard", topic="Classement avec contraintes",
        stem="Which list is in increasing order?",
        answer="$609,\\ 690,\\ 906,\\ 960$", distractors=["$609,\\ 906,\\ 690,\\ 960$", "$960,\\ 906,\\ 690,\\ 609$", "$690,\\ 609,\\ 906,\\ 960$"],
        explanation="Compare the hundreds: 609 and 690 have 6, 906 and 960 have 9, so the two with 6 come first. Between 609 and 690 the tens decide: 0 against 9. Between 906 and 960 the tens decide again: 0 against 6. The increasing list is $609,\\ 690,\\ 906,\\ 960$. The first distractor compares the ones before the tens.",
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Missing digit in an addition",
        stem="What is the missing digit: $47?+265=741$?",
        answer="$6$", distractors=["$5$", "$7$", "$4$"],
        explanation="Simplify by removing the known parts: $741-265=476$. So the number $47?$ must be 476, and the missing digit is 6. Check the addition: $476+265=741$. A 5 would give 740, a 7 would give 742 and a 4 would give 739.",
    ),
    Item(
        aoc="length", difficulty="hard", topic="Conversion et comparaison",
        stem="Un coureur parcourt 2 km 350 m, puis 1 km 800 m. Quelle distance a-t-il parcourue en mètres ?",
        answer="$4\,150$ m", distractors=["$3\,150$ m", "$4\,050$ m", "$550$ m"],
        explanation="On convertit : 2 km 350 m $=2\,000+350=2\,350$ m et 1 km 800 m $=1\,000+800=1\,800$ m. On additionne : $2\,350+1\,800=4\,150$ m. $3\,150$ oublie un kilomètre, $4\,050$ se trompe de 100 m et $550$ soustrait au lieu d'additionner.",
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Comparing sums without calculating",
        stem='Without working out both results, which is greater: $398+245$ or $400+245$?',
        answer='$400+245$', distractors=['$398+245$', 'They are equal', '$398+245$, by 2'],
        explanation='Both sums contain the same 245, so only the first terms decide. Since $400$ is greater than $398$ by 2, the sum $400+245$ is greater by exactly 2. Comparing the parts that differ is enough; no full calculation is needed.',
    ),
    Item(
        aoc="place_value", difficulty="hard", topic="Value of a digit in a large number",
        stem="In 5 607, what is the digit 6 worth?",
        answer="$600$", distractors=["$60$", "$6\,000$", "$607$"],
        explanation="From the right: 7 is ones, 0 is tens, 6 is hundreds, 5 is thousands. The 6 sits in the hundreds place, so $6\times100=600$. The 0 keeps the tens place open, which is why the 6 does not fall into the tens place and become 60.",
    ),
    Item(
        aoc="decomp", difficulty="medium", topic="A number inside a range",
        stem='Which number lies between 640 and 650 and has 7 ones?',
        answer='$647$', distractors=['$637$', '$657$', '$674$'],
        explanation='$647$ is greater than 640 and smaller than 650, and its ones digit is 7, so it fits both clues. $637$ is below 640, $657$ is above 650, and $674$ has 7 tens but 4 ones.',
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Shopping with two prices",
        stem='A notebook costs 175 F and a pen costs 125 F. How much do 2 notebooks and 3 pens cost?',
        answer='725 F', distractors=['625 F', '825 F', '300 F'],
        explanation='Two notebooks cost $2\times175=350$ F and three pens cost $3\times125=375$ F. Together: $350+375=725$ F. 300 F is the price of one of each, 625 F forgets one pen, and 825 F counts one extra.',
    ),
    Item(
        aoc="ordering", difficulty="hard", topic="Comparing four-digit numbers",
        stem='Which number is greatest: 2 099, 2 909, 2 990, 2 190?',
        answer='$2\,990$', distractors=['$2\,909$', '$2\,190$', '$2\,099$'],
        explanation='All four have 2 thousands, so compare the hundreds: 2 990 and 2 909 have 9, 2 190 has 1 and 2 099 has 0. Between the two large ones compare the tens: 2 990 has 9 against 0. The greatest is 2 990.',
    ),
    Item(
        aoc="place_value", difficulty="hard", topic="Subtracting from one thousand",
        stem='What is $1\,000-468$?',
        answer='$532$', distractors=['$542$', '$632$', '$1\,468$'],
        explanation='Subtract 500 and add back 32: $1\,000-500=500$, then $500+32=532$. Check: $532+468=1\,000$. $542$ slips by ten, $632$ loses a hundred, and $1\,468$ adds the numbers instead.',
    ),
    Item(
        aoc="length", difficulty="hard", topic="Partage d'une longueur",
        stem="Une corde de 3 m 60 cm est coupée en 4 morceaux égaux. Quelle est la longueur d'un morceau ?",
        answer="$90$ cm", distractors=["$80$ cm", "$9$ cm", "$120$ cm"],
        explanation="On convertit : 3 m 60 cm $=360$ cm. On partage en 4 : $360\\div4=90$ cm par morceau. Vérification : $90\times4=360$. $80$ cm donnerait 320 cm, $120$ cm donnerait 480 cm et $9$ cm est dix fois trop court.",
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Retrouver un nombre",
        stem="Le double d'un nombre augmenté de 40 donne 180. Quel est ce nombre ?",
        answer="$70$", distractors=["$110$", "$140$", "$90$"],
        explanation="On retire d'abord les 40 : $180-40=140$. Ce 140 est le double du nombre cherché, donc le nombre est $140\\div2=70$. Vérification : $2\times70+40=140+40=180$. $110$ oublie de diviser par 2, $140$ s'arrête au double et $90$ retire 90 au lieu de 40.",
    ),
    Item(
        aoc="compare", difficulty="hard", topic="Comparing three products",
        stem='Which product is greatest: $3\times40$, $4\times30$ or $5\times25$?',
        answer='$5\times25$', distractors=['$3\times40$', '$4\times30$', 'All three are equal'],
        explanation='Work them out: $3\times40=120$, $4\times30=120$ and $5\times25=125$. The first two are equal at 120, and the third is 5 more, so $5\times25$ is the greatest.',
    ),
    Item(
        aoc="place_value", difficulty="hard", topic="Le nombre de dizaines",
        stem="Combien y a-t-il de dizaines dans 1 250 ?",
        answer="$125$", distractors=["$5$", "$12$", "$1250$"],
        explanation="Une dizaine vaut 10, donc le nombre de dizaines est $1\,250\\div10=125$. Vérification : $125\times10=1\,250$. $5$ lit le chiffre des dizaines, $12$ compte les centaines et $1\,250$ donne le nombre entier.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Problème à contraintes multiples",
        stem="Deux nombres ont pour somme 900 et pour différence 100. Quels sont ces nombres ?",
        answer="$500$ et $400$", distractors=["$450$ et $450$", "$550$ et $350$", "$600$ et $300$"],
        explanation="Si la somme vaut 900 et la différence 100, on retire la différence de la somme : $900-100=800$, puis on partage en deux parts égales : $800\\div2=400$ pour le plus petit. Le plus grand est $400+100=500$. Vérification : $500+400=900$ et $500-400=100$. $550$ et $350$ donnent bien 900 mais une différence de 200.",
    ),
    Item(
        aoc="length", difficulty="competition", topic="Mesure et périmètre",
        stem="Un carré a un périmètre de 1 m 20 cm. Quelle est la longueur d'un côté ?",
        answer="$30$ cm", distractors=["$40$ cm", "$20$ cm", "$60$ cm"],
        explanation="On convertit : 1 m 20 cm $=120$ cm. Le carré a 4 côtés égaux, donc un côté mesure $120\\div4=30$ cm. Vérification : $30\times4=120$ cm. $40$ cm donnerait 160 cm, $20$ cm donnerait 80 cm et $60$ cm est la moitié du périmètre.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Organisation en deux étapes",
        stem="Un collège achète 4 cartons de 25 cahiers et distribue 68 cahiers. Combien de cahiers reste-t-il ?",
        answer="$32$", distractors=["$28$", "$43$", "$168$"],
        explanation="Les 4 cartons contiennent $4\times25=100$ cahiers. Après la distribution il reste $100-68=32$ cahiers. $168$ additionne au lieu de soustraire, $43$ se trompe dans la soustraction et $28$ retire 72 au lieu de 68.",
    ),
    Item(
        aoc="decomp", difficulty="competition", topic="Deux écritures d'un même nombre",
        stem="Quelle égalité est vraie ?",
        answer="$740=700+40$", distractors=["$740=700+4$", "$740=70+40$", "$740=7\,000+40$"],
        explanation="Dans 740, le 7 vaut 700 et le 4, qui est le chiffre des dizaines, vaut $4\times10=40$ : la somme est $700+40=740$. $700+4$ donne 704, $70+40$ donne 110 et $7\,000+40$ donne 7 040 : aucune de ces trois égalités n'est vraie.",
    ),
    Item(
        aoc="ordering", difficulty="competition", topic="Suite logique",
        stem="Quel nombre suit dans la suite : 275, 300, 325, 350, ... ?",
        answer="$375$", distractors=["$360$", "$300$", "$400$"],
        explanation="On calcule l'écart entre les nombres : $300-275=25$, $325-300=25$, $350-325=25$. La règle est d'ajouter 25, donc le suivant est $350+25=375$. $360$ ajoute 10, $400$ ajoute 50 et $300$ revient en arrière.",
    ),
])

GRADE3["final"] = Phase("CE1", "final", [
    Item(
        aoc="add_sub", difficulty="hard", topic="Working backwards twice",
        stem="I add 168 to a number, then multiply the result by 2 and get 900. What was the number?",
        answer="$282$", distractors=["$381$", "$618$", "$450$"],
        explanation="Undo the last operation first: half of 900 is $900\\div2=450$. Then remove the 168: $450-168=282$. Check: $282+168=450$ and $2\times450=900$. $381$ adds instead of subtracting, $618$ doubles the number instead of the result, and $450$ stops after the first step.",
    ),
    Item(
        aoc="decomp", difficulty="hard", topic="Missing digit from a digit sum",
        stem='A three-digit number has digits that add up to 15. It starts with 6 and ends with 3. What is its middle digit?',
        answer='6', distractors=['4', '7', '9'],
        explanation='The two known digits add to $6+3=9$. The middle digit must bring the total to 15, so it is $15-9=6$. Check: $6+6+3=15$. A 4 would give 13, a 7 would give 16 and a 9 would give 18.',
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Compare two strategies",
        stem="What is $999+1\,001$?",
        answer="$2\,000$", distractors=["$1\,990$", "$1\,100$", "$2\,100$"],
        explanation="Notice that 999 is one less than 1 000 and 1 001 is one more. The +1 and the -1 cancel, so the sum is $1\,000+1\,000=2\,000$. $1\,990$ adds 990 to 1 000, $1\,100$ adds only the thousands, and $2\,100$ adds a hundred twice.",
    ),
    Item(
        aoc="compare", difficulty="hard", topic="Comparer des différences",
        stem="Quelle différence est la plus grande : $800-275$ ou $800-268$ ?",
        answer="$800-268$", distractors=["$800-275$", "Les deux sont égales", "$800-275$ dépasse de 7"],
        explanation="On retire d'un même nombre 800. Retirer une quantité plus petite laisse un reste plus grand : comme $268<275$, la différence $800-268=532$ est plus grande que $800-275=525$. L'écart entre les deux est $275-268=7$.",
    ),
    Item(
        aoc="length", difficulty="hard", topic="Scale drawing",
        stem='A plan uses the scale 1 cm for 2 m. A wall measures 7 cm on the plan. How long is the wall in reality?',
        answer='$14$ m', distractors=['$9$ m', '$1\,400$ m', '$3{,}5$ m'],
        explanation='Every centimetre on the plan stands for 2 real metres, so 7 cm stands for $7\times2=14$ m. 9 m adds the numbers instead of multiplying, 1 400 m mixes up metres and centimetres, and 3.5 m divides instead of multiplying.',
    ),
    Item(
        aoc="add_sub", difficulty="hard", topic="Trois étapes en situation",
        stem="Une école a 3 classes de 28 élèves. 12 élèves sont absents. Combien d'élèves sont présents ?",
        answer="$72$", distractors=["$84$", "$60$", "$96$"],
        explanation="Le nombre total d'élèves est $3\times28=84$. On retire les absents : $84-12=72$ élèves présents. $84$ est l'effectif total, $60$ retire 24 au lieu de 12 et $96$ ajoute les absents.",
    ),
    Item(
        aoc="place_value", difficulty="hard", topic="Deux chiffres égaux",
        stem="In 3 363, the digit 3 appears three times. What is the difference in value between its largest and its smallest occurrence?",
        answer="$2\,997$", distractors=["$300$", "$3\,000$", "$2\,970$"],
        explanation="The occurrences are worth $3\,000$ (thousands), $300$ (hundreds) and $3$ (ones). The largest is $3\,000$ and the smallest is $3$, so the difference is $3\,000-3=2\,997$. $300$ is only the hundreds occurrence, $3\,000$ is only the largest, and $2\,970$ takes the tens instead of the ones.",
    ),
    Item(
        aoc="decomp", difficulty="hard", topic="A number written in words",
        stem='Which number is written in words as nine hundred and ninety?',
        answer='$990$', distractors=['$909$', '$1\,090$', '$99$'],
        explanation='Nine hundred is 900 and ninety is 90, so the number is $900+90=990$. 909 puts the 0 in the tens place and 9 in the ones, 1 090 adds a thousand, and 99 stops at two digits.',
    ),
    Item(
        aoc="ordering", difficulty="hard", topic="Ranger des nombres à quatre chiffres",
        stem="Range ces nombres du plus petit au plus grand : 1 099, 1 909, 1 990, 1 090.",
        answer="$1\,090,\\ 1\,099,\\ 1\,909,\\ 1\,990$",
        distractors=["$1\,099,\\ 1\,090,\\ 1\,909,\\ 1\,990$", "$1\,990,\\ 1\,909,\\ 1\,099,\\ 1\,090$", "$1\,090,\\ 1\,909,\\ 1\,099,\\ 1\,990$"],
        explanation="Les quatre nombres ont 1 millier, on compare donc les centaines : $1\,090$ et $1\,099$ ont 0 centaine, $1\,909$ et $1\,990$ en ont 9. Parmi les premiers, $1\,090<1\,099$ ; parmi les seconds, $1\,909<1\,990$. L'ordre croissant est $1\,090,\\ 1\,099,\\ 1\,909,\\ 1\,990$.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Problème de partage inégal",
        stem="Deux frères se partagent 500 F. L'aîné reçoit 80 F de plus que le cadet. Combien reçoit le cadet ?",
        answer="$210$ F", distractors=["$290$ F", "$250$ F", "$180$ F"],
        explanation="On retire d'abord les 80 F de différence : $500-80=420$. Il reste deux parts égales : $420\\div2=210$ F pour le cadet, et l'aîné reçoit $210+80=290$ F. Vérification : $210+290=500$. $290$ est la part de l'aîné, $250$ oublie la différence et $180$ retire 140 au lieu de 80.",
    ),
    Item(
        aoc="length", difficulty="competition", topic="Convertir et comparer",
        stem="Quelle longueur est la plus grande : 1 050 m, 1 km 050 m ou 1 500 m ?",
        answer="$1\,500$ m", distractors=["$1\,050$ m", "$1$ km $050$ m", "Les trois sont égales"],
        explanation="$1\,050$ m et 1 km 050 m sont deux écritures du même nombre : $1\,000+50=1\,050$ m. La troisième mesure vaut $1\,500$ m, soit 450 m de plus. La plus grande est donc $1\,500$ m.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Deux contraintes",
        stem="Un nombre de trois chiffres est plus grand que 750 et plus petit que 760. Son chiffre des unités est le double de son chiffre des dizaines. Quel est ce nombre ?",
        answer="$754$", distractors=["$752$", "$758$", "$764$"],
        explanation="Entre 750 et 760, les nombres s'écrivent $75u$ avec $u$ de 0 à 9. L'unité doit être le double de la dizaine, or la dizaine vaut 5, donc l'unité vaut 2 : le nombre est 754. $752$ a une unité qui n'est pas le double de 5, $758$ non plus, et $764$ est hors de l'intervalle.",
    ),
    Item(
        aoc="place_value", difficulty="competition", topic="Effect of an exchange",
        stem='What happens to 4 060 if one hundred is exchanged for ten tens?',
        answer='The value stays 4 060', distractors=['It becomes 4 150', 'It becomes 4 006', 'It becomes 4 600'],
        explanation='Exchanging one hundred for ten tens keeps the total value: $100=10\times10$, so the number is still 4 060 even if it can be written in another form. 4 150 adds 90, 4 006 shifts the digits, and 4 600 makes the tens ten times larger.',
    ),
    Item(
        aoc="decomp", difficulty="competition", topic="Another way to write a number",
        stem='Which expression is equal to 1 205?',
        answer='$1\,000+200+5$', distractors=['$1\,000+20+5$', '$1\,000+200+50$', '$120+5$'],
        explanation='In 1 205 the 1 is worth 1 000, the 2 is worth $2\times100=200$ and the 5 is worth 5, so $1\,000+200+5=1\,205$. The alternatives give 1 025, 1 250 and 125: none of them is 1 205.',
    ),
    Item(
        aoc="add_sub", difficulty="competition", lang="fr", topic="Calcul astucieux",
        stem="Que vaut $398+407$ ?",
        answer="$805$", distractors=["$795$", "$905$", "$805$ n'est pas calculable sans poser"],
        explanation="On arrondit puis on corrige : $398$ est 2 de moins que 400, donc $398+407=400+407-2=807-2=805$. Le résultat se calcule de tête, sans poser l'opération. $795$ retire 12 au lieu de 2, $905$ arrondit les deux nombres vers le haut et le dernier choix refuse un calcul tout à fait faisable.",
    ),
    Item(
        aoc="ordering", difficulty="competition", topic="Le plus grand nombre possible",
        stem="Avec les chiffres 4, 0, 7, 2, chacun utilisé une fois, quel est le plus grand nombre de quatre chiffres ?",
        answer="$7\,420$", distractors=["$7\,402$", "$7\,240$", "$4\,720$"],
        explanation="On place le plus grand chiffre dans les milliers : le 7. Puis le plus grand des restants dans les centaines : le 4. Puis le 2 dans les dizaines et le 0 dans les unités. On obtient $7\\,000+400+20 = 7\\,420$. $7\\,402$ échange les deux derniers chiffres, $7\\,240$ met 2 dans les centaines et $4\\,720$ met 4 dans les milliers.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Somme de trois nombres proches",
        stem="Calcule $297+298+299$.",
        answer="$894$", distractors=["$884$", "$904$", "$794$"],
        explanation="Chaque nombre est proche de 300 : $297+298+299=(300-3)+(300-2)+(300-1)=900-6=894$. $884$ retire 16 au lieu de 6, $904$ ajoute 4 et $794$ perd une centaine.",
    ),
    Item(
        aoc="length", difficulty="competition", topic="Longueurs et comparaison",
        stem="Trois segments mesurent 1 m 15 cm, 98 cm et 1 020 mm. Quel est le plus long ?",
        answer="Le segment de 1 m 15 cm", distractors=["Le segment de 98 cm", "Le segment de 1 020 mm", "Les trois mesurent la même longueur"],
        explanation="On convertit en centimètres : 1 m 15 cm $=115$ cm, 98 cm reste $98$ cm et $1\,020$ mm $=102$ cm. Le plus long est donc le segment de 115 cm, soit 1 m 15 cm. Les deux autres mesures sont plus courtes de 17 cm et de 13 cm.",
    ),
    Item(
        aoc="decomp", difficulty="competition", topic="Nombre de centaines",
        stem="Combien y a-t-il de centaines entières dans 2 750 ?",
        answer="$27$", distractors=["$2$", "$275$", "$2\,750$"],
        explanation="Une centaine vaut 100, donc le nombre de centaines est $2\,750\\div100=27$ avec un reste de 50. Vérification : $27\times100=2\,700$ et $2\,700+50=2\,750$. $2$ est le chiffre des milliers, $275$ compte les dizaines et $2\,750$ donne le nombre entier.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Problème de reste et de partage",
        stem="A baker bakes 240 rolls, sells 95 and packs the rest into bags of 5. How many bags does he fill?",
        answer="$29$", distractors=["$35$", "$145$", "$48$"],
        explanation="After the sales he has $240-95=145$ rolls. Each bag takes 5, so the number of bags is $145\\div5=29$. Check: $29\times5=145$. $35$ divides 175 instead of 145, $145$ is the number of rolls, and $48$ divides 240 without removing the sales.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Mental addition by compensating",
        stem='What is $398+407$?',
        answer='$805$', distractors=['$795$', '$905$', '$815$'],
        explanation='Round and compensate: 398 is 2 less than 400, so $398+407=400+407-2=807-2=805$. The calculation is well within mental arithmetic. The answer 795 takes off 12 instead of 2, 905 rounds both numbers up, and and 815 compensates in the wrong direction.',
    ),
])

GRADE3["tie_breaker"] = Phase("CE1", "tie_breaker", [
    Item(
        aoc="place_value", difficulty="hard", topic="Exchange with a zero",
        stem="In 4 008, what is the digit 4 worth, and how many zeros hold the other places?",
        answer="$4\,000$, with two zeros holding the hundreds and tens",
        distractors=["$400$, with two zeros holding the tens and ones", "$4\,000$, with one zero holding the tens", "$40$, with two zeros at the beginning"],
        explanation="The 4 is in the thousands place, so it is worth $4\times100=400$ … it is worth $4\times1\,000=4\,000$. The two zeros keep the hundreds and tens places open, and the 8 fills the ones. Reading the 4 as hundreds would make the number 408, not 4 008.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Sum and difference",
        stem="Two numbers add to 640 and differ by 40. What is the larger one?",
        answer="$340$", distractors=["$320$", "$360$", "$300$"],
        explanation="Remove the difference, then share what is left equally: $640-40=600$ and $600\\div2=300$ for the smaller number. The larger is $300+40=340$. Check: $340+300=640$ and $340-300=40$. $320$ assumes equal numbers, $360$ overshoots by 20 and $300$ is the smaller number.",
    ),
    Item(
        aoc="place_value", difficulty="competition", topic="Swapping the outer digits",
        stem='What number do you get by swapping the hundreds digit and the ones digit of 472?',
        answer='$274$', distractors=['$247$', '$724$', '$472$'],
        explanation='In 472 the hundreds digit is 4 and the ones digit is 2, so swapping them gives 274. 247 swaps the ones and tens instead, 724 swaps the hundreds and tens, and 472 swaps nothing.',
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Three-step totals",
        stem="A shop sells 3 boxes of 24 pens and 2 boxes of 36 pens. How many pens does it sell?",
        answer="$144$", distractors=["$120$", "$154$", "$60$"],
        explanation="The first boxes hold $3\times24=72$ pens and the second $2\times36=72$ pens. Together $72+72=144$ pens. $60$ adds the box counts to the totals, $120$ forgets one box, and $154$ adds ten too many.",
    ),
    Item(
        aoc="length", difficulty="competition", topic="Converting to compare",
        stem='One path is 1 km 200 m long, another is 1 180 m. Which is longer, and by how much?',
        answer='The first, by 20 m', distractors=['The second, by 20 m', 'The first, by 200 m', 'They are the same length'],
        explanation='1 km 200 m is $1\,200$ m. Compare $1\,200$ m with $1\,180$ m: the first is longer by $1\,200-1\,180=20$ m. Both start with 1 1, but their tens differ, 20 against 18.',
    ),
    Item(
        aoc="place_value", difficulty="hard", topic="Ordering and place value",
        stem="Which statement is true about 5 050?",
        answer="It has 5 thousands, 0 hundreds, 5 tens and 0 ones", distractors=["It has 5 thousands, 5 hundreds and 0 ones", "It has 50 hundreds and 50 tens", "It has 5 thousands and 50 ones"],
        explanation="Read the digits in order: 5 thousands, 0 hundreds, 5 tens, 0 ones, so $5\,000+0+50+0=5\,050$. Reading the second 5 as hundreds would give 5 500; saying 50 hundreds and 50 tens mixes the places; and 50 ones would make the number 5 050 only by coincidence, since the 5 is in the tens place.",
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Working from a total",
        stem="A class of 27 pupils pays 405 F altogether for a trip, each paying the same amount. How much does one pupil pay?",
        answer="$15$ F", distractors=["$18$ F", "$27$ F", "$378$ F"],
        explanation="The total is shared equally, so one share is $405\\div27$. Since $27\times15=405$, each pupil pays 15 F. Check: $15\times27=405$. $18$ would give 486 F, $27$ would give 729 F, and $378$ subtracts instead of dividing.",
    ),
    Item(
        aoc="ordering", difficulty="competition", topic="A list in decreasing order",
        stem='Which list is in decreasing order?',
        answer='$999,\\ 909,\\ 900,\\ 899$', distractors=['$999,\\ 900,\\ 909,\\ 899$', '$899,\\ 900,\\ 909,\\ 999$', '$909,\\ 999,\\ 900,\\ 899$'],
        explanation='All four numbers are close to 900. From largest to smallest: 999, then 909, then 900, then 899. The first alternative puts 900 before 909, which is wrong because $909=900+9$; the second is increasing.',
    ),
    Item(
        aoc="add_sub", difficulty="competition", topic="Estimation then exact",
        stem="Estimate $612-389$ mentally, then give the exact answer. Which pair is correct?",
        answer="About 200, exactly 223", distractors=["About 300, exactly 223", "About 200, exactly 233", "About 200, exactly 202"],
        explanation="Round to easy numbers: $600-400=200$, so the answer is near 200. For the exact value, $612-389$: take away 300 to get 312, then 89 to get $312-89=223$. $233$ slips by ten during the subtraction, $202$ subtracts 410, and 300 is the wrong estimate because the rounding errors do not cancel that way.",
    ),
    Item(
        aoc="length", difficulty="competition", topic="Cutting a plank into equal pieces",
        stem='A plank 2 m long is cut into pieces of 25 cm. How many pieces are there?',
        answer='$8$', distractors=['$4$', '$10$', '$50$'],
        explanation='Convert first: 2 m $=200$ cm. Then divide by the length of one piece: $200\\div25=8$ pieces. Check: $8\times25=200$ cm. 4 pieces would give 100 cm, 10 pieces 250 cm, and 50 confuses the piece length with the count.',
    ),
])
