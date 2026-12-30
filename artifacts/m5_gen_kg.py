import json,random,hashlib,re

QUIZ = {
  'E':'3fd7bba2','QF':'07c8c20e','SF':'742eed68','F':'f33aa14b','TB':'013c0a85',
}
# Balanced 20-letter answer sequences (exactly 5 A,5 B,5 C,5 D, no 3-runs, no obvious cycle)
def make_letters(seed):
    for salt in range(100000):
        base=list('AAAAABBBBBCCCCCDDDDD')
        random.Random(seed*100000+salt).shuffle(base)
        if any(base[i]==base[i+1] for i in range(19)): continue
        if any(base[i:i+2]==base[i+2:i+4] for i in range(17)): continue
        if any(base[i]==base[i+2] and base[i+1]==base[i+3] for i in range(17)): continue
        return base
    raise RuntimeError('no seq')

LETTERS = {}
for _i,_k in enumerate(['E','QF','SF','F','TB']):
    while True:
        _cand=make_letters(1000+997*_i+31*_i*_i)
        if _cand not in LETTERS.values(): break
    LETTERS[_k]=_cand

def esc(s): return s.replace("'","''")
def js(o): return json.dumps(o,ensure_ascii=False)

def shuffle_opts(vals, good, target, seed):
    """Return 4 opts (strings) with good at index target, seeded order for others."""
    vals=[str(v) for v in vals]
    assert len(set(vals))==4 and str(good) in vals
    others=[v for v in vals if v!=str(good)]
    random.Random(seed).shuffle(others)
    out=others[:target]+[str(good)]+others[target:]
    return out,target

def numeric_opts(ans, seed, spread=3):
    cands=set()
    d=1
    while len(cands)<3:
        for delta in (-d,d):
            v=ans+delta
            if v>0 and v!=ans: cands.add(v)
        d+=1
    vals=list(cands)[:3]+[ans]
    random.Random(seed).shuffle(vals)
    return vals

def grid_spec(rows,cols,label,title=None,style='solid'):
    return {"version":1,"kind":"grid_pattern","title":title,
            "gridPatterns":[{"label":label,"cols":cols,"rows":rows,"style":style}]}
def two_spec(a,b):
    return {"version":1,"kind":"grid_pattern","title":None,
            "gridPatterns":[{"label":"Frame A","cols":a[1],"rows":a[0],"style":"solid"},
                            {"label":"Frame B","cols":b[1],"rows":b[0],"style":"solid"}]}
def shape_spec(pats):
    return {"version":1,"kind":"shape_pattern","title":None,
            "patterns":[{"label":l,"squares":sq,"dots":dt} for l,sq,dt in pats]}
def nl_spec(at,mx,ticks,unit):
    return {"version":1,"kind":"number_line","title":None,
            "numberLine":{"min":0,"max":mx,"unit":unit,
              "ticks":[{"at":a,"label":str(a)} for a in ticks],
              "points":[{"at":at,"label":"?"}]}}
def tape_spec(total,parts,label):
    segs=[{"span":p,"label":str(p)} for p in parts]+[{"span":total-sum(parts),"label":"?","shade":True}]
    return {"version":1,"kind":"tape","title":None,
            "tapeRows":[{"label":label,"segments":segs}]}

def make(kind,lang,target,seed,**kw):
    EN=lang=='EN'
    if kind=='grid':
        r,c=kw['r'],kw['c']; ans=r*c
        add="+".join([str(c)]*r)
        rn=("rangée" if r==1 else "rangées"); cn=("carreau" if c==1 else "carreaux")
        prompt = (f"Count the tiles in this grid. How many are there?" if EN
                  else "Combien de carreaux contient cette grille ?")
        expl = (f"The grid has {r} {'row' if r==1 else 'rows'} of {c} {'tile' if c==1 else 'tiles'}: {add} = {ans}." if EN
                else f"La grille a {r} {rn} de {c} {cn} : {add} = {ans}.")
        spec=grid_spec(r,c,"Grid" if EN else "Grille")
        vals=shuffle_opts(numeric_opts(ans,seed),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='border':
        n=kw['n']; inner=n-2; ans=inner*inner
        add="+".join([str(inner)]*inner) if inner>1 else "1"
        prompt = ("Pale tiles make a border around the green tiles. How many green tiles are there?" if EN
                  else "Des carreaux clairs entourent les carreaux verts. Combien de carreaux verts y a-t-il ?")
        expl = (f"Removing the border leaves {inner} {'row' if inner==1 else 'rows'} of {inner} green tiles: {add} = {ans}." if EN
                else f"En retirant le bord, il reste {inner} {'rangée' if inner==1 else 'rangées'} de {inner} {'carreau vert' if inner==1 else 'carreaux verts'} : {add} = {ans}.")
        spec=grid_spec(n,n,"Cour" if EN else "Cour","Green tiles" if EN else "Carreaux verts","core_border")
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='box_diff':
        a,b=kw['a'],kw['b']; va=a[0]*a[1]; vb=b[0]*b[1]; ans=vb-va
        assert ans>0
        prompt = ("Box B has more tiles than Box A. How many more tiles are in Box B?" if EN
                  else "La boîte B a plus de carreaux que la boîte A. Combien de carreaux de plus a-t-elle ?")
        expl = (f"Box B has {vb} tiles and Box A has {va}: {vb} − {va} = {ans}." if EN
                else f"La boîte B a {vb} carreaux et la boîte A en a {va} : {vb} − {va} = {ans}.")
        spec=two_spec(a,b)
        vals=shuffle_opts(numeric_opts(ans,seed),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='dots':
        n=kw['n']; ans=n
        prompt = ("How many dots can you count in this picture?" if EN
                  else "Combien de points peux-tu compter sur cette image ?")
        expl = (f"Counting the dots one by one gives {ans}." if EN
                else f"En comptant les points un par un, on trouve {ans}.")
        spec=shape_spec([("Dots" if EN else "Points",0,n)])
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='shapes_sum':
        s,d=kw['s'],kw['d']; ans=s+d
        prompt = ("How many shapes are there altogether in the picture?" if EN
                  else "Combien de formes y a-t-il au total dans cette image ?")
        expl = (f"{s} squares and {d} dots: {s} + {d} = {ans} shapes." if EN
                else f"{s} carrés et {d} ronds : {s} + {d} = {ans} formes.")
        spec=shape_spec([("Shapes" if EN else "Formes",s,d)])
        vals=shuffle_opts(numeric_opts(ans,seed),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='group_cmp':
        base=sorted(kw['counts']); most=kw['most']
        others=sorted(base[:-1] if most else base[1:])
        counts=[None]*4; counts[target]=base[3] if most else base[0]
        it=iter(others)
        for i in range(4):
            if i!=target: counts[i]=next(it)
        lab=(["Group A","Group B","Group C","Group D"] if EN else ["Groupe A","Groupe B","Groupe C","Groupe D"])
        best=target; good=lab[best]
        prompt=("Which group has the most squares?" if most else "Which group has the fewest squares?") if EN else (
               "Quel groupe a le plus de carrés ?" if most else "Quel groupe a le moins de carrés ?")
        expl=(f"{good} has {counts[best]} squares." if EN else f"{good} a {counts[best]} carrés.")
        spec=shape_spec([(lab[i],counts[i],0) for i in range(4)])
        return prompt,expl,spec,lab,target
    if kind=='figure_diff':
        s,d=kw['s'],kw['d']; lab=["Figure A","Figure B","Figure C","Figure D"]
        good=lab[target]
        prompt=("Three figures are the same and one is different. Which one is different?" if EN
                else "Trois figures sont pareilles et une est différente. Laquelle ?")
        expl=(f"{good} has {d} squares while the other figures have {s}." if EN
              else f"La {good} a {d} carrés, les autres en ont {s}.")
        spec=shape_spec([(lab[i], d if i==target else s,0) for i in range(4)])
        return prompt,expl,spec,lab,target
    if kind=='numline':
        at,mx,ticks=kw['at'],kw['mx'],kw['ticks']; unit='numbers' if EN else 'nombres'
        prompt=("Which number is hidden behind the question mark on the line?" if EN
                else "Quel nombre se cache derrière le point d'interrogation sur la droite ?")
        expl=(f"The question mark is on {at}." if EN else f"Le point d'interrogation est placé sur {at}.")
        spec=nl_spec(at,mx,ticks,unit)
        vals=shuffle_opts(numeric_opts(at,seed,2),at,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='tape_missing':
        total,parts=kw['total'],kw['parts']; ans=total-sum(parts)
        assert 0<ans<=12
        prompt=("The bar shows the total and the known parts. How much is missing?" if EN
                else "La barre montre le total et les parties connues. Combien manque-t-il ?")
        known=" − ".join(str(p) for p in parts)
        expl=(f"{total} − {known} = {ans}." if EN else f"{total} − {known} = {ans}.")
        spec=tape_spec(total,parts,f"Total {total}")
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='tape_total':
        parts=kw['parts']; ans=sum(parts)
        prompt=("The bar has two parts. What is the total length?" if EN
                else "La barre est formée de deux parties. Quel est le total ?")
        expl=(f"{parts[0]} + {parts[1]} = {ans}." )
        spec={"version":1,"kind":"tape","title":None,
              "tapeRows":[{"label":"Total ?","segments":[{"span":parts[0],"label":str(parts[0])},{"span":parts[1],"label":str(parts[1])}]}]}
        vals=shuffle_opts(numeric_opts(ans,seed),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    if kind=='seq':
        start,step,n=kw['start'],kw['step'],kw['n']; seq=[start+i*step for i in range(n)]
        ans=seq[-1]+step
        arr=", ".join(map(str,seq))
        prompt=(f"What number comes next in this sequence: {arr}, ... ?" if EN
                else f"Quel nombre vient ensuite dans cette suite : {arr}, ... ?")
        expl=(f"The sequence changes by {abs(step)} each time, so after {seq[-1]} comes {ans}." if EN
              else f"La suite varie de {abs(step)} à chaque fois : après {seq[-1]} vient {ans}.")
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,None,vals[0],vals[1]
    if kind=='before_after':
        n,after=kw['n'],kw['after']; ans=n+1 if after else n-1
        prompt=(f"What number comes just {'after' if after else 'before'} {n}?" if EN
                else f"Quel nombre vient juste {'après' if after else 'avant'} {n} ?")
        expl=(f"{ans} comes just {'after' if after else 'before'} {n}." if EN
              else f"{ans} vient juste {'après' if after else 'avant'} {n}.")
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,None,vals[0],vals[1]
    if kind=='between':
        a=kw['a']; ans=a+1
        prompt=(f"Which number is between {a} and {a+2}?" if EN
                else f"Quel nombre se trouve entre {a} et {a+2} ?")
        expl=(f"{a}, {ans}, {a+2}." )
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,None,vals[0],vals[1]
    if kind=='word_num':
        words={1:('one','un'),2:('two','deux'),3:('three','trois'),4:('four','quatre'),5:('five','cinq'),
               6:('six','six'),7:('seven','sept'),8:('eight','huit'),9:('nine','neuf'),10:('ten','dix'),
               11:('eleven','onze'),12:('twelve','douze'),13:('thirteen','treize'),14:('fourteen','quatorze'),
               15:('fifteen','quinze'),16:('sixteen','seize'),17:('seventeen','dix-sept'),
               18:('eighteen','dix-huit'),19:('nineteen','dix-neuf'),20:('twenty','vingt')}
        ans=kw['n']; w=words[ans][0 if EN else 1]
        prompt=(f"How do you write '{w}' in digits?" if EN
                else f"Comment écrit-on « {w} » en chiffres ?")
        expl=(f"'{w}' is written {ans}." if EN else f"« {w} » s'écrit {ans}.")
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,None,vals[0],vals[1]
    if kind=='greatest':
        vals=kw['vals']; ans=max(vals) if kw['most'] else min(vals)
        prompt=(f"Which is the {'greatest' if kw['most'] else 'smallest'} number: {', '.join(map(str,vals))}?" if EN
                else f"Quel est le {'plus grand' if kw['most'] else 'plus petit'} nombre : {', '.join(map(str,vals))} ?")
        expl=(f"{ans} is the {'greatest' if kw['most'] else 'smallest'} number." if EN
              else f"{ans} est le {'plus grand' if kw['most'] else 'plus petit'} nombre.")
        o,_=shuffle_opts(vals,ans,target,seed+1)
        return prompt,expl,None,o,target
    if kind=='people':
        people=kw['people']; oldest=kw['oldest']
        names=[p[0] for p in people]; ages=sorted(p[1] for p in people)
        goal=ages[3] if oldest else ages[0]; rest=ages[:3] if oldest else ages[1:]
        arr=[None]*4; arr[target]=goal; it=iter(rest)
        for i in range(4):
            if i!=target: arr[i]=next(it)
        people=list(zip(names,arr)); best=target; good=names[best]
        desc=", ".join(f"{n} is {a}" if EN else f"{n} a {a} ans" for n,a in people)
        prompt=(f"{desc}. Who is the {'oldest' if oldest else 'youngest'}?" if EN
                else f"{desc}. Qui est le {'plus âgé' if oldest else 'plus jeune'} ?")
        expl=(f"{good} is the {'oldest' if oldest else 'youngest'}." if EN
              else f"{good} est le {'plus âgé' if oldest else 'plus jeune'}.")
        return prompt,expl,None,names,target
    if kind=='shape_prop':
        shapes=['square','triangle','circle','rectangle'] if EN else ['carré','triangle','rond','rectangle']
        prop=target; good=shapes[prop]
        desc={0:("4 equal straight sides","4 côtés droits égaux"),1:("3 straight sides","3 côtés droits"),
              2:("no straight sides and no corners","aucun côté droit ni sommet"),
              3:("4 straight sides with two long sides","4 côtés droits dont deux longs")}[prop][0 if EN else 1]
        prompt=("Which shape has " + desc + "?" if EN else "Quelle forme a " + desc + " ?")
        expl=(f"A {good} has " + desc + "." if EN else f"Le {good} a " + desc + ".")
        return prompt,expl,None,shapes,target
    if kind=='story_sub':
        name,had,gave=kw['name'],kw['had'],kw['gave']; ans=had-gave; assert ans>0
        prompt=(f"{name} had {had} stickers and gave {gave} away. How many stickers are left?" if EN
                else f"{name} avait {had} autocollants et en donne {gave}. Combien lui en reste-t-il ?")
        expl=(f"{had} − {gave} = {ans}.")
        spec={"version":1,"kind":"tape","title":None,
              "tapeRows":[{"label":f"Total {had}","segments":[{"span":ans,"label":"?"},{"span":gave,"label":str(gave)}]}]}
        vals=shuffle_opts(numeric_opts(ans,seed,2),ans,target,seed+1)
        return prompt,expl,spec,vals[0],vals[1]
    raise ValueError(kind)

# 20-notion plans per quiz; odd positions EN, even FR; adjacent notions differ.
PLAN = {
'E':[  # Elimination
 ('grid',dict(r=3,c=3)), ('numline',dict(at=7,mx=10,ticks=[0,5,10])),
 ('dots',dict(n=5)), ('tape_missing',dict(total=9,parts=[4])),
 ('group_cmp',dict(counts=[3,6,2,4],most=True)), ('grid',dict(r=2,c=5)),
 ('seq',dict(start=2,step=2,n=4)), ('shapes_sum',dict(s=4,d=3)),
 ('numline',dict(at=13,mx=20,ticks=[0,5,10,15,20])), ('before_after',dict(n=8,after=False)),
 ('tape_total',dict(parts=[5,4])), ('word_num',dict(n=14)),
 ('figure_diff',dict(s=3,d=6)), ('border',dict(n=4)),
 ('greatest',dict(vals=[12,17,9,15],most=True)), ('people',dict(people=[('Ana',9),('Ben',5),('Cid',7),('Dani',6)],oldest=True)),
 ('box_diff',dict(a=(2,2),b=(3,3))), ('shape_prop',dict(prop=1)),
 ('between',dict(a=3)), ('seq',dict(start=10,step=-2,n=4)),
],
'QF':[
 ('dots',dict(n=6)), ('grid',dict(r=4,c=5)),
 ('border',dict(n=5)), ('seq',dict(start=3,step=2,n=4)),
 ('group_cmp',dict(counts=[5,3,7,2],most=True)), ('numline',dict(at=8,mx=20,ticks=[0,5,10,15,20])),
 ('tape_missing',dict(total=15,parts=[6,4])), ('greatest',dict(vals=[11,8,15,9],most=True)),
 ('box_diff',dict(a=(3,3),b=(4,4))), ('word_num',dict(n=18)),
 ('tape_total',dict(parts=[6,4])), ('figure_diff',dict(s=4,d=7)),
 ('shapes_sum',dict(s=2,d=5)), ('grid',dict(r=1,c=8)),
 ('numline',dict(at=4,mx=10,ticks=[0,5,10])), ('between',dict(a=6)),
 ('people',dict(people=[('Ana',9),('Ben',5),('Cid',7),('Dani',11)],oldest=True)),
 ('greatest',dict(vals=[19,16,20,17],most=True)),
 ('box_diff',dict(a=(2,2),b=(2,5))), ('shape_prop',dict(prop=2)),
],
'SF':[
 ('grid',dict(r=2,c=3)), ('numline',dict(at=6,mx=10,ticks=[0,5,10])),
 ('dots',dict(n=3)), ('tape_missing',dict(total=9,parts=[4])),
 ('shapes_sum',dict(s=5,d=2)), ('grid',dict(r=3,c=4)),
 ('group_cmp',dict(counts=[4,8,5,2],most=True)), ('border',dict(n=4)),
 ('box_diff',dict(a=(2,2),b=(3,3))), ('seq',dict(start=2,step=2,n=4)),
 ('tape_total',dict(parts=[7,3])), ('word_num',dict(n=16)),
 ('figure_diff',dict(s=4,d=7)), ('numline',dict(at=9,mx=20,ticks=[0,5,10,15,20])),
 ('dots',dict(n=9)), ('before_after',dict(n=6,after=False)),
 ('greatest',dict(vals=[3,8,5,6],most=True)), ('shapes_sum',dict(s=5,d=4)),
 ('shape_prop',dict(prop=1)), ('seq',dict(start=9,step=-2,n=4)),
],
'F':[
 ('grid',dict(r=2,c=4)), ('tape_missing',dict(total=8,parts=[3])),
 ('group_cmp',dict(counts=[2,6,4,3],most=False)), ('numline',dict(at=9,mx=10,ticks=[0,5,10])),
 ('dots',dict(n=8)), ('grid',dict(r=3,c=3)),
 ('seq',dict(start=1,step=2,n=4)), ('tape_total',dict(parts=[3,5])),
 ('figure_diff',dict(s=4,d=6)), ('word_num',dict(n=9)),
 ('border',dict(n=5)), ('shapes_sum',dict(s=3,d=4)),
 ('box_diff',dict(a=(2,2),b=(3,3))), ('between',dict(a=7)),
 ('numline',dict(at=7,mx=10,ticks=[0,5,10])), ('people',dict(people=[('Ana',6),('Ben',9),('Cid',7),('Dani',5)],oldest=True)),
 ('greatest',dict(vals=[4,2,7,5],most=True)), ('seq',dict(start=9,step=-2,n=4)),
 ('dots',dict(n=6)), ('box_diff',dict(a=(1,2),b=(2,3))),
],
'TB':[
 ('numline',dict(at=1,mx=10,ticks=[0,5,10])), ('border',dict(n=3)),
 ('box_diff',dict(a=(1,1),b=(2,2))), ('tape_missing',dict(total=10,parts=[7])),
 ('seq',dict(start=3,step=2,n=3)), ('grid',dict(r=3,c=2)),
 ('shapes_sum',dict(s=3,d=2)), ('figure_diff',dict(s=2,d=5)),
 ('group_cmp',dict(counts=[4,2,6,3],most=False)), ('before_after',dict(n=8,after=True)),
 ('tape_total',dict(parts=[4,3])), ('word_num',dict(n=10)),
 ('people',dict(people=[('Ana',8),('Ben',4),('Cid',6),('Dani',9)],oldest=False)),
 ('grid',dict(r=2,c=4)), ('numline',dict(at=5,mx=20,ticks=[0,5,10,15,20])),
 ('dots',dict(n=7)), ('shape_prop',dict(prop=0)),
 ('seq',dict(start=10,step=-1,n=4)), ('greatest',dict(vals=[6,9,4,7],most=True)),
 ('tape_missing',dict(total=12,parts=[5,3])),
],
}

rows=[]
for qk,qid in QUIZ.items():
    assert len(PLAN[qk])==20
    for pos,(kind,params) in enumerate(PLAN[qk],1):
        lang='EN' if pos%2==1 else 'FR'
        target='ABCD'.index(LETTERS[qk][pos-1])
        seed=1000+pos*17+{'E':1,'QF':2,'SF':3,'F':4,'TB':5}[qk]*101
        prompt,expl,spec,opts,corr=make(kind,lang,target,seed,**params)
        assert len(opts)==4 and len(set(opts))==4, (qk,pos,opts)
        assert not re.search(r'×|times|multipli',prompt,re.I), (qk,pos,prompt)
        assert not re.search(r'je ne sais pas|ils sont égaux|tous pareils|toutes pareilles|all the same|don.t know',prompt+' '+' '.join(opts),re.I)
        rows.append((qid,pos,prompt,expl,spec,opts,corr,lang,kind))

print('questions',len(rows))
from collections import Counter
for qk in QUIZ:
    print(qk,Counter('ABCD'[r[6]] for r in rows if r[0]==QUIZ[qk]),LETTERS[qk])
import pickle
pickle.dump(rows,open('/tmp/m5_rows.pkl','wb'))
