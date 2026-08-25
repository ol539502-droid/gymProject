"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";
import { useReducedMotion } from "./motion";

/**
 * A line that draws itself in.
 *
 * Driven imperatively through a ref rather than React state: the dash length
 * can only be measured after the path is in the DOM, and doing it this way
 * costs zero extra renders. Re-runs whenever `d` changes, so the chart also
 * redraws when the underlying data updates — which is exactly when a redraw
 * carries meaning.
 */
function DrawnPath({
  d,
  color,
  animate,
  delay = 0,
  ...rest
}: {
  d: string;
  color: string;
  animate: boolean;
  delay?: number;
} & React.SVGProps<SVGPathElement>) {
  const ref = useRef<SVGPathElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (!animate || reduced) {
      el.style.strokeDasharray = "";
      el.style.strokeDashoffset = "";
      el.style.transition = "";
      return;
    }

    let length = 0;
    try {
      length = el.getTotalLength();
    } catch {
      return; // jsdom and some older engines have no getTotalLength
    }
    if (!length) return;

    el.style.transition = "none";
    el.style.strokeDasharray = `${length}`;
    el.style.strokeDashoffset = `${length}`;
    // Force a reflow so the browser treats the next change as a transition.
    void el.getBoundingClientRect();
    el.style.transition = `stroke-dashoffset var(--dur-chart) var(--ease-out) ${delay}ms`;
    el.style.strokeDashoffset = "0";
  }, [d, animate, reduced, delay]);

  return (
    <path
      ref={ref}
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    />
  );
}

/**
 * Charts.
 *
 * Hand-built SVG — no charting dependency. Follows one house style:
 * 2px lines, baseline-anchored bars with 4px rounded ends and a 2px surface
 * gap, recessive grid and axes, a crosshair + tooltip hover layer on every
 * plot, selective direct labels (never a number on every point), and a table
 * view for anything a screen reader or a colourblind reader needs to read
 * without relying on the mark.
 *
 * Single-series charts use --primary. Multi-series charts use the validated
 * categorical ramp (--s1…--s6) in its fixed order and always ship a legend.
 */

export interface Point {
  label: string;
  value: number;
  key: string;
}

const SERIES_VARS = ["--s1", "--s2", "--s3", "--s4", "--s5", "--s6"];

/* ------------------------------------------------------------------ */
/* Sizing                                                              */
/* ------------------------------------------------------------------ */

function useMeasure<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  return { ref, width };
}

function niceDomain(values: number[], zeroBased: boolean) {
  if (!values.length) return { min: 0, max: 1 };
  let min = Math.min(...values);
  const max = Math.max(...values);
  if (zeroBased) min = 0;
  if (min === max) {
    // Flat series still needs a readable band around the line.
    const pad = Math.abs(min) * 0.1 || 1;
    return { min: min - pad, max: max + pad };
  }
  const pad = (max - min) * 0.12;
  return { min: min - pad, max: max + pad };
}

function ticks(min: number, max: number, count = 4): number[] {
  const step = (max - min) / count;
  return Array.from({ length: count + 1 }, (_, i) => min + step * i);
}

const fmt = (n: number, decimals?: number) => {
  if (decimals !== undefined) return n.toFixed(decimals);
  if (Math.abs(n) >= 10000) return `${Math.round(n / 1000)}k`;
  if (Math.abs(n) >= 100) return Math.round(n).toString();
  if (Number.isInteger(n)) return n.toString();
  return n.toFixed(1);
};

/* ------------------------------------------------------------------ */
/* Chart card                                                          */
/* ------------------------------------------------------------------ */

export function ChartCard({
  title,
  sub,
  legend,
  table,
  action,
  children,
  className,
}: {
  title: string;
  sub?: string;
  legend?: { label: string; color: string }[];
  /** Rows behind the chart, so the data is readable without seeing colour. */
  table?: { columns: string[]; rows: (string | number)[][] };
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);

  return (
    <div className={cn("panel panel-hi p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {table && (
            <button
              onClick={() => setShowTable((v) => !v)}
              aria-pressed={showTable}
              title={showTable ? "Show chart" : "Show data table"}
              className={cn(
                "grid h-7 w-7 place-items-center rounded-lg border transition-colors",
                showTable
                  ? "border-primary/40 bg-primary-soft text-primary"
                  : "border-line text-faint hover:text-text",
              )}
            >
              <Icon name={showTable ? "chart" : "library"} size={13} />
            </button>
          )}
        </div>
      </div>

      {legend && legend.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {legend.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5 text-xs text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      )}

      {showTable && table ? (
        <div className="max-h-64 overflow-auto rounded-xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                {table.columns.map((c) => (
                  <th key={c} className="px-3 py-2 font-semibold text-muted">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i} className="border-t border-line">
                  {row.map((cell, j) => (
                    <td key={j} className={cn("px-3 py-2", j > 0 && "numeric")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Line chart                                                          */
/* ------------------------------------------------------------------ */

export function LineChart({
  series,
  height = 200,
  zeroBased = false,
  unit = "",
  decimals,
  showArea = true,
  /** Draws a dashed reference line, e.g. a target weight. */
  reference,
  /** Draw-in on mount and on data change. Off for tiny inline charts. */
  animate = true,
}: {
  series: { name: string; points: Point[]; color?: string }[];
  height?: number;
  zeroBased?: boolean;
  unit?: string;
  decimals?: number;
  showArea?: boolean;
  reference?: { value: number; label: string };
  animate?: boolean;
}) {
  const { ref, width } = useMeasure<HTMLDivElement>();
  const gid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);

  const pad = { l: 46, r: 18, t: 14, b: 28 };
  const plotW = Math.max(0, width - pad.l - pad.r);
  const plotH = height - pad.t - pad.b;

  const count = Math.max(...series.map((s) => s.points.length), 0);
  const all = series.flatMap((s) => s.points.map((p) => p.value));
  if (reference) all.push(reference.value);
  const { min, max } = niceDomain(all, zeroBased);

  const x = (i: number) => (count <= 1 ? plotW / 2 : (i / (count - 1)) * plotW);
  const y = (v: number) => plotH - ((v - min) / (max - min || 1)) * plotH;

  const onMove = useCallback(
    (e: React.MouseEvent<SVGRectElement>) => {
      if (count <= 1 || plotW <= 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const rel = e.clientX - rect.left;
      setHover(Math.max(0, Math.min(count - 1, Math.round((rel / plotW) * (count - 1)))));
    },
    [count, plotW],
  );

  const single = series.length === 1;
  const colorOf = (i: number, explicit?: string) =>
    explicit ?? (single ? "var(--primary)" : `var(${SERIES_VARS[i % SERIES_VARS.length]})`);

  if (!count) {
    return (
      <div ref={ref} style={{ height }} className="grid place-items-center text-xs text-faint">
        Not enough data to chart yet.
      </div>
    );
  }

  const labelEvery = Math.max(1, Math.ceil(count / (plotW > 480 ? 7 : 4)));
  const active = hover !== null ? hover : null;

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={series.map((s) => s.name).join(", ")}>
          <defs>
            {series.map((s, si) => (
              <linearGradient key={si} id={`${gid}-a${si}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colorOf(si, s.color)} stopOpacity="0.28" />
                <stop offset="100%" stopColor={colorOf(si, s.color)} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>

          <g transform={`translate(${pad.l},${pad.t})`}>
            {/* Recessive grid + y labels */}
            {ticks(min, max).map((t, i) => (
              <g key={i}>
                <line x1={0} x2={plotW} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
                <text
                  x={-10}
                  y={y(t)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="numeric"
                  fontSize={10}
                  fill="var(--faint)"
                >
                  {fmt(t, decimals)}
                </text>
              </g>
            ))}

            {reference && (
              <g>
                <line
                  x1={0}
                  x2={plotW}
                  y1={y(reference.value)}
                  y2={y(reference.value)}
                  stroke="var(--muted)"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
                <text x={plotW} y={y(reference.value) - 6} textAnchor="end" fontSize={10} fill="var(--muted)">
                  {reference.label}
                </text>
              </g>
            )}

            {series.map((s, si) => {
              const color = colorOf(si, s.color);
              const pts = s.points;
              const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.value)}`).join(" ");
              const area = `${line} L${x(pts.length - 1)},${plotH} L${x(0)},${plotH} Z`;

              return (
                <g key={si}>
                  {showArea && single && (
                    <path
                      d={area}
                      fill={`url(#${gid}-a${si})`}
                      className={animate ? "enter-fade" : undefined}
                      style={animate ? { animationDelay: "260ms" } : undefined}
                    />
                  )}
                  <DrawnPath d={line} color={color} animate={animate} delay={si * 120} />
                  {/* Direct label on the final point only — never every point. */}
                  {pts.length > 0 && (
                    <>
                      <circle
                        cx={x(pts.length - 1)}
                        cy={y(pts[pts.length - 1].value)}
                        r={4}
                        fill={color}
                        stroke="var(--surface)"
                        strokeWidth={2}
                        className={animate ? "enter-pop" : undefined}
                        style={animate ? { animationDelay: `${600 + si * 120}ms` } : undefined}
                      />
                      {single && (
                        <text
                          x={x(pts.length - 1)}
                          y={y(pts[pts.length - 1].value) - 12}
                          textAnchor="end"
                          fontSize={11}
                          fontWeight={700}
                          fill="var(--text)"
                          className={cn("numeric", animate && "enter-fade")}
                          style={animate ? { animationDelay: "700ms" } : undefined}
                        >
                          {fmt(pts[pts.length - 1].value, decimals)}
                          {unit}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            })}

            {/* Crosshair */}
            {active !== null && (
              <g pointerEvents="none">
                <line x1={x(active)} x2={x(active)} y1={0} y2={plotH} stroke="var(--line-strong)" strokeWidth={1} />
                {series.map((s, si) => {
                  const p = s.points[active];
                  if (!p) return null;
                  return (
                    <circle
                      key={si}
                      cx={x(active)}
                      cy={y(p.value)}
                      r={5}
                      fill={colorOf(si, s.color)}
                      stroke="var(--surface)"
                      strokeWidth={2}
                    />
                  );
                })}
              </g>
            )}

            {/* x labels */}
            {series[0].points.map((p, i) =>
              i % labelEvery === 0 || i === count - 1 ? (
                <text
                  key={p.key + i}
                  x={x(i)}
                  y={plotH + 18}
                  textAnchor={i === 0 ? "start" : i === count - 1 ? "end" : "middle"}
                  fontSize={10}
                  fill="var(--faint)"
                >
                  {p.label}
                </text>
              ) : null,
            )}

            <rect
              x={0}
              y={0}
              width={plotW}
              height={plotH}
              fill="transparent"
              onMouseMove={onMove}
              onMouseLeave={() => setHover(null)}
            />
          </g>
        </svg>
      )}

      {active !== null && series[0].points[active] && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-line bg-surface-2/95 px-2.5 py-1.5 text-xs shadow-[var(--shadow-lg)] backdrop-blur"
          style={{
            left: Math.min(Math.max(pad.l + x(active), 70), width - 70),
            top: 0,
          }}
        >
          <div className="mb-0.5 font-medium text-faint">{series[0].points[active].label}</div>
          {series.map((s, si) => {
            const p = s.points[active];
            if (!p) return null;
            return (
              <div key={si} className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: colorOf(si, s.color) }} />
                {series.length > 1 && <span className="text-muted">{s.name}</span>}
                <span className="numeric font-semibold">
                  {fmt(p.value, decimals)}
                  {unit}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bar chart                                                           */
/* ------------------------------------------------------------------ */

export function BarChart({
  points,
  height = 190,
  unit = "",
  decimals,
  /** Dashed target line, e.g. planned sessions per week. */
  target,
  color = "var(--primary)",
  /** Grow-in on mount and on data change. */
  animate = true,
}: {
  points: Point[];
  height?: number;
  unit?: string;
  decimals?: number;
  target?: number;
  color?: string;
  animate?: boolean;
}) {
  const { ref, width } = useMeasure<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const pad = { l: 40, r: 12, t: 14, b: 28 };
  const plotW = Math.max(0, width - pad.l - pad.r);
  const plotH = height - pad.t - pad.b;

  const values = points.map((p) => p.value);
  if (target) values.push(target);
  const max = Math.max(...values, 1) * 1.15;

  // 2px surface gap between adjacent bars, per the mark spec.
  const slot = points.length ? plotW / points.length : 0;
  const barW = Math.max(4, Math.min(38, slot - 8));

  if (!points.length) {
    return (
      <div ref={ref} style={{ height }} className="grid place-items-center text-xs text-faint">
        No data yet.
      </div>
    );
  }

  const labelEvery = Math.max(1, Math.ceil(points.length / (plotW > 460 ? 8 : 5)));

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Bar chart">
          <g transform={`translate(${pad.l},${pad.t})`}>
            {ticks(0, max, 3).map((t, i) => (
              <g key={i}>
                <line x1={0} x2={plotW} y1={plotH - (t / max) * plotH} y2={plotH - (t / max) * plotH} stroke="var(--grid)" strokeWidth={1} />
                <text
                  x={-10}
                  y={plotH - (t / max) * plotH}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="numeric"
                  fontSize={10}
                  fill="var(--faint)"
                >
                  {fmt(t, decimals)}
                </text>
              </g>
            ))}

            {target !== undefined && (
              <line
                x1={0}
                x2={plotW}
                y1={plotH - (target / max) * plotH}
                y2={plotH - (target / max) * plotH}
                stroke="var(--muted)"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            )}

            {points.map((p, i) => {
              const h = Math.max(p.value > 0 ? 3 : 0, (p.value / max) * plotH);
              const cx = slot * i + slot / 2;
              return (
                <g
                  // The value is part of the key so a data change remounts the
                  // bar and replays its grow animation.
                  key={`${p.key}-${i}-${animate ? p.value : ""}`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  {/* Generous hit target, larger than the mark itself. */}
                  <rect x={slot * i} y={0} width={slot} height={plotH} fill="transparent" />
                  <rect
                    x={cx - barW / 2}
                    y={plotH - h}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={color}
                    opacity={hover === null || hover === i ? 1 : 0.45}
                    className={animate ? "animate-bar" : undefined}
                    style={{
                      transition: "opacity var(--dur-fast) ease",
                      // Scale from the baseline rather than the shape's centre.
                      transformBox: "fill-box",
                      transformOrigin: "bottom",
                      animationDelay: animate ? `${i * 45}ms` : undefined,
                    }}
                  />
                </g>
              );
            })}

            {points.map((p, i) =>
              i % labelEvery === 0 || i === points.length - 1 ? (
                <text
                  key={p.key + i}
                  x={slot * i + slot / 2}
                  y={plotH + 18}
                  textAnchor="middle"
                  fontSize={10}
                  fill="var(--faint)"
                >
                  {p.label}
                </text>
              ) : null,
            )}
          </g>
        </svg>
      )}

      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-line bg-surface-2/95 px-2.5 py-1.5 text-xs shadow-[var(--shadow-lg)] backdrop-blur"
          style={{ left: Math.min(Math.max(pad.l + slot * hover + slot / 2, 60), width - 60), top: 0 }}
        >
          <div className="mb-0.5 text-faint">{points[hover].label}</div>
          <div className="numeric font-semibold">
            {fmt(points[hover].value, decimals)}
            {unit}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sparkline                                                           */
/* ------------------------------------------------------------------ */

export function Sparkline({
  values,
  width = 96,
  height = 30,
  color = "var(--primary)",
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  if (values.length < 2) return <div style={{ width, height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const d = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (width - 4) + 2;
      const y = height - 3 - ((v - min) / span) * (height - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} aria-hidden className="overflow-visible">
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Activity grid                                                       */
/* ------------------------------------------------------------------ */

/**
 * Sequential single hue, light to dark — the magnitude rule.
 * Intensity is opacity over one brand hue rather than a rainbow.
 */
export function ActivityGrid({
  days,
  weeks = 12,
}: {
  /** ISO day -> intensity 0..1 */
  days: Record<string, number>;
  weeks?: number;
}) {
  const cells: { key: string; v: number; date: Date }[] = [];
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - (weeks * 7 - 1));

  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    cells.push({ key, v: days[key] ?? 0, date: d });
  }

  return (
    <div className="hide-scrollbar overflow-x-auto">
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{ minWidth: weeks * 15 }}>
        {cells.map((c) => (
          <div
            key={c.key}
            title={`${c.date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}${c.v ? " — trained" : ""}`}
            className="aspect-square w-3 rounded-[3px] border border-line/50"
            style={{
              background:
                c.v > 0
                  ? `color-mix(in oklab, var(--primary) ${28 + c.v * 72}%, var(--surface-2))`
                  : "var(--surface-2)",
            }}
          />
        ))}
      </div>
      <div className="mt-2.5 flex items-center gap-2 text-[10px] text-faint">
        <span>Less</span>
        {[0, 0.35, 0.7, 1].map((v) => (
          <span
            key={v}
            className="h-2.5 w-2.5 rounded-[3px] border border-line/50"
            style={{
              background:
                v > 0 ? `color-mix(in oklab, var(--primary) ${28 + v * 72}%, var(--surface-2))` : "var(--surface-2)",
            }}
          />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
