"""Emit each paper in small, individually digest-checked chunks.

Why chunks: the paper has to travel to the database as SQL text, and a single
20-question statement is far too much opaque base64 to hand across reliably. A
chunk is a few kilobytes, and each one carries the md5 of exactly the text it
should decode to, so a corrupted transfer fails loudly instead of storing a
question whose stem no longer matches its key.

Chunk 0 of a paper also creates the quiz and its exam. The last chunk runs the
full-paper verification, so a paper is only complete when its own checks pass.

Run: python3 emit_chunks.py            # writes out/chunks/*.sql
"""
from __future__ import annotations

import base64
import hashlib
import importlib.util as ilu
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.append(os.path.join(HERE, "..", "comp_rebuild"))

import items  # noqa: E402

_spec = ilu.spec_from_file_location("g5_emit_sql", os.path.join(HERE, "emit_sql.py"))
_pub = ilu.module_from_spec(_spec)
_spec.loader.exec_module(_pub)

ACCESS, CLASS, EVENT, EXAM = _pub.ACCESS, _pub.CLASS, _pub.EVENT, _pub.EXAM
ORG, PHASES, PHASE_LABEL = _pub.ORG, _pub.PHASES, _pub.PHASE_LABEL
QID_PREFIX, QUIZ, SUBJECT = _pub.QID_PREFIX, _pub.QUIZ, _pub.SUBJECT
_settings, _paper_verify = _pub._settings, _pub._paper_verify

OUT = os.path.join(HERE, "out", "chunks")
RS, FS = "\x1e", "\x1f"
EVENT_TITLE = "ABACUS MENTAL MATH COMPETITION"
CHUNK = 2     # questions per chunk: small enough to copy byte-exact
# Questions already loaded, per phase; chunks cover what is left.
DONE = {'elimination': 20, 'quarter_final': 20, 'semi_final': 20, 'final': 5}


def _lit(text):
    bslash = chr(92)
    body = str(text).replace(bslash, bslash + bslash).replace("'", "''")
    return "'" + body + "'"


def _topics():
    seen = []
    for it in items.build():
        if it["aoc_topic"] not in seen:
            seen.append(it["aoc_topic"])
    return seen


def _row(r, tidx):
    correct_at = r["options"].index(r["correct"])
    fields = [str(r["position"]), r["language"], r["difficulty"],
              str(tidx[r["aoc_topic"]]), r["objective"], r["prompt"],
              r["solution"], *r["options"], str(correct_at)]
    for f in fields:
        assert RS not in f and FS not in f
    return FS.join(fields)


def _figures(phase, got):
    out = []
    for r in got:
        vis = r.get("visual")
        if not vis:
            continue
        qid = f"{QID_PREFIX[phase]}000-0000-4000-8000-{r['position']:012d}"
        out.append(f"""
  update public.questions
     set prompt_doc = jsonb_set(prompt_doc, '{{content}}',
           (prompt_doc->'content') || jsonb_build_array(
             jsonb_build_object('type', {_lit(vis['node'])},
               'attrs', jsonb_build_object('spec',
                 {_lit(json.dumps(vis['spec'], ensure_ascii=False))}::jsonb))))
   where id = '{qid}';""")
    return "".join(out)


QUIZ_SQL = """  insert into public.quizzes (id, organization_id, title, description, status,
                              settings, class_id)
  values ('{quiz}', '{org}',
          {title},
          'One bilingual paper: English at odd positions, French at even positions.',
          'published',
          '{{"randomize_options":true,"randomize_questions":false,"time_per_question_seconds":60}}'::jsonb,
          '{cls}');
"""

# The exam is attached only after the paper holds its questions: the database
# refuses to attach an examination to an empty paper
# (EXAM_PAPER_CONTENT_INVALID), so the last chunk of each paper creates it.
EXAM_SQL = """  insert into public.exams (id, organization_id, quiz_id, title, description,
                            instructions, duration_minutes, status, settings,
                            class_id, subject_id, event_id, access_code,
                            access_code_hash, shared_link_enabled)
  values ('{exam}', '{org}', '{quiz}',
          {title},
          'Bilingual paper for the Grade 5 (CM1) abacus mental maths competition.',
          'Answer every question. Odd-numbered questions are in English, even-numbered questions are in French.',
          {minutes}, 'draft', {settings}::jsonb,
          '{cls}', '{subject}', '{event}', {access},
          encode(digest({access}, 'sha256'), 'hex'), true);
"""

BODY_SQL = """  for rowtext in select regexp_split_to_table(blob, chr(30)) loop
    rec := regexp_split_to_array(rowtext, chr(31));
    p := rec[1]::int;
    lang := rec[2];
    cur  := case when lang = 'en' then 'english' else 'beninese' end;
    new_qid := ('{prefix}000-0000-4000-8000-' || lpad(p::text, 12, '0'))::uuid;

    insert into public.questions
      (id, organization_id, class_id, subject_id, type, prompt, explanation,
       prompt_doc, curriculum, topic, subtopic, tags, status, review_status,
       config, creation_method, points, difficulty)
    values (new_qid, '{org}', '{cls}', '{subject}', 'single_choice', rec[6], rec[7],
            jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
              jsonb_build_object('type', 'paragraph', 'content',
                jsonb_build_array(jsonb_build_object('type', 'text',
                  'text', rec[6]))))),
            cur, topics[rec[4]::int + 1], rec[5],
            array['Grade 5', 'CM1', '{event_title}', '{label}',
                  case when lang = 'en' then 'English' else 'Français' end,
                  'Bilingual']::text[],
            'published', 'approved', '{{}}'::jsonb, 'manual', 1, rec[3]);

    for i in 0 .. 3 loop
      insert into public.question_options
        (id, question_id, label, is_correct, position)
      -- rec is 1-based: options occupy rec[8..11], the key slot is rec[12]
      values (gen_random_uuid(), new_qid, rec[8 + i], (i = rec[12]::int), i);
    end loop;

    insert into public.quiz_questions (id, quiz_id, question_id, position)
    values (gen_random_uuid(), '{quiz}', new_qid, p);
  end loop;
"""


def chunk_sql(phase, got, index, total, topics, tidx, is_last, first_chunk):
    blob = RS.join(_row(r, tidx) for r in got)
    packed = base64.b64encode(blob.encode("utf-8")).decode("ascii")
    digest = hashlib.md5(blob.encode("utf-8")).hexdigest()
    first, last = got[0]["position"], got[-1]["position"]
    topic_sql = "array[" + ", ".join(_lit(t) for t in topics) + "]::text[]"

    common = dict(org=ORG, cls=CLASS, subject=SUBJECT, event=EVENT,
                  quiz=QUIZ[phase], event_title=EVENT_TITLE,
                  label=PHASE_LABEL[phase], prefix=QID_PREFIX[phase])

    head = ""
    if first_chunk:
        head = QUIZ_SQL.format(
            title=_lit(EVENT_TITLE + " - Grade 5 - " + PHASE_LABEL[phase]),
            **common)
    tail_exam = ""
    if is_last:
        tail_exam = EXAM_SQL.format(
            exam=EXAM[phase],
            title=_lit(EVENT_TITLE + " - Grade 5 - " + PHASE_LABEL[phase]),
            minutes=45 if phase in ("elimination", "quarter_final")
            else (8 if phase == "tie_breaker" else 60),
            settings=_lit(_settings(phase)),
            access=_lit(ACCESS[phase]), **common)

    guard_prev = ""
    if index > 0:
        guard_prev = f"""
  select count(*) into got_q from public.quiz_questions
   where quiz_id = '{QUIZ[phase]}';
  if got_q <> {first - 1} then
    raise exception 'expected {first - 1} questions before this chunk, found %', got_q;
  end if;
"""
    tail = _paper_verify(phase) if is_last else f"""
  select count(*) into got_q from public.quiz_questions
   where quiz_id = '{QUIZ[phase]}';
  if got_q <> {last} then
    raise exception 'expected {last} questions after this chunk, found %', got_q;
  end if;
"""

    return f"""-- Grade 5 (CM1) {phase}: questions {first}-{last} of {items.WANT[phase]}
-- (chunk {index + 1} of {total}). Generated by emit_chunks.py. Do not hand-edit.
do $g5_{phase}_{index}$
declare
  packed text := '{packed}';
  blob text;
  topics text[] := {topic_sql};
  got_q int; got_o int; bad text; bad_n int;
  rowtext text; rec text[]; p int; new_qid uuid; lang text; cur text; i int;
begin
  if not exists (select 1 from public.competition_events where id = '{EVENT}') then
    raise exception 'run the scaffold migration first';
  end if;
  blob := convert_from(decode(packed, 'base64'), 'UTF8');
  if md5(blob) <> '{digest}' then
    raise exception 'chunk digest mismatch: expected {digest}, got %', md5(blob);
  end if;
  if exists (select 1 from public.questions
              where id in (select ('{QID_PREFIX[phase]}000-0000-4000-8000-'
                                   || lpad(g::text, 12, '0'))::uuid
                             from generate_series({first}, {last}) g)) then
    raise exception 'questions {first}-{last} already exist; refusing to duplicate';
  end if;
{guard_prev}{head}
{BODY_SQL.format(**common)}{_figures(phase, got)}{tail_exam}{tail}
end
$g5_{phase}_{index}$;
"""


def main():
    bank = items.build()
    topics = _topics()
    tidx = {t: i for i, t in enumerate(topics)}
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        os.remove(os.path.join(OUT, f))

    n = 0
    for phase in PHASES:
        got = [r for r in bank if r["phase"] == phase]
        start = DONE.get(phase, 0)
        rest = got[start:]
        chunks = [rest[i:i + CHUNK] for i in range(0, len(rest), CHUNK)]
        for j, part in enumerate(chunks):
            first_chunk = (j == 0 and start == 0)
            sql = chunk_sql(phase, part, start + j * CHUNK, len(chunks) + j,
                            topics, tidx, j == len(chunks) - 1, first_chunk)
            name = f"g5_{n:02d}_{phase}_{j}.sql"
            with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
                fh.write(sql)
            print(f"  {name:34} q{part[0]['position']:>2}-{part[-1]['position']:<2} "
                  f"{len(sql):>6,} chars")
            n += 1
    print(f"\n{n} chunks → {OUT}")


if __name__ == "__main__":
    main()
