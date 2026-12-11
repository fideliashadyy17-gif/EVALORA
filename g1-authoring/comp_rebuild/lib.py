"""Shared model, diagram builders and validators for the Grade 1 / CI
Abacus Mental Math Competition rebuild.

Two independent curricula feed this competition and must never be mixed:

* ``en`` — Grade 1 English Mathematics AOC, submitted by Patience Nwawolo
  (submission 17785358-6528-40ee-aab2-6245ae8508ea).  Topics:
  Numbers up to 50 (place value, number names to 50, before/after/between,
  comparing), Addition up to 20 (adding zero, adding one, number line,
  doubles and single-digit addition), Subtraction within 20 (subtracting zero,
  a number from itself, number line, single digits from two-digit numbers,
  story sums), Shapes and Patterns (same shape, same size, straight and curved
  lines, drawing shapes), Numbers up to 100 (counting in tens, before/after/
  between, comparing).

* ``fr`` — Grade 1 / CI French Mathématiques AOC, submitted by AKODOGBO
  Timothé (submission baacf696-883d-4042-b8f7-91f557ae778b).  The whole
  programme is numbers 0 to 10: writing numbers in figures and in words,
  comparing numbers 0–10, "les nombres de la famille" (number families),
  the number immediately before or after, and addition of numbers 0 to 10.

Every question below is authored inside its own curriculum.  French questions
are not translations of English ones and are never produced from them.
"""
from __future__ import annotations

import re
import unicodedata

LETTERS = "ABCD"

# ---------------------------------------------------------------------------
# Diagram builders — every visual is a data spec drawn as SVG by the app's own
# AssessDiagram / GeometryView renderers.  No raster assets, no external URLs,
# nothing that can rot or depend on a sandbox path.
# ---------------------------------------------------------------------------


def counters(columns, title="", shade_last=False):
    """Columns of counters, drawn exactly as specified.

    ``columns`` is a list of counts.  Used for tens-and-ones, counting,
    equal groups, odd/even pairing — any task where a child counts objects.
    """
    cols = []
    for i, c in enumerate(columns):
        col = {"count": int(c)}
        if shade_last and i == len(columns) - 1:
            col["shade"] = True
        cols.append(col)
    return {
        "version": 1,
        "kind": "shape_pattern",
        "title": title,
        "patterns": [{"label": "", "squares": 0, "columns": cols}],
    }


def counter_groups(groups, title=""):
    """Several labelled groups of counters side by side.

    ``groups`` is a list of ``(label, [counts])``.  Used for comparing groups,
    equal groups and "which has more" tasks.
    """
    pats = []
    for label, columns in groups:
        pats.append({
            "label": label,
            "squares": 0,
            "columns": [{"count": int(c)} for c in columns],
        })
    return {"version": 1, "kind": "shape_pattern", "title": title, "patterns": pats}


def number_line(ticks, max_v, label="", unit=""):
    """A single number line.

    ``ticks`` is a list of ``(value, label)`` drawn at their true positions, so
    the line is mathematically honest rather than decorative.
    """
    return {
        "version": 1,
        "kind": "double_number_line",
        "title": label,
        "lines": [{
            "label": label,
            "unit": unit,
            "max": int(max_v),
            "ticks": [{"at": at, "label": str(lab)} for at, lab in ticks],
        }],
    }


def table(columns, rows, title=""):
    return {"version": 1, "kind": "table", "title": title,
            "columns": list(columns), "rows": [list(r) for r in rows]}


def tape(rows, title=""):
    return {"version": 1, "kind": "tape", "title": title,
            "tapeRows": [{"label": lab,
                          "segments": [{"label": s.get("label", ""),
                                        "span": int(s.get("span", 1)),
                                        "shade": bool(s.get("shade"))}
                                       for s in segs]}
                         for lab, segs in rows]}


# --- shapes: a small geometry primitive set over the app's GeometrySpec ------

_TRI = ((0, 0), (4, 0), (2, 3.2))
_SQUARE = ((0, 0), (3, 0), (3, 3), (0, 3))
_RECT = ((0, 0), (5, 0), (5, 2.4), (0, 2.4))
_RECT2 = ((0, 0), (4, 0), (4, 2.4), (0, 2.4))
_PENT = ((0, 0.9), (1.5, 0), (3.4, 0.7), (2.8, 2.9), (0.55, 2.9))


def _poly_points(shape, dx=0.0, dy=0.0):
    return [{"x": round(x + dx, 3), "y": round(y + dy, 3)} for x, y in shape]


def shape_spec(shapes, title=""):
    """Closed shapes drawn to true proportions.

    ``shapes`` is a list of ``(kind, opts)`` where kind is one of
    ``triangle``, ``square``, ``rectangle``, ``pentagon``, ``circle``.
    An optional ``size`` scales a rectangle so that a long and a short
    rectangle can be compared, and an optional ``shade`` fills the shape.
    """
    pts, polys, circles = [], [], []
    for i, item in enumerate(shapes):
        kind = item[0] if isinstance(item, tuple) else item
        opt = item[1] if isinstance(item, tuple) and len(item) > 1 else {}
        dx = opt.get("dx", i * 6.2)
        dy = opt.get("dy", 0)
        fill = opt.get("fill", "none")
        if kind == "circle":
            r = opt.get("r", 1.6)
            cp, tp = f"c{i}", f"t{i}"
            cx, cy = dx + r, dy + r
            pts.append({"id": cp, "x": round(cx, 3), "y": round(cy, 3),
                        "kind": "free", "label": "", "showLabel": False})
            pts.append({"id": tp, "x": round(cx + r, 3), "y": round(cy, 3),
                        "kind": "free", "label": "", "showLabel": False})
            circles.append({"id": f"k{i}", "center": cp, "through": tp,
                            "label": "", "width": 2})
            continue
        base = {"triangle": _TRI, "square": _SQUARE, "pentagon": _PENT}.get(kind)
        if kind == "rectangle":
            base = _RECT if opt.get("long", True) else _RECT2
        if kind == "square" and opt.get("size"):
            s = opt["size"]
            base = ((0, 0), (s, 0), (s, s), (0, s))
        ids = []
        for j, p in enumerate(_poly_points(base, dx, dy)):
            pid = f"s{i}_{j}"
            ids.append(pid)
            pts.append({"id": pid, "x": p["x"], "y": p["y"],
                        "kind": "free", "label": opt.get("labels", [""] * len(base))[j],
                        "showLabel": bool(opt.get("show_labels"))})
        polys.append({"id": f"p{i}", "points": ids, "label": "", "width": 2,
                      "fill": fill})
    return {
        "version": 1,
        "kind": "geometry",
        "domain": {"xMin": -0.6, "xMax": 30, "yMin": -0.6, "yMax": 8,
                   "gridStep": 1, "showGrid": False, "showAxes": False,
                   "snap": False},
        "points": pts, "lines": [], "circles": circles, "polygons": polys,
        "angles": [], "labels": [], "title": title,
        # The recipe is not part of the drawing; it lets the payload carry a
        # short code instead of the whole construction. build.py strips it
        # before anything is stored.
        "_recipe": [[k, v] for k, v in
                    [(it[0], it[1] if isinstance(it, tuple) and len(it) > 1 else {})
                     for it in shapes]],
    }


# ---------------------------------------------------------------------------
# Item model
# ---------------------------------------------------------------------------

def item(qid, phase, position, lang, aoc, topic, objective, skill, difficulty,
         prompt, options, answer, solution, visual=None, option_docs=None):
    """One competition question.

    ``lang`` is ``en`` or ``fr`` and decides which AOC the item must belong to.
    ``visual`` is the question's diagram spec (most questions have one).
    ``option_docs`` optionally carries a diagram per option, for a question
    where the child must choose a shape.
    """
    return {
        "qid": qid, "phase": phase, "position": position,
        "lang": lang, "aoc": aoc, "topic": topic, "objective": objective,
        "skill": skill, "difficulty": difficulty,
        "prompt": prompt, "options": list(options), "answer": answer,
        "solution": solution, "visual": visual,
        "option_docs": option_docs,
    }


# ---------------------------------------------------------------------------
# Validators
# ---------------------------------------------------------------------------

def _fold(text: str) -> str:
    """Case/accent/punctuation-insensitive form, for duplicate detection."""
    text = unicodedata.normalize("NFD", text or "")
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def validate(items, lang_topics=None):
    """Return a list of problems.  An empty list means the set may be shipped."""
    problems = []
    seen_ids, seen_stems = {}, {}

    for it in items:
        qid = it["qid"]

        # --- identity ---
        if qid in seen_ids:
            problems.append("%s: duplicate question id" % qid)
        seen_ids[qid] = it

        # --- language / AOC consistency ---
        if it["lang"] not in ("en", "fr"):
            problems.append("%s: bad language %r" % (qid, it["lang"]))
        if lang_topics and it["topic"] not in lang_topics.get(it["lang"], ()):
            problems.append("%s: topic %r is not in the %s AOC"
                            % (qid, it["topic"], it["lang"]))
        if it["lang"] == "en" and re.search(r"[éèêàçùôîûœ]", it["prompt"] + " " +
                                            " ".join(it["options"])):
            problems.append("%s: English item contains French accented text" % qid)
        # French items must read as French. Accents are a weak signal — arithmetic
        # prompts ("Combien font 7 + 0 ?") carry none — so check for French
        # function words instead.
        if it["lang"] == "fr":
            fr_words = re.search(r"\b(quel|quelle|quels|combien|est|sont|le|la|les|"
                                 r"un|une|des|de|du|dans|avec|plus|moins|font|"
                                 r"écrit|écrire|vient|après|avant|famille)\b",
                                 it["prompt"].lower())
            if not fr_words:
                problems.append("%s: French item does not read as French" % qid)

        # --- prompt ---
        prompt = (it["prompt"] or "").strip()
        if len(prompt) < 8:
            problems.append("%s: prompt too short" % qid)
        if len(prompt) > 190:
            problems.append("%s: prompt too long for Grade 1 (%d chars)"
                            % (qid, len(prompt)))
        if prompt.count("?") != 1:
            problems.append("%s: prompt must ask exactly one question" % qid)

        # --- stem uniqueness (ignoring the numbers, which are allowed to differ) ---
        shape = re.sub(r"\d+", "#", _fold(prompt))
        # "Combien font 4 + 1 ?" and "Combien font 3 + 3 ?" are different
        # questions in the same legitimate format. Keep the operands so they are
        # not reported as duplicates.
        # _fold drops operators, so detect the arithmetic form on the raw text.
        if re.search(r"\d\s*[+\-=]\s*\d", prompt):
            shape = "%s|%s" % (shape, _fold(prompt))
        if shape in seen_stems:
            problems.append("%s: same stem shape as %s" % (qid, seen_stems[shape]))
        seen_stems.setdefault(shape, qid)

        # --- options ---
        opts = it["options"]
        if len(opts) != 4:
            problems.append("%s: %d options (need 4)" % (qid, len(opts)))
        if len({_fold(o) for o in opts}) != len(opts):
            problems.append("%s: duplicate option" % qid)
        if any(not str(o).strip() for o in opts):
            problems.append("%s: empty option" % qid)
        if it["answer"] not in range(4):
            problems.append("%s: answer index %r out of range 0-3"
                            % (qid, it["answer"]))

        # --- the answer must not be printed in the stem ---
        stem = _fold(prompt)
        correct = _fold(opts[it["answer"]])
        if len(correct) > 2 and re.search(r"\b%s\b" % re.escape(correct), stem):
            problems.append("%s: the correct answer appears in the stem" % qid)

        # --- solution ---
        sol = (it["solution"] or "").strip()
        if len(sol) < 40:
            problems.append("%s: solution too short to teach anything" % qid)
        if correct and len(correct) > 2 and correct not in _fold(sol):
            problems.append("%s: solution never states the correct answer" % qid)

        # --- visual ---
        if it["visual"] is not None:
            v = it["visual"]
            if "kind" not in v:
                problems.append("%s: visual has no kind" % qid)

    return problems


def check_phase_order(items, phase, expect):
    """Verify the mandatory English/French alternation inside one phase.

    ``expect`` is the number of questions the phase must hold.  Question 1 must
    be English, question 2 French, and so on without a break.
    """
    problems = []
    rows = sorted([i for i in items if i["phase"] == phase], key=lambda i: i["position"])
    if len(rows) != expect:
        problems.append("%s: %d questions, expected %d" % (phase, len(rows), expect))
    for k, it in enumerate(rows, start=1):
        if it["position"] != k:
            problems.append("%s: position %d is not %d" % (phase, it["position"], k))
        want = "en" if k % 2 == 1 else "fr"
        if it["lang"] != want:
            problems.append("%s Q%d: language %s, alternation requires %s"
                            % (phase, k, it["lang"], want))
    return problems
