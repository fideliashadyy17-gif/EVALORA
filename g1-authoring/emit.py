#!/usr/bin/env python3
"""Emit the Grade 1 content as a list of self-contained, idempotent SQL chunks.

Each chunk is applied on its own. Every statement is `on conflict do nothing`
against a deterministic id, so re-running any chunk — or the whole set — cannot
duplicate anything. That matters because the chunks go over a 400-error-prone
API rather than one transaction: if chunk 4 fails I can fix and re-send only
chunk 4 without having to reason about what chunks 1-3 already did.
"""
import json
import sys

sys.path.insert(0, "/tmp/g1")

ORG = "0a400000-0000-4000-8000-000000000001"
CLASS_CI = "0a400000-0000-4000-8000-000000000101"
EVENT = "Abacus Mental Math Competition"

PHASES = [
    ("elimination", "Elimination", "examination", 1, 20),
    ("quarter_final", "Quarter-Final", "examination", 2, 20),
    ("semi_final", "Semi-Final", "live_competition", 3, 20),
    ("final", "Final", "live_competition", 4, 20),
    ("tie_breaker", "Tie-Breaker", "examination", 5, 10),
]


def did(kind, key):
    return f"(md5('evalora:g1:{kind}:{key}')::uuid)"


def S(s):
    return "null" if s is None else "'" + s.replace("'", "''") + "'"


def prompt_doc(it):
    content = [{"type": "paragraph", "content": [{"type": "text", "text": it["prompt_en"]}]}]
    if it.get("figure"):
        content.append({"type": "assessDiagramBlock", "attrs": {"spec": it["figure"]}})
    if it.get("prompt_fr"):
        content.append({"type": "paragraph", "content": [
            {"type": "text", "marks": [{"type": "bold"}], "text": "Français : "},
            {"type": "text", "text": it["prompt_fr"]}]})
    return json.dumps({"type": "doc", "content": content}, ensure_ascii=False)


def question_sql(it, qid, extra_tags, meta):
    expl = it["solution_en"]
    if it.get("solution_fr"):
        expl += "\n\nFrançais : " + it["solution_fr"]
    tags = ", ".join(S(t) for t in extra_tags)
    return (
        "insert into public.questions (id, organization_id, type, prompt, explanation, points, "
        "difficulty, topic, tags, status, config, class_id, curriculum, subtopic, creation_method, "
        "review_status, prompt_doc, generation_meta) values ("
        f"{qid}, '{ORG}', 'single_choice', {S(it['prompt_en'])}, {S(expl)}, 1, "
        f"{S(it['difficulty'])}, {S(it['topic'])}, array[{tags}], 'published', '{{}}'::jsonb, "
        f"'{CLASS_CI}', 'english', {S(it['subtopic'])}, 'manual', 'approved', "
        f"{S(prompt_doc(it))}::jsonb, {S(json.dumps(meta, ensure_ascii=False))}::jsonb) "
        "on conflict (id) do nothing;\n"
    )


def options_sql(it, qid):
    vals = ", ".join(
        f"({did('opt', f'{it[chr(105)+chr(100)+chr(101)+chr(110)+chr(116)]}:{p}')}, {qid}, "
        f"{S(lab)}, {'true' if p == it['answer'] else 'false'}, {p})"
        for p, lab in enumerate(it["options_en"]))
    return ("insert into public.question_options (id, question_id, label, is_correct, position) "
            f"values {vals} on conflict (id) do nothing;\n")


def structural():
    """Event, five phases, five papers. Small and applied first."""
    out = [f"insert into public.competition_events (id, organization_id, name, description, status, settings) "
           f"values ({did('event','g1')}, '{ORG}', {S(EVENT)}, "
           f"'Grade 1 (CI) Abacus Mental Math Competition, drawn from the two approved Grade 1 "
           f"Mathematics Areas of Concentration (English and French).', 'draft', '{{}}'::jsonb) "
           f"on conflict (id) do nothing;\n"]
    for key, title, ptype, sort, maxq in PHASES:
        out.append(f"insert into public.competition_event_phases (id, event_id, phase_key, phase_type, "
                   f"title, status, max_questions, qualification_rule, sort) values "
                   f"({did('phase',key)}, {did('event','g1')}, {S(key)}, {S(ptype)}, "
                   f"{S(EVENT + ' — ' + title)}, 'draft', {maxq}, '{{}}'::jsonb, {sort}) "
                   f"on conflict (id) do nothing;\n")
        out.append(f"insert into public.quizzes (id, organization_id, title, description, status, "
                   f"settings, class_id) values ({did('paper',key)}, '{ORG}', "
                   f"{S(EVENT + ' — Grade 1 (CI) — ' + title)}, "
                   f"{S('Grade 1 (CI) Abacus Mental Math Competition, ' + title + ' phase. ' + str(maxq) + ' questions.')}, "
                   f"'published', '{{\"randomize_options\": false, \"randomize_questions\": false, "
                   f"\"time_per_question_seconds\": 60}}'::jsonb, '{CLASS_CI}') "
                   f"on conflict (id) do nothing;\n")
    return "".join(out)


def phase_chunk(key, title, ptype, sort, maxq, items):
    """Twenty questions, their options, their paper positions, and the exam+slot."""
    out = []
    for idx, it in enumerate(items, start=1):
        qid = did("comp", it["ident"])
        out.append(question_sql(it, qid, ["Grade 1", "CI", "Abacus Mental Math Competition", title],
                                {"source": "Grade 1 AOC", "phase": title,
                                 "aoc": it["aoc"], "skill": it["skill"]}))
        out.append(options_sql(it, qid))
        out.append(f"insert into public.quiz_questions (id, quiz_id, question_id, position, points) "
                   f"values ({did('qq', it['ident'])}, {did('paper', key)}, {qid}, {idx}, 1) "
                   f"on conflict (id) do nothing;\n")
    # The examination needs a non-empty published same-org paper, so it comes last.
    out.append(f"insert into public.exams (id, organization_id, quiz_id, title, description, "
               f"instructions, duration_minutes, status, settings, class_id, event_id, "
               f"result_publication_mode, shared_link_enabled, invite_no_expiry) values "
               f"({did('exam', key)}, '{ORG}', {did('paper', key)}, "
               f"{S(EVENT + ' — Grade 1 (CI) — ' + title)}, "
               f"{S('Grade 1 (CI) Abacus Mental Math Competition, ' + title + ' phase.')}, "
               f"{S('Choose one answer for each question. There are ' + str(maxq) + ' questions.')}, "
               f"30, 'draft', '{{\"proctoring\": false, \"pass_mark_percent\": 50, "
               f"\"randomize_options\": false, \"results_published\": false, "
               f"\"randomize_questions\": false, \"require_screen_share\": false}}'::jsonb, "
               f"'{CLASS_CI}', {did('event','g1')}, 'manual', false, true) "
               f"on conflict (id) do nothing;\n")
    out.append(f"insert into public.competition_phase_classes (id, phase_id, class_id, quiz_id, "
               f"exam_id, question_count, status) values ({did('slot', key)}, {did('phase', key)}, "
               f"'{CLASS_CI}', {did('paper', key)}, {did('exam', key)}, {maxq}, 'draft') "
               f"on conflict (id) do nothing;\n")
    return "".join(out)


def pool_row():
    return (f"insert into public.question_pools (id, organization_id, event_id, phase_id, class_id, "
            f"curriculum, title, status, target_count, filters, notes) values "
            f"({did('pool','g1-en')}, '{ORG}', null, null, '{CLASS_CI}', 'english', "
            f"'Grade 1 (CI) English Mathematics Question Bank', 'published', 100, "
            f"'{{\"approval_status\": \"approved\", \"source\": \"English Mathematics AOC\"}}'::jsonb, "
            f"'Grade 1 (CI) Mathematics') on conflict (id) do nothing;\n")


def bank_chunk(items, start_pos):
    out = []
    for i, it in enumerate(items, start=start_pos):
        qid = did("bank", it["ident"])
        out.append(question_sql(it, qid,
                                ["Grade 1", "CI", "Question Bank", "English Mathematics"],
                                {"source": "English Mathematics AOC", "aoc": it["aoc"],
                                 "skill": it["skill"]}))
        out.append(options_sql(it, qid))
        out.append(f"insert into public.question_pool_items (id, pool_id, question_id, position, "
                   f"source) values ({did('poolitem', it['ident'])}, {did('pool','g1-en')}, "
                   f"{qid}, {i}, 'authored') on conflict (id) do nothing;\n")
    return "".join(out)
