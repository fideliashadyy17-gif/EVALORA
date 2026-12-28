#!/usr/bin/env python3
"""Generate the additive draft demo examination for the Premium IB MYP layer.

One question per existing type (13), plus additive `config.ib` interactive
layers: inline blanks in prose and tables, draggable tiles with distractors and
reuse, clickable image zones, element connections, equation editor, graph with
points/lines/curves/freehand strokes, and a YouTube clip with start and end.
No existing row is updated; every insert uses a fixed, unused UUID and
ON CONFLICT DO NOTHING.
"""
import hashlib
import json
from pathlib import Path

ORG = "0a400000-0000-4000-8000-000000000001"
QUIZ = "a1000000-0000-4000-8000-00000000b001"
EXAM = "a1000000-0000-4000-8000-00000000e001"
CODE = "IB-MYP-PREMIUM-DEMO"
ACCESS_HASH = hashlib.sha256(CODE.encode()).hexdigest()
OUT = Path(__file__).parent.parent / "supabase" / "migrations" / "20261228000000_ib_premium_demo_exam.sql"


def qid(n): return f"a1000000-0000-4000-8000-{n:012d}"
def oid(q, k): return f"a1000000-0000-4000-8000-{q:06d}{k:06d}"
def qqid(n): return f"a1000000-0000-4000-8001-{n:012d}"


def lit(value):
    raw = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return "'" + str(raw).replace("'", "''") + "'"


def text(s): return {"type": "text", "text": s}
def math(latex): return {"type": "mathInline", "attrs": {"latex": latex}}
def para(*items): return {"type": "paragraph", "content": list(items)}
def doc(*blocks): return {"type": "doc", "content": list(blocks)}
def blank(bid, label="Answer"): return {"type": "ibBlank", "attrs": {"id": bid, "label": label, "width": 8, "capacity": 1}}
def drop(did, label="Drop here"): return {"type": "ibDrop", "attrs": {"id": did, "label": label, "width": 8, "capacity": 1}}
def content_doc(blocks): return doc(*blocks)
def video(video_id, start, end, title):
    return {"type": "videoEmbed", "attrs": {
        "provider": "youtube", "videoId": video_id, "start": start, "end": end, "title": title,
    }}


def table(rows):
    out = []
    for r, row in enumerate(rows):
        cells = []
        for c, cell in enumerate(row):
            kind = "tableHeader" if r == 0 else "tableCell"
            cells.append({"type": kind, "content": [{"type": "paragraph", "content": cell if isinstance(cell, list) else [text(str(cell))]}]})
        out.append({"type": "tableRow", "content": cells})
    return {"type": "table", "content": out}


def ib(**kwargs):
    base = {"version": 1, "instructions": "", "criterion": "A", "autoMark": False,
            "backgroundUrl": "", "tokens": [], "slots": [], "hotspots": [], "connections": [],
            "settings": {"allowReuse": False, "distractors": False, "partialCredit": True,
                         "showUndo": True, "showReset": True}}
    base.update(kwargs)
    return base


QUESTIONS = []


def add(n, qtype, prompt, prompt_doc, points, options=None, config=None, explanation="", explanation_doc=None, topic=""):
    QUESTIONS.append({
        "n": n, "id": qid(n), "type": qtype, "prompt": prompt, "prompt_doc": prompt_doc,
        "points": points, "options": options or [], "config": config or {},
        "explanation": explanation, "explanation_doc": explanation_doc, "topic": topic,
    })


def opts(n, entries):
    return [{"id": oid(n, i + 1), "label": label, "is_correct": correct, "content_doc": None}
            for i, (label, correct) in enumerate(entries)]


# ── 1. single_choice + full inline IB interactive layer (A) ─────────────────
add(1, "single_choice", "Solve 3x + 6 = 21. Fill the gaps, place the tiles, then choose the answer.",
    doc(
        para(text("IB MYP demonstration — fill the small boxes, drag tiles into the table, then choose one option.")),
        para(text("Solving "), math("3x+6=21"), text(" gives x = "), blank("b1", "x"),
             text("; check: 3 × "), blank("b2", "check"), text(" + 6 = 21.")),
        table([
            ["Role", "Tile"],
            ["Coefficient of x", [drop("d1", "coefficient")]],
            ["Solution", [drop("d2", "solution")]],
        ]),
        para(text("Which statement is correct?")),
    ),
    4,
    opts(1, [("x = 5", True), ("x = 7", False), ("x = 9", False), ("x = 3", False)]),
    {
        "myp_criterion": "A",
        "ib": ib(
            instructions="Type both numbers, drop the matching tiles, then select the correct option. Tiles can be reused; one tile is a distractor.",
            criterion="A", autoMark=True,
            tokens=[{"id": "t1", "label": "3", "kind": "number"},
                    {"id": "t2", "label": "5", "kind": "number"},
                    {"id": "t3", "label": "÷", "kind": "symbol"},
                    {"id": "t4", "label": "−", "kind": "dash"}],
            slots=[{"id": "b1", "kind": "blank", "label": "x", "width": 6, "capacity": 1, "answer": "5"},
                   {"id": "b2", "kind": "blank", "label": "check", "width": 6, "capacity": 1, "answer": "5"},
                   {"id": "d1", "kind": "drop", "label": "coefficient", "width": 8, "capacity": 1, "token": "t1"},
                   {"id": "d2", "kind": "drop", "label": "solution", "width": 8, "capacity": 1, "token": "t2"}],
            settings={"allowReuse": True, "distractors": True, "partialCredit": True, "showUndo": True, "showReset": True},
        ),
    },
    "Subtract 6 from both sides: 3x = 15, so x = 5. The coefficient is 3 and the solution is 5; ÷ and − are distractors.",
    topic="Algebra"),
add(2, "multiple_select", "Which statements describe the data 2, 4, 4, 6, 9?", None, 3,
    opts(2, [("The median is 4", True), ("The mean is 5", True), ("The mode is 6", False), ("The range is 5", False)]),
    {"myp_criterion": "B"}, "Median = 4, mean = 25/5 = 5, mode = 4, range = 9 − 2 = 7.", topic="Statistics")
add(3, "true_false", "Is " + "$2^3 \\times 2^4 = 2^{12}$" + " true or false?", None, 1,
    opts(3, [("True", False), ("False", True)]),
    {"myp_criterion": "A"}, "False: when multiplying powers with the same base, add the exponents: 2^(3+4) = 2^7.", topic="Indices")
add(4, "short_answer", "Write the nth term of the sequence 1, 5, 9, 13, … in simplest form.", None, 2,
    [{"id": oid(4, 1), "label": "4n-3", "is_correct": True, "content_doc": None}],
    {"myp_criterion": "C", "normalize_expression": True},
    "The common difference is 4 and the first term is 1, so a_n = 1 + (n − 1)·4 = 4n − 3.", topic="Sequences")
add(5, "numeric", "A rectangle has area 42 cm² and width 6 cm. Enter its length in cm.", None, 2, [],
    {"myp_criterion": "A", "numeric_answer": 7, "tolerance": 0.01}, "42 ÷ 6 = 7 cm.", topic="Geometry")
add(6, "ordering", "Put the steps for solving 5x − 10 = 25 in order.", None, 3,
    opts(6, [("Divide both sides by 5", False), ("Add 10 to both sides", False),
             ("Write 5x − 10 = 25", False), ("State x = 7", False)]),
    {"myp_criterion": "C"}, "Order: write the equation → add 10 → divide by 5 → state x = 7.", topic="Algebra")
add(7, "matching", "Match each formula with what it calculates.", None, 3, [],
    {"myp_criterion": "B", "pairs": [
        {"left": "A = πr²", "right": "Area of a circle"},
        {"left": "V = lwh", "right": "Volume of a cuboid"},
        {"left": "P = 2(l + w)", "right": "Perimeter of a rectangle"},
    ]},
    "Each formula matches its standard geometric quantity.", topic="Formulae")
add(8, "dragdrop", "Sort each number into Rational or Irrational. √2 is a distractor for the Rational box.", None, 4, [],
    {"myp_criterion": "B", "dragdrop": {
        "version": 1, "mode": "categories",
        "instructions": "Drag each number into the correct category. √2 belongs in neither.",
        "items": [{"id": "i1", "label": "1/2"}, {"id": "i2", "label": "−3"}, {"id": "i3", "label": "0.75"}, {"id": "i4", "label": "√2"}],
        "targets": [{"id": "tRat", "label": "Rational", "capacity": 6}, {"id": "tIrr", "label": "Irrational", "capacity": 2}],
        "key": {"tRat": ["i1", "i2", "i3"]},
        "settings": {"scoring": "per_item", "partialCredit": True, "reuseItems": False, "distractors": True},
    }},
    "1/2, −3 and 0.75 are rational; √2 is irrational and is deliberately unkeyed as a distractor.", topic="Number")
add(9, "math_workspace", "Plot y = x² − 2, mark the point (0, −2), draw the line y = x + 1 and sketch a curve by hand.", None, 6, [],
    {"myp_criterion": "D", "response_tools": ["rich_text", "graph", "geometry"], "response_requirement": "graph",
     "response_guidance": "Use the graph workspace: points, lines, curves and freehand strokes are all saved as editable data.",
     "response_graph": {"enabled": True, "title": "Coordinate axes — points, lines, curves and freehand canvas",
                        "instructions": "Move points, edit the function, draw segments or sketch freehand.",
                        "allow_functions": True,
                        "starter": {"domain": {"xMin": -6, "xMax": 6, "yMin": -5, "yMax": 8},
                                    "functions": [{"id": "f1", "expression": "x^2-2", "color": "#0a5c36", "visible": True}],
                                    "points": [{"id": "p1", "x": 0, "y": -2, "label": "A"}],
                                    "segments": [{"id": "s1", "from": {"x": -4, "y": -3}, "to": {"x": 4, "y": 5}, "color": "#c9a227"}],
                                    "strokes": [], "annotations": [], "regions": []}},
     "response_geometry": {"enabled": True, "title": "Geometric construction", "instructions": "Drag free points to construct a figure.",
                           "starter": {"domain": {"xMin": -6, "xMax": 6, "yMin": -5, "yMax": 5},
                                       "points": [{"id": "g1", "x": -2, "y": -2, "kind": "free", "label": "P"},
                                                  {"id": "g2", "x": 2, "y": -2, "kind": "free", "label": "Q"}],
                                       "lines": [], "circles": [], "polygons": [], "angles": [], "annotations": []}}},
    "Marked manually for method, accuracy of the plotted curve, line and reasoning (MYP Criterion D).", topic="Functions")
add(10, "poll", "Tap the region of the image with exactly one line of symmetry.", None, 2, [],
    {"myp_criterion": "B",
     "ib": ib(instructions="Click or tap one region on the diagram, then use Undo or Reset to try again.",
              criterion="B", autoMark=False, backgroundUrl="/exam-figures/ib-demo-regions.svg",
              hotspots=[{"id": "hA", "label": "A · square", "shape": "rect", "x": 9.4, "y": 41.7, "w": 21.9, "h": 38.9},
                        {"id": "hB", "label": "B · circle", "shape": "circle", "x": 39.1, "y": 33.3, "w": 21.9, "h": 38.9},
                        {"id": "hC", "label": "C · triangle", "shape": "rect", "x": 68, "y": 36.1, "w": 20.3, "h": 35}],
              settings={"allowReuse": False, "distractors": True, "partialCredit": False, "showUndo": True, "showReset": True})},
    "Manual feedback: a square has four lines of symmetry, a circle infinitely many, an equilateral triangle three. Discuss the definition of symmetry.",
    topic="Geometry")
add(11, "open_ended", "Watch the short video clip inside the question, then connect each probability statement to its value and explain your reasoning.",
    doc(para(text("The video below plays inside this page between 0:30 and 1:30 — you cannot leave the examination.")),
        video("aqz-KE-bpKQ", 30, 90, "In-exam video clip (0:30 – 1:30)"),
        para(text("Connect each statement on the left to its value on the right, then justify one connection below."))),
    5, [],
    {"myp_criterion": "D", "marking_criteria": "1 mark per correct connection (max 3); 2 marks for a clear justification using correct probability notation.",
     "ib": ib(instructions="Tap an item on the left, then tap its match on the right. Undo and Reset are available.",
              criterion="D", autoMark=False,
              connections=[{"id": "c1", "left": "Impossible event", "right": "0"},
                           {"id": "c2", "left": "Certain event", "right": "1"},
                           {"id": "c3", "left": "Fair coin: heads", "right": "1/2"}],
              settings={"allowReuse": False, "distractors": False, "partialCredit": True, "showUndo": True, "showReset": True})},
    "Impossible = 0, certain = 1, fair coin heads = 1/2. Mark the written justification for mathematical communication.",
    topic="Probability")
add(12, "assess_parts", "Complete the inline box and place the missing operation before answering the two typed parts.",
    doc(para(text("Solve "), math("4 \\times 3"), text(" = "), blank("b3", "product"),
             text(" and drag the multiplication symbol here: "), drop("d3", "operation"))),
    4, [],
    {"myp_criterion": "C", "parts": [
        {"id": "a", "label": "(a)", "prompt": "Write 4 × 3 as a repeated addition.", "kind": "text", "points": 2,
         "accepted": ["3+3+3+3", "4+4+4"], "hints": ["How many groups are there?", "Write the size of one group four times."], "strand": "C(i)"},
        {"id": "b", "label": "(b)", "prompt": "What is the product?", "kind": "numeric", "points": 2,
         "answer": 12, "tolerance": 0, "hints": ["Multiply the two factors.", "4 groups of 3 gives 12."], "strand": "A"},
    ], "ib": ib(instructions="Fill the inline box and drop the × tile, then answer parts (a) and (b).",
               criterion="C", autoMark=True,
               tokens=[{"id": "t5", "label": "×", "kind": "symbol"}, {"id": "t6", "label": "+", "kind": "symbol"}],
               slots=[{"id": "b3", "kind": "blank", "label": "product", "width": 6, "capacity": 1, "answer": "12"},
                      {"id": "d3", "kind": "drop", "label": "operation", "width": 8, "capacity": 1, "token": "t5"}],
               settings={"allowReuse": False, "distractors": True, "partialCredit": True, "showUndo": True, "showReset": True})},
    "12; 4 × 3 = 3 + 3 + 3 + 3. The + tile is a distractor.", topic="Operations")
add(13, "slide", "Demonstration slide — graph tools and interactive practice.",
    doc(para(text("This slide shows a read-only graph (points, a line and a curve) alongside an interactive practice strip.")),
        {"type": "graphBlock", "attrs": {"spec": {"domain": {"xMin": -5, "xMax": 5, "yMin": -4, "yMax": 6},
                                                   "functions": [{"id": "f1", "expression": "x^2-1", "color": "#0a5c36", "visible": True}],
                                                   "points": [{"id": "p1", "x": 0, "y": -1, "label": "V"}],
                                                   "segments": [{"id": "s1", "from": {"x": -3, "y": 2}, "to": {"x": 3, "y": 2}, "color": "#c9a227"}],
                                                   "strokes": [], "annotations": [], "regions": []}}},
        para(text("Optional practice: "), blank("b4", "y-intercept"))),
    1, [],
    {"myp_criterion": "A", "ib": ib(instructions="Optional practice — not scored.", criterion="A", autoMark=False,
                                   slots=[{"id": "b4", "kind": "blank", "label": "y-intercept", "width": 8, "capacity": 1}])},
    "The vertex of y = x² − 1 is (0, −1).", topic="Functions")


FORMULA_SHEET = {
    "version": 1, "exam_id": EXAM, "title": "IB MYP Formula Sheet — Demonstration",
    "groups": [
        {"title": "Algebra", "items": [
            {"latex": "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}", "note": "Quadratic formula"},
            {"latex": "(a+b)^2=a^2+2ab+b^2", "note": "Perfect square"},
        ]},
        {"title": "Geometry & probability", "items": [
            {"latex": "A=\\pi r^2", "note": "Area of a circle"},
            {"latex": "P(E)=\\frac{\\text{favourable outcomes}}{\\text{all outcomes}}", "note": "Theoretical probability"},
        ]},
    ],
}

EXAM_SETTINGS = {
    "language": "en", "written": True, "live_quiz": False, "results_published": False,
    "instructions": "Demonstration draft: every existing question type plus the new interactive IB MYP layers. Try the calculator and formula panels — both are movable, resizable and collapsible.",
    "calculator": True, "calculator_kind": "graphing", "calculator_mode": "scientific",
    "calculator_angle_mode": "deg", "randomize_options": False, "randomize_questions": False,
    "pass_mark_percent": 0, "per_question_timer": False, "proctoring": False,
    "lockdown": {"enabled": False, "require_app": False, "block_clipboard": False, "min_app_version": "1.0.0"},
    "formula_sheet": FORMULA_SHEET,
}

lines = [
    "-- M13: additive draft demo examination for the Premium IB MYP e-assessment layer.",
    "-- Inserts only new rows (ON CONFLICT DO NOTHING): no updates to existing rows, no deletes or DDL; RLS untouched.",
    "-- The new quiz is 'published' because exams_lock_paper_on_attach requires a published paper; the demonstration exam itself stays 'draft'.",
    "BEGIN;",
    f"""INSERT INTO public.quizzes (id, organization_id, title, description, status, settings)
VALUES ({lit(QUIZ)}, {lit(ORG)}, 'IB MYP Premium — Demonstration Draft',
        'One question of every existing type with additive interactive IB layers.', 'published',
        {lit({"randomize_options": False, "randomize_questions": False, "time_per_question_seconds": 300})})
ON CONFLICT (id) DO NOTHING;""",
]

for q in QUESTIONS:
    lines.append(f"""INSERT INTO public.questions
  (id, organization_id, type, prompt, prompt_doc, explanation, explanation_doc, points,
   difficulty, topic, tags, status, config, creation_method, review_status, generation_meta, language)
VALUES ({lit(q["id"])}, {lit(ORG)}, {lit(q["type"])}, {lit(q["prompt"])}, {lit(q["prompt_doc"])},
        {lit(q["explanation"])}, NULL, {q["points"]}, 'medium', {lit(q["topic"])},
        ARRAY['ib-myp','premium-demo'], 'draft', {lit(q["config"])}, 'imported', 'approved',
        {lit({"source": "m13_ib_premium_demo"})}, 'en')
ON CONFLICT (id) DO NOTHING;""")
    for i, o in enumerate(q["options"]):
        lines.append(f"""INSERT INTO public.question_options (id, question_id, label, is_correct, position, content_doc)
VALUES ({lit(o["id"])}, {lit(q["id"])}, {lit(o["label"])}, {'true' if o["is_correct"] else 'false'}, {i}, {lit(o["content_doc"])}::jsonb)
ON CONFLICT (id) DO NOTHING;""")
    lines.append(f"""INSERT INTO public.quiz_questions (id, quiz_id, question_id, position, points, assessment)
VALUES ({lit(qqid(q["n"]))}, {lit(QUIZ)}, {lit(q["id"])}, {q["n"] - 1}, {q["points"]},
        {lit({"criterion": q["config"].get("myp_criterion", "A")})})
ON CONFLICT (id) DO NOTHING;""")

lines.append(f"""INSERT INTO public.exams
  (id, organization_id, quiz_id, title, description, instructions, duration_minutes, status,
   access_code, access_code_hash, settings, invite_token, shared_link_enabled, result_publication_mode)
VALUES ({lit(EXAM)}, {lit(ORG)}, {lit(QUIZ)},
        'IB MYP Premium — Demonstration Draft (all 13 types)',
        'Draft demonstration of the Premium IB MYP authoring and candidate experience.',
        {lit(EXAM_SETTINGS["instructions"])}, 60, 'draft', {lit(CODE)}, {lit(ACCESS_HASH)},
        {lit(EXAM_SETTINGS)}, 'a1000000-0000-4000-8000-00000000f001', true, 'manual')
ON CONFLICT (id) DO NOTHING;""")
lines.append("COMMIT;")

OUT.write_text("\n".join(lines) + "\n", encoding="utf8")
print(f"wrote {OUT} ({OUT.stat().st_size} bytes), {len(QUESTIONS)} questions, {sum(len(q['options']) for q in QUESTIONS)} options")
