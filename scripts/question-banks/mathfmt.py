"""Light-weight mathematics text handling shared by the item banks and the PDFs.

The banks are authored in a small LaTeX-like subset (`$...$` inline, `$\\frac{a}{b}$`,
`$\\sqrt{x}$`, `^{2}`, `_{n}`, greek letters, `\\times`, `\\le`, ...).  Two consumers
need it:

* the PDF renderer, which typesets a segment in a serif maths face, and
* the validators, which need to know that every delimiter is balanced and that
  no raw LaTeX command leaks onto a candidate paper.
"""
from __future__ import annotations

import re
from typing import List, Tuple

GREEK = {
    "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε",
    "theta": "θ", "lambda": "λ", "mu": "μ", "pi": "π", "rho": "ρ",
    "sigma": "σ", "tau": "τ", "phi": "φ", "omega": "ω", "Delta": "Δ",
    "Omega": "Ω", "Sigma": "Σ", "Pi": "Π",
}

SYMBOLS = {
    "times": "×", "div": "÷", "cdot": "·", "pm": "±", "mp": "∓",
    "le": "≤", "leq": "≤", "ge": "≥", "geq": "≥", "ne": "≠", "neq": "≠",
    "approx": "≈", "equiv": "≡", "infty": "∞", "in": "∈", "notin": "∉",
    "subset": "⊂", "subseteq": "⊆", "cup": "∪", "cap": "∩", "emptyset": "∅",
    "Rightarrow": "⇒", "implies": "⇒", "iff": "⇔", "Leftrightarrow": "⇔",
    "to": "→", "rightarrow": "→", "ldots": "…", "dots": "…", "cdots": "⋯",
    "circ": "°", "degree": "°", "angle": "∠", "triangle": "△", "perp": "⊥",
    "parallel": "∥", "sum": "Σ", "prod": "∏", "sqrt2": "√2", "pmn": "±",
    "therefore": "∴", "because": "∵", "cong": "≅", "sim": "∼",
    "left": "", "right": "", "displaystyle": "", "quad": "  ", "qquad": "    ",
    " ": " ", ",": " ", ";": " ", "!": "", "lvert": "|", "rvert": "|",
    "abs": "|", "vert": "|", "mid": "|", "square": "□",
}

SUPERSCRIPTS = str.maketrans("0123456789+-=()n", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ")
SUBSCRIPT_CHARS = {
    "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆",
    "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "=": "₌", "(": "₍",
    ")": "₎", "n": "ₙ", "k": "ₖ", "m": "ₘ", "i": "ᵢ", "j": "ⱼ", "t": "ₜ",
    "x": "ₓ", "a": "ₐ", "e": "ₑ", "o": "ₒ", "r": "ᵣ", "u": "ᵤ", "v": "ᵥ",
}


def _sup(s: str) -> str:
    return s.translate(SUPERSCRIPTS) if all(c in "0123456789+-=()n" for c in s) else s


def _sub(s: str) -> str:
    if all(c in SUBSCRIPT_CHARS for c in s):
        return "".join(SUBSCRIPT_CHARS[c] for c in s)
    return s


def _frac(num: str, den: str) -> str:
    """A single-glyph fraction where possible, otherwise a/b with a thin slash."""
    simple_num = re.fullmatch(r"-?\d{1,2}", num.strip())
    simple_den = re.fullmatch(r"\d{1,2}", den.strip())
    if simple_num and simple_den:
        pairs = {
            ("1", "2"): "½", ("1", "3"): "⅓", ("2", "3"): "⅔", ("1", "4"): "¼",
            ("3", "4"): "¾", ("1", "5"): "⅕", ("2", "5"): "⅖", ("3", "5"): "⅗",
            ("4", "5"): "⅘", ("1", "6"): "⅙", ("5", "6"): "⅚", ("1", "8"): "⅛",
            ("3", "8"): "⅜", ("5", "8"): "⅝", ("7", "8"): "⅞",
        }
        glyph = pairs.get((num.strip(), den.strip()))
        if glyph:
            return glyph
    return f"{num}⁄{den}"


def _read_group(s: str, i: int) -> Tuple[str, int]:
    """Read one `{...}` group (or a single token) starting after the command."""
    if i < len(s) and s[i] == "{":
        depth = 0
        for j in range(i, len(s)):
            if s[j] == "{":
                depth += 1
            elif s[j] == "}":
                depth -= 1
                if depth == 0:
                    return s[i + 1:j], j + 1
        return s[i + 1:], len(s)
    if i < len(s) and s[i] == "\\":
        m = re.match(r"\\([A-Za-z]+|.)", s[i:])
        if m:
            return m.group(0), i + m.end()
    return (s[i] if i < len(s) else ""), i + 1


def tex_to_unicode(text: str) -> str:
    """Convert the supported LaTeX subset to clean Unicode, preserving maths."""
    out: List[str] = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c == "\\":
            m = re.match(r"\\([A-Za-z]+|.)", text[i:])
            if not m:
                i += 1
                continue
            cmd = m.group(1)
            i += m.end()
            if cmd in ("frac", "dfrac", "tfrac"):
                num, i = _read_group(text, i)
                den, i = _read_group(text, i)
                out.append(_frac(tex_to_unicode(num), tex_to_unicode(den)))
            elif cmd == "sqrt":
                arg, i = _read_group(text, i)
                inner = tex_to_unicode(arg)
                out.append("√" + (f"({inner})" if len(inner) > 1 and not inner.isdigit() else inner))
            elif cmd == "text":
                arg, i = _read_group(text, i)
                out.append(arg)
            elif cmd in ("overline", "bar"):
                arg, i = _read_group(text, i)
                out.append(tex_to_unicode(arg) + "\u0305")
            elif cmd in GREEK:
                out.append(GREEK[cmd])
            elif cmd in SYMBOLS:
                out.append(SYMBOLS[cmd])
            else:
                out.append(cmd)
            continue
        if c in "^_":
            arg, i = _read_group(text, i + 1)
            arg_u = tex_to_unicode(arg)
            out.append(_sup(arg_u) if c == "^" else _sub(arg_u))
            continue
        if c in "{}":
            i += 1
            continue
        if c == "~":
            out.append(" ")
            i += 1
            continue
        out.append(c)
        i += 1
    return "".join(out)


def segments(text: str) -> List[Tuple[str, bool]]:
    """Split into (text, is_math) runs. `$...$` and `$$...$$` both count as maths.

    Unbalanced dollars are treated as literal text; `validate()` reports them, so
    the renderer degrades to readable text instead of dropping content.
    """
    parts: List[Tuple[str, bool]] = []
    if text.count("$") % 2:
        return [(text, False)]
    buf = []
    i = 0
    in_math = False
    while i < len(text):
        c = text[i]
        if c == "$":
            if text.startswith("$$", i):
                i += 2
            else:
                i += 1
            if buf:
                parts.append(("".join(buf), in_math))
                buf = []
            in_math = not in_math
            continue
        buf.append(c)
        i += 1
    if buf:
        parts.append(("".join(buf), in_math))
    return [(tex_to_unicode(t), m) for t, m in parts]


def plain(text: str) -> str:
    """A single Unicode string for search / duplicate detection."""
    return "".join(t for t, _ in segments(text))


#: The renderer understands this subset; anything else must never reach a page.
SUPPORTED = {
    "frac", "dfrac", "tfrac", "sqrt", "text", "overline", "bar", "left", "right",
    "times", "div", "cdot", "pm", "mp", "le", "leq", "ge", "geq", "ne", "neq",
    "approx", "equiv", "infty", "in", "notin", "subset", "subseteq", "cup", "cap",
    "emptyset", "Rightarrow", "implies", "iff", "Leftrightarrow", "to", "rightarrow",
    "ldots", "dots", "cdots", "circ", "degree", "angle", "triangle", "perp", "parallel",
    "sum", "prod", "therefore", "because", "cong", "sim", "abs", "lvert", "rvert",
    "vert", "mid", "quad", "qquad", "displaystyle", "square",
} | set(GREEK)

LATEX_LEAK = re.compile(
    r"\\([A-Za-z]+)"
)


def validate_math(text: str, where: str = "item") -> List[str]:
    errors: List[str] = []
    if text.count("$") % 2:
        errors.append(f"{where}: unbalanced $ delimiters")
    for m in LATEX_LEAK.finditer(text):
        if m.group(1) not in SUPPORTED:
            errors.append(f"{where}: unsupported LaTeX command \\{m.group(1)}")
            break
    if "$$" in text and text.count("$$") % 2:
        errors.append(f"{where}: unbalanced $$ delimiters")
    return errors


def answer_leak(stem: str, option: str) -> bool:
    """True when a *meaningful* option is already spelled out inside the stem.

    Short numeric answers are excluded deliberately: in this programme a stem
    such as "in the number 137, what is the digit 3 worth?" legitimately names
    the digit it asks about, and "which factor of 24 ..." legitimately names 24.
    What must never happen is the *answer phrase* appearing in the stem
    ("... so the answer is 30", "= 24", the finished value in words).  Those
    are caught by the arithmetic check and by the phrase list.
    """
    o = plain(option).strip().lower()
    s = plain(stem).strip().lower()
    if len(o) < 3:
        return False
    if re.fullmatch(r"[-+]?[\d\s.,/]+", o):      # a bare number or interval
        return False
    return re.search(rf"(?<![\w.]){re.escape(o)}(?![\w.])", s) is not None


PHRASES = (
    "the answer is", "the correct answer", "correct option is", "la réponse est",
    "la bonne réponse", "solution is", "the result is therefore", "answer:",
)
