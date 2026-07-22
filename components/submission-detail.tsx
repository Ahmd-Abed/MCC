"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Camera,
  CircleAlert,
  Clock,
  Crosshair,
  Download,
  FileCheck2,
  FileText,
  History,
  Layers,
  Loader2,
  MapPinned,
  RefreshCcw,
  X,
} from "lucide-react";
import type { SubmissionView } from "@/lib/serialize";
import { resubmitAction } from "@/app/actions";
import { DrawingViewer, type ViewerElement } from "./viewer";
import { Card, Gauge, KV, ResultBadge, RiskBadge, SeverityBadge, StatusBadge } from "./ui";
import { SheetAnalytics, type SheetStats } from "./sheet-analytics";
import { FovReviewPanel, InstallationReviewPanel, RequiredAreaReviewPanel, ResolutionReviewPanel, RoomReviewPanel } from "./room-review-panel";
import { CHECK_GROUP_LABEL } from "@/lib/domain/checks";
import { cn, fmtDateTime, LEVEL_META, REC_META } from "@/lib/util";

const TABS = ["Overview", "Drawing & Analysis", "Findings", "Reports", "Timeline"] as const;

export function SubmissionDetail({ view }: { view: SubmissionView }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [focus, setFocus] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [selectedEl, setSelectedEl] = useState<ViewerElement | null>(null);
  const [showElements, setShowElements] = useState(true);
  const [levelsOn, setLevelsOn] = useState<Record<string, boolean>>({});
  const [coverageOn, setCoverageOn] = useState(true);
  const [resubmitOpen, setResubmitOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  const realFindings = view.findings.filter((f) => f.severity !== "INFO");
  const reviewElementIds = useMemo(
    () => [...new Set([
      ...(view.roomReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
      ...(view.installationReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
      ...(view.resolutionReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
      ...(view.fovReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
    ])],
    [view.roomReview, view.installationReview, view.resolutionReview, view.fovReview]
  );
  const resolutionFailureElementIds = useMemo(
    () => view.resolutionReview?.cameras.flatMap((camera) =>
      camera.status === "BELOW_MINIMUM" && camera.elementId ? [camera.elementId] : []
    ) ?? [],
    [view.resolutionReview]
  );

  const locate = (f: SubmissionView["findings"][number]) => {
    if (f.x == null) return;
    setTab("Drawing & Analysis");
    setSelectedEl(null);
    setActiveFindingId(f.id);
    setFocus({ x: f.x!, y: f.y!, w: f.w!, h: f.h! });
    setFocusKey((k) => k + 1);
  };

  const selectElement = (el: ViewerElement) => {
    setActiveFindingId(null);
    setSelectedEl(el);
    setFocus({ x: el.x - 0.05, y: el.y - 0.05, w: el.w + 0.1, h: el.h + 0.1 });
    setFocusKey((k) => k + 1);
  };

  const locateCamera = (elementId: string) => {
    const element = view.elements.find((item) => item.id === elementId);
    if (!element) return;
    setTab("Drawing & Analysis");
    selectElement(element);
  };

  return (
    <div className="animate-fade-up space-y-5">
      <StatusBanner
        view={view}
        onResubmit={() => setResubmitOpen(true)}
        onCompare={view.parentCompare ? () => setCompareOpen(true) : undefined}
      />

      {/* tab bar */}
      <div className="flex gap-1 border-b border-line">
        {TABS.map((t) => {
          const count = t === "Findings" ? realFindings.length : 0;
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "relative px-4 py-2.5 text-sm font-semibold transition",
                tab === t ? "text-ink" : "text-slate-400 hover:text-slate-600"
              )}
            >
              {t}
              {count > 0 && (
                <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {count}
                </span>
              )}
              {tab === t && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-gold" />}
            </button>
          );
        })}
      </div>

      {tab === "Overview" && <OverviewTab view={view} onLocate={locate} />}

      {tab === "Drawing & Analysis" && view.page && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_360px]">
          <div className="space-y-3">
            {/* layer toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <ToolToggle active={showElements} onClick={() => setShowElements((v) => !v)} icon={<Camera className="size-3.5" />} label="Detected elements" />
              <ToolToggle active={coverageOn} onClick={() => setCoverageOn((v) => !v)} icon={<Layers className="size-3.5" />} label="Coverage zones" />
              {Object.keys(view.page.masks).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setLevelsOn((cur) => ({ ...cur, [lvl]: cur[lvl] === false ? true : false }))}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                    levelsOn[lvl] === false
                      ? "border-line bg-white text-slate-400"
                      : "border-transparent text-white shadow-sm"
                  )}
                  style={levelsOn[lvl] === false ? {} : { background: LEVEL_META[lvl]?.color }}
                >
                  {LEVEL_META[lvl]?.label ?? lvl}
                </button>
              ))}
            </div>
            <DrawingViewer
              page={view.page}
              elements={view.elements}
              findings={view.findings}
              showElements={showElements}
              coverageOpacity={coverageOn ? 1 : 0}
              levelsOn={levelsOn}
              focus={focus}
              focusKey={focusKey}
              activeFindingId={activeFindingId}
              onFindingClick={(f) => {
                setSelectedEl(null);
                setActiveFindingId(f.id);
              }}
              selectedElementId={selectedEl?.id ?? null}
              warningElementIds={reviewElementIds}
              errorElementIds={resolutionFailureElementIds}
              onSelectElement={(el) => {
                setSelectedEl(el);
                if (el) setActiveFindingId(null);
              }}
              className="h-[640px]"
            />
          </div>
          <ElementPanel view={view} selectedId={selectedEl?.id ?? null} onSelect={selectElement} />
        </div>
      )}
      {tab === "Drawing & Analysis" && !view.page && (
        <Card className="p-10 text-center text-sm text-slate-500">Drawing assets are not stored for this archived record.</Card>
      )}

      {tab === "Findings" && <FindingsTab view={view} onLocate={locate} onCameraLocate={locateCamera} />}

      {tab === "Reports" && <ReportsTab view={view} />}

      {tab === "Timeline" && <TimelineTab view={view} />}

      {resubmitOpen && (
        <ResubmitModal view={view} onClose={() => setResubmitOpen(false)} />
      )}
      {compareOpen && view.parentCompare && (
        <CompareModal view={view} onClose={() => setCompareOpen(false)} />
      )}
    </div>
  );
}

/* ── revision compare ───────────────────────────────────────────────── */

function CompareModal({ view, onClose }: { view: SubmissionView; onClose: () => void }) {
  const prev = view.parentCompare!;
  const resolved = prev.findings.filter((f) => f.severity !== "INFO").length;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-canvas/85 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="hud w-full max-w-7xl animate-pop overflow-hidden !rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-700/50 px-6 py-4">
          <div>
            <div className="text-sm font-bold text-white">Revision Comparison</div>
            <div className="mt-0.5 text-xs text-slate-400">
              <span className="font-mono text-amber-400">{prev.ref}</span> ({prev.complianceScore ?? "—"}%)
              <span className="mx-2">→</span>
              <span className="font-mono text-emerald-400">{view.ref}</span> ({view.complianceScore ?? "—"}%)
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="rounded-full border border-emerald-500/50 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-300">
              {resolved} findings resolved · +{Math.max(0, (view.complianceScore ?? 0) - (prev.complianceScore ?? 0))} pts compliance
            </span>
            <button onClick={onClose} className="text-slate-400 transition hover:text-white" aria-label="Close">
              <X className="size-5" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-amber-300">
              <CircleAlert className="size-3.5" /> BEFORE — {prev.page?.floorLabel} · {prev.findings.filter((f) => f.severity !== "INFO").length} findings
            </div>
            {prev.page && (
              <DrawingViewer
                page={prev.page}
                findings={prev.findings.map((f) => ({ ...f, title: "" }))}
                showElements={false}
                coverageOpacity={0.85}
                className="h-[56vh]"
                minimap={false}
                allowFullscreen={false}
                legend={false}
              />
            )}
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-emerald-300">
              <BadgeCheck className="size-3.5" /> AFTER — {view.page?.floorLabel} · revised layout, no findings
            </div>
            {view.page && (
              <DrawingViewer
                page={view.page}
                findings={[]}
                showElements={false}
                coverageOpacity={0.85}
                className="h-[56vh]"
                minimap={false}
                allowFullscreen={false}
                legend={false}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── banner ─────────────────────────────────────────────────────────── */

function StatusBanner({
  view,
  onResubmit,
  onCompare,
}: {
  view: SubmissionView;
  onResubmit: () => void;
  onCompare?: () => void;
}) {
  const base = "flex items-center justify-between gap-4 rounded-xl border px-5 py-4";
  const header = (
    <div className="flex items-center gap-3">
      <div>
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-sm font-bold text-gold-deep">{view.ref}</span>
          <StatusBadge status={view.status} />
          {view.version > 1 && (
            <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-bold text-gold">REVISION V{view.version}</span>
          )}
        </div>
        <div className="mt-1 text-lg font-bold tracking-tight text-ink">{view.projectName}</div>
        <div className="text-xs text-slate-500">
          {view.floor ?? "—"} · {view.categoryLabel} · Group {view.group} ({view.retentionDays}-day retention) · {view.emirate}
        </div>
      </div>
    </div>
  );

  if (view.status === "APPROVED")
    return (
      <div className={cn(base, "border-emerald-200 bg-emerald-50/70")}>
        {header}
        <div className="flex shrink-0 items-center gap-2">
          {onCompare && (
            <button
              onClick={onCompare}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-gold"
            >
              <History className="size-4" /> Compare Revisions
            </button>
          )}
          <a
            href={`/api/reports/${view.id}/certificate`}
            target="_blank"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <BadgeCheck className="size-4" /> Approval Certificate
          </a>
          <a
            href={`/api/reports/${view.id}/compliance`}
            target="_blank"
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
          >
            <Download className="size-4" /> Compliance Report
          </a>
        </div>
      </div>
    );

  if (view.status === "REVISION_REQUESTED")
    return (
      <div className={cn(base, "border-amber-300 bg-amber-50/80")}>
        <div className="min-w-0">
          {header}
          {view.decisionComment && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-white/70 px-3.5 py-2.5 text-[13px] text-amber-900">
              <span className="font-semibold">Engineer comment — {view.decidedBy}:</span> {view.decisionComment}
            </div>
          )}
        </div>
        <button
          onClick={onResubmit}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-600"
        >
          <RefreshCcw className="size-4" /> Submit Revised Design
        </button>
      </div>
    );

  if (view.status === "SUPERSEDED")
    return (
      <div className={cn(base, "border-line bg-slate-50")}>
        {header}
        {view.child && (
          <Link
            href={`/applicant/submissions/${view.child.id}`}
            className="shrink-0 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-gold"
          >
            View revision {view.child.ref} →
          </Link>
        )}
      </div>
    );

  return (
    <div className={cn(base, "border-blue-200 bg-blue-50/60")}>
      {header}
      <div className="flex shrink-0 items-center gap-3">
        {onCompare && (
          <button
            onClick={onCompare}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-gold"
          >
            <History className="size-4" /> Compare Revisions
          </button>
        )}
        <div className="text-right text-xs text-slate-500">
          AI analysis complete.
          <br />
          Awaiting MCC engineer validation.
        </div>
      </div>
    </div>
  );
}

/* ── overview ───────────────────────────────────────────────────────── */

function OverviewTab({
  view,
  onLocate,
}: {
  view: SubmissionView;
  onLocate: (f: SubmissionView["findings"][number]) => void;
}) {
  const rec = view.recommendation ? REC_META[view.recommendation] : null;
  const realFindings = view.findings.filter((f) => f.severity !== "INFO");
  return (
    <div className="space-y-4">
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Card accent className="p-6 xl:col-span-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">AI Analysis Summary</div>
        {rec && (
          <div className={cn("mt-3 inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-bold text-white", rec.cls)}>
            {view.recommendation === "APPROVE" ? <BadgeCheck className="size-4.5" /> : <CircleAlert className="size-4.5" />}
            {rec.label}
          </div>
        )}
        <p className="mt-4 text-sm leading-6 text-slate-700">{view.summary ?? "Analysis pending."}</p>
        {view.infoNotes.length > 0 && (
          <ul className="mt-4 space-y-2">
            {view.infoNotes.map((n) => (
              <li key={n} className="flex items-start gap-2 text-[13px] leading-5 text-slate-600">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold" /> {n}
              </li>
            ))}
          </ul>
        )}
        {realFindings.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Findings requiring attention
            </div>
            <div className="space-y-2">
              {realFindings.map((f) => (
                <button
                  key={f.id}
                  onClick={() => onLocate(f)}
                  className="flex w-full items-center gap-3 rounded-lg border border-line bg-parchment/50 px-3.5 py-2.5 text-left transition hover:border-gold"
                >
                  <SeverityBadge severity={f.severity} />
                  <span className="flex-1 truncate text-[13px] font-medium text-ink">{f.title}</span>
                  <Crosshair className="size-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="space-y-4">
        <Card className="flex items-center justify-around p-6">
          <Gauge value={view.complianceScore} label="Compliance" />
          <Gauge value={view.coverageScore} label="Coverage" />
        </Card>
        <Card className="grid grid-cols-2 gap-4 p-6">
          <KV k="Risk level" v={<RiskBadge risk={view.riskLevel} />} />
          <KV k="Processing time" v={view.processingSeconds ? `${Math.floor(view.processingSeconds / 60)}m ${view.processingSeconds % 60}s` : "—"} />
          <KV k="Submitted" v={fmtDateTime(view.submittedAt)} />
          <KV k="Applicant" v={view.applicantName} />
          {view.decidedAt && <KV k="Decision" v={`${fmtDateTime(view.decidedAt)} · ${view.decidedBy}`} />}
          {view.parent && (
            <KV
              k="Revises"
              v={
                <Link className="text-gold-deep underline-offset-2 hover:underline" href={`/applicant/submissions/${view.parent.id}`}>
                  {view.parent.ref}
                </Link>
              }
            />
          )}
        </Card>
      </div>
    </div>

    <SheetAnalytics
      stats={view.pageStats as unknown as SheetStats | null}
      masksPct={view.masksPct}
      floorLabel={view.floor}
    />
    </div>
  );
}

/* ── drawing side panel ─────────────────────────────────────────────── */

function ElementPanel({
  view,
  selectedId,
  onSelect,
}: {
  view: SubmissionView;
  selectedId: string | null;
  onSelect: (el: ViewerElement) => void;
}) {
  const [panelTab, setPanelTab] = useState<"cameras" | "areas">("cameras");
  const [reviewFilter, setReviewFilter] = useState<"all" | "room" | "installation" | "resolution" | "fov">("all");
  const cameras = useMemo(() => view.elements.filter((e) => e.kind === "CAMERA"), [view.elements]);
  const areas = useMemo(() => view.elements.filter((e) => e.kind !== "CAMERA"), [view.elements]);
  const roomReviewByElementId = useMemo(
    () => new Map(view.roomReview?.cameras.flatMap((camera) => camera.elementId ? [[camera.elementId, camera] as const] : []) ?? []),
    [view.roomReview]
  );
  const installationReviewByElementId = useMemo(
    () => new Map(view.installationReview?.cameras.flatMap((camera) => camera.elementId ? [[camera.elementId, camera] as const] : []) ?? []),
    [view.installationReview]
  );
  const resolutionReviewByElementId = useMemo(
    () => new Map(view.resolutionReview?.cameras.flatMap((camera) => camera.elementId ? [[camera.elementId, camera] as const] : []) ?? []),
    [view.resolutionReview]
  );
  const fovReviewByElementId = useMemo(
    () => new Map(view.fovReview?.cameras.flatMap((camera) => camera.elementId ? [[camera.elementId, camera] as const] : []) ?? []),
    [view.fovReview]
  );
  const visibleCameras = cameras.filter((camera) =>
    reviewFilter === "all" ||
    (reviewFilter === "room" && roomReviewByElementId.has(camera.id)) ||
    (reviewFilter === "installation" && installationReviewByElementId.has(camera.id)) ||
    (reviewFilter === "resolution" && resolutionReviewByElementId.has(camera.id)) ||
    (reviewFilter === "fov" && fovReviewByElementId.has(camera.id))
  );

  // keep the list in sync when a marker is clicked on the canvas
  useEffect(() => {
    if (!selectedId) return;
    const el = view.elements.find((e) => e.id === selectedId);
    if (el) setPanelTab(el.kind === "CAMERA" ? "cameras" : "areas");
    requestAnimationFrame(() => {
      document.getElementById(`el-row-${selectedId}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }, [selectedId, view.elements]);

  return (
    <Card className="flex h-[640px] flex-col overflow-hidden xl:mt-[42px]">
      <div className="flex border-b border-line">
        {(["cameras", "areas"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setPanelTab(t)}
            className={cn(
              "flex-1 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition",
              panelTab === t ? "bg-gold-soft text-gold-deep" : "text-slate-400 hover:text-slate-600"
            )}
          >
            {t === "cameras" ? `Cameras (${cameras.length})` : `Areas (${areas.length})`}
          </button>
        ))}
      </div>
      {panelTab === "cameras" && (roomReviewByElementId.size > 0 || installationReviewByElementId.size > 0 || resolutionReviewByElementId.size > 0 || fovReviewByElementId.size > 0) && (
        <div className="grid grid-cols-2 gap-1 border-b border-line bg-amber-50/60 p-1.5">
          {roomReviewByElementId.size > 0 && (
            <button
              type="button"
              onClick={() => setReviewFilter((current) => current === "room" ? "all" : "room")}
              className={cn("flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[9px] font-bold uppercase", reviewFilter === "room" ? "bg-amber-200 text-amber-900" : "text-amber-700 hover:bg-amber-100")}
            >
              <CircleAlert className="size-3" /> Room review ({roomReviewByElementId.size})
            </button>
          )}
          {installationReviewByElementId.size > 0 && (
            <button
              type="button"
              onClick={() => setReviewFilter((current) => current === "installation" ? "all" : "installation")}
              className={cn("flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[9px] font-bold uppercase", reviewFilter === "installation" ? "bg-amber-200 text-amber-900" : "text-amber-700 hover:bg-amber-100")}
            >
              <CircleAlert className="size-3" /> Detail review ({installationReviewByElementId.size})
            </button>
          )}
          {resolutionReviewByElementId.size > 0 && (
            <button
              type="button"
              onClick={() => setReviewFilter((current) => current === "resolution" ? "all" : "resolution")}
              className={cn("flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[9px] font-bold uppercase", reviewFilter === "resolution" ? "bg-red-200 text-red-900" : "text-red-700 hover:bg-red-100")}
            >
              <CircleAlert className="size-3" /> Resolution ({resolutionReviewByElementId.size})
            </button>
          )}
          {fovReviewByElementId.size > 0 && (
            <button
              type="button"
              onClick={() => setReviewFilter((current) => current === "fov" ? "all" : "fov")}
              className={cn("flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[9px] font-bold uppercase", reviewFilter === "fov" ? "bg-amber-200 text-amber-900" : "text-amber-700 hover:bg-amber-100")}
            >
              <CircleAlert className="size-3" /> FOV colour ({fovReviewByElementId.size})
            </button>
          )}
        </div>
      )}
      <div className="flex-1 overflow-y-auto">
        {panelTab === "cameras"
          ? visibleCameras.map((c) => {
              const lvl = ((c.meta?.level as string) ?? "UNASSIGNED").toUpperCase();
              const active = c.id === selectedId;
              const roomReview = roomReviewByElementId.get(c.id);
              const installationReview = installationReviewByElementId.get(c.id);
              const resolutionReview = resolutionReviewByElementId.get(c.id);
              const fovReview = fovReviewByElementId.get(c.id);
              const requiresReview = Boolean(roomReview || installationReview || resolutionReview || fovReview);
              return (
                <button
                  key={c.id}
                  id={`el-row-${c.id}`}
                  onClick={() => onSelect(c as ViewerElement)}
                  className={cn(
                    "flex w-full items-center gap-3 border-b border-line/60 px-4 py-2.5 text-left transition",
                    active ? "border-l-2 border-l-gold bg-gold-soft/70" : resolutionReview?.status === "BELOW_MINIMUM" ? "bg-red-50/60 hover:bg-red-100/80" : requiresReview ? "bg-amber-50/50 hover:bg-amber-100/70" : "hover:bg-gold-soft/40"
                  )}
                >
                  {requiresReview ? (
                    <CircleAlert className={cn("size-4 shrink-0", resolutionReview?.status === "BELOW_MINIMUM" ? "text-red-600" : "text-amber-600", active && "animate-halo")} />
                  ) : (
                    <span className={cn("size-2.5 shrink-0 rounded-full", active && "animate-halo")} style={{ background: LEVEL_META[lvl]?.color }} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[11px] font-bold text-ink">{c.label}</span>
                    <span className={cn("block truncate text-[10px]", resolutionReview?.status === "BELOW_MINIMUM" ? "font-medium text-red-700" : requiresReview ? "font-medium text-amber-700" : "text-slate-500")}>
                      {resolutionReview?.status === "BELOW_MINIMUM"
                        ? `Resolution: ${resolutionReview.resolution} · Below 1920×1080`
                        : resolutionReview
                          ? `Resolution: ${resolutionReview.resolution ?? "Missing"} · Manual review required`
                          : fovReview
                            ? `FOV colour: ${fovReview.coverageType} · Manual review required`
                          : roomReview && installationReview
                            ? "Room and installation details · Manual review required"
                            : roomReview
                              ? `Room: ${roomReview.roomName ?? "Unassigned"} · Manual review required`
                              : installationReview
                                ? "Installation details · Manual review required"
                                : `${(c.meta?.res as string) ?? "—"}${c.meta?.heightM ? ` · ${c.meta.heightM} m` : ""}${c.meta?.mount ? ` · ${c.meta.mount}` : ""}`}
                    </span>
                  </span>
                  <Crosshair className={cn("size-3.5 shrink-0", active ? "text-gold-deep" : "text-slate-300")} />
                </button>
              );
            })
          : areas.map((a) => {
              const active = a.id === selectedId;
              return (
                <button
                  key={a.id}
                  id={`el-row-${a.id}`}
                  onClick={() => onSelect(a as ViewerElement)}
                  className={cn(
                    "flex w-full items-center gap-3 border-b border-line/60 px-4 py-2.5 text-left transition",
                    active ? "border-l-2 border-l-gold bg-gold-soft/70" : "hover:bg-gold-soft/40"
                  )}
                >
                  <MapPinned className={cn("size-3.5 shrink-0", active ? "text-gold-deep" : "text-slate-400")} />
                  <span className="flex-1 truncate text-xs font-medium text-slate-700">{a.label}</span>
                  {a.code && <span className="font-mono text-[10px] text-slate-400">{a.code}</span>}
                </button>
              );
            })}
      </div>
      <div className="border-t border-line bg-parchment/60 px-4 py-2 text-center text-[10px] text-slate-400">
        Click any row or marker to highlight it on the drawing · Esc to clear
      </div>
    </Card>
  );
}

/* ── findings tab ───────────────────────────────────────────────────── */

function FindingsTab({
  view,
  onLocate,
  onCameraLocate,
}: {
  view: SubmissionView;
  onLocate: (f: SubmissionView["findings"][number]) => void;
  onCameraLocate: (elementId: string) => void;
}) {
  const grouped = view.checks.reduce<Record<string, SubmissionView["checks"]>>((acc, c) => {
    (acc[c.grp] ??= []).push(c);
    return acc;
  }, {});

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="space-y-3">
        {view.findings.length === 0 ? (
          <Card className="flex flex-col items-center gap-2 p-10 text-center">
            <BadgeCheck className="size-8 text-emerald-600" />
            <div className="text-sm font-bold text-ink">No findings — all applicable checks passed</div>
            <div className="max-w-sm text-xs text-slate-500">
              The design satisfies the MCC coverage, placement and technical requirements applicable to this sheet.
            </div>
          </Card>
        ) : (
          view.findings.map((f, i) => (
            <Card key={f.id} className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-6 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-gold">{i + 1}</span>
                  <SeverityBadge severity={f.severity} />
                  <span className="font-mono text-[11px] font-bold text-slate-400">{f.code}</span>
                </div>
                {f.x != null && (
                  <button
                    onClick={() => onLocate(f)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-gold hover:text-gold-deep"
                  >
                    <Crosshair className="size-3.5" /> Locate on drawing
                  </button>
                )}
              </div>
              <div className="mt-2.5 text-sm font-bold text-ink">{f.title}</div>
              <div className="mt-0.5 text-[11px] font-semibold text-gold-deep">{f.clause}</div>
              <dl className="mt-3 space-y-2.5 text-[13px] leading-5 text-slate-600">
                <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Description</dt><dd>{f.description}</dd></div>
                <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Impact</dt><dd>{f.impact}</dd></div>
                <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recommended action</dt><dd className="font-medium text-slate-700">{f.recommendation}</dd></div>
              </dl>
              {f.code === "MCC-GEN-26" && view.roomReview && (
                <RoomReviewPanel review={view.roomReview} onCameraClick={onCameraLocate} className="mt-4" />
              )}
              {f.code === "MCC-GEN-27" && view.installationReview && (
                <InstallationReviewPanel review={view.installationReview} onCameraClick={onCameraLocate} className="mt-4" />
              )}
              {f.code === "MCC-TECH-03" && view.resolutionReview && (
                <ResolutionReviewPanel review={view.resolutionReview} onCameraClick={onCameraLocate} className="mt-4" />
              )}
              {f.code === "MCC-GEN-28" && view.fovReview && (
                <FovReviewPanel review={view.fovReview} onCameraClick={onCameraLocate} className="mt-4" />
              )}
              {f.code === "MCC-AREA-HC-01" && view.requiredAreaReview && (
                <RequiredAreaReviewPanel review={view.requiredAreaReview} onRoomClick={onCameraLocate} className="mt-4" />
              )}
            </Card>
          ))
        )}
      </div>

      <Card className="h-fit overflow-hidden">
        <div className="border-b border-line bg-parchment/70 px-5 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">
          Compliance checklist — {view.checks.filter((c) => c.result === "PASS").length}/{view.checks.length} passed
        </div>
        {Object.entries(grouped).map(([grp, checks]) => (
          <div key={grp}>
            <div className="bg-gold-soft/50 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-gold-deep">
              {CHECK_GROUP_LABEL[grp as keyof typeof CHECK_GROUP_LABEL] ?? grp}
            </div>
            {checks.map((c) => (
              <div key={c.checkId} className="flex items-start gap-3 border-b border-line/60 px-5 py-3 last:border-0">
                <ResultBadge result={c.result} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold leading-4 text-ink">{c.title}</div>
                  {c.detail && <div className="mt-1 text-xs leading-4 text-slate-500">{c.detail}</div>}
                </div>
                <span className="shrink-0 text-[10px] font-semibold text-slate-400">{c.clause}</span>
              </div>
            ))}
          </div>
        ))}
      </Card>
    </div>
  );
}

/* ── reports tab ────────────────────────────────────────────────────── */

function ReportsTab({ view }: { view: SubmissionView }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card accent className="p-6">
        <div className="flex items-start gap-4">
          {view.runDone ? (
            <a href={`/api/reports/${view.id}/compliance`} target="_blank" className="group block w-28 shrink-0 overflow-hidden rounded-lg border border-line shadow-sm transition hover:border-gold hover:shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/reports/${view.id}/compliance?preview=1`} alt="Report preview" className="w-full transition group-hover:scale-[1.03]" loading="lazy" />
            </a>
          ) : (
            <div className="rounded-xl bg-gold-soft p-3 text-gold-deep"><FileText className="size-6" /></div>
          )}
          <div className="flex-1">
            <div className="text-sm font-bold text-ink">Compliance Report</div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Full analysis: executive summary, seven-rule compliance checklist with clause references,
              room, installation-detail, resolution, and FOV-colour review tables, findings, and the annotated sheet.
            </p>
            {view.runDone ? (
              <a
                href={`/api/reports/${view.id}/compliance`}
                target="_blank"
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2 text-xs font-bold text-white transition hover:bg-ink-2"
              >
                <Download className="size-3.5" /> Open PDF report
              </a>
            ) : (
              <div className="mt-4 text-xs text-slate-400">Available once the analysis completes.</div>
            )}
          </div>
        </div>
      </Card>
      <Card accent className="p-6">
        <div className="flex items-start gap-4">
          {view.status === "APPROVED" ? (
            <a href={`/api/reports/${view.id}/certificate`} target="_blank" className="group block w-28 shrink-0 overflow-hidden rounded-lg border border-line shadow-sm transition hover:border-emerald-400 hover:shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/reports/${view.id}/certificate?preview=1`} alt="Certificate preview" className="w-full transition group-hover:scale-[1.03]" loading="lazy" />
            </a>
          ) : (
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600"><FileCheck2 className="size-6" /></div>
          )}
          <div className="flex-1">
            <div className="text-sm font-bold text-ink">Approval Certificate</div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Formal MCC design-approval certificate with verification QR — issued when the MCC engineer approves the submission.
            </p>
            {view.status === "APPROVED" ? (
              <a
                href={`/api/reports/${view.id}/certificate`}
                target="_blank"
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
              >
                <Download className="size-3.5" /> Open certificate
              </a>
            ) : (
              <div className="mt-4 text-xs text-slate-400">
                {view.status === "REVISION_REQUESTED" ? "Not issued — revision required." : "Issued upon approval."}
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ── timeline tab ───────────────────────────────────────────────────── */

const AUDIT_ICON: Record<string, React.ReactNode> = {
  SUBMITTED: <FileText className="size-4" />,
  ANALYSIS_COMPLETED: <BadgeCheck className="size-4" />,
  APPROVED: <BadgeCheck className="size-4" />,
  REVISION_REQUESTED: <CircleAlert className="size-4" />,
  RESUBMITTED: <RefreshCcw className="size-4" />,
};

function TimelineTab({ view }: { view: SubmissionView }) {
  return (
    <Card className="p-6">
      {view.audits.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-400">
          <History className="mx-auto mb-2 size-6" /> No recorded events for this archived submission.
        </div>
      ) : (
        <ol className="stagger">
          {view.audits.map((a, i) => {
            const last = i === view.audits.length - 1;
            return (
              <li key={i} className="relative flex gap-4">
                {/* node + connector rail */}
                <div className="relative flex w-10 shrink-0 justify-center">
                  {!last && <span aria-hidden className="absolute bottom-0 top-11 w-0.5 rounded-full bg-line" />}
                  <span className="z-10 flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-gold-soft/60 text-gold-deep shadow-sm">
                    {AUDIT_ICON[a.action] ?? <Clock className="size-4" />}
                  </span>
                </div>
                <div className={cn("min-w-0 flex-1 pt-1", !last && "pb-8")}>
                  <div className="text-[13px] font-bold text-ink">{a.action.replaceAll("_", " ")}</div>
                  {a.detail && <div className="mt-0.5 text-xs leading-5 text-slate-500">{a.detail}</div>}
                  <div className="mt-1.5 text-[11px] uppercase tracking-wide text-slate-400">
                    {a.actor} · {fmtDateTime(a.at)}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

/* ── resubmit modal ─────────────────────────────────────────────────── */

function ResubmitModal({ view, onClose }: { view: SubmissionView; onClose: () => void }) {
  const suggested = view.docPages.find((p) => p.camPrefix === "L02") ?? view.docPages[0];
  const [pageId, setPageId] = useState<string | null>(suggested?.id ?? null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-3xl animate-pop rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold text-ink">Submit Revised Design</h3>
            <p className="mt-1 text-sm text-slate-500">
              Select the corrected sheet addressing the findings of {view.ref}. The revision is
              analysed by the same automated pipeline and re-queued for engineer validation.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100"><X className="size-5" /></button>
        </div>
        <div className="mt-5 grid max-h-80 grid-cols-3 gap-3 overflow-y-auto md:grid-cols-4">
          {view.docPages.map((p) => (
            <button
              key={p.id}
              onClick={() => setPageId(p.id)}
              className={cn(
                "overflow-hidden rounded-lg border-2 text-left transition",
                pageId === p.id ? "border-gold ring-2 ring-gold/30" : "border-line hover:border-gold/60"
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumbUrl} alt={p.floorLabel} className="aspect-[1191/842] w-full object-cover" />
              <div className="px-2 py-1.5">
                <div className="truncate text-[11px] font-bold text-ink">{p.floorLabel}</div>
                {p.camPrefix === "L02" && (
                  <div className="text-[10px] font-semibold text-emerald-600">Revised storage-room layout</div>
                )}
              </div>
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
            Cancel
          </button>
          <button
            disabled={!pageId || pending}
            onClick={() => pageId && startTransition(async () => { await resubmitAction({ submissionId: view.id, pageId }); })}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2 text-sm font-bold text-white transition hover:bg-amber-600 disabled:opacity-50"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCcw className="size-4" />}
            {pending ? "Submitting revision…" : "Submit revision for Smart Review"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ToolToggle({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
        active ? "border-ink bg-ink text-white shadow-sm" : "border-line bg-white text-slate-500 hover:border-gold"
      )}
    >
      {icon} {label}
    </button>
  );
}
