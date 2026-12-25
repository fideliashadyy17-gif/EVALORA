"use client";

import { ModuleBulkBar } from "@/components/ModuleBulkBar";
import { ModuleSelectionContext } from "@/components/ModuleSelectionContext";
import { useFormatting } from "@/components/formatting/FormattingProvider";
import { CheckCircle2, Clock3, LayoutGrid, List, Loader2, MoreHorizontal, RotateCcw, Search, ShieldAlert, Trash2, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type CollectionRow = {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  status: string;
  badges: string[];
  href?: string;
  /** Extra actions (edit, duplicate, publish, go live …) rendered in both views. */
  actions?: React.ReactNode;
  /** Secondary actions tucked behind a compact "…" menu per row. */
  menuActions?: React.ReactNode;
  /** Optional short note under the status pill (e.g. "2 sitting now"). */
  statusNote?: string;
  /** Optional completion percentage, rendered as a progress bar. */
  progress?: number;
};

export type TrashEntry = {
  id: string;
  organization_id: string;
  item_type: string;
  item_id: string;
  title: string;
  previous_status: string | null;
  results_count: number;
  references_count: number;
  deleted_at: string;
  purge_after: string;
  organizations?: { name: string } | { name: string }[] | null;
};

interface ModuleCollectionProps {
  scope: "dashboard" | "admin";
  kind: "exam" | "quiz" | "paper";
  /** Rows for the CURRENT page only — "Tout sélectionner" acts on these. */
  rows: CollectionRow[];
  /** Filter facets preserved across view/sort changes. */
  filterSlots?: React.ReactNode;
  filterKey: string;
  canDelete: boolean;
  canRestore?: boolean;
  canPurge?: boolean;
  defaultView?: "table" | "cards";
  initialTrash?: TrashEntry[];
  /** Search writes `q` to the URL so the server filters the whole result set. */
  serverSearch?: boolean;
  searchPlaceholder?: string;
  /** Alternative row renderer (e.g. competition event/phase grouping). */
  customRows?: React.ReactNode;
  /** Contextual empty state with a creation CTA. */
  emptyState?: React.ReactNode;
  /** Pagination rendered inside the same collection surface. */
  footer?: React.ReactNode;
}

/** Inline expandable "…" menu: never clipped by a scrollable table wrapper. */
function RowMore({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Plus d'actions"
        className="inline-flex items-center gap-1 rounded-lg border border-evergreen-900/10 bg-[#f7faf7] px-2 py-1 text-xs font-medium text-ink-soft hover:text-ink"
      >
        <MoreHorizontal className="h-3.5 w-3.5" /> …
      </button>
      {open && (
        <span className="flex flex-col items-end gap-1.5 rounded-xl border border-evergreen-900/15 bg-white p-2.5 shadow-sm">
          {children}
        </span>
      )}
    </span>
  );
}

const statusTone = (s: string) =>
  s === "published" || s === "open"
    ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
    : s === "draft" || s === "scheduled" || s === "paused"
      ? "bg-amber-50 text-amber-800 ring-amber-200"
      : "bg-stone-100 text-stone-700 ring-stone-200";

export function ModuleCollection({
  scope,
  kind,
  rows,
  filterSlots,
  filterKey,
  canDelete,
  canRestore = canDelete,
  canPurge = canDelete,
  defaultView = "table",
  initialTrash = [],
  serverSearch = false,
  searchPlaceholder,
  customRows,
  emptyState,
  footer,
}: ModuleCollectionProps) {
  const { date: fmtDate } = useFormatting();
  const router = useRouter();
  const pathname = usePathname();
  const urlParams = useSearchParams();
  const urlQuery = urlParams?.get("q") ?? "";
  const [view, setView] = useState<"table" | "cards">(defaultView);
  const [sort, setSort] = useState("recent");
  const [search, setSearch] = useState(serverSearch ? urlQuery : "");
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // One search box, one source of truth: with serverSearch it drives `q` in the
  // URL (debounced), so Postgres filters the entire set, not just this page.
  useEffect(() => {
    if (!serverSearch) return;
    setSearch(urlQuery);
  }, [serverSearch, urlQuery]);

  useEffect(() => () => {
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
  }, []);

  const onSearchChange = (value: string) => {
    setSearch(value);
    if (!serverSearch) return;
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => {
      const next = new URLSearchParams(urlParams?.toString() ?? "");
      if (value.trim()) next.set("q", value.trim());
      else next.delete("q");
      next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 300);
  };
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "delete" | "purge"; rows: { id: string; title: string; results: number; references: number }[]; step?: 1 | 2 } | null>(null);
  const [trash, setTrash] = useState<TrashEntry[]>(initialTrash);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashSelected, setTrashSelected] = useState<string[]>([]);
  const [loadingTrash, setLoadingTrash] = useState(false);

  // View preference is local to the browser; the filter state stays in the URL.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`evalora.module.view.${scope}.${kind}`);
      if (saved === "table" || saved === "cards") setView(saved);
    } catch { /* private mode */ }
  }, [scope, kind]);

  useEffect(() => {
    setSelected([]);
    setError(null);
    setNotice(null);
  }, [filterKey, sort, search]);

  const visible = useMemo(() => {
    const term = serverSearch ? "" : search.trim().toLowerCase();
    const list = term
      ? rows.filter((r) => `${r.title} ${r.subtitle} ${r.meta} ${r.badges.join(" ")}`.toLowerCase().includes(term))
      : [...rows];
    if (sort === "az") list.sort((a, b) => a.title.localeCompare(b.title, "fr"));
    if (sort === "za") list.sort((a, b) => b.title.localeCompare(a.title, "fr"));
    if (sort === "status") list.sort((a, b) => a.status.localeCompare(b.status));
    return list;
  }, [rows, sort, search, serverSearch]);

  const visibleIds = useMemo(() => visible.map((r) => r.id), [visible]);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id));

  const toggleAll = () => setSelected(allVisibleSelected ? [] : visibleIds);
  const toggleOne = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const refreshTrash = useCallback(async () => {
    setLoadingTrash(true);
    try {
      const res = await fetch(`/api/module-trash?scope=${scope}`, { cache: "no-store" });
      if (res.ok) {
        const body = (await res.json()) as { rows?: TrashEntry[] };
        setTrash(body.rows ?? []);
      }
    } catch { /* keep current */ }
    finally { setLoadingTrash(false); }
  }, [scope]);

  const runOperation = useCallback(
    async (operation: "trash" | "restore" | "purge", ids: string[], opKind?: "exam" | "quiz" | "paper") => {
      setBusy(true);
      setError(null);
      try {
        const response = await fetch("/api/module-trash", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ operation, scope, kind: opKind ?? kind, ids }),
        });
        const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        if (!response.ok) {
          setError(String(body.error ?? "L'opération a été refusée."));
          return false;
        }
        if (operation === "trash") {
          const withResults = Number(body.withResults ?? 0);
          const withReferences = Number(body.withReferences ?? 0);
          setNotice(
            `${ids.length} élément(s) déplacé(s) dans la corbeille (30 jours)${withResults ? ` · ${withResults} avec résultats conservés` : ""}${withReferences ? ` · ${withReferences} référence(s)` : ""}.`,
          );
          setSelected([]);
        } else if (operation === "restore") {
          setNotice(`${ids.length} élément(s) restauré(s) avec leurs résultats.`);
          setTrashSelected([]);
          await refreshTrash();
        } else {
          setNotice(`${ids.length} élément(s) supprimé(s) définitivement.`);
          setTrashSelected([]);
          await refreshTrash();
        }
        // Reload server data so lists and counts reflect the operation.
        window.location.reload();
        return true;
      } catch {
        setError("Serveur injoignable — aucune donnée modifiée. Réessayez.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [scope, kind, refreshTrash],
  );

  async function openTrash() {
    setTrashOpen(true);
    await refreshTrash();
  }

  const trashed = useMemo(
    () => trash.filter((t) => (kind === "exam" ? t.item_type === "exam" : t.item_type === kind || t.item_type === (kind === "paper" ? "quiz" : "quiz"))),
    [trash, kind],
  );

  const requestDelete = async () => {
    const chosen = rows.filter((r) => selected.includes(r.id));
    const ids = chosen.map((r) => r.id);
    let counts = new Map<string, { results: number; references: number }>();
    try {
      const res = await fetch("/api/module-trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "inspect", scope, kind, ids }),
      });
      if (res.ok) {
        const body = (await res.json()) as { items?: { id: string; results: number; references: number }[] };
        counts = new Map((body.items ?? []).map((i) => [i.id, { results: i.results, references: i.references }]));
      }
    } catch { /* confirmation still opens; server re-verifies rights before deleting */ }
    setConfirm({
      kind: "delete",
      step: 1,
      rows: chosen.map((r) => ({ id: r.id, title: r.title, ...(counts.get(r.id) ?? { results: 0, references: 0 }) })),
    });
  };

  const selection = useMemo(
    () => ({ selected, toggleOne, busy, canDelete }),
    [selected, busy, canDelete],
  );

  return (
    <ModuleSelectionContext.Provider value={selection}>
    <div className="space-y-4">
      {/* Toolbar: one search, readable filters, sorting, card/table toggle, trash */}
      <div className="rounded-2xl border border-evergreen-900/[0.08] bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          {canDelete && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-evergreen-900/10 bg-[#f7faf7] px-2.5 py-2 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleAll}
                disabled={visibleIds.length === 0 || busy}
                className="h-4 w-4 accent-[#0b2b1e]"
                aria-label="Tout sélectionner"
              />
              Tout sélectionner
            </label>
          )}
          <div className="relative w-full min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" />
            <input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder ?? (serverSearch ? "Rechercher titre ou code d'accès…" : "Recherche instantanée…")}
              aria-label={serverSearch ? "Rechercher" : "Recherche instantanée"}
              className="h-9 w-full min-w-0 rounded-lg border border-evergreen-900/10 bg-white pl-9 pr-8 text-xs outline-none focus:border-evergreen-700/40 focus:ring-2 focus:ring-evergreen-700/10"
            />
            {search && (
              <button type="button" onClick={() => onSearchChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink" aria-label="Effacer la recherche">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Trier"
            className="h-9 rounded-lg border border-evergreen-900/10 bg-white px-2.5 text-xs font-medium text-ink"
          >
            <option value="recent">Tri : récents</option>
            <option value="az">Tri : A → Z</option>
            <option value="za">Tri : Z → A</option>
            <option value="status">Tri : statut</option>
          </select>
          <div className="inline-flex rounded-lg border border-evergreen-900/10 bg-[#f7faf7] p-0.5" role="group" aria-label="Mode d'affichage">
            <button
              type="button"
              onClick={() => { setView("table"); try { localStorage.setItem(`evalora.module.view.${scope}.${kind}`, "table"); } catch {} }}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${view === "table" ? "bg-[#0b2b1e] text-white shadow-sm" : "text-ink-soft hover:text-ink"}`}
            >
              <List className="h-3.5 w-3.5" /> Tableau
            </button>
            <button
              type="button"
              onClick={() => { setView("cards"); try { localStorage.setItem(`evalora.module.view.${scope}.${kind}`, "cards"); } catch {} }}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${view === "cards" ? "bg-[#0b2b1e] text-white shadow-sm" : "text-ink-soft hover:text-ink"}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Cartes
            </button>
          </div>
          <button
            type="button"
            onClick={openTrash}
            aria-label="Ouvrir la corbeille"
            className="inline-flex items-center gap-1.5 rounded-lg border border-evergreen-900/10 bg-white px-3 py-2 text-xs font-medium text-ink-soft transition hover:border-evergreen-700/30 hover:text-ink"
          >
            <Trash2 className="h-3.5 w-3.5" /> Corbeille
            {trashed.length > 0 && <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">{trashed.length}</span>}
          </button>
        </div>
        {filterSlots && <div className="mt-3 border-t border-evergreen-900/[0.07] pt-3">{filterSlots}</div>}
      </div>

      {notice && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </p>
      )}

      {visible.length === 0 ? (
        emptyState ?? (
          <div className="rounded-2xl border border-dashed border-evergreen-900/15 bg-white px-6 py-14 text-center">
            <Clock3 className="mx-auto h-7 w-7 text-ink-soft" />
            <p className="mt-3 font-display text-base font-semibold text-evergreen-950">Aucun élément à afficher</p>
            <p className="mt-1 text-sm text-ink-soft">
              {search ? "Aucun résultat pour cette recherche." : "Ajustez les filtres ou créez un premier élément."}
            </p>
          </div>
        )
      ) : customRows ? (
        customRows
      ) : (
        <>
          {/* Mobile: compact cards with zero horizontal overflow */}
          <div className="space-y-3 md:hidden">
            {visible.map((r) => (
              <div key={r.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${selected.includes(r.id) ? "border-emerald-500 ring-2 ring-emerald-100" : "border-evergreen-900/[0.08]"}`}>
                <div className="flex items-start gap-2.5">
                  {canDelete && (
                    <input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggleOne(r.id)} disabled={busy} aria-label={`Sélectionner ${r.title}`} className="mt-1 h-4 w-4 shrink-0 accent-[#0b2b1e]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ring-1 ${statusTone(r.status)}`}>{r.status}</span>
                      {r.statusNote && <span className="text-[10px] font-medium text-evergreen-800">{r.statusNote}</span>}
                      {r.badges.slice(0, 2).map((b) => <span key={b} className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-700">{b}</span>)}
                    </div>
                    <h3 className="mt-2 font-display text-[15px] font-semibold leading-snug text-[#062518]">
                      {r.href ? <a href={r.href} className="hover:text-evergreen-800 hover:underline underline-offset-2">{r.title}</a> : r.title}
                    </h3>
                    {r.subtitle && <p className="mt-1 line-clamp-2 text-xs text-ink-soft">{r.subtitle}</p>}
                    <p className="mt-2 text-[11px] font-medium text-ink">{r.meta}</p>
                    {typeof r.progress === "number" && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-950/[0.09]">
                        <div className="h-full rounded-full bg-evergreen-700" style={{ width: `${Math.max(0, Math.min(100, r.progress))}%` }} />
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-evergreen-900/[0.07] pt-2.5 text-xs font-medium">
                      {r.actions}
                      {r.menuActions && <RowMore>{r.menuActions}</RowMore>}
                      {canDelete && (
                        <button type="button" disabled={busy} onClick={() => { setSelected([r.id]); void requestDelete(); }} className="ml-auto text-red-700 underline-offset-2 hover:underline">Corbeille</button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop / tablet: scannable table or airy card grid */}
          {view === "table" ? (
            <div className="hidden overflow-x-auto rounded-2xl border border-evergreen-900/[0.08] bg-white shadow-sm md:block">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-evergreen-900/[0.08] bg-[#f7faf7] text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                {canDelete && <th className="w-10 px-3 py-3" />}
                <th className="px-4 py-3">Élément</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Informations clés</th>
                <th className="px-4 py-3 text-right">Actions rapides</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-evergreen-900/[0.06]">
              {visible.map((r) => (
                <tr key={r.id} className={`align-middle transition-colors hover:bg-[#f7faf7] ${selected.includes(r.id) ? "bg-emerald-50/60" : ""}`}>
                  {canDelete && (
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selected.includes(r.id)}
                        onChange={() => toggleOne(r.id)}
                        disabled={busy}
                        aria-label={`Sélectionner ${r.title}`}
                        className="h-4 w-4 accent-[#0b2b1e]"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    {r.href ? (
                      <a href={r.href} className="font-display text-[15px] font-semibold text-[#062518] hover:text-evergreen-800 hover:underline underline-offset-2">{r.title}</a>
                    ) : (
                      <span className="font-display text-[15px] font-semibold text-[#062518]">{r.title}</span>
                    )}
                    {r.subtitle && <p className="mt-0.5 line-clamp-1 text-xs text-ink-soft">{r.subtitle}</p>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ${statusTone(r.status)}`}>{r.status}</span>
                    {r.statusNote && <p className="mt-1 text-[11px] font-medium text-evergreen-800">{r.statusNote}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-soft">
                    <p className="font-medium text-ink">{r.meta}</p>
                    {typeof r.progress === "number" && (
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-950/[0.08]">
                        <div className="h-full rounded-full bg-evergreen-700" style={{ width: `${Math.max(0, Math.min(100, r.progress))}%` }} />
                      </div>
                    )}
                    {r.badges.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {r.badges.map((b) => <span key={b} className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">{b}</span>)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs font-medium">
                      {r.actions}
                      {r.menuActions && <RowMore>{r.menuActions}</RowMore>}
                      {canDelete && (
                        <button type="button" disabled={busy} onClick={() => {
                          setSelected([r.id]);
                          void requestDelete();
                        }} className="text-red-700 underline-offset-2 hover:underline disabled:opacity-50">
                          Corbeille
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
            </div>
          ) : (
            <div className="hidden gap-4 sm:grid-cols-2 xl:grid-cols-3 md:grid">
              {visible.map((r) => (
                <div key={r.id} className={`flex flex-col rounded-2xl border bg-white p-5 shadow-sm transition hover:border-evergreen-700/25 ${selected.includes(r.id) ? "border-emerald-500 ring-2 ring-emerald-100" : "border-evergreen-900/[0.08]"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {canDelete && (
                        <input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggleOne(r.id)} disabled={busy} aria-label={`Sélectionner ${r.title}`} className="h-4 w-4 accent-[#0b2b1e]" />
                      )}
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ${statusTone(r.status)}`}>{r.status}</span>
                      {r.statusNote && <span className="text-[10px] font-medium text-evergreen-800">{r.statusNote}</span>}
                    </div>
                    <span className="text-[11px] text-ink-soft tabular-nums">{r.meta}</span>
                  </div>
              <h3 className="mt-3 font-display text-[16px] font-semibold leading-snug text-[#062518]">
                {r.href ? <a href={r.href} className="hover:text-evergreen-800 hover:underline underline-offset-2">{r.title}</a> : r.title}
              </h3>
              {r.subtitle && <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-ink-soft">{r.subtitle}</p>}
              {typeof r.progress === "number" && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-950/[0.08]">
                  <div className="h-full rounded-full bg-evergreen-700" style={{ width: `${Math.max(0, Math.min(100, r.progress))}%` }} />
                </div>
              )}
              {r.badges.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {r.badges.map((b) => <span key={b} className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">{b}</span>)}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-evergreen-900/[0.07] pt-3 text-xs font-medium">
                {r.actions}
                {r.menuActions && <RowMore>{r.menuActions}</RowMore>}
                {canDelete && (
                  <button type="button" disabled={busy} onClick={() => { setSelected([r.id]); void requestDelete(); }} className="ml-auto text-red-700 underline-offset-2 hover:underline disabled:opacity-50">Corbeille</button>
                )}
              </div>

                </div>
              ))}
            </div>
          )}
        </>
      )}

      {footer}

      {canDelete && (
        <ModuleBulkBar
          selectedCount={selected.length}
          totalVisible={visibleIds.length}
          allVisibleSelected={allVisibleSelected}
          busy={busy}
          error={error}
          onToggleAll={toggleAll}
          onDelete={requestDelete}
          onClear={() => { setSelected([]); setError(null); }}
        />
      )}

      {/* Confirmation dialog with exact count + result/reference warnings */}
      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl border border-evergreen-900/10 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div className="flex-1">
                <h3 className="font-display text-lg font-semibold text-evergreen-950">
                  {confirm.kind === "purge"
                    ? confirm.step === 2 ? "Confirmation définitive — dernière étape" : "Supprimer définitivement ?"
                    : `Déplacer ${confirm.rows.length} élément(s) dans la corbeille ?`}
                </h3>
                <p className="mt-2 text-sm text-ink-soft">
                  {confirm.kind === "delete"
                    ? "Les éléments seront masqués des élèves pendant 30 jours avec leurs résultats, puis purgés automatiquement. Restauration possible à tout moment. Une seule opération serveur vérifiera vos droits sur chaque élément."
                    : confirm.step === 2
                      ? "Cette action est IRRÉVERSIBLE : les éléments, leurs questions, sessions et résultats seront effacés du serveur."
                      : "La suppression définitive efface aussi les résultats et les références associées."}
                </p>
                {confirm.rows.some((r) => r.results > 0 || r.references > 0) && (
                  <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Attention : {confirm.rows.filter((r) => r.results > 0).length} élément(s) ont des résultats d&apos;élèves et {confirm.rows.filter((r) => r.references > 0).length} sont utilisés ailleurs.
                  </p>
                )}
                <ul className="mt-3 max-h-40 overflow-y-auto rounded-lg border border-evergreen-900/10 bg-[#f7faf7] p-2 text-xs">
                  {confirm.rows.slice(0, 12).map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 py-1">
                      <span className="truncate font-medium text-ink">{r.title}</span>
                      {(r.results > 0 || r.references > 0) && (
                        <span className="shrink-0 text-[10px] text-amber-800">
                          {r.results > 0 ? `${r.results} résultat(s)` : ""}{r.references > 0 ? ` · ${r.references} réf.` : ""}
                        </span>
                      )}
                    </li>
                  ))}
                  {confirm.rows.length > 12 && <li className="py-1 text-ink-soft">… et {confirm.rows.length - 12} autre(s)</li>}
                </ul>
                {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => { setConfirm(null); setError(null); }} className="rounded-lg border border-evergreen-900/15 px-3.5 py-2 text-xs font-medium hover:bg-stone-50">Annuler</button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const rows = confirm.rows;
                  if (confirm.kind === "delete") {
                    const ok = await runOperation("trash", rows.map((r) => r.id));
                    if (ok) setConfirm(null);
                    return;
                  }
                  if (confirm.step === 1) {
                    setConfirm({ ...confirm, step: 2 });
                    return;
                  }
                  const ok = await runOperation("purge", rows.map((r) => r.id));
                  if (ok) setConfirm(null);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-60 ${confirm.kind === "purge" ? "bg-red-700 hover:bg-red-800" : "bg-red-600 hover:bg-red-700"}`}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {confirm.kind === "delete"
                  ? `Confirmer (${rows.length})`
                  : confirm.step === 1 ? "Continuer" : `Supprimer définitivement (${rows.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 30-day trash drawer */}
      {trashOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-evergreen-950/40 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-evergreen-900/10 px-5 py-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-evergreen-950">Corbeille · 30 jours</h3>
                <p className="text-xs text-ink-soft">Results conservés, invisibles des élèves, purge automatique après 30 jours.</p>
              </div>
              <button type="button" onClick={() => setTrashOpen(false)} className="rounded-lg p-2 text-ink-soft hover:bg-stone-100" aria-label="Fermer la corbeille">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {loadingTrash ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-soft"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</div>
              ) : trashed.length === 0 ? (
                <p className="py-12 text-center text-sm text-ink-soft">La corbeille est vide pour ce module.</p>
              ) : (
                <div className="space-y-3">
                  {trashed.map((t) => (
                    <div key={t.id} className={`rounded-xl border p-3.5 ${trashSelected.includes(t.id) ? "border-emerald-500 bg-emerald-50/40" : "border-evergreen-900/10"}`}>
                      <div className="flex items-start gap-3">
                        <input type="checkbox" checked={trashSelected.includes(t.id)} onChange={() => setTrashSelected((p) => p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id])} className="mt-1 h-4 w-4 accent-[#0b2b1e]" aria-label={`Sélectionner ${t.title}`} />
                        <div className="min-w-[0] flex-1">
                          <p className="truncate text-sm font-semibold text-evergreen-950">{t.title}</p>
                          <p className="mt-0.5 text-xs text-ink-soft">
                            Supprimé le {fmtDate ? fmtDate(t.deleted_at) : "—"} · purge le {fmtDate ? fmtDate(t.purge_after) : "—"}
                            {scope === "admin" && t.organizations && ` · ${Array.isArray(t.organizations) ? t.organizations[0]?.name : t.organizations.name}`}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-medium">
                            {t.results_count > 0 && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">{t.results_count} résultat(s) conservé(s)</span>}
                            {t.references_count > 0 && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-700">{t.references_count} référence(s)</span>}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-3 text-xs font-medium">
                            {canRestore && <button type="button" disabled={busy} onClick={() => runOperation("restore", [t.id])} className="inline-flex items-center gap-1 text-evergreen-800 hover:underline"><RotateCcw className="h-3 w-3" /> Restaurer</button>}
                            {canPurge && <button type="button" disabled={busy} onClick={() => setConfirm({ kind: "purge", step: 1, rows: [{ id: t.id, title: t.title, results: t.results_count, references: t.references_count }] })} className="text-red-700 hover:underline">Supprimer définitivement</button>}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}
            </div>
            {trashed.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-evergreen-900/10 px-5 py-3">
                <span className="text-xs font-medium tabular-nums">{trashSelected.length} sélectionné(s)</span>
                <div className="flex gap-2">
                  {canRestore && <button type="button" disabled={busy || !trashSelected.length} onClick={() => runOperation("restore", trashSelected)} className="rounded-lg bg-[#0b2b1e] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Restaurer la sélection</button>}
                  {canPurge && <button type="button" disabled={busy || !trashSelected.length} onClick={() => {
                    const chosen = trashed.filter((t) => trashSelected.includes(t.id));
                    setConfirm({ kind: "purge", step: 1, rows: chosen.map((t) => ({ id: t.id, title: t.title, results: t.results_count, references: t.references_count })) });
                  }} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Supprimer la sélection</button>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    </ModuleSelectionContext.Provider>
  );
}
