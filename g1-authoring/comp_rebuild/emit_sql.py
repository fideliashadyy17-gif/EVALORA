"""Turn out/questions.json into the SQL that rebuilds the five papers.

The SQL it emits is deliberately conservative:

1. guard: refuse to run if any student work exists in the five papers;
2. for each phase, pair the new question with the question currently at that
   position and UPDATE it in place (UUID preserved);
3. rewrite that question's four options in place, again preserving option UUIDs
   where a row already exists;
4. only then remove surplus rows (a 20-question paper keeps 20, a 10-question
   paper keeps 10) — and only when the guard proved no student work exists.
"""
from __future__ import annotations

import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")

QUIZ = {
    "elimination": "61e3214e-4060-6b1b-b078-7ff68821b95a",
    "quarter_final": "020cb4e0-3d90-33a5-6153-f7161f2eb8aa",
    "semi_final": "c6417ad1-0968-17af-6c76-424de725be43",
    "final": "fce05dd0-1335-4703-ae44-1930d832121f",
    "tie_breaker": "5dc4de25-31c0-6d95-ae6b-382982a6a52d",
}
ORG = "0a400000-0000-4000-8000-000000000001"
CLASS = "0a400000-0000-4000-8000-000000000101"


def sql_str(value):
    if value is None:
        return "null"
    return "'" + str(value).replace("'", "''") + "'"


def sql_json(value):
    return sql_str(json.dumps(value, ensure_ascii=False)) + "::jsonb"


def emit(records):
    out = []
    a = out.append

    for phase, quiz in QUIZ.items():
        rows = sorted([r for r in records if r["phase"] == phase],
                      key=lambda r: r["position"])
        a("-- " + "=" * 74)
        a("-- %s (%s) — %d questions" % (phase.upper(), quiz, len(rows)))
        a("-- " + "=" * 74)

        for r in rows:
            pos = r["position"]
            tags = "array[%s]::text[]" % ", ".join(sql_str(t) for t in r["tags"])
            a("-- %s  position %d  (%s, %s)" % (r["qid"], pos, r["language"], r["difficulty"]))
            a("""
with target as (
  select qq.id as link_id, qq.question_id as qid
    from public.quiz_questions qq
   where qq.quiz_id = %(quiz)s and qq.position = %(pos)d
), upd as (
  update public.questions q set
    prompt          = %(prompt)s,
    prompt_doc      = %(pdoc)s,
    explanation     = %(solution)s,
    explanation_doc = null,
    topic           = %(topic)s,
    subtopic        = %(objective)s,
    curriculum      = %(curriculum)s,
    type            = 'single_choice',
    status          = 'published',
    review_status   = 'approved',
    difficulty      = %(difficulty)s,
    points          = 1,
    tags            = %(tags)s,
    config          = '{}'::jsonb,
    organization_id = %(org)s,
    class_id        = %(klass)s,
    creation_method = 'manual',
    updated_at      = now()
  from target t
  where q.id = t.qid
  returning q.id
)
select count(*) as updated from upd;""" % dict(
                quiz=sql_str(quiz), pos=pos, prompt=sql_str(r["prompt"]),
                pdoc=sql_json(r["prompt_doc"]), solution=sql_str(r["solution"]),
                topic=sql_str(r["aoc_topic"]), objective=sql_str(r["objective"]),
                curriculum=sql_str(r["curriculum"]), difficulty=sql_str(r["difficulty"]),
                tags=tags, org=sql_str(ORG), klass=sql_str(CLASS)))

            # options: update existing rows by position, insert any that are missing
            a("""
with target as (
  select qq.question_id as qid
    from public.quiz_questions qq
   where qq.quiz_id = %(quiz)s and qq.position = %(pos)d
), opts(pos, label, is_correct, cdoc) as (values
%(values)s
), upd as (
  update public.question_options o set
    label = v.label, is_correct = v.is_correct, content_doc = v.cdoc
  from target t
  join opts v on true
  join public.question_options e on e.question_id = t.qid and e.position = v.pos
  where o.id = e.id
  returning o.id
)
insert into public.question_options (question_id, label, is_correct, position, content_doc)
select t.qid, v.label, v.is_correct, v.pos, v.cdoc
  from target t cross join opts v
 where not exists (select 1 from public.question_options x
                    where x.question_id = t.qid and x.position = v.pos);""" % dict(
                quiz=sql_str(quiz), pos=pos,
                values=",\n".join(
                    "  (%d, %s, %s, %s)" % (
                        o["position"], sql_str(o["label"]),
                        "true" if o["is_correct"] else "false",
                        sql_json(o["content_doc"]) if o["content_doc"] else "null")
                    for o in r["options"])))
            a("")

        # surplus rows, guarded by the window above
        a("""
-- surplus question links / questions in this paper (no student work exists)
delete from public.question_options o
 where o.question_id in (
   select qq.question_id from public.quiz_questions qq
    where qq.quiz_id = %(quiz)s and qq.position > %(n)d
 );
delete from public.questions q
 where q.id in (select qq.question_id from public.quiz_questions qq
                 where qq.quiz_id = %(quiz)s and qq.position > %(n)d);
delete from public.quiz_questions qq
 where qq.quiz_id = %(quiz)s and qq.position > %(n)d;

-- renumber positions 1..n so the paper reads in order
with ordered as (
  select id, row_number() over (order by position) as rn
    from public.quiz_questions where quiz_id = %(quiz)s
)
update public.quiz_questions qq set position = o.rn
  from ordered o where qq.id = o.id and qq.position <> o.rn;
""" % dict(quiz=sql_str(quiz), n=len(rows)))
        a("")

    return "\n".join(out)


if __name__ == "__main__":
    records = json.load(open(os.path.join(OUT, "questions.json"), encoding="utf-8"))
    body = emit(records)
    head = open(os.path.join(HERE, "import_head.sql"), encoding="utf-8").read()
    tail = open(os.path.join(HERE, "import_tail.sql"), encoding="utf-8").read()
    sql = head + "\n" + body + "\n" + tail
    path = os.path.join(OUT, "rebuild.sql")
    open(path, "w", encoding="utf-8").write(sql)
    print("wrote", path, len(sql), "bytes")
