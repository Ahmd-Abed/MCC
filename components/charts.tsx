/**
 * Hand-rolled dashboard marks following the dataviz method:
 * status-semantic rows are horizontal labeled bars (label + value always in
 * ink text tokens — identity is never color-alone), thin marks with 4px
 * rounded data-ends, recessive structure, no dual axes, no donuts for status.
 */
import { cn } from "@/lib/util";

export type BarRow = { label: string; value: number; color: string };

export function HBarBreakdown({
  rows,
  className,
  unit = "",
}: {
  rows: BarRow[];
  className?: string;
  unit?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={cn("space-y-3", className)}>
      {rows.map((r) => (
        <div key={r.label} title={`${r.label}: ${r.value}${unit}`}>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span
                className="size-2 rounded-[3px]"
                style={{ background: r.color }}
              />
              {r.label}
            </span>
            <span className="text-xs font-bold tabular-nums text-ink">
              {r.value}
              {unit}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full transition-[width] duration-700 ease-out"
              style={{
                width: `${Math.max(r.value === 0 ? 0 : 4, (r.value / max) * 100)}%`,
                background: r.color,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Single stacked composition bar with 2px surface gaps + labeled legend rows. */
export function CompositionBar({
  segments,
  className,
}: {
  segments: BarRow[];
  className?: string;
}) {
  const total = Math.max(
    1,
    segments.reduce((a, s) => a + s.value, 0),
  );
  const visible = segments.filter((s) => s.value > 0);
  return (
    <div className={className}>
      <div className="flex h-3.5 w-full gap-[2px] overflow-hidden rounded-full">
        {visible.map((s) => (
          <div
            key={s.label}
            title={`${s.label}: ${s.value}`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{
              width: `${(s.value / total) * 100}%`,
              background: s.color,
              minWidth: 6,
            }}
          />
        ))}
      </div>
      <div className="mt-3 space-y-1.5">
        {segments.map((s) => (
          <div
            key={s.label}
            className="flex items-baseline justify-between gap-3"
          >
            <span className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-medium text-slate-600">
              <span
                className="size-2 shrink-0 rounded-[3px]"
                style={{ background: s.color }}
              />
              {s.label}
            </span>
            <span className="shrink-0 text-[11px] font-bold tabular-nums text-ink">
              {s.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Small column chart (e.g. cameras per floor) with direct value labels. */
export function ColumnChart({
  items,
  color = "#c8122e",
  height = 96,
  className,
}: {
  items: { label: string; value: number; color?: string }[];
  color?: string;
  height?: number;
  className?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className={className}>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {items.map((i) => (
          <div
            key={i.label}
            className="flex min-w-0 flex-1 flex-col items-center gap-1"
            title={`${i.label}: ${i.value}`}
          >
            <span className="text-[9px] font-bold tabular-nums text-slate-500">
              {i.value}
            </span>
            <div
              className="w-full rounded-t-[4px] transition-[height] duration-700"
              style={{
                height: Math.max(3, (i.value / max) * (height - 26)),
                background: i.color ?? color,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 border-t border-line pt-1">
        {items.map((i) => (
          <div
            key={i.label}
            className="min-w-0 flex-1 truncate text-center text-[8.5px] font-semibold uppercase text-slate-400"
          >
            {i.label}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Compact single-figure trend strip for the AI-performance card. */
export function MetricRow({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/70 py-2 last:border-0">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <span className="text-right">
        <span className="text-sm font-bold tabular-nums text-ink">{value}</span>
        {sub ? (
          <span className="ml-1.5 text-[10px] text-slate-400">{sub}</span>
        ) : null}
      </span>
    </div>
  );
}
