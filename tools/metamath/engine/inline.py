"""Inline mathematics: tokenise, lay out, draw.

WHY THIS EXISTS
---------------
The papers are dense with fractions, powers, roots and bilingual prose, and
they have to survive being printed as a competition booklet. ReportLab's
built-in paragraph markup has no stacked fractions and no vertical metrics for
superscripts or radicals, so this module implements exactly the subset of
mathematical layout the papers use — and nothing more.

THE MARKUP
----------
    $...$            a math run, mixed freely with prose in one paragraph
    \\frac{a}{b}      stacked fraction on the math axis
    x^{2}  a_{n}     superscript / subscript (braces optional for one char)
    \\sqrt{...}        radical with a rule over the radicand
    \\abs{...}         | … |
    \\text{...}        upright words inside math
    \\, \\  \\;         thin / normal / thick space
    \\pi \\angle \\times \\le \\ge \\ne \\pm \\infty \\cdot \\degree
    \\cup \\cap \\subset \\in \\emptyset \\to \\Rightarrow \\triangle
    \\R \\N \\Z \\Q \\parallel \\perp \\approx \\equiv \\cong

WHY A BOX MODEL
---------------
Every construct returns a Box: a width, an ascent, a descent and a list of
items addressed from the box's own left edge and baseline. Placing a box is
then one shift-and-append, so a fraction inside a superscript inside a radical
composes without any special case. Nothing is ever drawn from a guessed
advance: widths come from pdfmetrics, which means a run cannot overlap its
neighbour even in a proportional face.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import List, Optional, Sequence, Tuple

from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas

from .style import font_for

# ── Glyph substitution ───────────────────────────────────────────────────────
# The serif faces cover every mathematical symbol used except a handful that
# only the sans face carries. Those are re-routed per glyph at draw time so a
# symbol can never come out as .notdef.
SANS_ONLY = set("\u2205\u2245\u211d\u2115\u2124\u211a")

SYMBOLS = {
    "pi": "\u03c0",
    "theta": "\u03b8",
    "alpha": "\u03b1",
    "beta": "\u03b2",
    "gamma": "\u03b3",
    "Delta": "\u0394",
    "Sigma": "\u03a3",
    "mu": "\u03bc",
    "sigma": "\u03c3",
    "degree": "\u00b0",
    "times": "\u00d7",
    "div": "\u00f7",
    "pm": "\u00b1",
    "mp": "\u2213",
    "cdot": "\u00b7",
    "le": "\u2264",
    "ge": "\u2265",
    "ne": "\u2260",
    "approx": "\u2248",
    "equiv": "\u2261",
    "cong": "\u2245",
    "infty": "\u221e",
    "angle": "\u2220",
    "triangle": "\u25b3",
    "square": "\u25a1",
    "cup": "\u222a",
    "cap": "\u2229",
    "mid": "|",
    "bigcup": "\u22c3",
    "bigcap": "\u22c2",
    "subset": "\u2282",
    "nsubseteq": "\u2284",
    "in": "\u2208",
    "notin": "\u2209",
    "emptyset": "\u2205",
    "to": "\u2192",
    "Rightarrow": "\u21d2",
    "Leftrightarrow": "\u21d4",
    "parallel": "\u2225",
    "perp": "\u22a5",
    "sim": "\u223c",
    "R": "\u211d",
    "N": "\u2115",
    "Z": "\u2124",
    "Q": "\u211a",
    "prime": "\u2032",
    "cdots": "\u22ef",
    "ldots": "\u2026",
    "quad": "\u2003",
}

# Keyed by the bare name the tokeniser returns (no backslash), so `\,` and
# `\;` resolve; the escaped-space form `\ ` comes back as the name " ".
SPACES = {",": 0.22, ":": 0.28, ";": 0.35, "!": -0.17, " ": 0.30}
STRUCTURAL = {"frac", "sqrt", "abs", "text", "overline", "textbf"}
# `\mathbb{N}` etc. have no double-struck face in this library; the character
# itself (ℝ, ℕ) is the double-struck glyph, so the command simply names it.
BLACKBOARD = {"R": "\u211d", "N": "\u2115", "Z": "\u2124", "Q": "\u211a", "C": "\u2102"}
FAMILY_ALIASES = {"mathbb": "bb", "mathbf": "bf", "mathrm": "rm", "mathit": "it"}
_NAME_RE = re.compile(r"\\([A-Za-z]+|[,;:! ])")


def _split_command(src: str, i: int) -> Tuple[Optional[str], int]:
    """Read a backslash command at i. Returns (name, next_index)."""
    m = _NAME_RE.match(src, i)
    if not m:
        return None, i + 1
    return m.group(1), m.end()


def has_math(text: str) -> bool:
    return "$" in text


# ── Layout primitives ────────────────────────────────────────────────────────


@dataclass
class Glyph:
    x: float  # offset from box left edge
    text: str
    size: float
    up: float = 0.0  # baseline offset, + is up
    bold: bool = False
    italic: bool = False



@dataclass
class Rule:
    x: float
    width: float
    up: float
    thickness: float = 0.55


@dataclass
class Box:
    width: float = 0.0
    ascent: float = 0.0
    descent: float = 0.0
    glyphs: List[Glyph] = field(default_factory=list)
    rules: List[Rule] = field(default_factory=list)

    def place(self, target: "Box", dx: float, dy: float = 0.0) -> None:
        """Append self into target, offset by (dx, dy)."""
        for g in self.glyphs:
            target.glyphs.append(
                Glyph(dx + g.x, g.text, g.size, g.up + dy, g.bold, g.italic)
            )
        for r in self.rules:
            target.rules.append(Rule(dx + r.x, r.width, r.up + dy, r.thickness))
        target.width = max(target.width, dx + self.width)
        target.ascent = max(target.ascent, dy + self.ascent)
        target.descent = min(target.descent, dy + self.descent)

    def extend(self, target: "Box") -> None:
        """Append self after target's current cursor height is already tracked."""
        self.place(target, target.width, 0.0)


def _ensure_fonts() -> None:
    from .style import register_fonts

    register_fonts()


_UPRIGHT_IN_MATH = set("0123456789+-=<>()[]{}.,:;/|!?%\u2212\u00d7\u00f7\u00b7\u00b1\u2264\u2265\u2260\u2248\u221e\u2202\u222b")

def text_box(
    text: str,
    size: float,
    bold: bool = False,
    italic: bool = False,
    up: float = 0.0,
) -> Box:
    _ensure_fonts()
    b = Box()
    if not text:
        return b
    x = 0.0
    for ch in text:
        font = font_for(ch, bold, italic)
        w = stringWidth(ch, font, size)
        b.glyphs.append(Glyph(x, ch, size, up, bold, italic))
        x += w
    b.width = x
    b.ascent = up + size * 0.76
    b.descent = up - size * 0.27
    return b


# ── Parser + layout ─────────────────────────────────────────────────────────


def _read_group(src: str, i: int) -> Tuple[str, int]:
    """Read {…} at i. Returns (body, index after the closing brace)."""
    if i >= len(src) or src[i] != "{":
        return "", i
    depth = 0
    for j in range(i, len(src)):
        if src[j] == "{":
            depth += 1
        elif src[j] == "}":
            depth -= 1
            if depth == 0:
                return src[i + 1 : j], j + 1
    return src[i + 1 :], len(src)


def _read_arg(src: str, i: int) -> Tuple[str, int]:
    """Read one macro argument: a group, a command, or a single character."""
    if i >= len(src):
        return "", i
    if src[i] == "{":
        return _read_group(src, i)
    if src[i] == "\\":
        name, j = _split_command(src, i)
        return (src[i:j] if name else src[i : i + 2]), j
    return src[i], i + 1


def _script_markup(src: str, size: float, bold: bool, italic: bool) -> Box:
    """Lay out math source, honouring ^ and _ as scripts on the previous atom."""
    out = Box()
    pending: List[str] = []

    def flush() -> Optional[Box]:
        nonlocal pending
        if not pending:
            return None
        chunk = "".join(pending)
        pending = []
        return text_box(chunk, size, bold, italic)

    def attach(base: Optional[Box], sub: str, sup: str) -> None:
        if base is not None:
            base.extend(out)
        if sup:
            s = layout_math(sup, size * 0.66, bold, italic)
            s.place(out, out.width + size * 0.04, size * 0.44)
        if sub:
            s = layout_math(sub, size * 0.66, bold, italic)
            s.place(out, out.width + size * 0.04, -size * 0.20)

    i = 0
    n = len(src)
    while i < n:
        c = src[i]
        if c == "\\":
            name, j = _split_command(src, i)
            if name == "mathbb":
                body, i = _read_arg(src, j)
                pre = flush()
                if pre is not None:
                    pre.extend(out)
                text_box(
                    "".join(BLACKBOARD.get(ch, ch) for ch in body), size, bold, italic
                ).extend(out)
                continue
            if name in ("left", "right", "big", "Big", "bigl", "bigr"):
                # a size hint: keep the delimiter that follows, discard the word
                k = j
                while k < len(src) and src[k].isspace():
                    k += 1
                if k < len(src) and src[k] in "()[]|.\\":
                    if src[k] == "\\":
                        dname, dj = _split_command(src, k)
                        pending.append(SYMBOLS.get(dname, ""))
                        i = dj
                    elif src[k] == ".":          # \left. is an invisible delimiter
                        i = k + 1
                    else:
                        pending.append(src[k])
                        i = k + 1
                    continue
                i = j
                continue
            if name in ("frac", "dfrac", "sqrt", "abs", "text", "overline", "textbf", "mathbf", "mathrm", "mathit"):
                pre = flush()
                if pre is not None:
                    pre.extend(out)
                atom, i = _structural(name, src, j, size, bold, italic)
                atom.extend(out)
                continue
            if name is not None and name in SPACES:
                pre = flush()
                if pre is not None:
                    pre.extend(out)
                out.width += SPACES[name] * size
                i = j
                continue
            if name is not None and name in SYMBOLS:
                pre = flush()
                if pre is not None:
                    pre.extend(out)
                    # a symbol standing between two atoms needs breathing room
                    if name not in SPACES:
                        out.width += size * 0.10
                text_box(SYMBOLS[name], size, bold, italic).extend(out)
                out.width += size * 0.10
                i = j
                continue
            if name is None:
                # A one-character escape such as \$ or \% takes its argument
                # literally: the character is printed, not interpreted.
                pending.append(_literal(src[i + 1 : i + 2]))
                i = i + 2
                continue
            # An unknown multi-letter command stays visible so QA can find it.
            pending.append("\\" + name)
            i = j
            continue
        if c in "^_":
            base = flush()
            sub = sup = ""
            while i < n and src[i] in "^_":
                kind = src[i]
                body, i = _read_arg(src, i + 1)
                if kind == "^":
                    sup = body
                else:
                    sub = body
            attach(base, sub, sup)
            continue
        if c in "+-=\u00b1\u00d7\u00f7\u00b7<>\u2264\u2265\u2260\u2248\u2192\u21d2\u222a\u2229\u2282" and pending and not (
            c == "-" and pending[-1] in "+-=\u00d7\u00f7\u00b7<>=("
        ):
            pre = flush()
            if pre is not None:
                pre.extend(out)
            out.width += size * 0.16
            box = text_box(c, size, bold, italic)
            box.extend(out)
            out.width += size * 0.16
            i += 1
            continue
        if c == "}":  # stray brace from a malformed source: never print it
            i += 1
            continue
        if c == "{":
            body, i = _read_group(src, i)
            pending.append(body)
            continue
        pending.append(c)
        i += 1

    tail = flush()
    if tail is not None:
        tail.extend(out)
    return out


def _structural(
    name: str, src: str, i: int, size: float, bold: bool, italic: bool
) -> Tuple[Box, int]:
    if name in ("frac", "dfrac"):
        num_src, i = _read_arg(src, i)
        den_src, i = _read_arg(src, i)
        return _fraction(num_src, den_src, size, bold, italic), i
    if name == "sqrt":
        body, i = _read_arg(src, i)
        return _radical(body, size, bold, italic), i
    if name == "abs":
        body, i = _read_arg(src, i)
        return _delimited(body, size, bold, italic), i
    if name in ("mathbf", "mathrm", "mathit"):
        body, i = _read_arg(src, i)
        return (
            text_box(
                _unescape(body),
                size,
                bold=(name == "mathbf"),
                italic=(name == "mathit"),
            ),
            i,
        )
    if name == "overline":
        body, i = _read_arg(src, i)
        inner = layout_math(body, size, bold, italic)
        b = Box()
        inner.extend(b)
        b.rules.append(Rule(0.0, inner.width, inner.ascent + size * 0.06, max(0.5, size * 0.05)))
        b.ascent = inner.ascent + size * 0.16
        return b, i
    # \text and \textbf
    body, i = _read_arg(src, i)
    return text_box(_unescape(body), size, bold=(name == "textbf"), italic=False), i


def _unescape(text: str) -> str:
    out = []
    i = 0
    while i < len(text):
        if text[i] == "\\" and i + 1 < len(text):
            name, j = _split_command(text, i)
            if name in SPACES:
                out.append(" " * (1 if SPACES["\\" + name] < 0.3 else 2))
                i = j
                continue
            if name in SYMBOLS:
                out.append(SYMBOLS[name])
                i = j
                continue
            out.append(text[i + 1 : i + 2])
            i += 2
            continue
        out.append(text[i])
        i += 1
    return "".join(out)


def _fraction(num_src: str, den_src: str, size: float, bold: bool, italic: bool) -> Box:
    inner = size * 0.94
    num = layout_math(num_src, inner, bold, italic)
    den = layout_math(den_src, inner, bold, italic)
    pad = size * 0.13
    width = max(num.width, den.width) + 2 * pad
    axis = size * 0.30  # where the bar sits relative to the baseline
    gap = size * 0.15
    b = Box(width=width)
    # `descent` is negative, so subtracting it lifts the numerator clear of the
    # bar by exactly its own ink depth.
    num_base = axis + gap - num.descent
    den_base = axis - gap - den.ascent
    num.place(b, (width - num.width) / 2, num_base)
    b.rules.append(Rule(0.0, width, axis, max(0.52, size * 0.05)))
    den.place(b, (width - den.width) / 2, den_base)
    b.ascent = max(b.ascent, num_base + num.ascent)
    b.descent = min(b.descent, den_base + den.descent)
    return b


def _radical(body_src: str, size: float, bold: bool, italic: bool) -> Box:
    body = layout_math(body_src, size, bold, italic)
    surf = size * 1.18
    sign = text_box("\u221a", surf, False, False)
    b = Box()
    sign.place(b, 0.0, -size * 0.03)
    body_dx = sign.width - size * 0.04
    body.place(b, body_dx, 0.0)
    bar_up = size * 0.60
    b.rules.append(Rule(body_dx, body.width + size * 0.08, bar_up, max(0.5, size * 0.05)))
    b.width = max(b.width, body_dx + body.width + size * 0.06)
    b.ascent = max(b.ascent, bar_up + size * 0.07)
    b.descent = min(b.descent, body.descent)
    return b


def _delimited(body_src: str, size: float, bold: bool, italic: bool) -> Box:
    b = Box()
    text_box("|", size * 1.04, False, False).extend(b)
    layout_math(body_src, size, bold, italic).place(b, b.width, 0.0)
    text_box("|", size * 1.04, False, False).place(b, b.width, 0.0)
    return b


def layout_math(src: str, size: float, bold: bool = False, italic: bool = True) -> Box:
    """Lay out one math string."""
    return _script_markup(src.strip(), size, bold, italic)


# ── Units and paragraphs ─────────────────────────────────────────────────────


@dataclass
class Unit:
    """One unbreakable piece of a paragraph: a word, a formula, or a space."""

    box: Box
    space: bool = False
    math: bool = False


def _literal(ch: str) -> str:
    return {"$": "$", "%": "%", "&": "&", "#": "#", "\u00a7": "\u00a7"}.get(ch, ch)


def _escaped_pair(src: str, i: int) -> bool:
    """True when src[i] opens a one-character escape (\\$ or \\%)."""
    return src[i] == "\\" and i + 1 < len(src) and not src[i + 1].isalpha() and src[i + 1] != " "


def _tokenise_math(src: str, size: float, bold: bool, italic: bool) -> List[Unit]:
    """Split a math run on top-level spaces so lines can break inside it."""
    pieces: List[str] = []
    depth = 0
    cur: List[str] = []
    i = 0
    while i < len(src):
        c = src[i]
        if c == "\\":
            name, j = _split_command(src, i)
            if name == "mathbb":
                body, i = _read_arg(src, j)
                pre = flush()
                if pre is not None:
                    pre.extend(out)
                text_box(
                    "".join(BLACKBOARD.get(ch, ch) for ch in body), size, bold, italic
                ).extend(out)
                continue
            if name in ("left", "right", "big", "Big", "bigl", "bigr"):
                # a size hint: keep the delimiter, discard the word
                k = j
                while k < len(src) and src[k].isspace():
                    k += 1
                if k < len(src) and src[k] == ".":
                    i = k + 1
                    continue
                if k < len(src) and src[k] == "\\":
                    dname, dj = _split_command(src, k)
                    cur.append(SYMBOLS.get(dname, ""))
                    i = dj
                    continue
                if k < len(src):
                    cur.append(src[k])
                    i = k + 1
                    continue
                i = j
                continue
            if name in ("frac", "sqrt", "abs", "text", "overline", "textbf", "mathbf", "mathrm", "mathit"):
                # consume the whole construct, including its groups
                buf = src[i:j]
                k = j
                for _ in range(2 if name in ("frac", "dfrac") else 1):
                    if k < len(src) and src[k] == "{":
                        _, k = _read_group(src, k)
                        buf = src[i:k]
                cur.append(buf)
                i = k
                continue
            cur.append(src[i:j] if name else src[i : i + 2])
            i = j if name else i + 2
            continue
        if c == "{" or c == "(":
            depth += 1
        elif c == "}" or c == ")":
            depth = max(0, depth - 1)
        if c.isspace() and depth == 0 and "".join(cur).strip():
            # a top-level space is where a line may break
            pieces.append("".join(cur))
            cur = []
            i += 1
            continue
        if c.isspace():
            # Inside brackets the run cannot break here, but the space is still
            # part of the mathematics: dropping it glued "\cap B" into "\capB",
            # which is not a known command and printed literally.
            cur.append(" ")
            i += 1
            continue
        cur.append(c)
        i += 1
    if "".join(cur).strip():
        pieces.append("".join(cur))

    units: List[Unit] = []
    for idx, piece in enumerate(pieces):
        if idx:
            units.append(Unit(Box(width=size * 0.28), space=True))
        units.append(Unit(layout_math(piece, size, bold, italic), math=True))
    return units


def _closing_delimiter(text: str, start: int) -> int:
    """Index of the $ that closes a math run opened before `start`, or -1.

    A backslash-escaped dollar inside the run (`\$1.25`) is a literal sign, so
    it must not be taken as the closer: without this, "$\$1.25$" closes after
    the backslash, the rest of the sentence is read as mathematics, and the
    prose after the real closing sign is lost."""
    j = start
    while j < len(text):
        if text[j] == "\\" and j + 1 < len(text):
            j += 2
            continue
        if text[j] == "$":
            return j
        j += 1
    return -1


def tokenise(text: str, size: float, bold: bool = False, italic: bool = False) -> List[Unit]:
    """Turn a mixed prose/math paragraph into breakable units."""
    units: List[Unit] = []
    i = 0
    n = len(text)
    prose: List[str] = []

    def flush_prose() -> None:
        nonlocal prose
        if not prose:
            return
        raw = "".join(prose)
        prose = []
        for part in re.split(r"(\s+)", raw):
            if not part:
                continue
            if part.isspace():
                units.append(Unit(Box(width=stringWidth(" ", "MMText", size)), space=True))
            else:
                units.append(Unit(text_box(part, size, bold, italic)))
        return

    while i < n:
        c = text[i]
        if c == "$":
            end = _closing_delimiter(text, i + 1)
            if end < 0:
                prose.append(text[i:])
                break
            flush_prose()
            body = text[i + 1 : end]
            units.extend(_tokenise_math(body, size, bold, False))
            i = end + 1
            continue
        prose.append(c)
        i += 1
    flush_prose()
    # collapse a space that opens or closes a fragment
    cleaned: List[Unit] = []
    for u in units:
        if u.space and (not cleaned or cleaned[-1].space):
            continue
        cleaned.append(u)
    while cleaned and cleaned[-1].space:
        cleaned.pop()
    return cleaned


def measure(text: str, size: float, bold: bool = False, italic: bool = False) -> float:
    """Width of a mixed run without drawing it — the same metric draw_text uses."""
    return sum(u.box.width for u in tokenise(text, size, bold, italic))


def draw_box(canvas: Canvas, box: Box, x: float, y: float, color) -> None:
    canvas.setFillColor(color)
    for g in box.glyphs:
        if not g.text:
            continue
        # Consecutive characters that resolve to the same face are drawn as one
        # string (so kerning survives); a change of face starts a new string.
        start = 0
        run_font = font_for(g.text[0], g.bold, g.italic)
        cx = x + g.x
        for i in range(1, len(g.text) + 1):
            nxt = font_for(g.text[i], g.bold, g.italic) if i < len(g.text) else None
            if nxt != run_font:
                canvas.setFont(run_font, g.size)
                canvas.drawString(cx, y + g.up, g.text[start:i])
                cx += stringWidth(g.text[start:i], run_font, g.size)
                start = i
                run_font = nxt
    canvas.setStrokeColor(color)
    for r in box.rules:
        canvas.setLineWidth(r.thickness)
        canvas.line(x + r.x, y + r.up, x + r.x + r.width, y + r.up)
    canvas.setFillColor(color)


def draw_text(
    canvas: Canvas,
    text: str,
    size: float,
    x: float,
    y: float,
    color,
    bold: bool = False,
    italic: bool = False,
) -> float:
    """Draw a single-line mixed run on one baseline. Returns progress."""
    units = tokenise(text, size, bold, italic)
    cursor = 0.0
    for u in units:
        draw_box(canvas, u.box, x + cursor, y, color)
        cursor += u.box.width
    return cursor
