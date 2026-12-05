"""Design tokens for the Abacus Mental Math Competition papers.

One source of truth for colour, type and spacing, so every stage of every grade
reads as the same publication. Colours are taken from the EVALORA product
itself (src/app/globals.css) rather than invented, so the papers carry the
platform's own identity onto paper.

TYPE
----
STIX Two Text for prose and STIX Two Math for mathematics — the pairing is
published under the SIL Open Font License (fonts/OFL.txt) and is the same
family used by scientific publishing, so a fraction in a Grade 2 question and a
radical in a Grade 10 final are drawn by the same hand.

STIX Two Text is a variable font. ReportLab cannot address variation axes, so
the build instantiates static weights once and registers those; the script that
did it is recorded in fonts/INSTANCES.md, and the licence travels with them.
"""
from __future__ import annotations

import os
from functools import lru_cache

from reportlab.lib.colors import Color, HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# ── Brand palette — mirrors src/app/globals.css ──────────────────────────────
EVERGREEN_950 = HexColor("#042315")
EVERGREEN_900 = HexColor("#06351f")
EVERGREEN_800 = HexColor("#08472a")
EVERGREEN_700 = HexColor("#0a5c36")
EVERGREEN_600 = HexColor("#14663f")
EVERGREEN_500 = HexColor("#268253")
EVERGREEN_400 = HexColor("#4a9d71")
EVERGREEN_300 = HexColor("#7fbd9b")
EVERGREEN_200 = HexColor("#b2d9c1")
EVERGREEN_100 = HexColor("#d8ecdf")
EVERGREEN_50 = HexColor("#eef7f1")

GOLD_700 = HexColor("#856816")
GOLD_600 = HexColor("#a9861c")
GOLD_500 = HexColor("#c9a227")
GOLD_400 = HexColor("#dcb94a")
GOLD_300 = HexColor("#e2c45c")
GOLD_200 = HexColor("#ecd98f")
GOLD_100 = HexColor("#f5ecc8")
GOLD_50 = HexColor("#fbf7e8")

CREAM = HexColor("#f5f3ec")
PAPER = HexColor("#ffffff")
INK = HexColor("#16241c")
INK_SOFT = HexColor("#46564c")
INK_FAINT = HexColor("#78857c")
RULE = HexColor("#d6d3c4")
RULE_FAINT = HexColor("#e6e3d8")

DANGER = HexColor("#8c2f24")
DANGER_TINT = HexColor("#fbeeec")

# ── Page geometry ────────────────────────────────────────────────────────────
PAGE_W, PAGE_H = A4  # 595.28 × 841.89 pt

MARGIN_OUTER = 20 * mm
MARGIN_TOP = 21 * mm
MARGIN_BOTTOM = 20 * mm
CONTENT_W = PAGE_W - 2 * MARGIN_OUTER

# ── Fonts ────────────────────────────────────────────────────────────────────
_HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.abspath(os.path.join(_HERE, "..", "fonts"))

FONT_FILES = {
    "MMText": "STIXTwoText-Regular.ttf",
    "MMText-SemiBold": "STIXTwoText-SemiBold.ttf",
    "MMText-Bold": "STIXTwoText-Bold.ttf",
    "MMText-Italic": "STIXTwoText-Italic-Regular.ttf",
    "MMText-Italic-SemiBold": "STIXTwoText-Italic-SemiBold.ttf",
    "MMMath": "STIXTwoMath-Regular.ttf",
    # Last-resort fallback for the very few code points STIX does not carry.
    "MMFallback": os.path.join("..", "..", "..", "src", "lib", "pdf-fonts", "DejaVuSans.ttf"),
}

_registered = False
_coverage: dict[str, set[int]] = {}


def register_fonts() -> None:
    """Register the faces and cache their coverage. Idempotent."""
    global _registered
    if _registered:
        return
    from fontTools.ttLib import TTFont as FTFont

    for name, filename in FONT_FILES.items():
        path = filename if os.path.isabs(filename) else os.path.join(FONT_DIR, filename)
        pdfmetrics.registerFont(TTFont(name, path))
        try:
            _coverage[name] = set(FTFont(path).getBestCmap())
        except Exception:  # a subset font without a cmap: treat as uncovered
            _coverage[name] = set()

    from reportlab.pdfbase.pdfmetrics import registerFontFamily

    registerFontFamily(
        "MMText",
        normal="MMText",
        bold="MMText-Bold",
        italic="MMText-Italic",
        boldItalic="MMText-Italic-SemiBold",
    )
    _registered = True


register_fonts()


@lru_cache(maxsize=8192)
def font_for(ch: str, bold: bool, italic: bool) -> str:
    """Resolve the face that can actually draw `ch`, in this order:
    the requested text face, then the math face, then the fallback."""
    base = (
        "MMText-Bold"
        if bold and not italic
        else ("MMText-Italic-SemiBold" if bold else "MMText-Italic")
        if italic and not bold
        else ("MMText-Italic-SemiBold" if (bold and italic) else "MMText")
    )
    if ord(ch) in _coverage.get(base, set()):
        return base
    if ord(ch) in _coverage.get("MMMath", set()):
        return "MMMath"
    if ord(ch) in _coverage.get("MMFallback", set()):
        return "MMFallback"
    return base  # nothing covers it: keep the run's identity for QA to find


def covers(font: str, text: str) -> bool:
    cset = _coverage.get(font, set())
    return all(ord(c) in cset for c in text)


# ── Type scale ───────────────────────────────────────────────────────────────
BODY_SIZE = 10.2
BODY_LEADING = 15.6
SMALL_SIZE = 8.4
TINY_SIZE = 7.2

OPTION_SIZE = 10.2
LIVE_Q_SIZE = 14.5
LIVE_LEADING = 22.0
LIVE_OPTION_SIZE = 12.6


def tint(color: Color, factor: float) -> Color:
    """Blend a colour towards white; 0 = unchanged, 1 = white."""
    return Color(
        color.red + (1 - color.red) * factor,
        color.green + (1 - color.green) * factor,
        color.blue + (1 - color.blue) * factor,
    )


def shade(color: Color, factor: float) -> Color:
    """Blend a colour towards black; 0 = unchanged, 1 = black."""
    return Color(color.red * (1 - factor), color.green * (1 - factor), color.blue * (1 - factor))


def mix(a: Color, b: Color, t: float) -> Color:
    return Color(
        a.red + (b.red - a.red) * t,
        a.green + (b.green - a.green) * t,
        a.blue + (b.blue - a.blue) * t,
    )


# ── Primary-grade illustration palette ──────────────────────────────────────
# Warm, clearly distinguishable fills for Grade 2 and Grade 3. They are chosen
# to stay legible in greyscale printing (different lightness, not just hue).
PRIMARY = {
    "red":    Color(0.839, 0.298, 0.278),
    "amber":  Color(0.949, 0.686, 0.259),
    "green":  Color(0.290, 0.616, 0.400),
    "blue":   Color(0.231, 0.514, 0.729),
    "violet": Color(0.541, 0.435, 0.749),
    "teal":   Color(0.184, 0.639, 0.639),
    "rose":   Color(0.898, 0.478, 0.573),
    "slate":  Color(0.427, 0.478, 0.522),
}
PRIMARY_KEYS = ("red", "amber", "green", "blue", "violet", "teal", "rose", "slate")


def primary(name_or_index):
    """A named fill, or the nth fill in a stable, well-separated order."""
    if isinstance(name_or_index, int):
        return PRIMARY[PRIMARY_KEYS[name_or_index % len(PRIMARY_KEYS)]]
    return PRIMARY[name_or_index]


def lighter(col, f: float = 0.45):
    """Mix a colour toward paper, for fills that must stay quiet."""
    return Color(col.red + (1 - col.red) * f,
                 col.green + (1 - col.green) * f,
                 col.blue + (1 - col.blue) * f)
