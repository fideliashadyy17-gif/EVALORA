"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";

export type ChartTheme = "admin" | "org";

export interface TrendPoint {
  key: string;
  label: string;
  fullLabel?: string;
  value: number;
  secondaryValue?: number;
}

export interface TrendSeries {
  id: string;
  label: string;
  unit?: string;
  color: string;
  points: TrendPoint[];
  totalLabel?: string;
  deltaLabel?: string | null;
  deltaTone?: "positive" | "negative" | "neutral";
}

export interface DistributionSlice {
  id: string;
  label: string;
  value: number;
  color: string;
  href?: string;
  hint?: string;
}

export interface RankedBarItem {
  id: string;
  label: string;
  value: number;
  valueLabel?: string;
  meta?: string;
  secondaryPct?: number | null;
  color?: string;
  href?: string;
}

export interface ColumnBarItem {
  id: string;
  label: string;
  shortLabel?: string;
  value: number;
  color: string;
  href?: string;
  hint?: string;
}

/**
 * Tick labels for the SVG axes and tooltips.
 *
 * Why this is not the configured formatter. These values are drawn inside a
 * fixed-size canvas whose geometry is computed from the label's rendered width
 * — bar lanes, gridline padding and collision thresholds are all measured from
 * it. A configured locale is free to lengthen the digits (Arabic-Indic, or a
 * narrow-nbsp grouping separator that changes the advance width), and there is
 * no reflow available: the label would overlap its neighbour rather than move.
 * So the tick label is pinned to English digits deliberately, and it carries no
 * unit or currency, so nothing about it is locale-dependent but the glyphs.
 *
 * This is presentation-adjacent but not presentation of stored data: every
 * value a reader reads as text — the card figures, the tables, the tooltip
 * body copy — goes through the caller's configured formatter. Only the number
 * inside the chart canvas is pinned here.
 */
const fmtInt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Interactive smooth SVG area trend chart with optional live series toggle,
 * dashed hover crosshair, keyboard-focusable points, and floating tooltip.
 * Never fabricates data: renders an honest empty state when all values are 0.
 */
export function AreaTrendChart({
  title,
  subtitle,
  series,
  height = 220,
  emptyTitle = "No activity recorded in this window",
  emptyHint = "Activity will appear here once real records are logged.",
  action,
  theme = "admin",
}: {
  title: string;
  subtitle?: string;
  series: TrendSeries[];
  height?: number;
  emptyTitle?: string;
  emptyHint?: string;
  action?: React.ReactNode;
  theme?: ChartTheme;
}) {
  const uid = useId().replace(/:/g, "");
  const [selectedSeriesId, setSelectedSeriesId] = useState(series[0]?.id ?? "");
  const activeSeries = series.find((s) => s.id === selectedSeriesId) ?? series[0];
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const width = 640;
  const padTop = 18;
  const padRight = 16;
  const padBottom = 30;
  const padLeft = 40;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const { coords, maxVal, ticks, total, peak } = useMemo(() => {
    const pts = activeSeries?.points ?? [];
    const maxRaw = pts.reduce((m, p) => Math.max(m, p.value), 0);
    const niceMax = maxRaw <= 0 ? 4 : maxRaw <= 5 ? 5 : maxRaw <= 10 ? 10 : Math.ceil(maxRaw / 4) * 4;
    const step = pts.length > 1 ? innerW / (pts.length - 1) : 0;
    const computed = pts.map((p, i) => ({
      x: pts.length > 1 ? padLeft + i * step : padLeft + innerW / 2,
      y: padTop + innerH - (p.value / niceMax) * innerH,
      point: p,
    }));
    const t = [0, 0.25, 0.5, 0.75, 1].map((r) => ({
      val: Math.round(niceMax * r),
      y: padTop + innerH - r * innerH,
    }));
    const sum = pts.reduce((a, p) => a + p.value, 0);
    const top = pts.reduce<TrendPoint | null>((best, p) => (!best || p.value > best.value ? p : best), null);
    return { coords: computed, maxVal: maxRaw, ticks: t, total: sum, peak: top };
  }, [activeSeries, innerH, innerW]);

  const pts = activeSeries?.points ?? [];
  const linePath = useMemo(() => buildSmoothPath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return "";
    const base = padTop + innerH;
    return `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${base} L ${coords[0].x.toFixed(2)} ${base} Z`;
  }, [coords, innerH, linePath]);

  const activePoint = hoverIndex != null && coords[hoverIndex] ? coords[hoverIndex] : null;
  const labelStride = pts.length > 18 ? Math.ceil(pts.length / 6) : pts.length > 9 ? 2 : 1;

  const isAdmin = theme === "admin";
  const shellCls = isAdmin
    ? "rounded-2xl border border-slate-900/[0.08] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)]"
    : "rounded-2xl border border-evergreen-900/[0.09] bg-paper p-5 shadow-[var(--shadow-card)]";
  const titleCls = isAdmin ? "text-slate-900" : "text-evergreen-950";
  const mutedCls = isAdmin ? "text-slate-500" : "text-ink-soft";
  const gridStroke = isAdmin ? "rgba(15,23,42,0.07)" : "rgba(6,53,31,0.08)";
  const tickFill = isAdmin ? "#64748b" : "#56635b";
  const pillWrapCls = isAdmin
    ? "inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5"
    : "inline-flex rounded-xl border border-evergreen-900/12 bg-cream p-0.5";
  const pillActiveCls = isAdmin
    ? "bg-slate-900 text-white shadow-xs"
    : "bg-evergreen-800 text-white shadow-xs";
  const pillIdleCls = isAdmin
    ? "text-slate-600 hover:text-slate-900"
    : "text-ink-soft hover:text-evergreen-950";

  return (
    <div className={shellCls}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={`font-display text-[1.05rem] font-semibold tracking-tight ${titleCls}`}>{title}</h2>
            {activeSeries?.deltaLabel && (
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  activeSeries.deltaTone === "positive"
                    ? "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-700/15"
                    : activeSeries.deltaTone === "negative"
                      ? "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-700/20"
                      : "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-600/10"
                }`}
              >
                {activeSeries.deltaLabel}
              </span>
            )}
          </div>
          {subtitle && <p className={`mt-0.5 text-xs ${mutedCls}`}>{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {series.length > 1 && (
            <div className={pillWrapCls} role="tablist" aria-label={`${title} metric selector`}>
              {series.map((s) => {
                const isActive = s.id === activeSeries?.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setSelectedSeriesId(s.id);
                      setHoverIndex(null);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      isActive ? pillActiveCls : pillIdleCls
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          )}
          {action}
        </div>
      </div>

      {/* Live readout strip */}
      {activeSeries && maxVal > 0 && (
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/[0.06] pb-3">
          <div className="flex items-baseline gap-2.5">
            <span className={`font-display text-2xl font-semibold tabular-nums tracking-tight ${titleCls}`}>
              {activePoint ? fmtInt(activePoint.point.value) : (activeSeries.totalLabel ?? fmtInt(total))}
            </span>
            <span className={`text-xs font-medium ${mutedCls}`}>
              {activePoint
                ? `${activeSeries.unit ?? activeSeries.label.toLowerCase()} · ${activePoint.point.fullLabel ?? activePoint.point.label}`
                : `${activeSeries.unit ?? "total"} across ${pts.length} days`}
            </span>
          </div>
          {peak && peak.value > 0 && (
            <span className={`text-[11px] font-medium tabular-nums ${mutedCls}`}>
              Peak <strong className={titleCls}>{fmtInt(peak.value)}</strong> on {peak.label}
            </span>
          )}
        </div>
      )}

      {!activeSeries || pts.length === 0 || maxVal <= 0 ? (
        <div className={`mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-12 text-center ${
          isAdmin ? "border-slate-200 bg-slate-50/70" : "border-evergreen-900/15 bg-cream/60"
        }`}>
          <p className={`text-sm font-semibold ${titleCls}`}>{emptyTitle}</p>
          <p className={`mt-1 max-w-sm text-xs ${mutedCls}`}>{emptyHint}</p>
        </div>
      ) : (
        <div className="relative mt-3 select-none" onMouseLeave={() => setHoverIndex(null)}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full overflow-visible"
            role="img"
            aria-label={`${title}: ${activeSeries.label}, total ${fmtInt(total)}`}
          >
            <defs>
              <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={activeSeries.color} stopOpacity="0.24" />
                <stop offset="85%" stopColor={activeSeries.color} stopOpacity="0.02" />
                <stop offset="100%" stopColor={activeSeries.color} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Gridlines */}
            {ticks.map((t, i) => (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={t.y}
                  x2={width - padRight}
                  y2={t.y}
                  stroke={gridStroke}
                  strokeDasharray={i === 0 ? undefined : "3 4"}
                />
                <text
                  x={padLeft - 8}
                  y={t.y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill={tickFill}
                  className="tabular-nums"
                >
                  {fmtInt(t.val)}
                </text>
              </g>
            ))}

            {/* Area & curve */}
            {coords.length > 1 && <path d={areaPath} fill={`url(#grad-${uid})`} />}
            {coords.length > 1 && (
              <path
                d={linePath}
                fill="none"
                stroke={activeSeries.color}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Hover crosshair */}
            {activePoint && (
              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={padTop + innerH}
                stroke={activeSeries.color}
                strokeOpacity="0.4"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
            )}

            {/* Points & interactive hit columns */}
            {coords.map((c, i) => {
              const isHover = hoverIndex === i;
              const colW = coords.length > 1 ? innerW / coords.length : innerW;
              const hitX = Math.max(padLeft, c.x - colW / 2);
              const showDot = isHover || coords.length === 1 || (c.point.value === maxVal && hoverIndex === null);
              return (
                <g key={c.point.key}>
                  <rect
                    x={hitX}
                    y={padTop}
                    width={Math.max(10, colW)}
                    height={innerH}
                    fill="transparent"
                    className="cursor-pointer outline-none"
                    tabIndex={0}
                    aria-label={`${c.point.fullLabel ?? c.point.label}: ${fmtInt(c.point.value)} ${activeSeries.unit ?? ""}`}
                    onMouseEnter={() => setHoverIndex(i)}
                    onFocus={() => setHoverIndex(i)}
                    onBlur={() => setHoverIndex((prev) => (prev === i ? null : prev))}
                  />
                  {showDot && (
                    <>
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isHover ? 7 : 5}
                        fill={activeSeries.color}
                        fillOpacity="0.18"
                        className="pointer-events-none"
                      />
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isHover ? 3.8 : 2.8}
                        fill="#ffffff"
                        stroke={activeSeries.color}
                        strokeWidth="2.2"
                        className="pointer-events-none"
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* X-axis labels */}
            {coords.map((c, i) => {
              const isEdge = i === 0 || i === coords.length - 1;
              if (!isEdge && i % labelStride !== 0) return null;
              if (coords.length > 4 && i !== coords.length - 1 && coords.length - 1 - i < Math.ceil(labelStride / 2)) {
                return null;
              }
              return (
                <text
                  key={`xl-${c.point.key}`}
                  x={c.x}
                  y={height - 8}
                  textAnchor={i === 0 ? "start" : i === coords.length - 1 ? "end" : "middle"}
                  fontSize="10"
                  fill={hoverIndex === i ? (isAdmin ? "#0f172a" : "#06351f") : tickFill}
                  fontWeight={hoverIndex === i ? "600" : "400"}
                >
                  {c.point.label}
                </text>
              );
            })}
          </svg>

          {/* Floating tooltip */}
          {activePoint && (
            <div
              className={`pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-xl px-3 py-1.5 text-xs shadow-lg ring-1 ${
                isAdmin
                  ? "bg-slate-950/95 text-white ring-white/10"
                  : "bg-evergreen-950/95 text-white ring-white/10"
              }`}
              style={{
                left: `${Math.min(86, Math.max(14, (activePoint.x / width) * 100))}%`,
              }}
            >
              <p className="font-semibold tabular-nums">
                {fmtInt(activePoint.point.value)}{" "}
                <span className="font-normal text-white/75">{activeSeries.unit ?? ""}</span>
              </p>
              <p className="text-[10px] text-white/65">{activePoint.point.fullLabel ?? activePoint.point.label}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Interactive SVG donut distribution ring with dynamic center readout on hover
 * and clickable legend rows.
 */
export function DonutDistributionChart({
  title,
  subtitle,
  slices,
  centerLabel = "Total",
  emptyText = "No records yet.",
  action,
  theme = "admin",
  size = 152,
}: {
  title: string;
  subtitle?: string;
  slices: DistributionSlice[];
  centerLabel?: string;
  emptyText?: string;
  action?: React.ReactNode;
  theme?: ChartTheme;
  size?: number;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const nonZero = slices.filter((s) => s.value > 0);
  const total = nonZero.reduce((sum, s) => sum + s.value, 0);
  const active = nonZero.find((s) => s.id === hoveredId) ?? null;

  const r = 56;
  const stroke = 17;
  const circ = 2 * Math.PI * r;
  const gap = nonZero.length > 1 ? 2.5 : 0;

  const segments = useMemo(() => {
    let offset = 0;
    return nonZero.map((s) => {
      const ratio = total > 0 ? s.value / total : 0;
      const rawLen = ratio * circ;
      const dashLen = Math.max(0, rawLen - gap);
      const seg = { ...s, ratio, dashLen, offset };
      offset += rawLen;
      return seg;
    });
  }, [circ, gap, nonZero, total]);

  const isAdmin = theme === "admin";
  const shellCls = isAdmin
    ? "flex flex-col rounded-2xl border border-slate-900/[0.08] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)]"
    : "flex flex-col rounded-2xl border border-evergreen-900/[0.09] bg-paper p-5 shadow-[var(--shadow-card)]";
  const titleCls = isAdmin ? "text-slate-900" : "text-evergreen-950";
  const mutedCls = isAdmin ? "text-slate-500" : "text-ink-soft";

  return (
    <div className={shellCls}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className={`font-display text-[1.02rem] font-semibold tracking-tight ${titleCls}`}>{title}</h2>
          {subtitle && <p className={`mt-0.5 text-xs ${mutedCls}`}>{subtitle}</p>}
        </div>
        {action}
      </div>

      {total <= 0 ? (
        <div className={`mt-4 flex flex-1 items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center text-xs ${
          isAdmin ? "border-slate-200 bg-slate-50/70 text-slate-500" : "border-evergreen-900/15 bg-cream/60 text-ink-soft"
        }`}>
          {emptyText}
        </div>
      ) : (
        <div className="mt-4 flex flex-1 flex-col items-center gap-4 sm:flex-row sm:items-center">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg
              viewBox="0 0 150 150"
              className="-rotate-90 h-full w-full"
              role="img"
              aria-label={`${title}: ${fmtInt(total)} total`}
            >
              <circle
                cx="75"
                cy="75"
                r={r}
                fill="none"
                stroke={isAdmin ? "#f1f5f9" : "#eceee9"}
                strokeWidth={stroke}
              />
              {segments.map((seg) => {
                const isHover = hoveredId === seg.id;
                const dimmed = hoveredId !== null && !isHover;
                return (
                  <circle
                    key={seg.id}
                    cx="75"
                    cy="75"
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHover ? stroke + 3.5 : stroke}
                    strokeDasharray={`${seg.dashLen.toFixed(2)} ${(circ - seg.dashLen).toFixed(2)}`}
                    strokeDashoffset={(-seg.offset).toFixed(2)}
                    strokeLinecap="butt"
                    opacity={dimmed ? 0.32 : 1}
                    className="cursor-pointer transition-all duration-150 outline-none"
                    tabIndex={0}
                    aria-label={`${seg.label}: ${fmtInt(seg.value)} (${Math.round(seg.ratio * 100)}%)`}
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onFocus={() => setHoveredId(seg.id)}
                    onBlur={() => setHoveredId(null)}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
              <span className={`font-display text-2xl font-semibold leading-none tabular-nums ${titleCls}`}>
                {active ? fmtInt(active.value) : fmtInt(total)}
              </span>
              <span className={`mt-1 line-clamp-1 max-w-[5.8rem] text-[10px] font-semibold uppercase tracking-wider ${mutedCls}`}>
                {active ? `${Math.round((active.value / total) * 100)}% · ${active.label}` : centerLabel}
              </span>
            </div>
          </div>

          <ul className="w-full min-w-0 flex-1 space-y-1.5">
            {slices.map((s) => {
              const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
              const isHover = hoveredId === s.id;
              const rowCls = `flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition ${
                isHover
                  ? isAdmin
                    ? "bg-slate-100 text-slate-950"
                    : "bg-evergreen-50 text-evergreen-950"
                  : isAdmin
                    ? "text-slate-700 hover:bg-slate-50"
                    : "text-ink hover:bg-cream/80"
              }`;
              const inner = (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="truncate font-medium capitalize">{s.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums font-semibold">
                    {fmtInt(s.value)}{" "}
                    <span className={`font-normal ${mutedCls}`}>({pct}%)</span>
                  </span>
                </>
              );
              return (
                <li
                  key={s.id}
                  onMouseEnter={() => s.value > 0 && setHoveredId(s.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  {s.href ? (
                    <Link href={s.href} prefetch={false} className={rowCls}>
                      {inner}
                    </Link>
                  ) : (
                    <div className={rowCls}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Ranked interactive horizontal bar chart for comparing organizations, exams, or modules.
 */
export function HorizontalBarChart({
  title,
  subtitle,
  items,
  emptyText = "No records to compare yet.",
  defaultColor,
  action,
  theme = "admin",
}: {
  title: string;
  subtitle?: string;
  items: RankedBarItem[];
  emptyText?: string;
  defaultColor?: string;
  action?: React.ReactNode;
  theme?: ChartTheme;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const maxVal = items.reduce((m, it) => Math.max(m, it.value), 0);
  const isAdmin = theme === "admin";
  const barColor = defaultColor ?? (isAdmin ? "#0f766e" : "#0a5c36");
  const shellCls = isAdmin
    ? "flex flex-col rounded-2xl border border-slate-900/[0.08] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)]"
    : "flex flex-col rounded-2xl border border-evergreen-900/[0.09] bg-paper p-5 shadow-[var(--shadow-card)]";
  const titleCls = isAdmin ? "text-slate-900" : "text-evergreen-950";
  const mutedCls = isAdmin ? "text-slate-500" : "text-ink-soft";
  const trackCls = isAdmin ? "bg-slate-100" : "bg-evergreen-900/[0.07]";

  return (
    <div className={shellCls}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className={`font-display text-[1.02rem] font-semibold tracking-tight ${titleCls}`}>{title}</h2>
          {subtitle && <p className={`mt-0.5 text-xs ${mutedCls}`}>{subtitle}</p>}
        </div>
        {action}
      </div>

      {items.length === 0 ? (
        <div className={`mt-4 flex flex-1 items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center text-xs ${
          isAdmin ? "border-slate-200 bg-slate-50/70 text-slate-500" : "border-evergreen-900/15 bg-cream/60 text-ink-soft"
        }`}>
          {emptyText}
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {items.map((item) => {
            const pct = maxVal > 0 ? Math.max(item.value > 0 ? 4 : 0, Math.round((item.value / maxVal) * 100)) : 0;
            const isHover = hoveredId === item.id;
            const dimmed = hoveredId !== null && !isHover;
            const content = (
              <div
                className={`rounded-xl px-2 py-1.5 transition ${
                  isHover
                    ? isAdmin
                      ? "bg-slate-50"
                      : "bg-evergreen-50/70"
                    : ""
                } ${dimmed ? "opacity-60" : "opacity-100"}`}
              >
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className={`truncate font-semibold ${titleCls}`}>{item.label}</span>
                  <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                    {item.secondaryPct != null && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          item.secondaryPct >= 70
                            ? "bg-emerald-50 text-emerald-800"
                            : item.secondaryPct >= 50
                              ? "bg-amber-50 text-amber-800"
                              : isAdmin
                                ? "bg-slate-100 text-slate-700"
                                : "bg-cream text-evergreen-900"
                        }`}
                      >
                        {item.secondaryPct.toFixed(1)}% avg
                      </span>
                    )}
                    <span className={`font-semibold ${titleCls}`}>{item.valueLabel ?? fmtInt(item.value)}</span>
                  </div>
                </div>
                {item.meta && <p className={`mt-0.5 truncate text-[11px] ${mutedCls}`}>{item.meta}</p>}
                <div className={`mt-1.5 h-2 overflow-hidden rounded-full ${trackCls}`}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: item.color ?? barColor }}
                  />
                </div>
              </div>
            );
            return (
              <li
                key={item.id}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {item.href ? (
                  <Link href={item.href} prefetch={false} className="block">
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Interactive vertical column chart for severity tiers, question types, or category totals.
 */
export function SegmentedBarChart({
  title,
  subtitle,
  items,
  emptyText = "No records yet.",
  action,
  theme = "admin",
}: {
  title: string;
  subtitle?: string;
  items: ColumnBarItem[];
  emptyText?: string;
  action?: React.ReactNode;
  theme?: ChartTheme;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const maxVal = items.reduce((m, i) => Math.max(m, i.value), 0);
  const active = items.find((i) => i.id === hoveredId) ?? null;

  const isAdmin = theme === "admin";
  const shellCls = isAdmin
    ? "flex flex-col rounded-2xl border border-slate-900/[0.08] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)]"
    : "flex flex-col rounded-2xl border border-evergreen-900/[0.09] bg-paper p-5 shadow-[var(--shadow-card)]";
  const titleCls = isAdmin ? "text-slate-900" : "text-evergreen-950";
  const mutedCls = isAdmin ? "text-slate-500" : "text-ink-soft";

  return (
    <div className={shellCls}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className={`font-display text-[1.02rem] font-semibold tracking-tight ${titleCls}`}>{title}</h2>
          {subtitle && <p className={`mt-0.5 text-xs ${mutedCls}`}>{subtitle}</p>}
        </div>
        {action}
      </div>

      {total <= 0 ? (
        <div className={`mt-4 flex flex-1 items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center text-xs ${
          isAdmin ? "border-slate-200 bg-slate-50/70 text-slate-500" : "border-evergreen-900/15 bg-cream/60 text-ink-soft"
        }`}>
          {emptyText}
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-baseline justify-between gap-2 text-xs">
            <span className={`font-semibold tabular-nums ${titleCls}`}>
              {active ? `${active.label}: ${fmtInt(active.value)}` : `${fmtInt(total)} total`}
            </span>
            <span className={`tabular-nums ${mutedCls}`}>
              {active
                ? `${Math.round((active.value / total) * 100)}% share${active.hint ? ` · ${active.hint}` : ""}`
                : "Hover a bar for share"}
            </span>
          </div>

          <div
            className="mt-4 grid flex-1 items-end gap-2.5 pt-2"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
            onMouseLeave={() => setHoveredId(null)}
          >
            {items.map((item) => {
              const hPct = maxVal > 0 ? Math.max(item.value > 0 ? 10 : 2, Math.round((item.value / maxVal) * 100)) : 2;
              const isHover = hoveredId === item.id;
              const dimmed = hoveredId !== null && !isHover;
              const body = (
                <div
                  className={`flex h-full flex-col items-center justify-end gap-1.5 transition-opacity duration-150 ${
                    dimmed ? "opacity-45" : "opacity-100"
                  }`}
                >
                  <span className={`text-[11px] font-semibold tabular-nums ${titleCls}`}>
                    {fmtInt(item.value)}
                  </span>
                  <div className={`flex h-28 w-full items-end overflow-hidden rounded-xl p-1 ${
                    isAdmin ? "bg-slate-100/90" : "bg-evergreen-900/[0.06]"
                  }`}>
                    <div
                      className="w-full rounded-lg transition-all duration-200"
                      style={{
                        height: `${hPct}%`,
                        backgroundColor: item.color,
                        transform: isHover ? "scaleY(1.03)" : undefined,
                        transformOrigin: "bottom",
                      }}
                    />
                  </div>
                  <span
                    className={`w-full truncate text-center text-[10.5px] font-medium capitalize ${
                      isHover ? titleCls : mutedCls
                    }`}
                    title={item.label}
                  >
                    {item.shortLabel ?? item.label}
                  </span>
                </div>
              );

              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onFocus={() => setHoveredId(item.id)}
                  onBlur={() => setHoveredId(null)}
                  tabIndex={item.href ? undefined : 0}
                  className="outline-none"
                >
                  {item.href ? (
                    <Link href={item.href} prefetch={false} className="block">
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
