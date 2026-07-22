import { clsx, type ClassValue } from "clsx";

export const cn = (...args: ClassValue[]) => clsx(...args);

/** Safe JSON parse with fallback. */
export function j<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

export const fmtDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export const fmtDateTime = (d: Date | string) =>
  new Date(d).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function timeAgo(d: Date | string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(d);
}

export function fmtDuration(seconds: number | null | undefined) {
  if (!seconds && seconds !== 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}m ${s.toString().padStart(2, "0")}s` : `${s}s`;
}

export const STATUS_META: Record<
  string,
  { label: string; cls: string; dot: string }
> = {
  UNDER_ANALYSIS: {
    label: "AI Analysis in Progress",
    cls: "bg-violet-50 text-violet-700 border-violet-200",
    dot: "bg-violet-500",
  },
  READY_FOR_REVIEW: {
    label: "Ready for Review",
    cls: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-500",
  },
  APPROVED: {
    label: "Approved",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  REVISION_REQUESTED: {
    label: "Revision Required",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  SUPERSEDED: {
    label: "Superseded",
    cls: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
  },
};

export const SEVERITY_META: Record<
  string,
  { label: string; cls: string; bar: string }
> = {
  CRITICAL: { label: "Critical", cls: "bg-red-50 text-red-700 border-red-200", bar: "#dc2626" },
  HIGH: { label: "High", cls: "bg-orange-50 text-orange-700 border-orange-200", bar: "#ea580c" },
  MEDIUM: { label: "Medium", cls: "bg-amber-50 text-amber-800 border-amber-200", bar: "#d97706" },
  LOW: { label: "Low", cls: "bg-blue-50 text-blue-700 border-blue-200", bar: "#2563eb" },
  INFO: { label: "Info", cls: "bg-slate-100 text-slate-600 border-slate-200", bar: "#64748b" },
};

export const RESULT_META: Record<string, { label: string; cls: string }> = {
  PASS: { label: "Passed", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  FAIL: { label: "Failed", cls: "bg-red-50 text-red-700 border-red-200" },
  WARNING: { label: "Warning", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  NA: { label: "N/A", cls: "bg-slate-100 text-slate-500 border-slate-200" },
  INSUFFICIENT_EVIDENCE: { label: "Insufficient evidence", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  INFO: { label: "Info", cls: "bg-blue-50 text-blue-700 border-blue-200" },
};

export const RISK_META: Record<string, { label: string; cls: string }> = {
  LOW: { label: "Low Risk", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  MEDIUM: { label: "Medium Risk", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  HIGH: { label: "High Risk", cls: "bg-red-50 text-red-700 border-red-200" },
};

export const REC_META: Record<string, { label: string; cls: string }> = {
  APPROVE: { label: "Recommended for Approval", cls: "bg-emerald-600 text-white" },
  REQUEST_REVISION: { label: "Revision Required", cls: "bg-amber-500 text-white" },
  MANUAL_REVIEW: { label: "Manual Review Required", cls: "bg-slate-600 text-white" },
};

export const LEVEL_META: Record<string, { label: string; color: string }> = {
  IDENTIFICATION: { label: "Identification", color: "#e11d48" },
  RECOGNITION: { label: "Recognition", color: "#16a34a" },
  DETECTION: { label: "Detection", color: "#2563eb" },
  CLIENT: { label: "Client Requirement", color: "#ca8a04" },
  UNASSIGNED: { label: "Untyped", color: "#475569" },
};

export function scoreColor(v: number | null | undefined) {
  if (v == null) return "#64748b";
  if (v >= 90) return "#059669";
  if (v >= 75) return "#d97706";
  return "#dc2626";
}
