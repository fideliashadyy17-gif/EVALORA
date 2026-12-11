-- Reverse only what the Grade 5 figure migration added.
-- Removes any assessDiagramBlock / geometryBlock from the 60 quarter-final,
-- semi-final and final questions, restoring each stem to its single paragraph.
begin;

do $g5_figures_rollback$
declare
  removed int;
begin
  with stripped as (
    select q.id,
           jsonb_build_object(
             'type', 'doc',
             'content', coalesce(
               (select jsonb_agg(e order by ord)
                  from jsonb_array_elements(q.prompt_doc->'content') with ordinality t(e, ord)
                 where e->>'type' not in ('assessDiagramBlock', 'geometryBlock')),
               '[]'::jsonb)) as doc
      from public.questions q
     where q.id::text like '0a5e2%' or q.id::text like '0a5e3%'
        or q.id::text like '0a5e4%'
  )
  update public.questions q
     set prompt_doc = s.doc, updated_at = now()
    from stripped s
   where q.id = s.id
     and q.prompt_doc <> s.doc;
  get diagnostics removed = row_count;
  raise notice 'rollback: figures removed from % questions', removed;
end
$g5_figures_rollback$;

commit;
