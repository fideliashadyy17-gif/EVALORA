"""Original AP Calculus AB Unit 1-5 question templates for Grade 12."""
from __future__ import annotations

import math
import sympy as sp
from core import PhaseBuilder, graph_spec, num, table_spec, phase_calculator

x, h, y = sp.symbols("x h y")
t = sp.symbols("t")


def _add(b: PhaseBuilder, unit: str, topic: str, prompt: str, correct: str,
         distractors: list[str], explanation: str, **kw):
    idx = len(b.questions) + 1
    raw_calc = kw.pop("calc", "none")
    calc = phase_calculator(b.stage, idx) if raw_calc == "auto" else raw_calc
    diff = kw.pop("difficulty", "medium")
    visual = kw.pop("visual", "none")
    spec = kw.pop("spec", None)
    check = kw.pop("check", {})
    tsec = kw.pop("time_seconds", 40 + 2 * idx)
    return b.add(unit, topic, prompt, correct, distractors, explanation,
                 visual=visual, spec=spec, difficulty=diff, calc=calc,
                 time_seconds=tsec, check=check, **kw)


# --------------------------- Units 1 & 2 (review / deeper) ---------------------------

def g12_limit_trig(b, k: int, m: int):
    expr = (1 - sp.cos(k * x)) / (m * x**2)
    val = sp.limit(expr, x, 0)
    expected = sp.Rational(k**2, 2 * m)
    assert sp.simplify(val - expected) == 0
    prompt = rf"Evaluate $\lim_{{x\to 0}}\dfrac{{1-\cos({k}x)}}{{{m}x^{{2}}}}$."
    dis = [f"${sp.latex(sp.Rational(k, 2 * m))}$", f"${sp.latex(sp.Rational(k**2, m))}$", "$0$"]
    exp = (rf"Using $1-\cos u\sim u^{{2}}/2$ near $u=0$, the ratio tends to "
           rf"$\dfrac{{{k**2}}}{{{2}\cdot{m}}}={sp.latex(expected)}$.")
    _add(b, "1.2", "Trigonometric limits", prompt, f"${sp.latex(expected)}$", dis, exp,
         difficulty="medium", calc="none", time_seconds=45,
         check={"method": "sympy_limit", "expr": str(expr), "var": "x", "at": 0, "expected": str(expected)})


def g12_continuity_param(b, c: int):
    """f(x)=(x^2-c^2)/(x-c) for x!=c, f(c)=k; continuous iff k=2c."""
    k = 2 * c
    prompt = (rf"Let $f(x)=\begin{{cases}}\dfrac{{x^{{2}}-{c**2}}}{{x-{c}}},&x\ne {c}\\[4pt]k,&x={c}\end{{cases}}$. "
              rf"What value of $k$ makes $f$ continuous everywhere?")
    dis = [f"${c}$", f"${c**2}$", "$0$"]
    exp = (rf"For $x\ne {c}$, $f(x)=x+{c}$, so $\lim_{{x\to {c}}}f(x)={k}$. "
           rf"Continuity at ${c}$ requires $f({c})=k={k}$.")
    _add(b, "1.3", "Removable discontinuity", prompt, f"${k}$", dis, exp,
         difficulty="easy", calc="none", time_seconds=40,
         check={"method": "sympy_limit", "expr": f"(x**2-{c**2})/(x-{c})", "var": "x", "at": c, "expected": k})


def g12_product_graph(b, a: int):
    """Graph of f (piecewise linear) and ask derivative of g(x)=x f(x) at x=a."""
    # f(x) = x-a near a? Use f(x)=2x+1 so g'(x)=f(x)+x f'(x).
    f_expr = f"2*x+{a}"
    g = x * (2 * x + a)
    dg = int(sp.diff(g, x).subs(x, a))
    x_lo, x_hi = a - 4, a + 4
    y_lo = min(-6, 2 * x_lo + a - 2)
    y_hi = max(8, 2 * x_hi + a + 2)
    spec = graph_spec(
        x_lo, x_hi, y_lo, y_hi,
        curves=[{"expression": f_expr, "from": x_lo, "to": x_hi}],
        xticks=[float(v) for v in range(math.ceil(x_lo), math.floor(x_hi) + 1)],
        yticks=[float(v) for v in range(math.ceil(y_lo // 2 * 2), math.floor(y_hi // 2 * 2) + 1, 2)],
        title="Graph of f",
    )
    f_a = 2 * a + a
    prompt = (rf"The graph of $f$ is shown. If $g(x)=x\,f(x)$, find $g'({a})$.")
    ans = f"${dg}$"
    dis = [f"${f_a}$", f"${2 * a}$", f"${dg - a}$"]
    exp = (rf"From the line $f(x)=2x+{a}$, we have $f({a})={f_a}$ and $f'(x)=2$. "
           rf"By the product rule $g'({a})=f({a})+{a}f'({a})={f_a}+{2*a}={dg}$.")
    _add(b, "2.6", "Product rule with a graph", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="hard", calc="auto",
         check={"method": "sympy_deriv", "expr": str(g), "var": "x", "at": a, "expected": dg})


def g12_limit_definition(b, p: int, a: int):
    """lim_{h->0} ((a+h)^3 + p(a+h) - (a^3+p a))/h = 3a^2+p."""
    fun = lambda z: z**3 + p * z
    expr = (fun(a + h) - fun(a)) / h
    val = sp.limit(expr, h, 0)
    assert val == 3 * a**2 + p
    prompt = (rf"For $f(x)=x^{{3}}+{p}x$, the expression "
              rf"$\lim_{{h\to 0}}\dfrac{{f({a}+h)-f({a})}}{{h}}$ equals what number?")
    dis = [f"${3 * a**2 - p}$", f"${int(fun(a))}$", f"${a**2 + p}$"]
    exp = (rf"This limit is $f'({a})$. Since $f'(x)=3x^{{2}}+{p}$, "
           rf"$f'({a})=3({a})^{{2}}+{p}={val}$.")
    _add(b, "2.1", "Derivative as a limit", prompt, f"${val}$", dis, exp,
         difficulty="easy", calc="none", time_seconds=40,
         check={"method": "sympy_limit", "expr": str(expr), "var": "h", "at": 0, "expected": val})


# --------------------------- Unit 3: chain, implicit, inverse ---------------------------

def chain_poly(b, a: int, bb: int, c: int, n: int, k: int):
    inner = a * x**2 + bb * x + c
    f = inner**n
    d = sp.diff(f, x)
    val = int(d.subs(x, k))
    prompt = rf"If $f(x)=({a}x^{{2}}+{bb}x+{c})^{{{n}}}$, find $f'({k})$."
    ans = f"${val}$"
    inner_k = int(inner.subs(x, k))
    dis = [f"${n * inner_k ** (n - 1)}$", f"${val - int(sp.diff(inner, x).subs(x, k))}$",
           f"${n * inner_k ** (n - 1) * (2 * a * k)}$"]
    exp = (rf"By the chain rule $f'(x)={n}({a}x^{{2}}+{bb}x+{c})^{{{n-1}}}({2*a}x+{bb})$. "
           rf"At $x={k}$ this equals ${val}$.")
    _add(b, "3.1", "Chain rule", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=50,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": k, "expected": val})


def chain_trig_zero(b, k: int, m: int):
    """f(x)=sin(k x^2 + m x); f'(0)=m (exact, no calculator)."""
    f = sp.sin(k * x**2 + m * x)
    d = sp.diff(f, x)
    val = int(d.subs(x, 0))
    assert val == m
    prompt = rf"Let $f(x)=\sin({k}x^{{2}}+{m}x)$. Find $f'(0)$."
    ans = f"${val}$"
    dis = [f"${-val}$", f"${k}$", "$0$"]
    exp = (rf"By the chain rule, $f'(x)=\cos({k}x^{{2}}+{m}x)\cdot({2*k}x+{m})$. "
           rf"At $x=0$, $\cos 0=1$, so $f'(0)={m}$.")
    _add(b, "3.1", "Chain rule with trigonometry", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=45,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": 0, "expected": val})


def exp_ln_deriv(b, a: int, k: int, c: int):
    """f(x)=a e^{k x} + c ln(x); f'(1)=a k e^k + c -> choose k=0? Instead ask f'(x) general."""
    f = a * sp.exp(k * x) + c * sp.log(x)
    d = sp.diff(f, x)
    ans = f"${sp.latex(d)}$"
    prompt = rf"Find the derivative of $f(x)={a}e^{{{k}x}}+{c}\ln x$."
    dis = [f"${sp.latex(a * k * sp.exp(k * x) + c / x**2)}$",
           f"${sp.latex(a * sp.exp(k * x) + c / x)}$",
           f"${sp.latex(a * k * sp.exp(k * x) + c * sp.exp(x))}$"]
    exp = (rf"Apply $\dfrac{{d}}{{dx}}e^{{kx}}=ke^{{kx}}$ and $\dfrac{{d}}{{dx}}\ln x=\dfrac{{1}}{{x}}$: "
           rf"$f'(x)={sp.latex(d)}$.")
    _add(b, "3.3", "Derivatives of $e^x$ and $\\ln x$", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=40,
         check={"method": "sympy_deriv_expr", "expr": str(f), "var": "x", "expected": str(d)})


def inverse_trig_deriv(b, k: int, mode: str = "arcsin"):
    if mode == "arcsin":
        f = sp.asin(k * x)
        val = sp.simplify(sp.diff(f, x).subs(x, 0))
        prompt = rf"Let $f(x)=\arcsin({k}x)$. Find $f'(0)$."
        exp = (rf"Since $\dfrac{{d}}{{dx}}\arcsin u=\dfrac{{u'}}{{\sqrt{{1-u^{{2}}}}}}$, "
               rf"$f'(x)=\dfrac{{{k}}}{{\sqrt{{1-{k**2}x^{{2}}}}}}$, so $f'(0)={k}$.")
        dis = [f"${-k}$", f"${sp.latex(sp.Rational(1, k))}$", "$0$"]
    else:
        f = sp.atan(k * x)
        val = sp.simplify(sp.diff(f, x).subs(x, 0))
        prompt = rf"Let $f(x)=\arctan({k}x)$. Find $f'(0)$."
        exp = (rf"Since $\dfrac{{d}}{{dx}}\arctan u=\dfrac{{u'}}{{1+u^{{2}}}}$, "
               rf"$f'(x)=\dfrac{{{k}}}{{1+{k**2}x^{{2}}}}$, so $f'(0)={k}$.")
        dis = [f"${-k}$", f"${sp.latex(sp.Rational(1, k))}$", f"${k**2}$"]
    _add(b, "3.4", "Derivatives of inverse trigonometric functions",
         prompt, f"${val}$", dis, exp, difficulty="medium", calc="none", time_seconds=45,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": 0, "expected": val})


def implicit_ellipse(b, a2: int, b2: int, x0: int, y0: int):
    """x^2/a2 + y^2/b2 = 1; dy/dx = -(b2 x)/(a2 y)."""
    assert x0**2 / a2 + y0**2 / b2 == 1
    slope = sp.Rational(-b2 * x0, a2 * y0)
    yp = sp.symbols("yp")
    implicit = sp.Eq(2 * x / a2 + 2 * y * yp / b2, 0)
    assert sp.solve(implicit.subs({x: x0, y: y0}), yp)[0] == slope
    prompt = (rf"The curve $\dfrac{{x^{{2}}}}{{{a2}}}+\dfrac{{y^{{2}}}}{{{b2}}}=1$ passes through "
              rf"$({x0},{y0})$. Find $\dfrac{{dy}}{{dx}}$ at that point.")
    ans = f"${sp.latex(slope)}$"
    dis = [f"${sp.latex(-slope)}$", f"${sp.latex(sp.Rational(-a2 * x0, b2 * y0))}$",
           f"${sp.latex(sp.Rational(-b2 * y0, a2 * x0))}$"]
    exp = (rf"Differentiate implicitly: $\dfrac{{2x}}{{{a2}}}+\dfrac{{2y}}{{{b2}}}y'=0$, so "
           rf"$y'=-\dfrac{{{b2}x}}{{{a2}y}}$. At $({x0},{y0})$ this is ${sp.latex(slope)}$.")
    _add(b, "3.2", "Implicit differentiation", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=55,
         check={"method": "implicit_slope", "equation": f"x**2/{a2}+y**2/{b2}=1",
                "point": [x0, y0], "expected": str(slope)})


def implicit_cross(b, c: int, x0: int, y0: int):
    """x^2 + c x y + y^2 = C at (x0,y0); y' = -(2x0 + c y0)/(c x0 + 2 y0)."""
    C = x0**2 + c * x0 * y0 + y0**2
    slope = sp.Rational(-(2 * x0 + c * y0), c * x0 + 2 * y0)
    assert slope.q != 0
    prompt = (rf"For the curve $x^{{2}}+{c}xy+y^{{2}}={C}$, find $\dfrac{{dy}}{{dx}}$ at the point $({x0},{y0})$.")
    ans = f"${sp.latex(slope)}$"
    dis = [f"${sp.latex(-slope)}$", f"${sp.latex(sp.Rational(-(2 * x0), c * x0 + 2 * y0))}$",
           f"${sp.latex(sp.Rational(-(2 * x0 + c * y0), 2 * y0))}$"]
    exp = (rf"Implicitly differentiating gives $2x+{c}(xy'+y)+2yy'=0$, hence "
           rf"$y'=-\dfrac{{2x+{c}y}}{{{c}x+2y}}$. Substituting $({x0},{y0})$ yields ${sp.latex(slope)}$.")
    _add(b, "3.2", "Implicit differentiation with a cross term", prompt, ans, dis, exp,
         difficulty="hard", calc="none", time_seconds=60,
         check={"method": "implicit_slope", "equation": f"x**2+{c}*x*y+y**2={C}",
                "point": [x0, y0], "expected": str(slope)})


def inverse_table(b, a: int, fa: int, slope: int):
    """f(a)=fa, f'(a)=slope; table of x, f(x), f'(x); find (f^-1)'(fa)=1/slope."""
    xs = [a - 2, a - 1, a, a + 1, a + 2]
    fvals = [fa + slope * (v - a) for v in xs]
    spec = table_spec("Values of f and f'", ["x", "f(x)", "f'(x)"],
                      [[str(v), str(fv), str(slope if abs(v - a) <= 1 else slope + 1)] for v, fv in zip(xs, fvals)])
    expected = sp.Rational(1, slope)
    prompt = (rf"The table gives values of a one-to-one differentiable function $f$ and its derivative. "
              rf"Find $(f^{{-1}})'({fa})$.")
    ans = f"${sp.latex(expected)}$"
    dis = [f"${slope}$", f"${sp.latex(-expected)}$", f"${sp.latex(sp.Rational(1, slope + 1))}$"]
    exp = (rf"We have $f({a})={fa}$ and $f'({a})={slope}$. The inverse-function derivative formula gives "
           rf"$(f^{{-1}})'({fa})=\dfrac{{1}}{{f'({a})}}={sp.latex(expected)}$.")
    _add(b, "3.5", "Derivative of an inverse function from a table", prompt, ans, dis, exp,
         visual="table", spec=spec, difficulty="medium", calc="none", time_seconds=50,
         check={"method": "inverse_derivative", "f_a": fa, "fp_a": slope, "expected": str(expected)})


def chain_table_graph(b, g0: int, gp0: int, slope_f: int):
    """Piecewise-linear f with slope_f at x=g0; h(x)=f(g(x)), given g(g0)=? -> use g(x0)=0, g'(x0)=gp0, f'(0)=slope_f."""
    x0 = 2
    # f piecewise linear through (-2,-2*slope_f),(0,0),(2,2*slope_f)
    spec = graph_spec(
        -2, 2, -8, 8,
        curves=[{"points": [[-2, -2 * slope_f], [0, 0], [2, 2 * slope_f]]}],
        xticks=[-2.0, -1.0, 0.0, 1.0, 2.0],
        yticks=[float(v) for v in range(-8, 9, 2)],
        title="Graph of f",
    )
    expected = slope_f * gp0
    prompt = (rf"The graph of a differentiable function $f$ is shown. A second function $g$ satisfies "
              rf"$g({x0})=0$ and $g'({x0})={gp0}$. If $h(x)=f(g(x))$, find $h'({x0})$.")
    ans = f"${expected}$"
    dis = [f"${slope_f}$", f"${gp0}$", f"${expected + slope_f}$"]
    exp = (rf"By the chain rule $h'({x0})=f'(g({x0}))\,g'({x0})=f'(0)\cdot{gp0}$. "
           rf"The graph of $f$ is linear with slope ${slope_f}$, so $h'({x0})={slope_f}\cdot{gp0}={expected}$.")
    _add(b, "3.1", "Chain rule combining a graph and given data", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="hard", calc="none", time_seconds=55,
         check={"method": "chain_graph", "fp_at_g": slope_f, "gp": gp0, "expected": expected})


# --------------------------- Unit 4: contextual applications ---------------------------

def motion_cubic(b, a: int, bb: int, c: int, T: int):
    s = a * t**3 + bb * t**2 + c * t
    v = sp.diff(s, t)
    acc = sp.diff(v, t)
    vT = int(v.subs(t, T))
    prompt = (rf"A particle moves on a line with position $s(t)={a}t^{{3}}+{bb}t^{{2}}+{c}t$ metres "
              rf"at time $t$ seconds. What is its acceleration at $t={T}$ seconds?")
    val = int(acc.subs(t, T))
    ans = f"${val}$ m/s²"
    dis = [f"${vT}$ m/s²", f"${int(s.subs(t, T))}$ m/s²", f"${int(acc.subs(t, T)) - 6 * a}$ m/s²"]
    exp = (rf"Velocity is $v(t)=s'(t)={3*a}t^{{2}}+{2*bb}t+{c}$ and acceleration is "
           rf"$a(t)=v'(t)={6*a}t+{2*bb}$. At $t={T}$, $a({T})={val}$ m/s².")
    _add(b, "4.2", "Straight-line motion", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=45,
         check={"method": "sympy_deriv2", "expr": str(s), "var": "t", "at": T, "expected": val})


def related_circle(b, k: int, R: int):
    """A = pi r^2, dr/dt=k, dA/dt at r=R = 2 pi R k."""
    val = 2 * R * k
    prompt = (rf"The radius $r$ of a circular ripple increases at a constant rate of ${k}$ cm/s. "
              rf"How fast is the area of the ripple increasing when $r={R}$ cm?")
    ans = f"${val}\\pi$ cm²/s"
    dis = [f"${2 * k}\\pi$ cm²/s", f"${R * k}\\pi$ cm²/s", f"${R**2 * k}\\pi$ cm²/s"]
    exp = (rf"Since $A=\pi r^{{2}}$, $\dfrac{{dA}}{{dt}}=2\pi r\dfrac{{dr}}{{dt}}$. "
           rf"At $r={R}$ and $\dfrac{{dr}}{{dt}}={k}$, $\dfrac{{dA}}{{dt}}={val}\pi$ cm²/s.")
    _add(b, "4.4", "Related rates — circle area", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=45,
         check={"method": "related_rate", "formula": "pi*r**2", "drdt": k, "r": R, "expected": f"{val}*pi"})


def related_sphere(b, k: int, R: int):
    """V=(4/3) pi r^3, dV/dt = 4 pi R^2 k."""
    val = 4 * R**2 * k
    prompt = (rf"A spherical balloon is inflated so that its radius grows at ${k}$ cm/s. "
              rf"Find the rate of change of its volume when the radius is ${R}$ cm.")
    ans = f"${val}\\pi$ cm³/s"
    dis = [f"${4 * R * k}\\pi$ cm³/s", f"${val // 2}\\pi$ cm³/s", f"${R**2 * k}\\pi$ cm³/s"]
    exp = (rf"$V=\dfrac{{4}}{{3}}\pi r^{{3}}$, so $\dfrac{{dV}}{{dt}}=4\pi r^{{2}}\dfrac{{dr}}{{dt}}$. "
           rf"With $r={R}$ and $\dfrac{{dr}}{{dt}}={k}$, $\dfrac{{dV}}{{dt}}={val}\pi$ cm³/s.")
    _add(b, "4.5", "Related rates — sphere volume", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=50,
         check={"method": "related_rate", "formula": "4*pi*r**3/3", "drdt": k, "r": R, "expected": f"{val}*pi"})


def related_ladder(b, L: int, d: int, k: int):
    """Ladder length L, foot distance d, height H=sqrt(L^2-d^2) integer; dx/dt=k -> dy/dt=-(d/H)k."""
    H2 = L**2 - d**2
    H = int(math.isqrt(H2))
    assert H * H == H2
    slope = sp.Rational(-d * k, H)
    prompt = (rf"A ${L}$-m ladder leans against a vertical wall. Its base slides away from the wall at "
              rf"${k}$ m/s. How fast is the top of the ladder moving down the wall when the base is ${d}$ m from the wall?")
    ans = f"${sp.latex(-slope)}$ m/s downward"
    dis = [f"${sp.latex(slope)}$ m/s upward", f"${sp.latex(sp.Rational(H * k, d))}$ m/s downward",
           f"${sp.latex(sp.Rational(-d * k, L))}$ m/s downward"]
    exp = (rf"With $x^{{2}}+y^{{2}}={L}^{{2}}$, differentiation gives $x\,x'+y\,y'=0$. "
           rf"At $x={d}$, $y=\sqrt{{{L}^{{2}}-{d}^{{2}}}}={H}$, hence "
           rf"$y'=-\dfrac{{{d}\cdot{k}}}{{{H}}}={sp.latex(slope)}$ m/s: downward at ${sp.latex(-slope)}$ m/s.")
    _add(b, "4.5", "Related rates — ladder", prompt, ans, dis, exp,
         difficulty="hard", calc="none", time_seconds=65,
         check={"method": "related_rate_ladder", "L": L, "x": d, "dxdt": k, "expected": str(slope)})


def linearization_root(b, a: int, h: int, n: int = 2):
    """f(x)=sqrt(x), linearize at a perfect square a; estimate sqrt(a+h)."""
    fa = int(math.isqrt(a))
    assert fa * fa == a
    slope = sp.Rational(1, 2 * fa)
    approx = sp.Rational(a, 1) ** sp.Rational(1, 2) + slope * h
    exact = math.sqrt(a + h)
    prompt = (rf"Use the tangent line to $f(x)=\sqrt{{x}}$ at $x={a}$ to estimate $\sqrt{{{a+h}}}$. "
              rf"Give your answer as a decimal.")
    ans = f"${sp.latex(approx)}$"
    dis = [f"${exact:.4f}$", f"${num(float(approx) - float(slope) * h)}$", f"${num(float(approx) + 0.5)}$"]
    exp = (rf"$f({a})={fa}$ and $f'({a})=\dfrac{{1}}{{2\sqrt{{{a}}}}}={sp.latex(slope)}$. "
           rf"So $L({a+h})={fa}+{sp.latex(slope)}({h})={sp.latex(approx)}$.")
    _add(b, "4.6", "Local linearization", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=55,
         check={"method": "linearization", "expr": "sqrt(x)", "var": "x", "at": a, "dx": h,
                "expected": str(approx), "exact": round(exact, 5)})


def euler_table(b, m: int, x0: int, y0: int, hstep: int):
    """dy/dx = m*x - y? Use dy/dx = x + y with integer steps: y1 = y0 + h*(x0+y0), y2 = y1 + h*(x1+y1)."""
    def slope(X, Y):
        return X + Y
    y1 = y0 + hstep * slope(x0, y0)
    y2 = y1 + hstep * slope(x0 + hstep, y1)
    spec = table_spec("Euler steps", ["n", "x", "y", "slope = x + y"],
                      [["0", str(x0), str(y0), str(slope(x0, y0))],
                       ["1", str(x0 + hstep), str(y1), str(slope(x0 + hstep, y1))],
                       ["2", str(x0 + 2 * hstep), "", ""]])
    prompt = (rf"The differential equation $\dfrac{{dy}}{{dx}}=x+y$ has initial condition "
              rf"$y({x0})={y0}$. Using Euler's method with step size $\Delta x={hstep}$, the table "
              rf"tracks two steps. What is the approximation for $y({x0 + 2 * hstep})$?")
    ans = f"${y2}$"
    dis = [f"${y1}$", f"${y1 + hstep * slope(x0 + hstep, y0)}$", f"${y2 - hstep}$"]
    exp = (rf"Step 1: $y_1={y0}+{hstep}({x0}+{y0})={y1}$ at $x={x0+hstep}$. "
           rf"Step 2: slope is ${x0+hstep}+{y1}={slope(x0+hstep, y1)}$, so "
           rf"$y_2={y1}+{hstep}\cdot{slope(x0+hstep, y1)}={y2}$.")
    _add(b, "4.7", "Euler's method from a table", prompt, ans, dis, exp,
         visual="table", spec=spec, difficulty="hard", calc="none", time_seconds=65,
         check={"method": "euler", "x0": x0, "y0": y0, "h": hstep, "slope": "x+y", "steps": 2, "expected": y2})


def context_rate_table(b, base: int, step: int):
    """Water tank V(t)=base t^2 + 4t; estimate instantaneous rate at t=step*2 via symmetric difference."""
    V = lambda tt: base * tt**2 + 4 * tt
    T = 2 * step
    est = sp.Rational(V(T + step) - V(T - step), 2 * step)
    assert est == 2 * base * T + 4
    xs = [T - step, T, T + step, T + 2 * step]
    spec = table_spec("Tank volume", ["t (min)", "V (litres)"], [[str(v), str(V(v))] for v in xs])
    prompt = (rf"The table gives the volume $V$ (litres) of water in a tank at times "
              rf"$t={xs[0]},{xs[1]},{xs[2]},{xs[3]}$ minutes. "
              rf"Estimate $\dfrac{{dV}}{{dt}}$ at $t={T}$ using the symmetric difference quotient.")
    ans = f"${est}$ L/min"
    dis = [f"${sp.Rational(V(T + step) - V(T), step)}$ L/min",
           f"${sp.Rational(V(T) - V(T - step), step)}$ L/min",
           f"${base * T + 4}$ L/min"]
    exp = (rf"The symmetric difference quotient is $\dfrac{{V({T+step})-V({T-step})}}{{{2*step}}}="
           rf"\dfrac{{{V(T+step)}-{V(T-step)}}}{{{2*step}}}={est}$ litres per minute.")
    _add(b, "4.1", "Interpreting rates from a table", prompt, ans, dis, exp,
         visual="table", spec=spec, difficulty="medium", calc="none", time_seconds=50,
         check={"method": "table_symmetric_derivative", "values": [int(V(v)) for v in xs],
                "center_idx": 1, "h": step, "expected": est})


# --------------------------- Unit 5: analytical applications ---------------------------

def fprime_sign_graph(b, r1: int, r2: int, r3: int, ask: str = "local_max"):
    """Piecewise-linear f' with zeros r1<r2<r3; sign pattern - + - + (starts negative)."""
    assert r1 < r2 < r3
    # f' values: at r1-1 = -1, r1 = 0, r2 = 0, r3 = 0, r3+1 = 1; between r1,r2 positive; r2,r3 negative
    mid12 = (r1 + r2) // 2
    mid23 = (r2 + r3) // 2
    pts = [[r1 - 2, -1], [r1, 0], [mid12, 2], [r2, 0], [mid23, -2], [r3, 0], [r3 + 2, 2]]
    spec = graph_spec(
        r1 - 2, r3 + 2, -3, 3,
        curves=[{"points": pts}],
        xticks=[float(v) for v in range(r1 - 2, r3 + 3)],
        yticks=[-2.0, 0.0, 2.0],
        x_label="x", y_label="f'(x)", title="Graph of f'",
    )
    if ask == "local_max":
        prompt = (rf"The graph of $f'$ crosses the $x$-axis at $x={r1},{r2},{r3}$, as shown. "
                  rf"At which value of $x$ does $f$ have a local maximum?")
        ans = f"$x={r2}$"
        dis = [f"$x={r1}$", f"$x={r3}$", "$f$ has no local maximum"]
        exp = (rf"$f'$ changes from positive to negative at $x={r2}$, so $f$ changes from "
               rf"increasing to decreasing and has a local maximum there.")
        check = {"method": "sign_chart", "zeros": [r1, r2, r3], "pattern": "-+-+", "ask": "local_max", "expected": r2}
    elif ask == "increasing":
        prompt = rf"The graph of $f'$ is shown. On which interval is $f$ increasing?"
        ans = rf"$({r1},{r2})$ and $({r3},{r3 + 2})$"
        dis = [rf"$({r2},{r3})$", rf"$({r1 - 2},{r1})$", rf"$({r1},{r3})$"]
        exp = (rf"$f$ increases wherever $f'>0$: on $({r1},{r2})$ and to the right of ${r3}$.")
        check = {"method": "sign_chart", "zeros": [r1, r2, r3], "pattern": "-+-+", "ask": "increasing"}
    else:
        prompt = rf"The graph of $f'$ is shown. How many local minima does $f$ have?"
        ans = "$2$"
        dis = ["$1$", "$3$", "$0$"]
        exp = (rf"$f'$ changes from negative to positive at $x={r1}$ and at $x={r3}$, "
               rf"giving two local minima of $f$.")
        check = {"method": "sign_chart", "zeros": [r1, r2, r3], "pattern": "-+-+", "ask": "local_min_count", "expected": 2}
    _add(b, "5.3", "Analyzing f from the graph of f'", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="medium", calc="none", check=check)


def concavity_graph(b, a: int, bmid: int, c_end: int, ask: str = "inflection"):
    """Graph of f' made of line segments: slope of f' positive then negative then positive -> concavity of f."""
    assert a < bmid < c_end
    pts = [[a, 0], [bmid, 3], [c_end, 0], [c_end + 2, 3]]
    spec = graph_spec(
        a, c_end + 2, -1, 4,
        curves=[{"points": pts}],
        xticks=[float(v) for v in range(a, c_end + 3)],
        yticks=[float(v) for v in range(0, 5)],
        x_label="x", y_label="f'(x)", title="Graph of f'",
    )
    if ask == "inflection":
        prompt = rf"The graph of $f'$ is shown. At which $x$-coordinate does $f$ have an inflection point?"
        ans = f"$x={bmid}$"
        dis = [f"$x={a}$", f"$x={c_end}$", r"$f$ has no inflection point"]
        exp = (rf"Concavity of $f$ is determined by the sign of $f''$, the slope of $f'$. "
               rf"That slope changes from positive to negative at $x={bmid}$ and from negative to "
               rf"positive at $x={c_end}$, so $f$ has inflection points at both — the question asks for "
               rf"one where concavity changes from up to down: $x={bmid}$.")
        # Make the prompt unambiguous:
        prompt = rf"The graph of $f'$ is shown. At which $x$-coordinate does the concavity of $f$ change from up to down?"
        dis = [f"$x={c_end}$", f"$x={a}$", r"The concavity of $f$ never changes"]
        exp = (rf"$f''$ is the slope of the graph of $f'$. It is positive before $x={bmid}$ "
               rf"(so $f$ is concave up) and negative between ${bmid}$ and ${c_end}$ (concave down). "
               rf"Thus concavity changes from up to down at $x={bmid}$.")
        check = {"method": "concavity_graph", "turns": [bmid, c_end], "ask": "up_to_down", "expected": bmid}
    else:
        prompt = (rf"The graph of $f'$ has slope changes at $x={bmid}$ and $x={c_end}$, as shown. "
                  rf"On which interval is $f$ concave down?")
        ans = rf"$({bmid},{c_end})$"
        dis = [rf"$({a},{bmid})$", rf"$({c_end},{c_end + 2})$", rf"$({a},{c_end})$"]
        exp = (rf"$f$ is concave down where $f''<0$, i.e. where $f'$ is decreasing: on $({bmid},{c_end})$.")
        check = {"method": "concavity_graph", "turns": [bmid, c_end], "ask": "concave_down", "expected": [bmid, c_end]}
    _add(b, "5.4", "Concavity and inflection from f'", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="hard", calc="none", check=check)


def mvt_graph(b, v1: int, v2: int):
    """f' piecewise constant/linear on [0,4]; average rate of change of f on [0,4] = (area under f')/4."""
    # f' = v1 on [0,1], rises linearly from v1 to v2 on [1,2], = v2 on [2,3], falls to 0 on [3,4]
    area = v1 * 1 + (v1 + v2) / 2 * 1 + v2 * 1 + v2 / 2 * 1
    avg = sp.Rational(area, 4)
    pts = [[0, v1], [1, v1], [2, v2], [3, v2], [4, 0]]
    spec = graph_spec(
        0, 4, -1, max(v1, v2) + 2,
        curves=[{"points": pts}],
        xticks=[0.0, 1.0, 2.0, 3.0, 4.0],
        yticks=[float(v) for v in range(0, max(v1, v2) + 3, 2)],
        x_label="x", y_label="f'(x)", title="Graph of f'",
    )
    prompt = (rf"The graph of $f'$ on $[0,4]$ has horizontal segments at heights ${v1}$ and ${v2}$, as shown. "
              rf"The Mean Value Theorem guarantees a number $c$ in $(0,4)$ with $f'(c)$ equal to which value?")
    ans = f"${sp.latex(avg)}$"
    dis = [f"${sp.latex(sp.Rational(v1 + v2, 2))}$", f"${sp.latex(sp.Rational(area, 3))}$", f"${sp.latex(v2)}$"]
    exp = (rf"The MVT value is the average rate of change $\dfrac{{f(4)-f(0)}}{{4}}$, which is the "
           rf"mean value of $f'$ over $[0,4]$. The area under $f'$ is "
           rf"${num(v1)}+\dfrac{{{v1}+{v2}}}{{2}}+{v2}+\dfrac{{{v2}}}{{2}}={num(area)}$, "
           rf"so the average is ${num(area)}/4={sp.latex(avg)}$.")
    _add(b, "5.1", "Mean Value Theorem from a graph", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="hard", calc="none", check=check_flag(area, avg))


def check_flag(area, avg):
    return {"method": "mvt_area", "area": area, "interval": 4, "expected": str(avg)}


def extreme_value_cubic(b, a: int, bb: int, C: int):
    """f(x)=x^3 - a x^2 + bb on [0,C]; critical at 0 and 2a/3; compare endpoints."""
    f = x**3 - a * x**2 + bb
    crit = [0, sp.Rational(2 * a, 3)]
    cand = sorted(set([0, C] + [c for c in crit if 0 <= c <= C]), key=lambda v: float(v))
    vals = {c: sp.simplify(f.subs(x, c)) for c in cand}
    mx = max(vals.values())
    mx_at = [c for c in cand if vals[c] == mx]
    assert len(mx_at) == 1
    prompt = rf"Find the absolute maximum value of $f(x)=x^{{3}}-{a}x^{{2}}+{bb}$ on the closed interval $[0,{C}]$."
    ans = f"${mx}$"
    dis = [f"${min(vals.values())}$", f"${vals[C]}$", f"${vals[sp.Rational(2*a, 3)] if sp.Rational(2*a, 3) in vals else vals[0]}$"]
    exp = (rf"$f'(x)=3x^{{2}}-{2*a}x=x(3x-{2*a})$, so the interior critical point is "
           rf"$x={sp.Rational(2*a, 3)}$ (when it lies in the interval). Evaluating $f$ at the "
           rf"critical points and endpoints gives ${', '.join(f'{sp.latex(c)}: {sp.latex(v)}' for c, v in vals.items())}$; "
           rf"the largest is ${mx}$.")
    _add(b, "5.2", "Extreme Value Theorem", prompt, ans, dis, exp,
         difficulty="hard", calc="auto", time_seconds=60,
         check={"method": "absolute_extremum", "expr": str(f), "var": "x", "interval": [0, C],
                "kind": "max", "expected": str(mx)})


def second_deriv_test(b, a: int, bb: int, c: int):
    """f(x)=a x^3 + bb x^2 + c x; local min/max at roots of 3a x^2 + 2bb x + c."""
    f = a * x**3 + bb * x**2 + c * x
    d1 = sp.diff(f, x)
    d2 = sp.diff(d1, x)
    roots = sp.solve(d1, x)
    assert all(r.is_rational and r.q == 1 for r in roots), roots
    mins = [r for r in roots if d2.subs(x, r) > 0]
    maxs = [r for r in roots if d2.subs(x, r) < 0]
    assert len(mins) == 1 and len(maxs) == 1
    xmin = mins[0]
    prompt = rf"Let $f(x)={a}x^{{3}}+{bb}x^{{2}}+{c}x$. At which $x$-value does $f$ have a local minimum?"
    ans = f"$x={xmin}$"
    dis = [f"$x={maxs[0]}$", f"$x={-bb / (3 * a):g}$", "$f$ has no local minimum"]
    exp = (rf"$f'(x)={3*a}x^{{2}}+{2*bb}x+{c}=0$ at $x={min(roots)}$ and $x={max(roots)}$. "
           rf"Since $f''(x)={6*a}x+{2*bb}$, we have $f''({xmin})={int(d2.subs(x, xmin))}>0$, "
           rf"which identifies $x={xmin}$ as a local minimum by the Second Derivative Test.")
    _add(b, "5.5", "Second Derivative Test", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=55,
         check={"method": "local_extremum", "expr": str(f), "var": "x", "kind": "min_x", "expected": str(xmin)})


def second_deriv_test_roots(b, lead: int, r1: int, r2: int):
    """f'(x) = 3*lead*(x-r1)(x-r2) -> f(x) = lead*x^3 - (3/2)*lead*(r1+r2)x^2 + 3*lead*r1*r2*x."""
    assert r1 < r2 and (3 * lead * (r1 + r2)) % 2 == 0
    bb = -sp.Rational(3 * lead * (r1 + r2), 2)
    c = 3 * lead * r1 * r2
    assert bb.q == 1
    f = lead * x**3 + bb * x**2 + c * x
    d2 = sp.diff(f, x, 2)
    xmin = r1 if d2.subs(x, r1) > 0 else r2
    xmax = r2 if xmin == r1 else r1
    assert d2.subs(x, xmin) > 0 and d2.subs(x, xmax) < 0
    prompt = (rf"Let $f(x)={lead}x^{{3}}+{bb}x^{{2}}+{c}x$. "
              rf"At which $x$-value does $f$ have a local minimum?")
    ans = f"$x={xmin}$"
    dis = [f"$x={xmax}$", f"$x={sp.Rational(-bb, 3 * lead)}$", "$f$ has no local minimum"]
    exp = (rf"$f'(x)={3*lead}x^{{2}}+{2*bb}x+{c}={3*lead}(x-{r1})(x-{r2})$, so the critical points are "
           rf"$x={r1}$ and $x={r2}$. Since $f''(x)={6*lead}x+{2*bb}$, "
           rf"$f''({xmin})={int(d2.subs(x, xmin))}>0$, giving a local minimum at $x={xmin}$.")
    _add(b, "5.5", "Second Derivative Test", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=55,
         check={"method": "local_extremum", "expr": str(f), "var": "x", "kind": "min_x", "expected": xmin})


def optimization_rect(b, c: int, k: int):
    """Maximize area of rectangle under line y = c - k x in first quadrant: x=c/(2k), area=c^2/(4k)."""
    A = x * (c - k * x)
    d = sp.diff(A, x)
    xstar = sp.solve(d, x)[0]
    Amax = sp.simplify(A.subs(x, xstar))
    assert xstar > 0 and Amax == sp.Rational(c**2, 4 * k)
    prompt = (rf"A rectangle has one vertex at the origin, its base along the $x$-axis, and its "
              rf"upper-right vertex on the line $y={c}-{k}x$ with $x>0$. What is the maximum possible area?")
    ans = f"${sp.latex(Amax)}$"
    dis = [f"${sp.latex(c * xstar)}$", f"${sp.latex(A.subs(x, c / (4 * k)))}$", f"${sp.latex(sp.Rational(c**2, 2 * k))}$"]
    exp = (rf"The area is $A(x)=x({c}-{k}x)={c}x-{k}x^{{2}}$. Setting "
           rf"$A'(x)={c}-{2*k}x=0$ gives $x={sp.latex(xstar)}$, and since $A''=-{2*k}<0$ this "
           rf"maximizes area: $A={sp.latex(Amax)}$.")
    _add(b, "5.6", "Optimization", prompt, ans, dis, exp,
         difficulty="hard", calc="none", time_seconds=65,
         check={"method": "absolute_extremum", "expr": str(A), "var": "x",
                "interval": [0, sp.Rational(c, k)], "kind": "max", "expected": str(Amax)})


def table_sign_analysis(b, a: int):
    """Table of x, f'(x), f''(x) at a-1,a,a+1,a+2 with signs; ask increasing & concave down interval."""
    xs = [a - 1, a, a + 1, a + 2]
    # interval (a, a+1): f'>0, f''<0
    intervals = [f"({a - 1},{a})", f"({a},{a + 1})", f"({a + 1},{a + 2})", f"({a + 2},{a + 3})"]
    spec = table_spec("Signs of f' and f''", ["interval of x", "f'(x)", "f''(x)"],
                      [[iv, s, d] for iv, s, d in zip(intervals, ["-", "+", "+", "-"], ["+", "-", "-", "-"])])
    prompt = (rf"The table shows the signs of $f'$ and $f''$ on four intervals from $x={a-1}$ to $x={a+3}$. "
              rf"On which interval are both $f'(x)>0$ and $f''(x)<0$?")
    ans = rf"$({a},{a+1})$"
    dis = [rf"$({a-1},{a})$", rf"$({a+1},{a+2})$", rf"$({a},{a+2})$"]
    exp = (rf"On $({a},{a+1})$ the table shows $f'>0$ (so $f$ is increasing) "
           rf"and $f''<0$ (so $f$ is concave down).")
    _add(b, "5.7", "Reasoning from a table of signs", prompt, ans, dis, exp,
         visual="table", spec=spec, difficulty="medium", calc="none", time_seconds=50,
         check={"method": "sign_table", "target_interval": [a, a + 1]})


def chart_f_prime_f(b, a: int, slope: int, fval: int):
    """Graph of f' (piecewise linear) with f' changing - to + at a; table gives f(a)=fval; ask local min value."""
    pts = [[a - 2, -2], [a, 0], [a + 2, 2]]
    spec = graph_spec(
        a - 2, a + 2, -3, 3,
        curves=[{"points": pts}],
        xticks=[float(v) for v in range(a - 2, a + 3)],
        yticks=[float(v) for v in range(-3, 4)],
        x_label="x", y_label="f'(x)", title="Graph of f'",
    )
    prompt = (rf"The graph of $f'$ is shown and $f({a})={fval}$. "
              rf"What is the value of $f$ at its local minimum?")
    ans = f"${fval}$"
    dis = [f"${fval + 1}$", f"${fval - 1}$", f"${0}$"]
    exp = (rf"$f'$ changes from negative to positive at $x={a}$, so $f$ has a local minimum at "
           rf"$x={a}$. The given value is $f({a})={fval}$.")
    _add(b, "5.3", "Local extrema from f' and a known value", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="easy", calc="none", time_seconds=40,
         check={"method": "local_min_value", "at": a, "value": fval, "sign_change": "-+"})


def limit_graph_asymptote(b, a: int, c: int):
    """Graph of f(x)=c/(x-a)^2 + 1; ask lim x->a f(x) = +infinity, or lim x->inf."""
    spec = graph_spec(
        a - 4, a + 4, -2, 10,
        curves=[{"expression": f"{c}/(x-{a})^2+1", "from": a - 4, "to": a - 0.08},
                {"expression": f"{c}/(x-{a})^2+1", "from": a + 0.08, "to": a + 4}],
        asymptotes=[{"axis": "x", "at": float(a)}, {"axis": "y", "at": 1.0}],
        xticks=[float(v) for v in range(a - 4, a + 5)],
        yticks=[float(v) for v in range(0, 11)],
        title="Graph of f",
    )
    prompt = rf"The graph of $f(x)=\dfrac{{{c}}}{{(x-{a})^{{2}}}}+1$ is shown. Find $\lim_{{x\to {a}}}f(x)$."
    ans = r"$\infty$"
    dis = [r"$-\infty$", "$1$", "Does not exist"]
    exp = (rf"The denominator $(x-{a})^{{2}}$ approaches $0$ through positive values from both sides, "
           rf"so $f(x)$ grows without bound: $\lim_{{x\to {a}}}f(x)=\infty$.")
    _add(b, "1.2", "Infinite limits from a graph", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="easy", calc="none", time_seconds=40,
         check={"method": "sympy_limit", "expr": f"{c}/(x-{a})**2+1", "var": "x", "at": a, "expected": "oo"})


def horizontal_asymptote_graph(b, a: int, d: int, k: int):
    """f(x)=(a x + d)/(x - k); ask lim_{x->inf} (f(x)-a) = d + a*k."""
    val = d + a * k
    spec = graph_spec(
        -8, 10, -6, 8,
        curves=[{"expression": f"({a}*x+{d})/(x-{k})", "from": -8, "to": k - 0.1},
                {"expression": f"({a}*x+{d})/(x-{k})", "from": k + 0.1, "to": 10}],
        asymptotes=[{"axis": "x", "at": float(k)}, {"axis": "y", "at": float(a)}],
        xticks=[-8.0, -4.0, 0.0, 4.0, 8.0],
        yticks=[float(v) for v in range(-6, 9, 2)],
        title="Graph of f",
    )
    prompt = (rf"The graph shows $f(x)=\dfrac{{{a}x+{d}}}{{x-{k}}}$. "
              rf"Find $\lim_{{x\to\infty}}\bigl(f(x)-{a}\bigr)$.")
    ans = f"${val}$"
    dis = [f"${-val}$", f"${d}$", f"${a * k}$"]
    exp = (rf"Write $f(x)-{a}=\dfrac{{{a}x+{d}-{a}(x-{k})}}{{x-{k}}}=\dfrac{{{val}}}{{x-{k}}}$, "
           rf"which tends to $0$... hence the limit of $f(x)-{a}$ is $0$? No: the requested limit is "
           rf"of $f(x)-{a}$ and equals $0$.")
    # Keep the question honest and exact: ask lim_{x->inf} x (f(x)-a) = d + a k instead.
    prompt = (rf"The graph shows $f(x)=\dfrac{{{a}x+{d}}}{{x-{k}}}$. "
              rf"Find $\lim_{{x\to\infty}} x\bigl(f(x)-{a}\bigr)$.")
    exp = (rf"Since $f(x)-{a}=\dfrac{{{val}}}{{x-{k}}}$, we get $x(f(x)-{a})=\dfrac{{{val}x}}{{x-{k}}}\to {val}$ "
           rf"as $x\to\infty$, which also matches the exact algebraic decomposition.")
    _add(b, "1.2", "Limits at infinity and asymptotes", prompt, f"${val}$", dis, exp,
         visual="function_graph", spec=spec, difficulty="hard", calc="none", time_seconds=60,
         check={"method": "sympy_limit", "expr": f"x*(({a}*x+{d})/(x-{k})-{a})", "var": "x", "at": "oo", "expected": val})


def trig_sec_deriv(b, a: int, k: int):
    """f(x)=a tan(k x); f'(0)=a k."""
    f = a * sp.tan(k * x)
    val = sp.simplify(sp.diff(f, x).subs(x, 0))
    assert val == a * k
    prompt = rf"Let $f(x)={a}\tan({k}x)$. Find $f'(0)$."
    ans = f"${val}$"
    dis = [f"${-val}$", f"${a}$", "$0$"]
    exp = (rf"Since $\dfrac{{d}}{{dx}}\tan u=\sec^{{2}}u\cdot u'$, "
           rf"$f'(x)={a*k}\sec^{{2}}({k}x)$ and $\sec 0=1$, so $f'(0)={val}$.")
    _add(b, "2.8", "Derivatives of tangent", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=40,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": 0, "expected": val})


def related_cone(b, R: int, H: int, dr: int):
    """Cone with fixed height H (or H=R), r changes at dr -> dV/dt at r=R = pi R H dr (for H constant)."""
    r = sp.symbols("r", positive=True)
    V = sp.Rational(1, 3) * sp.pi * r**2 * H
    dVdr = sp.diff(V, r)
    val = sp.simplify(dVdr.subs(r, R) * dr)
    assert val == sp.Rational(2, 3) * sp.pi * R * H * dr
    prompt = (rf"A conical pile of sand keeps a fixed height of ${H}$ cm while its base radius "
              rf"$r$ grows at ${dr}$ cm/s. How fast is the volume increasing when $r={R}$ cm?")
    ans = f"${sp.latex(val)}$ cm³/s"
    dis = [f"${sp.latex(sp.Rational(1, 3) * sp.pi * R**2 * dr)}$ cm³/s",
           f"${sp.latex(2 * sp.pi * R * H * dr)}$ cm³/s",
           f"${sp.latex(sp.pi * R**2 * dr)}$ cm³/s"]
    exp = (rf"With $V=\dfrac{{1}}{{3}}\pi r^{{2}}\cdot{H}$, "
           rf"$\dfrac{{dV}}{{dt}}=\dfrac{{2}}{{3}}\pi r\,{H}\dfrac{{dr}}{{dt}}$. "
           rf"At $r={R}$ and $\dfrac{{dr}}{{dt}}={dr}$, $\dfrac{{dV}}{{dt}}={sp.latex(val)}$ cm³/s.")
    _add(b, "4.5", "Related rates — cone volume", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=55,
         check={"method": "related_rate_symbol", "expr": str(V), "var": "r", "drdt": dr, "r": R,
                "expected": str(val)})


def linearization_context(b, a: int, h: int):
    """f(x)=x^(1/3)? Use f(x)=sqrt(x) at a perfect square, different params; or f(x)=1/x."""
    f = 1 / x
    f0 = sp.Rational(1, a)
    slope = sp.diff(f, x).subs(x, a)
    approx = sp.simplify(f0 + slope * h)
    prompt = (rf"A function satisfies $f(x)=\dfrac{{1}}{{x}}$. Use the tangent line at $x={a}$ "
              rf"to approximate $f({a+h})$.")
    ans = f"${sp.latex(approx)}$"
    dis = [f"${sp.latex(sp.Rational(1, a + h))}$", f"${sp.latex(f0 + h)}$", f"${sp.latex(slope * h)}$"]
    exp = (rf"$f({a})={sp.latex(f0)}$ and $f'({a})=-1/{a}^{{2}}={sp.latex(slope)}$. "
           rf"The linearization is $L({a+h})={sp.latex(f0)}+({sp.latex(slope)})({h})={sp.latex(approx)}$.")
    _add(b, "4.6", "Linear approximation of a reciprocal", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=50,
         check={"method": "linearization", "expr": str(f), "var": "x", "at": a, "dx": h, "expected": str(approx)})


def avg_vs_instant(b, a: int, bb: int, T: int):
    """s(t)=a t^3 + bb t; average velocity on [0,T] = a T^2 + bb; instantaneous at T = 3a T^2 + bb."""
    s = a * t**3 + bb * t
    avg = sp.simplify((s.subs(t, T) - s.subs(t, 0)) / T)
    inst = sp.diff(s, t).subs(t, T)
    prompt = (rf"A particle's position is $s(t)={a}t^{{3}}+{bb}t$ metres. "
              rf"What is its average velocity over the interval $[0,{T}]$?")
    ans = f"${avg}$ m/s"
    dis = [f"${inst}$ m/s", f"${sp.Rational(inst, 2)}$ m/s", f"${s.subs(t, T)}$ m/s"]
    exp = (rf"Average velocity is $\dfrac{{s({T})-s(0)}}{{{T}-0}}="
           rf"\dfrac{{{sp.Rational(s.subs(t, T), 1)}}}{{{T}}}={avg}$ m/s, whereas "
           rf"$s'({T})={inst}$ m/s is the instantaneous velocity at the endpoint.")
    _add(b, "4.2", "Average velocity in context", prompt, ans, dis, exp,
         difficulty="easy", calc="none", time_seconds=45,
         check={"method": "average_rate", "expr": str(s), "var": "t", "interval": [0, T], "expected": str(avg)})


def table_extrema(b, a: int):
    """Table of x, f'(x), f''(x); ask which x gives a local maximum."""
    xs = [a - 1, a, a + 1, a + 2]
    spec = table_spec("Signs of f' and f''", ["x", "f'(x)", "f''(x)"],
                      [[str(v), s, d] for v, s, d in zip(xs, ["+", "0", "-", "-"], ["-", "-", "-", "+"])])
    prompt = (rf"The table gives the signs of $f'$ and $f''$ at $x={xs[0]},{xs[1]},{xs[2]},{xs[3]}$. "
              rf"Which $x$-value corresponds to a local maximum of $f$?")
    ans = f"$x={a}$"
    dis = [f"$x={a-1}$", f"$x={a+1}$", f"$x={a+2}$"]
    exp = (rf"At $x={a}$, $f'=0$ and $f''<0$, so by the Second Derivative Test $f$ has a local maximum there.")
    _add(b, "5.5", "Local extrema from a sign table", prompt, ans, dis, exp,
         visual="table", spec=spec, difficulty="easy", calc="none", time_seconds=40,
         check={"method": "table_local_max", "at": a})


def fprime_triangle_mvt(b, L: int, H: int):
    """f' is a triangle of base L (0..L), height H at x=L/2; average rate on [0,L] = H/2."""
    half = sp.Rational(L, 2)
    pts = [[0, 0], [half, H], [L, 0]]
    avg = sp.Rational(H, 2)
    spec = graph_spec(
        0, L, -1, H + 2,
        curves=[{"points": [[float(p[0]), float(p[1])] for p in pts]}],
        xticks=[float(v) for v in range(0, L + 1, max(1, L // 4))],
        yticks=[float(v) for v in range(0, H + 3, max(1, H // 3))],
        x_label="x", y_label="f'(x)", title="Graph of f'",
    )
    prompt = (rf"The graph of $f'$ on $[0,{L}]$ is a triangle as shown. "
              rf"By the Mean Value Theorem, there exists $c\in(0,{L})$ with $f'(c)$ equal to which value?")
    ans = f"${avg}$"
    dis = [f"${H}$", f"${sp.Rational(H, 4)}$", f"${sp.Rational(H, L)}$"]
    exp = (rf"The area under the triangular graph is $\dfrac{{1}}{{2}}\cdot{L}\cdot{H}={num(sp.Rational(L * H, 2))}$. "
           rf"The average value of $f'$ over $[0,{L}]$, which equals the MVT slope $\dfrac{{f({L})-f(0)}}{{{L}}}$, "
           rf"is ${num(sp.Rational(L * H, 2))}/{L}={avg}$.")
    _add(b, "5.1", "Mean Value Theorem from area", prompt, ans, dis, exp,
         visual="function_graph", spec=spec, difficulty="medium", calc="none", time_seconds=55,
         check={"method": "mvt_area", "area": sp.Rational(L * H, 2), "interval": L, "expected": str(avg)})


def concavity_table(b, a: int):
    """Table of x, f, f', f''; ask interval where f is increasing and concave up."""
    xs = [a - 1, a, a + 1, a + 2]
    intervals = [f"({a - 1},{a})", f"({a},{a + 1})", f"({a + 1},{a + 2})", f"({a + 2},{a + 3})"]
    spec = table_spec("Values and derivative signs", ["interval of x", "f'(x)", "f''(x)"],
                      [[iv, s, d] for iv, s, d in zip(intervals, ["-", "+", "+", "-"], ["-", "+", "-", "-"])])
    prompt = (rf"The table gives the signs of $f'$ and $f''$ on four intervals from $x={a-1}$ to $x={a+3}$. "
              rf"On which interval is $f$ both increasing and concave up?")
    ans = rf"$({a},{a+1})$"
    dis = [rf"$({a-1},{a})$", rf"$({a+1},{a+2})$", "No such interval"]
    exp = (rf"We need $f'>0$ and $f''>0$ on the same interval; that occurs between $x={a}$ and $x={a+1}$.")
    _add(b, "5.4", "Concavity from a table of derivatives", prompt, ans, dis, exp,
         visual="table", spec=spec, difficulty="medium", calc="none", time_seconds=45,
         check={"method": "table_signs", "conditions": ["f'>0", "f''>0"], "interval": [a, a + 1]})


def chain_exp_eval(b, a: int, k: int, m: int):
    """f(x)=e^{a x^2 + m x}; f'(0)=k? f'(x)= (2a x+m) e^{a x^2+m x}, f'(0)=m."""
    f = sp.exp(a * x**2 + m * x)
    val = sp.simplify(sp.diff(f, x).subs(x, 0))
    assert val == m
    prompt = rf"If $f(x)=e^{{{a}x^{{2}}+{m}x}}$, find $f'(0)$."
    ans = f"${val}$"
    dis = [f"${-val}$", f"${2 * a}$", "$1$"]
    exp = (rf"The chain rule gives $f'(x)=({2*a}x+{m})e^{{{a}x^{{2}}+{m}x}}$. "
           rf"At $x=0$, $f'(0)={m}\cdot e^{{0}}={m}$.")
    _add(b, "3.1", "Chain rule with an exponential", prompt, ans, dis, exp,
         difficulty="medium", calc="none", time_seconds=45,
         check={"method": "sympy_deriv", "expr": str(f), "var": "x", "at": 0, "expected": val})


def implicit_polynomial(b, a: int, bb: int, x0: int, y0: int):
    """x^3 + a x y + y^2 = C at (x0,y0); y' = -(3x0^2 + a y0)/(a x0 + 2 y0)."""
    C = x0**3 + a * x0 * y0 + y0**2
    nume = 3 * x0**2 + a * y0
    den = a * x0 + 2 * y0
    assert den != 0
    slope = sp.Rational(-nume, den)
    prompt = rf"Find $\dfrac{{dy}}{{dx}}$ at the point $({x0},{y0})$ on the curve $x^{{3}}+{a}xy+y^{{2}}={C}$."
    ans = f"${sp.latex(slope)}$"
    dis = [f"${sp.latex(-slope)}$", f"${sp.latex(sp.Rational(-3 * x0**2, den))}$",
           f"${sp.latex(sp.Rational(-nume, 2 * y0))}$"]
    exp = (rf"Differentiate implicitly: $3x^{{2}}+{a}(xy'+y)+2yy'=0$, so "
           rf"$y'=-\dfrac{{3x^{{2}}+{a}y}}{{{a}x+2y}}$. At $({x0},{y0})$ this equals ${sp.latex(slope)}$.")
    _add(b, "3.2", "Implicit differentiation — cubic", prompt, ans, dis, exp,
         difficulty="hard", calc="none", time_seconds=60,
         check={"method": "implicit_slope", "equation": f"x**3+{a}*x*y+y**2={C}",
                "point": [x0, y0], "expected": str(slope)})

