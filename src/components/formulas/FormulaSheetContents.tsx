import { MathText } from "@/components/MathText";
import type { FormulaGroup } from "@/lib/examFormulas";

/** The same formula content is used by the candidate dialog and author preview. */
export function FormulaSheetContents({ groups }: { groups: FormulaGroup[] }) {
  return <div className="grid gap-4 sm:grid-cols-2">
    {groups.map((group, gi) => <section key={gi} className="rounded-xl border border-evergreen-900/10 bg-white/70 p-3">
      <h3 className="mb-2 font-display text-sm font-semibold text-evergreen-900">{group.title}</h3>
      <div className="space-y-2.5">
        {group.items.map((item, ii) => <div key={ii} className="rounded-lg bg-evergreen-50/60 px-2.5 py-2">
          <div className="overflow-x-auto text-[0.95rem] leading-relaxed text-evergreen-950"><MathText text={`$${item.latex}$`} /></div>
          {item.note ? <p className="mt-1 text-xs leading-snug text-ink-soft">{item.note}</p> : null}
        </div>)}
      </div>
    </section>)}
  </div>;
}
