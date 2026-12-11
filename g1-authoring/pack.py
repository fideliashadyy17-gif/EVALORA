import sys, json, os
sys.path.insert(0,'/tmp/g1')
import comp_elimination as e1, comp_quarter as e2, comp_semi as e3, comp_final as e4, comp_tiebreak as e5
import bank_en, emit

ORG = emit.ORG; CLS = emit.CLASS_CI
def S(s): return "null" if s is None else "'" + str(s).replace("'","''") + "'"

def prompt_text(it):
    p = it["prompt_en"]
    if it.get("prompt_fr"): p += "\n\nFrançais : " + it["prompt_fr"]
    return p

def doc(it):
    if not it.get("figure"): return None
    content=[{"type":"paragraph","content":[{"type":"text","text":it["prompt_en"]}]},
             {"type":"assessDiagramBlock","attrs":{"spec":it["figure"]}}]
    if it.get("prompt_fr"):
        content.append({"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Français : "},
                                                     {"type":"text","text":it["prompt_fr"]}]})
    return json.dumps({"type":"doc","content":content},ensure_ascii=False)

def expl(it):
    e = it["solution_en"]
    if it.get("solution_fr"): e += "\n\nFrançais : " + it["solution_fr"]
    return e

def kind_of(it): return "comp" if it["ident"].startswith("G1-C") else "bank"

def questions_sql(items, phase_tag):
    rows=[]
    for it in items:
        d = doc(it)
        rows.append("(%s, %s, %s, %s, %s, %s, %s, %s, %s)" % (
            S(it["ident"]), S(kind_of(it)), S(prompt_text(it)), S(expl(it)), S(it["difficulty"]),
            S(it["topic"]), S(it["subtopic"]), ("null::jsonb" if d is None else S(d)+"::jsonb"),
            "array['Grade 1', 'CI', 'Abacus Mental Math Competition', %s]::text[]" % S(phase_tag) if phase_tag
            else "array['Grade 1', 'CI', 'Question Bank', 'English Mathematics']::text[]"))
    head = ("insert into public.questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, "
            "tags, status, config, class_id, curriculum, subtopic, creation_method, review_status, prompt_doc)\n"
            "select md5('evalora:g1:' || v.kind || ':' || v.ident)::uuid, '%s', 'single_choice', v.prompt, v.expl, 1, "
            "v.difficulty, v.topic, v.tags, 'published', '{}'::jsonb, '%s', 'english', v.subtopic, 'manual', "
            "'approved', v.prompt_doc\nfrom (values\n" % (ORG, CLS))
    tail = ("\n) v(ident, kind, prompt, expl, difficulty, topic, subtopic, prompt_doc, tags)\n"
            "on conflict (id) do update set prompt = excluded.prompt, prompt_doc = excluded.prompt_doc, "
            "explanation = excluded.explanation, topic = excluded.topic, subtopic = excluded.subtopic, "
            "difficulty = excluded.difficulty, tags = excluded.tags;\n")
    return head + ",\n".join(rows) + tail

def options_sql(items):
    rows=[]
    for it in items:
        for i,l in enumerate(it["options_en"]):
            rows.append("(%s, %s, %s, %s, %s)" % (S(it["ident"]), S(kind_of(it)), S(l),
                                                  "true" if i==it["answer"] else "false", i))
    head = ("insert into public.question_options (id, question_id, label, is_correct, position)\n"
            "select md5('evalora:g1:opt:' || v.ident || ':' || v.pos)::uuid, q.id, v.label, v.ok, v.pos\n"
            "from (values\n")
    tail = ("\n) v(ident, kind, label, ok, pos)\n"
            "join public.questions q on q.id = md5('evalora:g1:' || v.kind || ':' || v.ident)::uuid\n"
            "on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct, "
            "position = excluded.position;\n")
    return head + ",\n".join(rows) + tail

def qq_sql(items, paper):
    rows = ", ".join("(%s, %s, %d)" % (S(it["ident"]), S(kind_of(it)), i+1) for i,it in enumerate(items))
    return ("insert into public.quiz_questions (id, quiz_id, question_id, position, points)\n"
            "select md5('evalora:g1:qq:' || v.ident)::uuid, (md5('evalora:g1:paper:%s')::uuid), "
            "md5('evalora:g1:' || v.kind || ':' || v.ident)::uuid, v.pos, 1\n"
            "from (values %s) v(ident, kind, pos)\n"
            "on conflict (id) do nothing;\n") % (paper, rows)

def write(fn, items, phase_tag=None, paper=None):
    s = questions_sql(items, phase_tag) + options_sql(items)
    if paper: s += qq_sql(items, paper)
    open(fn,"w").write(s)
    return len(s)

os.makedirs("/tmp/g1/p", exist_ok=True)
print("eli", write("/tmp/g1/p/eli.sql", e1.items(), "Elimination", "elimination"))
print("qf",  write("/tmp/g1/p/qf.sql",  e2.items(), "Quarter-Final", "quarter_final"))
print("sf",  write("/tmp/g1/p/sf.sql",  e3.items(), "Semi-Final", "semi_final"))
print("fin", write("/tmp/g1/p/fin.sql", e4.items(), "Final", "final"))
print("tb",  write("/tmp/g1/p/tb.sql",  e5.items(), "Tie-Breaker", "tie_breaker"))
B = bank_en.items()
for i in range(4):
    print("bank%d"%i, write("/tmp/g1/p/bank%d.sql"%i, B[i*50:(i+1)*50]))

# ── split loads so each single call stays small (~5 items per statement) ──
def split_write(prefix, items, phase_tag=None, paper=None, per=5):
    paths=[]
    for k in range(0, len(items), per):
        chunk = items[k:k+per]
        fn = "/tmp/g1/p/%s_%02d.sql" % (prefix, k//per)
        s = questions_sql(chunk, phase_tag) + options_sql(chunk)
        if paper: s += qq_sql(chunk, paper)
        open(fn,"w").write(s); paths.append((fn, len(s)))
    return paths

print("sf parts", split_write("sfp", e3.items(), "Semi-Final", "semi_final", per=10))
print("fin parts", split_write("finp", e4.items(), "Final", "final", per=10))
print("tb parts", split_write("tbp", e5.items(), "Tie-Breaker", "tie_breaker", per=10))
print("bank parts", split_write("bankp", B, None, None, per=50))
