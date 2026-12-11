"""Assemble a bank into a premium PDF.

The builder takes a *bank* (see model.py) plus its metadata and produces:

    Cover  →  How to use  →  Questions  →  Answer key  →  Worked solutions

For a bilingual bank the same four-part sequence is repeated for each language,
each part opened by a divider page and finishing on a fresh page, with the
part's label in the footer of every page it owns.

Question numbers are global across the document (they appear in the key and in
the solutions, so they must be unambiguous); the AOC tag next to each question
lets a teacher see, at a glance, which strand the item assesses.
"""
from __future__ import annotations

from pathlib import Path
from typing import Dict, List, Sequence, Tuple

from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import (
    CondPageBreak,
    Flowable,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

import model
import pdfkit as pk

COPY = {
    "en": {
        "how_title": "How to use this bank",
        "how": [
            "This bank contains {n} original multiple-choice questions written for the "
            "{grade} competition programme. Every question stays inside the Areas of "
            "Concentration approved for this class; nothing outside that scope has been added.",
            "Work through the questions in order. The items are arranged in bands of "
            "increasing demand — <b>Foundation</b>, <b>Development</b> and "
            "<b>Competition</b> — so that practice can start comfortably and finish at "
            "the level of a final round.",
            "Attempt each question without a calculator, then mark it with the answer key "
            "at the back. For every question the solutions section gives a full, "
            "reasoned working and names the skill being assessed, so a wrong answer "
            "becomes a lesson rather than a lost mark.",
            "Diagrams are part of the question: where a figure is given, the information "
            "it carries is needed. Read the labels and units carefully before answering.",
        ],
        "questions": "Questions",
        "key": "Answer key",
        "solutions": "Worked solutions",
        "band_intro": {
            "easy": "Foundation",
            "medium": "Development",
            "hard": "Competition",
            "competition": "Competition",
        },
        "band_blurb": {
            "easy": "Warm-up and fluency: the core skill, applied cleanly.",
            "medium": "Development: two steps, a reading of the diagram, or a choice of method.",
            "hard": "Competition: sustained reasoning, and a distractor for every common slip.",
            "competition": "Competition: the demands of a final round — synthesis, precision, time.",
        },
        "questions_blurb": "Complete every question before turning to the key.",
        "key_blurb": "Mark the paper; the worked solutions follow.",
        "solutions_blurb": "Each solution names the skill it assesses.",
        "answer_word": "Answer",
        "key_short": "Key",
        "key_dist": "Distribution of correct options —",
        "key_letters": "A B C D →",
        "key_dist_note": "No positional pattern rewards guessing.",
        "contents": "Contents",
        "order_title": "How the questions are ordered",
        "skill_word": "Skill assessed",
        "part_label": "Part {i} — English",
    },
    "fr": {
        "how_title": "Comment utiliser ce recueil",
        "how": [
            "Ce recueil contient {n} questions originales à choix multiple, rédigées pour "
            "le programme de compétition de {grade}. Chaque question reste strictement "
            "dans les domaines de concentration approuvés pour cette classe ; aucun "
            "contenu hors de ce périmètre n’a été ajouté.",
            "Parcourez les questions dans l’ordre. Les exercices sont organisés en bandes "
            "de difficulté croissante — <b>Consolidation</b>, <b>Approfondissement</b> et "
            "<b>Compétition</b> — afin que l’entraînement commence en confiance et se "
            "termine au niveau d’une finale.",
            "Traitez chaque question sans calculatrice, puis corrigez-la à l’aide du "
            "corrigé placé en fin de document. Pour chaque question, la partie "
            "« solutions détaillées » donne un raisonnement complet et nomme la "
            "compétence évaluée : une erreur devient alors un apprentissage.",
            "Les figures font partie de l’énoncé : lorsqu’un schéma est donné, "
            "l’information qu’il porte est nécessaire. Lisez attentivement les "
            "étiquettes et les unités avant de répondre.",
        ],
        "questions": "Questions",
        "key": "Corrigé",
        "solutions": "Solutions détaillées",
        "band_intro": {
            "easy": "Consolidation",
            "medium": "Approfondissement",
            "hard": "Compétition",
            "competition": "Compétition",
        },
        "band_blurb": {
            "easy": "Mise en route : la compétence de base, appliquée proprement.",
            "medium": "Approfondissement : deux étapes, une lecture du schéma ou un choix de méthode.",
            "hard": "Compétition : raisonnement soutenu et un distracteur pour chaque erreur fréquente.",
            "competition": "Compétition : les exigences d’une finale — synthèse, précision, rapidité.",
        },
        "questions_blurb": "Traitez toutes les questions avant de consulter le corrigé.",
        "key_blurb": "Corrigez la copie ; les solutions détaillées suivent.",
        "solutions_blurb": "Chaque solution nomme la compétence évaluée.",
        "answer_word": "Réponse",
        "key_short": "Rép.",
        "key_dist": "Répartition des bonnes réponses :",
        "key_letters": "A, B, C, D →",
        "key_dist_note": "Aucune régularité de position ne permet de deviner.",
        "contents": "Sommaire",
        "order_title": "Comment les questions sont organisées",
        "skill_word": "Compétence évaluée",
        "part_label": "Partie {i} — Français",
    },
}

BAND_ORDER = ["easy", "medium", "hard", "competition"]


def _band_of(difficulty: str) -> str:
    return difficulty if difficulty in BAND_ORDER else "hard"


def build_bank_pdf(bank: Dict, out_path: Path, meta: pk.DocMeta) -> Dict:
    """Build the PDF, then rebuild once so the contents page carries real numbers."""
    first = _build(bank, out_path, meta, page_map={})
    second = _build(bank, out_path, meta, page_map=first["page_map"])
    return {"pages": second["pages"], "path": str(out_path), "page_map": second["page_map"]}


def _build(bank: Dict, out_path: Path, meta: pk.DocMeta, page_map: Dict[str, int]) -> Dict:
    pk.register_fonts()
    st = pk.styles()

    sections: List[Tuple[str, Dict]] = bank["sections"]  # [(lang, bank_part)]
    numbered: Dict[str, List[Dict]] = {}
    counter = 0
    band_rank = {band: i for i, band in enumerate(BAND_ORDER)}
    for lang, part in sections:
        lst = []
        # The paper always runs Consolidation → Development → Competition.
        #
        # A bank that supplies short topic labels (the new Grade 5 French
        # volume) also asks for interleaving: within a band the items are
        # ordered by skill, so the paper never prints four versions of the same
        # drill back to back, which is what plain source order produces.
        # Banks published without those labels keep their exact original order.
        short = part.get("short_aoc") or {}
        if short:
            ordered = []
            by_band: Dict[str, List[Dict]] = {}
            for it in part["items"]:
                by_band.setdefault(_band_of(it["difficulty"]), []).append(it)
            for band in BAND_ORDER:
                group = by_band.get(band, [])
                if not group:
                    continue
                # round-robin across skills: take one item from each skill in
                # turn, so the same drill never appears twice running
                queues: Dict[str, List[Dict]] = {}
                for it in group:
                    queues.setdefault(str(it["skill"]), []).append(it)
                while any(queues.values()):
                    for key in list(queues):
                        if queues[key]:
                            ordered.append(queues[key].pop(0))
        else:
            ordered = sorted(part["items"],
                             key=lambda it: band_rank[_band_of(it["difficulty"])])
        for it in ordered:
            counter += 1
            it = dict(it)
            it["_number"] = counter
            it["_short_aoc"] = short
            lst.append(it)
        numbered[lang] = lst

    doc = pk.BankDocTemplate(str(out_path), meta, parts=[])
    doc.footer_by_part = {}
    doc.current_part = ""
    doc.allowSplitting = 1

    story: List = []
    # ── cover ───────────────────────────────────────────────────────────
    first_lang = sections[0][0]
    language_note = bank["language_label"]
    counts = {"items": [x for lst in numbered.values() for x in lst]}
    story.append(NextPageTemplate("cover"))
    story += pk.cover_block(
        meta, st, language_note, counts, bank["aocs"],
        part_note=bank.get("cover_note", ""), chrome=meta.chrome,
    )
    if len(bank["aocs"]) > 6:
        # long AOC lists fill the cover: the contents get their own page
        story.append(PageBreak())
        story.append(Spacer(1, 16 * mm))
    else:
        story.append(Spacer(1, 8 * mm))
    story += _contents(bank, sections, numbered, st, page_map, meta.chrome)
    story.append(Spacer(1, 10 * mm))
    story.append(Paragraph(
        '<font color="#6b7d72" size="8.6">Original questions written for EVALORA. '
        'Answer key and full solutions are deliberately placed after the questions.</font>'
        if meta.chrome == "en" else
        '<font color="#6b7d72" size="8.6">Questions originales rédigées pour EVALORA. '
        'Le corrigé et les solutions détaillées sont volontairement placés après les '
        'questions.</font>',
        st["small"]))
    if len(bank["aocs"]) > 6:
        first = COPY[sections[0][0]]
        story.append(Spacer(1, 14 * mm))
        story.append(Paragraph(
            f'<font name="DV-Sans-Bold" color="#0a5c36">{first["order_title"]}</font>',
            st["body"]))
        story.append(Spacer(1, 3 * mm))
        seen = set()
        for band in BAND_ORDER:
            name = first["band_intro"][band]
            if name in seen:
                continue
            seen.add(name)
            story.append(Paragraph(
                f'<font name="DV-Sans-Bold" color="#0a5c36">{name}</font> — '
                f'{first["band_blurb"][band]}', st["small"]))
            story.append(Spacer(1, 2 * mm))
    if any(part.get("layout") == "flowed" for _, part in sections):
        # switch template *before* the break: NextPageTemplate only takes
        # effect on the following page, so setting it inside the loop below
        # would leave the part header on the cover's margin-less frame
        story.append(NextPageTemplate("body"))
    story.append(PageBreak())

    # ── parts ───────────────────────────────────────────────────────────
    for index, (lang, part) in enumerate(sections):
        copy = COPY[lang]
        items = numbered[lang]
        if len(sections) > 1:
            doc.footer_by_part[lang] = copy["part_label"].format(i=index + 1)

        story.append(NextPageTemplate("body"))
        story.append(_SetPart(lang))
        story += _part_header(index, lang, copy, meta, part, st)
        story += _how_to_use(copy, st, len(items), meta.class_grade)
        story.append(PageBreak())
        story += _questions_section(copy, st, items, lang,
                                    flowed=part.get("layout") == "flowed")
        story.append(PageBreak())
        story += _key_section(copy, st, items, lang)
        story.append(PageBreak())
        story += _solutions_section(copy, st, items, lang,
                                    gap_mm=2.6 if part.get("layout") == "flowed" else 3.4)
        if index < len(sections) - 1:
            story.append(PageBreak())

    doc.build(story)
    return {"pages": doc.page, "path": str(out_path), "page_map": doc.page_map}


class _SetPart(Flowable):
    """Zero-height marker that records which part the following pages belong to."""

    def __init__(self, key: str):
        super().__init__()
        self.key = key

    def wrap(self, aw, ah):
        return 0, 0

    def draw(self):
        doc = self.canv._doctemplate
        doc.current_part = self.key


def _contents(bank: Dict, sections, numbered, st: Dict, page_map: Dict[str, int],
              meta_chrome: str = "en") -> List:
    rows = []
    for index, (lang, part) in enumerate(sections):
        copy = COPY[lang]
        label = "English" if lang == "en" else "Français"
        part_no = index + 1
        for key, name in (("questions", copy["questions"]), ("key", copy["key"]),
                          ("solutions", copy["solutions"])):
            anchor = f"{lang}:{key}"
            page = page_map.get(anchor)
            rows.append([
                Paragraph(f'<font name="DV-Sans-Bold" color="#0a5c36">'
                          f'{"Partie" if lang == "fr" else "Part"} {part_no}</font>'
                          if key == "questions" else "", st["toc"]),
                Paragraph(f'{label} — {name}', st["toc"]),
                Paragraph(f'{page}' if page else "—", st["toc"]),
            ])
    t = Table(rows, colWidths=[20 * mm, 140 * mm, 14 * mm])
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (2, 0), (2, -1), "RIGHT"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.3, pk.RULE),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ]))
    # the contents heading belongs to the document furniture (chrome) in the
    # new Grade 5 French volume, and to the part language in the published banks
    title = ("Sommaire" if meta_chrome == "fr"
             else COPY.get(sections[0][0], COPY["en"]).get("contents", "Contents"))
    out = [pk.Bookmark(title, 0), Spacer(1, 4 * mm),
           Paragraph(title, st["h2"]), Spacer(1, 2 * mm), t]
    return out


def _part_header(index: int, lang: str, copy: Dict, meta: pk.DocMeta, part: Dict, st: Dict):
    out: List = []
    out.append(pk.SectionBanner(
        f"Partie {index + 1} — {lang.upper()}" if len(copy) and index >= 0 else "",
        "English section" if lang == "en" else "Section française",
        f"{meta.class_grade} · {meta.class_label} · "
        + ("Mathematical reasoning in English" if lang == "en" else "Raisonnement mathématique en français"),
    ))
    out.append(Spacer(1, 8 * mm))
    out.append(Paragraph(meta.title.replace("\n", " — "), st["h1"]))
    out.append(Spacer(1, 2 * mm))
    out.append(Paragraph(
        f'<font color="#6b7d72">{meta.subtitle}</font>', st["body"]))
    out.append(Spacer(1, 6 * mm))
    return out


def _how_to_use(copy: Dict, st: Dict, n: int, grade: str) -> List:
    out: List = [Paragraph(copy["how_title"], st["h2"])]
    for para in copy["how"]:
        out.append(Paragraph(para.format(n=n, grade=grade), st["body"]))
        out.append(Spacer(1, 2.6 * mm))
    return out


def _questions_section(copy: Dict, st: Dict, items: Sequence[Dict], lang: str = "en",
                       flowed: bool = False) -> List:
    out: List = [pk.Bookmark(copy["questions"], 0, f"{lang}:questions"),
                 pk.SectionBanner("", copy["questions"], copy["questions_blurb"])]
    out.append(Spacer(1, 5 * mm))
    current_band = None
    for it in items:
        band = _band_of(it["difficulty"])
        if band != current_band:
            current_band = band
            out.append(CondPageBreak(60 * mm))
            out.append(Spacer(1, 3 * mm))
            out.append(pk.Rule(1, 0.6, pk.RULE, 2))
            out.append(pk.Bookmark(copy["band_intro"][band], 1))
            out.append(Paragraph(
                f'{copy["band_intro"][band]}', st["h2"]))
            out.append(Paragraph(copy["band_blurb"][band], st["small"]))
            out.append(Spacer(1, 3 * mm))
        # only the interleaved edition (which supplies short topic labels)
        # takes the stricter figure pagination; the published banks keep their
        # exact existing layout
        if it.get("figure") and it.get("_short_aoc"):
            # a figure must stay with its stem and options: asking for enough
            # room prevents the stem being stranded at the foot of a page with
            # its diagram and choices overleaf
            out.append(Spacer(0, 0))
            out.append(CondPageBreak(128 * mm))
            block = pk.question_flowables(it["_number"], it, st, figure_mm=104)
            out.append(KeepTogether(block))
        elif flowed:
            # KeepTogether below already guarantees that a stem never separates
            # from its options, so this reserve only needs to be small.  A large
            # reserve (46 mm was used before) pushed a question to the next page
            # whenever 45 mm happened to remain, printing a hole at the foot of
            # an otherwise well-filled page.
            out.append(CondPageBreak(12 * mm))
            keep = pk.question_flowables(it["_number"], it, st, figure_mm=104,
                                         gap_mm=None)
            out.append(KeepTogether(keep))
            out.append(Spacer(1, 6.2 * mm))
        else:
            # unchanged path: the published English grade 5 volume keeps its
            # exact existing layout and file bytes
            out.append(CondPageBreak(46 * mm))
            out += pk.question_flowables(it["_number"], it, st, figure_mm=104)
    return out


def _key_section(copy: Dict, st: Dict, items: Sequence[Dict], lang: str = "en") -> List:
    out: List = [pk.Bookmark(copy["key"], 0, f"{lang}:key"),
                 pk.SectionBanner("", copy["key"], copy["key_blurb"])]
    out.append(Spacer(1, 6 * mm))
    # "Rép." is wider than "Key"; a slightly wider answer column keeps the
    # header on one line in the French volume
    out += pk.key_table(items, st, key_label=copy["key_short"],
                        answer_ratio=0.52 if lang == "fr" else 0.40)
    out.append(Spacer(1, 6 * mm))
    dist = model.answer_distribution(items)
    out.append(Paragraph(
        f'<font color="#6b7d72">{copy["key_dist"]} '
        f'{copy["key_letters"]} {dist["A"]} · {dist["B"]} · {dist["C"]} · {dist["D"]}. '
        f'{copy["key_dist_note"]}</font>', st["small"]))
    return out


def _solutions_section(copy: Dict, st: Dict, items: Sequence[Dict], lang: str = "en",
                       gap_mm: float = 3.4) -> List:
    out: List = [pk.Bookmark(copy["solutions"], 0, f"{lang}:solutions"),
                 pk.SectionBanner("", copy["solutions"], copy["solutions_blurb"])]
    out.append(Spacer(1, 5 * mm))
    for it in items:
        flow: List = []
        label = (it.get("_short_aoc") or {}).get(it["aoc"], it["aoc"])
        flow.append(Paragraph(
            f'<font name="DV-Sans-Bold" color="#0a5c36">{it["_number"]:03d}</font> '
            f'<font color="#6b7d72" size="8.4">{label}</font>', st["h3"]))
        flow.append(Paragraph(
            f'<font name="DV-Sans-Bold" color="#0a5c36">{copy["answer_word"]}: '
            f'{it["answer"]}</font>', st["solution"]))
        flow.append(pk.rich_para(it["solution"], st["solution"]))
        flow.append(Paragraph(
            f'<font color="#6b7d72" size="8.4">{copy["skill_word"]} — {it["skill"]}</font>',
            st["solution"]))
        flow.append(Spacer(1, gap_mm * mm))
        out.append(KeepTogether(flow))
    return out
