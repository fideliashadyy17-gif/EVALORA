#!/usr/bin/env python3
"""Turn the approved manifest into the SQL that loads the database.

One source of truth: `ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/manifest.json`.
Nothing here invents a question, an option order or a key — every value is
copied from the manifest the PDFs were built from.

The load is staged, because 320 questions of real LaTeX do not fit in one
statement:

    --stage        creates `abacus_staging` (payload jsonb, one row per paper)
    --chunk N      prints the INSERT for chunk N of the payload (one paper each)
    --finalize     expands the staging rows into the real tables, verifies the
                   result, and drops the staging table — all in one transaction

Every id is derived from its own content with `md5(...)::uuid`, so the same
manifest always produces the same rows: running it twice updates in place and
creates nothing the second time. Nothing is ever published.

    python3 scripts/exam-import/abacus_import_sql.py --stage
    python3 scripts/exam-import/abacus_import_sql.py --chunk 0
    python3 scripts/exam-import/abacus_import_sql.py --finalize
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/manifest.json"
FIGDIR = ROOT / "ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/figures"

ORG = "0a400000-0000-4000-8000-000000000001"          # Oak International School
YEAR = "0a400000-0000-4000-8000-000000000002"         # 2026/2027
SUBJECT = {
    "EN": "0a400000-0000-4000-8000-000000000030",     # Mathematics
    "FR": "0a400000-0000-4000-8000-000000000040",     # Mathématiques
}
CLASS = {
    "Grade 2": "0a400000-0000-4000-8000-000000000102",
    "Grade 3": "0a400000-0000-4000-8000-000000000103",
    "Grade 7": "0a400000-0000-4000-8000-000000000107",
    "Grade 10": "0a400000-0000-4000-8000-000000000110",
}
EVENT_NAME = "ABACUS MENTAL MATH COMPETITION"

STAGE_ORDER = ["elimination", "quarter_final", "semi_final", "final"]
STAGE_TYPE = {"elimination": "examination", "quarter_final": "examination",
              "semi_final": "live_competition", "final": "live_competition"}
# 45 minutes on the written stages; the live stages run on a per-question
# timer instead of a paper clock.
STAGE_MINUTES = {"elimination": 45, "quarter_final": 45, "semi_final": 0, "final": 0}
STAGE_TITLE = {
    "elimination": "Elimination Round",
    "quarter_final": "Quarter-Final",
    "semi_final": "Semi-Final",
    "final": "Final",
}


def q(s: str | None) -> str:
    if s is None:
        return "NULL"
    return "'" + str(s).replace("'", "''") + "'"


def j(v) -> str:
    return q(json.dumps(v, ensure_ascii=False)) + "::jsonb"


def prompt_doc(stem: str, figure_name: str, caption: str | None) -> dict:
    """Statement and figure in the document model the candidate client renders.

    Order on screen is statement → figure, exactly as the paper prints it.
    """
    return {"type": "doc", "content": [
        {"type": "paragraph", "content": [{"type": "text", "text": stem}]},
        {"type": "image", "attrs": {
            "src": f"/abacus-figures/{figure_name}",
            "alt": "Figure",
            "title": caption or "",
        }},
    ]}


def option_doc(label: str) -> dict:
    return {"type": "doc", "content": [
        {"type": "paragraph", "content": [{"type": "text", "text": label}]}
    ]}


def load() -> list[dict]:
    """One payload row per (grade, stage): the paper plus its 20 questions."""
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    papers: list[dict] = []
    for g in data["grades"]:
        grade = g["grade"]
        if grade not in CLASS:
            raise SystemExit(f"unknown grade {grade!r}")
        for st in g["stages"]:
            stage = st["key"]
            if stage not in STAGE_ORDER:
                raise SystemExit(f"unknown stage {stage!r}")
            items = st["questions"]
            if len(items) != 20:
                raise SystemExit(f"{grade} {stage}: {len(items)} questions, expected 20")
            questions = []
            aoc_by_disc: dict[str, dict] = {}
            for item in items:
                figure_name = Path(item["figure"]).name
                if not (FIGDIR / figure_name).exists():
                    raise SystemExit(f"missing figure {figure_name}")
                aoc_by_disc[item["discipline"]] = item["aoc"]
                questions.append({
                    "n": item["n"],
                    "discipline": item["discipline"],
                    "language": item["language"],
                    "stem": item["stem"],
                    "options": item["options"],
                    "answer": item["answer"],
                    "solution": item["solution"],
                    "rationale": item["rationale"],
                    "topic": item["topic"],
                    "subtopic": item["subtopic"],
                    "difficulty": item["difficulty"],
                    "difficulty_label": item.get("difficulty_label"),
                    "seconds": int(item.get("seconds") or 30),
                    "figure": figure_name,
                    "figure_caption": item.get("figure_caption"),
                    "aoc": item["aoc"],
                    "fingerprint": item["fingerprint"],
                })
            fingerprints = [x["fingerprint"] for x in questions]
            if len(set(fingerprints)) != 20:
                raise SystemExit(f"{grade} {stage}: duplicate fingerprint inside the paper")
            papers.append({
                "grade": grade,
                "stage": stage,
                "aoc": {d: {"submission_id": v["submission_id"], "title": v["title"],
                            "position": v["position"]}
                        for d, v in aoc_by_disc.items()},
                "class_id": CLASS[grade],
                "minutes": STAGE_MINUTES[stage],
                "written": stage in ("elimination", "quarter_final"),
                "per_question_timer": stage in ("semi_final", "final"),
                "questions": questions,
            })

    all_fp = [x["fingerprint"] for p in papers for x in p["questions"]]
    if len(set(all_fp)) != len(all_fp):
        raise SystemExit("the same question appears in more than one paper")
    if len(papers) != 16:
        raise SystemExit(f"{len(papers)} papers, expected 16")
    return papers


# ── id derivation, mirrored exactly in SQL ─────────────────────────────────
# `md5(...)::uuid` in Postgres is the same 32 hex digits as md5 in Python, so
# the importer and the verification step agree on every id without storing it.


def sql_md5_uuid(*parts: str) -> str:
    inner = " || ".join([q("|".join(parts[:-1]) + "|") if len(parts) > 1 else None]
                        if False else [])
    return ""


MD5_SQL = "md5({})::uuid"


def id_expr(*parts: str) -> str:
    """`md5('a|b|c')::uuid` — deterministic, and identical on every run."""
    return f"md5({q('|'.join(parts))})::uuid"


def stage_sql() -> str:
    return """-- ABACUS MENTAL MATH COMPETITION — Phase 2, step 1 of 3: staging
-- Nothing here touches a real table. The payload is loaded paper by paper
-- into a scratch table, then expanded in one transaction by --finalize.
create table if not exists public.abacus_staging (
  paper_index        int primary key,
  grade              text not null,
  stage              text not null,
  class_id           uuid not null,
  minutes            int  not null,
  written            boolean not null,
  per_question_timer boolean not null,
  payload            jsonb not null,
  loaded_at          timestamptz not null default now()
);

-- a half-finished earlier load must not survive into this one
truncate public.abacus_staging;

comment on table public.abacus_staging is
  'Temporary landing area for the ABACUS Phase 2 import. Dropped by --finalize.';
"""


# The payload is a positional array, not a dictionary: JSON field names would
# otherwise be repeated 320 times to save nothing. `PAYLOAD_FIELDS` is the one
# place that fixes the order, and the SQL in `--finalize` reads it by index.
PAYLOAD_FIELDS = (
    "n", "discipline", "language", "stem", "options", "answer", "solution",
    "rationale", "topic", "subtopic", "difficulty", "seconds", "figure",
    "figure_caption", "aoc_position", "aoc_title",
)


def chunk_sql(papers: list[dict], index: int) -> str:
    p = papers[index]
    flat = []
    for x in p["questions"]:
        flat.append([
            x["n"], x["discipline"], x["language"], x["stem"], x["options"],
            x["answer"], x["solution"], x["rationale"], x["topic"], x["subtopic"],
            x["difficulty"], x["seconds"], x["figure"], x["figure_caption"],
            x["aoc"]["position"], x["aoc"]["title"],
        ])
    payload = json.dumps(flat, ensure_ascii=False, separators=(",", ":"))
    subs = json.dumps({d: a["submission_id"] for d, a in p["aoc"].items()},
                      separators=(",", ":")) if p.get("aoc") else "{}"
    return (
        "insert into public.abacus_staging "
        "(paper_index, grade, stage, class_id, minutes, written, "
        "per_question_timer, payload) values\n"
        f"  ({index}, {q(p['grade'])}, {q(p['stage'])}, {q(p['class_id'])}, "
        f"{p['minutes']}, {'true' if p['written'] else 'false'}, "
        f"{'true' if p['per_question_timer'] else 'false'}, {q(payload)}::jsonb)\n"
        "on conflict (paper_index) do update set\n"
        "  grade = excluded.grade, stage = excluded.stage, "
        "class_id = excluded.class_id, minutes = excluded.minutes, "
        "written = excluded.written, "
        "per_question_timer = excluded.per_question_timer,\n"
        "  payload = excluded.payload;\n"
    )


def finalize_sql(papers: list[dict]) -> str:
    """Expand staging into the real tables, verify, drop staging — one transaction."""
    event_id_expr = id_expr("abacus", "event")
    return f"""-- ABACUS MENTAL MATH COMPETITION — Phase 2, step 3 of 3: finalise
-- Expands the staged papers into the real tables, verifies the result against
-- the manifest, and drops the scratch table. One transaction: either the whole
-- import lands exactly as promised, or nothing changes.
begin;

set local statement_timeout = '300s';

-- ── the event ────────────────────────────────────────────────────────────────
insert into public.competition_events
  (id, organization_id, academic_year_id, name, description, status, settings)
values
  ({event_id_expr}, {q(ORG)}, {q(YEAR)}, {q(EVENT_NAME)},
   'Mental mathematics competition for the 2026/2027 academic year. '
   'Four stages: Elimination, Quarter-Final, Semi-Final and Final.',
   'draft',
   {j({"source": "AOC submissions", "approved_phases": 4,
       "imported_by": "abacus_import_sql.py"})})
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  academic_year_id = excluded.academic_year_id,
  settings = excluded.settings;

-- ── papers: quizzes and exams ────────────────────────────────────────────────
-- A paper is not a subject: it carries English and French questions side by
-- side, so `subject_id` stays null and each question names its own subject.
insert into public.quizzes (id, organization_id, class_id, title, description, status)
select md5('abacus|quiz|' || s.grade || '|' || s.stage)::uuid,
       {q(ORG)},
       s.class_id,
       '{EVENT_NAME} — ' || s.grade || ' — ' ||
         case s.stage
           when 'elimination'   then 'Elimination Round'
           when 'quarter_final' then 'Quarter-Final'
           when 'semi_final'    then 'Semi-Final'
           else 'Final'
         end,
       s.stage || ' paper, 20 questions, ' || s.grade || '.',
       'draft'
  from public.abacus_staging s
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  class_id = excluded.class_id;

insert into public.exams
  (id, organization_id, quiz_id, class_id, title, description, instructions,
   duration_minutes, access_code, access_code_hash, status, settings, event_id)
select md5('abacus|exam|' || s.grade || '|' || s.stage)::uuid,
       {q(ORG)},
       md5('abacus|quiz|' || s.grade || '|' || s.stage)::uuid,
       s.class_id,
       '{EVENT_NAME} — ' || s.grade || ' — ' ||
         case s.stage
           when 'elimination'   then 'Elimination Round'
           when 'quarter_final' then 'Quarter-Final'
           when 'semi_final'    then 'Semi-Final'
           else 'Final'
         end,
       'Individual multiple-choice paper: 20 questions.',
       'Paper: 20 questions. Choose one answer per question.',
       s.minutes,
       'ABACUS-' || upper(left(encode(digest(s.grade || '|' || s.stage, 'sha256'), 'hex'), 8)),
       encode(digest('ABACUS-' || upper(left(encode(digest(s.grade || '|' || s.stage, 'sha256'), 'hex'), 8)), 'sha256'), 'hex'),
       'draft',
       jsonb_build_object(
         'randomize_questions', false,
         'randomize_options', false,
         'results_published', false,
         'pass_mark_percent', 50,
         'per_question_timer', s.per_question_timer,
         'written', s.written,
         'live_quiz', s.per_question_timer,
         'abacus', jsonb_build_object(
           'grade', s.grade,
           'stage', s.stage,
           'event', '{EVENT_NAME}',
           'minutes', s.minutes,
           'questions', 20
         )
       ),
       {event_id_expr}
  from public.abacus_staging s
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  instructions = excluded.instructions,
  duration_minutes = excluded.duration_minutes,
  access_code = excluded.access_code,
  access_code_hash = excluded.access_code_hash,
  settings = excluded.settings,
  event_id = excluded.event_id;

-- ── questions ────────────────────────────────────────────────────────────────
-- `prompt` is the plain statement; `prompt_doc` carries the statement plus the
-- figure. `explanation` / `explanation_doc` are the restricted worked solution:
-- they live only here, are never selected by the candidate projection, and are
-- reachable only by the scoring engine and the admin surfaces.
insert into public.questions
  (id, organization_id, class_id, subject_id, type, prompt, prompt_doc,
   explanation, explanation_doc, topic, subtopic, difficulty,
   status, review_status, creation_method, source_reference, generation_meta)
select md5('abacus|question|' || s.grade || '|' || s.stage || '|' || (x.q ->> 0))::uuid,
       {q(ORG)},
       s.class_id,
       case x.q ->> 1
         when 'EN' then {q(SUBJECT['EN'])}
         else {q(SUBJECT['FR'])}
       end,
       'single_choice',
       x.q ->> 3,
       jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
         jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
           jsonb_build_object('type', 'text', 'text', x.q ->> 3))),
         jsonb_build_object('type', 'image', 'attrs', jsonb_build_object(
           'src', '/abacus-figures/' || (x.q ->> 12),
           'alt', 'Figure',
           'title', coalesce(x.q ->> 13, ''))))),
       -- the worked solution and the distractor rationale together
       -- are the restricted explanation: both stay out of the
       -- candidate projection, both live only here.
       x.q ->> 6 || E'\n\n' || coalesce(x.q ->> 7, ''),
       jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
         jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
           jsonb_build_object('type', 'text',
             'text', x.q ->> 6 || E'\n\n' || coalesce(x.q ->> 7, ''))))),
       'draft',
       'approved',
       'imported',
       'AOC ' || (x.q ->> 1) || ' · ' || (x.q ->> 15),
       jsonb_build_object(
         'grade', s.grade,
         'stage', s.stage,
         'discipline', x.q ->> 1,
         'language', x.q ->> 2,
         'aoc', jsonb_build_object(
            'discipline', x.q ->> 1,
            'position', (x.q ->> 14)::int,
            'title', x.q ->> 15),
         'figure', x.q ->> 12,
         'figure_caption', x.q ->> 13)
  from public.abacus_staging s
  cross join lateral jsonb_array_elements(s.payload) as x(q)
on conflict (id) do update set
  prompt = excluded.prompt,
  prompt_doc = excluded.prompt_doc,
  explanation = excluded.explanation,
  explanation_doc = excluded.explanation_doc,
  topic = excluded.topic,
  subtopic = excluded.subtopic,
  difficulty = excluded.difficulty,
  source_reference = excluded.source_reference,
  generation_meta = excluded.generation_meta;

-- ── options (the confidential key) ───────────────────────────────────────────
-- `is_correct` is the marking key. It is read only by the scoring engine:
-- `publicQuestion` in src/lib/live.ts builds the candidate view from
-- `id`, `label` and `content_doc` alone.
insert into public.question_options
  (id, question_id, label, is_correct, position, content_doc)
select md5('abacus|option|' || s.grade || '|' || s.stage || '|' ||
           (x.q ->> 0) || '|' || (o.ord - 1))::uuid,
       md5('abacus|question|' || s.grade || '|' || s.stage || '|' || (x.q ->> 0))::uuid,
       chr(64 + o.ord),
       (o.ord - 1) = (ascii(x.q ->> 5) - 65),
       o.ord - 1,
       jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
         jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
           jsonb_build_object('type', 'text', 'text', o.label)))))
  from public.abacus_staging s
  cross join lateral jsonb_array_elements(s.payload) as x(q)
  cross join lateral jsonb_array_elements_text(x.q -> 4)
    with ordinality as o(label, ord)
on conflict (id) do update set
  label = excluded.label,
  is_correct = excluded.is_correct,
  position = excluded.position,
  content_doc = excluded.content_doc;

-- ── the paper order ──────────────────────────────────────────────────────────
insert into public.quiz_questions
  (id, quiz_id, question_id, position, points, time_limit_seconds)
select md5('abacus|qq|' || s.grade || '|' || s.stage || '|' || (x.q ->> 0))::uuid,
       md5('abacus|quiz|' || s.grade || '|' || s.stage)::uuid,
       md5('abacus|question|' || s.grade || '|' || s.stage || '|' || (x.q ->> 0))::uuid,
       (x.q ->> 0)::int,
       1,
       (x.q ->> 11)::int
  from public.abacus_staging s
  cross join lateral jsonb_array_elements(s.payload) as x(q)
on conflict (id) do update set
  position = excluded.position,
  points = excluded.points,
  time_limit_seconds = excluded.time_limit_seconds;

-- ── the four stages ──────────────────────────────────────────────────────────
insert into public.competition_event_phases
  (id, event_id, phase_key, phase_type, title, status, max_questions,
   qualification_rule, sort)
select md5('abacus|phase|' || g.grade || '|' || g.stage)::uuid,
       {event_id_expr},
       g.stage,
       case when g.stage in ('elimination', 'quarter_final')
            then 'examination' else 'live_competition' end,
       '{EVENT_NAME} — ' || g.grade || ' — ' ||
         case g.stage
           when 'elimination'   then 'Elimination Round'
           when 'quarter_final' then 'Quarter-Final'
           when 'semi_final'    then 'Semi-Final'
           else 'Final'
         end,
       'draft',
       20,
       -- No qualification rule is set: the approved brief asks for four stages
       -- and says nothing about who advances. Inventing a rule here would be
       -- exactly the thing the brief forbids.
       '{{}}'::jsonb,
       g.grade_rank * 10 + g.stage_rank
  from (values
      ('Grade 2', 1), ('Grade 3', 2), ('Grade 7', 3), ('Grade 10', 4)
    ) as gr(grade, grade_rank)
  cross join (values
      ('elimination', 1), ('quarter_final', 2), ('semi_final', 3), ('final', 4)
    ) as st(stage, stage_rank)
  cross join lateral (select gr.grade, st.stage, gr.grade_rank, st.stage_rank) as g
on conflict (id) do update set
  title = excluded.title,
  phase_type = excluded.phase_type,
  max_questions = excluded.max_questions,
  sort = excluded.sort;

insert into public.competition_phase_classes
  (id, phase_id, class_id, quiz_id, exam_id, competition_id, question_count, status)
select md5('abacus|pc|' || s.grade || '|' || s.stage)::uuid,
       md5('abacus|phase|' || s.grade || '|' || s.stage)::uuid,
       s.class_id,
       md5('abacus|quiz|' || s.grade || '|' || s.stage)::uuid,
       md5('abacus|exam|' || s.grade || '|' || s.stage)::uuid,
       {event_id_expr},
       20,
       'draft'
  from public.abacus_staging s
on conflict (id) do update set
  quiz_id = excluded.quiz_id,
  exam_id = excluded.exam_id,
  competition_id = excluded.competition_id,
  question_count = excluded.question_count;

-- ── verification, before the transaction is allowed to commit ────────────────
do $$
declare
  v_event  uuid := {event_id_expr};
  v_ph  int; v_qz int; v_ex int; v_pc int; v_q int; v_qq int; v_o int;
  v_bad int; v_dup int; v_live int; v_stage int; v_min int; v_timers int;
  v_missing int; v_over int;
begin
  select count(*) into v_ph from competition_event_phases where event_id = v_event;
  select count(*) into v_qz from quizzes
    where organization_id = {q(ORG)} and title like {q(EVENT_NAME + ' —%')};
  select count(*) into v_ex from exams where event_id = v_event;
  select count(*) into v_pc from competition_phase_classes where competition_id = v_event;
  select count(*) into v_q  from questions
    where organization_id = {q(ORG)} and generation_meta ? 'grade' and generation_meta ? 'fingerprint';
  select count(*) into v_qq from quiz_questions qq
    join quizzes z on z.id = qq.quiz_id
    where z.title like {q(EVENT_NAME + ' —%')};
  select count(*) into v_o from question_options o
    join questions u on u.id = o.question_id
    where u.organization_id = {q(ORG)} and u.generation_meta ? 'fingerprint';

  if v_ph <> 16 then raise exception 'expected 16 phases, found %', v_ph; end if;
  if v_qz <> 16 then raise exception 'expected 16 quizzes, found %', v_qz; end if;
  if v_ex <> 16 then raise exception 'expected 16 exams, found %', v_ex; end if;
  if v_pc <> 16 then raise exception 'expected 16 phase classes, found %', v_pc; end if;
  if v_q  <> 320 then raise exception 'expected 320 questions, found %', v_q; end if;
  if v_qq <> 320 then raise exception 'expected 320 quiz questions, found %', v_qq; end if;
  if v_o  <> 1280 then raise exception 'expected 1280 options, found %', v_o; end if;

  -- every question: exactly four options, exactly one correct
  select count(*) into v_bad from (
    select o.question_id from question_options o
      join questions u on u.id = o.question_id
     where u.organization_id = {q(ORG)} and u.generation_meta ? 'fingerprint'
     group by o.question_id
    having count(*) <> 4 or count(*) filter (where o.is_correct) <> 1
  ) t;
  if v_bad <> 0 then raise exception '% questions are not 4 options with one key', v_bad; end if;

  -- every paper: exactly 20 questions, numbered 1..20 without a gap
  select count(*) into v_stage from (
    select z.id from quizzes z join quiz_questions qq on qq.quiz_id = z.id
     where z.title like {q(EVENT_NAME + ' —%')}
     group by z.id
    having count(*) <> 20
        or min(qq.position) <> 1
        or max(qq.position) <> 20
        or count(distinct qq.position) <> 20
  ) t;
  if v_stage <> 0 then raise exception '% papers are not 20 distinct positions', v_stage; end if;

  -- written stages: 45 minutes; live stages: a per-question timer
  select count(*) into v_min from exams
    where event_id = v_event and settings -> 'abacus' ->> 'stage' in ('elimination','quarter_final')
      and duration_minutes <> 45;
  if v_min <> 0 then raise exception '% written papers are not 45 minutes', v_min; end if;

  select count(*) into v_timers from exams
    where event_id = v_event and settings -> 'abacus' ->> 'stage' in ('semi_final','final')
      and (settings ->> 'per_question_timer')::boolean is not true;
  if v_timers <> 0 then raise exception '% live papers have no per-question timer', v_timers; end if;

  -- every question in a live paper carries a positive timer
  select count(*) into v_over from quiz_questions qq
    join quizzes z on z.id = qq.quiz_id
    join exams e on e.quiz_id = z.id
   where e.event_id = v_event
     and (e.settings ->> 'per_question_timer')::boolean
     and coalesce(qq.time_limit_seconds, 0) <= 0;
  if v_over <> 0 then raise exception '% live questions have no time limit', v_over; end if;

  -- a statement may not appear twice
  select count(*) into v_dup from (
    select md5(prompt) from questions
     where organization_id = {q(ORG)} and generation_meta ? 'fingerprint'
     group by md5(prompt) having count(*) > 1
  ) t;
  if v_dup <> 0 then raise exception '% duplicate statements', v_dup; end if;

  -- nothing is published, scheduled or open
  select count(*) into v_live from exams where event_id = v_event and status <> 'draft';
  if v_live <> 0 then raise exception '% exams are not draft', v_live; end if;
  select count(*) into v_live from competition_event_phases
    where event_id = v_event and status <> 'draft';
  if v_live <> 0 then raise exception '% phases are not draft', v_live; end if;
  select count(*) into v_live from quizzes
    where organization_id = {q(ORG)} and title like {q(EVENT_NAME + ' —%')}
      and status <> 'draft';
  if v_live <> 0 then raise exception '% quizzes are not draft', v_live; end if;
  select count(*) into v_live from competition_events
    where id = v_event and status <> 'draft';
  if v_live <> 0 then raise exception 'the event is not draft'; end if;

  -- every question is attached to exactly one paper (grades never mix)
  select count(*) into v_missing from questions u
    where u.organization_id = {q(ORG)} and u.generation_meta ? 'fingerprint'
      and (select count(*) from quiz_questions qq
            join quizzes z on z.id = qq.quiz_id
           where qq.question_id = u.id) <> 1;
  if v_missing <> 0 then raise exception '% questions are not on exactly one paper', v_missing; end if;
end $$;

-- ── the staging area has done its work ───────────────────────────────────────
drop table public.abacus_staging;

commit;
"""


def copy_figures() -> int:
    """Put the approved PNGs where the app serves static files from."""
    import shutil

    dest = ROOT / "public/abacus-figures"
    dest.mkdir(parents=True, exist_ok=True)
    n = 0
    for src in sorted(FIGDIR.glob("*.png")):
        target = dest / src.name
        if target.exists() and target.stat().st_size == src.stat().st_size:
            continue
        shutil.copy2(src, target)
        n += 1
    return n


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", action="store_true",
                    help="create the staging table (step 1)")
    ap.add_argument("--chunk", type=int, default=None,
                    help="print the INSERT for one paper (step 2)")
    ap.add_argument("--finalize", action="store_true",
                    help="expand, verify, drop staging (step 3)")
    ap.add_argument("--figures", action="store_true",
                    help="copy the approved PNGs into public/abacus-figures/")
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    if args.figures:
        print(f"figures: {copy_figures()} new file(s) in public/abacus-figures/")
        return 0

    papers = load()

    if args.stage:
        sql = stage_sql()
        print(f"staging ready for {len(papers)} papers", file=sys.stderr)
    elif args.chunk is not None:
        if not 0 <= args.chunk < len(papers):
            print(f"chunk {args.chunk} out of range (0..{len(papers) - 1})", file=sys.stderr)
            return 2
        sql = chunk_sql(papers, args.chunk)
        p = papers[args.chunk]
        print(f"paper {args.chunk}: {p['grade']} {p['stage']}, "
              f"{len(p['questions'])} questions, {len(sql)} bytes", file=sys.stderr)
    elif args.finalize:
        sql = finalize_sql(papers)
        print(f"finalize: {len(sql)} bytes", file=sys.stderr)
    else:
        ap.print_help()
        return 2

    if args.out:
        Path(args.out).write_text(sql, encoding="utf-8")
    else:
        sys.stdout.write(sql)
    return 0


if __name__ == "__main__":
    sys.exit(main())
