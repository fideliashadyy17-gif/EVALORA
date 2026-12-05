"""Reject any math command the renderer would print literally.

`inline.tokenise` keeps an unknown multi-letter command as visible text so a
proof-reader can spot it. That is the right behaviour for the renderer and the
wrong behaviour for a build: a stray \\dfrac reaches a printed page. This walks
every string that ends up on a page and fails if a backslash survives
tokenisation.
"""
import sys

sys.path.insert(0, ".")
from engine import inline  # noqa: E402
from content import grade2, grade3, grade7, grade10  # noqa: E402

MODULES = [("G2", grade2), ("G3", grade3), ("G7", grade7), ("G10", grade10)]


def leaks(text):
    """Return the visible backslashes in `text`, if any.

    The check is on the glyphs the renderer will actually draw, not on the
    source: an unknown command is turned into a glyph for its own backslash,
    so a leak shows up as a character that no printed page should contain.
    """
    if not text:
        return []
    try:
        units = inline.tokenise(str(text), 10.0, False, False)
    except Exception as exc:                          # noqa: BLE001
        return [f"tokenise failed: {exc!r}"]
    bad = []
    for u in units:
        for g in getattr(u.box, "glyphs", ()):
            if g.text == "\\":
                bad.append("".join(x.text for x in u.box.glyphs)[:40])
                break
    return bad


def figure_strings(fig):
    """Every string a figure can draw: captions, cell text, labels, captions of
    nested panels."""
    if fig is None:
        return []
    out = []
    cap = getattr(fig, "caption", None)
    if cap:
        out.append(cap)
    for attr in ("cells", "row_labels", "col_labels", "labels", "parts",
                 "terms", "points", "intervals", "row_caption"):
        val = getattr(fig, attr, None)
        if isinstance(val, (list, tuple)):
            for item in val:
                if isinstance(item, str):
                    out.append(item)
                elif isinstance(item, (list, tuple)):
                    out.extend(str(x) for x in item if isinstance(x, str))
                elif isinstance(item, dict):
                    out.extend(str(x) for x in item.values() if isinstance(x, str))
    for attr in ("only_a", "both", "only_b", "outside", "left_label",
                 "right_label", "u_label", "radius_label", "height_label",
                 "label", "y_label", "row_caption"):
        val = getattr(fig, attr, None)
        if isinstance(val, str) and val:
            out.append(val)
    for attr in ("figures", "items", "panels"):
        val = getattr(fig, attr, None)
        if isinstance(val, (list, tuple)):
            for kid in val:
                out.extend(figure_strings(getattr(kid, "figure", kid)))
        elif val is not None:
            out.extend(figure_strings(getattr(val, "figure", None)))
    return out


def main():
    problems = 0
    checked = 0
    for name, mod in MODULES:
        data = mod.build()
        for stage in ("elim", "qf", "semi", "final"):
            for q in data[stage]:
                fields = [("stem", q.stem), ("solution", q.solution),
                          ("rationale", q.rationale)]
                fields += [(f"option{k}", o) for k, o in enumerate(q.options)]
                fields += [("figure", s) for s in figure_strings(q.figure)]
                for label, text in fields:
                    checked += 1
                    bad = leaks(text)
                    if bad:
                        problems += 1
                        print(f"{name} {stage} Q{q.n} {label}: {bad[:3]}")
                        print(f"    text: {str(text)[:110]}")
    print(f"\n{checked} strings checked, "
          f"{'CLEAN' if problems == 0 else str(problems) + ' LEAKS'}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
