"""Core helpers for the Grade 11 / Grade 12 AP Calculus AB question bank."""
from __future__ import annotations

import hashlib
import json
import random
import re
from pathlib import Path
from typing import Any

LETTERS = ["A", "B", "C", "D"]


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def rich_doc(text: str) -> dict[str, Any]:
    """Convert `$latex$` inline spans into a RichContent document."""
    parts = re.split(r"(\$[^$]+\$)", text)
    content: list[dict[str, Any]] = []
    for part in parts:
        if not part:
            continue
        if part.startswith("$") and part.endswith("$"):
            content.append({"type": "mathInline", "attrs": {"latex": part[1:-1].strip()}})
        else:
            content.append({"type": "text", "text": part})
    return {"type": "doc", "content": [{"type": "paragraph", "content": content}]}


def with_diagram(prompt: str, spec: dict[str, Any]) -> dict[str, Any]:
    doc = rich_doc(prompt)
    spec = dict(spec)
    spec.setdefault("version", 1)
    doc["content"].append({"type": "assessDiagramBlock", "attrs": {"spec": spec}})
    return doc


def plain(text: str) -> str:
    return text.replace("$", "")


def table_spec(title: str, columns: list[str], rows: list[list[str]]) -> dict[str, Any]:
    return {"kind": "table", "title": title, "columns": columns, "rows": rows}


def graph_spec(
    x_min: float, x_max: float, y_min: float, y_max: float,
    curves: list[dict[str, Any]] | None = None,
    points: list[dict[str, Any]] | None = None,
    asymptotes: list[dict[str, Any]] | None = None,
    xticks: list[float] | None = None, yticks: list[float] | None = None,
    x_label: str = "x", y_label: str = "y", title: str = "",
) -> dict[str, Any]:
    spec: dict[str, Any] = {
        "kind": "function_graph",
        "title": title,
        "xMin": x_min, "xMax": x_max, "yMin": y_min, "yMax": y_max,
        "xLabel": x_label, "yLabel": y_label,
    }
    if curves is not None:
        spec["curves"] = curves
    if points is not None:
        spec["functionPoints"] = points
    if asymptotes is not None:
        spec["asymptotes"] = asymptotes
    if xticks is not None:
        spec["xticks"] = xticks
    if yticks is not None:
        spec["yticks"] = yticks
    return spec


def num(v: float) -> str:
    """Human-friendly exact-looking number string."""
    if abs(v - round(v)) < 1e-9:
        return str(int(round(v)))
    return f"{v:.6g}"


class PhaseBuilder:
    def __init__(self, grade: str, stage: str, seed: int):
        self.grade = grade
        self.stage = stage
        self.rng = random.Random(seed)
        self.letters = LETTERS * 5
        self.rng.shuffle(self.letters)
        self.questions: list[dict[str, Any]] = []
        self.prompts: set[str] = set()

    def add(
        self,
        unit: str,
        topic: str,
        prompt: str,
        correct: str,
        distractors: list[str],
        explanation: str,
        *,
        visual: str = "none",
        spec: dict[str, Any] | None = None,
        difficulty: str = "medium",
        calc: str = "none",
        time_seconds: int = 45,
        check: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        assert len(self.questions) < 20, "Phase already has 20 questions"
        idx = len(self.questions) + 1
        # AP-style paper policy: examination phases allow the graphing calculator
        # only on Part B (Q13-Q20); live competition phases forbid it entirely.
        # `config.calculator` is the per-question switch read by the candidate UI
        # (responseTools.calculatorEnabledFor); `calculator` records the effective
        # policy, while `graph_required` keeps the template's genuine need for a
        # graphing solution.
        eff_calc = phase_calculator(self.stage, idx)
        target = self.letters[len(self.questions)]
        opts = [correct]
        seen = {norm(correct)}
        for d in distractors:
            if norm(d) not in seen and len(opts) < 4:
                opts.append(d)
                seen.add(norm(d))
        # If a curated distractor collided with another, fill with nearby numeric
        # offsets so every item still has four distinct, plausible options.
        if len(opts) < 4:
            import re as _re
            m = _re.search(r"-?\d+(?:/\d+)?", correct)
            from fractions import Fraction
            base = float(Fraction(m.group(0))) if m else 1.0
            for k in (1, -1, 2, -2, 3, -3, 4):
                if len(opts) >= 4:
                    break
                cand = f"${num(base + k)}$"
                if norm(cand) not in seen:
                    opts.append(cand)
                    seen.add(norm(cand))
        assert len(opts) == 4, f"Need 4 options, got {opts}"
        assert norm(prompt) not in self.prompts, f"Duplicate prompt: {prompt}"
        self.prompts.add(norm(prompt))
        # Deterministic shuffle that places correct at target letter.
        others = opts[1:]
        self.rng.shuffle(others)
        ordered = others[:LETTERS.index(target)] + [correct] + others[LETTERS.index(target):]
        q = {
            "ref": f"{self.grade}-{self.stage.upper().replace('_', '')}-{len(self.questions) + 1:02d}",
            "grade": self.grade,
            "stage": self.stage,
            "index": len(self.questions) + 1,
            "unit": unit,
            "topic": topic,
            "prompt": plain(prompt),
            "prompt_doc": with_diagram(prompt, spec) if spec else rich_doc(prompt),
            "options": ordered,
            "option_docs": [rich_doc(o) for o in ordered],
            "correct": target,
            "correct_text": correct,
            "explanation": plain(explanation),
            "explanation_doc": rich_doc(explanation),
            "difficulty": difficulty,
            "visual": visual,
            "calculator": eff_calc,
            "graph_required": calc in ("auto", "graphing"),
            "config": {"calculator": eff_calc != "none"},
            "time_limit_seconds": time_seconds,
            "check": check or {},
            "hash": hashlib.sha256(norm(prompt).encode()).hexdigest()[:16],
        }
        self.questions.append(q)
        return q


def phase_calculator(stage: str, index: int) -> str:
    """AP-style Part A (Q1-12, none) / Part B (Q13-20) for examinations; live quiz none."""
    if stage in ("semi_final", "final"):
        return "none"
    return "none" if index <= 12 else "graphing"
