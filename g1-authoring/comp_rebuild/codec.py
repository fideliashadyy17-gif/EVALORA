"""Lossless compact encoding of Grade 1 diagram specs.

The SQL console accepts one statement of bounded size, so the rebuild payload
carries each visual as a short code (``C:10,10,10,4``) and expands it back into
the full ``AssessDiagramSpec`` / ``GeometrySpec`` inside the database.

``decode(encode(spec)) == spec`` is asserted for every visual in the bank, so
nothing can be lost or silently altered in the round trip.
"""
from __future__ import annotations

import json

import lib

SHAPES = {
    "TRI": [("triangle", {})],
    "SQR": [("square", {})],
    "CIR": [("circle", {})],
    "REC": [("rectangle", {"long": True})],
    "RECS": [("rectangle", {"long": False})],
    "PEN": [("pentagon", {})],
    "REC2": [("rectangle", {"long": True}), ("rectangle", {"long": False, "dx": 7})],
}


def encode(spec):
    if not spec:
        return ""
    kind = spec["kind"]

    if kind == "shape_pattern":
        pats = spec["patterns"]
        if len(pats) == 1 and not pats[0].get("label"):
            counts = ",".join(str(c["count"]) for c in pats[0]["columns"])
            if spec.get("title"):
                return "CT:%s|%s" % (spec["title"], counts)
            return "C:%s" % counts
        body = ";".join("%s:%s" % (p["label"], ",".join(str(c["count"]) for c in p["columns"]))
                        for p in pats)
        if spec.get("title"):
            return "GT:%s|%s" % (spec["title"], body)
        return "G:%s" % body

    if kind == "double_number_line":
        line = spec["lines"][0]
        ticks = ",".join(str(t["at"]) for t in line["ticks"])
        if spec.get("title"):
            return "LT:%s|%d|%s" % (spec["title"], line["max"], ticks)
        return "L:%d|%s" % (line["max"], ticks)

    if kind == "table":
        cols = ",".join(spec["columns"])
        rows = ";".join(",".join(str(c) for c in r) for r in spec["rows"])
        return "T:%s|%s|%s" % (spec.get("title", ""), cols, rows)

    if kind == "geometry":
        recipe = spec.get("_recipe")
        if recipe is None:
            raise ValueError("geometry spec carries no recipe")
        body = "|".join(k + "~" + json.dumps(o, separators=(",", ":"), sort_keys=True)
                        for k, o in recipe)
        return "S:" + body

    raise ValueError("unencodable kind %r" % kind)


def decode(code):
    if not code:
        return None
    tag, _, rest = code.partition(":")

    if tag == "S":
        recipe = []
        for part in rest.split("|"):
            k, _, opts = part.partition("~")
            recipe.append((k, json.loads(opts)))
        return lib.shape_spec(recipe)

    if tag in ("C", "CT"):
        title, _, counts = rest.rpartition("|") if tag == "CT" else ("", "", rest)
        return lib.counters([int(c) for c in counts.split(",")], title)

    if tag in ("G", "GT"):
        title, _, body = rest.rpartition("|") if tag == "GT" else ("", "", rest)
        groups = []
        for part in body.split(";"):
            label, _, counts = part.partition(":")
            groups.append((label, [int(c) for c in counts.split(",")]))
        return lib.counter_groups(groups, title)

    if tag in ("L", "LT"):
        if tag == "LT":
            title, _, rest = rest.partition("|")
            max_v, _, ticks = rest.partition("|")
        else:
            title = ""
            max_v, _, ticks = rest.partition("|")
        vals = [int(t) for t in ticks.split(",")]
        return lib.number_line([(v, str(v)) for v in vals], int(max_v), title)

    if tag == "T":
        title, _, rest = rest.partition("|")
        cols, _, rows = rest.partition("|")
        return lib.table(cols.split(","),
                         [r.split(",") for r in rows.split(";")],
                         title)

    raise ValueError("bad code %r" % code)


def selftest(items):
    """Prove the encoding is lossless for every visual in the bank."""
    n = 0
    for it in items:
        for spec in [it["visual"]] + list(it["option_docs"] or []):
            if not spec:
                continue
            code = encode(spec)
            back = decode(code)
            if back != spec:
                raise AssertionError("round trip changed %s\n  code=%s\n  %r\n  %r"
                                     % (it["qid"], code, spec, back))
            n += 1
    return n
