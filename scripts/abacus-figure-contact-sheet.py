#!/usr/bin/env python3
"""Build contact sheets of the Abacus competition figures for visual audit.

One sheet per (class, phase) = 20 figures, 5 columns x 4 rows. Each cell keeps
the figure's aspect ratio and carries the source file name, so a reviewer can
judge every figure and cite the file it came from.

Usage:  python3 scripts/abacus-figure-contact-sheet.py [outdir]
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FIGURES = ROOT / "public" / "abacus-figures"
DEFAULT_OUT = ROOT / "artifacts" / "ws1-figure-audit"

CELL_W, IMG_H, LABEL_H, PAD = 430, 300, 26, 6
COLS, ROWS = 5, 4


def font(size: int) -> ImageFont.ImageFont:
    for candidate in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ):
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def sheet(paths: list[Path], title: str, out: Path) -> None:
    width = COLS * (CELL_W + PAD) + PAD
    height = 46 + ROWS * (IMG_H + LABEL_H + PAD) + PAD
    canvas = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(canvas)
    draw.text((PAD * 2, 12), title, fill="black", font=font(22))
    for index, path in enumerate(paths):
        row, col = divmod(index, COLS)
        x = PAD + col * (CELL_W + PAD)
        y = 46 + row * (IMG_H + LABEL_H + PAD)
        draw.text((x, y), path.name, fill="#444444", font=font(15))
        with Image.open(path) as image:
            image = image.convert("RGB")
            image.thumbnail((CELL_W, IMG_H), Image.LANCZOS)
            canvas.paste(image, (x, y + LABEL_H))
        draw.rectangle([x - 1, y - 1, x + CELL_W, y + LABEL_H + IMG_H], outline="#cccccc")
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, "PNG", optimize=True)
    print(f"{out.relative_to(ROOT)}  {len(paths)} figures  {canvas.size[0]}x{canvas.size[1]}")


def main() -> int:
    outdir = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT_OUT
    files = sorted(FIGURES.glob("*.png"))
    if not files:
        print("no figures found", file=sys.stderr)
        return 1
    groups: dict[str, list[Path]] = {}
    for path in files:
        key = path.stem.rsplit("_q", 1)[0]
        groups.setdefault(key, []).append(path)
    for key in sorted(groups):
        sheet(sorted(groups[key]), key.replace("_", " "), outdir / f"{key}.png")
    print(f"sheets {len(groups)} / figures {len(files)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
