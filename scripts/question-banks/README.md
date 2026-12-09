# Question-bank generators

Python sources that author the Abacus Mental Math Competition preparation banks
and typeset them with ReportLab. Each `bank_*.py` module returns a `Bank`
section; `model.validate_bank()` must report zero errors before a PDF is built.

| Module | Class | Language | AOCs | Items |
| --- | --- | --- | --- | --- |
| `bank_cp_en.py` | Grade 2 (CP) | English | 4 | 214 |
| `bank_cp_fr.py` | Grade 2 (CP) | French | 6 | 200 |
| `bank_cm1_en.py` | Grade 5 (CM1) | English | 6 | 203 |
| `bank_g6_en.py` | Grade 6 (CM2 — MYP 1) | English | 6 | 213 |
| `bank_g11_fr.py` | Grade 11 | French | 2 | 204 |
| `bank_g12_fr.py` | Grade 12 | French | 3 | 200 |
| `bank_kg_fr.py` | KG | French | 11 | 227 |

Grade 2 has approved AOCs in both languages, so it is published as **one
bilingual document** (English part, then French part, each with its own
questions, answer key and worked solutions).

Build:

```bash
pip install reportlab pillow pymupdf
python3 build.py --check   # validation only
python3 build.py           # writes the PDFs to ../../question-banks/
```

`build.py` refuses to regenerate Grade 1, 3, 7, 9 and 10: those classes already
have published banks and must not be duplicated.
