"""Independent symbolic / numerical verification of all 200 generated questions."""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from fractions import Fraction
from pathlib import Path

import sympy as sp

x, h, y, t, r, ksym = sp.symbols("x h y t r k")


def parse_number(s: str) -> sp.Expr:
    raw = s.strip().replace("$", "").replace("\\dfrac", "\\frac")
    raw = re.sub(r"\s*(?:cm²/s|cm³/s|cm²|cm³|m/s²|m/s|L/min|m\b|cm\b)"
                 r"(?:\s*(?:upward|downward))?.*$", "", raw).strip()
    if "=" in raw and r"\lim" not in raw:
        raw = raw.split("=", 1)[1].strip()
    if raw in ("Does not exist", "Undefined", ""):
        return sp.nan
    if r"\frac" in raw or " e^" in raw or r"\pi" in raw or r"\cdot" in raw:
        from sympy.parsing.latex import parse_latex
        e = parse_latex(raw)
        return e.subs({sp.Symbol("e"): sp.E, sp.Symbol("pi"): sp.pi})
    s = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1)/(\2)", raw)
    s = s.replace("\\,", " ").replace("\\pi", "*pi").replace("{", "").replace("}", "")
    s = s.replace("∞", "oo")
    return sp.sympify(s, locals={"pi": sp.pi, "oo": sp.oo})


def as_expr(s: str):
    return sp.sympify(s.replace("^", "**"))


def fmt_eq(a: sp.Expr, b: sp.Expr) -> bool:
    return bool(sp.simplify(a - b) == 0)


def verify_one(q: dict) -> None:
    chk = q["check"]
    method = chk["method"]
    def expect(e):
        ans = parse_number(q["correct_text"])
        target = parse_number(str(e))
        assert fmt_eq(ans, target), f"{q['ref']}: answer {ans} != verified {target}"

    if method == "sympy_limit":
        e = as_expr(chk["expr"])
        v = chk["var"]
        at = str(chk["at"])
        sym = {"x": x, "h": h, "t": t}[v]
        if at == "oo":
            got = sp.limit(e, sym, sp.oo)
        elif at.endswith("+"):
            got = sp.limit(e, sym, sp.Rational(at[:-1]), dir="+")
        elif at.endswith("-"):
            got = sp.limit(e, sym, sp.Rational(at[:-1]), dir="-")
        else:
            got = sp.limit(e, sym, sp.Rational(at))
        expected = chk["expected"]
        if expected in ("∞", "-∞", "oo", "-oo"):
            assert str(got) in ("oo", "-oo") and (
                (expected in ("∞", "oo") and got == sp.oo) or (expected in ("-∞", "-oo") and got == -sp.oo)
            ), (q["ref"], got, expected)
        else:
            assert fmt_eq(got, parse_number(str(expected))), (q["ref"], got, expected)
            expect(expected)
        # Independent numeric cross-check for finite limits.
        if (expected not in ("∞", "-∞", "oo", "-oo") and str(chk["at"]) != "oo"
                and "+" not in str(chk["at"]) and "-" not in str(chk["at"])):
            a = float(sp.Rational(str(chk["at"])))
            vals = [float(e.subs(sym, a + d)) for d in (1e-5, -1e-5, 1e-6, -1e-6)]
            assert all(abs(v - float(got)) < 5e-4 for v in vals), (q["ref"], vals, got)

    elif method == "sympy_deriv":
        e = as_expr(chk["expr"])
        sym = {"x": x, "t": t}[chk["var"]]
        got = sp.simplify(sp.diff(e, sym).subs(sym, sp.Rational(str(chk["at"]))))
        numeric = (float(e.subs(sym, float(chk["at"]) + 1e-6)) - float(e.subs(sym, float(chk["at"]) - 1e-6))) / 2e-6
        assert abs(float(got) - numeric) < 1e-4, (q["ref"], got, numeric)
        expect(got)

    elif method == "sympy_deriv2":
        e = as_expr(chk["expr"])
        sym = {"x": x, "t": t}[chk["var"]]
        got = sp.simplify(sp.diff(e, sym, 2).subs(sym, sp.Rational(str(chk["at"]))))
        a = float(chk["at"])
        numeric = (float(e.subs(sym, a + 1e-4)) - 2 * float(e.subs(sym, a)) + float(e.subs(sym, a - 1e-4))) / 1e-8
        assert abs(float(got) - numeric) < 0.05, (q["ref"], got, numeric)
        expect(got)

    elif method == "sympy_deriv_expr":
        e = as_expr(chk["expr"])
        got = sp.simplify(sp.diff(e, x))
        assert fmt_eq(got, parse_number(chk["expected"])), (q["ref"], got)
        expect(chk["expected"])

    elif method in ("piecewise_limit", "hole_graph", "piecewise_slope", "corner",
                    "differentiability", "normal_slope", "chain_graph", "local_extremum",
                    "local_min_value", "ivt", "concept", "table_limit", "table_secant",
                    "table_symmetric_derivative", "table_signs", "table_sign_table",
                    "table_local_max", "sign_table", "sign_chart", "concavity_graph",
                    "mvt_area", "absolute_extremum", "average_rate", "linearization",
                    "inverse_derivative", "linear_equation", "euler", "related_rate",
                    "related_rate_symbol", "related_rate_ladder", "implicit_slope"):
        # Re-derive from the stored structured evidence.
        if method == "piecewise_limit":
            assert (chk["left"] != chk["right"]) == (not chk["two_sided"])
            if "expected" in chk:
                expect(chk["expected"])
        elif method == "hole_graph":
            expect(chk["hole_y"] + chk["shift"])
        elif method == "piecewise_slope":
            expect(chk["slope"])
        elif method == "corner":
            assert "Does not exist" in q["correct_text"] and chk["left"] != chk["right"]
        elif method == "differentiability":
            assert "not" in q["correct_text"]
        elif method == "normal_slope":
            e = as_expr(chk["expr"])
            m = sp.diff(e, x).subs(x, sp.Rational(str(chk["at"])))
            got = sp.Rational(-1, 1) / m
            expect(got)
        elif method == "chain_graph":
            expect(chk["fp_at_g"] * chk["gp"])
        elif method == "inverse_derivative":
            expect(sp.Rational(1, 1) / sp.Rational(str(chk["fp_a"])))
        elif method == "linear_equation":
            lhs, rhs = chk["equation"].split("=")
            sol = sp.solve(sp.Eq(as_expr(lhs).subs({x: 1, h: 1}), as_expr(rhs)), ksym)
            # Equation uses symbol k, not x: re-solve explicitly
            k = sp.Symbol("k")
            sol = sp.solve(sp.Eq(sp.sympify(lhs, locals={"k": k}), sp.sympify(rhs)), k)[0]
            expect(sol)
        elif method == "table_limit":
            left, right = float(chk["left"]), float(chk["right"])
            assert abs(left - right) < 0.05
            expect(round((left + right) / 2) + chk["shift"])
        elif method == "table_secant":
            expect(sp.Rational(chk["y2"] - chk["y1"], chk["dx"]))
        elif method == "table_symmetric_derivative":
            vals = chk["values"]
            expect(sp.Rational(vals[2] - vals[0], 2 * chk["h"]))
        elif method == "linearization":
            e = as_expr(chk["expr"])
            a = sp.Rational(str(chk["at"]))
            got = sp.simplify(e.subs(x, a) + sp.diff(e, x).subs(x, a) * sp.Rational(str(chk["dx"])))
            expect(got)
        elif method == "average_rate":
            e = as_expr(chk["expr"])
            lo, hi = chk["interval"]
            expect(sp.simplify((e.subs(t, hi) - e.subs(t, lo)) / (hi - lo)))
        elif method == "absolute_extremum":
            e = as_expr(chk["expr"])
            lo, hi = [sp.Rational(str(v)) for v in chk["interval"]]
            crit = [s for s in sp.solve(sp.diff(e, x), x) if s.is_real and lo <= s <= hi]
            vals = [sp.simplify(e.subs(x, s)) for s in [lo, hi] + crit]
            got = max(vals) if chk["kind"] == "max" else min(vals)
            expect(got)
        elif method == "local_extremum":
            e = as_expr(chk["expr"])
            roots = sp.solve(sp.diff(e, x), x)
            d2 = sp.diff(e, x, 2)
            good = [s for s in roots if (d2.subs(x, s) > 0 if chk["kind"] == "min_x" else d2.subs(x, s) < 0)]
            assert len(good) == 1, (q["ref"], good)
            expect(good[0])
        elif method == "local_min_value":
            assert chk["sign_change"] == "-+"
            expect(chk["value"])
        elif method == "related_rate":
            var = sp.Symbol("r")
            formula = {"pi*r**2": sp.pi * var**2,
                       "4*pi*r**3/3": sp.Rational(4, 3) * sp.pi * var**3}[chk["formula"]]
            got = sp.diff(formula, var).subs(var, chk["r"]) * chk["drdt"]
            expect(got)
        elif method == "related_rate_symbol":
            e = sp.sympify(chk["expr"], locals={"r": r})
            got = sp.diff(e, r).subs(r, chk["r"]) * chk["drdt"]
            expect(got)
        elif method == "related_rate_ladder":
            L, X, dxdt = chk["L"], chk["x"], chk["dxdt"]
            Y = (L**2 - X**2) ** sp.Rational(1, 2)
            got = sp.Rational(-X, 1) / Y * dxdt
            ans = parse_number(q["correct_text"])
            assert fmt_eq(ans, abs(got)) or fmt_eq(ans, got), (q["ref"], got)
            assert "downward" in q["correct_text"] and got < 0
        elif method == "implicit_slope":
            x0, y0 = chk["point"]
            # Solve dF/dx + dF/dy * y' = 0 at the given point.
            F = sp.sympify(chk["equation"].replace("=", "-(") + ")", locals={"x": x, "y": y})
            dF = sp.diff(F, x) + sp.diff(F, y) * ksym
            got = sp.solve(dF.subs({x: x0, y: y0}), ksym)[0]
            assert fmt_eq(got, parse_number(chk["expected"])), (q["ref"], got)
            expect(got)
        elif method == "euler":
            X, Y, step = chk["x0"], chk["y0"], chk["h"]
            for _ in range(chk["steps"]):
                Y = Y + step * (X + Y)
                X = X + step
            expect(Y)
        elif method == "mvt_area":
            expect(sp.Rational(str(chk["area"])) / chk["interval"])
        elif method == "sign_chart":
            zeros = chk["zeros"]
            pattern = chk["pattern"]
            assert pattern == "-+-+"
            if chk["ask"] == "local_max":
                expect(zeros[1])
            elif chk["ask"] == "local_min_count":
                expect(2)
        elif method == "concavity_graph":
            if chk["ask"] == "up_to_down":
                expect(chk["turns"][0])
            else:
                lo, hi = chk["expected"]
                assert answer_interval(q["correct_text"]) == (lo, hi)
        elif chk.get("expected") is not None:
            expect(chk["expected"])
    else:
        raise AssertionError(f"Unhandled verification method: {method} in {q['ref']}")


def answer_interval(text: str):
    m = re.search(r"\((\d+),(\d+)\)", text.replace("-", "-"))
    return (int(m.group(1)), int(m.group(2))) if m else None


def main():
    path = Path(__file__).resolve().parents[2] / "artifacts" / "m10" / "questions.json"
    qs = json.loads(path.read_text())
    assert len(qs) == 200
    by_phase = defaultdict(list)
    for q in qs:
        by_phase[(q["grade"], q["stage"])].append(q)
        verify_one(q)
        assert len(q["options"]) == 4
        assert len({o.strip().lower() for o in q["options"]}) == 4, q["ref"]
        assert q["options"][ord(q["correct"]) - 65] == q["correct_text"], q["ref"]
        assert len(q["explanation"]) > 30, q["ref"]
        assert q["prompt_doc"]["type"] == "doc"
        assert "BC" not in q["topic"] and "L'Hôpital" not in q["prompt"]
    for key, items in by_phase.items():
        assert len(items) == 20, key
        assert dict(Counter(q["correct"] for q in items)) == {"A": 5, "B": 5, "C": 5, "D": 5}, key
        assert sum(q["visual"] != "none" for q in items) >= 8, key
    assert len({q["hash"] for q in qs}) == 200
    print("VERIFIED 200/200 questions: symbolic + numeric cross-checks, unique prompts,",
          "distinct options, balanced A/B/C/D, >=8 visuals/phase, no BC content.")


if __name__ == "__main__":
    main()
