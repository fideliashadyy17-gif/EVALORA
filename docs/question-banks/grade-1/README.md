# Grade 1 / CI — English Mathematics Question Bank

**Deliverable:** [`Grade-1-CI-English-Mathematics-Question-Bank-200-Questions.pdf`](./Grade-1-CI-English-Mathematics-Question-Bank-200-Questions.pdf)

A 200-question classroom resource with full worked solutions, delivered as a PDF.
It is **not** a published Evalora Question Bank — the Grade 1 bank lives here, as a
printable and downloadable document.

## What is in the PDF

| Topic | Questions | IDs |
|---|---|---|
| Numbers up to 50 | 62 | G1-BANK-001 – G1-BANK-062 |
| Addition up to 20 | 48 | G1-BANK-063 – G1-BANK-086 and G1-BANK-177 – G1-BANK-200 |
| Subtraction within 20 | 46 | G1-BANK-087 – G1-BANK-132 |
| Shapes and Patterns | 24 | G1-BANK-133 – G1-BANK-156 |
| Numbers up to 100 | 20 | G1-BANK-157 – G1-BANK-176 |
| **Total** | **200** | G1-BANK-001 – G1-BANK-200 |

Structure: front cover · introduction and ways to use the book · contents ·
Part Two — the 200 questions in five topic sections · Part Three — all 200 answers,
a one-page quick-reference answer key and a worked solution for every question ·
Part Four — curriculum coverage and quality notes · back cover.

Two questions carry a drawn counter figure: **G1-BANK-008** (three columns of ten
and a part-column of four → 34) and **G1-BANK-022** (three columns of three → 9).

## Rebuilding

The content is **not** duplicated in this folder. The PDF is generated directly from
the authored bank in [`g1-authoring/`](../../../g1-authoring), so the document can
never drift from the validated source.

```bash
# requires reportlab and pymupdf
python docs/question-banks/grade-1/build_pdf.py     # writes the PDF
python docs/question-banks/grade-1/audit_pdf.py     # verifies it, exits non-zero on failure
```

`build_pdf.py` runs a two-pass build so the table of contents carries real page
numbers, and re-runs if the pagination shifts.

## Audit

`audit_pdf.py` checks, against the source bank:

- all 200 ids present, each appearing as both a question and a solution
- every stem, option and explanation present verbatim
- every printed answer letter matches the authored answer index
- the answer key table agrees with the authored answers
- the five explanations corrected during authoring are the corrected wording, and
  the pre-correction sentences are absent
- each figure's drawn counter count equals the authored spec (34 and 9)
- no French content, and no Abacus-competition content, has leaked into the PDF
- nothing is drawn outside the printable page area
- the table of contents' page numbers point at pages that really contain the sections

The last run passed every check on a 76-page PDF.

## Curriculum

Grade 1 / class CI, English Mathematics, using only the English Mathematics AOC.
No French Mathematics AOC content and no Grade 2 content is included.

## Related, but separate

The **Abacus Mental Math Competition** (90 questions across five phases) is a
different deliverable and is **not** in this PDF. It lives inside Evalora as a live
competition: event `8912ac87-2004-9297-8ef7-3d6f790c7b6b`.
