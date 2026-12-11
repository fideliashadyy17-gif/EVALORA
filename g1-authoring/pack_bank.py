import sys, json, os
sys.path.insert(0,'/tmp/g1')
import bank_p5
import emit

ORG = emit.ORG; CLS = emit.CLASS_CI
def S(s): return "null" if s is None else "'" + str(s).replace("'","''") + "'"

def doc(it):
    if not it.get("figure"): return None
    return json.dumps({"type":"doc","content":[
        {"type":"paragraph","content":[{"type":"text","text":it["prompt_en"]}]},
        {"type":"assessDiagramBlock","attrs":{"spec":it["figure"]}}]}, ensure_ascii=False)

def questions_sql(items):
    rows=[]
    for it in items:
        d=doc(it)
        rows.append("(%s, %s, %s, %s, %s, %s, %s)" % (
            S(it["ident"]), S(it["prompt_en"]), S(it["solution_en"]),
            S(it["difficulty"]), S(it["topic"]), S(it["subtopic"]),
            ("null::jsonb" if d is None else S(d)+"::jsonb")))
    head=("insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, tags, "
          "status, config, class_id, curriculum, subtopic, creation_method, review_status, prompt_doc)\n"
          "select md5('evalora:g1:bank:' || v.ident)::uuid, '%s', 'single_choice', v.prompt, v.sol, 1, v.diff, v.topic, "
          "array['Grade 1', 'CI', 'Question Bank', 'English Mathematics']::text[], 'published', '{}'::jsonb, '%s', "
          "'english', v.sub, 'manual', 'approved', v.prompt_doc\nfrom (values\n" % (ORG, CLS))
    tail=("\n) v(ident, prompt, sol, diff, topic, sub, prompt_doc)\n"
          "on conflict (id) do update set prompt = excluded.prompt, explanation = excluded.explanation, "
          "topic = excluded.topic, difficulty = excluded.difficulty, "
          "prompt_doc = excluded.prompt_doc, tags = excluded.tags;\n")
    return head + ",\n".join(rows) + tail

def options_sql(items):
    rows=[]
    for it in items:
        for i,l in enumerate(it["options_en"]):
            rows.append("(%s, %s, %s, %s)" % (S(it["ident"]), S(l), "true" if i==it["answer"] else "false", i))
    head=("insert into public.question_options (id, question_id, label, is_correct, position)\n"
          "select md5('evalora:g1:opt:' || v.ident || ':' || v.pos)::uuid, q.id, v.label, v.ok, v.pos\n"
          "from (values\n")
    tail=("\n) v(ident, label, ok, pos)\n"
          "join public.questions q on q.id = md5('evalora:g1:bank:' || v.ident)::uuid\n"
          "on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, "
          "position = excluded.position;\n")
    return head + ",\n".join(rows) + tail

B = bank_p5.items()
os.makedirs("/tmp/g1/b", exist_ok=True)
for k in range(0, len(B), 34):
    chunk = B[k:k+34]
    fn = "/tmp/g1/b/bk_%02d.sql" % (k//34)
    s = questions_sql(chunk) + options_sql(chunk)
    open(fn, "w").write(s)
    print(fn, len(s), chunk[0]["ident"], chunk[-1]["ident"])
