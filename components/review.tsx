"use client";

import { useState, useTransition } from "react";
import {
  BadgeCheck,
  Building2,
  CircleAlert,
  Crosshair,
  Download,
  FileWarning,
  Loader2,
  MapPin,
  X,
} from "lucide-react";
import type { SubmissionView } from "@/lib/serialize";
import { decideAction } from "@/app/actions";
import { DrawingViewer, type ViewerElement } from "./viewer";
import { Card, Gauge, ResultBadge, RiskBadge, SeverityBadge, StatusBadge } from "./ui";
import { SheetAnalytics, type SheetStats } from "./sheet-analytics";
import { FovReviewPanel, InstallationReviewPanel, RequiredAreaReviewPanel, ResolutionReviewPanel, RoomReviewPanel } from "./room-review-panel";
import { CHECK_GROUP_LABEL } from "@/lib/domain/checks";
import { cn, fmtDateTime, REC_META } from "@/lib/util";

export function ReviewWorkspace({ view }: { view: SubmissionView }) {
  const [focus, setFocus] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [selectedEl, setSelectedEl] = useState<ViewerElement | null>(null);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [overlay, setOverlay] = useState<null | "approved" | "revision">(null);
  const [pending, startTransition] = useTransition();

  const rec = view.recommendation ? REC_META[view.recommendation] : null;
  const realFindings = view.findings.filter((f) => f.severity !== "INFO");
  const infoFindings = view.findings.filter((f) => f.severity === "INFO");
  const actionable = view.status === "READY_FOR_REVIEW";
  const reviewElementIds = [...new Set([
    ...(view.roomReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
    ...(view.installationReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
    ...(view.resolutionReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
    ...(view.fovReview?.cameras.flatMap((camera) => camera.elementId ? [camera.elementId] : []) ?? []),
    ...(view.requiredAreaReview?.rooms.flatMap((room) => room.elementId ? [room.elementId] : []) ?? []),
  ])];
  const resolutionFailureElementIds = view.resolutionReview?.cameras.flatMap((camera) =>
    camera.status === "BELOW_MINIMUM" && camera.elementId ? [camera.elementId] : []
  ) ?? [];

  const locate = (f: SubmissionView["findings"][number]) => {
    if (f.x == null) return;
    setSelectedEl(null);
    setActiveFindingId(f.id);
    setFocus({ x: f.x!, y: f.y!, w: f.w!, h: f.h! });
    setFocusKey((k) => k + 1);
  };

  const locateCamera = (elementId: string) => {
    const element = view.elements.find((item) => item.id === elementId);
    if (!element) return;
    setActiveFindingId(null);
    setSelectedEl(element);
    setFocus({ x: element.x - 0.05, y: element.y - 0.05, w: element.w + 0.1, h: element.h + 0.1 });
    setFocusKey((key) => key + 1);
  };

  const approve = () => {
    setOverlay("approved");
    setTimeout(() => {
      startTransition(async () => {
        await decideAction({ submissionId: view.id, decision: "APPROVE" });
      });
    }, 1500);
  };

  return (
    <div className="animate-fade-up space-y-4 pb-24">
      {/* executive summary header */}
      <Card accent className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-sm font-bold text-gold-deep">{view.ref}</span>
              <StatusBadge status={view.status} />
              {view.version > 1 && (
                <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-bold text-gold">
                  REVISION V{view.version}
                </span>
              )}
              <RiskBadge risk={view.riskLevel} />
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-ink">{view.projectName}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="flex items-center gap-1.5"><Building2 className="size-3.5" /> {view.orgName} — {view.applicantName}</span>
              <span className="flex items-center gap-1.5"><MapPin className="size-3.5" /> {view.emirate} · {view.floor ?? "—"}</span>
              <span>{view.categoryLabel} · Group {view.group} ({view.retentionDays}-day retention)</span>
              <span>Submitted {fmtDateTime(view.submittedAt)}</span>
            </div>
            {rec && (
              <div className={cn("mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-white shadow-sm", rec.cls)}>
                {view.recommendation === "APPROVE" ? <BadgeCheck className="size-5" /> : <CircleAlert className="size-5" />}
                AI Recommendation: {rec.label}
              </div>
            )}
          </div>
          <div className="flex items-center gap-6">
            <Gauge value={view.complianceScore} label="Compliance" size={116} />
            <Gauge value={view.coverageScore} label="Coverage" size={116} />
            <div className="space-y-1.5 border-l border-line pl-6 text-center">
              <div className="text-3xl font-bold text-ink">{realFindings.length}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Findings</div>
              <div className="text-[11px] text-slate-400">
                {view.findings.filter((f) => f.severity === "CRITICAL").length} critical ·{" "}
                {view.findings.filter((f) => f.severity === "HIGH").length} high
              </div>
            </div>
          </div>
        </div>
        {view.summary && (
          <p className="mt-4 border-t border-line pt-4 text-[13px] leading-6 text-slate-600">{view.summary}</p>
        )}
      </Card>

      {/* decision already made */}
      {!actionable && view.decidedAt && (
        <div
          className={cn(
            "flex items-center justify-between rounded-xl border px-5 py-3.5 text-sm",
            view.status === "APPROVED" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"
          )}
        >
          <span className="font-semibold">
            {view.status === "APPROVED" ? "Approved" : view.status === "SUPERSEDED" ? "Superseded by a revision" : "Revision requested"} by {view.decidedBy} · {fmtDateTime(view.decidedAt)}
            {view.decisionComment ? ` — “${view.decisionComment}”` : ""}
          </span>
          <div className="flex gap-2">
            <a href={`/api/reports/${view.id}/compliance`} target="_blank" className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-gold">
              View Report
            </a>
            {view.status === "APPROVED" && (
              <a href={`/api/reports/${view.id}/certificate`} target="_blank" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
                Certificate
              </a>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
        {/* findings + checks */}
        <div className="space-y-4">
          <Card>
            <div className="border-b border-line px-5 py-3 text-sm font-bold text-ink">
              Findings Panel{" "}
              <span className="ml-1 text-xs font-medium text-slate-400">
                {realFindings.length} requiring attention · {infoFindings.length} informational
              </span>
            </div>
            {view.findings.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-9 text-center">
                <BadgeCheck className="size-8 text-emerald-600" />
                <div className="text-sm font-bold text-ink">All applicable checks passed</div>
                <div className="text-xs leading-5 text-slate-500">
                  The engineer can approve directly — no drawing review required.
                </div>
              </div>
            ) : (
              <div className="max-h-[430px] overflow-y-auto">
                {view.findings.map((f, i) => (
                  <button
                    key={f.id}
                    onClick={() => locate(f)}
                    className={cn(
                      "block w-full border-b border-line/60 px-5 py-3.5 text-left transition last:border-0 hover:bg-gold-soft/30",
                      activeFindingId === f.id && "bg-gold-soft/50"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex size-5.5 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-gold">
                        {i + 1}
                      </span>
                      <SeverityBadge severity={f.severity} />
                      <span className="font-mono text-[10px] font-bold text-slate-400">{f.code}</span>
                      {f.x != null && <Crosshair className="ml-auto size-3.5 text-slate-300" />}
                    </div>
                    <div className="mt-1.5 text-[13px] font-bold leading-4 text-ink">{f.title}</div>
                    <div className="mt-1 line-clamp-2 text-xs leading-4 text-slate-500">{f.description}</div>
                    <div className="mt-1.5 text-[11px] font-medium leading-4 text-gold-deep">→ {f.recommendation}</div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          {view.roomReview && (
            <RoomReviewPanel review={view.roomReview} onCameraClick={locateCamera} />
          )}
          {view.installationReview && (
            <InstallationReviewPanel review={view.installationReview} onCameraClick={locateCamera} />
          )}
          {view.resolutionReview && (
            <ResolutionReviewPanel review={view.resolutionReview} onCameraClick={locateCamera} />
          )}
          {view.fovReview && (
            <FovReviewPanel review={view.fovReview} onCameraClick={locateCamera} />
          )}
          {view.requiredAreaReview && (
            <RequiredAreaReviewPanel review={view.requiredAreaReview} onRoomClick={locateCamera} />
          )}

          {view.infoNotes.length > 0 && (
            <Card className="p-5">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">AI Observations</div>
              <ul className="space-y-2">
                {view.infoNotes.map((n) => (
                  <li key={n} className="flex items-start gap-2 text-xs leading-5 text-slate-600">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold" /> {n}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <SheetAnalytics
            stats={view.pageStats as unknown as SheetStats | null}
            masksPct={view.masksPct}
            floorLabel={view.floor}
          />

          <Card>
            <div className="border-b border-line px-5 py-3 text-sm font-bold text-ink">
              Compliance Checklist{" "}
              <span className="ml-1 text-xs font-medium text-slate-400">
                {view.checks.filter((c) => c.result === "PASS").length}/{view.checks.length} passed
              </span>
            </div>
            <div className="max-h-[380px] overflow-y-auto">
              {Object.entries(
                view.checks.reduce<Record<string, SubmissionView["checks"]>>((acc, c) => {
                  (acc[c.grp] ??= []).push(c);
                  return acc;
                }, {})
              ).map(([grp, checks]) => (
                <details key={grp} open={checks.some((c) => c.result === "FAIL")}>
                  <summary className="cursor-pointer bg-gold-soft/40 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-gold-deep hover:bg-gold-soft/70">
                    {CHECK_GROUP_LABEL[grp as keyof typeof CHECK_GROUP_LABEL] ?? grp} —{" "}
                    {checks.filter((c) => c.result === "PASS").length}/{checks.length}
                  </summary>
                  {checks.map((c) => (
                    <div key={c.checkId} className="flex items-start gap-2.5 border-b border-line/50 px-5 py-2.5">
                      <ResultBadge result={c.result} />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold leading-4 text-ink">{c.title}</div>
                        {c.detail && <div className="mt-0.5 text-[11px] leading-4 text-slate-500">{c.detail}</div>}
                      </div>
                      <span className="shrink-0 text-[9px] font-semibold text-slate-400">{c.clause}</span>
                    </div>
                  ))}
                </details>
              ))}
            </div>
          </Card>
        </div>

        {/* annotated drawing */}
        <div className="xl:sticky xl:top-24 xl:h-fit">
          {view.page ? (
            <DrawingViewer
              page={view.page}
              elements={view.elements}
              findings={view.findings}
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
              fullscreenNavigator
              className="h-[74vh]"
            />
          ) : (
            <Card className="p-10 text-center text-sm text-slate-500">
              Drawing assets are not stored for this archived record.
            </Card>
          )}
        </div>
      </div>

      {/* action bar */}
      {actionable && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 py-3.5 pl-72 pr-8 backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-500">
              {view.recommendation === "APPROVE"
                ? "AI recommends approval — the case can be closed from this screen."
                : "AI recommends returning this design for revision."}
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`/api/reports/${view.id}/compliance`}
                target="_blank"
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-gold"
              >
                <Download className="size-4" /> View Report
              </a>
              <button
                onClick={() => setRevisionOpen(true)}
                disabled={pending}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
              >
                <FileWarning className="size-4" /> Request Revision
              </button>
              <button
                onClick={approve}
                disabled={pending}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-4" />}
                Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {revisionOpen && (
        <RevisionModal
          view={view}
          onClose={() => setRevisionOpen(false)}
          onSent={() => setOverlay("revision")}
        />
      )}

      {/* decision success overlay */}
      {overlay && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-canvas/80 backdrop-blur-sm">
          <div className="animate-pop text-center">
            <div className="flex justify-center">
              <span
                className={cn(
                  "seal animate-seal bg-white/95 text-2xl shadow-2xl",
                  overlay === "approved" ? "text-emerald-600" : "text-amber-600"
                )}
              >
                {overlay === "approved" ? "Approved" : "Revision Requested"}
              </span>
            </div>
            <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-slate-200">
              <Loader2 className="size-4 animate-spin text-gold-bright" />
              {overlay === "approved"
                ? `Issuing approval certificate for ${view.ref} and notifying the applicant…`
                : `Sharing findings and recommendations with the applicant…`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RevisionModal({
  view,
  onClose,
  onSent,
}: {
  view: SubmissionView;
  onClose: () => void;
  onSent: () => void;
}) {
  const [comment, setComment] = useState(
    "Please address the coverage gaps identified by the AI analysis — the archive room and the material stores on this level require interior recognition coverage before approval."
  );
  const [pending, startTransition] = useTransition();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-lg animate-pop rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-bold text-ink">Request Revision — {view.ref}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100">
            <X className="size-5" />
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          The applicant receives the findings, recommendations and annotated drawing together with your comment.
        </p>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={4}
          className="mt-4 w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/20"
          placeholder="Optional comment to the applicant…"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
            Cancel
          </button>
          <button
            disabled={pending}
            onClick={() => {
              onClose();
              onSent();
              setTimeout(() => {
                startTransition(async () => {
                  await decideAction({ submissionId: view.id, decision: "REQUEST_REVISION", comment });
                });
              }, 1300);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2 text-sm font-bold text-white transition hover:bg-amber-600 disabled:opacity-50"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <FileWarning className="size-4" />}
            {pending ? "Sending…" : "Send Revision Request"}
          </button>
        </div>
      </div>
    </div>
  );
}
