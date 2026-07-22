/**
 * Sheet Analytics — 100% computed from the ingested drawing (no invented data).
 * Level colours follow the MCC GS-28 convention (domain-mandated) and every
 * row carries its label + count, never colour alone. The layout is fluid:
 * sections stack in narrow columns and pair up when there is room; empty
 * sections are hidden entirely.
 */
import { Card } from "./ui";
import { CompositionBar, HBarBreakdown, type BarRow } from "./charts";
import { LEVEL_META } from "@/lib/util";
import { ScanSearch } from "lucide-react";

export type SheetStats = {
  cameras: number;
  rooms: number;
  zones: number;
  byLevel: Record<string, number>;
  resolutions: Record<string, number>;
  mounts: Record<string, number>;
  heights: Record<string, number>;
};

const LEVEL_ORDER = [
  "IDENTIFICATION",
  "RECOGNITION",
  "DETECTION",
  "CLIENT",
  "UNASSIGNED",
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line/70 bg-parchment/50 p-4">
      <div className="mb-3 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
        {title}
      </div>
      {children}
    </div>
  );
}

export function SheetAnalytics({
  stats,
  masksPct,
  floorLabel,
}: {
  stats: SheetStats | null;
  masksPct: Record<string, { pct: number }>;
  floorLabel: string | null;
}) {
  if (!stats || !stats.cameras) return null;

  const deviceMix = LEVEL_ORDER.filter((l) => stats.byLevel[l]).map((l) => ({
    label: LEVEL_META[l]?.label ?? l,
    value: stats.byLevel[l],
    color: LEVEL_META[l]?.color ?? "#64748b",
  }));
  const coverageRows = LEVEL_ORDER.filter((l) => masksPct[l]).map((l) => ({
    label: LEVEL_META[l]?.label ?? l,
    value: masksPct[l].pct,
    color: LEVEL_META[l]?.color ?? "#64748b",
  }));
  const resolutionRows: BarRow[] = Object.entries(stats.resolutions)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({
      label,
      value,
      color: i === 0 ? "#8b0d20" : "#e63b52",
    }));
  const installRows: BarRow[] = [
    ...Object.entries(stats.mounts).map(([label, value]) => ({
      label: `${label}-mounted`,
      value,
      color: label === "Ceiling" ? "#475569" : "#94a3b8",
    })),
    ...Object.entries(stats.heights)
      .sort()
      .map(([label, value]) => ({
        label: `Height ${label}`,
        value,
        color: "#c8122e",
      })),
  ];

  return (
    <Card accent className="@container p-5">
      <div className="mb-4">
        <div className="flex items-center gap-2 text-sm font-bold text-ink">
          <ScanSearch className="size-4 shrink-0 text-gold-deep" /> Sheet
          Analytics — {floorLabel}
        </div>
        <div className="mt-1 text-[11px] text-slate-400">
          Extracted from the drawing ·{" "}
          <span className="tnum">{stats.cameras}</span> cameras ·{" "}
          <span className="tnum">{stats.rooms}</span> rooms ·{" "}
          <span className="tnum">{stats.zones}</span> zones
        </div>
      </div>

      {/* container query: pair sections up only when the card itself is wide */}
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2">
        <Section title="Device mix by coverage level">
          <CompositionBar segments={deviceMix} />
        </Section>

        {coverageRows.length > 0 && (
          <Section title="Coverage share of sheet area">
            <HBarBreakdown rows={coverageRows} unit="%" />
          </Section>
        )}

        {resolutionRows.length > 0 && (
          <Section title="Resolution profile">
            <HBarBreakdown rows={resolutionRows} />
          </Section>
        )}

        {installRows.length > 0 && (
          <Section title="Installation profile">
            <HBarBreakdown rows={installRows} />
          </Section>
        )}
      </div>
    </Card>
  );
}
