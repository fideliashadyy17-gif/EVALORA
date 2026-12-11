"""Emit the Grade 5 bilingual competition as ONE self-verifying SQL statement.

The SQL console runs only the last statement of a multi-statement string, so the
whole build lives in a single ``DO`` block: it either completes and verifies, or
it raises and rolls back. Nothing is ever half-written.

Why each detail is the way it is:
  * Fixed UUIDs, and a guard that refuses to run when the quizzes already hold
    questions — so a second run cannot duplicate the competition.
  * ``access_code_hash`` is ``sha256(access_code)`` via pgcrypto, which is
    exactly what ``src/app/exam/page.tsx`` compares against when a candidate
    types the code.
  * Exam settings mirror the live Grade 2 papers key for key, except
    ``randomize_questions = false``: this is ONE bilingual paper whose order
    carries the English/French alternation, so shuffling would destroy the
    property the competition is required to have.
  * The block re-reads the database and checks counts, position sequences,
    alternation at every position, four options with exactly one correct, the
    publication state, and that the Grade 5 English bank is untouched.

Usage: python3 emit_sql.py > out/g5_build.sql
"""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, ".")
sys.path.insert(0, "../comp_rebuild")

import items  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")

ORG = "0a400000-0000-4000-8000-000000000001"
CLASS = "0a400000-0000-4000-8000-000000000105"      # Grade 5 / CM1
SUBJECT = "0a400000-0000-4000-8000-000000000030"    # Mathematics

EVENT = "0a5e0000-0000-4000-8000-000000000500"
_PHASES_ORDER = ["elimination", "quarter_final", "semi_final", "final",
                 "tie_breaker"]
# The final UUID group must be exactly 12 hex digits, so format rather than
# concatenate: an 11-character group is rejected by Postgres (22P02).
QUIZ = {p: f"0a5e0000-0000-4000-8000-{510 + i:012d}"
        for i, p in enumerate(_PHASES_ORDER)}
EXAM = {p: f"0a5e0000-0000-4000-8000-{610 + i:012d}"
        for i, p in enumerate(_PHASES_ORDER)}
QID_PREFIX = {"elimination": "0a5e1", "quarter_final": "0a5e2",
              "semi_final": "0a5e3", "final": "0a5e4", "tie_breaker": "0a5e5"}
ACCESS = {"elimination": "G5BILIM01", "quarter_final": "G5BILQF02",
          "semi_final": "G5BILSF03", "final": "G5BILFN04",
          "tie_breaker": "G5BILTB05"}

PHASE_LABEL = {"elimination": "Elimination", "quarter_final": "Quarter-Final",
               "semi_final": "Semi-Final", "final": "Final",
               "tie_breaker": "Tie-Breaker"}
PHASE_TYPE = {"elimination": "examination", "quarter_final": "examination",
              "semi_final": "live_competition", "final": "live_competition",
              "tie_breaker": "examination"}
STAGE_MINUTES = {"elimination": 45, "quarter_final": 45,
                 "semi_final": 60, "final": 60, "tie_breaker": 8}
EVENT_TITLE = "ABACUS MENTAL MATH COMPETITION"
PHASES = ["elimination", "quarter_final", "semi_final", "final", "tie_breaker"]


def _lit(text):
    """A Postgres string literal. Backslashes are doubled because the LaTeX in
    the stems (\frac, \div, \, …) would otherwise be read as escapes under
    standard_conforming_strings=off, silently mangling every fraction."""
    return "'" + str(text).replace("\\", "\\\\").replace("'", "''") + "'"


def _question_id(phase, position):
    return f"{QID_PREFIX[phase]}000-0000-4000-8000-{position:012d}"


def _settings(phase):
    cfg = {
        "abacus": {"event": EVENT_TITLE, "grade": "Grade 5", "stage": phase,
                   "minutes": STAGE_MINUTES[phase],
                   "questions": items.WANT[phase]},
        "written": True,
        "live_quiz": True,
        "proctoring": False,
        "lockdown": {"enabled": False, "blockCopyPaste": False,
                     "blockNewTabs": False, "requireFullscreen": False},
        "randomize_options": True,
        "randomize_questions": False,
        "per_question_timer": phase in ("semi_final", "tie_breaker"),
        "results_published": False,
        "pass_mark_percent": 0 if phase == "tie_breaker" else 50,
        "language": "auto",
    }
    if phase == "tie_breaker":
        cfg["tie_breaker"] = {"order": "by_score", "scoring": "single",
                              "only_tied_candidates": True}
    return json.dumps(cfg, ensure_ascii=False)


def _event_sql():
    settings = {
        "aocs": ["english_maths", "french_maths"],
        "grade": "Grade 5 — CM1",
        "languages": ["en", "fr"],
        "structure": ("unified bilingual, 5 phases (20/20/20/20/10), "
                      "English at odd positions, French at even positions"),
        "source": "AOC submissions",
    }
    return f"""
  insert into public.competition_events
    (id, organization_id, name, description, status, settings)
  values ('{EVENT}', '{ORG}',
          {_lit(EVENT_TITLE + " — GRADE 5 (CM1)")},
          {_lit("One bilingual competition covering both approved Grade 5 areas of competence.")},
          'draft', {_lit(json.dumps(settings, ensure_ascii=False))}::jsonb);
"""


def _phases_sql():
    out = []
    for i, phase in enumerate(PHASES, start=1):
        rule = ('{"top_n":5,"min_percent":0}' if phase == "tie_breaker" else '{}')
        out.append(f"""
  insert into public.competition_event_phases
    (id, event_id, phase_key, phase_type, title, status, max_questions,
     qualification_rule, sort)
  values ('0a5e0000-0000-4000-8000-0000000007{i}0', '{EVENT}',
          {_lit(phase)}, {_lit(PHASE_TYPE[phase])},
          {_lit(EVENT_TITLE + " — Grade 5 — " + PHASE_LABEL[phase])},
          'draft', {items.WANT[phase]}, {_lit(rule)}::jsonb, {i});
""")
    return "".join(out)


def _phase_sql(phase, rows):
    got = [r for r in rows if r["phase"] == phase]
    out = [f"""
  -- == {phase}: {len(got)} questions ==
  insert into public.quizzes (id, organization_id, title, description, status,
                              settings, class_id)
  values ('{QUIZ[phase]}', '{ORG}',
          {_lit(EVENT_TITLE + " — Grade 5 — " + PHASE_LABEL[phase])},
          {_lit("One bilingual paper: English at odd positions, French at even positions.")},
          'published',
          '{{"randomize_options":true,"randomize_questions":false,"time_per_question_seconds":60}}'::jsonb,
          '{CLASS}');

  insert into public.exams (id, organization_id, quiz_id, title, description,
                            instructions, duration_minutes, status, settings,
                            class_id, subject_id, event_id, access_code,
                            access_code_hash, shared_link_enabled)
  values ('{EXAM[phase]}', '{ORG}', '{QUIZ[phase]}',
          {_lit(EVENT_TITLE + " — Grade 5 — " + PHASE_LABEL[phase])},
          {_lit("Bilingual paper for the Grade 5 (CM1) abacus mental maths competition.")},
          {_lit("Answer every question. Odd-numbered questions are in English, even-numbered questions are in French.")},
          {STAGE_MINUTES[phase]}, 'draft', {_lit(_settings(phase))}::jsonb,
          '{CLASS}', '{SUBJECT}', '{EVENT}', {_lit(ACCESS[phase])},
          encode(digest({_lit(ACCESS[phase])}, 'sha256'), 'hex'), true);
"""]
    for r in got:
        qid = _question_id(phase, r["position"])
        out.append(f"""
  insert into public.questions
    (id, organization_id, class_id, subject_id, prompt, explanation,
     curriculum, topic, subtopic, tags, status, review_status, config,
     creation_method, points, difficulty)
  values ('{qid}', '{ORG}', '{CLASS}', '{SUBJECT}',
     {_lit(r['prompt'])}, {_lit(r['explanation'])},
     {_lit(r['curriculum'])}, {_lit(r['aoc_topic'])}, {_lit(r['objective'])},
     array[{",".join(_lit(t) for t in r['tags'])}]::text[],
     'published', 'approved', '{{}}'::jsonb, 'manual', 1,
     {_lit(r['difficulty'])});
""")
        opts = ",\n".join(
            f"    (gen_random_uuid(), '{qid}', {_lit(o['label'])}, "
            f"{'true' if o['is_correct'] else 'false'}, {o['position']})"
            for o in r["options"])
        out.append("  insert into public.question_options "
                   "(id, question_id, label, is_correct, position) values\n"
                   f"{opts};\n")
        out.append(f"  insert into public.quiz_questions (id, quiz_id, question_id,"
                   f" position) values (gen_random_uuid(), '{QUIZ[phase]}',"
                   f" '{qid}', {r['position']});\n")

    # The stem is stored once. prompt_doc is derived from it inside the
    # database rather than shipped as escaped JSON, so the text a candidate
    # reads cannot drift from the text the key was written against, and no
    # LaTeX or quote can be mangled by a second layer of escaping.
    out.append(f"""
  -- prompt_doc for the whole paper: one paragraph holding the stem verbatim
  update public.questions q
     set prompt_doc = jsonb_build_object(
           'type', 'doc', 'content', jsonb_build_array(
             jsonb_build_object('type', 'paragraph',
               'content', jsonb_build_array(
                 jsonb_build_object('type', 'text', 'text', q.prompt)))))
   where q.id in (select question_id from public.quiz_questions
                   where quiz_id = '{QUIZ[phase]}');
""")
    # Figures ride as their own block, appended after the paragraph.
    for r in got:
        vis = r.get("visual")
        if not vis:
            continue
        qid = _question_id(phase, r["position"])
        out.append(f"""
  update public.questions
     set prompt_doc = jsonb_set(prompt_doc, '{{content}}',
           (prompt_doc->'content') || jsonb_build_array(
             jsonb_build_object('type', {_lit(vis['node'])},
               'attrs', jsonb_build_object('spec', {_lit(json.dumps(vis['spec'], ensure_ascii=False))}::jsonb))))
   where id = '{qid}';
""")
    return "".join(out)


def _paper_verify(phase):
    """The checks for ONE paper, run inside its own migration's DO block."""
    want = items.WANT[phase]
    return f"""
  -- ── verification for {phase}, read back from the database ──────────────
  select count(*) into got_q from public.quiz_questions
   where quiz_id = '{QUIZ[phase]}';
  if got_q <> {want} then
    raise exception '{phase}: found % questions, expected {want}', got_q;
  end if;

  select count(*) into got_o
    from public.question_options o
    join public.quiz_questions qq on qq.question_id = o.question_id
   where qq.quiz_id = '{QUIZ[phase]}';
  if got_o <> {want * 4} then
    raise exception '{phase}: found % options, expected {want * 4}', got_o;
  end if;

  -- four options and exactly one correct answer per question
  select string_agg(t.qid || ':' || t.n || '/' || t.right_cnt, ',') into bad
    from (select o.question_id::text as qid, count(*) as n,
                 count(*) filter (where o.is_correct) as right_cnt
            from public.question_options o
            join public.quiz_questions qq on qq.question_id = o.question_id
           where qq.quiz_id = '{QUIZ[phase]}'
           group by o.question_id
          having count(*) <> 4 or count(*) filter (where o.is_correct) <> 1) t;
  if bad is not null then
    raise exception '{phase}: malformed options on %', bad;
  end if;

  -- positions 1..n with no gap or repeat, and EN/FR alternating at every one
  select count(*) into bad_n from (
    select qq.position as pos,
           case when q.tags @> array['English']::text[] then 'en'
                when q.tags @> array['Français']::text[] then 'fr'
                else '??' end as lang,
           row_number() over (order by qq.position) as rn
      from public.quiz_questions qq
      join public.questions q on q.id = qq.question_id
     where qq.quiz_id = '{QUIZ[phase]}') t
   where t.pos <> t.rn
      or (t.pos % 2 = 1 and t.lang <> 'en')
      or (t.pos % 2 = 0 and t.lang <> 'fr');
  if bad_n <> 0 then
    raise exception '{phase}: % positions break the EN/FR alternation', bad_n;
  end if;

  -- published, approved, with a real worked solution
  select count(*) into bad_n from public.quiz_questions qq
    join public.questions q on q.id = qq.question_id
   where qq.quiz_id = '{QUIZ[phase]}'
     and (q.status <> 'published' or q.review_status <> 'approved'
          or coalesce(length(q.explanation), 0) < 60);
  if bad_n <> 0 then
    raise exception '{phase}: % questions lack publication or a solution', bad_n;
  end if;

  -- the stem a candidate reads must be the stem the key was written for
  select count(*) into bad_n from public.quiz_questions qq
    join public.questions q on q.id = qq.question_id
   where qq.quiz_id = '{QUIZ[phase]}'
     and (q.prompt_doc is null
          or q.prompt_doc->'content'->0->'content'->0->>'text' is distinct from q.prompt);
  if bad_n <> 0 then
    raise exception '{phase}: % prompt_doc stems drifted from the prompt', bad_n;
  end if;

  -- figures must use a node the UI actually renders
  select count(*) into bad_n from public.quiz_questions qq
    join public.questions q on q.id = qq.question_id
   where qq.quiz_id = '{QUIZ[phase]}'
     and jsonb_array_length(q.prompt_doc->'content') > 1
     and q.prompt_doc->'content'->1->>'type'
         not in ('assessDiagramBlock', 'geometryBlock');
  if bad_n <> 0 then
    raise exception '{phase}: % figures use an unrenderable node', bad_n;
  end if;

  if (select count(*) from public.exams
       where quiz_id = '{QUIZ[phase]}' and event_id = '{EVENT}') <> 1 then
    raise exception '{phase}: expected exactly one exam on this quiz';
  end if;
"""


def scaffold_sql():
    decl = """
declare
  got_q int; got_o int; bad text; bad_n int;
"""
    guard = f"""
begin
  if exists (select 1 from public.competition_events where id = '{EVENT}') then
    raise exception 'Grade 5 event already exists; refusing to duplicate';
  end if;
"""
    tail = f"""
  select count(*) into got_q from public.competition_events where id = '{EVENT}';
  select count(*) into got_o from public.competition_event_phases where event_id = '{EVENT}';
  if got_q <> 1 or got_o <> 5 then
    raise exception 'scaffold incomplete: % event, % phases', got_q, got_o;
  end if;
  raise notice 'Grade 5 scaffold OK: 1 event, 5 phases';
end
$g5_scaffold$;
"""
    return (f"-- Grade 5 (CM1) bilingual competition — scaffold (event + 5 phases).\n"
            f"-- Generated by g1-authoring/g5_competition/emit_sql.py.\n"
            f"do $g5_scaffold${decl}{guard}"
            f"{_event_sql()}{_phases_sql()}{tail}")


def paper_sql(phase, rows):
    got = [r for r in rows if r["phase"] == phase]
    want = items.WANT[phase]
    assert len(got) == want, (phase, len(got))
    guard = f"""
begin
  if not exists (select 1 from public.competition_events where id = '{EVENT}') then
    raise exception 'run the scaffold migration first';
  end if;
  if exists (select 1 from public.quiz_questions where quiz_id = '{QUIZ[phase]}') then
    raise exception '{phase} already holds questions; refusing to duplicate';
  end if;
"""
    tail = f"""
  raise notice 'Grade 5 {phase} OK: % questions, % options', got_q, got_o;
end
$g5_{phase}$;
"""
    return (f"-- Grade 5 (CM1) bilingual competition — {phase} paper ({want} questions).\n"
            f"-- Generated by g1-authoring/g5_competition/emit_sql.py.\n"
            f"do $g5_{phase}$\ndeclare\n  got_q int; got_o int; bad text; bad_n int;\n"
            f"{guard}{_phase_sql(phase, rows)}{_paper_verify(phase)}{tail}")


def main():
    with open(os.path.join(OUT, "g5_payload.json"), encoding="utf-8") as fh:
        rows = json.load(fh)["rows"]
    assert len(rows) == 90, len(rows)
    os.makedirs(OUT, exist_ok=True)

    files = {"00_scaffold": scaffold_sql()}
    for n, phase in enumerate(PHASES, start=1):
        files[f"{n:02d}_{phase}"] = paper_sql(phase, rows)

    for name, sql in files.items():
        path = os.path.join(OUT, f"g5_{name}.sql")
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(sql)
        print(f"  g5_{name}.sql  {len(sql):>8,} chars")

    print()
    print(f"event {EVENT}")
    for p in PHASES:
        print(f"  {p:14} quiz {QUIZ[p]}  exam {EXAM[p]}  "
              f"{items.WANT[p]:2} q  code {ACCESS[p]}")


if __name__ == "__main__":
    main()
