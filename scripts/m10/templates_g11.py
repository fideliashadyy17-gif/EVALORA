"""Original AP Calculus AB Unit 1-2 question templates for Grade 11."""
from __future__ import annotations

import math
import sympy as sp
from core import PhaseBuilder, graph_spec, num, table_spec, phase_calculator

x, h = sp.symbols("x h")


def _add(b: PhaseBuilder, unit: str, topic: str, prompt: str, correct: str,
         distractors: list[str], explanation: str, **kw):
    idx = len(b.questions) + 1
    raw_calc = kw.pop("calc", "none")
    calc = phase_calculator(b.stage, idx) if raw_calc == "auto" else raw_calc
    diff = kw.pop("difficulty", "medium")
    visual = kw.pop("visual", "none")
    spec = kw.pop("spec", None)
    check = kw.pop("check", {})
    t = kw.pop("time_seconds", 40 + 8 * idx // 5)
    return b.add(unit, topic, prompt, correct, distractors, explanation,
                 visual=visual, spec=spec, difficulty=diff, calc=calc,
                 time_seconds=t, check=check, **kw)


def limit_factor(b, a: int, c: int):
    """lim_{x->a} (x^2 - (a+c)x + a c)/(x-a) = a - c."""
    expr = (x**2 - (a + c) * x + a * c) / (x - a)
    val = sp.limit(expr, x, a)
    expected = a - c
    assert val == expected
    prompt = rf"Evaluate $\lim_{{x\to {a}}}\dfrac{{x^{2}-{a+c}x+{a*c}}}{{x-{a}}}$."
    ans = f"${expected}$"
    dis = [f"${c - a}$", f"${a + c}$", f"${-(a + c)}$"]
    exp = (rf"Factor the numerator: $x^{2}-{a+c}x+{a*c}=(x-{a})(x-{c})$. "
           rf"For $x\ne {a}$ the quotient equals $x-{c}$, so the limit is ${a}-{c}={expected}$.")
    _add(b, "1.1", "Limits by algebraic simplification", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=35,
         check={"method": "sympy_limit", "expr": str(expr), "var": "x", "at": a, "expected": expected})


def limit_conjugate(b, c: int, k: int = 1):
    """lim_{x->0} (sqrt(k x + c^2) - c)/(x) = k/(2c)."""
    expr = (sp.sqrt(k * x + c**2) - c) / x
    val = sp.limit(expr, x, 0)
    expected = sp.Rational(k, 2 * c)
    assert sp.simplify(val - expected) == 0
    prompt = rf"Find $\lim_{{x\to 0}}\dfrac{{\sqrt{{{k}x+{c**2}}}-{c}}}{{x}}$."
    ans = f"${sp.latex(expected)}$"
    dis = [f"${sp.latex(k / c)}$", f"${sp.latex(2 * c / k)}$", "$0$"]
    exp = (rf"Multiply by the conjugate $\sqrt{{{k}x+{c**2}}}+{c}$: the numerator becomes "
           rf"${k}x$ and the denominator is $x\bigl(\sqrt{{{k}x+{c**2}}}+{c}\bigr)$. "
           rf"Cancel $x$ and substitute $x=0$ to get $\dfrac{{{k}}}{{{c}+{c}}}={sp.latex(expected)}$.")
    _add(b, "1.1", "Limits with radicals", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=45,
         check={"method": "sympy_limit", "expr": str(expr), "var": "x", "at": 0, "expected": str(expected)})


def limit_trig_special(b, k: int, m: int):
    """lim_{x->0} sin(kx)/(m x) = k/m."""
    expr = sp.sin(k * x) / (m * x)
    val = sp.limit(expr, x, 0)
    expected = sp.Rational(k, m)
    assert sp.simplify(val - expected) == 0
    prompt = rf"What is $\lim_{{x\to 0}}\dfrac{{\sin({k}x)}}{{{m}x}}$?"
    ans = f"${sp.latex(expected)}$"
    dis = [f"${sp.latex(m / k)}$", f"${sp.latex(k * m)}$", "$0$"]
    exp = (rf"Rewrite as $\dfrac{{{k}}}{{{m}}}\cdot\dfrac{{\sin({k}x)}}{{{k}x}}$. "
           rf"Since $\lim_{{u\to 0}}\dfrac{{\sin u}}{{u}}=1$, the limit is ${sp.latex(expected)}$.")
    _add(b, "1.2", "Limit of sin(u)/u", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=40,
         check={"method": "sympy_limit", "expr": str(expr), "var": "x", "at": 0, "expected": str(expected)})


def limit_infinity_ratio(b, a: int, d: int, c1: int):
    """lim_{x->inf} (a x^2 + c1 x)/(d x^2 - 1) = a/d."""
    expr = (a * x**2 + c1 * x) / (d * x**2 - 1)
    val = sp.limit(expr, x, sp.oo)
    expected = sp.Rational(a, d)
    assert sp.simplify(val - expected) == 0
    prompt = rf"Evaluate $\lim_{{x\to\infty}}\dfrac{{{a}x^{2}+{c1}x}}{{{d}x^{2}-1}}$."
    ans = f"${sp.latex(expected)}$"
    dis = [f"${sp.latex(d / a)}$", f"${sp.latex(a / d + c1)}$", r"$\infty$"]
    exp = (rf"Divide numerator and denominator by $x^{2}$: the ratio tends to "
           rf"$\dfrac{{{a}}}{{{d}}}$ because $({c1}x)/x^{2}\to 0$ and $1/x^{2}\to 0$.")
    _add(b, "1.2", "Limits at infinity", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=45,
         check={"method": "sympy_limit", "expr": str(expr), "var": "x", "at": "oo", "expected": str(expected)})


def squeeze_limit(b, k: int, p: int):
    """lim_{x->0} x^p sin(k/x) = 0 for p>=1."""
    expr = x**p * sp.sin(k / x)
    val = sp.limit(expr, x, 0)
    assert val == 0
    prompt = rf"Determine $\lim_{{x\to 0}} x^{{{p}}}\sin\!\left(\dfrac{{{k}}}{{x}}\right)$."
    ans = "$0$"
    dis = [f"${k}$", f"${-k}$", "Does not exist"]
    exp = (rf"The sine factor is bounded by $-1\le\sin({k}/x)\le 1$, so "
           rf"$-|x^{{{p}}}|\le x^{{{p}}}\sin({k}/x)\le |x^{{{p}}}|$. "
           rf"Both bounds tend to $0$, hence the squeeze theorem gives $0$.")
    _add(b, "1.2", "Squeeze theorem", prompt, ans, dis, exp,
         difficulty="hard", calc="auto",
         check={"method": "sympy_limit", "expr": str(expr), "var": "x", "at": 0, "expected": 0})


def continuity_k(b, a: int, m: int, c: int):
    """f(x)=m x + c for x<a, x^2 + c for x>=a; continuous => k such that m a + c = a^2 + c -> m=a.
    Instead: f(x)=k x + c for x<a, x^2 + c for x>=a => k = a."""
    expr = sp.Eq(sp.Symbol("k") * a + c, a**2 + c)
    k = sp.solve(expr, sp.Symbol("k"))[0]
    assert k == a
    prompt = (rf"Let $f(x)=\begin{{cases}}kx+{c},&x<{a}\\x^{{2}}+{c},&x\ge {a}\end{{cases}}$. "
              rf"For what value of $k$ is $f$ continuous at $x={a}$?")
    ans = f"${k}$"
    dis = [f"${a - 1}$", f"${a + 1}$", f"${a**2 + c}$"]
    exp = (rf"Continuity requires $\lim_{{x\to {a}^{{-}}}}f(x)=f({a})$: "
           rf"${k}({a})+{c}={a}^{{2}}+{c}$, hence ${k}={a}$.")
    _add(b, "1.3", "Continuity at a point", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=45,
         check={"method": "linear_equation", "equation": f"k*({a})+{c}=({a})**2+{c}", "expected": k})


def ivt_context(b, start_temp: int, end_temp: int, target: int, place: str):
    assert min(start_temp, end_temp) < target < max(start_temp, end_temp)
    prompt = (rf"At 6 a.m. the temperature at {place} is ${start_temp}^\circ$C and at noon it is "
              rf"${end_temp}^\circ$C. The temperature is a continuous function of time. "
              rf"Which statement is guaranteed by the Intermediate Value Theorem?")
    ans = (rf"There is a time between 6 a.m. and noon when the temperature is exactly "
           rf"${target}^\circ$C.")
    dis = [
        rf"The temperature is strictly increasing throughout the morning.",
        rf"The temperature reaches ${target}^\circ$C at exactly one time.",
        rf"The temperature at 9 a.m. equals the average of ${start_temp}^\circ$C and ${end_temp}^\circ$C.",
    ]
    exp = (rf"Since ${target}$ lies between ${start_temp}$ and ${end_temp}$ and temperature is "
           rf"continuous, the IVT guarantees at least one time $c$ with $T(c)={target}$. "
           rf"It does not guarantee monotonicity, uniqueness, or the value at a specific hour.")
    _add(b, "1.3", "Intermediate Value Theorem", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=40,
         check={"method": "ivt", "low": min(start_temp, end_temp), "target": target, "high": max(start_temp, end_temp)})


def jump_graph(b, a: int, left_add: int, right_add: int, ask: str = "left"):
    """f(x)=x+left_add for x<a, f(x)=x+right_add for x>=a. Jump of right_left - left_add."""
    left_c = a + left_add
    right_c = a + right_add
    assert left_c != right_c
    y_lo = min(left_c, right_c) - 3
    y_hi = max(left_c, right_c) + 3
    x_lo, x_hi = a - 4, a + 4
    spec = graph_spec(
        x_lo, x_hi, y_lo, y_hi,
        curves=[
            {"expression": f"x+{left_add}", "from": x_lo, "to": a},
            {"expression": f"x+{right_add}", "from": a, "to": x_hi},
        ],
        points=[
            {"x": a, "y": left_c, "open": True},
            {"x": a, "y": right_c, "open": False},
        ],
        xticks=[float(v) for v in range(x_lo, x_hi + 1)],
        yticks=[float(v) for v in range(math.ceil(y_lo), math.floor(y_hi) + 1)],
        title="Graph of f",
    )
    if ask == "left":
        expected = left_c
        prompt = rf"The graph of $f$ is shown. Find $\lim_{{x\to {a}^{{-}}}}f(x)$."
        exp = rf"Approaching $x={a}$ from the left follows the line $y=x+{left_add}$, giving ${left_c}$."
        dis = [f"${right_c}$", f"${left_c + 1}$", "Does not exist"]
    elif ask == "right":
        expected = right_c
        prompt = rf"The graph of $f$ is shown. Find $f({a})$."
        exp = rf"The solid point at $x={a}$ lies at height ${right_c}$, so $f({a})={right_c}$."
        dis = [f"${left_c}$", f"${right_c - 1}$", "Undefined"]
    else:
        prompt = rf"The graph of $f$ is shown. What is $\lim_{{x\to {a}}}f(x)$?"
        ans = "Does not exist"
        exp = (rf"The left-hand limit is ${left_c}$ while the right-hand limit is ${right_c}$; "
               rf"because they differ, the two-sided limit does not exist.")
        dis = [f"${left_c}$", f"${right_c}$", f"${left_c + right_c}$"]
        _add(b, "1.1", "One-sided limits from a graph", prompt, ans, dis, exp,
             visual="function_graph", spec=spec, difficulty="medium", calc="auto",
             check={"method": "piecewise_limit", "left": left_c, "right": right_c, "two_sided": False})
        return
    _add(b, "1.1", "One-sided limits from a graph", prompt, f"${expected}$", dis, exp,
         visual="function_graph", spec=spec, difficulty="medium", calc="auto",
         check={"method": "piecewise_limit", "left": left_c, "right": right_c, "two_sided": left_c == right_c, "expected": expected})


def hole_graph(b, a: int, filled_y: int, shift: int = 0):
    """Graph of (x^2-a^2)/(x-a) = x+a with hole (a,2a) and filled dot (a,filled_y).
    Ask lim_{x->a} (f(x)+shift) = 2a+shift."""
    hole_y = 2 * a
    assert filled_y != hole_y
    expected = hole_y + shift
    x_lo, x_hi = a - 4, a + 4
    y_lo = min(-4, hole_y - 4, filled_y - 2)
    y_hi = max(6, hole_y + 4, filled_y + 2)
    spec = graph_spec(
        x_lo, x_hi, y_lo, y_hi,
        curves=[{"expression": f"x+{a}", "from": x_lo, "to": x_hi}],
        points=[
            {"x": a, "y": hole_y, "open": True},
            {"x": a, "y": filled_y, "open": False},
        ],
        xticks=[float(v) for v in range(math.ceil(x_lo), math.floor(x_hi) + 1)],
        yticks=[float(v) for v in range(math.ceil(y_lo), math.floor(y_hi) + 1)],
        title="Graph of f",
    )
    prompt = rf"The graph shows $f(x)=\dfrac{{x^{{2}}-{a**2}}}{{x-{a}}}$ for $x\ne {a}$, with $f({a})={filled_y}$. Find $\lim_{{x\to {a}}}\bigl(f(x)+{shift}\bigr)$."
    dis = [f"${filled_y + shift}$", f"${hole_y - shift}$", "Does not exist"]
    exp = (rf"For $x\ne {a}$, $f(x)=x+{a}$, so as $x\to {a}$, $f(x)\to {hole_y}$ (the open circle). "
           rf"The value $f({a})={filled_y}$ does not affect the limit, hence the requested limit is "
           rf"${hole_y}+{shift}={expected}$.")
    _add(b, "1.1", "Removable discontinuity and limits", prompt, f"${expected}$", dis, exp,
         visual="function_graph", spec=spec, difficulty="medium", calc="auto",
         check={"method": "hole_graph", "hole_y": hole_y, "shift": shift, "expected": expected})


def asymptote_graph(b, a: int, c: int, side: str = "right"):
    """f(x)=c/(x-a)+1; ask one-sided limit."""
    d = 1
    x_lo, x_hi = a - 4, a + 4
    y_lo, y_hi = -6, 8
    spec = graph_spec(
        x_lo, x_hi, y_lo, y_hi,
        curves=[
            {"expression": f"{c}/(x-{a})+{d}", "from": x_lo, "to": a - 0.05},
            {"expression": f"{c}/(x-{a})+{d}", "from": a + 0.05, "to": x_hi},
        ],
        asymptotes=[{"axis": "x", "at": float(a), "label": f"x={a}"}, {"axis": "y", "at": float(d)}],
        xticks=[float(v) for v in range(x_lo, x_hi + 1)],
        yticks=[float(v) for v in range(y_lo, y_hi + 1)],
        title="Graph of f",
    )
    expected = "∞" if (c > 0 and side == "right") or (c < 0 and side == "left") else "-∞"
    latex_ans = r"$\infty$" if expected == "∞" else r"$-\infty$"
    sup = "+" if side == "right" else "-"
    prompt = rf"The graph of $f(x)=\dfrac{{{c}}}{{x-{a}}}+{d}$ is shown. Find $\lim_{{x\to {a}^{{{sup}}}}}f(x)$."
    dis = [r"$\infty$" if latex_ans != r"$\infty$" else r"$-\infty$", f"${d}$", "Does not exist"]
    exp = (rf"As $x\to {a}^{{{sup}}}$, the denominator $x-{a}$ approaches $0$ "
           rf"from the {'positive' if (side == 'right') else 'negative'} side while the numerator is "
           rf"${c}$, so the fraction grows without bound in the {'positive' if expected == '∞' else 'negative'} direction: {latex_ans}.")
    _add(b, "1.2", "Infinite limits and vertical asymptotes", prompt, latex_ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="medium", calc="auto",
         check={"method": "sympy_limit", "expr": f"{c}/(x-{a})+{d}", "var": "x",
                "at": f"{a}{sup}", "expected": expected})


def limit_table(b, a: int, delta_scale: int = 1):
    """Table of x and f(x) = (x^2 - a^2)/(x-a) = x+a for x near a; ask lim (f(x)-1)."""
    offsets = [-0.1 * delta_scale, -0.01 * delta_scale, 0.0, 0.01 * delta_scale, 0.1 * delta_scale]
    xs = [a + o for o in offsets]
    vals = [num(2 * a + o) if o != 0 else "undefined" for o in offsets]
    spec = table_spec("Values of f", ["x", "f(x)"], [[num(t), v] for t, v in zip(xs, vals)])
    expected = 2 * a - 1
    prompt = (rf"Selected values of a function $f$ are given in the table. "
              rf"Based on the table, what is $\lim_{{x\to {a}}}\bigl(f(x)-1\bigr)$?")
    dis = [f"${2 * a}$", f"${2 * a + 1}$", "Does not exist"]
    exp = (rf"From both sides of $x={a}$, the values of $f(x)$ approach ${2 * a}$ even though "
           rf"$f({a})$ is undefined. Subtracting $1$ gives ${2 * a}-1={expected}$.")
    _add(b, "1.1", "Estimating limits from a table", prompt, f"${expected}$", dis, exp,
         visual="table", spec=spec, difficulty="easy", calc="none", time_seconds=40,
         check={"method": "table_limit", "left": num(2 * a - 0.01 * delta_scale),
                "right": num(2 * a + 0.01 * delta_scale), "shift": -1, "expected": expected})


def derivative_definition(b, p: int, q: int, a: int):
    """lim_{h->0} ((a+h)^2 + p(a+h)+q - (a^2+p a+q))/h = 2a+p."""
    fx = lambda t: t**2 + p * t + q
    expr = (fx(a + h) - fx(a)) / h
    expected = sp.limit(expr, h, 0)
    assert expected == 2 * a + p
    prompt = (rf"Let $f(x)=x^{{2}}+{p}x+{q}$. Which value is "
              rf"$\lim_{{h\to 0}}\dfrac{{f({a}+h)-f({a})}}{{h}}$?")
    dis = [f"${2 * a - p}$", f"${a + p}$", f"${fx(a)}$"]
    exp = (rf"The limit is the definition of $f'({a})$. Since $f'(x)=2x+{p}$, "
           rf"$f'({a})=2({a})+{p}={expected}$.")
    _add(b, "2.1", "Definition of the derivative", prompt, f"${expected}$", dis, exp,
         difficulty="easy", calc="none", time_seconds=40,
         check={"method": "sympy_limit", "expr": str(expr), "var": "h", "at": 0, "expected": expected})


def power_rule_eval(b, a: int, n: int, c: int):
    """f(x)=a x^n - c x; find f'(c) (careful naming)."""
    f = a * x**n - c * x
    d = sp.diff(f, x)
    val = int(d.subs(x, c))
    prompt = rf"Let $f(x)={a}x^{{{n}}}-{c}x$. Find $f'({c})$."
    ans = f"${val}$"
    dis = [f"${int(f.subs(x, c))}$", f"${int(d.subs(x, c)) + a}$", f"${int(d.subs(x, c)) - c}$"]
    exp = (rf"By the power rule $f'(x)={a*n}x^{{{n-1}}}-{c}$, so "
           rf"$f'({c})={a*n}({c})^{{{n-1}}}-{c}={val}$.")
    _add(b, "2.4", "Basic derivative rules", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=35,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": c, "expected": val})


def product_rule(b, a: int, bb: int, c: int, d: int, e: int):
    """f(x)=(a x + bb)(c x^2 + d), find f'(e)."""
    f = (a * x + bb) * (c * x**2 + d)
    df = sp.diff(f, x)
    val = int(df.subs(x, e))
    wrong = a * (2 * c * e)
    prompt = rf"If $f(x)=({a}x+{bb})({c}x^{{2}}+{d})$, what is $f'({e})$?"
    ans = f"${val}$"
    dis = [f"${wrong}$", f"${val - a * d}$", f"${val + 2 * bb * c * e}$"]
    exp = (rf"Using the product rule, $f'(x)={a}({c}x^{{2}}+{d})+({a}x+{bb})(2\cdot{c}x)$. "
           rf"Substituting $x={e}$ gives ${val}$.")
    _add(b, "2.6", "Product rule", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=50,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": e, "expected": val})


def quotient_rule(b, a: int, bb: int, c: int, d: int, e: int):
    """f(x)=(a x+bb)/(c x+d); f'(e) = (a d - bb c)/(c e+d)^2."""
    f = (a * x + bb) / (c * x + d)
    df = sp.diff(f, x)
    val = sp.simplify(df.subs(x, e))
    nume = a * d - bb * c
    den = (c * e + d) ** 2
    assert val == sp.Rational(nume, den)
    prompt = rf"Let $f(x)=\dfrac{{{a}x+{bb}}}{{{c}x+{d}}}$. Find $f'({e})$."
    ans = f"${sp.latex(val)}$"
    dis = [f"${sp.latex(-val)}$", f"${sp.latex(sp.Rational(nume, c * e + d))}$", f"${sp.latex(sp.Rational(-nume, den))}$"]
    exp = (rf"The quotient rule gives $f'(x)=\dfrac{{{a}({c}x+{d})-{c}({a}x+{bb})}}{{({c}x+{d})^{{2}}}}"
           rf"=\dfrac{{{nume}}}{{({c}x+{d})^{{2}}}}$. At $x={e}$ this is ${sp.latex(val)}$.")
    _add(b, "2.7", "Quotient rule", prompt, ans, dis, exp,
         difficulty="hard", calc="none", time_seconds=55,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": e, "expected": str(val)})


def trig_deriv(b, a: int, k: int, m: int):
    """f(x)=a sin(k x) + m cos(x); find f'(0) = a k."""
    f = a * sp.sin(k * x) + m * sp.cos(x)
    df = sp.diff(f, x)
    val = int(df.subs(x, 0))
    assert val == a * k
    prompt = rf"For $f(x)={a}\sin({k}x)+{m}\cos x$, what is $f'(0)$?"
    ans = f"${val}$"
    dis = [f"${-val}$", f"${m}$", f"${a + m}$"]
    exp = (rf"$f'(x)={a*k}\cos({k}x)-{m}\sin x$, so $f'(0)={a*k}(1)-{m}(0)={val}$.")
    _add(b, "2.8", "Derivatives of sine and cosine", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=40,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": 0, "expected": val})


def higher_deriv(b, a: int, n: int, point: int):
    """f(x)=a x^n; find f''(point) = a n(n-1) point^(n-2)."""
    f = a * x**n
    d2 = sp.diff(f, x, 2)
    val = int(d2.subs(x, point))
    prompt = rf"Let $f(x)={a}x^{{{n}}}$. Evaluate $f''({point})$."
    ans = f"${val}$"
    dis = [f"${int(sp.diff(f, x).subs(x, point))}$", f"${val // 2 if val % 2 == 0 else val + a}$", f"${int(f.subs(x, point))}$"]
    exp = (rf"$f'(x)={a*n}x^{{{n-1}}}$ and $f''(x)={a*n*(n-1)}x^{{{n-2}}}$, "
           rf"so $f''({point})={val}$.")
    _add(b, "2.4", "Higher-order derivatives", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=40,
         check={"method": "sympy_deriv2", "expr": str(f), "var": "x", "at": point, "expected": val})


def tangent_slope_parabola_graph(b, A: int, h0: int, k0: int, a: int):
    """Graph of f(x)=A(x-h0)^2+k0; ask slope at x=a => 2A(a-h0)."""
    f = A * (x - h0) ** 2 + k0
    slope = int(sp.diff(f, x).subs(x, a))
    x_lo, x_hi = h0 - 4, h0 + 4
    y_lo, y_hi = k0 - 2, k0 + A * 16 + 3
    spec = graph_spec(
        x_lo, x_hi, y_lo, y_hi,
        curves=[{"expression": f"{A}*(x-{h0})^2+{k0}", "from": x_lo, "to": x_hi}],
        points=[{"x": a, "y": int(f.subs(x, a)), "open": False}],
        xticks=[float(v) for v in range(math.ceil(x_lo), math.floor(x_hi) + 1)],
        yticks=[float(v) for v in range(math.ceil(y_lo), math.floor(y_hi) + 1, 2)],
        title="Graph of f",
    )
    prompt = (rf"The graph of a quadratic function $f$ with vertex $({h0},{k0})$ is shown. "
              rf"What is the slope of the tangent line to $f$ at $x={a}$?")
    ans = f"${slope}$"
    dis = [f"${-slope}$", f"${slope + 2 * A}$", f"${int(f.subs(x, a))}$"]
    exp = (rf"The parabola has vertex $({h0},{k0})$, so $f(x)={A}(x-{h0})^{{2}}+{k0}$ and "
           rf"$f'(x)={2*A}(x-{h0})$. At $x={a}$, the tangent slope is ${2*A}({a}-{h0})={slope}$.")
    _add(b, "2.2", "Slope of a tangent line from a graph", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="hard", calc="auto",
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": a, "expected": slope})


def piecewise_derivative_graph(b, slope1: int, slope2: int, a: int, ask_corner: bool = False):
    """Piecewise linear f with corner at x=a; slopes on each side."""
    y0 = 0
    left_y = y0 + slope1 * (a - (a - 3))
    right_y = y0 + slope2 * ((a + 3) - a)
    spec = graph_spec(
        a - 3, a + 3, -8, 10,
        curves=[
            {"points": [[a - 3, y0 - slope1 * 3], [a, y0]]},
            {"points": [[a, y0], [a + 3, y0 + slope2 * 3]]},
        ],
        points=[{"x": a, "y": y0, "open": False}],
        xticks=[float(v) for v in range(a - 3, a + 4)],
        yticks=[float(v) for v in range(-8, 11, 2)],
        title="Graph of f",
    )
    if ask_corner:
        prompt = rf"The graph of a piecewise-linear function $f$ is shown. What is $f'({a})$?"
        ans = "Does not exist"
        dis = [f"${slope1}$", f"${slope2}$", f"${(slope1 + slope2) / 2:g}$"]
        exp = (rf"At $x={a}$ the graph has a corner: the slope from the left is ${slope1}$ and "
               rf"the slope from the right is ${slope2}$. Since these differ, $f'({a})$ does not exist.")
        check = {"method": "corner", "left": slope1, "right": slope2}
    else:
        prompt = rf"The graph of a piecewise-linear function $f$ is shown. Find $f'({a + 1})$."
        ans = f"${slope2}$"
        dis = [f"${slope1}$", f"${-slope2}$", f"${slope1 + slope2}$"]
        exp = (rf"On the interval containing $x={a+1}$ the graph is a straight line with slope "
               rf"$\dfrac{{\Delta y}}{{\Delta x}}={slope2}$, which is $f'({a+1})$.")
        check = {"method": "piecewise_slope", "slope": slope2}
    _add(b, "2.2", "Derivative from a piecewise-linear graph", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="medium", calc="auto", check=check)


def differentiability_graph(b, kind: str, a: int):
    """Graph with a corner, jump or hole at a; ask where f is continuous but NOT differentiable."""
    x_lo, x_hi = a - 3, a + 3
    specs = {
        "corner": dict(
            curves=[{"points": [[x_lo, -1], [a, 2], [x_hi, -1]]}],
            points=[{"x": a, "y": 2, "open": False}],
        ),
        "jump": dict(
            curves=[{"expression": "x+1", "from": x_lo, "to": a},
                    {"expression": "x-1", "from": a, "to": x_hi}],
            points=[{"x": a, "y": a + 1, "open": True}, {"x": a, "y": a - 1, "open": False}],
        ),
        "hole": dict(
            curves=[{"expression": "x", "from": x_lo, "to": x_hi}],
            points=[{"x": a, "y": a, "open": True}, {"x": a, "y": a + 2, "open": False}],
        ),
    }
    s = specs[kind]
    spec = graph_spec(x_lo, x_hi, -5, 7, title="Graph of f",
                      xticks=[float(v) for v in range(math.ceil(x_lo), math.floor(x_hi) + 1)],
                      yticks=[float(v) for v in range(-4, 8, 2)], **s)
    prompt = rf"The graph of $f$ is shown. At $x={a}$, which statement is true?"
    if kind == "corner":
        ans = "$f$ is continuous at $x=" + str(a) + "$ but is not differentiable there."
        dis = ["$f$ is differentiable at $x=" + str(a) + "$ and $f'(" + str(a) + ")>0$.",
               "$f$ has a removable discontinuity at $x=" + str(a) + "$.",
               "$f$ has a vertical asymptote at $x=" + str(a) + "$."]
        exp = (rf"The two line segments meet at $x={a}$ with no gap, so $f$ is continuous, "
               rf"but their slopes are opposite, giving a corner: $f'({a})$ does not exist.")
    elif kind == "jump":
        ans = "$f$ is not continuous at $x=" + str(a) + "$, so it is not differentiable there."
        dis = ["$f$ is continuous and differentiable at $x=" + str(a) + "$.",
               "$f$ is continuous at $x=" + str(a) + "$ but has a corner there.",
               "$f'(" + str(a) + ")=1$."]
        exp = (rf"The left and right limits differ at $x={a}$, so $f$ has a jump discontinuity. "
               rf"Differentiability requires continuity, hence $f'({a})$ does not exist.")
    else:
        ans = "$f$ is not continuous at $x=" + str(a) + "$, so it is not differentiable there."
        dis = ["$f$ is differentiable at $x=" + str(a) + "$ with $f'(" + str(a) + ")=1$.",
               "$f$ is continuous at $x=" + str(a) + "$ but has a corner there.",
               r"$\lim_{x\to " + str(a) + r"} f(x)=f(" + str(a) + ")$."]
        exp = (rf"Although $\lim_{{x\to {a}}}f(x)$ exists (the open circle), $f({a})$ is a different "
               rf"filled value, so $f$ is not continuous and therefore not differentiable at ${a}$.")
    _add(b, "2.3", "Differentiability and continuity", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="medium", calc="auto",
         check={"method": "differentiability", "kind": kind})


def normal_line(b, a: int, n: int, c: int = 0):
    """f(x)=x^n + c x; tangent slope at a is m; normal slope -1/m."""
    f = x**n + c * x
    m = int(sp.diff(f, x).subs(x, a))
    assert m != 0
    expected = sp.Rational(-1, m)
    prompt = rf"The tangent to $y={f}$ at $x={a}$ has slope $m$. What is the slope of the line normal (perpendicular) to the curve at that point?"
    ans = f"${sp.latex(expected)}$"
    dis = [f"${m}$", f"${sp.latex(-m)}$", f"${sp.latex(-sp.Rational(1, 2 * m)) if m != 1 else '-1'}$"]
    exp = (rf"$f'(x)={n}x^{{{n-1}}}+{c}$, so $m=f'({a})={m}$. Perpendicular slopes multiply to $-1$, "
           rf"hence the normal slope is $-\dfrac{{1}}{{{m}}}={sp.latex(expected)}$.")
    _add(b, "2.2", "Normal line slope", prompt, ans, dis, exp,
         difficulty="hard", calc="none", time_seconds=50,
         check={"method": "normal_slope", "expr": str(f), "var": "x", "at": a, "expected": str(expected)})


def motion_velocity(b, a: int, bb: int, c: int, T: int):
    """s(t)=a t^2 + bb t + c; velocity at T = 2aT+bb; average speed confusion."""
    t = sp.symbols("t")
    s = a * t**2 + bb * t + c
    v = sp.diff(s, t)
    val = int(v.subs(t, T))
    prompt = (rf"A cart moves along a straight track so that its position after $t$ seconds is "
              rf"$s(t)={a}t^{{2}}+{bb}t+{c}$ metres. What is its instantaneous velocity at $t={T}$ seconds?")
    ans = f"${val}$ m/s"
    dis = [f"${int(s.subs(t, T))}$ m/s", f"${int(2 * a)}$ m/s",
           f"${int((s.subs(t, T) - s.subs(t, 0)) / T)}$ m/s"]
    exp = (rf"Velocity is $s'(t)={2*a}t+{bb}$. At $t={T}$, $s'({T})={val}$ metres per second.")
    _add(b, "2.1", "Instantaneous rate of change in context", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=40,
         check={"method": "sympy_deriv", "expr": str(s), "var": "t", "at": T, "expected": val})


def derivative_notation_meaning(b, a: int, val: int, fval: int):
    assert val < 0
    prompt = (rf"For a function $f$, $f({a})={fval}$ and $f'({a})={val}$. "
              rf"Which statement is the correct interpretation of $f'({a})={val}$?")
    ans = (rf"At $x={a}$, $f$ is decreasing at an instantaneous rate of ${-val}$ units of $f$ "
           rf"per unit increase in $x$.")
    dis = [
        rf"As $x$ increases by $1$ from $x={a}$, $f(x)$ decreases by exactly ${-val}$ units.",
        rf"The value of $f(x)$ is ${val}$ when $x={a}$.",
        rf"$f$ is decreasing at a rate of ${val}$ units per unit increase in $x$ for all $x$.",
    ]
    exp = (rf"$f'({a})$ is the instantaneous rate of change at the single point $x={a}$; its "
           rf"negative sign means $f$ is decreasing there. It does not imply a constant rate or an "
           rf"exact change over a finite interval.")
    _add(b, "2.1", "Interpreting derivative notation", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=35,
         check={"method": "concept", "sign": "negative"})


def secant_table(b, a: int, step: int):
    """f(x)=x^2 + 2x; average rate of change on [a, a+step] = 2a+step+2."""
    f = lambda v: v**2 + 2 * v
    xs = [a - step, a, a + step, a + 2 * step]
    ys = [f(v) for v in xs]
    spec = table_spec("Values of f", ["x", "f(x)"], [[str(v), str(y)] for v, y in zip(xs, ys)])
    avg = sp.Rational(f(a + step) - f(a), step)
    assert avg == 2 * a + step + 2
    prompt = (rf"The table gives values of a differentiable function $f$. "
              rf"Find the average rate of change of $f$ on $[{a},{a+step}]$.")
    ans = f"${avg}$"
    dis = [f"${2 * a + 2}$", f"${2 * a - step + 2}$", f"${f(a + step) - f(a)}$"]
    exp = (rf"Average rate of change is $\dfrac{{f({a+step})-f({a})}}{{{a+step}-{a}}}="
           rf"\dfrac{{{f(a + step)}-{f(a)}}}{{{step}}}={avg}$.")
    _add(b, "2.1", "Average rate of change from a table", prompt, ans, dis, exp,
         visual="table", spec=spec, difficulty="medium", calc="none", time_seconds=45,
         check={"method": "table_secant", "y1": f(a), "y2": f(a + step), "dx": step, "expected": avg})


def tangent_line_value(b, a: int, n: int, h: int):
    """Use tangent line of f(x)=x^n at x=a to estimate f(a+h)."""
    f = x**n
    f0 = int(f.subs(x, a))
    slope = int(sp.diff(f, x).subs(x, a))
    approx = f0 + slope * h
    prompt = (rf"The tangent line to $y=x^{{{n}}}$ at $x={a}$ is used to estimate the value of "
              rf"${(a+h)}^{{{n}}}$. What estimate does it give?")
    ans = f"${approx}$"
    dis = [f"${int(f.subs(x, a + h))}$", f"${f0 + h}$", f"${slope * h}$"]
    exp = (rf"At $x={a}$, $f({a})={f0}$ and $f'({a})={slope}$. The linearization is "
           rf"$L(x)={f0}+{slope}(x-{a})$, so $L({a+h})={approx}$.")
    _add(b, "2.2", "Tangent-line estimate", prompt, ans, dis, exp,
         difficulty="medium", calc="auto", time_seconds=50,
         check={"method": "linearization", "expr": str(f), "var": "x", "at": a, "dx": h, "expected": approx})


def derivative_graph_slope_field(b, a: int, A: int):
    """Graph of f(x)=A x^3 - 3A x; ask f'(0) or f'(a)."""
    f = A * x**3 - 3 * A * x
    d = sp.diff(f, x)
    val = int(d.subs(x, a))
    x_lo, x_hi = -3, 3
    y_lo, y_hi = -12, 12
    spec = graph_spec(
        x_lo, x_hi, y_lo, y_hi,
        curves=[{"expression": str(f), "from": x_lo, "to": x_hi}],
        xticks=[float(v) for v in range(x_lo, x_hi + 1)],
        yticks=[float(v) for v in range(y_lo, y_hi + 1, 2)],
        title="Graph of f",
    )
    local_max = 2 * A
    prompt = (rf"A function $f$ whose graph has local extrema at $x=-1$ and $x=1$ is shown. "
              rf"Find $f'({a})$.")
    ans = f"${val}$"
    dis = [f"${-val}$", f"${int(f.subs(x, a))}$", f"${val + 3 * A}$"]
    exp = (rf"From the graph, the local extremum at $x=-1$ has $y={local_max}$, so the curve is "
           rf"$f(x)={A}x^{{3}}-{3*A}x$. Hence $f'(x)={3*A}x^{{2}}-{3*A}$ and $f'({a})={val}$.")
    _add(b, "2.2", "Estimating a derivative from a curve", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="hard", calc="auto",
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": a, "expected": val})


# Ordered by difficulty tier for each phase.
G11_EASY = [limit_factor, limit_table, ivt_context, derivative_definition, power_rule_eval,
            motion_velocity, derivative_notation_meaning]
G11_MED = [limit_conjugate, limit_trig_special, limit_infinity_ratio, continuity_k,
           jump_graph, hole_graph, limit_table, product_rule, trig_deriv, higher_deriv,
           piecewise_derivative_graph, differentiability_graph, secant_table, tangent_line_value]
G11_HARD = [squeeze_limit, asymptote_graph, quotient_rule, tangent_slope_parabola_graph,
            normal_line, derivative_graph_slope_field]
