"""SVG figure builders — diagrams support reasoning, never reveal answers."""

from __future__ import annotations

PALETTE = {
    "ink": "#123528",
    "green": "#0b5c3e",
    "mint": "#dff3e8",
    "gold": "#c9962f",
    "paper": "#fbfdf9",
    "line": "#3f6b58",
    "accent": "#b3541f",
    "blue": "#1f5f8b",
}


def dots_grid(rows: list[int], size: int = 15, gap: int = 8) -> str:
    """Grouped dot arrays: rows of circles (counts per row)."""
    w = max(rows) * (size + gap) + gap + 8
    h = len(rows) * (size + gap) + gap + 8
    parts = [
        f'<svg viewBox="0 0 {w} {h}" width="{min(w, 380)}" '
        f'xmlns="http://www.w3.org/2000/svg" role="img">'
    ]
    for r, cnt in enumerate(rows):
        for c in range(cnt):
            cx = gap + 4 + c * (size + gap) + size / 2
            cy = gap + 4 + r * (size + gap) + size / 2
            parts.append(
                f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="{size/2}" '
                f'fill="{PALETTE["mint"]}" stroke="{PALETTE["green"]}" stroke-width="1.6"/>'
            )
    parts.append("</svg>")
    return "".join(parts)


def subitize_dots(n: int, cols: int = 5) -> str:
    """Dice-like arrangement of n pips."""
    size, gap = 18, 10
    rows = (n + cols - 1) // cols
    w = cols * (size + gap) + gap
    h = rows * (size + gap) + gap
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{min(w, 300)}" xmlns="http://www.w3.org/2000/svg">']
    for i in range(n):
        r, c = divmod(i, cols)
        cx = gap + c * (size + gap) + size / 2
        cy = gap + r * (size + gap) + size / 2
        parts.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="{size/2}" fill="{PALETTE["gold"]}" stroke="{PALETTE["ink"]}" stroke-width="1.4"/>')
    parts.append("</svg>")
    return "".join(parts)


def number_line(lo: int, hi: int, step: int = 1, marks: list[int] | None = None,
                labels: dict[int, str] | None = None) -> str:
    """Horizontal number line from lo to hi with tick labels."""
    labels = labels or {}
    marks = marks if marks is not None else list(range(lo, hi + 1, step))
    w, h = 520, 74
    pad = 26
    span = max(hi - lo, 1)
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    y = 44
    parts.append(f'<line x1="{pad}" y1="{y}" x2="{w - pad}" y2="{y}" stroke="{PALETTE["ink"]}" stroke-width="2.4"/>')
    parts.append(f'<polygon points="{w - pad},{y} {w - pad - 10},{y - 5} {w - pad - 10},{y + 5}" fill="{PALETTE["ink"]}"/>')
    for m in marks:
        x = pad + (m - lo) / span * (w - 2 * pad)
        parts.append(f'<line x1="{x:.1f}" y1="{y - 6}" x2="{x:.1f}" y2="{y + 6}" stroke="{PALETTE["ink"]}" stroke-width="2"/>')
        lab = labels.get(m, str(m))
        parts.append(f'<text x="{x:.1f}" y="{y + 24}" font-size="14" text-anchor="middle" fill="{PALETTE["ink"]}" font-family="DejaVu Sans, sans-serif">{lab}</text>')
    parts.append("</svg>")
    return "".join(parts)


SHAPES = {
    "square": '<rect x="6" y="6" width="34" height="34" rx="2"',
    "rectangle": '<rect x="2" y="10" width="42" height="26" rx="2"',
    "circle": '<circle cx="23" cy="23" r="17"',
    "triangle": '<polygon points="23,6 41,40 5,40"',
    "diamond": '<polygon points="23,5 41,23 23,41 5,23"',
    "star": '<polygon points="23,5 28,18 42,18 31,27 35,41 23,32 11,41 15,27 4,18 18,18"',
    "oval": '<ellipse cx="23" cy="23" rx="19" ry="13"',
    "hexagon": '<polygon points="13,7 33,7 42,23 33,39 13,39 4,23"',
}


def shape_strip(shapes: list[str], blank_at: int | None = None,
                colors: list[str] | None = None) -> str:
    """A row of shapes; one slot may be blank (the solver completes it)."""
    n = len(shapes)
    w, h = n * 60 + 10, 58
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{min(w, 460)}" xmlns="http://www.w3.org/2000/svg">']
    for i, s in enumerate(shapes):
        x = 6 + i * 60
        if i == blank_at:
            parts.append(f'<rect x="{x}" y="6" width="46" height="46" fill="none" stroke="{PALETTE["accent"]}" stroke-width="2.4" stroke-dasharray="6 5"/>')
            continue
        col = (colors[i] if colors else PALETTE["green"])
        fill = PALETTE["mint"] if i % 2 == 0 else "#fdf1dc"
        parts.append(f'<g transform="translate({x},6)">{SHAPES[s]} fill="{fill}" stroke="{col}" stroke-width="2.2"/></g>')
    parts.append("</svg>")
    return "".join(parts)


def right_triangle(legs: tuple[str, str], hyp: str = "?",
                   right_at: str = "C") -> str:
    """Right triangle with labelled sides (labels are givens, hyp may be ?)."""
    w, h = 300, 200
    A, B, C = (40, 165), (265, 165), (40, 30)
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    parts.append(f'<polygon points="{A[0]},{A[1]} {B[0]},{B[1]} {C[0]},{C[1]}" fill="{PALETTE["mint"]}" stroke="{PALETTE["ink"]}" stroke-width="2.4"/>')
    # right-angle marker at C? right angle at A (C above A) => angle at (40,165)
    parts.append(f'<polyline points="40,150 55,150 55,165" fill="none" stroke="{PALETTE["ink"]}" stroke-width="2"/>')
    parts.append(f'<text x="150" y="184" font-size="15" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{legs[0]}</text>')
    parts.append(f'<text x="24" y="100" font-size="15" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{legs[1]}</text>')
    parts.append(f'<text x="160" y="90" font-size="15" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["accent"]}">{hyp}</text>')
    parts.append(f'<text x="52" y="160" font-size="13" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{right_at}</text>')
    parts.append("</svg>")
    return "".join(parts)


def thales_figure() -> str:
    """Triangle with a segment parallel to the base (Thales configuration)."""
    w, h = 320, 210
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    A, B, C = (160, 24), (40, 186), (280, 186)
    M, N = (118, 105), (202, 105)
    parts.append(f'<polygon points="{A[0]},{A[1]} {B[0]},{B[1]} {C[0]},{C[1]}" fill="none" stroke="{PALETTE["ink"]}" stroke-width="2.4"/>')
    parts.append(f'<line x1="{M[0]}" y1="{M[1]}" x2="{N[0]}" y2="{N[1]}" stroke="{PALETTE["accent"]}" stroke-width="3"/>')
    for (x, y, lab) in [(A[0], A[1] - 8, "A"), (B[0] - 14, B[1] + 16, "B"), (C[0] + 10, C[1] + 16, "C"),
                        (M[0] - 12, M[1] + 4, "M"), (N[0] + 8, N[1] + 4, "N")]:
        parts.append(f'<text x="{x}" y="{y}" font-size="16" font-family="DejaVu Serif" font-style="italic" fill="{PALETTE["ink"]}">{lab}</text>')
    parts.append(f'<circle cx="{A[0]}" cy="{A[1]}" r="3.4" fill="{PALETTE["ink"]}"/>')
    parts.append(f'<circle cx="{B[0]}" cy="{B[1]}" r="3.4" fill="{PALETTE["ink"]}"/>')
    parts.append(f'<circle cx="{C[0]}" cy="{C[1]}" r="3.4" fill="{PALETTE["ink"]}"/>')
    parts.append("</svg>")
    return "".join(parts)


def venn2(labels: tuple[str, str] = ("A", "B"), numbers: tuple[int, int, int, int] | None = None) -> str:
    """Two-circle Venn. numbers = (onlyA, both, onlyB, outside) if given."""
    w, h = 340, 190
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    parts.append(f'<circle cx="135" cy="100" r="72" fill="{PALETTE["mint"]}" fill-opacity="0.85" stroke="{PALETTE["green"]}" stroke-width="2.4"/>')
    parts.append(f'<circle cx="215" cy="100" r="72" fill="#fdf1dc" fill-opacity="0.85" stroke="{PALETTE["gold"]}" stroke-width="2.4"/>')
    parts.append(f'<text x="88" y="34" font-size="17" font-family="DejaVu Serif" font-style="italic" fill="{PALETTE["green"]}">{labels[0]}</text>')
    parts.append(f'<text x="236" y="34" font-size="17" font-family="DejaVu Serif" font-style="italic" fill="{PALETTE["accent"]}">{labels[1]}</text>')
    if numbers:
        oa, both, ob, out = numbers
        parts.append(f'<text x="96" y="106" font-size="18" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{oa}</text>')
        parts.append(f'<text x="175" y="106" font-size="18" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{both}</text>')
        parts.append(f'<text x="254" y="106" font-size="18" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{ob}</text>')
        parts.append(f'<text x="316" y="176" font-size="18" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{out}</text>')
    parts.append("</svg>")
    return "".join(parts)


def bar_chart(items: list[tuple[str, int]], unit: str = "") -> str:
    """Simple vertical bar chart (data given; the question asks about it)."""
    maxv = max(v for _, v in items) or 1
    n = max(1, len(items))
    bw = max(26, min(56, 300 // n))
    x0, y0 = 44, 24
    w = x0 + 16 + n * (bw + 16) + 12
    h = 210
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{min(w, 520)}" xmlns="http://www.w3.org/2000/svg">']
    axis_h = 140
    parts.append(f'<line x1="{x0}" y1="{y0}" x2="{x0}" y2="{y0 + axis_h + 8}" stroke="{PALETTE["ink"]}" stroke-width="2"/>')
    parts.append(f'<line x1="{x0}" y1="{y0 + axis_h + 8}" x2="{w - 12}" y2="{y0 + axis_h + 8}" stroke="{PALETTE["ink"]}" stroke-width="2"/>')
    for i, (lab, v) in enumerate(items):
        bh = v / maxv * axis_h
        x = x0 + 14 + i * (bw + 16)
        y = y0 + axis_h + 8 - bh
        parts.append(f'<rect x="{x}" y="{y:.1f}" width="{bw}" height="{bh:.1f}" fill="{PALETTE["green"] if i % 2 == 0 else PALETTE["gold"]}" rx="3"/>')
        parts.append(f'<text x="{x + bw / 2}" y="{y0 + axis_h + 26}" font-size="13" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{lab}</text>')
        parts.append(f'<text x="{x + bw / 2}" y="{y - 6:.1f}" font-size="13" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{v}</text>')
    if unit:
        parts.append(f'<text x="{x0 - 34}" y="{y0 + 8}" font-size="12" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{unit}</text>')
    parts.append("</svg>")
    return "".join(parts)


def cube_iso(edge_label: str = "") -> str:
    """Isometric cube outline."""
    w, h = 170, 150
    p = [(40, 55), (120, 55), (120, 125), (40, 125)]
    top = [(60, 30), (140, 30), (120, 55), (40, 55)]
    side = [(120, 55), (140, 30), (140, 100), (120, 125)]
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    parts.append(f'<polygon points="{" ".join(f"{x},{y}" for x, y in top)}" fill="#eaf6ef" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    parts.append(f'<polygon points="{" ".join(f"{x},{y}" for x, y in side)}" fill="#d6ecdf" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    parts.append(f'<rect x="40" y="55" width="80" height="70" fill="{PALETTE["mint"]}" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    if edge_label:
        parts.append(f'<text x="78" y="145" font-size="14" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{edge_label}</text>')
    parts.append("</svg>")
    return "".join(parts)


def cuboid_iso(labels: tuple[str, str, str] = ("", "", "")) -> str:
    """Isometric rectangular box with optional L/W/H labels."""
    w, h = 190, 150
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    parts.append(f'<polygon points="50,50 140,50 160,30 70,30" fill="#eaf6ef" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    parts.append(f'<polygon points="140,50 160,30 160,95 140,115" fill="#d6ecdf" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    parts.append(f'<rect x="50" y="50" width="90" height="65" fill="{PALETTE["mint"]}" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    l, wd, ht = labels
    if l:
        parts.append(f'<text x="95" y="132" font-size="13" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{l}</text>')
    if wd:
        parts.append(f'<text x="166" y="76" font-size="13" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{wd}</text>')
    if ht:
        parts.append(f'<text x="34" y="86" font-size="13" text-anchor="end" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{ht}</text>')
    parts.append("</svg>")
    return "".join(parts)


def cone_iso(labels: tuple[str, str] = ("", "")) -> str:
    """Cone outline with radius and height labels."""
    w, h = 170, 160
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    parts.append(f'<line x1="85" y1="22" x2="40" y2="122" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    parts.append(f'<line x1="85" y1="22" x2="130" y2="122" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    parts.append(f'<ellipse cx="85" cy="122" rx="45" ry="13" fill="#eaf6ef" stroke="{PALETTE["ink"]}" stroke-width="2.2"/>')
    r, ht = labels
    if r:
        parts.append(f'<text x="85" y="146" font-size="13" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{r}</text>')
    if ht:
        parts.append(f'<text x="96" y="74" font-size="13" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{ht}</text>')
    parts.append("</svg>")
    return "".join(parts)


def angle_figure(degs: int, vertex: str = "O", ray_a: str = "A", ray_b: str = "B") -> str:
    """An angle drawn with an arc; the value is given in the stem, not drawn."""
    import math as _m
    w, h = 200, 140
    ox, oy = 40, 118
    L = 130
    ax, ay = ox + L, oy
    theta = _m.radians(min(degs, 150))
    bx, by = ox + L * _m.cos(theta), oy - L * _m.sin(theta)
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    parts.append(f'<line x1="{ox}" y1="{oy}" x2="{ax:.1f}" y2="{ay}" stroke="{PALETTE["ink"]}" stroke-width="2.4"/>')
    parts.append(f'<line x1="{ox}" y1="{oy}" x2="{bx:.1f}" y2="{by:.1f}" stroke="{PALETTE["ink"]}" stroke-width="2.4"/>')
    arc_r = 34
    x1, y1 = ox + arc_r, oy
    x2, y2 = ox + arc_r * _m.cos(theta), oy - arc_r * _m.sin(theta)
    large = 1 if degs > 180 else 0
    parts.append(f'<path d="M {x1:.1f} {y1:.1f} A {arc_r} {arc_r} 0 {large} 0 {x2:.1f} {y2:.1f}" fill="none" stroke="{PALETTE["accent"]}" stroke-width="2.2"/>')
    parts.append(f'<text x="{ox - 12}" y="{oy + 6}" font-size="15" font-family="DejaVu Serif" font-style="italic" fill="{PALETTE["ink"]}">{vertex}</text>')
    parts.append(f'<text x="{ax + 4}" y="{ay + 4}" font-size="15" font-family="DejaVu Serif" font-style="italic" fill="{PALETTE["ink"]}">{ray_a}</text>')
    parts.append(f'<text x="{bx + 4}" y="{by - 4}" font-size="15" font-family="DejaVu Serif" font-style="italic" fill="{PALETTE["ink"]}">{ray_b}</text>')
    parts.append("</svg>")
    return "".join(parts)


def straight_angle_figure(a_deg: int, b_deg: int) -> str:
    """A straight line split into two adjacent angles with values a and b (one may be an expression)."""
    w, h = 340, 130
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    y = 96
    parts.append(f'<line x1="30" y1="{y}" x2="310" y2="{y}" stroke="{PALETTE["ink"]}" stroke-width="2.6"/>')
    parts.append(f'<line x1="170" y1="{y}" x2="240" y2="30" stroke="{PALETTE["ink"]}" stroke-width="2.4"/>')
    parts.append(f'<path d="M 100 {y} A 70 70 0 0 1 122 44" fill="none" stroke="{PALETTE["accent"]}" stroke-width="2.2"/>')
    parts.append(f'<path d="M 240 {y} A 70 70 0 0 0 216 44" fill="none" stroke="{PALETTE["green"]}" stroke-width="2.2"/>')
    parts.append(f'<text x="112" y="{y - 34}" font-size="15" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["accent"]}">{a_deg}°</text>')
    parts.append(f'<text x="228" y="{y - 34}" font-size="15" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["green"]}">{b_deg}°</text>')
    parts.append(f'<circle cx="170" cy="{y}" r="3.6" fill="{PALETTE["ink"]}"/>')
    parts.append("</svg>")
    return "".join(parts)


def flow_diagram(steps: list[str], start: int) -> str:
    """Work-backwards flow: start → operations boxes (used with unknown start)."""
    w = 120 + 130 * len(steps)
    h = 92
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{min(w, 640)}" xmlns="http://www.w3.org/2000/svg">']
    x = 10
    parts.append(f'<rect x="{x}" y="30" width="86" height="34" rx="8" fill="{PALETTE["mint"]}" stroke="{PALETTE["green"]}" stroke-width="2"/>')
    parts.append(f'<text x="{x + 43}" y="52" font-size="15" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">?</text>')
    x += 86
    for s in steps:
        parts.append(f'<line x1="{x}" y1="47" x2="{x + 22}" y2="47" stroke="{PALETTE["ink"]}" stroke-width="2"/>')
        parts.append(f'<polygon points="{x + 22},47 {x + 15},42 {x + 15},52" fill="{PALETTE["ink"]}"/>')
        x += 22
        parts.append(f'<rect x="{x}" y="30" width="104" height="34" rx="8" fill="#fdf1dc" stroke="{PALETTE["gold"]}" stroke-width="2"/>')
        parts.append(f'<text x="{x + 52}" y="52" font-size="14" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{s}</text>')
        x += 104
    parts.append("</svg>")
    return "".join(parts)


def hop_line(lo: int, hi: int, hops: list[tuple[int, int, str]]) -> str:
    """Number line with labelled jump arcs (start, end, label)."""
    fig = number_line(lo, hi, marks=list(range(lo, hi + 1)))
    # overlay arcs by embedding a second svg group — simpler: build custom
    w = 520
    pad = 30
    span = max(hi - lo, 1)
    n = max(1, len(hops))
    top = 2 * (22 + 24 * (n - 1)) + 24  # tallest arc apex + its label
    y = top + 14
    h = y + 40
    parts = [f'<svg viewBox="0 0 {w} {h}" width="{w}" xmlns="http://www.w3.org/2000/svg">']
    parts.append(f'<line x1="{pad}" y1="{y}" x2="{w - pad}" y2="{y}" stroke="{PALETTE["ink"]}" stroke-width="2.4"/>')
    for m in range(lo, hi + 1):
        x = pad + (m - lo) / span * (w - 2 * pad)
        parts.append(f'<line x1="{x:.1f}" y1="{y - 5}" x2="{x:.1f}" y2="{y + 5}" stroke="{PALETTE["ink"]}" stroke-width="1.8"/>')
        parts.append(f'<text x="{x:.1f}" y="{y + 21}" font-size="13" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{m}</text>')
    for i, (a, b, lab) in enumerate(hops):
        x1 = pad + (a - lo) / span * (w - 2 * pad)
        x2 = pad + (b - lo) / span * (w - 2 * pad)
        lift = 22 + i * 24
        mid = (x1 + x2) / 2
        parts.append(f'<path d="M {x1:.1f} {y - 6} Q {mid:.1f} {y - 6 - lift * 2} {x2:.1f} {y - 6}" fill="none" stroke="{PALETTE["accent"]}" stroke-width="2.2"/>')
        parts.append(f'<text x="{mid:.1f}" y="{y - 14 - lift}" font-size="13" text-anchor="middle" font-family="DejaVu Sans" fill="{PALETTE["accent"]}">{lab}</text>')
    parts.append("</svg>")
    return "".join(parts)


def blocks_hundreds(h: int, t: int, o: int) -> str:
    """Place-value blocks: hundreds flats, tens rods, ones cubes — sized to fit."""
    h, t, o = min(h, 9), min(t, 9), min(o, 9)
    flats_right = 12 + (h - 1) * 60 + 52 if h else 12
    rods_right = 12 + (t - 1) * 14 + 8 if t else 12
    ones_x = rods_right + 26
    ones_right = ones_x + (o - 1) * 14 + 8 if o else ones_x
    w = max(flats_right, rods_right, ones_right) + 12
    parts = [f'<svg viewBox="0 0 {w} 150" width="{min(w, 480)}" xmlns="http://www.w3.org/2000/svg">']
    # group labels (the stem states these values; the figure shows the blocks)
    parts.append(f'<text x="12" y="15" font-size="12" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{h} × 100</text>')
    parts.append(f'<text x="12" y="98" font-size="12" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{t} × 10</text>')
    if o or t:
        parts.append(f'<text x="{ones_x}" y="98" font-size="12" font-family="DejaVu Sans" fill="{PALETTE["ink"]}">{o} × 1</text>')
    x = 12
    for _ in range(h):
        parts.append(f'<rect x="{x}" y="24" width="52" height="52" fill="{PALETTE["mint"]}" stroke="{PALETTE["green"]}" stroke-width="2"/>')
        parts.append(f'<line x1="{x}" y1="41" x2="{x + 52}" y2="41" stroke="{PALETTE["green"]}" stroke-width="1.2"/>')
        parts.append(f'<line x1="{x}" y1="58" x2="{x + 52}" y2="58" stroke="{PALETTE["green"]}" stroke-width="1.2"/>')
        parts.append(f'<line x1="{x + 17}" y1="24" x2="{x + 17}" y2="76" stroke="{PALETTE["green"]}" stroke-width="1.2"/>')
        parts.append(f'<line x1="{x + 34}" y1="24" x2="{x + 34}" y2="76" stroke="{PALETTE["green"]}" stroke-width="1.2"/>')
        x += 60
    x = 12
    for _ in range(t):
        parts.append(f'<rect x="{x}" y="104" width="8" height="34" fill="{PALETTE["gold"]}" stroke="{PALETTE["ink"]}" stroke-width="1.4"/>')
        x += 14
    x = ones_x
    for _ in range(o):
        parts.append(f'<rect x="{x}" y="130" width="8" height="8" fill="{PALETTE["accent"]}" stroke="{PALETTE["ink"]}" stroke-width="1.2"/>')
        x += 14
    parts.append("</svg>")
    return "".join(parts)
