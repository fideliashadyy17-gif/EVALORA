# The 176 counting / shape structures (not stored line-by-line)

Of the 637 distinct normalised structures in the 1,396 competition questions,
176 are emoji/shape counting items (85 English, 91 French; 176 questions total).
They all belong to a handful of rigid templates — the emoji/shapes and their
counts vary, the wording does not:

EN:
- `count the pictures: <emoji ×k> how many are there?`
- `group a: <emoji ×m> | group b: <emoji ×n> | which group has more pictures?`
- `look at the pattern: <shape> <shape> … which picture comes next?` (▲ ■ / ▲ ● / ● ◆ / ★ ■)
- `which shape is different from the others? <4 shapes> (1 = first shape, 4 = last shape)`

FR:
- `compte les dessins : <emoji ×k> combien y en a-t-il ?`
- `groupe a : <emoji ×m> | groupe b : <emoji ×n> | quel groupe contient le plus de dessins ?`
- `regarde la suite : <shape> <shape> … quel dessin vient ensuite ?`
- `quelle forme est différente des autres ? <4 shapes> (n = première forme, n = dernière forme)`

(plus the `how many …` count questions whose stems name a chart/number line —
those ARE stored line-by-line in the part files.)

## Consequence for the new workbooks

The new KG/Grade-1 counting items must NOT use these templates. The generator
uses instead: grouped dot-arrays drawn as SVG with different question phrasing
("how many counters in total?", "how many more in the second row?"),
number-line hops, story counting, and shape/solid identification questions with
different wording — none of which can collide with the templates above.
