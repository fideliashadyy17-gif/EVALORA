# Corrigé complet — Abacus Mental Math Competition (Mission 10)

**Établissement :** Oak International School · **Langue :** anglais · **Statut :** `draft` (non ouvert aux élèves)

Ce corrigé couvre les **200 questions** de la banque vérifiée (`artifacts/m10/questions.json`,
200/200 `verify_bank.py`, 85 diagrammes `assessDiagramBlock`, 56 expressions de courbes,
0 erreur `test-function-graph.mjs`). Les énoncés et justifications sont en anglais,
langue d'examen ; l'encadrement et les identifiants de base sont présentés en français.

## Arborescence des 10 épreuves

| Classe | Phase | Code examen / session | Questions | Calculatrice |
| --- | --- | --- | ---: | --- |
| G11 | Elimination | `M10G11EL-AP26` | 20 | 3 question(s) graphing, 17 sans calculatrice |
| G11 | Quarter-Final | `M10G11QF-AP26` | 20 | 4 question(s) graphing, 16 sans calculatrice |
| G11 | Semi-Final | `M10SF11AP` | 20 | aucune |
| G11 | Final | `M10FN11AP` | 20 | aucune |
| G11 | Tie-Breaker | `M10G11TB-AP26` | 20 | 4 question(s) graphing, 16 sans calculatrice |
| G12 | Elimination | `M10G12EL-AP26` | 20 | aucune |
| G12 | Quarter-Final | `M10G12QF-AP26` | 20 | aucune |
| G12 | Semi-Final | `M10SF12AP` | 20 | aucune |
| G12 | Final | `M10FN12AP` | 20 | aucune |
| G12 | Tie-Breaker | `M10G12TB-AP26` | 20 | 1 question(s) graphing, 19 sans calculatrice |

Répartition des réponses correctes : **A–D = 5/5/5/5** dans chacune des 10 phases
(50 A, 50 B, 50 C, 50 D au total).

## Corrigé détaillé par phase

### G11 — Elimination

**G11-ELIMINATION-01** (unité 1.1 · Limits by algebraic simplification · easy · calc `none`)

Énoncé : Evaluate \lim_{x\to 3}\dfrac{x^2-4x+3}{x-3}.

- **✓** **A.** $2$
-     **B.** $4$
-     **C.** $-2$
-     **D.** $-4$

**Réponse : A — $2$**

*Justification :* Factor the numerator: x^2-4x+3=(x-3)(x-1). For x\ne 3 the quotient equals x-1, so the limit is 3-1=2.

`question_id=5436a6d9-06ac-4fd4-8515-e4adb5676137` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-02** (unité 1.1 · Estimating limits from a table · easy · visuel `table` · calc `none`)

Énoncé : Selected values of a function f are given in the table. Based on the table, what is \lim_{x\to 2}\bigl(f(x)-1\bigr)?

-     **A.** Does not exist
- **✓** **B.** $3$
-     **C.** $5$
-     **D.** $4$

**Réponse : B — $3$**

*Justification :* From both sides of x=2, the values of f(x) approach 4 even though f(2) is undefined. Subtracting 1 gives 4-1=3.

`question_id=357b9dae-3d1a-4d19-889f-43f17d2da897` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-03** (unité 1.3 · Intermediate Value Theorem · easy · calc `none`)

Énoncé : At 6 a.m. the temperature at the school courtyard is 14^\circC and at noon it is 27^\circC. The temperature is a continuous function of time. Which statement is guaranteed by the Intermediate Value Theorem?

-     **A.** The temperature at 9 a.m. equals the average of $14^\circ$C and $27^\circ$C.
-     **B.** The temperature reaches $21^\circ$C at exactly one time.
-     **C.** The temperature is strictly increasing throughout the morning.
- **✓** **D.** There is a time between 6 a.m. and noon when the temperature is exactly $21^\circ$C.

**Réponse : D — There is a time between 6 a.m. and noon when the temperature is exactly $21^\circ$C.**

*Justification :* Since 21 lies between 14 and 27 and temperature is continuous, the IVT guarantees at least one time c with T(c)=21. It does not guarantee monotonicity, uniqueness, or the value at a specific hour.

`question_id=4b87b45c-2b4e-4f93-89c6-5c246c346027` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-04** (unité 1.3 · Continuity at a point · medium · calc `none`)

Énoncé : Let f(x)=\begin{cases}kx+1,&x<3\\x^{2}+1,&x\ge 3\end{cases}. For what value of k is f continuous at x=3?

-     **A.** $10$
-     **B.** $4$
-     **C.** $2$
- **✓** **D.** $3$

**Réponse : D — $3$**

*Justification :* Continuity requires \lim_{x\to 3^{-}}f(x)=f(3): 3(3)+1=3^{2}+1, hence 3=3.

`question_id=7bf1cd45-d550-4a67-8253-7923b0277f8e` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-05** (unité 1.1 · One-sided limits from a graph · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. Find \lim_{x\to 2^{-}}f(x).

- **✓** **A.** $3$
-     **B.** $4$
-     **C.** $1$
-     **D.** Does not exist

**Réponse : A — $3$**

*Justification :* Approaching x=2 from the left follows the line y=x+1, giving 3.

`question_id=af461d1f-d0ed-4902-8dbf-0beaf440ee7a` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-06** (unité 1.1 · Removable discontinuity and limits · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph shows f(x)=\dfrac{x^{2}-4}{x-2} for x\ne 2, with f(2)=1. Find \lim_{x\to 2}\bigl(f(x)+2\bigr).

-     **A.** $3$
-     **B.** $2$
-     **C.** Does not exist
- **✓** **D.** $6$

**Réponse : D — $6$**

*Justification :* For x\ne 2, f(x)=x+2, so as x\to 2, f(x)\to 4 (the open circle). The value f(2)=1 does not affect the limit, hence the requested limit is 4+2=6.

`question_id=1e65cca5-05d2-45b8-8615-435ee00b9cd1` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-07** (unité 1.2 · Limit of sin(u)/u · medium · calc `none`)

Énoncé : What is \lim_{x\to 0}\dfrac{\sin(3x)}{2x}?

-     **A.** $6$
- **✓** **B.** $\frac{3}{2}$
-     **C.** $0$
-     **D.** $0.666666666666667$

**Réponse : B — $\frac{3}{2}$**

*Justification :* Rewrite as \dfrac{3}{2}\cdot\dfrac{\sin(3x)}{3x}. Since \lim_{u\to 0}\dfrac{\sin u}{u}=1, the limit is \frac{3}{2}.

`question_id=69d8accf-1810-40a1-8f6e-1b54692fe045` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-08** (unité 1.2 · Infinite limits and vertical asymptotes · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{2}{x-1}+1 is shown. Find \lim_{x\to 1^{+}}f(x).

- **✓** **A.** $\infty$
-     **B.** $1$
-     **C.** Does not exist
-     **D.** $-\infty$

**Réponse : A — $\infty$**

*Justification :* As x\to 1^{+}, the denominator x-1 approaches 0 from the positive side while the numerator is 2, so the fraction grows without bound in the positive direction: \infty.

`question_id=e4ff4590-876c-4504-8ce9-8f8b24b02083` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-09** (unité 1.1 · Estimating limits from a table · easy · visuel `table` · calc `none`)

Énoncé : Selected values of a function f are given in the table. Based on the table, what is \lim_{x\to -3}\bigl(f(x)-1\bigr)?

- **✓** **A.** $-7$
-     **B.** Does not exist
-     **C.** $-5$
-     **D.** $-6$

**Réponse : A — $-7$**

*Justification :* From both sides of x=-3, the values of f(x) approach -6 even though f(-3) is undefined. Subtracting 1 gives -6-1=-7.

`question_id=5a5d5818-58e8-4d22-8f7d-6db927f615f1` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-10** (unité 1.2 · Limits at infinity · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to\infty}\dfrac{6x^2+5x}{3x^2-1}.

-     **A.** $\infty$
- **✓** **B.** $2$
-     **C.** $0.5$
-     **D.** $7.0$

**Réponse : B — $2$**

*Justification :* Divide numerator and denominator by x^2: the ratio tends to \dfrac{6}{3} because (5x)/x^2\to 0 and 1/x^2\to 0.

`question_id=a3de56e2-88de-4bc8-8835-db729c2da251` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-11** (unité 2.1 · Definition of the derivative · easy · calc `none`)

Énoncé : Let f(x)=x^{2}+2x+5. Which value is \lim_{h\to 0}\dfrac{f(2+h)-f(2)}{h}?

-     **A.** $13$
-     **B.** $4$
- **✓** **C.** $6$
-     **D.** $2$

**Réponse : C — $6$**

*Justification :* The limit is the definition of f'(2). Since f'(x)=2x+2, f'(2)=2(2)+2=6.

`question_id=fe89c2e9-3988-49ca-8537-8801af74d8c3` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-12** (unité 2.4 · Basic derivative rules · easy · calc `none`)

Énoncé : Let f(x)=3x^{4}-2x. Find f'(2).

- **✓** **A.** $94$
-     **B.** $92$
-     **C.** $97$
-     **D.** $44$

**Réponse : A — $94$**

*Justification :* By the power rule f'(x)=12x^{3}-2, so f'(2)=12(2)^{3}-2=94.

`question_id=0e84d10e-180e-47af-8a5d-ef101edd0168` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-13** (unité 2.1 · Instantaneous rate of change in context · easy · calc `none`)

Énoncé : A cart moves along a straight track so that its position after t seconds is s(t)=2t^{2}+3t+1 metres. What is its instantaneous velocity at t=3 seconds?

-     **A.** $28$ m/s
-     **B.** $9$ m/s
- **✓** **C.** $15$ m/s
-     **D.** $4$ m/s

**Réponse : C — $15$ m/s**

*Justification :* Velocity is s'(t)=4t+3. At t=3, s'(3)=15 metres per second.

`question_id=585de5e2-cd38-4365-872a-89c24a9a6c08` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-14** (unité 2.1 · Interpreting derivative notation · easy · calc `none`)

Énoncé : For a function f, f(4)=9 and f'(4)=-6. Which statement is the correct interpretation of f'(4)=-6?

-     **A.** The value of $f(x)$ is $-6$ when $x=4$.
-     **B.** $f$ is decreasing at a rate of $-6$ units per unit increase in $x$ for all $x$.
- **✓** **C.** At $x=4$, $f$ is decreasing at an instantaneous rate of $6$ units of $f$ per unit increase in $x$.
-     **D.** As $x$ increases by $1$ from $x=4$, $f(x)$ decreases by exactly $6$ units.

**Réponse : C — At $x=4$, $f$ is decreasing at an instantaneous rate of $6$ units of $f$ per unit increase in $x$.**

*Justification :* f'(4) is the instantaneous rate of change at the single point x=4; its negative sign means f is decreasing there. It does not imply a constant rate or an exact change over a finite interval.

`question_id=6f168941-6671-437b-83bd-10313f969dff` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-15** (unité 2.2 · Derivative from a piecewise-linear graph · medium · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of a piecewise-linear function f is shown. Find f'(2).

-     **A.** $1$
-     **B.** $0$
- **✓** **C.** $-1$
-     **D.** $2$

**Réponse : C — $-1$**

*Justification :* On the interval containing x=2 the graph is a straight line with slope \dfrac{\Delta y}{\Delta x}=-1, which is f'(2).

`question_id=d07db5d0-b749-4bed-846a-8131b6445e6a` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-16** (unité 2.3 · Differentiability and continuity · medium · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of f is shown. At x=0, which statement is true?

-     **A.** $f$ is differentiable at $x=0$ and $f'(0)>0$.
- **✓** **B.** $f$ is continuous at $x=0$ but is not differentiable there.
-     **C.** $f$ has a vertical asymptote at $x=0$.
-     **D.** $f$ has a removable discontinuity at $x=0$.

**Réponse : B — $f$ is continuous at $x=0$ but is not differentiable there.**

*Justification :* The two line segments meet at x=0 with no gap, so f is continuous, but their slopes are opposite, giving a corner: f'(0) does not exist.

`question_id=edb80b04-0444-4c43-8b82-746501383616` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-17** (unité 2.6 · Product rule · medium · calc `none`)

Énoncé : If f(x)=(2x+3)(1x^{2}+4), what is f'(1)?

-     **A.** $4$
-     **B.** $26$
- **✓** **C.** $20$
-     **D.** $12$

**Réponse : C — $20$**

*Justification :* Using the product rule, f'(x)=2(1x^{2}+4)+(2x+3)(2\cdot1x). Substituting x=1 gives 20.

`question_id=72158555-6ae2-4e66-830c-d6c1a066b07a` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-18** (unité 2.1 · Average rate of change from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives values of a differentiable function f. Find the average rate of change of f on [1,3].

-     **A.** $4$
-     **B.** $2$
-     **C.** $12$
- **✓** **D.** $6$

**Réponse : D — $6$**

*Justification :* Average rate of change is \dfrac{f(3)-f(1)}{3-1}=\dfrac{15-3}{2}=6.

`question_id=a81c4813-27a4-4b49-8512-3d63ba260a6f` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-19** (unité 2.8 · Derivatives of sine and cosine · medium · calc `none`)

Énoncé : For f(x)=3\sin(2x)+4\cos x, what is f'(0)?

-     **A.** $7$
- **✓** **B.** $6$
-     **C.** $-6$
-     **D.** $4$

**Réponse : B — $6$**

*Justification :* f'(x)=6\cos(2x)-4\sin x, so f'(0)=6(1)-4(0)=6.

`question_id=bc90c16c-53c2-448b-818a-83261de22d2c` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

**G11-ELIMINATION-20** (unité 2.2 · Slope of a tangent line from a graph · hard · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of a quadratic function f with vertex (1,2) is shown. What is the slope of the tangent line to f at x=3?

-     **A.** $-4$
-     **B.** $5$
-     **C.** $6$
- **✓** **D.** $4$

**Réponse : D — $4$**

*Justification :* The parabola has vertex (1,2), so f(x)=1(x-1)^{2}+2 and f'(x)=2(x-1). At x=3, the tangent slope is 2(3-1)=4.

`question_id=6018ef5c-aa4e-4bf5-801c-95e9af409197` · `quiz_id=66543fc5-9c74-4c99-869f-b7dc7287fbbd` · `exam=M10G11EL-AP26`

### G11 — Quarter-Final

**G11-QUARTERFINAL-01** (unité 1.1 · Limits with radicals · medium · calc `none`)

Énoncé : Find \lim_{x\to 0}\dfrac{\sqrt{2x+16}-4}{x}.

- **✓** **A.** $\frac{1}{4}$
-     **B.** $4.0$
-     **C.** $0.5$
-     **D.** $0$

**Réponse : A — $\frac{1}{4}$**

*Justification :* Multiply by the conjugate \sqrt{2x+16}+4: the numerator becomes 2x and the denominator is x\bigl(\sqrt{2x+16}+4\bigr). Cancel x and substitute x=0 to get \dfrac{2}{4+4}=\frac{1}{4}.

`question_id=c36d4da3-cf99-4493-8f35-d534e4fd0bd7` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-02** (unité 1.1 · Estimating limits from a table · easy · visuel `table` · calc `none`)

Énoncé : Selected values of a function f are given in the table. Based on the table, what is \lim_{x\to 4}\bigl(f(x)-1\bigr)?

-     **A.** Does not exist
- **✓** **B.** $7$
-     **C.** $8$
-     **D.** $9$

**Réponse : B — $7$**

*Justification :* From both sides of x=4, the values of f(x) approach 8 even though f(4) is undefined. Subtracting 1 gives 8-1=7.

`question_id=a1a92ba0-d861-40fe-89b1-7361c12ba9a1` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-03** (unité 1.1 · One-sided limits from a graph · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. Find f(-1).

-     **A.** $-4$
-     **B.** Undefined
- **✓** **C.** $-3$
-     **D.** $1$

**Réponse : C — $-3$**

*Justification :* The solid point at x=-1 lies at height -3, so f(-1)=-3.

`question_id=4d182533-5bb4-439f-83a8-74dc1ce07743` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-04** (unité 1.1 · Removable discontinuity and limits · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph shows f(x)=\dfrac{x^{2}-4}{x--2} for x\ne -2, with f(-2)=-3. Find \lim_{x\to -2}\bigl(f(x)+3\bigr).

- **✓** **A.** $-1$
-     **B.** $-7$
-     **C.** Does not exist
-     **D.** $0$

**Réponse : A — $-1$**

*Justification :* For x\ne -2, f(x)=x+-2, so as x\to -2, f(x)\to -4 (the open circle). The value f(-2)=-3 does not affect the limit, hence the requested limit is -4+3=-1.

`question_id=55c8a306-5815-4de9-8df3-8c6f2b1c3c10` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-05** (unité 1.2 · Limit of sin(u)/u · medium · calc `none`)

Énoncé : What is \lim_{x\to 0}\dfrac{\sin(5x)}{3x}?

-     **A.** $0.6$
-     **B.** $15$
-     **C.** $0$
- **✓** **D.** $\frac{5}{3}$

**Réponse : D — $\frac{5}{3}$**

*Justification :* Rewrite as \dfrac{5}{3}\cdot\dfrac{\sin(5x)}{5x}. Since \lim_{u\to 0}\dfrac{\sin u}{u}=1, the limit is \frac{5}{3}.

`question_id=f196f1a6-0361-4bac-866a-6e48c4748915` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-06** (unité 1.2 · Infinite limits and vertical asymptotes · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{-2}{x-3}+1 is shown. Find \lim_{x\to 3^{-}}f(x).

-     **A.** $1$
- **✓** **B.** $\infty$
-     **C.** $-\infty$
-     **D.** Does not exist

**Réponse : B — $\infty$**

*Justification :* As x\to 3^{-}, the denominator x-3 approaches 0 from the negative side while the numerator is -2, so the fraction grows without bound in the positive direction: \infty.

`question_id=1b24e2e5-9f29-4008-8a24-e6b332517297` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-07** (unité 1.3 · Continuity at a point · medium · calc `none`)

Énoncé : Let f(x)=\begin{cases}kx+4,&x<-2\\x^{2}+4,&x\ge -2\end{cases}. For what value of k is f continuous at x=-2?

-     **A.** $8$
- **✓** **B.** $-2$
-     **C.** $-1$
-     **D.** $-3$

**Réponse : B — $-2$**

*Justification :* Continuity requires \lim_{x\to -2^{-}}f(x)=f(-2): -2(-2)+4=-2^{2}+4, hence -2=-2.

`question_id=cc54052b-ea0d-4017-87d1-9ba11d0c0089` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-08** (unité 1.1 · Limits by algebraic simplification · easy · calc `none`)

Énoncé : Evaluate \lim_{x\to 4}\dfrac{x^2-6x+8}{x-4}.

-     **A.** $-6$
-     **B.** $-2$
-     **C.** $6$
- **✓** **D.** $2$

**Réponse : D — $2$**

*Justification :* Factor the numerator: x^2-6x+8=(x-4)(x-2). For x\ne 4 the quotient equals x-2, so the limit is 4-2=2.

`question_id=e6390f24-489d-4868-8d95-2c0de9326fa0` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-09** (unité 1.2 · Limits at infinity · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to\infty}\dfrac{10x^2+3x}{4x^2-1}.

-     **A.** $0.4$
-     **B.** $5.5$
-     **C.** $\infty$
- **✓** **D.** $\frac{5}{2}$

**Réponse : D — $\frac{5}{2}$**

*Justification :* Divide numerator and denominator by x^2: the ratio tends to \dfrac{10}{4} because (3x)/x^2\to 0 and 1/x^2\to 0.

`question_id=8d308bb3-5686-4eba-856b-1b6f4b72a40a` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-10** (unité 2.1 · Definition of the derivative · easy · calc `none`)

Énoncé : Let f(x)=x^{2}+-1x+3. Which value is \lim_{h\to 0}\dfrac{f(3+h)-f(3)}{h}?

-     **A.** $2$
-     **B.** $7$
- **✓** **C.** $5$
-     **D.** $9$

**Réponse : C — $5$**

*Justification :* The limit is the definition of f'(3). Since f'(x)=2x+-1, f'(3)=2(3)+-1=5.

`question_id=1cb22ba3-e0ed-4fa3-80c6-a1a22ef4c5a1` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-11** (unité 2.4 · Basic derivative rules · easy · calc `none`)

Énoncé : Let f(x)=2x^{5}--1x. Find f'(-1).

-     **A.** $-3$
-     **B.** $13$
- **✓** **C.** $11$
-     **D.** $12$

**Réponse : C — $11$**

*Justification :* By the power rule f'(x)=10x^{4}--1, so f'(-1)=10(-1)^{4}--1=11.

`question_id=c510d7b2-c454-4745-8348-a92a5cec0752` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-12** (unité 2.6 · Product rule · medium · calc `none`)

Énoncé : If f(x)=(3x+-2)(2x^{2}+1), what is f'(2)?

-     **A.** $56$
-     **B.** $43$
- **✓** **C.** $59$
-     **D.** $24$

**Réponse : C — $59$**

*Justification :* Using the product rule, f'(x)=3(2x^{2}+1)+(3x+-2)(2\cdot2x). Substituting x=2 gives 59.

`question_id=06933398-813c-44a3-8b33-e504d0e5576a` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-13** (unité 2.7 · Quotient rule · hard · calc `none`)

Énoncé : Let f(x)=\dfrac{2x+1}{1x+3}. Find f'(2).

- **✓** **A.** $\frac{1}{5}$
-     **B.** $1$
-     **C.** $- \frac{1}{5}$
-     **D.** $2$

**Réponse : A — $\frac{1}{5}$**

*Justification :* The quotient rule gives f'(x)=\dfrac{2(1x+3)-1(2x+1)}{(1x+3)^{2}}=\dfrac{5}{(1x+3)^{2}}. At x=2 this is \frac{1}{5}.

`question_id=bced0a5b-c216-4987-8a2e-22daeb6b0599` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-14** (unité 2.8 · Derivatives of sine and cosine · medium · calc `none`)

Énoncé : For f(x)=4\sin(3x)+2\cos x, what is f'(0)?

-     **A.** $2$
-     **B.** $6$
-     **C.** $-12$
- **✓** **D.** $12$

**Réponse : D — $12$**

*Justification :* f'(x)=12\cos(3x)-2\sin x, so f'(0)=12(1)-2(0)=12.

`question_id=4bbc462e-af41-4baa-87d5-761c141be6a6` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-15** (unité 2.4 · Higher-order derivatives · medium · calc `none`)

Énoncé : Let f(x)=2x^{5}. Evaluate f''(2).

-     **A.** $64$
-     **B.** $160$
- **✓** **C.** $320$
-     **D.** $321$

**Réponse : C — $320$**

*Justification :* f'(x)=10x^{4} and f''(x)=40x^{3}, so f''(2)=320.

`question_id=c12c8a53-754c-4787-8af2-19ff928dce60` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-16** (unité 2.2 · Derivative from a piecewise-linear graph · medium · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of a piecewise-linear function f is shown. What is f'(0)?

-     **A.** $-2$
- **✓** **B.** Does not exist
-     **C.** $3$
-     **D.** $0.5$

**Réponse : B — Does not exist**

*Justification :* At x=0 the graph has a corner: the slope from the left is -2 and the slope from the right is 3. Since these differ, f'(0) does not exist.

`question_id=0d9475e7-fcf9-44d8-86cb-e5dc4f81fa1d` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-17** (unité 2.3 · Differentiability and continuity · medium · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of f is shown. At x=1, which statement is true?

-     **A.** $f$ is differentiable at $x=1$ with $f'(1)=1$.
- **✓** **B.** $f$ is not continuous at $x=1$, so it is not differentiable there.
-     **C.** $\lim_{x\to 1} f(x)=f(1)$.
-     **D.** $f$ is continuous at $x=1$ but has a corner there.

**Réponse : B — $f$ is not continuous at $x=1$, so it is not differentiable there.**

*Justification :* Although \lim_{x\to 1}f(x) exists (the open circle), f(1) is a different filled value, so f is not continuous and therefore not differentiable at 1.

`question_id=5e466cc5-ee23-49b1-8f3c-ad32ee688015` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-18** (unité 2.2 · Slope of a tangent line from a graph · hard · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of a quadratic function f with vertex (-1,2) is shown. What is the slope of the tangent line to f at x=1?

- **✓** **A.** $8$
-     **B.** $12$
-     **C.** $-8$
-     **D.** $10$

**Réponse : A — $8$**

*Justification :* The parabola has vertex (-1,2), so f(x)=2(x--1)^{2}+2 and f'(x)=4(x--1). At x=1, the tangent slope is 4(1--1)=8.

`question_id=6e245cff-355c-45ba-88d1-92778b216462` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-19** (unité 2.2 · Estimating a derivative from a curve · hard · visuel `function_graph` · calc `graphing`)

Énoncé : A function f whose graph has local extrema at x=-1 and x=1 is shown. Find f'(3).

- **✓** **A.** $24$
-     **B.** $27$
-     **C.** $18$
-     **D.** $-24$

**Réponse : A — $24$**

*Justification :* From the graph, the local extremum at x=-1 has y=2, so the curve is f(x)=1x^{3}-3x. Hence f'(x)=3x^{2}-3 and f'(3)=24.

`question_id=8638e8d7-dd5b-45c9-821d-21e7aa39e385` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

**G11-QUARTERFINAL-20** (unité 2.1 · Average rate of change from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives values of a differentiable function f. Find the average rate of change of f on [3,4].

-     **A.** $10$
-     **B.** $7$
-     **C.** $8$
- **✓** **D.** $9$

**Réponse : D — $9$**

*Justification :* Average rate of change is \dfrac{f(4)-f(3)}{4-3}=\dfrac{24-15}{1}=9.

`question_id=c0acf429-d48f-46c5-837a-3567248b5245` · `quiz_id=ba30768b-ccee-46e6-80cf-42d460684e03` · `exam=M10G11QF-AP26`

### G11 — Semi-Final

**G11-SEMIFINAL-01** (unité 1.1 · Limits by algebraic simplification · easy · calc `none`)

Énoncé : Evaluate \lim_{x\to 5}\dfrac{x^2-7x+10}{x-5}.

- **✓** **A.** $3$
-     **B.** $7$
-     **C.** $-7$
-     **D.** $-3$

**Réponse : A — $3$**

*Justification :* Factor the numerator: x^2-7x+10=(x-5)(x-2). For x\ne 5 the quotient equals x-2, so the limit is 5-2=3.

`question_id=f861d3df-5a8e-47e3-842f-08f7e2d1e68a` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-02** (unité 1.1 · Estimating limits from a table · easy · visuel `table` · calc `none`)

Énoncé : Selected values of a function f are given in the table. Based on the table, what is \lim_{x\to -1}\bigl(f(x)-1\bigr)?

-     **A.** Does not exist
-     **B.** $-2$
- **✓** **C.** $-3$
-     **D.** $-1$

**Réponse : C — $-3$**

*Justification :* From both sides of x=-1, the values of f(x) approach -2 even though f(-1) is undefined. Subtracting 1 gives -2-1=-3.

`question_id=debf6d45-ad1a-495b-89e3-f1288bc3b8f6` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-03** (unité 1.3 · Intermediate Value Theorem · easy · calc `none`)

Énoncé : At 6 a.m. the temperature at the mountain trail is -4^\circC and at noon it is 12^\circC. The temperature is a continuous function of time. Which statement is guaranteed by the Intermediate Value Theorem?

-     **A.** The temperature is strictly increasing throughout the morning.
-     **B.** The temperature at 9 a.m. equals the average of $-4^\circ$C and $12^\circ$C.
-     **C.** The temperature reaches $5^\circ$C at exactly one time.
- **✓** **D.** There is a time between 6 a.m. and noon when the temperature is exactly $5^\circ$C.

**Réponse : D — There is a time between 6 a.m. and noon when the temperature is exactly $5^\circ$C.**

*Justification :* Since 5 lies between -4 and 12 and temperature is continuous, the IVT guarantees at least one time c with T(c)=5. It does not guarantee monotonicity, uniqueness, or the value at a specific hour.

`question_id=ae6194d8-25cd-4b7f-8505-bcf72518a7d1` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-04** (unité 1.1 · One-sided limits from a graph · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. Find \lim_{x\to 0^{-}}f(x).

- **✓** **A.** $3$
-     **B.** $-1$
-     **C.** Does not exist
-     **D.** $4$

**Réponse : A — $3$**

*Justification :* Approaching x=0 from the left follows the line y=x+3, giving 3.

`question_id=45204b06-c1ce-40f7-8295-72d91314326a` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-05** (unité 1.1 · Removable discontinuity and limits · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph shows f(x)=\dfrac{x^{2}-1}{x--1} for x\ne -1, with f(-1)=2. Find \lim_{x\to -1}\bigl(f(x)+1\bigr).

-     **A.** $3$
-     **B.** $-3$
-     **C.** Does not exist
- **✓** **D.** $-1$

**Réponse : D — $-1$**

*Justification :* For x\ne -1, f(x)=x+-1, so as x\to -1, f(x)\to -2 (the open circle). The value f(-1)=2 does not affect the limit, hence the requested limit is -2+1=-1.

`question_id=e8f69e35-3d6d-4479-8e46-6b9d0346a02a` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-06** (unité 1.2 · Limit of sin(u)/u · medium · calc `none`)

Énoncé : What is \lim_{x\to 0}\dfrac{\sin(4x)}{2x}?

-     **A.** $0$
- **✓** **B.** $2$
-     **C.** $8$
-     **D.** $0.5$

**Réponse : B — $2$**

*Justification :* Rewrite as \dfrac{4}{2}\cdot\dfrac{\sin(4x)}{4x}. Since \lim_{u\to 0}\dfrac{\sin u}{u}=1, the limit is 2.

`question_id=ca4b250e-4ec9-4438-81aa-b6fb7eed4ce0` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-07** (unité 1.2 · Infinite limits and vertical asymptotes · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{-3}{x-2}+1 is shown. Find \lim_{x\to 2^{-}}f(x).

- **✓** **A.** $\infty$
-     **B.** Does not exist
-     **C.** $-\infty$
-     **D.** $1$

**Réponse : A — $\infty$**

*Justification :* As x\to 2^{-}, the denominator x-2 approaches 0 from the negative side while the numerator is -3, so the fraction grows without bound in the positive direction: \infty.

`question_id=66afad35-d3af-41d1-8f83-55e9136d5775` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-08** (unité 1.1 · Limits with radicals · medium · calc `none`)

Énoncé : Find \lim_{x\to 0}\dfrac{\sqrt{1x+25}-5}{x}.

-     **A.** $10.0$
-     **B.** $0$
-     **C.** $0.2$
- **✓** **D.** $\frac{1}{10}$

**Réponse : D — $\frac{1}{10}$**

*Justification :* Multiply by the conjugate \sqrt{1x+25}+5: the numerator becomes 1x and the denominator is x\bigl(\sqrt{1x+25}+5\bigr). Cancel x and substitute x=0 to get \dfrac{1}{5+5}=\frac{1}{10}.

`question_id=512dabdf-cb62-46bb-86e8-709922464db0` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-09** (unité 1.3 · Continuity at a point · medium · calc `none`)

Énoncé : Let f(x)=\begin{cases}kx+3,&x<2\\x^{2}+3,&x\ge 2\end{cases}. For what value of k is f continuous at x=2?

-     **A.** $1$
-     **B.** $3$
- **✓** **C.** $2$
-     **D.** $7$

**Réponse : C — $2$**

*Justification :* Continuity requires \lim_{x\to 2^{-}}f(x)=f(2): 2(2)+3=2^{2}+3, hence 2=2.

`question_id=eba09a18-d172-4c69-821c-f37c05e70f08` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-10** (unité 2.1 · Definition of the derivative · easy · calc `none`)

Énoncé : Let f(x)=x^{2}+1x+4. Which value is \lim_{h\to 0}\dfrac{f(3+h)-f(3)}{h}?

-     **A.** $4$
-     **B.** $16$
- **✓** **C.** $7$
-     **D.** $5$

**Réponse : C — $7$**

*Justification :* The limit is the definition of f'(3). Since f'(x)=2x+1, f'(3)=2(3)+1=7.

`question_id=4e9bf3d6-249b-4500-8412-6c4eff594cd4` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-11** (unité 2.4 · Basic derivative rules · easy · calc `none`)

Énoncé : Let f(x)=2x^{3}-3x. Find f'(3).

- **✓** **A.** $51$
-     **B.** $53$
-     **C.** $48$
-     **D.** $45$

**Réponse : A — $51$**

*Justification :* By the power rule f'(x)=6x^{2}-3, so f'(3)=6(3)^{2}-3=51.

`question_id=31af9953-d586-4ed9-810d-c3e8ae339397` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-12** (unité 2.1 · Instantaneous rate of change in context · easy · calc `none`)

Énoncé : A cart moves along a straight track so that its position after t seconds is s(t)=3t^{2}+-2t+4 metres. What is its instantaneous velocity at t=2 seconds?

-     **A.** $4$ m/s
-     **B.** $6$ m/s
- **✓** **C.** $10$ m/s
-     **D.** $12$ m/s

**Réponse : C — $10$ m/s**

*Justification :* Velocity is s'(t)=6t+-2. At t=2, s'(2)=10 metres per second.

`question_id=0842fe6f-d014-456b-86ce-de034e105469` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-13** (unité 2.1 · Interpreting derivative notation · easy · calc `none`)

Énoncé : For a function f, f(2)=3 and f'(2)=-5. Which statement is the correct interpretation of f'(2)=-5?

-     **A.** The value of $f(x)$ is $-5$ when $x=2$.
- **✓** **B.** At $x=2$, $f$ is decreasing at an instantaneous rate of $5$ units of $f$ per unit increase in $x$.
-     **C.** $f$ is decreasing at a rate of $-5$ units per unit increase in $x$ for all $x$.
-     **D.** As $x$ increases by $1$ from $x=2$, $f(x)$ decreases by exactly $5$ units.

**Réponse : B — At $x=2$, $f$ is decreasing at an instantaneous rate of $5$ units of $f$ per unit increase in $x$.**

*Justification :* f'(2) is the instantaneous rate of change at the single point x=2; its negative sign means f is decreasing there. It does not imply a constant rate or an exact change over a finite interval.

`question_id=a4c0c039-66f6-4d3d-814a-12f4f8be1ede` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-14** (unité 2.2 · Derivative from a piecewise-linear graph · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of a piecewise-linear function f is shown. Find f'(0).

-     **A.** $-3$
- **✓** **B.** $3$
-     **C.** $4$
-     **D.** $1$

**Réponse : B — $3$**

*Justification :* On the interval containing x=0 the graph is a straight line with slope \dfrac{\Delta y}{\Delta x}=3, which is f'(0).

`question_id=14595d2a-d7d7-49cf-8f92-11d3c167da44` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-15** (unité 2.3 · Differentiability and continuity · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. At x=-2, which statement is true?

-     **A.** $f$ has a removable discontinuity at $x=-2$.
- **✓** **B.** $f$ is continuous at $x=-2$ but is not differentiable there.
-     **C.** $f$ has a vertical asymptote at $x=-2$.
-     **D.** $f$ is differentiable at $x=-2$ and $f'(-2)>0$.

**Réponse : B — $f$ is continuous at $x=-2$ but is not differentiable there.**

*Justification :* The two line segments meet at x=-2 with no gap, so f is continuous, but their slopes are opposite, giving a corner: f'(-2) does not exist.

`question_id=3a191fc6-e1e7-4f00-858b-d01208a3c8de` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-16** (unité 2.6 · Product rule · medium · calc `none`)

Énoncé : If f(x)=(4x+1)(2x^{2}+-3), what is f'(0)?

-     **A.** $0$
-     **B.** $-11$
-     **C.** $-13$
- **✓** **D.** $-12$

**Réponse : D — $-12$**

*Justification :* Using the product rule, f'(x)=4(2x^{2}+-3)+(4x+1)(2\cdot2x). Substituting x=0 gives -12.

`question_id=ab13a0b3-7cb9-4400-8f79-f51fd8d239c2` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-17** (unité 2.1 · Average rate of change from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives values of a differentiable function f. Find the average rate of change of f on [-2,0].

-     **A.** $1$
-     **B.** $-4$
-     **C.** $-2$
- **✓** **D.** $0$

**Réponse : D — $0$**

*Justification :* Average rate of change is \dfrac{f(0)-f(-2)}{0--2}=\dfrac{0-0}{2}=0.

`question_id=167c150e-232e-4cf5-8aa9-ab1157f772ce` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-18** (unité 2.8 · Derivatives of sine and cosine · medium · calc `none`)

Énoncé : For f(x)=5\sin(2x)+1\cos x, what is f'(0)?

-     **A.** $6$
-     **B.** $1$
- **✓** **C.** $10$
-     **D.** $-10$

**Réponse : C — $10$**

*Justification :* f'(x)=10\cos(2x)-1\sin x, so f'(0)=10(1)-1(0)=10.

`question_id=2f65a37e-352b-4ee2-8681-99f933bbd08e` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-19** (unité 2.2 · Slope of a tangent line from a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of a quadratic function f with vertex (0,0) is shown. What is the slope of the tangent line to f at x=2?

-     **A.** $12$
- **✓** **B.** $8$
-     **C.** $-8$
-     **D.** $9$

**Réponse : B — $8$**

*Justification :* The parabola has vertex (0,0), so f(x)=2(x-0)^{2}+0 and f'(x)=4(x-0). At x=2, the tangent slope is 4(2-0)=8.

`question_id=07442ab6-fe8f-43f1-8cb6-5813d184f72a` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

**G11-SEMIFINAL-20** (unité 2.2 · Tangent-line estimate · medium · calc `none`)

Énoncé : The tangent line to y=x^{3} at x=2 is used to estimate the value of 3^{3}. What estimate does it give?

- **✓** **A.** $20$
-     **B.** $27$
-     **C.** $9$
-     **D.** $12$

**Réponse : A — $20$**

*Justification :* At x=2, f(2)=8 and f'(2)=12. The linearization is L(x)=8+12(x-2), so L(3)=20.

`question_id=98155854-379a-4b00-86a5-32b596e6d9dc` · `quiz_id=e2e8bda1-8fe5-4a28-8998-a9caff44736c` · `session=M10SF11AP`

### G11 — Final

**G11-FINAL-01** (unité 1.2 · Squeeze theorem · hard · calc `none`)

Énoncé : Determine \lim_{x\to 0} x^{4}\sin\!\left(\dfrac{2}{x}\right).

- **✓** **A.** $0$
-     **B.** Does not exist
-     **C.** $2$
-     **D.** $-2$

**Réponse : A — $0$**

*Justification :* The sine factor is bounded by -1\le\sin(2/x)\le 1, so -|x^{4}|\le x^{4}\sin(2/x)\le |x^{4}|. Both bounds tend to 0, hence the squeeze theorem gives 0.

`question_id=c110d2a3-7d5d-4479-8a22-3b56ce77f03d` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-02** (unité 1.1 · Limits with radicals · medium · calc `none`)

Énoncé : Find \lim_{x\to 0}\dfrac{\sqrt{3x+4}-2}{x}.

-     **A.** $0$
- **✓** **B.** $\frac{3}{4}$
-     **C.** $1.33333333333333$
-     **D.** $1.5$

**Réponse : B — $\frac{3}{4}$**

*Justification :* Multiply by the conjugate \sqrt{3x+4}+2: the numerator becomes 3x and the denominator is x\bigl(\sqrt{3x+4}+2\bigr). Cancel x and substitute x=0 to get \dfrac{3}{2+2}=\frac{3}{4}.

`question_id=3c8128bd-d955-4286-85d5-60337fd7ba30` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-03** (unité 1.1 · One-sided limits from a graph · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. What is \lim_{x\to 1}f(x)?

-     **A.** $3$
-     **B.** $-2$
- **✓** **C.** Does not exist
-     **D.** $1$

**Réponse : C — Does not exist**

*Justification :* The left-hand limit is -2 while the right-hand limit is 3; because they differ, the two-sided limit does not exist.

`question_id=1ad499df-5bea-4991-8ac6-1b96a9382071` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-04** (unité 1.1 · Removable discontinuity and limits · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph shows f(x)=\dfrac{x^{2}-9}{x--3} for x\ne -3, with f(-3)=1. Find \lim_{x\to -3}\bigl(f(x)+2\bigr).

-     **A.** $-8$
- **✓** **B.** $-4$
-     **C.** $3$
-     **D.** Does not exist

**Réponse : B — $-4$**

*Justification :* For x\ne -3, f(x)=x+-3, so as x\to -3, f(x)\to -6 (the open circle). The value f(-3)=1 does not affect the limit, hence the requested limit is -6+2=-4.

`question_id=bc6ebc54-b6a8-4919-81f7-42c676358c2a` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-05** (unité 1.2 · Infinite limits and vertical asymptotes · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{-2}{x--3}+1 is shown. Find \lim_{x\to -3^{-}}f(x).

-     **A.** $-\infty$
-     **B.** Does not exist
-     **C.** $1$
- **✓** **D.** $\infty$

**Réponse : D — $\infty$**

*Justification :* As x\to -3^{-}, the denominator x--3 approaches 0 from the negative side while the numerator is -2, so the fraction grows without bound in the positive direction: \infty.

`question_id=e0e7fdac-1417-45d6-8be7-edd055c2e2a5` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-06** (unité 1.2 · Limits at infinity · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to\infty}\dfrac{12x^2+-4x}{6x^2-1}.

-     **A.** $\infty$
- **✓** **B.** $2$
-     **C.** $-2.0$
-     **D.** $0.5$

**Réponse : B — $2$**

*Justification :* Divide numerator and denominator by x^2: the ratio tends to \dfrac{12}{6} because (-4x)/x^2\to 0 and 1/x^2\to 0.

`question_id=fa6d8010-ca6e-4635-818b-b8e479cc47dd` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-07** (unité 1.2 · Limit of sin(u)/u · medium · calc `none`)

Énoncé : What is \lim_{x\to 0}\dfrac{\sin(6x)}{4x}?

-     **A.** $0.666666666666667$
-     **B.** $0$
-     **C.** $24$
- **✓** **D.** $\frac{3}{2}$

**Réponse : D — $\frac{3}{2}$**

*Justification :* Rewrite as \dfrac{6}{4}\cdot\dfrac{\sin(6x)}{6x}. Since \lim_{u\to 0}\dfrac{\sin u}{u}=1, the limit is \frac{3}{2}.

`question_id=d0565ff9-5d09-4606-8bea-435bfde978fb` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-08** (unité 1.3 · Continuity at a point · medium · calc `none`)

Énoncé : Let f(x)=\begin{cases}kx+5,&x<-3\\x^{2}+5,&x\ge -3\end{cases}. For what value of k is f continuous at x=-3?

-     **A.** $14$
- **✓** **B.** $-3$
-     **C.** $-4$
-     **D.** $-2$

**Réponse : B — $-3$**

*Justification :* Continuity requires \lim_{x\to -3^{-}}f(x)=f(-3): -3(-3)+5=-3^{2}+5, hence -3=-3.

`question_id=f2d971c4-846e-4ab8-8447-06838e514493` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-09** (unité 1.1 · Estimating limits from a table · easy · visuel `table` · calc `none`)

Énoncé : Selected values of a function f are given in the table. Based on the table, what is \lim_{x\to 1}\bigl(f(x)-1\bigr)?

-     **A.** $3$
-     **B.** Does not exist
- **✓** **C.** $1$
-     **D.** $2$

**Réponse : C — $1$**

*Justification :* From both sides of x=1, the values of f(x) approach 2 even though f(1) is undefined. Subtracting 1 gives 2-1=1.

`question_id=cdddc5da-7568-4ab1-8fe2-57b6d982797d` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-10** (unité 2.1 · Definition of the derivative · easy · calc `none`)

Énoncé : Let f(x)=x^{2}+-2x+1. Which value is \lim_{h\to 0}\dfrac{f(4+h)-f(4)}{h}?

-     **A.** $2$
- **✓** **B.** $6$
-     **C.** $9$
-     **D.** $10$

**Réponse : B — $6$**

*Justification :* The limit is the definition of f'(4). Since f'(x)=2x+-2, f'(4)=2(4)+-2=6.

`question_id=10230362-29a1-464b-8a92-a0e0e8c097f8` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-11** (unité 2.7 · Quotient rule · hard · calc `none`)

Énoncé : Let f(x)=\dfrac{4x+2}{2x+-1}. Find f'(3).

- **✓** **A.** $- \frac{8}{25}$
-     **B.** $\frac{8}{25}$
-     **C.** $9$
-     **D.** $- \frac{8}{5}$

**Réponse : A — $- \frac{8}{25}$**

*Justification :* The quotient rule gives f'(x)=\dfrac{4(2x+-1)-2(4x+2)}{(2x+-1)^{2}}=\dfrac{-8}{(2x+-1)^{2}}. At x=3 this is - \frac{8}{25}.

`question_id=834fb06a-40c0-44bc-83ba-f029bfdd84f3` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-12** (unité 2.6 · Product rule · medium · calc `none`)

Énoncé : If f(x)=(3x+-1)(2x^{2}+3), what is f'(-2)?

-     **A.** $-24$
-     **B.** $80$
-     **C.** $97$
- **✓** **D.** $89$

**Réponse : D — $89$**

*Justification :* Using the product rule, f'(x)=3(2x^{2}+3)+(3x+-1)(2\cdot2x). Substituting x=-2 gives 89.

`question_id=ee0a74e9-b3f7-438a-8392-6503f2584aa3` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-13** (unité 2.4 · Higher-order derivatives · medium · calc `none`)

Énoncé : Let f(x)=2x^{6}. Evaluate f''(2).

-     **A.** $128$
-     **B.** $384$
- **✓** **C.** $960$
-     **D.** $480$

**Réponse : C — $960$**

*Justification :* f'(x)=12x^{5} and f''(x)=60x^{4}, so f''(2)=960.

`question_id=abc7dd74-ec0d-41fb-8fc4-fcdc8f46b6d0` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-14** (unité 2.8 · Derivatives of sine and cosine · medium · calc `none`)

Énoncé : For f(x)=3\sin(4x)+6\cos x, what is f'(0)?

-     **A.** $6$
-     **B.** $-12$
- **✓** **C.** $12$
-     **D.** $9$

**Réponse : C — $12$**

*Justification :* f'(x)=12\cos(4x)-6\sin x, so f'(0)=12(1)-6(0)=12.

`question_id=1ff2e789-4533-4721-86db-844f5c18681d` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-15** (unité 2.2 · Derivative from a piecewise-linear graph · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of a piecewise-linear function f is shown. What is f'(2)?

-     **A.** $2$
-     **B.** $-0.5$
-     **C.** $-3$
- **✓** **D.** Does not exist

**Réponse : D — Does not exist**

*Justification :* At x=2 the graph has a corner: the slope from the left is -3 and the slope from the right is 2. Since these differ, f'(2) does not exist.

`question_id=6944e352-ad4d-4b38-84ce-f0320bc05f9e` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-16** (unité 2.3 · Differentiability and continuity · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. At x=-1, which statement is true?

-     **A.** $f$ is continuous at $x=-1$ but has a corner there.
-     **B.** $f$ is differentiable at $x=-1$ with $f'(-1)=1$.
-     **C.** $\lim_{x\to -1} f(x)=f(-1)$.
- **✓** **D.** $f$ is not continuous at $x=-1$, so it is not differentiable there.

**Réponse : D — $f$ is not continuous at $x=-1$, so it is not differentiable there.**

*Justification :* Although \lim_{x\to -1}f(x) exists (the open circle), f(-1) is a different filled value, so f is not continuous and therefore not differentiable at -1.

`question_id=545381a7-428e-4f35-8976-2819f79933a8` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-17** (unité 2.2 · Slope of a tangent line from a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of a quadratic function f with vertex (1,-2) is shown. What is the slope of the tangent line to f at x=3?

- **✓** **A.** $8$
-     **B.** $12$
-     **C.** $-8$
-     **D.** $6$

**Réponse : A — $8$**

*Justification :* The parabola has vertex (1,-2), so f(x)=2(x-1)^{2}+-2 and f'(x)=4(x-1). At x=3, the tangent slope is 4(3-1)=8.

`question_id=903f1e81-17cd-4348-8fb3-c19229ca8e79` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-18** (unité 2.2 · Estimating a derivative from a curve · hard · visuel `function_graph` · calc `none`)

Énoncé : A function f whose graph has local extrema at x=-1 and x=1 is shown. Find f'(-2).

- **✓** **A.** $18$
-     **B.** $-4$
-     **C.** $24$
-     **D.** $-18$

**Réponse : A — $18$**

*Justification :* From the graph, the local extremum at x=-1 has y=4, so the curve is f(x)=2x^{3}-6x. Hence f'(x)=6x^{2}-6 and f'(-2)=18.

`question_id=22d3f3d2-1511-406d-8405-d6e1f56813a0` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-19** (unité 2.2 · Normal line slope · hard · calc `none`)

Énoncé : The tangent to y=x**2 - x at x=3 has slope m. What is the slope of the line normal (perpendicular) to the curve at that point?

-     **A.** $5$
-     **B.** $-5$
- **✓** **C.** $- \frac{1}{5}$
-     **D.** $- \frac{1}{10}$

**Réponse : C — $- \frac{1}{5}$**

*Justification :* f'(x)=2x^{1}+-1, so m=f'(3)=5. Perpendicular slopes multiply to -1, hence the normal slope is -\dfrac{1}{5}=- \frac{1}{5}.

`question_id=4e808586-2980-45ba-86fe-4e29458ed0c9` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

**G11-FINAL-20** (unité 2.2 · Tangent-line estimate · medium · calc `none`)

Énoncé : The tangent line to y=x^{2} at x=3 is used to estimate the value of 4^{2}. What estimate does it give?

- **✓** **A.** $15$
-     **B.** $6$
-     **C.** $16$
-     **D.** $10$

**Réponse : A — $15$**

*Justification :* At x=3, f(3)=9 and f'(3)=6. The linearization is L(x)=9+6(x-3), so L(4)=15.

`question_id=3fcad835-1251-4c1d-83f1-4d172da63ba9` · `quiz_id=6029048b-2037-4a47-8400-d2e11734b3d2` · `session=M10FN11AP`

### G11 — Tie-Breaker

**G11-TIEBREAKER-01** (unité 1.1 · Limits with radicals · medium · calc `none`)

Énoncé : Find \lim_{x\to 0}\dfrac{\sqrt{1x+9}-3}{x}.

-     **A.** $0$
-     **B.** $6.0$
-     **C.** $0.333333333333333$
- **✓** **D.** $\frac{1}{6}$

**Réponse : D — $\frac{1}{6}$**

*Justification :* Multiply by the conjugate \sqrt{1x+9}+3: the numerator becomes 1x and the denominator is x\bigl(\sqrt{1x+9}+3\bigr). Cancel x and substitute x=0 to get \dfrac{1}{3+3}=\frac{1}{6}.

`question_id=cbe339bd-74bd-478c-8b24-f8d25cb9a32b` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-02** (unité 1.1 · Estimating limits from a table · easy · visuel `table` · calc `none`)

Énoncé : Selected values of a function f are given in the table. Based on the table, what is \lim_{x\to 5}\bigl(f(x)-1\bigr)?

-     **A.** $10$
- **✓** **B.** $9$
-     **C.** Does not exist
-     **D.** $11$

**Réponse : B — $9$**

*Justification :* From both sides of x=5, the values of f(x) approach 10 even though f(5) is undefined. Subtracting 1 gives 10-1=9.

`question_id=0b51b1cf-fed8-4cde-8002-92fb6ac24e87` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-03** (unité 1.1 · One-sided limits from a graph · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. What is \lim_{x\to 3}f(x)?

-     **A.** $4$
-     **B.** $1$
-     **C.** $5$
- **✓** **D.** Does not exist

**Réponse : D — Does not exist**

*Justification :* The left-hand limit is 1 while the right-hand limit is 4; because they differ, the two-sided limit does not exist.

`question_id=054d1960-48e2-47e6-8f0a-2fae74468493` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-04** (unité 1.1 · Removable discontinuity and limits · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph shows f(x)=\dfrac{x^{2}-9}{x-3} for x\ne 3, with f(3)=-2. Find \lim_{x\to 3}\bigl(f(x)+1\bigr).

- **✓** **A.** $7$
-     **B.** $5$
-     **C.** $-1$
-     **D.** Does not exist

**Réponse : A — $7$**

*Justification :* For x\ne 3, f(x)=x+3, so as x\to 3, f(x)\to 6 (the open circle). The value f(3)=-2 does not affect the limit, hence the requested limit is 6+1=7.

`question_id=c62ff465-a3a2-4a04-8942-4d369f826164` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-05** (unité 1.2 · Infinite limits and vertical asymptotes · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{3}{x--2}+1 is shown. Find \lim_{x\to -2^{+}}f(x).

- **✓** **A.** $\infty$
-     **B.** $-\infty$
-     **C.** Does not exist
-     **D.** $1$

**Réponse : A — $\infty$**

*Justification :* As x\to -2^{+}, the denominator x--2 approaches 0 from the positive side while the numerator is 3, so the fraction grows without bound in the positive direction: \infty.

`question_id=9f938548-094c-452a-8e08-b40d26f13ad5` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-06** (unité 1.2 · Squeeze theorem · hard · calc `none`)

Énoncé : Determine \lim_{x\to 0} x^{3}\sin\!\left(\dfrac{4}{x}\right).

-     **A.** Does not exist
-     **B.** $4$
-     **C.** $-4$
- **✓** **D.** $0$

**Réponse : D — $0$**

*Justification :* The sine factor is bounded by -1\le\sin(4/x)\le 1, so -|x^{3}|\le x^{3}\sin(4/x)\le |x^{3}|. Both bounds tend to 0, hence the squeeze theorem gives 0.

`question_id=b0a5b532-cc37-49a2-8974-e439172c5572` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-07** (unité 1.2 · Limit of sin(u)/u · medium · calc `none`)

Énoncé : What is \lim_{x\to 0}\dfrac{\sin(2x)}{5x}?

-     **A.** $2.5$
- **✓** **B.** $\frac{2}{5}$
-     **C.** $10$
-     **D.** $0$

**Réponse : B — $\frac{2}{5}$**

*Justification :* Rewrite as \dfrac{2}{5}\cdot\dfrac{\sin(2x)}{2x}. Since \lim_{u\to 0}\dfrac{\sin u}{u}=1, the limit is \frac{2}{5}.

`question_id=2c3172c5-5d05-4fcf-8cfd-29d28ab28906` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-08** (unité 1.2 · Limits at infinity · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to\infty}\dfrac{8x^2+-2x}{5x^2-1}.

-     **A.** $-0.4$
- **✓** **B.** $\frac{8}{5}$
-     **C.** $\infty$
-     **D.** $0.625$

**Réponse : B — $\frac{8}{5}$**

*Justification :* Divide numerator and denominator by x^2: the ratio tends to \dfrac{8}{5} because (-2x)/x^2\to 0 and 1/x^2\to 0.

`question_id=5de05f99-96e8-40d3-8f46-e7cf4abf01c8` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-09** (unité 1.3 · Continuity at a point · medium · calc `none`)

Énoncé : Let f(x)=\begin{cases}kx+2,&x<4\\x^{2}+2,&x\ge 4\end{cases}. For what value of k is f continuous at x=4?

-     **A.** $3$
-     **B.** $5$
- **✓** **C.** $4$
-     **D.** $18$

**Réponse : C — $4$**

*Justification :* Continuity requires \lim_{x\to 4^{-}}f(x)=f(4): 4(4)+2=4^{2}+2, hence 4=4.

`question_id=91268b5b-73c3-4810-81b3-0d637004ab05` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-10** (unité 2.1 · Definition of the derivative · easy · calc `none`)

Énoncé : Let f(x)=x^{2}+3x+-4. Which value is \lim_{h\to 0}\dfrac{f(1+h)-f(1)}{h}?

- **✓** **A.** $5$
-     **B.** $0$
-     **C.** $-1$
-     **D.** $4$

**Réponse : A — $5$**

*Justification :* The limit is the definition of f'(1). Since f'(x)=2x+3, f'(1)=2(1)+3=5.

`question_id=745ee71e-062e-4462-868f-7b9cdef3cefa` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-11** (unité 2.4 · Basic derivative rules · easy · calc `none`)

Énoncé : Let f(x)=4x^{3}--2x. Find f'(-2).

-     **A.** $54$
-     **B.** $-36$
- **✓** **C.** $50$
-     **D.** $52$

**Réponse : C — $50$**

*Justification :* By the power rule f'(x)=12x^{2}--2, so f'(-2)=12(-2)^{2}--2=50.

`question_id=d74b3717-4b52-4ce3-89af-44f49692518c` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-12** (unité 2.6 · Product rule · medium · calc `none`)

Énoncé : If f(x)=(2x+4)(-3x^{2}+2), what is f'(1)?

-     **A.** $-42$
- **✓** **B.** $-38$
-     **C.** $-62$
-     **D.** $-12$

**Réponse : B — $-38$**

*Justification :* Using the product rule, f'(x)=2(-3x^{2}+2)+(2x+4)(2\cdot-3x). Substituting x=1 gives -38.

`question_id=be339e72-a68a-4ee7-89ef-5f5c010f3f2b` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-13** (unité 2.7 · Quotient rule · hard · calc `none`)

Énoncé : Let f(x)=\dfrac{3x+-1}{2x+5}. Find f'(1).

-     **A.** $\frac{17}{7}$
-     **B.** $- \frac{17}{49}$
- **✓** **C.** $\frac{17}{49}$
-     **D.** $18$

**Réponse : C — $\frac{17}{49}$**

*Justification :* The quotient rule gives f'(x)=\dfrac{3(2x+5)-2(3x+-1)}{(2x+5)^{2}}=\dfrac{17}{(2x+5)^{2}}. At x=1 this is \frac{17}{49}.

`question_id=ef817464-2f2e-4edc-8447-021aedfcb4a1` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-14** (unité 2.8 · Derivatives of sine and cosine · medium · calc `none`)

Énoncé : For f(x)=2\sin(3x)+5\cos x, what is f'(0)?

-     **A.** $-6$
-     **B.** $7$
-     **C.** $5$
- **✓** **D.** $6$

**Réponse : D — $6$**

*Justification :* f'(x)=6\cos(3x)-5\sin x, so f'(0)=6(1)-5(0)=6.

`question_id=14d87181-2b1a-46a1-8fc4-562bad68eb31` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-15** (unité 2.4 · Higher-order derivatives · medium · calc `none`)

Énoncé : Let f(x)=3x^{4}. Evaluate f''(-1).

-     **A.** $3$
- **✓** **B.** $36$
-     **C.** $-12$
-     **D.** $18$

**Réponse : B — $36$**

*Justification :* f'(x)=12x^{3} and f''(x)=36x^{2}, so f''(-1)=36.

`question_id=7089539f-e45b-4500-8a72-9b5624eaebb0` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-16** (unité 2.2 · Derivative from a piecewise-linear graph · medium · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of a piecewise-linear function f is shown. What is f'(-1)?

-     **A.** $0.5$
-     **B.** $-2$
- **✓** **C.** Does not exist
-     **D.** $3$

**Réponse : C — Does not exist**

*Justification :* At x=-1 the graph has a corner: the slope from the left is 3 and the slope from the right is -2. Since these differ, f'(-1) does not exist.

`question_id=b3a0e1bb-b282-4686-8bf7-019aeab5259b` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-17** (unité 2.3 · Differentiability and continuity · medium · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of f is shown. At x=2, which statement is true?

- **✓** **A.** $f$ is not continuous at $x=2$, so it is not differentiable there.
-     **B.** $f'(2)=1$.
-     **C.** $f$ is continuous and differentiable at $x=2$.
-     **D.** $f$ is continuous at $x=2$ but has a corner there.

**Réponse : A — $f$ is not continuous at $x=2$, so it is not differentiable there.**

*Justification :* The left and right limits differ at x=2, so f has a jump discontinuity. Differentiability requires continuity, hence f'(2) does not exist.

`question_id=27d9f4d5-5844-43df-8f4c-62f7f5c0e2a2` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-18** (unité 2.2 · Slope of a tangent line from a graph · hard · visuel `function_graph` · calc `graphing`)

Énoncé : The graph of a quadratic function f with vertex (2,-4) is shown. What is the slope of the tangent line to f at x=0?

-     **A.** $0$
-     **B.** $4$
- **✓** **C.** $-4$
-     **D.** $-2$

**Réponse : C — $-4$**

*Justification :* The parabola has vertex (2,-4), so f(x)=1(x-2)^{2}+-4 and f'(x)=2(x-2). At x=0, the tangent slope is 2(0-2)=-4.

`question_id=b20dbfc0-e114-4795-8e0f-c3a74f154d0a` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-19** (unité 2.2 · Normal line slope · hard · calc `none`)

Énoncé : The tangent to y=x**2 + x at x=2 has slope m. What is the slope of the line normal (perpendicular) to the curve at that point?

-     **A.** $- \frac{1}{10}$
-     **B.** $-5$
-     **C.** $5$
- **✓** **D.** $- \frac{1}{5}$

**Réponse : D — $- \frac{1}{5}$**

*Justification :* f'(x)=2x^{1}+1, so m=f'(2)=5. Perpendicular slopes multiply to -1, hence the normal slope is -\dfrac{1}{5}=- \frac{1}{5}.

`question_id=d4006489-0a3e-4a1f-8dac-fd33972f7d87` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

**G11-TIEBREAKER-20** (unité 2.2 · Estimating a derivative from a curve · hard · visuel `function_graph` · calc `graphing`)

Énoncé : A function f whose graph has local extrema at x=-1 and x=1 is shown. Find f'(2).

- **✓** **A.** $9$
-     **B.** $12$
-     **C.** $-9$
-     **D.** $2$

**Réponse : A — $9$**

*Justification :* From the graph, the local extremum at x=-1 has y=2, so the curve is f(x)=1x^{3}-3x. Hence f'(x)=3x^{2}-3 and f'(2)=9.

`question_id=5908604a-c2d5-48bb-8c1c-312dfc0dad48` · `quiz_id=c99a493a-386b-441d-87f2-3a15308eb138` · `exam=M10G11TB-AP26`

### G12 — Elimination

**G12-ELIMINATION-01** (unité 1.3 · Removable discontinuity · easy · calc `none`)

Énoncé : Let f(x)=\begin{cases}\dfrac{x^{2}-9}{x-3},&x\ne 3\\[4pt]k,&x=3\end{cases}. What value of k makes f continuous everywhere?

-     **A.** $3$
-     **B.** $0$
- **✓** **C.** $6$
-     **D.** $9$

**Réponse : C — $6$**

*Justification :* For x\ne 3, f(x)=x+3, so \lim_{x\to 3}f(x)=6. Continuity at 3 requires f(3)=k=6.

`question_id=43ba8d68-d362-43e5-8b8b-e3ef8fd90e03` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-02** (unité 1.2 · Infinite limits from a graph · easy · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{3}{(x-2)^{2}}+1 is shown. Find \lim_{x\to 2}f(x).

-     **A.** Does not exist
- **✓** **B.** $\infty$
-     **C.** $-\infty$
-     **D.** $1$

**Réponse : B — $\infty$**

*Justification :* The denominator (x-2)^{2} approaches 0 through positive values from both sides, so f(x) grows without bound: \lim_{x\to 2}f(x)=\infty.

`question_id=a0442ba1-9f01-4243-8308-5764e8c20b0d` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-03** (unité 1.2 · Trigonometric limits · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to 0}\dfrac{1-\cos(2x)}{3x^{2}}.

-     **A.** $\frac{1}{3}$
- **✓** **B.** $\frac{2}{3}$
-     **C.** $0$
-     **D.** $\frac{4}{3}$

**Réponse : B — $\frac{2}{3}$**

*Justification :* Using 1-\cos u\sim u^{2}/2 near u=0, the ratio tends to \dfrac{4}{2\cdot3}=\frac{2}{3}.

`question_id=2d83bfaf-e38d-4e22-8a3c-4b4609706dd0` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-04** (unité 2.1 · Derivative as a limit · easy · calc `none`)

Énoncé : For f(x)=x^{3}+1x, the expression \lim_{h\to 0}\dfrac{f(2+h)-f(2)}{h} equals what number?

-     **A.** $10$
-     **B.** $11$
- **✓** **C.** $13$
-     **D.** $5$

**Réponse : C — $13$**

*Justification :* This limit is f'(2). Since f'(x)=3x^{2}+1, f'(2)=3(2)^{2}+1=13.

`question_id=749c77ea-0171-43a7-8f30-3dba302d7862` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-05** (unité 2.8 · Derivatives of tangent · medium · calc `none`)

Énoncé : Let f(x)=2\tan(3x). Find f'(0).

-     **A.** $2$
-     **B.** $0$
- **✓** **C.** $6$
-     **D.** $-6$

**Réponse : C — $6$**

*Justification :* Since \dfrac{d}{dx}\tan u=\sec^{2}u\cdot u', f'(x)=6\sec^{2}(3x) and \sec 0=1, so f'(0)=6.

`question_id=4e6a6eb8-7f4f-4003-8021-594ecd6a8e64` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-06** (unité 2.6 · Product rule with a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. If g(x)=x\,f(x), find g'(1).

- **✓** **A.** $5$
-     **B.** $3$
-     **C.** $2$
-     **D.** $4$

**Réponse : A — $5$**

*Justification :* From the line f(x)=2x+1, we have f(1)=3 and f'(x)=2. By the product rule g'(1)=f(1)+1f'(1)=3+2=5.

`question_id=9bf5f85c-e40c-4f5f-84a2-ccdac768ab16` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-07** (unité 3.1 · Chain rule · medium · calc `none`)

Énoncé : If f(x)=(2x^{2}+1x+3)^{2}, find f'(1).

-     **A.** $55$
-     **B.** $48$
- **✓** **C.** $60$
-     **D.** $12$

**Réponse : C — $60$**

*Justification :* By the chain rule f'(x)=2(2x^{2}+1x+3)^{1}(4x+1). At x=1 this equals 60.

`question_id=7f768ebe-6eb3-4682-85ea-09ca030e357a` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-08** (unité 3.1 · Chain rule with trigonometry · medium · calc `none`)

Énoncé : Let f(x)=\sin(2x^{2}+3x). Find f'(0).

-     **A.** $-3$
-     **B.** $0$
-     **C.** $2$
- **✓** **D.** $3$

**Réponse : D — $3$**

*Justification :* By the chain rule, f'(x)=\cos(2x^{2}+3x)\cdot(4x+3). At x=0, \cos 0=1, so f'(0)=3.

`question_id=a0ac8982-9077-48d1-8ff7-e8d030406ea1` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-09** (unité 3.3 · Derivatives of $e^x$ and $\ln x$ · easy · calc `none`)

Énoncé : Find the derivative of f(x)=2e^{3x}+4\ln x.

-     **A.** $2 e^{3 x} + \frac{4}{x}$
-     **B.** $6 e^{3 x} + \frac{4}{x^{2}}$
-     **C.** $6 e^{3 x} + 4 e^{x}$
- **✓** **D.** $6 e^{3 x} + \frac{4}{x}$

**Réponse : D — $6 e^{3 x} + \frac{4}{x}$**

*Justification :* Apply \dfrac{d}{dx}e^{kx}=ke^{kx} and \dfrac{d}{dx}\ln x=\dfrac{1}{x}: f'(x)=6 e^{3 x} + \frac{4}{x}.

`question_id=d64192b7-0302-4ab6-8644-8cf3d75a3ddf` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-10** (unité 3.5 · Derivative of an inverse function from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives values of a one-to-one differentiable function f and its derivative. Find (f^{-1})'(7).

- **✓** **A.** $\frac{1}{3}$
-     **B.** $3$
-     **C.** $\frac{1}{4}$
-     **D.** $- \frac{1}{3}$

**Réponse : A — $\frac{1}{3}$**

*Justification :* We have f(2)=7 and f'(2)=3. The inverse-function derivative formula gives (f^{-1})'(7)=\dfrac{1}{f'(2)}=\frac{1}{3}.

`question_id=edc35556-eb47-4194-8d15-5968712e1f11` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-11** (unité 4.2 · Average velocity in context · easy · calc `none`)

Énoncé : A particle's position is s(t)=2t^{3}+3t metres. What is its average velocity over the interval [0,2]?

-     **A.** $27$ m/s
- **✓** **B.** $11$ m/s
-     **C.** $22$ m/s
-     **D.** $27/2$ m/s

**Réponse : B — $11$ m/s**

*Justification :* Average velocity is \dfrac{s(2)-s(0)}{2-0}=\dfrac{22}{2}=11 m/s, whereas s'(2)=27 m/s is the instantaneous velocity at the endpoint.

`question_id=a866f306-7a15-409c-82c4-4d2e069a6d97` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-12** (unité 4.4 · Related rates — circle area · easy · calc `none`)

Énoncé : The radius r of a circular ripple increases at a constant rate of 3 cm/s. How fast is the area of the ripple increasing when r=4 cm?

-     **A.** $12\pi$ cm²/s
- **✓** **B.** $24\pi$ cm²/s
-     **C.** $48\pi$ cm²/s
-     **D.** $6\pi$ cm²/s

**Réponse : B — $24\pi$ cm²/s**

*Justification :* Since A=\pi r^{2}, \dfrac{dA}{dt}=2\pi r\dfrac{dr}{dt}. At r=4 and \dfrac{dr}{dt}=3, \dfrac{dA}{dt}=24\pi cm²/s.

`question_id=32ced142-4ff9-4f58-80e6-33f175eb0a0a` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-13** (unité 4.6 · Local linearization · medium · calc `none`)

Énoncé : Use the tangent line to f(x)=\sqrt{x} at x=9 to estimate \sqrt{10}. Give your answer as a decimal.

-     **A.** $3.66667$
-     **B.** $3$
-     **C.** $3.1623$
- **✓** **D.** $\frac{19}{6}$

**Réponse : D — $\frac{19}{6}$**

*Justification :* f(9)=3 and f'(9)=\dfrac{1}{2\sqrt{9}}=\frac{1}{6}. So L(10)=3+\frac{1}{6}(1)=\frac{19}{6}.

`question_id=1ed2449d-9a93-45d8-8cd1-8802a9ccbdef` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-14** (unité 4.5 · Related rates — cone volume · medium · calc `none`)

Énoncé : A conical pile of sand keeps a fixed height of 9 cm while its base radius r grows at 2 cm/s. How fast is the volume increasing when r=6 cm?

- **✓** **A.** $72 \pi$ cm³/s
-     **B.** $73$
-     **C.** $24 \pi$ cm³/s
-     **D.** $216 \pi$ cm³/s

**Réponse : A — $72 \pi$ cm³/s**

*Justification :* With V=\dfrac{1}{3}\pi r^{2}\cdot9, \dfrac{dV}{dt}=\dfrac{2}{3}\pi r\,9\dfrac{dr}{dt}. At r=6 and \dfrac{dr}{dt}=2, \dfrac{dV}{dt}=72 \pi cm³/s.

`question_id=4311f50d-ae79-4a1a-84af-a17e4ecc09c3` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-15** (unité 4.1 · Interpreting rates from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives the volume V (litres) of water in a tank at times t=2,4,6,8 minutes. Estimate \dfrac{dV}{dt} at t=4 using the symmetric difference quotient.

-     **A.** $34$ L/min
-     **B.** $22$ L/min
-     **C.** $16$ L/min
- **✓** **D.** $28$ L/min

**Réponse : D — $28$ L/min**

*Justification :* The symmetric difference quotient is \dfrac{V(6)-V(2)}{4}=\dfrac{132-20}{4}=28 litres per minute.

`question_id=2ad8ef5c-e33d-409f-88e3-b7100ca37664` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-16** (unité 5.5 · Local extrema from a sign table · easy · visuel `table` · calc `none`)

Énoncé : The table gives the signs of f' and f'' at x=0,1,2,3. Which x-value corresponds to a local maximum of f?

- **✓** **A.** $x=1$
-     **B.** $x=0$
-     **C.** $x=2$
-     **D.** $x=3$

**Réponse : A — $x=1$**

*Justification :* At x=1, f'=0 and f''<0, so by the Second Derivative Test f has a local maximum there.

`question_id=62e3757b-b496-4f0d-8515-3728a7570e4b` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-17** (unité 5.3 · Analyzing f from the graph of f' · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' crosses the x-axis at x=-2,0,3, as shown. At which value of x does f have a local maximum?

- **✓** **A.** $x=0$
-     **B.** $x=-2$
-     **C.** $x=3$
-     **D.** $f$ has no local maximum

**Réponse : A — $x=0$**

*Justification :* f' changes from positive to negative at x=0, so f changes from increasing to decreasing and has a local maximum there.

`question_id=b17bcc2c-f524-48d2-84b1-0ba8a0040a90` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-18** (unité 5.3 · Local extrema from f' and a known value · easy · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' is shown and f(1)=5. What is the value of f at its local minimum?

-     **A.** $6$
-     **B.** $0$
-     **C.** $4$
- **✓** **D.** $5$

**Réponse : D — $5$**

*Justification :* f' changes from negative to positive at x=1, so f has a local minimum at x=1. The given value is f(1)=5.

`question_id=db748f2b-0e3e-40a7-8a76-8ea35b49c97b` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-19** (unité 5.1 · Mean Value Theorem from area · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' on [0,6] is a triangle as shown. By the Mean Value Theorem, there exists c\in(0,6) with f'(c) equal to which value?

-     **A.** $2/3$
- **✓** **B.** $2$
-     **C.** $1$
-     **D.** $4$

**Réponse : B — $2$**

*Justification :* The area under the triangular graph is \dfrac{1}{2}\cdot6\cdot4=12. The average value of f' over [0,6], which equals the MVT slope \dfrac{f(6)-f(0)}{6}, is 12/6=2.

`question_id=00233519-fb1c-454b-83e0-cce8822974a4` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

**G12-ELIMINATION-20** (unité 5.7 · Reasoning from a table of signs · medium · visuel `table` · calc `none`)

Énoncé : The table shows the signs of f' and f'' on four intervals from x=1 to x=5. On which interval are both f'(x)>0 and f''(x)<0?

-     **A.** $(1,2)$
-     **B.** $(3,4)$
- **✓** **C.** $(2,3)$
-     **D.** $(2,4)$

**Réponse : C — $(2,3)$**

*Justification :* On (2,3) the table shows f'>0 (so f is increasing) and f''<0 (so f is concave down).

`question_id=67d69f55-081e-467d-870a-f23661d24e89` · `quiz_id=12454aae-3bd6-471a-8fb2-32ab16f0e119` · `exam=M10G12EL-AP26`

### G12 — Quarter-Final

**G12-QUARTERFINAL-01** (unité 1.3 · Removable discontinuity · easy · calc `none`)

Énoncé : Let f(x)=\begin{cases}\dfrac{x^{2}-25}{x-5},&x\ne 5\\[4pt]k,&x=5\end{cases}. What value of k makes f continuous everywhere?

- **✓** **A.** $10$
-     **B.** $5$
-     **C.** $0$
-     **D.** $25$

**Réponse : A — $10$**

*Justification :* For x\ne 5, f(x)=x+5, so \lim_{x\to 5}f(x)=10. Continuity at 5 requires f(5)=k=10.

`question_id=b396e447-ebb2-449a-80d4-7e54a78d9bd8` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-02** (unité 1.2 · Infinite limits from a graph · easy · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{2}{(x--1)^{2}}+1 is shown. Find \lim_{x\to -1}f(x).

-     **A.** $1$
-     **B.** Does not exist
-     **C.** $-\infty$
- **✓** **D.** $\infty$

**Réponse : D — $\infty$**

*Justification :* The denominator (x--1)^{2} approaches 0 through positive values from both sides, so f(x) grows without bound: \lim_{x\to -1}f(x)=\infty.

`question_id=62f81cf5-ffda-4bf9-83ee-9bb86031fcae` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-03** (unité 1.2 · Trigonometric limits · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to 0}\dfrac{1-\cos(3x)}{2x^{2}}.

-     **A.** $\frac{9}{2}$
-     **B.** $0$
- **✓** **C.** $\frac{9}{4}$
-     **D.** $\frac{3}{4}$

**Réponse : C — $\frac{9}{4}$**

*Justification :* Using 1-\cos u\sim u^{2}/2 near u=0, the ratio tends to \dfrac{9}{2\cdot2}=\frac{9}{4}.

`question_id=e7428c9f-86a0-4034-8160-97d7b5135885` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-04** (unité 2.1 · Derivative as a limit · easy · calc `none`)

Énoncé : For f(x)=x^{3}+-2x, the expression \lim_{h\to 0}\dfrac{f(3+h)-f(3)}{h} equals what number?

-     **A.** $21$
-     **B.** $29$
-     **C.** $7$
- **✓** **D.** $25$

**Réponse : D — $25$**

*Justification :* This limit is f'(3). Since f'(x)=3x^{2}+-2, f'(3)=3(3)^{2}+-2=25.

`question_id=487632f5-5dca-4d4d-87a2-fdfc8bffce22` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-05** (unité 2.8 · Derivatives of tangent · medium · calc `none`)

Énoncé : Let f(x)=3\tan(2x). Find f'(0).

-     **A.** $3$
-     **B.** $0$
- **✓** **C.** $6$
-     **D.** $-6$

**Réponse : C — $6$**

*Justification :* Since \dfrac{d}{dx}\tan u=\sec^{2}u\cdot u', f'(x)=6\sec^{2}(2x) and \sec 0=1, so f'(0)=6.

`question_id=d4fbd881-88ec-45f1-8d6d-706609c27abb` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-06** (unité 2.6 · Product rule with a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. If g(x)=x\,f(x), find g'(2).

-     **A.** $8$
-     **B.** $4$
- **✓** **C.** $10$
-     **D.** $6$

**Réponse : C — $10$**

*Justification :* From the line f(x)=2x+2, we have f(2)=6 and f'(x)=2. By the product rule g'(2)=f(2)+2f'(2)=6+4=10.

`question_id=a47bc53a-2a66-4b5e-8ddb-b9fd9bef5b16` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-07** (unité 3.1 · Chain rule · medium · calc `none`)

Énoncé : If f(x)=(1x^{2}+3x+2)^{3}, find f'(1).

-     **A.** $535$
-     **B.** $216$
-     **C.** $108$
- **✓** **D.** $540$

**Réponse : D — $540$**

*Justification :* By the chain rule f'(x)=3(1x^{2}+3x+2)^{2}(2x+3). At x=1 this equals 540.

`question_id=56bbab97-b475-47f1-887b-07d5a88a426e` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-08** (unité 3.1 · Chain rule with an exponential · medium · calc `none`)

Énoncé : If f(x)=e^{2x^{2}+4x}, find f'(0).

-     **A.** $5$
-     **B.** $-4$
-     **C.** $1$
- **✓** **D.** $4$

**Réponse : D — $4$**

*Justification :* The chain rule gives f'(x)=(4x+4)e^{2x^{2}+4x}. At x=0, f'(0)=4\cdot e^{0}=4.

`question_id=b0a2d7e2-c52e-43cf-82ef-39999bc10028` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-09** (unité 3.4 · Derivatives of inverse trigonometric functions · medium · calc `none`)

Énoncé : Let f(x)=\arctan(3x). Find f'(0).

-     **A.** $-3$
-     **B.** $9$
- **✓** **C.** $3$
-     **D.** $\frac{1}{3}$

**Réponse : C — $3$**

*Justification :* Since \dfrac{d}{dx}\arctan u=\dfrac{u'}{1+u^{2}}, f'(x)=\dfrac{3}{1+9x^{2}}, so f'(0)=3.

`question_id=cda8f26e-cee8-4374-8d0a-25f22ab5a31b` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-10** (unité 3.2 · Implicit differentiation · medium · calc `none`)

Énoncé : The curve \dfrac{x^{2}}{18}+\dfrac{y^{2}}{32}=1 passes through (3,4). Find \dfrac{dy}{dx} at that point.

- **✓** **A.** $- \frac{4}{3}$
-     **B.** $- \frac{64}{27}$
-     **C.** $\frac{4}{3}$
-     **D.** $- \frac{27}{64}$

**Réponse : A — $- \frac{4}{3}$**

*Justification :* Differentiate implicitly: \dfrac{2x}{18}+\dfrac{2y}{32}y'=0, so y'=-\dfrac{32x}{18y}. At (3,4) this is - \frac{4}{3}.

`question_id=94871538-1b53-4271-87c0-963a1ce31f06` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-11** (unité 4.2 · Straight-line motion · medium · calc `none`)

Énoncé : A particle moves on a line with position s(t)=2t^{3}+-3t^{2}+4t metres at time t seconds. What is its acceleration at t=2 seconds?

- **✓** **A.** $18$ m/s²
-     **B.** $6$ m/s²
-     **C.** $16$ m/s²
-     **D.** $12$ m/s²

**Réponse : A — $18$ m/s²**

*Justification :* Velocity is v(t)=s'(t)=6t^{2}+-6t+4 and acceleration is a(t)=v'(t)=12t+-6. At t=2, a(2)=18 m/s².

`question_id=91b81dc4-1354-4ca9-83e6-b07325fc0357` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-12** (unité 4.5 · Related rates — sphere volume · medium · calc `none`)

Énoncé : A spherical balloon is inflated so that its radius grows at 2 cm/s. Find the rate of change of its volume when the radius is 3 cm.

-     **A.** $18\pi$ cm³/s
- **✓** **B.** $72\pi$ cm³/s
-     **C.** $24\pi$ cm³/s
-     **D.** $36\pi$ cm³/s

**Réponse : B — $72\pi$ cm³/s**

*Justification :* V=\dfrac{4}{3}\pi r^{3}, so \dfrac{dV}{dt}=4\pi r^{2}\dfrac{dr}{dt}. With r=3 and \dfrac{dr}{dt}=2, \dfrac{dV}{dt}=72\pi cm³/s.

`question_id=9ffb3e99-26ce-4c8a-8ab5-ac8505c52d66` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-13** (unité 4.6 · Linear approximation of a reciprocal · medium · calc `none`)

Énoncé : A function satisfies f(x)=\dfrac{1}{x}. Use the tangent line at x=4 to approximate f(3).

-     **A.** $- \frac{3}{4}$
- **✓** **B.** $\frac{5}{16}$
-     **C.** $\frac{1}{3}$
-     **D.** $\frac{1}{16}$

**Réponse : B — $\frac{5}{16}$**

*Justification :* f(4)=\frac{1}{4} and f'(4)=-1/4^{2}=- \frac{1}{16}. The linearization is L(3)=\frac{1}{4}+(- \frac{1}{16})(-1)=\frac{5}{16}.

`question_id=df197146-2bac-4583-8eb5-20d5cf376f96` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-14** (unité 4.7 · Euler's method from a table · hard · visuel `table` · calc `none`)

Énoncé : The differential equation \dfrac{dy}{dx}=x+y has initial condition y(0)=1. Using Euler's method with step size \Delta x=1, the table tracks two steps. What is the approximation for y(2)?

- **✓** **A.** $5$
-     **B.** $2$
-     **C.** $6$
-     **D.** $4$

**Réponse : A — $5$**

*Justification :* Step 1: y_1=1+1(0+1)=2 at x=1. Step 2: slope is 1+2=3, so y_2=2+1\cdot3=5.

`question_id=10af3875-eb54-4229-8b58-4e3e046de1cb` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-15** (unité 4.1 · Interpreting rates from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives the volume V (litres) of water in a tank at times t=3,6,9,12 minutes. Estimate \dfrac{dV}{dt} at t=6 using the symmetric difference quotient.

- **✓** **A.** $28$ L/min
-     **B.** $16$ L/min
-     **C.** $34$ L/min
-     **D.** $22$ L/min

**Réponse : A — $28$ L/min**

*Justification :* The symmetric difference quotient is \dfrac{V(9)-V(3)}{6}=\dfrac{198-30}{6}=28 litres per minute.

`question_id=dbd74018-a715-4725-8c13-03eb7be6f8e9` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-16** (unité 5.3 · Analyzing f from the graph of f' · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' is shown. On which interval is f increasing?

-     **A.** $(-3,4)$
- **✓** **B.** $(-3,1)$ and $(4,6)$
-     **C.** $(1,4)$
-     **D.** $(-5,-3)$

**Réponse : B — $(-3,1)$ and $(4,6)$**

*Justification :* f increases wherever f'>0: on (-3,1) and to the right of 4.

`question_id=23a997c9-ce65-45eb-8414-a8cbecdc8e5b` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-17** (unité 5.4 · Concavity and inflection from f' · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' has slope changes at x=1 and x=4, as shown. On which interval is f concave down?

-     **A.** $(4,6)$
-     **B.** $(-2,4)$
- **✓** **C.** $(1,4)$
-     **D.** $(-2,1)$

**Réponse : C — $(1,4)$**

*Justification :* f is concave down where f''<0, i.e. where f' is decreasing: on (1,4).

`question_id=cb2c874c-4465-4ce3-8f8d-9e2d993e4d40` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-18** (unité 5.1 · Mean Value Theorem from a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' on [0,4] has horizontal segments at heights 2 and 4, as shown. The Mean Value Theorem guarantees a number c in (0,4) with f'(c) equal to which value?

-     **A.** $3$
- **✓** **B.** $\frac{11}{4}$
-     **C.** $4$
-     **D.** $\frac{11}{3}$

**Réponse : B — $\frac{11}{4}$**

*Justification :* The MVT value is the average rate of change \dfrac{f(4)-f(0)}{4}, which is the mean value of f' over [0,4]. The area under f' is 2+\dfrac{2+4}{2}+4+\dfrac{4}{2}=11, so the average is 11/4=\frac{11}{4}.

`question_id=421435b6-d32b-452a-89f1-81f47a585e25` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-19** (unité 5.5 · Second Derivative Test · medium · calc `none`)

Énoncé : Let f(x)=1x^{3}+-6x^{2}+9x. At which x-value does f have a local minimum?

-     **A.** $x=2$
-     **B.** $x=1$
-     **C.** $f$ has no local minimum
- **✓** **D.** $x=3$

**Réponse : D — $x=3$**

*Justification :* f'(x)=3x^{2}+-12x+9=3(x-1)(x-3), so the critical points are x=1 and x=3. Since f''(x)=6x+-12, f''(3)=6>0, giving a local minimum at x=3.

`question_id=27f82f00-8e16-40b1-85cc-31e280c3b751` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

**G12-QUARTERFINAL-20** (unité 5.7 · Reasoning from a table of signs · medium · visuel `table` · calc `none`)

Énoncé : The table shows the signs of f' and f'' on four intervals from x=-1 to x=3. On which interval are both f'(x)>0 and f''(x)<0?

-     **A.** $(1,2)$
- **✓** **B.** $(0,1)$
-     **C.** $(0,2)$
-     **D.** $(-1,0)$

**Réponse : B — $(0,1)$**

*Justification :* On (0,1) the table shows f'>0 (so f is increasing) and f''<0 (so f is concave down).

`question_id=cef9a351-ae6e-4d27-8e1f-b415e94a1da3` · `quiz_id=b3be22f7-88af-4e7f-8b30-a5cab394b7b4` · `exam=M10G12QF-AP26`

### G12 — Semi-Final

**G12-SEMIFINAL-01** (unité 1.3 · Removable discontinuity · easy · calc `none`)

Énoncé : Let f(x)=\begin{cases}\dfrac{x^{2}-16}{x-4},&x\ne 4\\[4pt]k,&x=4\end{cases}. What value of k makes f continuous everywhere?

-     **A.** $0$
- **✓** **B.** $8$
-     **C.** $4$
-     **D.** $16$

**Réponse : B — $8$**

*Justification :* For x\ne 4, f(x)=x+4, so \lim_{x\to 4}f(x)=8. Continuity at 4 requires f(4)=k=8.

`question_id=69ee6894-9617-4478-85c2-383519b2df54` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-02** (unité 1.2 · Infinite limits from a graph · easy · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{4}{(x--2)^{2}}+1 is shown. Find \lim_{x\to -2}f(x).

-     **A.** $1$
-     **B.** Does not exist
- **✓** **C.** $\infty$
-     **D.** $-\infty$

**Réponse : C — $\infty$**

*Justification :* The denominator (x--2)^{2} approaches 0 through positive values from both sides, so f(x) grows without bound: \lim_{x\to -2}f(x)=\infty.

`question_id=013c161f-7b5a-4001-8629-dc0097f78019` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-03** (unité 1.2 · Trigonometric limits · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to 0}\dfrac{1-\cos(5x)}{4x^{2}}.

-     **A.** $\frac{25}{4}$
-     **B.** $0$
-     **C.** $\frac{5}{8}$
- **✓** **D.** $\frac{25}{8}$

**Réponse : D — $\frac{25}{8}$**

*Justification :* Using 1-\cos u\sim u^{2}/2 near u=0, the ratio tends to \dfrac{25}{2\cdot4}=\frac{25}{8}.

`question_id=5ee7e3f3-3abc-4653-8b79-7496193229b9` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-04** (unité 2.1 · Derivative as a limit · easy · calc `none`)

Énoncé : For f(x)=x^{3}+3x, the expression \lim_{h\to 0}\dfrac{f(-2+h)-f(-2)}{h} equals what number?

- **✓** **A.** $15$
-     **B.** $9$
-     **C.** $-14$
-     **D.** $7$

**Réponse : A — $15$**

*Justification :* This limit is f'(-2). Since f'(x)=3x^{2}+3, f'(-2)=3(-2)^{2}+3=15.

`question_id=f856862c-f45c-4664-8d88-1cdc2ae13f60` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-05** (unité 2.6 · Product rule with a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. If g(x)=x\,f(x), find g'(3).

- **✓** **A.** $15$
-     **B.** $12$
-     **C.** $6$
-     **D.** $9$

**Réponse : A — $15$**

*Justification :* From the line f(x)=2x+3, we have f(3)=9 and f'(x)=2. By the product rule g'(3)=f(3)+3f'(3)=9+6=15.

`question_id=4da04547-5bb0-487c-8e2c-695610fed120` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-06** (unité 2.8 · Derivatives of tangent · medium · calc `none`)

Énoncé : Let f(x)=2\tan(5x). Find f'(0).

-     **A.** $2$
-     **B.** $0$
-     **C.** $-10$
- **✓** **D.** $10$

**Réponse : D — $10$**

*Justification :* Since \dfrac{d}{dx}\tan u=\sec^{2}u\cdot u', f'(x)=10\sec^{2}(5x) and \sec 0=1, so f'(0)=10.

`question_id=d2899e55-36d4-4229-847b-0b3b7ae83293` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-07** (unité 3.1 · Chain rule · medium · calc `none`)

Énoncé : If f(x)=(2x^{2}+3x+-1)^{3}, find f'(0).

- **✓** **A.** $9$
-     **B.** $3$
-     **C.** $6$
-     **D.** $0$

**Réponse : A — $9$**

*Justification :* By the chain rule f'(x)=3(2x^{2}+3x+-1)^{2}(4x+3). At x=0 this equals 9.

`question_id=04cbeabf-49ec-4fc9-8598-1b556cda1526` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-08** (unité 3.1 · Chain rule with trigonometry · medium · calc `none`)

Énoncé : Let f(x)=\sin(3x^{2}+-4x). Find f'(0).

-     **A.** $4$
-     **B.** $3$
- **✓** **C.** $-4$
-     **D.** $0$

**Réponse : C — $-4$**

*Justification :* By the chain rule, f'(x)=\cos(3x^{2}+-4x)\cdot(6x+-4). At x=0, \cos 0=1, so f'(0)=-4.

`question_id=64373a79-0acb-4ad4-8d9d-ed202e5c387a` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-09** (unité 3.3 · Derivatives of $e^x$ and $\ln x$ · easy · calc `none`)

Énoncé : Find the derivative of f(x)=3e^{2x}+-2\ln x.

-     **A.** $6 e^{2 x} - \frac{2}{x^{2}}$
-     **B.** $3 e^{2 x} - \frac{2}{x}$
- **✓** **C.** $6 e^{2 x} - \frac{2}{x}$
-     **D.** $6 e^{2 x} - 2 e^{x}$

**Réponse : C — $6 e^{2 x} - \frac{2}{x}$**

*Justification :* Apply \dfrac{d}{dx}e^{kx}=ke^{kx} and \dfrac{d}{dx}\ln x=\dfrac{1}{x}: f'(x)=6 e^{2 x} - \frac{2}{x}.

`question_id=0f128992-28f1-4e2f-8af8-7cd9b7e8a301` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-10** (unité 3.2 · Implicit differentiation · medium · calc `none`)

Énoncé : The curve \dfrac{x^{2}}{32}+\dfrac{y^{2}}{18}=1 passes through (4,3). Find \dfrac{dy}{dx} at that point.

-     **A.** $\frac{3}{4}$
- **✓** **B.** $- \frac{3}{4}$
-     **C.** $- \frac{27}{64}$
-     **D.** $- \frac{64}{27}$

**Réponse : B — $- \frac{3}{4}$**

*Justification :* Differentiate implicitly: \dfrac{2x}{32}+\dfrac{2y}{18}y'=0, so y'=-\dfrac{18x}{32y}. At (4,3) this is - \frac{3}{4}.

`question_id=55ef0012-cdf6-46c3-8c36-2322071556e2` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-11** (unité 4.4 · Related rates — circle area · easy · calc `none`)

Énoncé : The radius r of a circular ripple increases at a constant rate of 4 cm/s. How fast is the area of the ripple increasing when r=6 cm?

- **✓** **A.** $48\pi$ cm²/s
-     **B.** $24\pi$ cm²/s
-     **C.** $8\pi$ cm²/s
-     **D.** $144\pi$ cm²/s

**Réponse : A — $48\pi$ cm²/s**

*Justification :* Since A=\pi r^{2}, \dfrac{dA}{dt}=2\pi r\dfrac{dr}{dt}. At r=6 and \dfrac{dr}{dt}=4, \dfrac{dA}{dt}=48\pi cm²/s.

`question_id=b4cf0e30-cf36-4dc7-8327-4232dcd4cbab` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-12** (unité 4.2 · Average velocity in context · easy · calc `none`)

Énoncé : A particle's position is s(t)=3t^{3}+2t metres. What is its average velocity over the interval [0,2]?

-     **A.** $19$ m/s
-     **B.** $28$ m/s
- **✓** **C.** $14$ m/s
-     **D.** $38$ m/s

**Réponse : C — $14$ m/s**

*Justification :* Average velocity is \dfrac{s(2)-s(0)}{2-0}=\dfrac{28}{2}=14 m/s, whereas s'(2)=38 m/s is the instantaneous velocity at the endpoint.

`question_id=40813378-2b3f-4f44-8b54-6e870a177fe5` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-13** (unité 4.6 · Linear approximation of a reciprocal · medium · calc `none`)

Énoncé : A function satisfies f(x)=\dfrac{1}{x}. Use the tangent line at x=5 to approximate f(6).

-     **A.** $\frac{6}{5}$
-     **B.** $- \frac{1}{25}$
-     **C.** $\frac{1}{6}$
- **✓** **D.** $\frac{4}{25}$

**Réponse : D — $\frac{4}{25}$**

*Justification :* f(5)=\frac{1}{5} and f'(5)=-1/5^{2}=- \frac{1}{25}. The linearization is L(6)=\frac{1}{5}+(- \frac{1}{25})(1)=\frac{4}{25}.

`question_id=4539915a-3741-4d49-887f-75418a295b2c` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-14** (unité 4.1 · Interpreting rates from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives the volume V (litres) of water in a tank at times t=4,8,12,16 minutes. Estimate \dfrac{dV}{dt} at t=8 using the symmetric difference quotient.

-     **A.** $20$ L/min
- **✓** **B.** $36$ L/min
-     **C.** $44$ L/min
-     **D.** $28$ L/min

**Réponse : B — $36$ L/min**

*Justification :* The symmetric difference quotient is \dfrac{V(12)-V(4)}{8}=\dfrac{336-48}{8}=36 litres per minute.

`question_id=073d1145-a3ee-4124-8aac-70f53c6a1231` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-15** (unité 4.7 · Euler's method from a table · hard · visuel `table` · calc `none`)

Énoncé : The differential equation \dfrac{dy}{dx}=x+y has initial condition y(2)=0. Using Euler's method with step size \Delta x=1, the table tracks two steps. What is the approximation for y(4)?

-     **A.** $5$
-     **B.** $2$
- **✓** **C.** $7$
-     **D.** $6$

**Réponse : C — $7$**

*Justification :* Step 1: y_1=0+1(2+0)=2 at x=3. Step 2: slope is 3+2=5, so y_2=2+1\cdot5=7.

`question_id=d5803d18-09ec-485a-8ad0-298e617b4b11` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-16** (unité 5.3 · Local extrema from f' and a known value · easy · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' is shown and f(-1)=7. What is the value of f at its local minimum?

-     **A.** $6$
-     **B.** $0$
-     **C.** $8$
- **✓** **D.** $7$

**Réponse : D — $7$**

*Justification :* f' changes from negative to positive at x=-1, so f has a local minimum at x=-1. The given value is f(-1)=7.

`question_id=11d46fa8-7cc7-49b3-8f70-49f3d838af09` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-17** (unité 5.3 · Analyzing f from the graph of f' · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' crosses the x-axis at x=-1,2,5, as shown. At which value of x does f have a local maximum?

-     **A.** $f$ has no local maximum
- **✓** **B.** $x=2$
-     **C.** $x=5$
-     **D.** $x=-1$

**Réponse : B — $x=2$**

*Justification :* f' changes from positive to negative at x=2, so f changes from increasing to decreasing and has a local maximum there.

`question_id=7696cca9-d216-494c-831d-1323fa59c39f` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-18** (unité 5.1 · Mean Value Theorem from area · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' on [0,8] is a triangle as shown. By the Mean Value Theorem, there exists c\in(0,8) with f'(c) equal to which value?

-     **A.** $3/2$
- **✓** **B.** $3$
-     **C.** $3/4$
-     **D.** $6$

**Réponse : B — $3$**

*Justification :* The area under the triangular graph is \dfrac{1}{2}\cdot8\cdot6=24. The average value of f' over [0,8], which equals the MVT slope \dfrac{f(8)-f(0)}{8}, is 24/8=3.

`question_id=1969a56a-596f-4f6b-8f5f-329a2cfe3a95` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-19** (unité 5.5 · Local extrema from a sign table · easy · visuel `table` · calc `none`)

Énoncé : The table gives the signs of f' and f'' at x=2,3,4,5. Which x-value corresponds to a local maximum of f?

-     **A.** $x=5$
-     **B.** $x=4$
-     **C.** $x=2$
- **✓** **D.** $x=3$

**Réponse : D — $x=3$**

*Justification :* At x=3, f'=0 and f''<0, so by the Second Derivative Test f has a local maximum there.

`question_id=0d08a00f-1138-4c78-8305-9c8c048a0f7f` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

**G12-SEMIFINAL-20** (unité 5.1 · Mean Value Theorem from a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' on [0,4] has horizontal segments at heights 4 and 5, as shown. The Mean Value Theorem guarantees a number c in (0,4) with f'(c) equal to which value?

- **✓** **A.** $4$
-     **B.** $\frac{9}{2}$
-     **C.** $5$
-     **D.** $\frac{16}{3}$

**Réponse : A — $4$**

*Justification :* The MVT value is the average rate of change \dfrac{f(4)-f(0)}{4}, which is the mean value of f' over [0,4]. The area under f' is 4+\dfrac{4+5}{2}+5+\dfrac{5}{2}=16, so the average is 16/4=4.

`question_id=084a30cd-dc19-4ff7-8433-4757998876cb` · `quiz_id=b7dfe249-f37b-4812-8fc7-3abee5f61848` · `session=M10SF12AP`

### G12 — Final

**G12-FINAL-01** (unité 1.2 · Limits at infinity and asymptotes · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph shows f(x)=\dfrac{3x+-2}{x-2}. Find \lim_{x\to\infty} x\bigl(f(x)-3\bigr).

- **✓** **A.** $4$
-     **B.** $-4$
-     **C.** $-2$
-     **D.** $6$

**Réponse : A — $4$**

*Justification :* Since f(x)-3=\dfrac{4}{x-2}, we get x(f(x)-3)=\dfrac{4x}{x-2}\to 4 as x\to\infty, which also matches the exact algebraic decomposition.

`question_id=56a79d2c-f493-4dca-8704-70e797888380` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-02** (unité 1.2 · Infinite limits from a graph · easy · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{4}{(x-1)^{2}}+1 is shown. Find \lim_{x\to 1}f(x).

-     **A.** $1$
- **✓** **B.** $\infty$
-     **C.** $-\infty$
-     **D.** Does not exist

**Réponse : B — $\infty$**

*Justification :* The denominator (x-1)^{2} approaches 0 through positive values from both sides, so f(x) grows without bound: \lim_{x\to 1}f(x)=\infty.

`question_id=1423c221-61ec-4d94-82f2-fa242bd32659` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-03** (unité 1.2 · Trigonometric limits · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to 0}\dfrac{1-\cos(6x)}{5x^{2}}.

-     **A.** $\frac{36}{5}$
-     **B.** $0$
- **✓** **C.** $\frac{18}{5}$
-     **D.** $\frac{3}{5}$

**Réponse : C — $\frac{18}{5}$**

*Justification :* Using 1-\cos u\sim u^{2}/2 near u=0, the ratio tends to \dfrac{36}{2\cdot5}=\frac{18}{5}.

`question_id=32cbd768-d48a-4f0f-846e-5a0d2a97291e` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-04** (unité 2.1 · Derivative as a limit · easy · calc `none`)

Énoncé : For f(x)=x^{3}+-3x, the expression \lim_{h\to 0}\dfrac{f(4+h)-f(4)}{h} equals what number?

-     **A.** $13$
-     **B.** $52$
- **✓** **C.** $45$
-     **D.** $51$

**Réponse : C — $45$**

*Justification :* This limit is f'(4). Since f'(x)=3x^{2}+-3, f'(4)=3(4)^{2}+-3=45.

`question_id=e0e784c1-ac68-46db-86b3-3eef73127cd3` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-05** (unité 2.6 · Product rule with a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. If g(x)=x\,f(x), find g'(-2).

-     **A.** $-8$
-     **B.** $-4$
-     **C.** $-6$
- **✓** **D.** $-10$

**Réponse : D — $-10$**

*Justification :* From the line f(x)=2x+-2, we have f(-2)=-6 and f'(x)=2. By the product rule g'(-2)=f(-2)+-2f'(-2)=-6+-4=-10.

`question_id=6702f114-da05-4ad6-8346-315795b47520` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-06** (unité 2.8 · Derivatives of tangent · medium · calc `none`)

Énoncé : Let f(x)=5\tan(2x). Find f'(0).

-     **A.** $0$
-     **B.** $5$
-     **C.** $-10$
- **✓** **D.** $10$

**Réponse : D — $10$**

*Justification :* Since \dfrac{d}{dx}\tan u=\sec^{2}u\cdot u', f'(x)=10\sec^{2}(2x) and \sec 0=1, so f'(0)=10.

`question_id=cb591fed-5dc7-421a-8354-592f87f1ea5e` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-07** (unité 3.1 · Chain rule · medium · calc `none`)

Énoncé : If f(x)=(2x^{2}+-3x+4)^{3}, find f'(1).

- **✓** **A.** $27$
-     **B.** $108$
-     **C.** $28$
-     **D.** $26$

**Réponse : A — $27$**

*Justification :* By the chain rule f'(x)=3(2x^{2}+-3x+4)^{2}(4x+-3). At x=1 this equals 27.

`question_id=1b6851f7-aa41-43d4-8990-692839578c13` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-08** (unité 3.1 · Chain rule combining a graph and given data · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of a differentiable function f is shown. A second function g satisfies g(2)=0 and g'(2)=-3. If h(x)=f(g(x)), find h'(2).

-     **A.** $-4$
-     **B.** $-3$
- **✓** **C.** $-6$
-     **D.** $2$

**Réponse : C — $-6$**

*Justification :* By the chain rule h'(2)=f'(g(2))\,g'(2)=f'(0)\cdot-3. The graph of f is linear with slope 2, so h'(2)=2\cdot-3=-6.

`question_id=ccb78add-ddc6-458d-80da-06ba2d6aef11` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-09** (unité 3.2 · Implicit differentiation — cubic · hard · calc `none`)

Énoncé : Find \dfrac{dy}{dx} at the point (1,1) on the curve x^{3}+2xy+y^{2}=4.

-     **A.** $- \frac{3}{4}$
-     **B.** $\frac{5}{4}$
-     **C.** $- \frac{5}{2}$
- **✓** **D.** $- \frac{5}{4}$

**Réponse : D — $- \frac{5}{4}$**

*Justification :* Differentiate implicitly: 3x^{2}+2(xy'+y)+2yy'=0, so y'=-\dfrac{3x^{2}+2y}{2x+2y}. At (1,1) this equals - \frac{5}{4}.

`question_id=11ffb6ea-a860-4063-8e49-68cfcf4b593f` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-10** (unité 3.4 · Derivatives of inverse trigonometric functions · medium · calc `none`)

Énoncé : Let f(x)=\arcsin(2x). Find f'(0).

-     **A.** $-2$
-     **B.** $0$
- **✓** **C.** $2$
-     **D.** $\frac{1}{2}$

**Réponse : C — $2$**

*Justification :* Since \dfrac{d}{dx}\arcsin u=\dfrac{u'}{\sqrt{1-u^{2}}}, f'(x)=\dfrac{2}{\sqrt{1-4x^{2}}}, so f'(0)=2.

`question_id=f441d171-0f57-4e1b-8c07-54bfe4fe2f47` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-11** (unité 4.5 · Related rates — ladder · hard · calc `none`)

Énoncé : A 10-m ladder leans against a vertical wall. Its base slides away from the wall at 3 m/s. How fast is the top of the ladder moving down the wall when the base is 6 m from the wall?

-     **A.** $4$ m/s downward
- **✓** **B.** $\frac{9}{4}$ m/s downward
-     **C.** $- \frac{9}{5}$ m/s downward
-     **D.** $- \frac{9}{4}$ m/s upward

**Réponse : B — $\frac{9}{4}$ m/s downward**

*Justification :* With x^{2}+y^{2}=10^{2}, differentiation gives x\,x'+y\,y'=0. At x=6, y=\sqrt{10^{2}-6^{2}}=8, hence y'=-\dfrac{6\cdot3}{8}=- \frac{9}{4} m/s: downward at \frac{9}{4} m/s.

`question_id=cab9cb29-f8c0-4acd-8e3c-816153ca9d4c` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-12** (unité 4.5 · Related rates — cone volume · medium · calc `none`)

Énoncé : A conical pile of sand keeps a fixed height of 12 cm while its base radius r grows at 2 cm/s. How fast is the volume increasing when r=9 cm?

-     **A.** $54 \pi$ cm³/s
- **✓** **B.** $144 \pi$ cm³/s
-     **C.** $432 \pi$ cm³/s
-     **D.** $162 \pi$ cm³/s

**Réponse : B — $144 \pi$ cm³/s**

*Justification :* With V=\dfrac{1}{3}\pi r^{2}\cdot12, \dfrac{dV}{dt}=\dfrac{2}{3}\pi r\,12\dfrac{dr}{dt}. At r=9 and \dfrac{dr}{dt}=2, \dfrac{dV}{dt}=144 \pi cm³/s.

`question_id=44609c59-83d2-4615-8fce-61ee16f0d1a9` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-13** (unité 4.6 · Local linearization · medium · calc `none`)

Énoncé : Use the tangent line to f(x)=\sqrt{x} at x=25 to estimate \sqrt{26}. Give your answer as a decimal.

- **✓** **A.** $\frac{51}{10}$
-     **B.** $5.0990$
-     **C.** $5.6$
-     **D.** $5$

**Réponse : A — $\frac{51}{10}$**

*Justification :* f(25)=5 and f'(25)=\dfrac{1}{2\sqrt{25}}=\frac{1}{10}. So L(26)=5+\frac{1}{10}(1)=\frac{51}{10}.

`question_id=8bfb0aac-dfa5-4346-830a-c9ef66fcd38b` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-14** (unité 4.7 · Euler's method from a table · hard · visuel `table` · calc `none`)

Énoncé : The differential equation \dfrac{dy}{dx}=x+y has initial condition y(2)=1. Using Euler's method with step size \Delta x=1, the table tracks two steps. What is the approximation for y(4)?

- **✓** **A.** $11$
-     **B.** $4$
-     **C.** $10$
-     **D.** $8$

**Réponse : A — $11$**

*Justification :* Step 1: y_1=1+1(2+1)=4 at x=3. Step 2: slope is 3+4=7, so y_2=4+1\cdot7=11.

`question_id=f9ecf7cc-89cc-4df1-84ba-937eee2d6f50` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-15** (unité 4.2 · Straight-line motion · medium · calc `none`)

Énoncé : A particle moves on a line with position s(t)=2t^{3}+3t^{2}+2t metres at time t seconds. What is its acceleration at t=3 seconds?

-     **A.** $30$ m/s²
-     **B.** $87$ m/s²
-     **C.** $74$ m/s²
- **✓** **D.** $42$ m/s²

**Réponse : D — $42$ m/s²**

*Justification :* Velocity is v(t)=s'(t)=6t^{2}+6t+2 and acceleration is a(t)=v'(t)=12t+6. At t=3, a(3)=42 m/s².

`question_id=b4613e20-655f-4ea8-84b0-30032bdd147b` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-16** (unité 5.4 · Concavity and inflection from f' · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' has slope changes at x=0 and x=3, as shown. On which interval is f concave down?

-     **A.** $(3,5)$
- **✓** **B.** $(0,3)$
-     **C.** $(-3,0)$
-     **D.** $(-3,3)$

**Réponse : B — $(0,3)$**

*Justification :* f is concave down where f''<0, i.e. where f' is decreasing: on (0,3).

`question_id=44815437-dc91-4e51-8f31-fb48da91a2d3` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-17** (unité 5.1 · Mean Value Theorem from a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' on [0,4] has horizontal segments at heights 3 and 6, as shown. The Mean Value Theorem guarantees a number c in (0,4) with f'(c) equal to which value?

-     **A.** $\frac{9}{2}$
-     **B.** $\frac{11}{2}$
-     **C.** $6$
- **✓** **D.** $\frac{33}{8}$

**Réponse : D — $\frac{33}{8}$**

*Justification :* The MVT value is the average rate of change \dfrac{f(4)-f(0)}{4}, which is the mean value of f' over [0,4]. The area under f' is 3+\dfrac{3+6}{2}+6+\dfrac{6}{2}=16.5, so the average is 16.5/4=\frac{33}{8}.

`question_id=04b77a91-1da1-458e-8140-7cab0f073532` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-18** (unité 5.2 · Extreme Value Theorem · hard · calc `none`)

Énoncé : Find the absolute maximum value of f(x)=x^{3}-3x^{2}+1 on the closed interval [0,4].

-     **A.** $-3$
-     **B.** $16$
- **✓** **C.** $17$
-     **D.** $18$

**Réponse : C — $17$**

*Justification :* f'(x)=3x^{2}-6x=x(3x-6), so the interior critical point is x=2 (when it lies in the interval). Evaluating f at the critical points and endpoints gives 0: 1, 2: -3, 4: 17; the largest is 17.

`question_id=3ead2aef-165f-4bb2-8960-588e73f9dbf8` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-19** (unité 5.6 · Optimization · hard · calc `none`)

Énoncé : A rectangle has one vertex at the origin, its base along the x-axis, and its upper-right vertex on the line y=18-3x with x>0. What is the maximum possible area?

- **✓** **A.** $27$
-     **B.** $20.25$
-     **C.** $54$
-     **D.** $28$

**Réponse : A — $27$**

*Justification :* The area is A(x)=x(18-3x)=18x-3x^{2}. Setting A'(x)=18-6x=0 gives x=3, and since A''=-6<0 this maximizes area: A=27.

`question_id=483d7d69-2ccd-4f44-8803-e54cc4a19511` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

**G12-FINAL-20** (unité 5.4 · Concavity from a table of derivatives · medium · visuel `table` · calc `none`)

Énoncé : The table gives the signs of f' and f'' on four intervals from x=-3 to x=1. On which interval is f both increasing and concave up?

-     **A.** $(-3,-2)$
- **✓** **B.** $(-2,-1)$
-     **C.** No such interval
-     **D.** $(-1,0)$

**Réponse : B — $(-2,-1)$**

*Justification :* We need f'>0 and f''>0 on the same interval; that occurs between x=-2 and x=-1.

`question_id=15ca1c85-5554-4948-8f60-d1819693dba0` · `quiz_id=70212a28-111e-47c3-8fe1-8b15344efc5d` · `session=M10FN12AP`

### G12 — Tie-Breaker

**G12-TIEBREAKER-01** (unité 1.2 · Limits at infinity and asymptotes · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph shows f(x)=\dfrac{2x+3}{x-1}. Find \lim_{x\to\infty} x\bigl(f(x)-2\bigr).

-     **A.** $2$
-     **B.** $-5$
- **✓** **C.** $5$
-     **D.** $3$

**Réponse : C — $5$**

*Justification :* Since f(x)-2=\dfrac{5}{x-1}, we get x(f(x)-2)=\dfrac{5x}{x-1}\to 5 as x\to\infty, which also matches the exact algebraic decomposition.

`question_id=9f084d4e-cf49-4dca-82a0-147af079753f` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-02** (unité 1.2 · Infinite limits from a graph · easy · visuel `function_graph` · calc `none`)

Énoncé : The graph of f(x)=\dfrac{5}{(x-3)^{2}}+1 is shown. Find \lim_{x\to 3}f(x).

- **✓** **A.** $\infty$
-     **B.** Does not exist
-     **C.** $-\infty$
-     **D.** $1$

**Réponse : A — $\infty$**

*Justification :* The denominator (x-3)^{2} approaches 0 through positive values from both sides, so f(x) grows without bound: \lim_{x\to 3}f(x)=\infty.

`question_id=c8072b15-943f-474d-8074-8a91dba59260` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-03** (unité 1.2 · Trigonometric limits · medium · calc `none`)

Énoncé : Evaluate \lim_{x\to 0}\dfrac{1-\cos(4x)}{3x^{2}}.

-     **A.** $\frac{16}{3}$
- **✓** **B.** $\frac{8}{3}$
-     **C.** $\frac{2}{3}$
-     **D.** $0$

**Réponse : B — $\frac{8}{3}$**

*Justification :* Using 1-\cos u\sim u^{2}/2 near u=0, the ratio tends to \dfrac{16}{2\cdot3}=\frac{8}{3}.

`question_id=f0aebcec-3be1-4148-85df-043e3ae1f0b1` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-04** (unité 2.1 · Derivative as a limit · easy · calc `none`)

Énoncé : For f(x)=x^{3}+2x, the expression \lim_{h\to 0}\dfrac{f(-1+h)-f(-1)}{h} equals what number?

-     **A.** $3$
- **✓** **B.** $5$
-     **C.** $-3$
-     **D.** $1$

**Réponse : B — $5$**

*Justification :* This limit is f'(-1). Since f'(x)=3x^{2}+2, f'(-1)=3(-1)^{2}+2=5.

`question_id=ac40f6c4-22b4-4dcc-8a51-32836a1f6c47` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-05** (unité 2.6 · Product rule with a graph · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f is shown. If g(x)=x\,f(x), find g'(-1).

-     **A.** $-4$
-     **B.** $-2$
- **✓** **C.** $-5$
-     **D.** $-3$

**Réponse : C — $-5$**

*Justification :* From the line f(x)=2x+-1, we have f(-1)=-3 and f'(x)=2. By the product rule g'(-1)=f(-1)+-1f'(-1)=-3+-2=-5.

`question_id=4862de62-f8a0-446a-8854-cc6d6328fab0` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-06** (unité 2.8 · Derivatives of tangent · medium · calc `none`)

Énoncé : Let f(x)=4\tan(3x). Find f'(0).

-     **A.** $4$
- **✓** **B.** $12$
-     **C.** $0$
-     **D.** $-12$

**Réponse : B — $12$**

*Justification :* Since \dfrac{d}{dx}\tan u=\sec^{2}u\cdot u', f'(x)=12\sec^{2}(3x) and \sec 0=1, so f'(0)=12.

`question_id=e34e0987-1c5f-4a90-8502-914bad1aa2ed` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-07** (unité 3.1 · Chain rule · medium · calc `none`)

Énoncé : If f(x)=(3x^{2}+-2x+1)^{2}, find f'(1).

-     **A.** $4$
-     **B.** $12$
- **✓** **C.** $16$
-     **D.** $24$

**Réponse : C — $16$**

*Justification :* By the chain rule f'(x)=2(3x^{2}+-2x+1)^{1}(6x+-2). At x=1 this equals 16.

`question_id=44778186-20de-4c04-8a4c-0d13bb6b03c1` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-08** (unité 3.1 · Chain rule combining a graph and given data · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of a differentiable function f is shown. A second function g satisfies g(2)=0 and g'(2)=4. If h(x)=f(g(x)), find h'(2).

-     **A.** $3$
-     **B.** $15$
-     **C.** $4$
- **✓** **D.** $12$

**Réponse : D — $12$**

*Justification :* By the chain rule h'(2)=f'(g(2))\,g'(2)=f'(0)\cdot4. The graph of f is linear with slope 3, so h'(2)=3\cdot4=12.

`question_id=db1fc3bd-d95c-4cc6-8b8b-5f0223049363` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-09** (unité 3.2 · Implicit differentiation with a cross term · hard · calc `none`)

Énoncé : For the curve x^{2}+2xy+y^{2}=9, find \dfrac{dy}{dx} at the point (1,2).

- **✓** **A.** $-1$
-     **B.** $1$
-     **C.** $- \frac{3}{2}$
-     **D.** $- \frac{1}{3}$

**Réponse : A — $-1$**

*Justification :* Implicitly differentiating gives 2x+2(xy'+y)+2yy'=0, hence y'=-\dfrac{2x+2y}{2x+2y}. Substituting (1,2) yields -1.

`question_id=a58427e3-be44-4361-8388-ff83c2ffb849` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-10** (unité 3.5 · Derivative of an inverse function from a table · medium · visuel `table` · calc `none`)

Énoncé : The table gives values of a one-to-one differentiable function f and its derivative. Find (f^{-1})'(4).

-     **A.** $-2$
- **✓** **B.** $- \frac{1}{2}$
-     **C.** $-1$
-     **D.** $\frac{1}{2}$

**Réponse : B — $- \frac{1}{2}$**

*Justification :* We have f(3)=4 and f'(3)=-2. The inverse-function derivative formula gives (f^{-1})'(4)=\dfrac{1}{f'(3)}=- \frac{1}{2}.

`question_id=d8f98144-4393-486b-8d51-c739862d3f1b` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-11** (unité 4.5 · Related rates — ladder · hard · calc `none`)

Énoncé : A 13-m ladder leans against a vertical wall. Its base slides away from the wall at 2 m/s. How fast is the top of the ladder moving down the wall when the base is 5 m from the wall?

-     **A.** $- \frac{5}{6}$ m/s upward
-     **B.** $- \frac{10}{13}$ m/s downward
-     **C.** $\frac{24}{5}$ m/s downward
- **✓** **D.** $\frac{5}{6}$ m/s downward

**Réponse : D — $\frac{5}{6}$ m/s downward**

*Justification :* With x^{2}+y^{2}=13^{2}, differentiation gives x\,x'+y\,y'=0. At x=5, y=\sqrt{13^{2}-5^{2}}=12, hence y'=-\dfrac{5\cdot2}{12}=- \frac{5}{6} m/s: downward at \frac{5}{6} m/s.

`question_id=00c5dd69-dc7f-4810-8d38-9c69d7b84fdd` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-12** (unité 4.5 · Related rates — cone volume · medium · calc `none`)

Énoncé : A conical pile of sand keeps a fixed height of 12 cm while its base radius r grows at 3 cm/s. How fast is the volume increasing when r=8 cm?

-     **A.** $576 \pi$ cm³/s
-     **B.** $64 \pi$ cm³/s
-     **C.** $193$
- **✓** **D.** $192 \pi$ cm³/s

**Réponse : D — $192 \pi$ cm³/s**

*Justification :* With V=\dfrac{1}{3}\pi r^{2}\cdot12, \dfrac{dV}{dt}=\dfrac{2}{3}\pi r\,12\dfrac{dr}{dt}. At r=8 and \dfrac{dr}{dt}=3, \dfrac{dV}{dt}=192 \pi cm³/s.

`question_id=b34b4ec9-41cd-4992-8023-27e5245f9b44` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-13** (unité 4.6 · Local linearization · medium · calc `none`)

Énoncé : Use the tangent line to f(x)=\sqrt{x} at x=16 to estimate \sqrt{15}. Give your answer as a decimal.

- **✓** **A.** $\frac{31}{8}$
-     **B.** $4.375$
-     **C.** $3.8730$
-     **D.** $4$

**Réponse : A — $\frac{31}{8}$**

*Justification :* f(16)=4 and f'(16)=\dfrac{1}{2\sqrt{16}}=\frac{1}{8}. So L(15)=4+\frac{1}{8}(-1)=\frac{31}{8}.

`question_id=5f303288-e5f4-41c6-8b1f-2060441ba7bf` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-14** (unité 4.7 · Euler's method from a table · hard · visuel `table` · calc `none`)

Énoncé : The differential equation \dfrac{dy}{dx}=x+y has initial condition y(1)=0. Using Euler's method with step size \Delta x=1, the table tracks two steps. What is the approximation for y(3)?

- **✓** **A.** $4$
-     **B.** $1$
-     **C.** $5$
-     **D.** $3$

**Réponse : A — $4$**

*Justification :* Step 1: y_1=0+1(1+0)=1 at x=2. Step 2: slope is 2+1=3, so y_2=1+1\cdot3=4.

`question_id=5f7ce898-4e11-4390-8f1e-0d650cfa3553` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-15** (unité 4.2 · Straight-line motion · medium · calc `none`)

Énoncé : A particle moves on a line with position s(t)=3t^{3}+2t^{2}+-1t metres at time t seconds. What is its acceleration at t=2 seconds?

-     **A.** $43$ m/s²
-     **B.** $30$ m/s²
-     **C.** $22$ m/s²
- **✓** **D.** $40$ m/s²

**Réponse : D — $40$ m/s²**

*Justification :* Velocity is v(t)=s'(t)=9t^{2}+4t+-1 and acceleration is a(t)=v'(t)=18t+4. At t=2, a(2)=40 m/s².

`question_id=ffe5a9c6-6036-43ee-80c7-e7e95ee783d7` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-16** (unité 5.3 · Analyzing f from the graph of f' · medium · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' is shown. How many local minima does f have?

-     **A.** $1$
-     **B.** $3$
- **✓** **C.** $2$
-     **D.** $0$

**Réponse : C — $2$**

*Justification :* f' changes from negative to positive at x=-4 and at x=2, giving two local minima of f.

`question_id=233814ff-7621-4547-89a5-a9e0bf194f22` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-17** (unité 5.4 · Concavity and inflection from f' · hard · visuel `function_graph` · calc `none`)

Énoncé : The graph of f' is shown. At which x-coordinate does the concavity of f change from up to down?

- **✓** **A.** $x=2$
-     **B.** The concavity of $f$ never changes
-     **C.** $x=5$
-     **D.** $x=-1$

**Réponse : A — $x=2$**

*Justification :* f'' is the slope of the graph of f'. It is positive before x=2 (so f is concave up) and negative between 2 and 5 (concave down). Thus concavity changes from up to down at x=2.

`question_id=c3f2a658-d0d2-43f1-8017-db0138ced134` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-18** (unité 5.2 · Extreme Value Theorem · hard · calc `graphing`)

Énoncé : Find the absolute maximum value of f(x)=x^{3}-6x^{2}+2 on the closed interval [0,3].

-     **A.** $1$
- **✓** **B.** $2$
-     **C.** $3$
-     **D.** $-25$

**Réponse : B — $2$**

*Justification :* f'(x)=3x^{2}-12x=x(3x-12), so the interior critical point is x=4 (when it lies in the interval). Evaluating f at the critical points and endpoints gives 0: 2, 3: -25; the largest is 2.

`question_id=c61bfa1c-efcf-43bc-8599-83f1c199d1d7` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-19** (unité 5.6 · Optimization · hard · calc `none`)

Énoncé : A rectangle has one vertex at the origin, its base along the x-axis, and its upper-right vertex on the line y=16-2x with x>0. What is the maximum possible area?

-     **A.** $24.0$
-     **B.** $33$
-     **C.** $64$
- **✓** **D.** $32$

**Réponse : D — $32$**

*Justification :* The area is A(x)=x(16-2x)=16x-2x^{2}. Setting A'(x)=16-4x=0 gives x=4, and since A''=-4<0 this maximizes area: A=32.

`question_id=4f58acc7-824f-4b04-8819-746021c51051` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`

**G12-TIEBREAKER-20** (unité 5.4 · Concavity from a table of derivatives · medium · visuel `table` · calc `none`)

Énoncé : The table gives the signs of f' and f'' on four intervals from x=2 to x=6. On which interval is f both increasing and concave up?

-     **A.** $(2,3)$
-     **B.** No such interval
- **✓** **C.** $(3,4)$
-     **D.** $(4,5)$

**Réponse : C — $(3,4)$**

*Justification :* We need f'>0 and f''>0 on the same interval; that occurs between x=3 and x=4.

`question_id=81d22bc5-00ca-49e6-82a7-cb8ad0a9abf9` · `quiz_id=0972c25a-3f47-40db-8b67-630ab09aa4d9` · `exam=M10G12TB-AP26`
