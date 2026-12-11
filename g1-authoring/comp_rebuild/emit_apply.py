"""Emit one phase's rebuild as a SINGLE self-verifying SQL statement.

Why one statement: the SQL console runs only the last statement of a
multi-statement string, so the rebuild and its own verification must live in one
``DO`` block. That also makes it atomic — ``DO`` runs in a transaction, so any
exception rolls the whole phase back.

Payload economy: numeric pictures travel as short codes (``C:10,10,10,4``,
``L:20|0,5,8``, ``G:4:1,1,1,1;6:1,1,1,1,1,1``) and are expanded back into full
diagram specs inside the database. ``codec.selftest`` proves the round trip is
lossless before anything is sent. Shape constructions for answer options keep
their spec whole, in a small side table indexed by the option — replaying them
in PL/pgSQL would mean duplicating the geometry model.

The verification at the end re-reads the database rather than trusting the
payload: counts, position sequence, option sets, publication state, renderable
diagram kinds, and the English/French alternation detected from the stem text.
"""
from __future__ import annotations

import json
import os
import sys

import codec

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")

QUIZ = {
    "elimination": "61e3214e-4060-6b1b-b078-7ff68821b95a",
    "quarter_final": "020cb4e0-3d90-33a5-6153-f7161f2eb8aa",
    "semi_final": "c6417ad1-0968-17af-6c76-424de725be43",
    "final": "fce05dd0-1335-4703-ae44-1930d832121f",
    "tie_breaker": "5dc4de25-31c0-6d95-ae6b-382982a6a52d",
}
LABEL = {"elimination": "Elimination", "quarter_final": "Quarter-Final",
         "semi_final": "Semi-Final", "final": "Final", "tie_breaker": "Tie-Breaker"}
ORG = "0a400000-0000-4000-8000-000000000001"
CLASS = "0a400000-0000-4000-8000-000000000101"

BODY = r"""
do $rebuild$
declare
  payload jsonb := $payload$%(payload)s$payload$::jsonb;
  shapes  jsonb := $shapes$%(shapes)s$shapes$::jsonb;
  quiz    uuid  := '%(quiz)s'::uuid;
  want    int   := %(want)d;
  row_    jsonb;
  opt     jsonb;
  target  uuid;
  spec    jsonb;
  pdoc    jsonb;
  code    text;
  got_q   int;
  got_o   int;
  bad     text;
  detected text;
  n_vis   int := 0;
begin
  ------------------------------------------------------------------ guard
  -- Question content a candidate has already answered must never be swapped
  -- underneath them.
  if exists (select 1 from public.exam_answers ea
               join public.quiz_questions qq on qq.question_id = ea.question_id
              where qq.quiz_id = quiz)
     or exists (select 1 from public.question_usage qu
                  join public.quiz_questions qq on qq.question_id = qu.question_id
                 where qq.quiz_id = quiz)
     or exists (select 1 from public.exam_candidates ec
                  join public.exams e on e.id = ec.exam_id
                 where e.quiz_id = quiz) then
    raise exception 'REFUSING: student work exists in paper %%', quiz;
  end if;

  --------------------------------------------------------------- rebuild
  for row_ in select * from jsonb_array_elements(payload) loop
    select question_id into target
      from public.quiz_questions
     where quiz_id = quiz and position = (row_->>0)::int;
    if target is null then
      raise exception 'no question at position %% in %%', row_->>0, quiz;
    end if;

    pdoc := jsonb_build_object('type','doc','content', jsonb_build_array(
      jsonb_build_object('type','paragraph','content', jsonb_build_array(
        jsonb_build_object('type','text','text', row_->>1)))));

    ------------------------------------------------- stem picture
    code := coalesce(row_->>2, '');
    if code <> '' then
      n_vis := n_vis + 1;

      if code like 'C:%%' or code like 'CT:%%' then
        -- counters in columns: C:10,10,10,4   CT:title|10,10,10,4
        spec := jsonb_build_object(
          'version', 1, 'kind', 'shape_pattern',
          'title', case when code like 'CT:%%' then split_part(substr(code,4),'|',1) else '' end,
          'patterns', jsonb_build_array(jsonb_build_object(
            'label', '', 'squares', 0, 'columns',
            (select jsonb_agg(jsonb_build_object('count', c::int, 'shade', false))
               from unnest(string_to_array(
                 case when code like 'CT:%%' then split_part(substr(code,4),'|',2)
                      else substr(code,3) end, ',')) c))));

      elsif code like 'G:%%' or code like 'GT:%%' then
        -- labelled groups: G:4:1,1,1,1;6:1,1,1,1,1,1   GT:title|...
        spec := jsonb_build_object(
          'version', 1, 'kind', 'shape_pattern',
          'title', case when code like 'GT:%%' then split_part(substr(code,4),'|',1) else '' end,
          'patterns', (select jsonb_agg(jsonb_build_object(
              'label', split_part(g,':',1), 'squares', 0, 'columns',
              (select jsonb_agg(jsonb_build_object('count', c::int, 'shade', false))
                 from unnest(string_to_array(split_part(g,':',2), ',')) c)))
            from unnest(string_to_array(
              case when code like 'GT:%%' then split_part(substr(code,4),'|',2)
                   else substr(code,3) end, ';')) g));

      elsif code like 'L:%%' or code like 'LT:%%' then
        -- number line: L:20|0,5,8,10   LT:title|20|0,5,8
        spec := jsonb_build_object(
          'version', 1, 'kind', 'double_number_line',
          'title', case when code like 'LT:%%' then split_part(substr(code,4),'|',1) else '' end,
          'lines', jsonb_build_array(jsonb_build_object(
            'label', case when code like 'LT:%%' then split_part(substr(code,4),'|',1) else '' end,
            'unit', '',
            'max', (case when code like 'LT:%%' then split_part(substr(code,4),'|',2)
                         else split_part(substr(code,3),'|',1) end)::int,
            'ticks', (select jsonb_agg(jsonb_build_object('at', t::int, 'label', t))
                        from unnest(string_to_array(
                          case when code like 'LT:%%' then split_part(substr(code,4),'|',3)
                               else split_part(substr(code,3),'|',2) end, ',')) t))));

      elsif code like 'T:%%' then
        -- table: T:title|Tens,Ones|2,5
        spec := jsonb_build_object(
          'version', 1, 'kind', 'table',
          'title', split_part(substr(code,3),'|',1),
          'columns', (select jsonb_agg(x)
                        from unnest(string_to_array(split_part(substr(code,3),'|',2), ',')) x),
          'rows', (select jsonb_agg(
                          (select jsonb_agg(ltrim(y))
                             from unnest(string_to_array(r,',')) y))
                     from unnest(string_to_array(split_part(substr(code,3),'|',3), ';')) r));
      else
        raise exception 'unknown visual code %% at position %%', code, row_->>0;
      end if;

      pdoc := jsonb_set(pdoc, '{content}', (pdoc->'content') ||
        jsonb_build_array(jsonb_build_object(
          'type','assessDiagramBlock','attrs',
          jsonb_build_object('spec', spec))));
    end if;

    update public.questions set
      prompt = row_->>1, prompt_doc = pdoc, explanation = row_->>3,
      explanation_doc = null, topic = row_->>4, subtopic = row_->>5,
      curriculum = row_->>6, difficulty = row_->>7, type = 'single_choice',
      status = 'published', review_status = 'approved', points = 1,
      config = '{}'::jsonb, organization_id = '%(org)s'::uuid,
      class_id = '%(class)s'::uuid, creation_method = 'manual',
      tags = array['Grade 1','CI','Abacus Mental Math Competition','%(label)s',
                   case when row_->>6 = 'english' then 'English'
                        else 'Français' end]::text[],
      updated_at = now()
    where id = target;

    ---------------------------------------------- options
    for opt in select * from jsonb_array_elements(row_->8) loop
      update public.question_options
         set label = opt->>0,
             is_correct = (opt->>1)::int = 1,
             content_doc = case when (opt->>2) = '' then null
                                else jsonb_build_object('type','doc','content',
                                  jsonb_build_array(jsonb_build_object(
                                    'type','geometryBlock','attrs',
                                    jsonb_build_object(
                                      'spec', shapes->((opt->>2)::int))))) end
       where question_id = target and position = (opt->>3)::int;
    end loop;
    delete from public.question_options where question_id = target and position > 3;
  end loop;

  -- Anything past the paper's length goes, then positions renumber 1..n.
  delete from public.question_options o
   where o.question_id in (select question_id from public.quiz_questions
                            where quiz_id = quiz and position > want);
  delete from public.questions q
   where q.id in (select question_id from public.quiz_questions
                   where quiz_id = quiz and position > want);
  delete from public.quiz_questions where quiz_id = quiz and position > want;

  update public.quiz_questions qq set position = -r.rn
    from (select id, row_number() over (order by position) as rn
            from public.quiz_questions where quiz_id = quiz) r
   where qq.id = r.id;
  update public.quiz_questions set position = -position
   where quiz_id = quiz and position < 0;

  ------------------------------------------------------- verification
  select count(*) into got_q from public.quiz_questions where quiz_id = quiz;
  select count(*) into got_o from public.question_options o
    join public.quiz_questions qq on qq.question_id = o.question_id
   where qq.quiz_id = quiz;

  if got_q <> want then
    raise exception 'VERIFY FAIL: %% questions, expected %%', got_q, want;
  end if;
  if got_o <> want * 4 then
    raise exception 'VERIFY FAIL: %% options, expected %%', got_o, want * 4;
  end if;

  select string_agg(position::text, ',' order by position) into bad
    from public.quiz_questions where quiz_id = quiz;
  if bad <> (select string_agg(n::text, ',' order by n)
               from generate_series(1, want) n) then
    raise exception 'VERIFY FAIL: positions are %%', bad;
  end if;

  -- one correct option and four distinct labels for every question
  select string_agg(x.pos::text, ', ' order by x.pos) into bad from (
    select qq.position as pos
      from public.quiz_questions qq
      join public.question_options o on o.question_id = qq.question_id
     where qq.quiz_id = quiz
     group by qq.position
    having count(*) filter (where o.is_correct) <> 1
        or count(distinct lower(o.label)) <> 4
  ) x;
  if bad is not null then
    raise exception 'VERIFY FAIL: bad option sets at positions %%', bad;
  end if;

  -- published, with a real stem
  select string_agg(qq.position::text, ', ' order by qq.position) into bad
    from public.quiz_questions qq join public.questions q on q.id = qq.question_id
   where qq.quiz_id = quiz
     and (q.status <> 'published' or q.prompt is null or length(trim(q.prompt)) < 8);
  if bad is not null then
    raise exception 'VERIFY FAIL: unpublished or empty questions at %%', bad;
  end if;

  -- every stored picture is a kind the renderer knows
  select string_agg(qq.position::text, ', ' order by qq.position) into bad
    from public.quiz_questions qq join public.questions q on q.id = qq.question_id
   where qq.quiz_id = quiz
     and q.prompt_doc is not null
     and jsonb_array_length(q.prompt_doc->'content') > 1
     and (q.prompt_doc->'content'->1->'attrs'->'spec'->>'kind') not in
         ('shape_pattern','double_number_line','table','geometry');
  if bad is not null then
    raise exception 'VERIFY FAIL: unrenderable diagrams at %%', bad;
  end if;

  -- counter diagrams must still carry their columns after the round trip
  select string_agg(qq.position::text, ', ' order by qq.position) into bad
    from public.quiz_questions qq join public.questions q on q.id = qq.question_id
   where qq.quiz_id = quiz
     and q.prompt_doc is not null
     and jsonb_array_length(q.prompt_doc->'content') > 1
     and (q.prompt_doc->'content'->1->'attrs'->'spec'->>'kind') = 'shape_pattern'
     and (select count(*) from jsonb_array_elements(
            q.prompt_doc->'content'->1->'attrs'->'spec'->'patterns')) = 0;
  if bad is not null then
    raise exception 'VERIFY FAIL: counter diagrams lost their groups at %%', bad;
  end if;

  -- the alternation a candidate will actually see, read back from the text
  select string_agg(
           case when p.prompt ~* '\m(quel|quelle|quels|combien|est|sont|les|des|une|un|du|de|dans|avec|plus|moins|font|écrit|vient|après|avant|famille)\M'
                or p.prompt ~ '[éèêàçùôîûœ]' then 'F' else 'E' end,
           ' ' order by qq.position)
    into detected
    from public.quiz_questions qq join public.questions p on p.id = qq.question_id
   where qq.quiz_id = quiz;

  if detected <> (select string_agg(case when n %% 2 = 1 then 'E' else 'F' end, ' '
                                   order by n) from generate_series(1, want) n) then
    raise exception 'VERIFY FAIL: language alternation is [%%]', detected;
  end if;

  raise notice 'OK %%: %% questions, %% options, %% diagrams, languages [%%]',
    quiz, got_q, got_o, n_vis, detected;
  %(dry)s
end
$rebuild$;
"""


def build_payload(phase):
    """[position, prompt, visual code, solution, topic, objective, curriculum,
    difficulty, options] with options [label, is_correct, shape index, position].
    """
    records = json.load(open(os.path.join(OUT, "questions.json"), encoding="utf-8"))
    rows = sorted([r for r in records if r["phase"] == phase], key=lambda r: r["position"])
    slim, shapes = [], []
    for r in rows:
        vis = ""
        content = (r["prompt_doc"] or {}).get("content") or []
        if len(content) > 1:
            vis = codec.encode(content[1]["attrs"]["spec"])
        opts = []
        for o in r["options"]:
            idx = ""
            if o["content_doc"]:
                spec = o["content_doc"]["content"][0]["attrs"]["spec"]
                shapes.append({k: v for k, v in spec.items() if k != "_recipe"})
                idx = str(len(shapes) - 1)
            # existing option rows are 0-indexed; keep the same base
            opts.append([o["label"], 1 if o["is_correct"] else 0, idx, o["position"] - 1])
        slim.append([r["position"], r["prompt"], vis, r["solution"],
                     r["aoc_topic"], r["objective"], r["curriculum"],
                     r["difficulty"], opts])
    return slim, shapes


def emit(phase, dry=False):
    slim, shapes = build_payload(phase)
    return BODY % {
        "payload": json.dumps(slim, ensure_ascii=False, separators=(",", ":")),
        "shapes": json.dumps(shapes, ensure_ascii=False, separators=(",", ":")),
        "quiz": QUIZ[phase],
        "want": len(slim),
        "org": ORG,
        "class": CLASS,
        "label": LABEL[phase],
        "dry": "raise exception 'DRY RUN complete — rolled back';" if dry else "",
    }


if __name__ == "__main__":
    phase = sys.argv[1]
    dry = len(sys.argv) > 2 and sys.argv[2] == "--dry"
    sql = emit(phase, dry)
    name = "apply_%s%s.sql" % (phase, "_dry" if dry else "")
    open(os.path.join(OUT, name), "w", encoding="utf-8").write(sql)
    print("wrote", name, len(sql), "bytes")
