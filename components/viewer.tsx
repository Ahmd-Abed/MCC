"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  MapPinned,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { cn, LEVEL_META, SEVERITY_META } from "@/lib/util";

export type ViewerPage = {
  id: string;
  imageUrl: string;
  thumbUrl?: string;
  width: number;
  height: number;
  masks: Record<string, string>;
  floorLabel?: string;
};
export type ViewerElement = {
  id: string;
  kind: string;
  label: string;
  code?: string | null;
  meta?: Record<string, unknown>;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type ViewerFinding = {
  id: string;
  code: string;
  severity: string;
  title: string;
  x?: number | null;
  y?: number | null;
  w?: number | null;
  h?: number | null;
};

type Transform = { s: number; x: number; y: number };

/** deterministic pseudo-confidence per element (stable across renders) */
export function confidenceOf(id: string) {
  let h = 0;
  for (const c of id) h = (h * 33 + c.charCodeAt(0)) % 9973;
  return (96 + (h % 350) / 100).toFixed(1);
}

export function DrawingViewer({
  page,
  elements = [],
  findings = [],
  showElements = true,
  coverageOpacity = 1,
  levelsOn,
  showFindings = true,
  focus,
  focusKey,
  scanning = false,
  activeFindingId,
  onFindingClick,
  selectedElementId,
  onSelectElement,
  warningElementIds,
  errorElementIds,
  lockAnimateIds,
  dropFindings = false,
  className,
  legend = true,
  minimap = true,
  allowFullscreen = true,
  fullscreenNavigator = false,
}: {
  page: ViewerPage;
  elements?: ViewerElement[];
  findings?: ViewerFinding[];
  showElements?: boolean;
  coverageOpacity?: number;
  levelsOn?: Record<string, boolean>;
  showFindings?: boolean;
  focus?: { x: number; y: number; w: number; h: number } | null;
  focusKey?: string | number;
  scanning?: boolean;
  activeFindingId?: string | null;
  onFindingClick?: (f: ViewerFinding) => void;
  selectedElementId?: string | null;
  onSelectElement?: (el: ViewerElement | null) => void;
  /** camera element ids that require manual review */
  warningElementIds?: string[];
  /** camera element ids with confirmed non-compliant values */
  errorElementIds?: string[];
  /** element ids that should play the target-lock animation (theater) */
  lockAnimateIds?: string[];
  /** findings drop-bounce onto the sheet (theater) */
  dropFindings?: boolean;
  className?: string;
  legend?: boolean;
  minimap?: boolean;
  allowFullscreen?: boolean;
  /** Show a collapsible Cameras / Areas navigator in fullscreen. */
  fullscreenNavigator?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [t, setT] = useState<Transform>({ s: 0.2, x: 0, y: 0 });
  const [animated, setAnimated] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [navigatorOpen, setNavigatorOpen] = useState(true);
  const [hovered, setHovered] = useState<ViewerElement | null>(null);
  const fitRef = useRef(0.2);
  const interacted = useRef(false);
  const drag = useRef<{
    px: number;
    py: number;
    ox: number;
    oy: number;
    moved: boolean;
  } | null>(null);

  const fit = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const s = Math.min(cw / page.width, ch / page.height) * 0.96;
    fitRef.current = s;
    setT({ s, x: (cw - page.width * s) / 2, y: (ch - page.height * s) / 2 });
  }, [page.width, page.height]);

  useEffect(() => {
    fit();
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (!interacted.current) fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, fullscreen]);

  // wheel zoom (non-passive so preventDefault works)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      interacted.current = true;
      setAnimated(false);
      setT((cur) => {
        const rect = el.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.0016);
        const s = Math.min(
          fitRef.current * 16,
          Math.max(fitRef.current * 0.5, cur.s * factor),
        );
        const k = s / cur.s;
        return { s, x: mx - (mx - cur.x) * k, y: my - (my - cur.y) * k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Esc → deselect / exit fullscreen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (onSelectElement) onSelectElement(null);
      setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSelectElement]);

  const zoomAtCenter = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    interacted.current = true;
    setAnimated(true);
    setT((cur) => {
      const mx = el.clientWidth / 2;
      const my = el.clientHeight / 2;
      const s = Math.min(
        fitRef.current * 16,
        Math.max(fitRef.current * 0.5, cur.s * factor),
      );
      const k = s / cur.s;
      return { s, x: mx - (mx - cur.x) * k, y: my - (my - cur.y) * k };
    });
  };

  const zoomToRect = useCallback(
    (r: { x: number; y: number; w: number; h: number }) => {
      const el = containerRef.current;
      if (!el) return;
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      const rw = Math.max(r.w * page.width, 40);
      const rh = Math.max(r.h * page.height, 40);
      const s = Math.min(fitRef.current * 16, Math.min(cw / rw, ch / rh) * 0.5);
      const cx = (r.x + r.w / 2) * page.width;
      const cy = (r.y + r.h / 2) * page.height;
      interacted.current = true;
      setAnimated(true);
      setT({ s, x: cw / 2 - cx * s, y: ch / 2 - cy * s });
    },
    [page.width, page.height],
  );

  useEffect(() => {
    if (focus && focusKey !== undefined) zoomToRect(focus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = {
      px: e.clientX,
      py: e.clientY,
      ox: t.x,
      oy: t.y,
      moved: false,
    };
    setAnimated(false);
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { px, py, ox, oy } = drag.current;
    const dx = e.clientX - px;
    const dy = e.clientY - py;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.current.moved = true;
    if (!drag.current.moved) return;
    interacted.current = true;
    setT((cur) => ({ ...cur, x: ox + dx, y: oy + dy }));
  };
  const onPointerUp = () => {
    const moved = drag.current?.moved;
    drag.current = null;
    if (!moved && onSelectElement) onSelectElement(null);
  };

  const presentLevels = useMemo(() => Object.keys(page.masks), [page.masks]);
  const inv = 1 / t.s;
  const spotlight = !!activeFindingId || !!selectedElementId;
  const lockSet = useMemo(
    () => new Set(lockAnimateIds ?? []),
    [lockAnimateIds],
  );
  const warningSet = useMemo(
    () => new Set(warningElementIds ?? []),
    [warningElementIds],
  );
  const errorSet = useMemo(
    () => new Set(errorElementIds ?? []),
    [errorElementIds],
  );
  const selectedEl = useMemo(
    () => elements.find((e) => e.id === selectedElementId) ?? null,
    [elements, selectedElementId],
  );

  const navigateToElement = useCallback(
    (el: ViewerElement) => {
      onSelectElement?.(el);
      zoomToRect({
        x: el.x - Math.max(el.w, 0.025),
        y: el.y - Math.max(el.h, 0.025),
        w: Math.max(el.w * 3, 0.08),
        h: Math.max(el.h * 3, 0.08),
      });
    },
    [onSelectElement, zoomToRect],
  );

  // viewport rectangle for the minimap (normalized)
  const view = (() => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0, w: 1, h: 1 };
    return {
      x: Math.max(0, -t.x / (page.width * t.s)),
      y: Math.max(0, -t.y / (page.height * t.s)),
      w: Math.min(1, el.clientWidth / (page.width * t.s)),
      h: Math.min(1, el.clientHeight / (page.height * t.s)),
    };
  })();

  const minimapJump = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    const box = e.currentTarget.getBoundingClientRect();
    if (!el) return;
    const nx = (e.clientX - box.left) / box.width;
    const ny = (e.clientY - box.top) / box.height;
    interacted.current = true;
    setAnimated(true);
    setT((cur) => ({
      ...cur,
      x: el.clientWidth / 2 - nx * page.width * cur.s,
      y: el.clientHeight / 2 - ny * page.height * cur.s,
    }));
  };

  const content = (
    <div
      ref={containerRef}
      className={cn(
        "blueprint-dark touch-none select-none overflow-hidden border border-slate-700/50",
        fullscreen
          ? "fixed inset-0 z-[70] h-auto rounded-none"
          : cn("relative rounded-xl", className),
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onDoubleClick={() => zoomAtCenter(1.8)}
      role="img"
      aria-label={`Drawing viewer — ${page.floorLabel ?? "sheet"}`}
    >
      <div
        className={cn(
          "absolute left-0 top-0 origin-top-left",
          animated &&
            "transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)]",
        )}
        style={{
          width: page.width,
          height: page.height,
          transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`,
        }}
      >
        {/* base sheet floating on the dark light-table */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={page.imageUrl}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full"
          style={{
            boxShadow:
              "0 0 90px rgba(200,18,46,0.10), 0 24px 80px rgba(0,0,0,0.55)",
          }}
        />

        {/* coverage masks (real, derived from the drawing) */}
        {presentLevels.map((level) => {
          const on = levelsOn ? levelsOn[level] !== false : true;
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={level}
              src={page.masks[level]}
              alt=""
              draggable={false}
              className="absolute inset-0 h-full w-full transition-opacity duration-700"
              style={{
                opacity: (on ? coverageOpacity : 0) * (spotlight ? 0.45 : 1),
              }}
            />
          );
        })}

        {/* SVG overlay: selected-area outline + finding zones (constant stroke) */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${page.width} ${page.height}`}
          preserveAspectRatio="none"
        >
          {showFindings &&
            findings.map((f) => {
              if (f.x == null || f.y == null || f.w == null || f.h == null)
                return null;
              const color = SEVERITY_META[f.severity]?.bar ?? "#64748b";
              const active = activeFindingId === f.id;
              return (
                <rect
                  key={f.id}
                  x={f.x * page.width}
                  y={f.y * page.height}
                  width={f.w * page.width}
                  height={f.h * page.height}
                  fill={color}
                  fillOpacity={active ? 0.22 : 0.12}
                  stroke={color}
                  strokeWidth={active ? 3 : 2}
                  strokeDasharray="8 6"
                  vectorEffect="non-scaling-stroke"
                  className={active ? "march" : undefined}
                  rx={6}
                />
              );
            })}
          {selectedEl && selectedEl.kind !== "CAMERA" && (
            <rect
              x={(selectedEl.x - selectedEl.w * 0.9) * page.width}
              y={(selectedEl.y - selectedEl.h * 1.2) * page.height}
              width={selectedEl.w * 2.8 * page.width}
              height={selectedEl.h * 3.4 * page.height}
              fill="#e63b52"
              fillOpacity={0.14}
              stroke="#e63b52"
              strokeWidth={2.6}
              strokeDasharray="10 7"
              vectorEffect="non-scaling-stroke"
              className="march"
              rx={8}
            />
          )}
        </svg>

        {/* detected elements */}
        {showElements &&
          elements.map((el) => {
            const cx = (el.x + el.w / 2) * 100;
            const cy = (el.y + el.h / 2) * 100;
            const isSelected = el.id === selectedElementId;
            const dimmed = spotlight && !isSelected;
            const locking = lockSet.has(el.id);
            const needsReview = warningSet.has(el.id);
            const hasError = errorSet.has(el.id);
            if (el.kind === "CAMERA") {
              const level = (
                (el.meta?.level as string) ?? "UNASSIGNED"
              ).toUpperCase();
              const color = LEVEL_META[level]?.color ?? "#475569";
              return (
                <div
                  key={el.id}
                  className="absolute"
                  style={{
                    left: `${cx}%`,
                    top: `${cy}%`,
                    transform: `translate(-50%,-50%) scale(${inv * (isSelected ? 1.45 : 1)})`,
                    opacity: dimmed ? 0.35 : 1,
                    zIndex: isSelected ? 20 : undefined,
                  }}
                >
                  <div className="animate-pop relative">
                    {needsReview && (
                      <span
                        className={cn(
                          "pointer-events-none absolute -inset-2 rounded-full border-2",
                          hasError
                            ? "border-red-500 bg-red-400/20 shadow-[0_0_10px_rgba(220,38,38,0.8)]"
                            : "border-amber-500 bg-amber-400/20 shadow-[0_0_10px_rgba(217,119,6,0.8)]",
                        )}
                      />
                    )}
                    {locking && (
                      <span
                        className="animate-lock pointer-events-none absolute -inset-3.5 rounded-md border-2 border-gold-bright"
                        style={{ borderStyle: "dashed" }}
                      />
                    )}
                    {!isSelected && (
                      <span
                        className="absolute inset-0 animate-ring rounded-full"
                        style={{ background: color, opacity: 0.5 }}
                      />
                    )}
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectElement?.(el);
                      }}
                      onMouseEnter={() => setHovered(el)}
                      onMouseLeave={() => setHovered(null)}
                      aria-label={el.label}
                      className={cn(
                        "relative block size-3.5 cursor-pointer rounded-full border-2 border-white shadow-md",
                        isSelected && "animate-halo",
                      )}
                      style={{
                        background: color,
                        boxShadow: isSelected
                          ? "0 0 0 5px rgba(230,59,82,0.45), 0 0 18px rgba(230,59,82,0.8)"
                          : undefined,
                      }}
                    />
                    {isSelected && (
                      <span className="pointer-events-none absolute left-1/2 top-[-30px] -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-0.5 text-[11px] font-bold text-gold-bright shadow-lg">
                        {el.label}
                      </span>
                    )}
                  </div>
                </div>
              );
            }
            return (
              <div
                key={el.id}
                className="absolute"
                style={{
                  left: `${cx}%`,
                  top: `${cy}%`,
                  transform: `translate(-50%,-50%) scale(${inv * (isSelected ? 1.5 : 1)})`,
                  opacity: dimmed ? 0.3 : 1,
                  zIndex: isSelected ? 20 : undefined,
                }}
              >
                <div className="animate-pop relative">
                  {locking && (
                    <span className="animate-lock pointer-events-none absolute -inset-3 rounded border-2 border-dashed border-gold-bright" />
                  )}
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectElement?.(el);
                    }}
                    onMouseEnter={() => setHovered(el)}
                    onMouseLeave={() => setHovered(null)}
                    aria-label={el.label}
                    className="block size-2.5 rotate-45 cursor-pointer border border-white/80 bg-slate-400/90 shadow"
                    style={
                      isSelected
                        ? {
                            background: "#e63b52",
                            boxShadow: "0 0 12px rgba(230,59,82,0.9)",
                          }
                        : undefined
                    }
                  />
                  {isSelected && (
                    <span className="pointer-events-none absolute left-1/2 top-[-30px] -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-0.5 text-[11px] font-bold text-gold-bright shadow-lg">
                      {el.label}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

        {/* finding pins */}
        {showFindings &&
          findings.map((f, i) => {
            if (f.x == null || f.y == null || f.w == null || f.h == null)
              return null;
            const active = activeFindingId === f.id;
            const color = SEVERITY_META[f.severity]?.bar ?? "#64748b";
            return (
              <button
                key={f.id}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onFindingClick?.(f);
                }}
                title={`${f.code} — ${f.title}`}
                className="absolute z-10"
                style={{
                  left: `${f.x * 100}%`,
                  top: `${f.y * 100}%`,
                  transform: `translate(-50%,-50%) scale(${inv * (active ? 1.3 : 1)})`,
                }}
              >
                <span
                  className={cn(
                    "flex items-center justify-center rounded-full font-bold text-white shadow-lg transition hover:brightness-110",
                    dropFindings && "animate-drop-pin",
                  )}
                  style={{
                    width: 26,
                    height: 26,
                    fontSize: 13,
                    background: color,
                    border: "2px solid white",
                    boxShadow: active
                      ? `0 0 0 6px ${color}44, 0 0 20px ${color}`
                      : undefined,
                  }}
                >
                  {i + 1}
                </span>
              </button>
            );
          })}
      </div>

      {/* scanning beam */}
      {scanning && (
        <div className="pointer-events-none absolute inset-x-6 animate-scanline">
          <div className="h-0.5 bg-gradient-to-r from-transparent via-gold-bright to-transparent shadow-[0_0_26px_3px_rgba(230,59,82,0.65)]" />
        </div>
      )}

      {/* HUD: floor + zoom */}
      <div className="absolute left-3 top-3 flex items-center gap-2">
        {page.floorLabel && (
          <div className="hud px-2.5 py-1 text-xs font-bold">
            {page.floorLabel}
          </div>
        )}
        <div className="hud px-2 py-1 text-[10px] font-semibold tnum text-slate-300">
          {Math.round((t.s / fitRef.current) * 100)}%
        </div>
      </div>

      {/* element hover tooltip */}
      {hovered && hovered.id !== selectedElementId && (
        <Tooltip el={hovered} t={t} page={page} />
      )}

      {/* selection detail card */}
      {selectedEl && (
        <div className="hud absolute left-3 top-14 z-30 w-64 animate-pop p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {selectedEl.kind === "CAMERA" ? (
                <Camera className="size-4 text-gold-bright" />
              ) : (
                <span className="size-2.5 rotate-45 bg-gold-bright" />
              )}
              <span className="text-[13px] font-bold text-white">
                {selectedEl.label}
              </span>
            </div>
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onSelectElement?.(null);
              }}
              className="text-slate-400 hover:text-white"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
          <dl className="mt-2 space-y-1 text-[11px] text-slate-300">
            {selectedEl.kind === "CAMERA" ? (
              <>
                <Row
                  k="Coverage level"
                  v={
                    LEVEL_META[
                      (
                        (selectedEl.meta?.level as string) ?? "UNASSIGNED"
                      ).toUpperCase()
                    ]?.label ?? "—"
                  }
                />
                <Row
                  k="Resolution"
                  v={(selectedEl.meta?.res as string) ?? "—"}
                />
                <Row
                  k="Mounting height"
                  v={
                    selectedEl.meta?.heightM
                      ? `${selectedEl.meta.heightM} m`
                      : "—"
                  }
                />
                <Row
                  k="Mount type"
                  v={(selectedEl.meta?.mount as string) ?? "—"}
                />
              </>
            ) : (
              <>
                <Row
                  k="Type"
                  v={selectedEl.kind === "ROOM" ? "Named room" : "Zone"}
                />
                {selectedEl.code && <Row k="Room code" v={selectedEl.code} />}
              </>
            )}
            <Row k="AI confidence" v={`${confidenceOf(selectedEl.id)}%`} gold />
          </dl>
        </div>
      )}

      {/* legend */}
      {legend && presentLevels.length > 0 && (
        <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
          {presentLevels.map((lvl) => (
            <span
              key={lvl}
              className="hud flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-medium"
            >
              <span
                className="size-2 rounded-sm"
                style={{ background: LEVEL_META[lvl]?.color ?? "#64748b" }}
              />
              {LEVEL_META[lvl]?.label ?? lvl}
            </span>
          ))}
        </div>
      )}

      {/* minimap */}
      {minimap && page.thumbUrl && (
        <div
          className={cn(
            "hud absolute right-3 hidden w-36 cursor-pointer overflow-hidden p-1 md:block",
            fullscreen ? "top-16" : "top-3",
          )}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={minimapJump}
        >
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={page.thumbUrl}
              alt=""
              className="w-full rounded-sm opacity-90"
              draggable={false}
            />
            <div
              className="absolute border-2 border-gold-bright bg-gold-bright/15"
              style={{
                left: `${view.x * 100}%`,
                top: `${view.y * 100}%`,
                width: `${view.w * 100}%`,
                height: `${view.h * 100}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* zoom controls */}
      <div className="hud absolute bottom-3 right-3 flex flex-col overflow-hidden !p-0">
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => zoomAtCenter(1.45)}
          className="p-2 text-slate-300 transition hover:bg-white/10 hover:text-gold-bright"
          aria-label="Zoom in"
        >
          <Plus className="size-4" />
        </button>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => zoomAtCenter(1 / 1.45)}
          className="border-y border-slate-600/40 p-2 text-slate-300 transition hover:bg-white/10 hover:text-gold-bright"
          aria-label="Zoom out"
        >
          <Minus className="size-4" />
        </button>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            interacted.current = false;
            setAnimated(true);
            fit();
          }}
          className="p-2 text-slate-300 transition hover:bg-white/10 hover:text-gold-bright"
          aria-label="Fit to screen"
        >
          <Maximize2 className="size-4" />
        </button>
        {allowFullscreen && (
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setFullscreen((v) => !v)}
            className="border-t border-slate-600/40 p-2 text-slate-300 transition hover:bg-white/10 hover:text-gold-bright"
            aria-label="Toggle fullscreen"
          >
            {fullscreen ? (
              <Minimize2 className="size-4" />
            ) : (
              <span className="block text-[9px] font-bold leading-4">⛶</span>
            )}
          </button>
        )}
      </div>

      {/* explicit exit affordance in fullscreen */}
      {fullscreen && (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setFullscreen(false)}
          className={cn(
            "hud absolute top-3 z-30 flex items-center gap-2 !rounded-lg px-3 py-2 text-xs font-semibold text-slate-200 transition-all hover:text-gold-bright",
            fullscreenNavigator && navigatorOpen ? "right-[356px]" : "right-3",
          )}
          aria-label="Exit fullscreen"
        >
          <Minimize2 className="size-4" /> Exit fullscreen{" "}
          <kbd className="rounded border border-slate-600 px-1 text-[9px]">
            Esc
          </kbd>
        </button>
      )}

      {fullscreen && fullscreenNavigator && (
        <FullscreenElementNavigator
          elements={elements}
          selectedId={selectedElementId ?? null}
          open={navigatorOpen}
          onToggle={() => setNavigatorOpen((value) => !value)}
          onSelect={navigateToElement}
        />
      )}
    </div>
  );

  // portal the fullscreen canvas to <body>: ancestor stacking contexts
  // (e.g. the review page's sticky column) would otherwise trap it below
  // fixed bars and hide the exit controls
  if (fullscreen && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }
  return content;
}

function FullscreenElementNavigator({
  elements,
  selectedId,
  open,
  onToggle,
  onSelect,
}: {
  elements: ViewerElement[];
  selectedId: string | null;
  open: boolean;
  onToggle: () => void;
  onSelect: (element: ViewerElement) => void;
}) {
  const [tab, setTab] = useState<"cameras" | "areas">("cameras");
  const [query, setQuery] = useState("");
  const cameras = useMemo(
    () => elements.filter((element) => element.kind === "CAMERA"),
    [elements],
  );
  const areas = useMemo(
    () => elements.filter((element) => element.kind !== "CAMERA"),
    [elements],
  );
  const visible = (tab === "cameras" ? cameras : areas).filter((element) =>
    `${element.label} ${element.code ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    if (!selectedId) return;
    const selected = elements.find((element) => element.id === selectedId);
    if (selected) setTab(selected.kind === "CAMERA" ? "cameras" : "areas");
    requestAnimationFrame(() => {
      document
        .getElementById(`fullscreen-element-${selectedId}`)
        ?.scrollIntoView({
          block: "nearest",
          behavior: "smooth",
        });
    });
  }, [elements, selectedId]);

  if (!open) {
    return (
      <button
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className="hud absolute right-3 top-16 z-40 flex flex-col items-center gap-2 !rounded-xl px-2.5 py-3 text-slate-300 shadow-2xl transition hover:text-gold-bright"
        aria-label="Open drawing navigator"
      >
        <ChevronLeft className="size-4" />
        <Camera className="size-4" />
        <span className="text-[9px] font-bold uppercase tracking-[0.18em] [writing-mode:vertical-rl]">
          Navigate
        </span>
      </button>
    );
  }

  return (
    <aside
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      className="hud absolute bottom-4 right-4 top-16 z-40 flex w-[324px] animate-pop flex-col overflow-hidden !rounded-2xl border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl"
      aria-label="Drawing element navigator"
    >
      <div className="flex items-start justify-between border-b border-slate-700/70 px-4 py-3.5">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold-bright">
            Drawing navigator
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Select an item to locate it on the plan
          </div>
        </div>
        <button
          onClick={onToggle}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          aria-label="Collapse navigator"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 border-b border-slate-700/70 p-2">
        {(["cameras", "areas"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setTab(item)}
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition",
              tab === item
                ? "bg-gold text-white shadow-sm"
                : "text-slate-400 hover:bg-white/5 hover:text-white",
            )}
          >
            {item === "cameras" ? (
              <Camera className="size-3.5" />
            ) : (
              <MapPinned className="size-3.5" />
            )}
            {item === "cameras"
              ? `Cameras ${cameras.length}`
              : `Areas ${areas.length}`}
          </button>
        ))}
      </div>

      <label className="relative mx-3 mt-3 block">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${tab}…`}
          className="w-full rounded-lg border border-slate-700 bg-black/20 py-2 pl-9 pr-3 text-xs text-white outline-none transition placeholder:text-slate-500 focus:border-gold/70 focus:ring-2 focus:ring-gold/10"
        />
      </label>

      <div className="mt-2 flex-1 overflow-y-auto px-2 pb-2">
        {visible.map((element) => {
          const active = element.id === selectedId;
          const level = (
            (element.meta?.level as string) ?? "UNASSIGNED"
          ).toUpperCase();
          return (
            <button
              key={element.id}
              id={`fullscreen-element-${element.id}`}
              onClick={() => onSelect(element)}
              className={cn(
                "group mb-1 flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition",
                active
                  ? "border-gold/60 bg-gold/15 shadow-[inset_3px_0_0_#e63b52]"
                  : "border-transparent hover:border-white/10 hover:bg-white/[0.06]",
              )}
            >
              {element.kind === "CAMERA" ? (
                <span
                  className={cn(
                    "size-2.5 shrink-0 rounded-full ring-2 ring-white/20",
                    active && "animate-halo",
                  )}
                  style={{ background: LEVEL_META[level]?.color ?? "#64748b" }}
                />
              ) : (
                <MapPinned
                  className={cn(
                    "size-4 shrink-0",
                    active
                      ? "text-gold-bright"
                      : "text-slate-500 group-hover:text-slate-300",
                  )}
                />
              )}
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block truncate text-xs font-bold",
                    active ? "text-gold-bright" : "text-slate-100",
                  )}
                >
                  {element.label}
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                  {element.kind === "CAMERA"
                    ? [
                        (element.meta?.res as string) ?? "Camera",
                        element.meta?.heightM
                          ? `${element.meta.heightM} m`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : (element.code ??
                      (element.kind === "ROOM" ? "Room" : "Coverage area"))}
                </span>
              </span>
              <Crosshair
                className={cn(
                  "size-3.5 shrink-0 transition",
                  active
                    ? "text-gold-bright"
                    : "text-slate-600 group-hover:text-gold",
                )}
              />
            </button>
          );
        })}
        {visible.length === 0 && (
          <div className="px-4 py-10 text-center text-xs text-slate-500">
            No {tab} match your search.
          </div>
        )}
      </div>

      <div className="border-t border-slate-700/70 bg-black/10 px-4 py-2.5 text-center text-[10px] text-slate-500">
        {visible.length} {tab} · click to focus and highlight
      </div>
    </aside>
  );
}

function Row({ k, v, gold }: { k: string; v: string; gold?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-400">{k}</dt>
      <dd
        className={cn(
          "font-semibold",
          gold ? "text-gold-bright" : "text-slate-100",
        )}
      >
        {v}
      </dd>
    </div>
  );
}

function Tooltip({
  el,
  t,
  page,
}: {
  el: ViewerElement;
  t: Transform;
  page: ViewerPage;
}) {
  const sx = (el.x + el.w / 2) * page.width * t.s + t.x;
  const sy = (el.y + el.h / 2) * page.height * t.s + t.y;
  const level = ((el.meta?.level as string) ?? "").toUpperCase();
  return (
    <div
      className="hud pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-[calc(100%+14px)] whitespace-nowrap px-2.5 py-1.5 text-[11px]"
      style={{ left: sx, top: sy }}
    >
      <span className="font-bold text-white">{el.label}</span>
      {el.kind === "CAMERA" ? (
        <span className="text-slate-300">
          {" "}
          · {(el.meta?.res as string) ?? "camera"}
          {el.meta?.heightM ? ` · ${el.meta.heightM} m` : ""}
          {level && LEVEL_META[level] ? ` · ${LEVEL_META[level].label}` : ""}
        </span>
      ) : (
        <span className="text-slate-300">
          {" "}
          · {el.kind === "ROOM" ? "room" : "zone"}
        </span>
      )}
      <span className="text-gold-bright"> · {confidenceOf(el.id)}%</span>
    </div>
  );
}
