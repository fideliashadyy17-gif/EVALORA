#!/usr/bin/env python3
"""
Real-format document fixtures for the AI Assistant document-understanding
acceptance (scripts/e2e-assistant-documents.mjs).

Each file is produced by the standard library an office suite or a scanner
would use — python-docx, python-pptx, openpyxl, reportlab, Pillow — not by a
hand-assembled ZIP, so the server's real parsers (pdfjs, mammoth, xlsx, the
PPTX reader, the scanned-page extractor) meet genuine structure: styles,
tables, several sheets, several slides, a raster-only PDF page.

Every fact in them is INVENTED (Quorvenna, viridomine, Bellamy Quorr…): a
model can only answer correctly by reading the file, never from general
knowledge. manifest.json lists, per file, the question asked and the facts a
faithful answer must contain.

Regenerate (the binaries are committed so CI needs no Python):
  pip install --target /tmp/pylibs python-docx python-pptx openpyxl reportlab pillow
  PYTHONPATH=/tmp/pylibs python3 scripts/fixtures/documents/make-fixtures.py
"""

import io
import json
import os
import sys

from docx import Document
from docx.shared import Pt
from openpyxl import Workbook
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.util import Inches, Pt as PptPt
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
FONT = os.path.join(ROOT, "node_modules", "dejavu-fonts-ttf", "ttf", "DejaVuSans.ttf")
FONT_BOLD = os.path.join(ROOT, "node_modules", "dejavu-fonts-ttf", "ttf", "DejaVuSans-Bold.ttf")
if not os.path.exists(FONT):
    sys.exit(f"missing font {FONT} — run npm install first")

# Deterministic output: fixed metadata timestamps where the libraries allow.
FIXED_DATE = "2026-12-18T08:00:00"


def text_pdf(path: str) -> None:
    pdfmetrics.registerFont(TTFont("DejaVu", FONT))
    pdfmetrics.registerFont(TTFont("DejaVu-Bold", FONT_BOLD))
    c = canvas.Canvas(path, pagesize=A4, invariant=1)
    c.setTitle("Les volcans de l'île de Quorvenna")
    c.setAuthor("Collège de Kelvadore")
    w, h = A4
    y = h - 72
    c.setFont("DejaVu-Bold", 18)
    c.drawString(60, y, "Fiche de cours — Géographie (6e)")
    y -= 30
    c.setFont("DejaVu-Bold", 15)
    c.drawString(60, y, "Les volcans de l'île de Quorvenna")
    y -= 34
    c.setFont("DejaVu", 11.5)
    for line in [
        "L'île de Quorvenna compte trois volcans : le mont Tessalin (2 417 m),",
        "le mont Bravik (1 908 m) et le mont Ulmen (1 266 m).",
        "La dernière éruption du mont Tessalin date de 1794.",
        "La roche typique de l'île, la grivaltine, est une lave refroidie de couleur verte.",
        "Les pentes du mont Bravik sont couvertes de forêts de cèdres d'Orsal.",
        "La volcanologue Ilse Marwick-Dobrena surveille l'île depuis la station de Kelvadore.",
        "",
        "À retenir : un volcan actif peut rester endormi pendant des siècles.",
    ]:
        c.drawString(60, y, line)
        y -= 19
    c.showPage()
    y = h - 72
    c.setFont("DejaVu-Bold", 15)
    c.drawString(60, y, "Exercices")
    y -= 30
    c.setFont("DejaVu", 11.5)
    for line in [
        "1. Classe les trois volcans de Quorvenna du plus haut au plus bas.",
        "2. Quelle est la couleur de la grivaltine ?",
        "3. Depuis quelle station la volcanologue surveille-t-elle l'île ?",
    ]:
        c.drawString(60, y, line)
        y -= 19
    c.showPage()
    c.save()


def render_page(lines, size=(1240, 1754), font_px=40, title_px=44) -> Image.Image:
    """A scanner's page: greyish paper, dark ink, no text layer anywhere."""
    img = Image.new("RGB", size, (246, 244, 238))
    draw = ImageDraw.Draw(img)
    title_font = ImageFont.truetype(FONT_BOLD, title_px)
    body_font = ImageFont.truetype(FONT, font_px)
    y = 140
    for i, line in enumerate(lines):
        font = title_font if i == 0 else body_font
        draw.text((110, y), line, fill=(30, 30, 38), font=font)
        y += (title_px if i == 0 else font_px) + 34
    return img


def scanned_pdf(path: str) -> None:
    page = render_page(
        [
            "Exercices — Les fleuves de Zorbia",
            "",
            "Le fleuve Varnelle mesure 1 284 km.",
            "Il prend sa source dans les monts Celvar",
            "et se jette dans la mer d'Osmira.",
            "",
            "Question : quelle est la longueur",
            "du fleuve Varnelle ?",
        ]
    )
    buf = io.BytesIO()
    page.save(buf, format="PNG", optimize=True)
    buf.seek(0)
    w, h = A4
    c = canvas.Canvas(path, pagesize=A4, invariant=1)
    c.setTitle("Scan 2026-12-18")
    # The page IS the image: exactly what a flatbed scanner produces.
    c.drawImage(ImageReader(buf), 0, 0, width=w, height=h)
    c.showPage()
    c.save()


def docx_file(path: str) -> None:
    doc = Document()
    doc.core_properties.author = "Adjoa Ferreira-Nkemelu"
    doc.core_properties.title = "Séquence 3 — La photosynthèse du kelpin doré"
    doc.add_heading("Séquence 3 — La photosynthèse du kelpin doré", level=1)
    doc.add_paragraph("Niveau : 5e — Sciences de la vie et de la Terre")
    p = doc.add_paragraph()
    p.add_run("Le kelpin doré ").bold = True
    p.add_run("est une algue géante des lagunes de Mirabel. Son pigment principal, la viridomine, capte la lumière bleue.")
    doc.add_paragraph("Rendement mesuré en classe : 37 % de la lumière reçue est convertie en énergie chimique.")
    doc.add_heading("Déroulement", level=2)
    table = doc.add_table(rows=1, cols=2)
    table.style = "Table Grid"
    table.rows[0].cells[0].text = "Étape"
    table.rows[0].cells[1].text = "Durée"
    for step, minutes in [("Observation", "20 min"), ("Expérience au viridoscope", "35 min"), ("Bilan", "15 min")]:
        row = table.add_row().cells
        row[0].text = step
        row[1].text = minutes
    doc.add_heading("Objectifs", level=2)
    for item in [
        "Identifier le pigment qui capte la lumière.",
        "Mesurer un rendement et l'exprimer en pourcentage.",
    ]:
        doc.add_paragraph(item, style="List Bullet")
    doc.add_paragraph("Enseignante : Mme Adjoa Ferreira-Nkemelu").runs[0].font.size = Pt(10)
    doc.save(path)


def xlsx_file(path: str) -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = "Inventaire"
    ws.append(["Réactif", "Quantité (g)", "Armoire", "Fournisseur"])
    for row in [
        ["Sulfate de brendium", 750, "B-12", "Maison Fennick"],
        ["Chlorure de talvane", 320, "C-04", "Ostrava Lab"],
        ["Oxyde de mirelle", 95, "A-01", "Maison Fennick"],
        ["Nitrate de quellium", 480, "B-07", "Delmar & fils"],
    ]:
        ws.append(row)
    orders = wb.create_sheet("Commandes")
    orders.append(["Date", "Réactif", "Quantité (g)"])
    orders.append(["2026-11-03", "Oxyde de mirelle", 200])
    wb.properties.creator = "Laboratoire de sciences"
    wb.save(path)


def pptx_file(path: str) -> None:
    prs = Presentation()
    prs.core_properties.author = "Équipe de mathématiques"
    s1 = prs.slides.add_slide(prs.slide_layouts[0])
    s1.shapes.title.text = "Les fractions au marché d'Ostrélia"
    s1.placeholders[1].text = "CM2 — Mathématiques"
    s2 = prs.slides.add_slide(prs.slide_layouts[1])
    s2.shapes.title.text = "La situation"
    body = s2.placeholders[1].text_frame
    body.text = "Le marchand Bellamy Quorr a 48 melons-lune."
    body.add_paragraph().text = "Il vend les 3/4 de ses melons-lune le matin."
    s3 = prs.slides.add_slide(prs.slide_layouts[5])
    s3.shapes.title.text = "Exercice"
    box = s3.shapes.add_textbox(Inches(1), Inches(2), Inches(8), Inches(2)).text_frame
    box.text = "Combien de melons-lune Bellamy Quorr a-t-il vendus le matin ?"
    box.paragraphs[0].runs[0].font.size = PptPt(24)
    prs.save(path)


def photo_png(path: str) -> None:
    img = Image.new("RGB", (1200, 800), (250, 250, 246))
    draw = ImageDraw.Draw(img)
    draw.rectangle([30, 30, 1170, 770], outline=(120, 120, 120), width=6)
    title = ImageFont.truetype(FONT_BOLD, 56)
    body = ImageFont.truetype(FONT, 48)
    draw.text((80, 80), "Problème du jour", fill=(20, 40, 120), font=title)
    y = 210
    for line in ["Le train de Kestrin part à 8 h 15.", "Le trajet dure 2 h 40.", "À quelle heure arrive-t-il ?"]:
        draw.text((80, y), line, fill=(20, 40, 120), font=body)
        y += 95
    img.save(path, format="PNG", optimize=True)


MANIFEST = [
    {
        "file": "fiche-volcans-quorvenna.pdf",
        "label": "text PDF",
        "kind": "document",
        "mime": "application/pdf",
        "question": "Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?",
        "expect": ["tessalin", "bravik", "ulmen", "2417", "marwick"],
    },
    {
        "file": "scan-fleuves-zorbia.pdf",
        "label": "scanned PDF (image only, no text layer)",
        "kind": "document",
        "mime": "application/pdf",
        "question": "Ce document est un scan. Que dit-il ? Donne la longueur du fleuve et l'endroit où il se jette.",
        "expect": ["varnelle", "1284", "osmira"],
    },
    {
        "file": "sequence-kelpin-dore.docx",
        "label": "DOCX",
        "kind": "document",
        "mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "question": "Résume ce document : quelle plante est étudiée, quel est son pigment et quel rendement a été mesuré ?",
        "expect": ["kelpin", "viridomine", "37"],
    },
    {
        "file": "inventaire-labo-sciences.xlsx",
        "label": "XLSX",
        "kind": "document",
        "mime": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "question": "D'après ce tableur, quel réactif est présent en plus grande quantité, combien de grammes, et dans quelle armoire est-il rangé ?",
        "expect": ["brendium", "750", "b-?12"],
    },
    {
        "file": "diaporama-fractions-ostrelia.pptx",
        "label": "PPTX",
        "kind": "document",
        "mime": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "question": "Résume cette présentation et résous l'exercice qu'elle propose.",
        "expect": ["(bellamy|quorr)", "36"],
    },
    {
        "file": "photo-probleme-kestrin.png",
        "label": "image (photo of a problem)",
        "kind": "image",
        "mime": "image/png",
        "question": "Lis le problème écrit sur cette photo et résous-le.",
        "expect": ["kestrin", "10 ?(h|:) ?55"],
    },
]


def main() -> None:
    text_pdf(os.path.join(HERE, "fiche-volcans-quorvenna.pdf"))
    scanned_pdf(os.path.join(HERE, "scan-fleuves-zorbia.pdf"))
    docx_file(os.path.join(HERE, "sequence-kelpin-dore.docx"))
    xlsx_file(os.path.join(HERE, "inventaire-labo-sciences.xlsx"))
    pptx_file(os.path.join(HERE, "diaporama-fractions-ostrelia.pptx"))
    photo_png(os.path.join(HERE, "photo-probleme-kestrin.png"))
    with open(os.path.join(HERE, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(
            {
                "about": "Invented facts only: a correct answer proves the file was read. "
                "'expect' entries are case/accent-insensitive regexes matched against the reply "
                "after spaces inside numbers are removed (2 417 -> 2417).",
                "files": MANIFEST,
            },
            fh,
            ensure_ascii=False,
            indent=2,
        )
        fh.write("\n")
    for entry in MANIFEST:
        size = os.path.getsize(os.path.join(HERE, entry["file"]))
        print(f"{entry['file']:40s} {size:>8,d} bytes  ({entry['label']})")


if __name__ == "__main__":
    main()
