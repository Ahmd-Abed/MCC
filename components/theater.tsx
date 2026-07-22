"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CircleAlert,
  Loader2,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DrawingViewer,
  confidenceOf,
  type ViewerElement,
  type ViewerFinding,
  type ViewerPage,
} from "./viewer";
import { Card, Gauge, ProgressBar, SeverityBadge } from "./ui";
import { CountUp } from "./motion";
import { cn, LEVEL_META, REC_META } from "@/lib/util";
import { isMuted, setMuted, startHum, stopHum, stamp, tick } from "@/lib/sound";

type Brief = {
  status: string;
  done: boolean;
  stageIdx: number;
  stagePct: number;
  overallPct: number;
  revealElements: number;
  revealCoverage: number;
  revealChecks: number;
  revealFindings: number;
  scores: {
    compliance: number | null;
    coverage: number | null;
    risk: string;
    recommendation: string;
  } | null;
};

type Full = Brief & {
  stages: { key: string; label: string }[];
  submission: { id: string; ref: string; projectName: string };
  results: {
    floor: string;
    summary: string;
    infoNotes: string[];
    stats?: { total: number; byLevel: Record<string, number> };
    masksPct?: Record<string, { pct: number }>;
    compliance: number | null;
    coverage: number | null;
    risk: string;
    recommendation: string;
  };
  page: ViewerPage | null;
  elements: ViewerElement[];
  checks: {
    checkId: string;
    grp: string;
    title: string;
    clause: string;
    result: string;
    detail: string | null;
  }[];
  findings: (ViewerFinding & { description: string })[];
};

const VALIDATION_STEPS = [
  "Document format verified — PDF vector CAD export",
  "Sheet rendered at analysis resolution (200 DPI)",
  "CAD text layer extracted with coordinates",
  "MCC colour convention detected (GS-28)",
  "Title block located — metadata linked",
];

export function AnalysisTheater({ runId }: { runId: string }) {
  const router = useRouter();
  const [full, setFull] = useState<Full | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [muted, setMutedState] = useState(false);
  const [listTab, setListTab] = useState<"cameras" | "areas">("cameras");
  const [lockIds, setLockIds] = useState<string[]>([]);
  const prevReveal = useRef(0);
  const stamped = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMutedState(isMuted()), []);

  const loadFull = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}?full=1`, {
        cache: "no-store",
      });
      if (res.ok) setFull(await res.json());
    } catch {}
  }, [runId]);

  useEffect(() => {
    loadFull();
  }, [loadFull]);

  // polling
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const res = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
        if (!res.ok) return;
        const b: Brief = await res.json();
        setBrief(b);
      } catch {}
    }, 600);
    return () => clearInterval(t);
  }, [runId]);

  const state = brief ?? full;
  const stageIdx = state?.stageIdx ?? 0;
  const stagePct = state?.stagePct ?? 0;
  const done = state?.done ?? false;
  const reveal = state?.revealElements ?? 0;

  // target-lock animation for newly revealed elements + detection blips
  useEffect(() => {
    if (!full) return;
    if (reveal > prevReveal.current) {
      const fresh = full.elements
        .slice(prevReveal.current, reveal)
        .map((e) => e.id);
      prevReveal.current = reveal;
      setLockIds(fresh);
      tick();
      const t = setTimeout(() => setLockIds([]), 800);
      requestAnimationFrame(() => {
        listRef.current?.scrollTo({
          top: listRef.current.scrollHeight,
          behavior: "smooth",
        });
      });
      return () => clearTimeout(t);
    }
  }, [reveal, full]);

  // ambient hum during active analysis; seal thunk on completion
  useEffect(() => {
    if (!state) return;
    if (!done && stageIdx >= 1 && stageIdx <= 3) startHum();
    if (done) {
      stopHum();
      if (!stamped.current) {
        stamped.current = true;
        setTimeout(stamp, 500);
      }
    }
    return () => {
      if (done) stopHum();
    };
  }, [stageIdx, done, state]);
  useEffect(() => () => stopHum(), []);

  useEffect(() => {
    if (stageIdx === 1) setListTab("cameras");
  }, [stageIdx]);

  const revealedElements = useMemo(
    () => (full ? full.elements.slice(0, reveal) : []),
    [full, reveal],
  );
  const revealedChecks = useMemo(
    () => (full ? full.checks.slice(0, state?.revealChecks ?? 0) : []),
    [full, state?.revealChecks],
  );
  const revealedFindings = useMemo(
    () => (full ? full.findings.slice(0, state?.revealFindings ?? 0) : []),
    [full, state?.revealFindings],
  );

  const counts = useMemo(() => {
    const c = {
      cameras: 0,
      rooms: 0,
      zones: 0,
      byLevel: {} as Record<string, number>,
    };
    for (const el of revealedElements) {
      if (el.kind === "CAMERA") {
        c.cameras++;
        const lvl = ((el.meta?.level as string) ?? "UNASSIGNED").toUpperCase();
        c.byLevel[lvl] = (c.byLevel[lvl] ?? 0) + 1;
      } else if (el.kind === "ROOM") c.rooms++;
      else c.zones++;
    }
    return c;
  }, [revealedElements]);

  const liveCameras = useMemo(
    () => revealedElements.filter((e) => e.kind === "CAMERA"),
    [revealedElements],
  );
  const liveAreas = useMemo(
    () => revealedElements.filter((e) => e.kind !== "CAMERA"),
    [revealedElements],
  );

  if (!full) {
    return (
      <Card className="flex items-center justify-center gap-3 p-16 text-sm text-slate-500">
        <Loader2 className="size-5 animate-spin text-gold" /> Initialising Smart
        Review…
      </Card>
    );
  }

  const rec = full.results.recommendation;
  const recMeta = REC_META[rec] ?? REC_META.MANUAL_REVIEW;
  void recMeta;
  const approve = rec === "APPROVE";
  const manual = rec === "MANUAL_REVIEW";

  return (
    <div className="animate-fade-up space-y-4">
      {/* header strip */}
      <Card
        accent
        className="flex items-center justify-between gap-6 px-5 py-3.5"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gold-soft">
            <Sparkles
              className={cn(
                "size-5 text-gold-deep",
                !done && "animate-glow-pulse",
              )}
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-ink">
              {done ? "Smart Review complete" : "Smart Review in progress"} —{" "}
              {full.submission.projectName}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-gold-deep">
                {full.submission.ref}
              </span>
              <span>·</span>
              <span>{full.results.floor}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <div className="hidden items-center gap-2 lg:flex">
            <HudChip label="Cameras" value={counts.cameras} />
            <HudChip label="Rooms" value={counts.rooms} />
            <HudChip label="Zones" value={counts.zones} />
          </div>
          <div className="w-48">
            <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500">
              <span className="truncate">
                {done ? "Analysis complete" : full.stages[stageIdx]?.label}
              </span>
              <span className="tnum">
                {Math.round((state?.overallPct ?? 0) * 100)}%
              </span>
            </div>
            <ProgressBar pct={(state?.overallPct ?? 0) * 100} />
          </div>
          <button
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setMutedState(next);
              if (next) stopHum();
            }}
            className="rounded-lg border border-line bg-white p-2 text-slate-500 transition hover:border-gold hover:text-gold-deep"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? (
              <VolumeX className="size-4" />
            ) : (
              <Volume2 className="size-4" />
            )}
          </button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_400px]">
        {/* the dark light-table canvas — intentionally the only dark surface */}
        <div>
          {full.page && (
            <DrawingViewer
              page={full.page}
              elements={revealedElements}
              findings={revealedFindings}
              coverageOpacity={state?.revealCoverage ?? 0}
              showFindings={(state?.revealFindings ?? 0) > 0}
              scanning={!done && stageIdx >= 1 && stageIdx <= 2}
              lockAnimateIds={lockIds}
              dropFindings
              className="h-[calc(100vh-250px)] min-h-[520px]"
              minimap={false}
              allowFullscreen={false}
            />
          )}
        </div>

        {/* right rail — follows the site theme */}
        <div className="flex flex-col gap-4">
          <Card className="p-5">
            <div className="space-y-3">
              {full.stages.map((s, i) => {
                const stateOf =
                  done || i < stageIdx
                    ? "done"
                    : i === stageIdx
                      ? "active"
                      : "pending";
                return (
                  <div key={s.key} className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition",
                        stateOf === "done" &&
                          "border-emerald-600 bg-emerald-600 text-white",
                        stateOf === "active" &&
                          "border-gold bg-gold-soft text-gold-deep",
                        stateOf === "pending" &&
                          "border-line bg-white text-slate-400",
                      )}
                    >
                      {stateOf === "done" ? (
                        <Check className="size-4" />
                      ) : stateOf === "active" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        i + 1
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={cn(
                          "text-[13px] font-semibold",
                          stateOf === "pending" ? "text-slate-400" : "text-ink",
                        )}
                      >
                        {s.label}
                      </div>
                      {stateOf === "active" && (
                        <ProgressBar pct={stagePct * 100} className="mt-1.5" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* live panel */}
          <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Act 0 — validation */}
            {stageIdx === 0 && !done && (
              <div className="space-y-2.5 p-5">
                <PanelTitle text="Validating documents" />
                {VALIDATION_STEPS.map((step, i) => {
                  const on = i < Math.ceil(stagePct * VALIDATION_STEPS.length);
                  return (
                    <div
                      key={step}
                      className={cn(
                        "flex items-center gap-2.5 text-[13px]",
                        on ? "text-slate-700" : "text-slate-300",
                      )}
                    >
                      {on ? (
                        <Check className="size-4 shrink-0 text-emerald-600" />
                      ) : (
                        <span className="size-4 shrink-0 rounded-full border border-line" />
                      )}
                      {step}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Act 1 — live element lists */}
            {stageIdx === 1 && !done && (
              <>
                <div className="flex border-b border-line">
                  {(["cameras", "areas"] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setListTab(tab)}
                      className={cn(
                        "flex-1 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition",
                        listTab === tab
                          ? "bg-gold-soft text-gold-deep"
                          : "text-slate-400 hover:text-slate-600",
                      )}
                    >
                      {tab === "cameras"
                        ? `Cameras (${liveCameras.length})`
                        : `Areas (${liveAreas.length})`}
                    </button>
                  ))}
                </div>
                <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
                  {(listTab === "cameras" ? liveCameras : liveAreas).map(
                    (el) => {
                      const lvl = (
                        (el.meta?.level as string) ?? "UNASSIGNED"
                      ).toUpperCase();
                      return (
                        <div
                          key={el.id}
                          className="flex animate-slide-in-r items-center gap-2.5 border-b border-line/60 px-4 py-2"
                        >
                          {el.kind === "CAMERA" ? (
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ background: LEVEL_META[lvl]?.color }}
                            />
                          ) : (
                            <span className="size-2 shrink-0 rotate-45 bg-slate-400" />
                          )}
                          <span className="w-24 shrink-0 truncate font-mono text-[11px] font-bold text-ink">
                            {el.kind === "CAMERA"
                              ? el.label
                              : el.kind === "ROOM"
                                ? (el.code ?? "ROOM")
                                : "ZONE"}
                          </span>
                          <span className="flex-1 truncate text-[11px] text-slate-500">
                            {el.kind === "CAMERA"
                              ? `${(el.meta?.res as string) ?? "—"}${el.meta?.heightM ? ` · ${el.meta.heightM} m` : ""}${el.meta?.mount ? ` · ${el.meta.mount}` : ""}`
                              : el.label}
                          </span>
                          <span className="shrink-0 text-[10px] font-semibold text-gold-deep tnum">
                            {confidenceOf(el.id)}%
                          </span>
                        </div>
                      );
                    },
                  )}
                  {liveCameras.length === 0 && listTab === "cameras" && (
                    <div className="p-6 text-center text-xs text-slate-400">
                      Scanning for devices…
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 border-t border-line p-3">
                  {Object.entries(counts.byLevel).map(([lvl, n]) => (
                    <span
                      key={lvl}
                      className="flex items-center gap-1.5 rounded-md border border-line bg-parchment px-2 py-1 text-[10px] font-medium text-slate-600"
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ background: LEVEL_META[lvl]?.color }}
                      />
                      {LEVEL_META[lvl]?.label ?? lvl}:{" "}
                      <span className="tnum">{n}</span>
                    </span>
                  ))}
                </div>
              </>
            )}

            {/* Act 2 — coverage */}
            {stageIdx === 2 && !done && (
              <div className="space-y-4 p-5">
                <PanelTitle text="Evaluating coverage zones" />
                <p className="text-xs leading-5 text-slate-500">
                  Field-of-view zones are read from the drawing&apos;s MCC
                  colour convention (GS-28) and evaluated against the required
                  coverage levels.
                </p>
                <div className="space-y-3.5">
                  {Object.entries(full.results.masksPct ?? {}).map(
                    ([lvl, m], i) => (
                      <div key={lvl}>
                        <div className="mb-1 flex justify-between text-[11px] font-medium">
                          <span className="flex items-center gap-1.5 text-slate-600">
                            <span
                              className="size-2 rounded-full"
                              style={{ background: LEVEL_META[lvl]?.color }}
                            />
                            {LEVEL_META[lvl]?.label ?? lvl}
                          </span>
                          <span className="text-slate-500 tnum">
                            {m.pct}% of sheet
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full transition-[width] duration-700"
                            style={{
                              width: `${Math.min(100, m.pct * 1.8) * (state?.revealCoverage ?? 0)}%`,
                              background: LEVEL_META[lvl]?.color,
                              transitionDelay: `${i * 120}ms`,
                            }}
                          />
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}

            {/* Act 3+ — verification */}
            {(stageIdx >= 3 || done) && (
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
                <PanelTitle
                  text={
                    done
                      ? "Verification summary"
                      : "Verifying against MCC standards"
                  }
                />
                <div className="space-y-1.5">
                  {revealedChecks.slice(done ? 0 : -9).map((c) => (
                    <div
                      key={c.checkId}
                      className="flex animate-fade-up items-start gap-2 text-xs"
                    >
                      {c.result === "PASS" ? (
                        <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                      ) : c.result === "FAIL" ? (
                        <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-red-600" />
                      ) : (
                        <span className="mt-1 size-2.5 shrink-0 rounded-full bg-slate-300" />
                      )}
                      <span
                        className={cn(
                          "leading-4",
                          c.result === "FAIL"
                            ? "font-semibold text-red-700"
                            : "text-slate-600",
                        )}
                      >
                        {c.title}
                        <span className="ml-1 text-[10px] text-slate-400">
                          {c.clause}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
                {revealedFindings.length > 0 && (
                  <div className="space-y-2 border-t border-line pt-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Findings raised
                    </div>
                    {revealedFindings.map((f) => (
                      <div
                        key={f.id}
                        className="flex animate-fade-up items-center gap-2 text-xs text-slate-700"
                      >
                        <SeverityBadge severity={f.severity} />
                        <span className="truncate">{f.title}</span>
                      </div>
                    ))}
                  </div>
                )}
                {done && (
                  <div className="rounded-lg bg-parchment px-3.5 py-3 text-xs leading-5 text-slate-600">
                    {full.results.summary}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* verdict reveal — fixed so it is always centred in the viewport */}
      {done && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-canvas/70 p-6 backdrop-blur-sm">
          <div className="hud w-[560px] max-w-full animate-pop border-t-2 !border-t-gold p-8 text-center shadow-2xl">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
              AI Analysis Result
            </div>
            {!manual && (
              <div className="mt-5 flex items-center justify-center gap-10">
                <Gauge
                  dark
                  value={full.results.compliance}
                  label="Compliance"
                  size={118}
                />
                <Gauge
                  dark
                  value={full.results.coverage}
                  label="Coverage"
                  size={118}
                />
                <div className="space-y-1 text-center">
                  <div className="text-3xl font-bold text-white tnum">
                    <CountUp
                      value={
                        full.findings.filter((f) => f.severity !== "INFO")
                          .length
                      }
                      duration={800}
                    />
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Findings
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {full.results.risk} RISK
                  </div>
                </div>
              </div>
            )}
            <div className="mt-7 flex justify-center">
              <span
                className={cn(
                  "seal animate-seal text-lg",
                  approve
                    ? "text-emerald-400"
                    : manual
                      ? "text-slate-300"
                      : "text-amber-400",
                )}
                style={{ animationDelay: "0.45s" }}
              >
                {approve
                  ? "Recommended for Approval"
                  : manual
                    ? "Manual Review Required"
                    : "Revision Required"}
              </span>
            </div>
            <div className="mt-6 flex items-center justify-center gap-5 text-[11px] text-slate-400">
              <span className="tnum">
                {full.elements.length} elements interpreted
              </span>
              <span>·</span>
              <span className="tnum">
                {full.checks.filter((c) => c.result === "PASS").length}/
                {full.checks.length} checks passed
              </span>
              <span>·</span>
              <span>MCC engineer notified</span>
            </div>
            <button
              onClick={() => router.refresh()}
              className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-6 py-3.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
            >
              Continue to Submission Workspace{" "}
              <ArrowRight className="size-4.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PanelTitle({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px] font-bold text-ink">
      <BadgeCheck className="size-4 text-gold-deep" />
      {text}
    </div>
  );
}

function HudChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-line bg-parchment px-2.5 py-1 text-center">
      <span className="text-sm font-bold text-ink tnum">{value}</span>
      <span className="ml-1.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </span>
    </div>
  );
}
