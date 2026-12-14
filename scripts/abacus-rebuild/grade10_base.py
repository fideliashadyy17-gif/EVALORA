"""Grade 10 (MYP 5) — ABACUS Mental Math Competition, all five phases.

English: arithmetic and geometric sequences, generalising patterns, comparing
linear and exponential change, evaluating and graphing exponential expressions,
simple, combined and conditional probability. French: real numbers, absolute
value, intervals, Thalès.

Two defects of the published papers are fixed here at the content level:
  * the probability and Thalès questions were repeated across phases. Every item
    below appears in exactly one phase, with a different context and different
    numbers, so a candidate meeting several phases meets new mathematics each
    time;
  * the final and the tie-breaker were not harder than the quarter-final. They
    now carry multi-step reasoning (backwards geometric sequences, conditional
    probability, Thalès with a proof step) rather than more of the same.
"""

from schema import Item, Phase

GRADE10: dict[str, Phase] = {}

GRADE10["elimination"] = Phase("Grade 10 — MYP 5", "elimination", [
    Item(
        aoc="sequences", difficulty="easy", topic="Arithmetic sequences",
        stem="An arithmetic sequence starts 7, 11, 15, 19, ... What is the 10th term?",
        answer="$43$", distractors=["$39$", "$47$", "$40$"],
        explanation="The common difference is $11-7=4$. The 10th term is the first term plus 9 steps: $7+9\\times4=7+36=43$. Using 10 steps instead of 9 gives 47, and $39$ counts only 8 steps. The 9 comes from the fact that the first term is already term 1.",
    ),
    Item(
        aoc="reals", difficulty="easy", topic="Nombres réels et opérations",
        stem="Quel est le résultat de $(-3)^2-4\\times(-2)$ ?",
        answer="$17$", distractors=["$1$", "$-1$", "$14$"],
        explanation="On calcule d'abord la puissance et le produit : $(-3)^2=9$ et $4\\times(-2)=-8$. Puis $9-(-8)=9+8=17$. $1$ vient de $9-8$ (signe du produit oublié), $-1$ de $-9+8$, et $14$ additionne $9$ et $5$.",
    ),
    Item(
        aoc="compare_change", difficulty="easy", topic="Comparing changes",
        stem="A quantity grows by 20 units each year from a start of 100. What is its value after 5 years?",
        answer="$200$", distractors=["$248$", "$120$", "$500$"],
        explanation="The growth is constant, so it is arithmetic: $100+5\\times20=100+100=200$. The value 248 would come from a 20 % growth each year, which compounds instead of adding a fixed 20 units. 120 is one year's growth and 500 multiplies the start by 5.",
    ),
    Item(
        aoc="intervalles", difficulty="easy", topic="Notation des intervalles",
        stem="Comment s'écrit l'intervalle des nombres $x$ tels que $-2<x\\le5$ ?",
        answer="$]-2\\,;\\,5]$", distractors=["$[-2\\,;\\,5]$", "$]-2\\,;\\,5[$", "$[-2\\,;\\,5[$"],
        explanation="La condition $-2<x$ exclut la borne $-2$ : on utilise donc un crochet ouvert de ce côté, c'est-à-dire un crochet tourné vers l'extérieur, noté $]$. La condition $x\\le5$ inclut la borne 5 : le crochet est fermé de ce côté. L'intervalle s'écrit donc $]-2\\,;\\,5]$. Un crochet fermé en $-2$ inclurait une valeur interdite.",
    ),
    Item(
        aoc="probability", difficulty="easy", topic="Simple probability",
        stem="A bag holds 4 red and 6 blue balls. One ball is drawn at random. What is the probability that it is red?",
        answer="$\\frac{2}{5}$", distractors=["$\\frac{4}{6}$", "$\\frac{1}{2}$", "$\\frac{3}{5}$"],
        explanation="There are $4+6=10$ equally likely balls and 4 are red, so the probability is $\\frac{4}{10}=\\frac{2}{5}$. $\\frac{4}{6}$ compares red balls with blue balls instead of with the whole bag, $\\frac{1}{2}$ assumes an even split, and $\\frac{3}{5}$ is the probability of drawing a blue ball.",
    ),
    Item(
        aoc="absval", difficulty="easy", lang="fr", topic="Valeur absolue",
        stem="Que vaut $|-7|+|3|$ ?",
        answer="$10$", distractors=["$-4$", "$4$", "$-10$"],
        explanation="La valeur absolue d'un nombre est sa distance à zéro, toujours positive : $|-7|=7$ et $|3|=3$. Donc $|-7|+|3|=7+3=10$. $-4$ additionne les nombres sans appliquer la valeur absolue, $4$ vient de $7-3$ et $-10$ garde un signe négatif qui n'a pas de sens pour une somme de distances.",
    ),
    Item(
        aoc="sequences", difficulty="easy", topic="Geometric sequences",
        stem="A geometric sequence starts 3, 6, 12, 24, ... What is its common ratio?",
        answer="$2$", distractors=["$3$", "$4$", "$\\frac{1}{2}$"],
        explanation="The common ratio is found by dividing any term by the previous one: $6\\div3=2$, and the check $12\\div6=2$ confirms it. The ratio $\\frac{1}{2}$ would describe a decreasing sequence, 3 is the first term rather than the ratio, and 4 is the ratio between the first and third terms, not consecutive ones.",
    ),
    Item(
        aoc="reals", difficulty="easy", topic="Nombres réels : ordre",
        stem="Quel nombre est le plus petit : $-3{,}5$, $-3$, $0$, $2{,}1$ ?",
        answer="$-3{,}5$", distractors=["$-3$", "$0$", "$2{,}1$"],
        explanation="Sur la droite graduée, les nombres négatifs sont à gauche de zéro et le plus éloigné de zéro est le plus petit : $-3{,}5$ est à gauche de $-3$, donc $-3{,}5<-3<0<2{,}1$. Le nombre $-3{,}5$ a la plus grande partie décimale, ce qui le rend le plus petit puisqu'il est négatif.",
    ),
    Item(
        aoc="thales", difficulty="easy", topic="Configuration de Thalès",
        stem="Dans un triangle ABC, M appartient à $[AB]$ et N à $[AC]$, et $(MN)$ est parallèle à $(BC)$. Quelle égalité donne le théorème de Thalès ?",
        answer="$\\frac{AM}{AB}=\\frac{AN}{AC}$",
        distractors=["$\\frac{AM}{AB}=\\frac{AC}{AN}$", "$\\frac{AM}{MB}=\\frac{AC}{AN}$", "$\\frac{AB}{AM}=\\frac{AN}{AC}$"],
        explanation="Le théorème de Thalès compare deux triangles de même forme : les rapports se correspondent dans le même ordre, du petit triangle vers le grand triangle. On écrit donc $\\frac{AM}{AB}=\\frac{AN}{AC}=\\frac{MN}{BC}$. Les autres écritures croisent les côtés ou comparent un morceau au reste du côté, ce qui ne correspond pas à la configuration.",
    ),
    Item(
        aoc="probability", difficulty="medium", topic="Probability of a complement",
        stem="The probability that it rains tomorrow is 0.35. What is the probability that it does not rain?",
        answer="$0.65$", distractors=["$0.35$", "$0.55$", "$1.35$"],
        explanation="An event and its complement together cover every outcome, so their probabilities add to 1: $P(\\text{no rain})=1-0.35=0.65$. $0.35$ repeats the given probability, $0.55$ subtracts the wrong amount, and $1.35$ adds to 1 instead of subtracting from 1.",
    ),
    Item(
        aoc="absval", difficulty="medium", topic="Équation avec valeur absolue",
        stem="Quelles sont les solutions de $|x|=4$ ?",
        answer="$x=4$ ou $x=-4$", distractors=["$x=4$ seulement", "$x=-4$ seulement", "$x=0$"],
        explanation="La valeur absolue mesure la distance à zéro : $|x|=4$ signifie que $x$ se trouve à 4 unités de zéro, donc $x=4$ ou $x=-4$. Ces deux nombres donnent bien $|4|=4$ et $|-4|=4$. Une seule solution oublierait la moitié des nombres, et $x=0$ donne $|0|=0$, qui n'est pas 4.",
    ),
    Item(
        aoc="intervalles", difficulty="medium", topic="Union d'intervalles",
        stem="Quel intervalle représente l'ensemble des nombres $x$ tels que $x<3$ ou $x\\ge7$ ?",
        answer="$]-\\infty\\,;\\,3[\\;\\cup\\;[7\\,;\\,+\\infty[$",
        distractors=["$]-\\infty\\,;\\,3]\\;\\cup\\;[7\\,;\\,+\\infty[$", "$[3\\,;\\,7[$", "$]-\\infty\\,;\\,7]$"],
        explanation="La condition $x<3$ exclut 3, d'où le crochet ouvert en 3 : $]-\\infty\\,;\\,3[$. La condition $x\\ge7$ inclut 7, d'où $[7\\,;\\,+\\infty[$. Comme c'est un « ou », on réunit les deux : $]-\\infty\\,;\\,3[\\;\\cup\\;[7\\,;\\,+\\infty[$. L'intervalle $[3\\,;\\,7[$ correspond au « et », c'est-à-dire à l'intersection, qui est ici vide.",
    ),
    Item(
        aoc="sequences", difficulty="medium", topic="Geometric sequence term",
        stem="A geometric sequence has first term 5 and common ratio 3. What is its 4th term?",
        answer="$135$", distractors=["$45$", "$405$", "$20$"],
        explanation="Each term multiplies by 3: $5$, $15$, $45$, $135$. In one step, $u_4=5\\times3^{3}=5\\times27=135$: the exponent is 3 because three multiplications separate the first term from the fourth. $45$ is the 3rd term, $405$ the 5th, and $20$ adds 5 four times as in an arithmetic sequence.",
    ),
    Item(
        aoc="sequences", difficulty="medium", topic="Arithmetic sequence from two terms",
        stem="In an arithmetic sequence, $u_2 = 9$ and $u_5 = 21$. What is $u_8$?",
        answer="$33$", distractors=["$29$", "$25$", "$37$"],
        explanation="The common difference is $d=\\frac{u_5-u_2}{5-2}=\\frac{21-9}{3}=\\frac{12}{3}=4$. Then $u_8=u_5+(8-5)\\times d=21+3\\times4=21+12=33$. Check: $5, 9, 13, 17, 21, 25, 29, 33$. $29$ stops one step early, $25$ stops two steps early, and $37$ adds one extra step.",
    ),
    Item(
        aoc="reals", difficulty="medium", topic="Nombres réels et puissances",
        stem="Quelle est l'écriture scientifique de $0{,}000\\,42$ ?",
        answer="$4{,}2\\times10^{-4}$", distractors=["$4{,}2\\times10^{-3}$", "$42\\times10^{-5}$", "$4{,}2\\times10^{4}$"],
        explanation="Pour obtenir un nombre compris entre 1 et 10, on décale la virgule de 4 rangs vers la droite : $0{,}000\\,42=4{,}2\\times10^{-4}$. L'exposant est négatif car le nombre de départ est plus petit que 1. $4{,}2\\times10^{-3}$ correspond à $0{,}004\\,2$ et $42\\times10^{-5}$ n'est pas en écriture scientifique.",
    ),
    Item(
        aoc="compare_change", difficulty="medium", topic="Exponential growth value",
        stem="A population of 200 bacteria doubles every hour. How many are there after 4 hours?",
        answer="$3\\,200$", distractors=["$1\\,600$", "$800$", "$2\\,400$"],
        explanation="Doubling four times means multiplying by $2^4=16$: $200\\times16=3\\,200$. Listing the hours gives 400, 800, 1 600 and 3 200. 1 600 is the count after 3 hours, 800 after 2 hours, and 2 400 adds a fixed 800 each hour as if the growth were linear.",
    ),
    Item(
        aoc="absval", difficulty="medium", topic="Distance et valeur absolue",
        stem="Quelle est la distance entre les nombres $-5$ et $9$ ?",
        answer="$14$", distractors=["$4$", "$-14$", "$45$"],
        explanation="La distance entre deux nombres $a$ et $b$ vaut $|b-a|$ : ici $|9-(-5)|=|14|=14$. On peut aussi compter de $-5$ à $0$ (5 unités) puis de $0$ à 9 (9 unités), soit $5+9=14$. $4$ soustrait les nombres en ignorant les signes, et une distance n'est jamais négative.",
    ),
    Item(
        aoc="probability", difficulty="medium", topic="Two independent events",
        stem="Two fair coins are tossed. What is the probability of getting two heads?",
        answer="$\\frac{1}{4}$", distractors=["$\\frac{1}{2}$", "$\\frac{1}{3}$", "$\\frac{3}{4}$"],
        explanation="The outcomes are equally likely: HH, HT, TH, TT. Only HH gives two heads, so $P=\\frac{1}{4}$. For independent events you multiply: $\\frac{1}{2}\\times\\frac{1}{2}=\\frac{1}{4}$. $\\frac{1}{2}$ forgets the second coin, and $\\frac{3}{4}$ counts the outcomes with at least one head.",
    ),
    Item(
        aoc="intervalles", difficulty="medium", topic="Appartenance à un intervalle",
        stem="Le nombre $-1$ appartient-il à l'intervalle $[-3\\,;\\,-1[$ ?",
        answer="Non, car la borne $-1$ est exclue", distractors=["Oui, car $-1$ est entre $-3$ et $-1$", "Oui, car le crochet est fermé", "Non, car $-1$ est plus grand que $-3$"],
        explanation="Dans l'écriture $[-3\\,;\\,-1[$, le crochet fermé du côté de $-3$ inclut cette borne, mais le crochet ouvert du côté de $-1$ l'exclut : l'intervalle contient tous les nombres $x$ tels que $-3\\le x<-1$. Le nombre $-1$ ne vérifie pas $x<-1$, il n'appartient donc pas à l'intervalle. Le crochet de gauche est fermé, mais c'est celui de droite qui compte pour $-1$.",
    ),
    Item(
        aoc="sequences", difficulty="medium", topic="Sequence from a pattern",
        stem="A sequence is defined by $u_1=2$ and $u_{n+1}=3u_n-1$. What is $u_3$?",
        answer="$14$", distractors=["$5$", "$17$", "$8$"],
        explanation="Apply the rule step by step: $u_2=3\\times2-1=5$, then $u_3=3\\times5-1=14$. $5$ is only $u_2$, and $17$ comes from $3\\times6-1$ after rounding the middle term up. The recursion must be applied twice: once for each term.",
    ),
    Item(
        aoc="thales", difficulty="medium", topic="Thalès et réciproque",
        stem="Dans un triangle ABC, M sur $[AB]$ et N sur $[AC]$ vérifient $\\frac{AM}{AB}=\\frac{AN}{AC}$. Que peut-on conclure ?",
        answer="Les droites $(MN)$ et $(BC)$ sont parallèles",
        distractors=["Le triangle AMN est isocèle", "Les droites $(MN)$ et $(BC)$ sont perpendiculaires", "$M$ est le milieu de $[AB]$"],
        explanation="C'est la réciproque du théorème de Thalès : si les rapports $\\frac{AM}{AB}$ et $\\frac{AN}{AC}$ sont égaux et si les points sont alignés dans le même ordre, alors la droite $(MN)$ est parallèle à $(BC)$. L'égalité des rapports ne dit rien sur les longueurs de AM et AN ni sur un angle droit, et le milieu correspondrait à un rapport de $\\frac{1}{2}$.",
    ),
    Item(
        aoc="compare_change", difficulty="easy", topic="Linear decrease",
        stem="A candle is 30 cm tall and burns down by 2 cm every hour. How tall is the candle after 6 hours?",
        answer="$18$ cm", distractors=["$12$ cm", "$20$ cm", "$28$ cm"],
        explanation="The height decreases by the same amount each hour, so this is an arithmetic (linear) change: $30-6\\times2=30-12=18$ cm. $12$ cm is the amount burned, not the remaining height; $20$ cm would mean only 5 hours have passed; $28$ cm subtracts 2 cm only once instead of 6 times.",
    ),
])

GRADE10["quarter_final"] = Phase("Grade 10 — MYP 5", "quarter_final", [
    Item(
        aoc="sequences", difficulty="medium", topic="nth term formula",
        stem="An arithmetic sequence has $u_1=3$ and common difference 4. Which formula gives $u_n$?",
        answer="$u_n=4n-1$", distractors=["$u_n=4n+3$", "$u_n=3n+4$", "$u_n=3+4n$"],
        explanation="The general form is $u_n=u_1+(n-1)d=3+4(n-1)=3+4n-4=4n-1$. Check: $n=1$ gives $4-1=3$ and $n=2$ gives $8-1=7$, which is $3+4$. $u_n=4n+3$ would start at 7, and $3+4n$ also gives 7 for $n=1$.",
    ),
    Item(
        aoc="intervalles", difficulty="medium", topic="Entiers dans un intervalle",
        stem="Combien de nombres entiers relatifs appartiennent à l'intervalle $[-3\\,;\\,2[$ ?",
        answer="$5$", distractors=["$6$", "$4$", "$3$"],
        explanation="Le crochet fermé en $-3$ inclut $-3$, tandis que le crochet ouvert en $2$ exclut $2$. Les entiers de l'intervalle sont donc $-3, -2, -1, 0, 1$, soit 5 nombres. La réponse $6$ compte à tort le nombre $2$, $4$ oublie $-3$, et $3$ ne compte qu'une partie des entiers.",
    ),
    Item(
        aoc="compare_change", difficulty="medium", topic="Comparing linear and exponential",
        stem="Option A pays 100 F on day 1 and adds 50 F each day. Option B pays 10 F on day 1 and doubles each day. On which day does Option B first pay more than Option A?",
        answer="Day 7", distractors=["Day 5", "Day 6", "Day 8"],
        explanation="Option A on day $n$ pays $100+50(n-1)$ F; Option B pays $10\\times2^{n-1}$ F. On day 5 the two are $300$ F and $160$ F; on day 6, $350$ F and $320$ F; on day 7, $400$ F and $640$ F. Option B therefore overtakes Option A for the first time on day 7, and the gap only widens after that because doubling eventually beats any fixed daily increase.",
    ),
    Item(
        aoc="absval", difficulty="medium", topic="Équation avec valeur absolue",
        stem="Quelles sont les solutions de l'équation $|2x-1|=7$ ?",
        answer="$x=4$ ou $x=-3$", distractors=["$x=4$ ou $x=3$", "$x=3$ ou $x=-4$", "$x=8$ ou $x=-6$"],
        explanation="L'égalité $|2x-1|=7$ signifie que $2x-1=7$ ou $2x-1=-7$. Dans le premier cas, $2x=8$ donc $x=4$. Dans le second, $2x=-6$ donc $x=-3$. Vérification : $|2\\times4-1|=|7|=7$ et $|2\\times(-3)-1|=|-7|=7$. Les autres réponses oublient de diviser par 2 ou se trompent sur le signe.",
    ),
    Item(
        aoc="probability", difficulty="medium", topic="Probability from a table",
        stem="A class of 25 pupils has 10 boys. One pupil is chosen at random. What is the probability of choosing a girl?",
        answer="$\\frac{3}{5}$", distractors=["$\\frac{2}{5}$", "$\\frac{10}{15}$", "$\\frac{1}{2}$"],
        explanation="The class has $25-10=15$ girls, so the probability is $\\frac{15}{25}=\\frac{3}{5}$. $\\frac{2}{5}$ is the probability of choosing a boy, $\\frac{10}{15}$ compares boys with girls instead of with the whole class, and $\\frac{1}{2}$ assumes the class is split evenly.",
    ),
    Item(
        aoc="rationals", difficulty="medium", lang="fr", topic="Nombres rationnels",
        stem="Le nombre $\\frac{3}{7}$ est :",
        answer="rationnel", distractors=["irrationnel", "entier", "décimal"],
        explanation="Un nombre rationnel s'écrit comme le quotient de deux entiers : c'est le cas de $\\frac{3}{7}$, avec 3 et 7 entiers et $7\\ne0$. Son écriture décimale est infinie et périodique ($0{,}428\\,571\\,428\\ldots$), donc il n'est pas décimal au sens strict, et il n'est pas entier puisque 3 n'est pas un multiple de 7.",
    ),
    Item(
        aoc="probability", difficulty="medium", topic="Simple probability",
        stem="A spinner has 8 equal sections numbered 1 to 8. What is the probability of landing on a number greater than 5?",
        answer="$\\frac{3}{8}$", distractors=["$\\frac{5}{8}$", "$\\frac{1}{2}$", "$\\frac{1}{8}$"],
        explanation="The numbers greater than 5 are 6, 7 and 8, so 3 favourable outcomes out of 8 equally likely sections. The probability is $\\frac{3}{8}$. $\\frac{5}{8}$ counts the numbers that are not greater than 5, $\\frac{1}{2}$ treats the split as even, and $\\frac{1}{8}$ counts only one favourable section.",
    ),
    Item(
        aoc="thales", difficulty="medium", topic="Thalès avec un rapport décimal",
        stem="Dans la configuration de Thalès, $AM=3$ cm, $AB=7{,}5$ cm et $AC=10$ cm. Combien vaut $AN$ ?",
        answer="$4$ cm", distractors=["$2{,}25$ cm", "$5$ cm", "$25$ cm"],
        explanation="Thalès donne $\\frac{AM}{AB}=\\frac{AN}{AC}$, soit $\\frac{3}{7{,}5}=\\frac{AN}{10}$. Le rapport vaut $0{,}4$, donc $AN=0{,}4\\times10=4$ cm. $2{,}25$ cm inverse le rapport, $5$ cm suppose un rapport de $\\frac{1}{2}$ et $25$ cm oublie de diviser.",
    ),
    Item(
        aoc="absval", difficulty="medium", topic="Inéquation avec valeur absolue",
        stem='Quels nombres $x$ vérifient $|x|<3$ ?',
        answer='Les nombres strictement compris entre $-3$ et $3$', distractors=['Les nombres supérieurs à 3', 'Les nombres inférieurs à $-3$', 'Tous les nombres sauf 3'],
        explanation="La condition $|x|<3$ signifie que la distance de $x$ à zéro est inférieure à 3 : cela donne l'intervalle $]-3\\,;\\,3[$, dont les bornes sont exclues. Vérification avec une valeur : $|2|<3$ est vrai, $|4|=4$ ne l'est pas. Les nombres plus grands que 3 sont trop loin de zéro, de même que ceux plus petits que $-3$.",
    ),
    Item(
        aoc="sequences", difficulty="medium", topic="Arithmetic mean term",
        stem="In an arithmetic sequence, $u_3=11$ and $u_7=27$. What is $u_5$?",
        answer="$19$", distractors=["$18$", "$20$", "$38$"],
        explanation="In an arithmetic sequence the terms rise evenly, so $u_5$ is exactly halfway between $u_3$ and $u_7$: $u_5=\\frac{11+27}{2}=\\frac{38}{2}=19$. Check the difference: four steps separate $u_3$ from $u_7$, and $27-11=16$, so each step is 4: $11,15,19,23,27$.",
    ),
    Item(
        aoc="intervalles", difficulty="medium", topic="Intersection d'intervalles",
        stem="Quel est l'ensemble des nombres $x$ tels que $-1\\le x\\le4$ et $x>2$ ?",
        answer="$]2\\,;\\,4]$", distractors=["$[-1\\,;\\,4]$", "$[2\\,;\\,4[$", "$]-1\\,;\\,2[$"],
        explanation="Il faut les deux conditions à la fois : la partie commune se trouve entre 2 exclu et 4 inclus, soit $]2\\,;\\,4]$. L'intervalle $[-1\\,;\\,4]$ garde des nombres plus petits que 2, $[2\\,;\\,4[$ exclut 4 qui est pourtant autorisé, et $]-1\\,;\\,2[$ prend la partie opposée.",
    ),
    Item(
        aoc="thales", difficulty="medium", topic="Théorème de Thalès",
        stem="Dans un triangle $ABC$, un point $M$ est sur $[AB]$ et un point $N$ est sur $[AC]$ avec $(MN) \\parallel (BC)$. On donne $AM=3$ cm, $AB=9$ cm et $AC=12$ cm. Quelle est la longueur $AN$ ?",
        answer="$4$ cm", distractors=["$6$ cm", "$9$ cm", "$3$ cm"],
        explanation="Comme $(MN) \\parallel (BC)$, le théorème de Thalès donne $\\frac{AM}{AB}=\\frac{AN}{AC}$. On remplace : $\\frac{3}{9}=\\frac{AN}{12}$, donc $\\frac{1}{3}=\\frac{AN}{12}$ et $AN=\\frac{12}{3}=4$ cm. $6$ cm utiliserait un rapport $\\frac{1}{2}$, $9$ cm confondrait $AN$ avec $AB$, et $3$ cm recopierait $AM$ sans appliquer le rapport.",
    ),
    Item(
        aoc="sequences", difficulty="hard", topic="Sum of an arithmetic sequence",
        stem="An arithmetic sequence has $u_3 = 10$ and $u_7 = 26$. What is the sum $u_1 + u_2 + u_3 + u_4 + u_5 + u_6 + u_7 + u_8$?",
        answer="$128$", distractors=["$120$", "$112$", "$144$"],
        explanation="The common difference is $d=\\frac{u_7-u_3}{7-3}=\\frac{16}{4}=4$. Then $u_1=u_3-2d=10-8=2$ and $u_8=u_1+7d=2+28=30$. The sum of 8 terms is $\\frac{8}{2}(u_1+u_8)=4\\times(2+30)=4\\times32=128$. $120$ comes from using $u_8=28$, $112$ comes from stopping at $u_7$ instead of $u_8$, and $144$ comes from starting at $u_2$ instead of $u_1$.",
    ),
    Item(
        aoc="rationals", difficulty="hard", topic="Opérations sur les rationnels",
        stem="Quelle est la forme irréductible de $\\frac{84}{126}$ ?",
        answer="$\\frac{2}{3}$", distractors=["$\\frac{4}{6}$", "$\\frac{7}{10{,}5}$", "$\\frac{3}{4}$"],
        explanation="On cherche le plus grand diviseur commun de 84 et 126. Or $126-84=42$ et $84=2\\times42$, donc le PGCD vaut 42. On divise les deux termes : $84\\div42=2$ et $126\\div42=3$, d'où $\\frac{2}{3}$. $\\frac{4}{6}$ est égal mais pas irréductible, et une fraction irréductible ne contient pas de nombre décimal.",
    ),
    Item(
        aoc="probability", difficulty="hard", topic="Probability with replacement",
        stem="A bag holds 3 red and 5 green balls. One ball is drawn, replaced, and a second is drawn. What is the probability of two red balls?",
        answer="$\\frac{9}{64}$", distractors=["$\\frac{3}{8}$", "$\\frac{3}{28}$", "$\\frac{6}{64}$"],
        explanation="Replacing the ball restores the bag, so the two draws are independent: $P(\\text{red})=\\frac{3}{8}$ each time, and $\\frac{3}{8}\\times\\frac{3}{8}=\\frac{9}{64}$. $\\frac{3}{28}$ would apply to drawing without replacement, where the second probability is $\\frac{2}{7}$, and $\\frac{3}{8}$ is a single draw.",
    ),
    Item(
        aoc="sequences", difficulty="hard", topic="Sum of an arithmetic sequence",
        stem="What is the sum of the first 20 terms of the arithmetic sequence $2, 5, 8, 11, ...$?",
        answer="$610$", distractors=["$620$", "$580$", "$400$"],
        explanation="The 20th term is $2+19\\times3=59$. The sum is $\\frac{n}{2}(u_1+u_n)=\\frac{20}{2}(2+59)=10\\times61=610$. Taking $u_{19}=56$ as the last term gives $580$, taking $u_{20}=60$ by a counting slip gives $620$, and $400$ comes from multiplying $20$ by $20$ without using the average.",
    ),
    Item(
        aoc="reals", difficulty="hard", lang="fr", topic="Encadrement de réels",
        stem="Sachant que $2{,}23<\\sqrt{5}<2{,}24$, quel encadrement de $\\sqrt{20}$ obtient-on en multipliant par 2 ?",
        answer="$4{,}46<\\sqrt{20}<4{,}48$",
        distractors=["$4{,}23<\\sqrt{20}<4{,}24$", "$8{,}92<\\sqrt{20}<8{,}96$", "$20{,}23<\\sqrt{20}<20{,}24$"],
        explanation="On sait que $\\sqrt{20}=\\sqrt{4\\times5}=2\\sqrt{5}$. En multipliant chaque membre de l'encadrement par 2, qui est positif, l'ordre est conservé : $2\\times2{,}23<2\\sqrt{5}<2\\times2{,}24$, soit $4{,}46<\\sqrt{20}<4{,}48$. $4{,}23$ oublie le facteur 2, $8{,}92$ multiplie par 4 et le dernier encadrement confond avec $\\sqrt{400}$.",
    ),
    Item(
        aoc="absval", difficulty="hard", topic="Valeur absolue et distance sur un axe",
        stem="Les points d'abscisse $x$ vérifiant $|x-2|=5$ sont :",
        answer="$x=7$ et $x=-3$", distractors=["$x=7$ seulement", "$x=3$ et $x=-7$", "$x=5$ et $x=-5$"],
        explanation="La condition $|x-2|=5$ signifie que la distance entre $x$ et 2 vaut 5. Deux points conviennent : $2+5=7$ et $2-5=-3$. Vérification : $|7-2|=5$ et $|-3-2|=|-5|=5$. L'erreur classique $x=5$ oublie le décalage de 2 dans l'expression.",
    ),
    Item(
        aoc="triangles", difficulty="hard", topic="Triangle rectangle",
        stem="Quelle est la longueur de l'hypoténuse d'un triangle rectangle dont les côtés de l'angle droit mesurent 9 cm et 12 cm ?",
        answer="$15$ cm", distractors=["$21$ cm", "$\\sqrt{21}$ cm", "$225$ cm"],
        explanation="Le théorème de Pythagore donne $h^2=9^2+12^2=81+144=225$, donc $h=\\sqrt{225}=15$ cm. $21$ cm additionne les deux côtés, $\\sqrt{21}$ oublie les carrés et $225$ oublie la racine carrée. On peut vérifier : $9^2+12^2=15^2$, c'est un triplet pythagoricien connu.",
    ),
    Item(
        aoc="polygons", difficulty="hard", topic="Polygones : angle intérieur",
        stem="Quelle est la mesure d'un angle intérieur d'un polygone régulier à 12 côtés ?",
        answer="$150$°", distractors=["$30$°", "$120$°", "$180$°"],
        explanation="La somme des angles intérieurs vaut $(n-2)\\times180=(12-2)\\times180=1\\,800$°. Pour un polygone régulier, chaque angle mesure $1\\,800\\div12=150$°. On retrouve ce résultat par l'extérieur : $180-\\frac{360}{12}=180-30=150$°. L'angle de 30° est l'angle extérieur.",
    ),


    Item(
        aoc="thales", difficulty="medium", topic="Thalès et milieu",
        stem='Dans un triangle ABC, M est le milieu de $[AB]$ et N le milieu de $[AC]$. Que vaut $MN$ par rapport à $BC$ ?',
        answer='$MN=\\frac{1}{2}BC$', distractors=['$MN=2BC$', '$MN=BC$', '$MN=\\frac{1}{3}BC$'],
        explanation="La droite qui joint les milieux de deux côtés d'un triangle est parallèle au troisième côté et mesure la moitié de sa longueur : $MN=\\frac{1}{2}BC$. C'est un cas particulier du théorème de Thalès, avec un rapport $\\frac{AM}{AB}=\\frac{1}{2}$. $MN=2BC$ inverserait le rapport.",
    ),
    Item(
        aoc="reals", difficulty="medium", topic="Réels et simplification",
        stem='Quelle expression est égale à $\\sqrt{18}$ ?',
        answer='$3\\sqrt{2}$', distractors=['$2\\sqrt{3}$', '$9\\sqrt{2}$', '$\\sqrt{9}+\\sqrt{2}$'],
        explanation='On décompose 18 en un produit contenant un carré parfait : $18=9\\times2$, donc $\\sqrt{18}=\\sqrt{9}\\times\\sqrt{2}=3\\sqrt{2}$. $2\\sqrt{3}$ viendrait de $12$ sous la racine, et $9\\sqrt{2}$ sortirait 81 au lieu de 9.',
    ),
    Item(
        aoc="absval", difficulty="medium", topic="Valeur absolue et distance",
        stem="Quelle est la distance entre les nombres $-3{,}5$ et $2$ sur une droite graduée ?",
        answer="$5{,}5$", distractors=["$1{,}5$", "$-5{,}5$", "$0{,}5$"],
        explanation="La distance entre deux nombres vaut la valeur absolue de leur différence : $|2-(-3{,}5)|=|2+3{,}5|=|5{,}5|=5{,}5$. On peut aussi compter 3,5 unités de $-3{,}5$ jusqu'à 0, puis 2 unités de 0 jusqu'à 2, soit $3{,}5+2=5{,}5$. $1{,}5$ vient d'une soustraction $3{,}5-2$ incorrecte, et une distance ne peut pas être négative.",
    ),
    Item(
        aoc="absval", difficulty="medium", topic="Valeur absolue et ordre",
        stem='Quel nombre a la plus grande valeur absolue : $-9$, $7$, $-3$, $5$ ?',
        answer='$-9$', distractors=['$7$', '$-3$', '$5$'],
        explanation="La valeur absolue mesure la distance à zéro : $|-9|=9$, $|7|=7$, $|-3|=3$ et $|5|=5$. La plus grande distance est 9, donc c'est $-9$ qui a la plus grande valeur absolue, même si c'est le plus petit des quatre nombres.",
    ),
    Item(
        aoc="sequences", difficulty="medium", topic="Arithmetic sequence common difference",
        stem="An arithmetic sequence has $u_1 = 5$ and $u_4 = 20$. What is the common difference?",
        answer="$5$", distractors=["$15$", "$4$", "$3$"],
        explanation="In an arithmetic sequence, $u_4 = u_1 + 3d$. So $20 = 5 + 3d$, which gives $3d = 15$ and $d = 5$. Check: $5, 10, 15, 20$. The value $15$ is the total increase (forgetting to divide by the 3 steps), $4$ divides by 4 instead of 3, and $3$ gives the number of steps rather than the difference.",
    ),
])

GRADE10["semi_final"] = Phase("Grade 10 — MYP 5", "semi_final", [
    Item(
        aoc="sequences", difficulty="hard", topic="Geometric term formula",
        stem="A geometric sequence has $u_1=4$ and common ratio $\\frac{1}{2}$. What is $u_6$?",
        answer="$\\frac{1}{8}$", distractors=["$\\frac{1}{4}$", "$\\frac{1}{16}$", "$\\frac{1}{2}$"],
        explanation="Each term halves: 4, 2, 1, $\\frac{1}{2}$, $\\frac{1}{4}$, $\\frac{1}{8}$. With the formula, $u_6=4\\times(\\frac{1}{2})^{5}=4\\times\\frac{1}{32}=\\frac{1}{8}$: the exponent is 5 because five halvings separate the first term from the sixth. $\\frac{1}{4}$ is the fifth term and $\\frac{1}{16}$ the seventh.",
    ),
    Item(
        aoc="absval", difficulty="hard", topic="Inéquation avec valeur absolue",
        stem="Quels nombres $x$ vérifient $|x+1|\\ge4$ ?",
        answer="$x\\le-5$ ou $x\\ge3$",
        distractors=["$-5\\le x\\le3$", "$x\\ge3$ seulement", "$x\\le-3$ ou $x\\ge5$"],
        explanation="La distance entre $x$ et $-1$ doit être au moins 4. Les points sont donc à 4 unités ou plus de $-1$ : $-1-4=-5$ et $-1+4=3$. On obtient $x\\le-5$ ou $x\\ge3$. L'intervalle $[-5\\,;\\,3]$ correspond à $|x+1|\\le4$, donc à l'inégalité inverse.",
    ),
    Item(
        aoc="compare_change", difficulty="hard", topic="Evaluating an exponential expression",
        stem="What is the value of $3\\times2^{4}-2\\times2^{3}$?",
        answer="$32$", distractors=["$24$", "$64$", "$16$"],
        explanation="Evaluate the powers first: $2^4=16$ and $2^3=8$. Then $3\\times16=48$ and $2\\times8=16$, so the expression is $48-16=32$. A neater route is $3\\times16-2\\times8=48-16=32$, or factor out $2^3$: $2^3(3\\times2-2)=8\\times4=32$. 64 doubles the answer.",
    ),
    Item(
        aoc="compare_change", difficulty="hard", topic="Exponential growth over repeated periods",
        stem="An investment of 800 F doubles every 5 years. What is its value after 20 years?",
        answer="$12\\,800$ F", distractors=["$6\\,400$ F", "$3\\,200$ F", "$16\\,000$ F"],
        explanation="Twenty years contain $20\\div5=4$ doubling periods. Starting from 800 F, the value becomes $800\\times2^4=800\\times16=12\\,800$ F. Step by step: $800 \\to 1\\,600 \\to 3\\,200 \\to 6\\,400 \\to 12\\,800$. $6\\,400$ F stops after 3 periods (15 years), $3\\,200$ F after 2 periods, and $16\\,000$ F would mean 5 doubling periods.",
    ),
    Item(
        aoc="probability", difficulty="hard", topic="Conditional probability",
        stem="In a class, 60% of pupils study Spanish and 25% study both Spanish and French. Given that a pupil studies Spanish, what is the probability that they also study French?",
        answer="$\\frac{5}{12}$", distractors=["$\\frac{1}{4}$", "$\\frac{3}{5}$", "$\\frac{17}{20}$"],
        explanation="The conditional probability restricts the sample to the Spanish pupils: $P(F\\mid S)=\\frac{P(F\\cap S)}{P(S)}=\\frac{0.25}{0.60}=\\frac{25}{60}=\\frac{5}{12}$. $\\frac{1}{4}$ forgets to divide by the 60%, $\\frac{3}{5}$ gives $P(S)$ instead, and $\\frac{17}{20}$ comes from adding $25\\%$ and $60\\%$ without dividing.",
    ),
    Item(
        aoc="absval", difficulty="hard", topic="Inéquation avec valeur absolue",
        stem="Quel est l'ensemble des solutions de l'inéquation $|2x+3| \\le 5$ ?",
        answer="$[-4\\,;\\,1]$", distractors=["$]-4\\,;\\,1[$", "$[-1\\,;\\,4]$", "$[-8\\,;\\,2]$"],
        explanation="L'inéquation $|2x+3| \\le 5$ signifie $-5 \\le 2x+3 \\le 5$. On soustrait 3 à chaque membre : $-8 \\le 2x \\le 2$. Puis on divise par 2 (positif, donc le sens ne change pas) : $-4 \\le x \\le 1$. L'ensemble des solutions est donc $[-4\\,;\\,1]$, bornes incluses car l'inégalité est large. $]-4\\,;\\,1[$ exclut les bornes à tort, $[-1\\,;\\,4]$ inverse les bornes, et $[-8\\,;\\,2]$ oublie la division par 2.",
    ),
    Item(
        aoc="sequences", difficulty="hard", topic="Linear pattern generalisation",
        stem="A pattern uses 4 matches for figure 1, 7 for figure 2 and 10 for figure 3. How many matches does figure 10 use?",
        answer="$31$", distractors=["$30$", "$34$", "$40$"],
        explanation="The count grows by 3 each time, so the formula is $4+3(n-1)=3n+1$. For $n=10$: $3\\times10+1=31$. Using $3n$ alone would count only the increases and give 30, ignoring the first term, while 34 applies the rule 10 times instead of 9.",
        figure={"kind": "shape_pattern", "version": 1, "title": "Matchstick figures", "patterns": [{"label": "Figure 1", "squares": 1, "dots": 4}, {"label": "Figure 2", "squares": 2, "dots": 7}, {"label": "Figure 3", "squares": 3, "dots": 10}]},
    ),
    Item(
        aoc="thales", difficulty="hard", topic="Thalès avec un rapport de réduction",
        stem="Un triangle ABC a pour côtés $AB=12$ cm, $AC=15$ cm et $BC=18$ cm. On trace la parallèle à $(BC)$ passant par le milieu de $[AB]$. Quelle est la longueur du segment découpé sur $[AC]$ ?",
        answer="$7{,}5$ cm", distractors=["$9$ cm", "$6$ cm", "$15$ cm"],
        explanation="Le point de $[AB]$ est le milieu, donc le rapport de réduction est $\\frac{1}{2}$. D'après Thalès, le segment découpé sur $[AC]$ vaut $\\frac{1}{2}\\times AC=\\frac{1}{2}\\times15=7{,}5$ cm. $9$ cm correspond à la moitié de $BC$, $6$ cm à la moitié de $AB$, et $15$ cm garde la longueur entière.",
    ),
    Item(
        aoc="probability", difficulty="hard", topic="Probability of at least one",
        stem="A die is rolled twice. What is the probability of getting at least one 6?",
        answer="$\\frac{11}{36}$", distractors=["$\\frac{1}{6}$", "$\\frac{1}{3}$", "$\\frac{1}{36}$"],
        explanation="Use the complement: $P(\\text{no 6 in two rolls})=(\\frac{5}{6})^2=\\frac{25}{36}$, so $P(\\text{at least one 6})=1-\\frac{25}{36}=\\frac{11}{36}$. Adding $\\frac{1}{6}+\\frac{1}{6}$ would double count the double-6 outcome, and $\\frac{1}{36}$ is the probability of two sixes.",
    ),
    Item(
        aoc="reals", difficulty="competition", topic="Comparaison de réels",
        stem='Quel est le plus petit de ces nombres : $\\sqrt{10}$, $\\pi$, $\\frac{22}{7}$ ?',
        answer='$\\pi$', distractors=['$\\sqrt{10}$', '$\\frac{22}{7}$', 'Les trois sont égaux'],
        explanation="On compare des valeurs approchées : $\\sqrt{10}\\approx3{,}162$, $\\pi\\approx3{,}142$ et $\\frac{22}{7}\\approx3{,}143$. Les trois nombres sont très proches mais $\\pi$ est le plus petit, d'environ $0{,}001$ sous $\\frac{22}{7}$ et $0{,}02$ sous $\\sqrt{10}$. $\\frac{22}{7}$ n'est qu'une valeur approchée de $\\pi$, et elle est plus grande que lui.",
    ),
    Item(
        aoc="reals", difficulty="hard", lang="fr", topic="Opérations sur les réels",
        stem="Que vaut $\\sqrt{50}-\\sqrt{18}$ ?",
        answer="$2\\sqrt{2}$", distractors=["$\\sqrt{32}$", "$4\\sqrt{2}$", "$\\sqrt{68}$"],
        explanation="On simplifie chaque racine : $\\sqrt{50}=\\sqrt{25\\times2}=5\\sqrt{2}$ et $\\sqrt{18}=\\sqrt{9\\times2}=3\\sqrt{2}$. Donc $\\sqrt{50}-\\sqrt{18}=5\\sqrt{2}-3\\sqrt{2}=2\\sqrt{2}$. On ne peut pas soustraire les radicandes directement : $\\sqrt{32}$ serait le résultat de $50-18$ sous la racine, ce qui est faux.",
    ),
    Item(
        aoc="compare_change", difficulty="hard", topic="Compound percentage growth",
        stem="An investment of 1,000 F grows by 10% each year. Which expression gives its value after 3 years?",
        answer="$1\,000\\times1.1^{3}$", distractors=["$1\,000\\times1.1\\times3$", "$1\,000+3\\times100$", "$1\,000\\times1.1\\times3\\times3$"],
        explanation="A 10% increase multiplies the amount by 1.1 each year, and the three years compound: $1\,000\\times1.1^3=1\,331$ F. Multiplying the yearly factor by 3 treats the growth as three separate single years instead of compounding; $1\,000+300$ is the linear model, and $1\,000\\times1.1\\times3\\times3$ applies the 10% twice and then triples the result.",
    ),
    Item(
        aoc="intervalles", difficulty="hard", topic="Encadrement et intervalle",
        stem="Quel intervalle correspond aux nombres $x$ tels que $|x-3|\\le2$ ?",
        answer="$[1\\,;\\,5]$", distractors=["$[-2\\,;\\,2]$", "$]1\\,;\\,5[$", "$[3\\,;\\,5]$"],
        explanation="La condition $|x-3|\\le2$ signifie que la distance entre $x$ et 3 est au plus 2 : $x$ va donc de $3-2=1$ à $3+2=5$, bornes incluses, soit $[1\\,;\\,5]$. L'intervalle $[-2\\,;\\,2]$ oublie le centre 3, et un crochet ouvert exclurait des valeurs qui vérifient l'inégalité large.",
    ),
    Item(
        aoc="absval", difficulty="hard", topic="Inéquation avec valeur absolue",
        stem="Quel est l'ensemble des solutions de l'inéquation $|3x-6| > 9$ ?",
        answer="$]-\\infty\\,;\\,-1[ \\cup ]5\\,;\\,+\\infty[$",
        distractors=["$]-1\\,;\\,5[$", "$]-\\infty\\,;\\,-5[ \\cup ]1\\,;\\,+\\infty[$", "$]-\\infty\\,;\\,-1] \\cup [5\\,;\\,+\\infty[$"],
        explanation="On résout $|3x-6|>9$ en deux cas. Cas 1 : $3x-6>9$, donc $3x>15$ et $x>5$. Cas 2 : $3x-6<-9$, donc $3x<-3$ et $x<-1$. La solution est la réunion $]-\\infty\\,;\\,-1[ \\cup ]5\\,;\\,+\\infty[$. $]-1\\,;\\,5[$ correspond à l'inégalité inverse $|3x-6|<9$, et les crochets fermés seraient incorrects car l'inégalité est stricte.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Geometric sequence from two terms",
        stem="A geometric sequence has $u_2 = 12$ and $u_5 = 324$. What is the value of $u_1 + u_3$?",
        answer="$40$", distractors=["$48$", "$36$", "$16$"],
        explanation="Since $u_5 = u_2 \\times r^{3}$, we get $324 = 12 \\times r^3$, so $r^3 = 27$ and $r = 3$. Then $u_1 = \\frac{u_2}{r} = \\frac{12}{3} = 4$ and $u_3 = u_2 \\times r = 12 \\times 3 = 36$. Therefore $u_1 + u_3 = 4 + 36 = 40$. $48$ comes from taking $u_1=12$ without dividing by $r$, $36$ gives only $u_3$, and $16$ gives $u_1 + u_2$ instead.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Conditional probability from counts",
        stem="In a group of 40 people, 12 are left-handed, 10 are left-handed and wear glasses, and 25 wear glasses. Given that a person wears glasses, what is the probability that they are left-handed?",
        answer="$\\frac{2}{5}$", distractors=["$\\frac{1}{4}$", "$\\frac{10}{12}$", "$\\frac{12}{40}$"],
        explanation="Restrict to the people who wear glasses: $P(L\\mid G)=\\frac{10}{25}=\\frac{2}{5}$. The 25 people with glasses form the new whole group, and 10 of them are left-handed. $\\frac{10}{12}$ reverses the condition, and $\\frac{12}{40}$ ignores the condition entirely.",
    ),
    Item(
        aoc="absval", difficulty="competition", topic="Valeur absolue et distance",
        stem="Quels nombres sont à une distance de 3 du nombre $-2$ ?",
        answer="$1$ et $-5$", distractors=["$1$ seulement", "$5$ et $-1$", "$3$ et $-3$"],
        explanation="Les solutions de $|x-(-2)|=3$, c'est-à-dire $|x+2|=3$, sont $x=-2+3=1$ et $x=-2-3=-5$. Vérification : $|1+2|=3$ et $|-5+2|=|-3|=3$. L'erreur classique consiste à oublier le signe du centre et à répondre $5$ et $-1$.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Arithmetic sequence reasoning",
        stem="In an arithmetic sequence, $u_5=23$ and the common difference is 4. What is $u_1$?",
        answer="$7$", distractors=["$3$", "$11$", "$27$"],
        explanation="Going back from $u_5$ to $u_1$ means removing four steps of 4: $u_1=23-4\\times4=23-16=7$. Check forwards: $7, 11, 15, 19, 23$. Subtracting only three steps gives 11, and 3 comes from subtracting five steps.",
    ),
    Item(
        aoc="reals", difficulty="competition", topic="Encadrement de réels",
        stem="On sait que $3{,}14 < \\pi < 3{,}15$. Quel encadrement obtient-on pour $2\\pi - 1$ ?",
        answer="$5{,}28 < 2\\pi - 1 < 5{,}30$", distractors=["$6{,}28 < 2\\pi - 1 < 6{,}30$", "$5{,}28 < 2\\pi - 1 < 5{,}29$", "$2{,}14 < 2\\pi - 1 < 2{,}15$"],
        explanation="On multiplie d'abord l'encadrement par 2 (nombre positif, l'ordre est conservé) : $2 \\times 3{,}14 < 2\\pi < 2 \\times 3{,}15$, soit $6{,}28 < 2\\pi < 6{,}30$. Puis on retranche 1 à chaque membre : $6{,}28 - 1 < 2\\pi - 1 < 6{,}30 - 1$, donc $5{,}28 < 2\\pi - 1 < 5{,}30$. $6{,}28 < 2\\pi - 1 < 6{,}30$ oublie de retrancher 1, et $2{,}14 < 2\\pi - 1 < 2{,}15$ retranche 1 sans avoir multiplié par 2.",
    ),
    Item(
        aoc="reals", difficulty="competition", topic="Réels et encadrements",
        stem="Quel est le plus petit entier $n$ tel que $2^n>1\\,000$ ?",
        answer="$10$", distractors=["$9$", "$11$", "$100$"],
        explanation="On calcule les puissances de 2 : $2^9=512$ et $2^{10}=1\\,024$. Comme $512<1\\,000$ et $1\\,024>1\\,000$, le plus petit entier qui convient est 10. La réponse 9 est trop petite, 11 fonctionne mais n'est pas le plus petit, et 100 confond la puissance avec le résultat.",
    ),
    Item(
        aoc="irrational", difficulty="competition", lang="fr", topic="Rationalising a denominator",
        stem="Quelle expression est égale à $\\frac{6}{\\sqrt{3}}$ ?",
        answer="$2\\sqrt{3}$", distractors=["$\\sqrt{2}$", "$3\\sqrt{2}$", "$\\frac{\\sqrt{3}}{2}$"],
        explanation="On multiplie le numérateur et le dénominateur par $\\sqrt{3}$ : $\\frac{6\\sqrt{3}}{\\sqrt{3}\\times\\sqrt{3}}=\\frac{6\\sqrt{3}}{3}=2\\sqrt{3}$. Cette manipulation ne change pas la valeur de l'expression car on multiplie par $\\frac{\\sqrt{3}}{\\sqrt{3}}=1$, et elle fait disparaître la racine du dénominateur.",
    ),
])

GRADE10["final"] = Phase("Grade 10 — MYP 5", "final", [
    Item(
        aoc="sequences", difficulty="competition", topic="Backwards geometric sequence",
        stem="A geometric sequence has $u_2=6$ and $u_5=162$. What is the common ratio?",
        answer="$3$", distractors=["$2$", "$27$", "$\\frac{1}{3}$"],
        explanation="Three multiplications separate $u_2$ from $u_5$: $u_5=u_2\\times r^3$, so $162=6r^3$ and $r^3=27$, giving $r=3$. Check: $2, 6, 18, 54, 162$ with $u_1=2$. Using two steps instead of three would suggest $r^2=27$, which is not a whole number.",
    ),
    Item(
        aoc="thales", difficulty="competition", topic="Thalès croisé",
        stem="Deux droites sécantes en A sont coupées par deux parallèles : sur la première, $AB=5$ cm et $AD=8$ cm ; sur la seconde, $AC=7{,}5$ cm. Quelle est la longueur $AE$ ?",
        answer="$12$ cm", distractors=["$9$ cm", "$4{,}7$ cm", "$15$ cm"],
        explanation="Avec les parallèles $(BC)$ et $(DE)$, Thalès donne $\\frac{AB}{AD}=\\frac{AC}{AE}$, soit $\\frac{5}{8}=\\frac{7{,}5}{AE}$. On obtient $5\\times AE=60$, donc $AE=12$ cm. $9$ cm correspondrait à un rapport de $\\frac{3}{4}$ et $4{,}7$ cm inverse les rapports.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Conditional probability with a tree",
        stem="A box holds 4 white and 6 black balls. Two balls are drawn without replacement. What is the probability that both are white?",
        answer="$\\frac{2}{15}$", distractors=["$\\frac{4}{25}$", "$\\frac{2}{5}$", "$\\frac{1}{5}$"],
        explanation="The first ball is white with probability $\\frac{4}{10}$. Without replacement one white ball has left the box, so the second is white with probability $\\frac{3}{9}$. Multiply: $\\frac{4}{10}\\times\\frac{3}{9}=\\frac{12}{90}=\\frac{2}{15}$. $\\frac{4}{25}$ would be right with replacement, and $\\frac{2}{5}$ is the probability for the first ball only.",
    ),
    Item(
        aoc="compare_change", difficulty="competition", topic="Exponential reasoning",
        stem="A quantity halves every 6 hours. It starts at 800. What is its value after 18 hours?",
        answer="$100$", distractors=["$200$", "$400$", "$50$"],
        explanation="Eighteen hours is three halving periods of 6 hours: $800\\to400\\to200\\to100$. In one expression, $800\\times(\\frac{1}{2})^{3}=800\\times\\frac{1}{8}=100$. 200 is after two periods (12 hours), and 50 would need four periods.",
    ),
    Item(
        aoc="reals", difficulty="competition", lang="fr", topic="Réels : simplification",
        stem="Que vaut $\\frac{\\sqrt{75}}{\\sqrt{3}}$ ?",
        answer="$5$", distractors=["$\\sqrt{25}$ n'est pas un entier, donc $25$", "$15$", "$\\sqrt{72}$"],
        explanation="On peut réunir les racines sous un même radical car $\\sqrt{a}/\\sqrt{b}=\\sqrt{a/b}$ : $\\frac{\\sqrt{75}}{\\sqrt{3}}=\\sqrt{\\frac{75}{3}}=\\sqrt{25}=5$. On retrouve le même résultat en simplifiant d'abord $\\sqrt{75}=5\\sqrt{3}$, puis $\\frac{5\\sqrt{3}}{\\sqrt{3}}=5$. Le résultat est bien un entier.",
    ),
    Item(
        aoc="absval", difficulty="competition", topic="Inéquation et valeur absolue",
        stem="Combien de nombres entiers vérifient $|x-1|<2{,}5$ ?",
        answer="$5$", distractors=["$4$", "$6$", "$2$"],
        explanation="La condition signifie que la distance entre $x$ et 1 est inférieure à 2,5 : les solutions réelles vont de $-1{,}5$ à $3{,}5$ exclus. Les entiers de cet intervalle sont $-1, 0, 1, 2, 3$, soit 5 nombres. On vérifie un cas limite : $|-3-1|=4>2{,}5$ est exclu.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Sum of a geometric sequence",
        stem="What is the sum of the first 5 terms of the geometric sequence with $u_1=3$ and $r=2$?",
        answer="$93$", distractors=["$96$", "$62$", "$48$"],
        explanation="The terms are $3, 6, 12, 24, 48$, whose sum is $3+6+12+24+48=93$. The formula $u_1\\frac{r^5-1}{r-1}=3\\times\\frac{32-1}{1}=3\\times31=93$ confirms it. $96$ adds a sixth term of 3, and $62$ forgets the first term.",
    ),
    Item(
        aoc="absval", difficulty="competition", lang="fr", topic="Valeur absolue : distance entre deux nombres",
        stem="Que vaut $|\\sqrt{2}-1|+|1-\\sqrt{2}|$ ?",
        answer="$2\\sqrt{2}-2$", distractors=["$0$", "$2$", "$2-2\\sqrt{2}$"],
        explanation="Comme $\\sqrt{2}>1$, on a $|\\sqrt{2}-1|=\\sqrt{2}-1$. En revanche $1-\\sqrt{2}$ est négatif, donc $|1-\\sqrt{2}|=\\sqrt{2}-1$. La somme vaut $2(\\sqrt{2}-1)=2\\sqrt{2}-2$, soit environ $0{,}83$. La réponse $0$ viendrait d'une erreur de signe, et $2$ oublie les racines.",
    ),
    Item(
        aoc="thales", difficulty="competition", topic="Thalès et calcul de deux longueurs",
        stem="Dans la configuration de Thalès, $AB=9$ cm, $AM=3$ cm et $AC=12$ cm. Quelle est la longueur $MN$ si $BC=15$ cm ?",
        answer="$5$ cm", distractors=["$9$ cm", "$4$ cm", "$6$ cm"],
        explanation="Le rapport de réduction est $\\frac{AM}{AB}=\\frac{3}{9}=\\frac{1}{3}$. D'après Thalès, $MN=\\frac{1}{3}\\times BC=\\frac{1}{3}\\times15=5$ cm. $9$ cm correspond au tiers de $AB$… non, à $AB$ divisé par 3 fois 3, confusion classique : il faut multiplier $BC$ par le rapport, et $4$ cm vient du rapport $\\frac{3}{12}$.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Probability with a condition on two events",
        stem="A fair die is rolled. Given that the result is even, what is the probability that it is a multiple of 3?",
        answer="$\\frac{1}{3}$", distractors=["$\\frac{1}{6}$", "$\\frac{1}{2}$", "$\\frac{1}{4}$"],
        explanation="Knowing the result is even restricts the outcomes to $\\{2,4,6\\}$. Among these, only 6 is a multiple of 3, so the probability is $\\frac{1}{3}$. The unconditional probability of a multiple of 3 is $\\frac{2}{6}=\\frac{1}{3}$ by coincidence, but the conditional calculation has 3 possible outcomes, not 6.",
    ),
    Item(
        aoc="absval", difficulty="competition", topic="Équation avec valeur absolue",
        stem="Quel est l'ensemble des solutions de l'équation $|x-1| + |x-5| = 4$ ?",
        answer="$[1\\,;\\,5]$", distractors=["$\\{1\\,;\\,5\\}$", "$]1\\,;\\,5[$", "$[2\\,;\\,4]$"],
        explanation="La distance entre 1 et 5 vaut $|5-1|=4$. Pour tout $x$ compris entre 1 et 5, on a $|x-1|+|x-5|=(x-1)+(5-x)=4$. Si $x<1$, alors $|x-1|+|x-5|=(1-x)+(5-x)=6-2x>4$. Si $x>5$, alors $|x-1|+|x-5|=(x-1)+(x-5)=2x-6>4$. L'égalité est donc vérifiée exactement pour $x\\in[1\\,;\\,5]$. $\\{1\\,;\\,5\\}$ ne garde que les bornes et $[2\\,;\\,4]$ oublie une partie des solutions.",
    ),
    Item(
        aoc="intervalles", difficulty="competition", lang="fr", topic="Réunion et intersection",
        stem="Que vaut $[-2\\,;\\,3]\\cap[1\\,;\\,5[$ ?",
        answer="$[1\\,;\\,3]$", distractors=["$[-2\\,;\\,5[$", "$[1\\,;\\,5[$", "$[-2\\,;\\,1]$"],
        explanation="L'intersection garde les nombres communs aux deux intervalles. Le plus petit des deux plus grands bornes est 3, et le plus grand des deux plus petits est 1 : les deux bornes 1 et 3 appartiennent aux deux intervalles, donc l'intersection est $[1\\,;\\,3]$. $[-2\\,;\\,5[$ est la réunion.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Arithmetic and geometric together",
        stem="A sequence starts at 1 and each term is obtained by adding 2 then doubling: $1\\to6\\to16\\to36$. What is the next term?",
        answer="$76$", distractors=["$56$", "$72$", "$74$"],
        explanation="Apply the rule to the last term: add 2 to get $36+2=38$, then double to get $38\\times2=76$. Checking the rule on earlier steps confirms the order: $16+2=18$ and $18\\times2=36$. Adding 20 as a step would give 56, which misreads the rule.",
    ),
    Item(
        aoc="reals", difficulty="competition", topic="Encadrement par deux décimaux",
        stem="Quel nombre est compris entre $2{,}2$ et $2{,}3$ ?",
        answer="$\\sqrt{5}$", distractors=["$\\frac{11}{5}$", "$\\sqrt{3}$", "$\\frac{23}{10}$"],
        explanation="On calcule les carrés des bornes : $2{,}2^2=4{,}84$ et $2{,}3^2=5{,}29$. Comme $4{,}84<5<5{,}29$, on a $2{,}2<\\sqrt{5}<2{,}3$. Le nombre $\\frac{11}{5}=2{,}2$ est sur la borne, $\\sqrt{3}\\approx1{,}73$ est trop petit et $\\frac{23}{10}=2{,}3$ est la borne supérieure : aucun n'est strictement entre les deux.",
    ),
    Item(
        aoc="reals", difficulty="competition", topic="Puissances et racines",
        stem="Quelle expression est égale à $\\sqrt{8}\\times\\sqrt{2}$ ?",
        answer="$4$", distractors=["$\\sqrt{10}$", "$2\\sqrt{2}$", "$16$"],
        explanation="On réunit les racines : $\\sqrt{8}\\times\\sqrt{2}=\\sqrt{8\\times2}=\\sqrt{16}=4$. On peut aussi écrire $\\sqrt{8}=2\\sqrt{2}$, d'où $2\\sqrt{2}\\times\\sqrt{2}=2\\times2=4$. $\\sqrt{10}$ additionne les radicandes au lieu de les multiplier.",
    ),
    Item(
        aoc="compare_change", difficulty="competition", topic="Exponential expression evaluation",
        stem="Which is larger: $2^{10}$ or $10^{3}$?",
        answer="$2^{10}$, by 24", distractors=["$10^{3}$, by 970", "$2^{10}$, by 1000", "They are equal"],
        explanation="Compute both: $2^{10}=1\\,024$ and $10^3=1\,000$. The difference is $1\,024-1\,000=24$, so $2^{10}$ is larger by 24. The option '$10^3$ by 970' swaps the two numbers and subtracts the wrong way; '$2^{10}$ by $1\,000$' confuses the difference with the value of the other power, and comparing exponents (10 against 3) would wrongly favour $10^3$.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Probability of an intersection",
        stem="Two events have $P(A)=0.5$, $P(B)=0.4$ and $P(A\\cup B)=0.7$. What is $P(A\\cap B)$?",
        answer="$0.2$", distractors=["$0.9$", "$0.1$", "$0.3$"],
        explanation="Rearrange the addition rule: $P(A\\cap B)=P(A)+P(B)-P(A\\cup B)=0.5+0.4-0.7=0.2$. A value of $0.9$ would be $P(A)+P(B)$ without subtracting the union, and $0.1$ would come from subtracting $0.8$ instead of $0.7$.",
    ),
    Item(
        aoc="rationals", difficulty="competition", topic="Rationnels et réels",
        stem="Le nombre $0{,}333\\ldots$ (trois se répétant indéfiniment) est égal à :",
        answer="$\\frac{1}{3}$", distractors=["$\\frac{333}{1\\,000}$", "$\\frac{3}{10}$", "un nombre irrationnel"],
        explanation="On note $x=0{,}333\\ldots$ Alors $10x=3{,}333\\ldots$ et $10x-x=3$, donc $9x=3$ et $x=\\frac{1}{3}$. La fraction $\\frac{333}{1\\,000}=0{,}333$ n'a que trois décimales et ne vaut pas exactement $\\frac{1}{3}$ : l'écriture décimale de $\\frac{1}{3}$ est infinie et périodique.",
    ),
    Item(
        aoc="thales", difficulty="competition", topic="Thalès et proportionnalité",
        stem="Dans une configuration de Thalès, les longueurs du petit triangle valent les $\\frac{3}{5}$ de celles du grand. Si le grand triangle a un côté de 25 cm, quelle est la longueur correspondante dans le petit ?",
        answer="$15$ cm", distractors=["$40$ cm", "$22$ cm", "$10$ cm"],
        explanation="Le rapport de réduction est donné : $\\frac{3}{5}$. La longueur correspondante vaut donc $\\frac{3}{5}\\times25=15$ cm, car $25\\div5=5$ et $3\\times5=15$. $40$ cm correspondrait à une augmentation et $22$ cm à une soustraction de 3.",
    ),
    Item(
        aoc="intervalles", difficulty="competition", topic="Intersection et condition",
        stem="Quel est l'ensemble des nombres $x$ tels que $x\\ge-2$ et $x<3$ ?",
        answer='$[-2\\,;\\,3[$', distractors=['$]-2\\,;\\,3]$', '$[-2\\,;\\,3]$', '$]-\\infty\\,;\\,3[$'],
        explanation="Les deux conditions doivent être vraies en même temps : $x$ est au moins $-2$ (borne incluse) et strictement inférieur à 3 (borne exclue). L'ensemble est donc $[-2\\,;\\,3[$. $]-\\infty\\,;\\,3[$ garde des nombres plus petits que $-2$, ce qui viole la première condition.",
    ),
    Item(
        aoc="reals", difficulty="competition", topic="Encadrement et racine",
        stem='Sachant que $1{,}41<\\sqrt{2}<1{,}42$, quel encadrement obtient-on pour $3\\sqrt{2}$ ?',
        answer='$4{,}23<3\\sqrt{2}<4{,}26$', distractors=['$4{,}23<3\\sqrt{2}<4{,}24$', '$1{,}41<3\\sqrt{2}<1{,}42$', '$3{,}41<3\\sqrt{2}<3{,}42$'],
        explanation="On multiplie chaque membre de l'encadrement par 3, qui est positif, donc l'ordre est conservé : $3\\times1{,}41=4{,}23$ et $3\\times1{,}42=4{,}26$. D'où $4{,}23<3\\sqrt{2}<4{,}26$. Additionner 3 au lieu de multiplier donnerait l'encadrement $4{,}41$ à $4{,}42$, qui est faux.",
    ),
    Item(
        aoc="thales", difficulty="competition", topic="Thalès et réduction d'aire",
        stem="Deux triangles sont dans une configuration de Thalès avec un rapport de réduction de $\\frac{2}{3}$. Si l'aire du grand triangle vaut 45 cm², quelle est celle du petit ?",
        answer='$20$ cm²', distractors=['$30$ cm²', '$13{,}5$ cm²', '$22{,}5$ cm²'],
        explanation="Dans une réduction de rapport $k$, les longueurs sont multipliées par $k$ et les aires par $k^2$. Ici $k=\\frac{2}{3}$, donc l'aire du petit triangle vaut $45\\times(\\frac{2}{3})^2=45\\times\\frac{4}{9}=20$ cm². Utiliser le rapport simple donnerait $30$ cm², ce qui ne tient pas compte du carré.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Conditional probability with two dice",
        stem="Two fair dice are rolled. Given that the sum is 8, what is the probability that at least one die shows a 5?",
        answer="$\\frac{2}{5}$", distractors=["$\\frac{1}{6}$", "$\\frac{5}{36}$", "$\\frac{1}{3}$"],
        explanation="The outcomes with sum 8 are $(2,6), (3,5), (4,4), (5,3), (6,2)$: 5 equally likely outcomes. Among these, the ones containing a 5 are $(3,5)$ and $(5,3)$, so 2 outcomes. The conditional probability is therefore $\\frac{2}{5}$. $\\frac{5}{36}$ uses 36 as the denominator instead of restricting to sum 8, $\\frac{1}{6}$ counts one outcome out of 6, and $\\frac{1}{3}$ uses the wrong restricted total.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Recursive sequence",
        stem="A sequence is defined by $u_1 = 1$ and $u_{n+1} = 2u_n + n$. What is the value of $u_4$?",
        answer="$19$", distractors=["$18$", "$16$", "$42$"],
        explanation="Apply the rule step by step. $u_2 = 2u_1 + 1 = 2\\times1 + 1 = 3$. $u_3 = 2u_2 + 2 = 2\\times3 + 2 = 8$. $u_4 = 2u_3 + 3 = 2\\times8 + 3 = 19$. The distractor $18$ comes from using $n=2$ instead of $n=3$ in the last step ($2\\times8+2$), $16$ forgets to add $n$, and $42$ computes one more term ($u_5 = 2\\times19+4$).",
    ),
])

GRADE10["tie_breaker"] = Phase("Grade 10 — MYP 5", "tie_breaker", [
    Item(
        aoc="sequences", difficulty="competition", topic="Decisive arithmetic reasoning",
        stem="The sum of the first $n$ terms of an arithmetic sequence is $n^2+2n$. What is its first term?",
        answer="$3$", distractors=["$1$", "$2$", "$4$"],
        explanation="The first term is the sum of the first 1 term: $u_1=1^2+2\\times1=3$. The second term follows from $S_2=4+4=8$, so $u_2=8-3=5$ and the common difference is 2. Evaluating the formula at $n=0$ instead of $n=1$ would suggest a first term of 0.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Decisive conditional probability",
        stem="Two cards are drawn without replacement from four cards numbered 1 to 4. Given that the first card is odd, what is the probability that the second is also odd?",
        answer="$\\frac{1}{3}$", distractors=["$\\frac{1}{2}$", "$\\frac{2}{3}$", "$\\frac{1}{4}$"],
        explanation="The odd cards are 1 and 3. If the first card is odd, one odd card has been removed, leaving one odd card among the three remaining cards: the probability is $\\frac{1}{3}$. The unconditional probability of drawing an odd card is $\\frac{2}{4}=\\frac{1}{2}$, which no longer applies once the first card is known.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Geometric sequence first term",
        stem="A geometric sequence has $u_2 = 6$ and $u_4 = 54$. What is $u_1$?",
        answer="$2$", distractors=["$3$", "$18$", "$1$"],
        explanation="Since $u_4 = u_2 \\times r^2$, we have $54 = 6 \\times r^2$, so $r^2 = 9$ and the common ratio is $r = 3$. Then $u_1 = \\frac{u_2}{r} = \\frac{6}{3} = 2$. Check: $2, 6, 18, 54$. $3$ confuses the ratio with the first term, $18$ gives $u_3$ instead of $u_1$, and $1$ comes from dividing by 6 instead of by 3.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Probability with repeated trials",
        stem="A fair coin is tossed 3 times. What is the probability of getting exactly 2 heads?",
        answer="$\\frac{3}{8}$", distractors=["$\\frac{1}{4}$", "$\\frac{1}{2}$", "$\\frac{2}{3}$"],
        explanation="There are $2^3 = 8$ equally likely outcomes. Exactly 2 heads occur in HHT, HTH and THH: 3 outcomes. So the probability is $\\frac{3}{8}$. $\\frac{1}{4}$ counts only 2 outcomes, $\\frac{1}{2}$ assumes half the outcomes qualify, and $\\frac{2}{3}$ confuses the number of heads with a probability.",
    ),
    Item(
        aoc="compare_change", difficulty="competition", topic="Decisive exponential comparison",
        stem="A bacteria culture triples every 20 minutes. It starts with 5 bacteria. How many are there after 1 hour?",
        answer="$135$", distractors=["$45$", "$405$", "$15$"],
        explanation="One hour is three 20-minute periods, so the population multiplies by $3^3=27$: $5\\times27=135$. Listing gives 15 after 20 minutes, 45 after 40 minutes and 135 after 60 minutes. $45$ stops one period early and $405$ goes one period too far.",
    ),
    Item(
        aoc="compare_change", difficulty="competition", topic="Comparing linear and exponential growth",
        stem="Plan A starts at 50 and increases by 30 after each step. Plan B starts at 5 and triples after each step. After how many steps is Plan B first greater than Plan A?",
        answer="4 steps", distractors=["3 steps", "5 steps", "2 steps"],
        explanation="Compute the values after each step. Plan A: $50, 80, 110, 140, 170$ (add 30 each time). Plan B: $5, 15, 45, 135, 405$ (multiply by 3 each time). After 3 steps, Plan A is $140$ and Plan B is $135$, so A is still greater. After 4 steps, Plan A is $170$ and Plan B is $405$, so Plan B becomes greater for the first time after 4 steps. The answer 3 steps is too early because $135 < 140$.",
    ),
    Item(
        aoc="intervalles", difficulty="competition", topic="Decisive interval",
        stem="Quel est l'ensemble des solutions de $2\\le x+3<7$ ?",
        answer="$[-1\\,;\\,4[$", distractors=["$[5\\,;\\,10[$", "$[-1\\,;\\,4]$", "$[2\\,;\\,7[$"],
        explanation="On retire 3 à chaque membre, et l'ordre est conservé : $2-3\\le x<7-3$, soit $-1\\le x<4$. L'ensemble est donc $[-1\\,;\\,4[$, avec la borne $-1$ incluse et la borne 4 exclue. L'intervalle $[5\\,;\\,10[$ vient d'une addition au lieu d'une soustraction.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Decisive arithmetic sequence",
        stem="An arithmetic sequence has $u_1=7$ and $u_{10}=43$. What is the common difference?",
        answer="$4$", distractors=["$3.6$", "$5$", "$36$"],
        explanation="Nine steps separate the first term from the tenth: $u_{10}=u_1+9d$, so $43=7+9d$, giving $9d=36$ and $d=4$. Dividing 36 by 10 instead of 9 gives the tempting $3.6$; check: $7, 11, 15, 19, 23, 27, 31, 35, 39, 43$.",
    ),
    Item(
        aoc="thales", difficulty="competition", topic="Decisive ratio",
        stem="Deux triangles sont dans une configuration de Thalès. Le petit a un périmètre de 18 cm, le grand de 45 cm. Quel est le rapport de réduction ?",
        answer="$\\frac{2}{5}$", distractors=["$\\frac{5}{2}$", "$\\frac{45}{18}$", "$\\frac{1}{2}$"],
        explanation="Le rapport de réduction est le quotient des longueurs du petit triangle par celles du grand : $\\frac{18}{45}$. En divisant les deux termes par 9, on obtient $\\frac{2}{5}$. La vérification est immédiate : $\\frac{2}{5}\\times45=18$. Le rapport $\\frac{5}{2}$ décrit l'agrandissement, pas la réduction, et $\\frac{45}{18}$ prend le grand triangle au numérateur.",
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Decisive probability",
        stem="A box has 5 red, 3 green and 2 blue balls. One is taken at random. What is the probability that it is not green?",
        answer="$\\frac{7}{10}$", distractors=["$\\frac{3}{10}$", "$\\frac{1}{2}$", "$\\frac{5}{10}$"],
        explanation="Use the complement: $P(\\text{not green})=1-P(\\text{green})=1-\\frac{3}{10}=\\frac{7}{10}$. Counting directly, the non-green balls are the 5 red plus the 2 blue, so $\\frac{7}{10}$. $\\frac{3}{10}$ is the probability of green, and $\\frac{5}{10}$ counts only the red balls.",
    ),
    Item(
        aoc="sequences", difficulty="competition", topic="Raisonnement décisif sur les suites",
        stem='A geometric sequence has $u_1 = 3$ and common ratio $2$. Which term is equal to $96$?',
        answer='$u_6$', distractors=['$u_5$', '$u_7$', '$u_8$'],
        explanation='Since $u_n=u_1\\times2^{n-1}=3\\times2^{n-1}$, set $3\\times2^{n-1}=96$, which gives $2^{n-1}=32=2^5$ and $n-1=5$, so $n=6$. Checking the sequence confirms it: $3, 6, 12, 24, 48, 96$. $u_5$ is $48$ (one step before), while $u_7$ would be $192$.',
    ),
    Item(
        aoc="probability", difficulty="competition", topic="Raisonnement décisif en probabilité",
        stem='A bag holds 3 white and 2 black balls. Two are drawn without replacement. What is the probability that they are different colours?',
        answer='$\\frac{3}{5}$', distractors=['$\\frac{3}{10}$', '$\\frac{2}{5}$', '$\\frac{1}{2}$'],
        explanation='Different colours means white then black, or black then white: $\\frac{3}{5}\\times\\frac{2}{4}+\\frac{2}{5}\\times\\frac{3}{4}=\\frac{6}{20}+\\frac{6}{20}=\\frac{12}{20}=\\frac{3}{5}$. The two same-colour events have total probability $\\frac{2}{5}$, and $1-\\frac{2}{5}=\\frac{3}{5}$ confirms the answer.',
    ),
])
