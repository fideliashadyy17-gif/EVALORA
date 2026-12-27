"""Assemble the 200 original AP Calculus AB questions (10 phases x 20)."""
from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from core import PhaseBuilder
import templates_g11 as g11
import templates_g12 as g12


# --------------------------------- Grade 11 (Units 1-2) ---------------------------------

def g11_elimination():
    b = PhaseBuilder("G11", "elimination", 1101)
    g11.limit_factor(b, 3, 1)
    g11.limit_table(b, 2)
    g11.asymptote_graph(b, 4, -1, side="left")
    g11.continuity_k(b, 3, 2, 1)
    g11.jump_graph(b, 2, 1, -1, ask="left")
    g11.hole_graph(b, 2, 1, 2)
    g11.limit_trig_special(b, 3, 2)
    g11.asymptote_graph(b, 1, 2, side="right")
    g11.limit_table(b, -3)
    g11.jump_graph(b, -4, 2, -3, ask="right")
    g11.derivative_definition(b, 2, 5, 2)
    g11.power_rule_eval(b, 3, 4, 2)
    g11.motion_velocity(b, 2, 3, 1, 3)
    g11.derivative_notation_meaning(b, 4, -6, 9)
    g11.piecewise_derivative_graph(b, 2, -1, 1)
    g11.differentiability_graph(b, "corner", 0)
    g11.product_rule(b, 2, 3, 1, 4, 1)
    g11.secant_table(b, 1, 2)
    g11.trig_deriv(b, 3, 2, 4)
    g11.tangent_slope_parabola_graph(b, 1, 1, 2, 3)
    return b


def g11_quarter_final():
    b = PhaseBuilder("G11", "quarter_final", 1102)
    g11.limit_conjugate(b, 4, 2)
    g11.limit_table(b, 4, 2)
    g11.jump_graph(b, -1, 2, -2, ask="right")
    g11.hole_graph(b, -2, -3, 3)
    g11.limit_trig_special(b, 5, 3)
    g11.asymptote_graph(b, 3, -2, side="left")
    g11.continuity_k(b, -2, 3, 4)
    g11.limit_factor(b, 4, 2)
    g11.limit_infinity_ratio(b, 10, 4, 3)
    g11.derivative_definition(b, -1, 3, 3)
    g11.power_rule_eval(b, 2, 5, -1)
    g11.tangent_slope_parabola_graph(b, 3, -2, 1, 2)
    g11.quotient_rule(b, 2, 1, 1, 3, 2)
    g11.trig_deriv(b, 4, 3, 2)
    g11.higher_deriv(b, 2, 5, 2)
    g11.piecewise_derivative_graph(b, -2, 3, 0, ask_corner=True)
    g11.differentiability_graph(b, "hole", 1)
    g11.tangent_slope_parabola_graph(b, 2, -1, 2, 1)
    g11.derivative_graph_slope_field(b, 3, 1)
    g11.secant_table(b, 3, 1)
    return b


def g11_tie_breaker():
    b = PhaseBuilder("G11", "tie_breaker", 1103)
    g11.limit_conjugate(b, 3, 1)
    g11.limit_table(b, 5)
    g11.jump_graph(b, 3, -2, 1, ask="none")
    g11.hole_graph(b, 3, -2, 1)
    g11.asymptote_graph(b, -2, 3, side="right")
    g11.squeeze_limit(b, 4, 3)
    g11.limit_trig_special(b, 2, 5)
    g11.limit_infinity_ratio(b, 8, 5, -2)
    g11.continuity_k(b, 4, 1, 2)
    g11.derivative_definition(b, 3, -4, 1)
    g11.power_rule_eval(b, 4, 3, -2)
    g11.product_rule(b, 2, 4, -3, 2, 1)
    g11.quotient_rule(b, 3, -1, 2, 5, 1)
    g11.trig_deriv(b, 2, 3, 5)
    g11.higher_deriv(b, 3, 4, -1)
    g11.piecewise_derivative_graph(b, 3, -2, -1, ask_corner=True)
    g11.differentiability_graph(b, "jump", 2)
    g11.tangent_slope_parabola_graph(b, 1, 2, -4, 0)
    g11.jump_graph(b, -3, 1, -2, ask="left")
    g11.derivative_graph_slope_field(b, 2, 1)
    return b


def g11_semi_final():
    b = PhaseBuilder("G11", "semi_final", 1104)
    g11.limit_factor(b, 5, 2)
    g11.limit_table(b, -1)
    g11.asymptote_graph(b, -1, 2, side="right")
    g11.jump_graph(b, 0, 3, -1, ask="left")
    g11.hole_graph(b, -1, 2, 1)
    g11.limit_trig_special(b, 4, 2)
    g11.asymptote_graph(b, 2, -3, side="left")
    g11.limit_conjugate(b, 5, 1)
    g11.continuity_k(b, 2, -1, 3)
    g11.derivative_definition(b, 1, 4, 3)
    g11.power_rule_eval(b, 2, 3, 3)
    g11.motion_velocity(b, 3, -2, 4, 2)
    g11.derivative_notation_meaning(b, 2, -5, 3)
    g11.piecewise_derivative_graph(b, 1, 3, -1)
    g11.differentiability_graph(b, "corner", -2)
    g11.product_rule(b, 4, 1, 2, -3, 0)
    g11.derivative_graph_slope_field(b, 4, 2)
    g11.trig_deriv(b, 5, 2, 1)
    g11.tangent_slope_parabola_graph(b, 2, 0, 0, 2)
    g11.tangent_line_value(b, 2, 3, 1)
    return b


def g11_final():
    b = PhaseBuilder("G11", "final", 1105)
    g11.squeeze_limit(b, 2, 4)
    g11.limit_conjugate(b, 2, 3)
    g11.jump_graph(b, 1, -3, 2, ask="none")
    g11.hole_graph(b, -3, 1, 2)
    g11.asymptote_graph(b, -3, -2, side="left")
    g11.limit_infinity_ratio(b, 12, 6, -4)
    g11.limit_trig_special(b, 6, 4)
    g11.continuity_k(b, -3, 2, 5)
    g11.limit_table(b, 1, 2)
    g11.derivative_definition(b, -2, 1, 4)
    g11.quotient_rule(b, 4, 2, 2, -1, 3)
    g11.product_rule(b, 3, -1, 2, 3, -2)
    g11.higher_deriv(b, 2, 6, 2)
    g11.trig_deriv(b, 3, 4, 6)
    g11.piecewise_derivative_graph(b, -3, 2, 2, ask_corner=True)
    g11.differentiability_graph(b, "hole", -1)
    g11.tangent_slope_parabola_graph(b, 2, 1, -2, 3)
    g11.derivative_graph_slope_field(b, -2, 2)
    g11.tangent_slope_parabola_graph(b, -1, 2, 3, 1)
    g11.tangent_line_value(b, 3, 2, 1)
    return b


# ------------------------------- Grade 12 (Units 1-5) -------------------------------

def g12_elimination():
    b = PhaseBuilder("G12", "elimination", 1201)
    # Unit 1 (3)
    g12.g12_continuity_param(b, 3)
    g12.limit_graph_asymptote(b, 2, 3)
    g12.g12_limit_trig(b, 2, 3)
    # Unit 2 (3)
    g12.g12_limit_definition(b, 1, 2)
    g12.trig_sec_deriv(b, 2, 3)
    g12.g12_product_graph(b, 1)
    # Unit 3 (4)
    g12.chain_poly(b, 2, 1, 3, 2, 1)
    g12.chain_trig_zero(b, 2, 3)
    g12.exp_ln_deriv(b, 2, 3, 4)
    g12.chain_table_graph(b, 2, -4, 2)
    # Unit 4 (4) + Unit 5
    g12.avg_vs_instant(b, 2, 3, 2)
    g12.related_circle(b, 3, 4)
    g12.linearization_root(b, 9, 1)
    g12.related_cone(b, 6, 9, 2)
    g12.fprime_triangle_mvt(b, 10, 3)
    # Unit 5 (5)
    g12.table_extrema(b, 1)
    g12.fprime_sign_graph(b, -2, 0, 3, ask="local_max")
    g12.chart_f_prime_f(b, 1, 2, 5)
    g12.fprime_triangle_mvt(b, 6, 4)
    g12.concavity_graph(b, -3, 0, 5, ask="concave_down")
    return b


def g12_quarter_final():
    b = PhaseBuilder("G12", "quarter_final", 1202)
    # Unit 1 (3)
    g12.g12_continuity_param(b, 5)
    g12.limit_graph_asymptote(b, -1, 2)
    g12.g12_limit_trig(b, 3, 2)
    # Unit 2 (3)
    g12.g12_limit_definition(b, -2, 3)
    g12.trig_sec_deriv(b, 3, 2)
    g12.g12_product_graph(b, 2)
    # Unit 3 (4)
    g12.chain_poly(b, 1, 3, 2, 3, 1)
    g12.chain_exp_eval(b, 2, 1, 4)
    g12.inverse_trig_deriv(b, 3, "arctan")
    g12.chain_table_graph(b, 1, 3, -2)
    # Unit 4 (4) + Unit 5
    g12.motion_cubic(b, 2, -3, 4, 2)
    g12.related_sphere(b, 2, 3)
    g12.linearization_context(b, 4, -1)
    g12.euler_table(b, 1, 0, 1, 1)
    g12.fprime_triangle_mvt(b, 7, 4)
    # Unit 5 (5)
    g12.fprime_sign_graph(b, -3, 1, 4, ask="increasing")
    g12.concavity_graph(b, -2, 1, 4, ask="concave_down")
    g12.mvt_graph(b, 2, 4)
    g12.second_deriv_test_roots(b, 1, 1, 3)
    g12.concavity_graph(b, -1, 2, 5, ask="concave_down")
    return b


def g12_tie_breaker():
    b = PhaseBuilder("G12", "tie_breaker", 1203)
    # Unit 1 (3)
    g12.horizontal_asymptote_graph(b, 2, 3, 1)
    g12.limit_graph_asymptote(b, 3, 5)
    g12.g12_limit_trig(b, 4, 3)
    # Unit 2 (3)
    g12.g12_limit_definition(b, 2, -1)
    g12.g12_product_graph(b, -1)
    g12.trig_sec_deriv(b, 4, 3)
    # Unit 3 (4)
    g12.chain_poly(b, 3, -2, 1, 2, 1)
    g12.chain_table_graph(b, 0, -5, 3)
    g12.implicit_cross(b, 2, 1, 2)
    g12.chain_table_graph(b, -1, 2, -3)
    # Unit 4 (5)
    g12.related_ladder(b, 13, 5, 2)
    g12.related_cone(b, 8, 12, 3)
    g12.linearization_root(b, 16, -1)
    g12.euler_table(b, 1, 1, 0, 1)
    g12.motion_cubic(b, 3, 2, -1, 2)
    # Unit 5 (5)
    g12.fprime_sign_graph(b, -4, -1, 2, ask="local_min_count")
    g12.concavity_graph(b, -1, 2, 5, ask="inflection")
    g12.extreme_value_cubic(b, 6, 2, 3)
    g12.optimization_rect(b, 16, 2)
    g12.concavity_graph(b, 1, 3, 6, ask="concave_down")
    return b


def g12_semi_final():
    b = PhaseBuilder("G12", "semi_final", 1204)
    # Unit 1 (3)
    g12.g12_continuity_param(b, 4)
    g12.limit_graph_asymptote(b, -2, 4)
    g12.g12_limit_trig(b, 5, 4)
    # Unit 2 (3)
    g12.g12_limit_definition(b, 3, -2)
    g12.g12_product_graph(b, 3)
    g12.trig_sec_deriv(b, 2, 5)
    # Unit 3 (4)
    g12.chain_poly(b, 2, 3, -1, 3, 0)
    g12.chain_trig_zero(b, 3, -4)
    g12.exp_ln_deriv(b, 3, 2, -2)
    g12.chain_table_graph(b, 3, -2, 4)
    # Unit 4 (4) + Unit 5
    g12.related_circle(b, 4, 6)
    g12.avg_vs_instant(b, 3, 2, 2)
    g12.linearization_context(b, 5, 1)
    g12.fprime_triangle_mvt(b, 9, 4)
    g12.euler_table(b, 1, 2, 0, 1)
    # Unit 5 (5)
    g12.chart_f_prime_f(b, -1, -3, 7)
    g12.fprime_sign_graph(b, -1, 2, 5, ask="local_max")
    g12.fprime_triangle_mvt(b, 8, 6)
    g12.table_extrema(b, 3)
    g12.mvt_graph(b, 4, 5)
    return b


def g12_final():
    b = PhaseBuilder("G12", "final", 1205)
    # Unit 1 (3)
    g12.horizontal_asymptote_graph(b, 3, -2, 2)
    g12.limit_graph_asymptote(b, 1, 4)
    g12.g12_limit_trig(b, 6, 5)
    # Unit 2 (3)
    g12.g12_limit_definition(b, -3, 4)
    g12.g12_product_graph(b, -2)
    g12.trig_sec_deriv(b, 5, 2)
    # Unit 3 (4)
    g12.chain_poly(b, 2, -3, 4, 3, 1)
    g12.chain_table_graph(b, 0, -3, 2)
    g12.chain_table_graph(b, 2, 4, -3)
    g12.inverse_trig_deriv(b, 2, "arcsin")
    # Unit 4 (4) + Unit 5
    g12.related_ladder(b, 10, 6, 3)
    g12.related_cone(b, 9, 12, 2)
    g12.linearization_root(b, 25, 1)
    g12.fprime_triangle_mvt(b, 11, 6)
    g12.motion_cubic(b, 2, 3, 2, 3)
    # Unit 5 (5)
    g12.concavity_graph(b, -3, 0, 3, ask="concave_down")
    g12.mvt_graph(b, 3, 6)
    g12.extreme_value_cubic(b, 3, 1, 4)
    g12.optimization_rect(b, 18, 3)
    g12.concavity_table(b, -2)
    return b


def sanitize(obj):
    if isinstance(obj, dict):
        return {k: sanitize(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize(v) for v in obj]
    if hasattr(obj, "q") and hasattr(obj, "p"):  # sympy Rational / Integer
        return str(obj)
    return obj


def build(out_path: Path | None = None):
    phases = [
        g11_elimination(), g11_quarter_final(), g11_tie_breaker(),
        g11_semi_final(), g11_final(),
        g12_elimination(), g12_quarter_final(), g12_tie_breaker(),
        g12_semi_final(), g12_final(),
    ]
    all_q = []
    for p in phases:
        assert len(p.questions) == 20, (p.grade, p.stage, len(p.questions))
        n_vis = sum(q["visual"] != "none" for q in p.questions)
        n_graphs = sum(q["visual"] == "function_graph" for q in p.questions)
        assert n_graphs >= 8, (p.grade, p.stage, "function_graph", n_graphs)
        assert dict(Counter(q["correct"] for q in p.questions)) == {"A": 5, "B": 5, "C": 5, "D": 5}
        units = Counter(".".join(q["unit"].split(".")[:1]) for q in p.questions)
        print(f"{p.grade} {p.stage:13s} graphs={n_graphs:2d} visual={n_vis:2d} units={dict(sorted(units.items()))} answers=5/5/5/5")
        all_q.extend(sanitize(q) for q in p.questions)
    assert len(all_q) == 200
    assert len({q["hash"] for q in all_q}) == 200, "Duplicate prompt detected"
    if out_path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(all_q, indent=2, ensure_ascii=False) + "\n")
        print("wrote", out_path)
    return all_q


if __name__ == "__main__":
    build(Path(__file__).resolve().parents[2] / "artifacts" / "m10" / "questions.json")
