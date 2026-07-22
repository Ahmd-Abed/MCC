import { cn, RESULT_META, RISK_META, SEVERITY_META, STATUS_META, scoreColor } from "@/lib/util";
import { BadgeCheck, CircleAlert, Eye } from "lucide-react";
import type { ReactNode } from "react";

export function Card({
  children,
  className,
  accent,
}: {
  children: ReactNode;
  className?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(18,22,29,0.05)]",
        accent && "accent-top",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, cls: "bg-slate-100 text-slate-600 border-slate-200", dot: "bg-slate-400" };
  return (
    <Badge className={meta.cls}>
      <span className={cn("size-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const meta = SEVERITY_META[severity] ?? SEVERITY_META.INFO;
  return <Badge className={meta.cls}>{meta.label}</Badge>;
}

export function ResultBadge({ result }: { result: string }) {
  const meta = RESULT_META[result] ?? RESULT_META.INFO;
  return <Badge className={meta.cls}>{meta.label}</Badge>;
}

export function RiskBadge({ risk }: { risk: string | null }) {
  if (!risk) return <span className="text-slate-400">—</span>;
  const meta = RISK_META[risk] ?? RISK_META.MEDIUM;
  return <Badge className={cn(meta.cls, "whitespace-nowrap")}>{meta.label}</Badge>;
}

/** Compact AI-recommendation badge for table cells — never wraps. */
export function RecBadge({ rec }: { rec: string | null }) {
  if (!rec) return <span className="text-slate-400">—</span>;
  const meta =
    {
      APPROVE: { label: "Approve", cls: "bg-emerald-50 text-emerald-700 border-emerald-200", Icon: BadgeCheck },
      REQUEST_REVISION: { label: "Revision", cls: "bg-amber-50 text-amber-800 border-amber-200", Icon: CircleAlert },
      MANUAL_REVIEW: { label: "Manual review", cls: "bg-slate-100 text-slate-600 border-slate-200", Icon: Eye },
    }[rec] ?? { label: rec, cls: "bg-slate-100 text-slate-600 border-slate-200", Icon: Eye };
  return (
    <Badge className={cn(meta.cls, "whitespace-nowrap")}>
      <meta.Icon className="size-3" />
      {meta.label}
    </Badge>
  );
}

export function Stat({
  label,
  value,
  sub,
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-5", className)} accent>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </div>
          <div className="mt-1.5 text-3xl font-bold tracking-tight text-ink">{value}</div>
          {sub ? <div className="mt-1 text-xs text-slate-500">{sub}</div> : null}
        </div>
        {icon ? (
          <div className="rounded-lg bg-gold-soft p-2.5 text-gold-deep">{icon}</div>
        ) : null}
      </div>
    </Card>
  );
}

export function Gauge({
  value,
  label,
  size = 108,
  suffix = "%",
  dark = false,
}: {
  value: number | null;
  label: string;
  size?: number;
  suffix?: string;
  dark?: boolean;
}) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  const color = scoreColor(value);
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size} viewBox="0 0 110 110" role="img" aria-label={`${label}: ${value ?? "—"}${suffix}`}>
        <circle cx="55" cy="55" r={r} fill="none" stroke={dark ? "#2b3542" : "var(--gauge-track)"} strokeWidth="9" />
        <circle
          cx="55"
          cy="55"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
          transform="rotate(-90 55 55)"
          style={{ transition: "stroke-dasharray 900ms cubic-bezier(.16,1,.3,1)" }}
        />
        <text x="55" y="52" textAnchor="middle" fontSize="24" fontWeight="700" fill={dark ? "#ffffff" : "var(--gauge-ink)"}>
          {value == null ? "—" : v}
        </text>
        <text x="55" y="70" textAnchor="middle" fontSize="11" fill={dark ? "#94a3b8" : "var(--gauge-sub)"}>
          {value == null ? "" : suffix}
        </text>
      </svg>
      <div className={cn("text-[11px] font-semibold uppercase tracking-wider", dark ? "text-slate-400" : "text-slate-500")}>{label}</div>
    </div>
  );
}

export function ProgressBar({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70", className)}>
      <div
        className="h-full rounded-full bg-gold transition-[width] duration-500 ease-out"
        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
      />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  sub,
  action,
}: {
  icon?: ReactNode;
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-white/60 px-8 py-14 text-center">
      {icon ? <div className="text-gold-deep/70">{icon}</div> : null}
      <div className="text-sm font-semibold text-slate-700">{title}</div>
      {sub ? <div className="max-w-sm text-xs text-slate-500">{sub}</div> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block size-4 animate-spin rounded-full border-2 border-gold border-t-transparent align-middle",
        className
      )}
    />
  );
}

export function KV({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k}</dt>
      <dd className="mt-0.5 text-sm font-medium text-ink">{v}</dd>
    </div>
  );
}
