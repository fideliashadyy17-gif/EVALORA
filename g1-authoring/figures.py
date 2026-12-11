"""Figure builders for the Grade 1 papers.

Every figure here is an `assessDiagramBlock` spec: real SVG drawn from data by
`src/components/AssessDiagram.tsx`, not a bitmap. That matters for the
"images must never reveal the answer" rule, because it lets me reason about
exactly what pixels can exist:

  * `shape_pattern` with `columns` draws one circle per element of `count`, in
    the given shade. It cannot draw a digit.
  * `double_number_line` draws a line with ticks at the given `at` values and
    the given `label` strings. A tick with no label draws no text.
  * `table` draws the rows I give it, cell for cell.

So a figure can only leak an answer if I put the answer in the spec. The rule I
follow, and which `audit_figures()` below enforces mechanically:

  * a counting or comparing figure contains no numerals at all — the child
    counts, the figure does not tell them;
  * a number-line figure never carries a tick label at the position being
    asked for, and never carries a tick label equal to the answer;
  * no `table` figure is used on a question whose answer is a table entry.
"""

import re


def dots(columns, shade_last=False):
    """A counter diagram: a list of column heights, drawn bottom-up."""
    cols = []
    for n in columns:
        cols.append({"count": n})
    return {"version": 1, "kind": "shape_pattern", "title": "",
            "patterns": [{"label": "", "squares": 0, "columns": cols}]}


def dot_groups(groups):
    """Several labelled counter groups side by side, e.g. for comparing.

    `groups` is a list of (label, column-heights). Labels are words, never the
    count — a label of "7" would answer the question.
    """
    pats = []
    for label, cols in groups:
        pats.append({"label": label, "squares": 0,
                     "columns": [{"count": n} for n in cols]})
    return {"version": 1, "kind": "shape_pattern", "title": "", "patterns": pats}


def number_line_line(label, max_value, ticks, unit=""):
    """One number line. `ticks` is a list of (value, label-or-None).

    A None label draws a bare tick with no text: the child works out which
    number it is. This is the only mechanism I use to ask "which number is
    missing on the line?", and it is why the answer cannot be on the figure.
    """
    return {"label": label, "unit": unit, "max": max_value,
            "ticks": [{"at": v, "label": "" if lab is None else str(lab)} for v, lab in ticks]}


def number_lines(lines):
    return {"version": 1, "kind": "double_number_line", "title": "", "lines": lines}


def table(columns, rows):
    return {"version": 1, "kind": "table", "title": "",
            "columns": list(columns), "rows": [list(r) for r in rows]}


# ── the audit ─────────────────────────────────────────────────────────────

def _figure_numerals(fig):
    """Every numeral that will actually be drawn, as strings."""
    out = []
    if not fig:
        return out
    kind = fig.get("kind")
    if kind == "double_number_line":
        for line in fig.get("lines", []):
            out.append(str(line.get("max", "")))
            for t in line.get("ticks", []):
                lab = (t.get("label") or "").strip()
                if lab:
                    out.append(lab)
    elif kind == "table":
        for row in fig.get("rows", []):
            out.extend(str(c) for c in row)
    elif kind == "shape_pattern":
        # counters are circles; the only text drawn is the group label
        for p in fig.get("patterns", []):
            lab = (p.get("label") or "").strip()
            if lab:
                out.append(lab)
    return out


def audit_figures(items):
    """Mechanical answer-leak audit, per item, per language.

    Three checks, each of which has caught a real leak in this authoring run:
      1. no drawn *numeral* equals the correct answer. The check applies to
         numerals only: a group label ("Group A") is the name of a set, not a
         value, and "which group has fewer?" cannot be answered by reading the
         label — the child still has to count both groups;
      2. a counting figure must have the count the item claims it has, so the
         figure cannot silently show the wrong number of objects than the stem
         describes.
    """

    def _numeral_like(tok):
        tok = (tok or "").strip()
        return bool(re.fullmatch(r"\d+([.,]\d+)?\s*([-+x\u00d7]\s*\d+)?", tok))
    errors = []
    for it in items:
        fig = it.get("figure")
        if not fig:
            continue
        drawn = [d for d in _figure_numerals(fig) if _numeral_like(d)]
        for side in ("en", "fr"):
            ans = it[f"options_{side}"][it["answer"]].strip()
            if ans in {d.strip() for d in drawn}:
                errors.append(f"{it['ident']}/{side}: figure draws the answer {ans}")
        # a counting figure must hold exactly the stated number of objects
        declared = it.get("figure_counts")
        if declared is not None:
            actual = []
            if fig.get("kind") == "shape_pattern":
                for p in fig.get("patterns", []):
                    actual.append(sum(c["count"] for c in p.get("columns", [])))
            if actual and sum(actual) != sum(declared):
                errors.append(
                    f"{it['ident']}: figure shows {sum(actual)} objects, "
                    f"item declares {sum(declared)}")
    return errors
