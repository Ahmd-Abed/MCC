import Link from "next/link";
import {
  Activity,
  BadgeCheck,
  Bell,
  ClipboardList,
  Eye,
  FileWarning,
  Inbox,
  Timer,
} from "lucide-react";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { Card, Gauge, RecBadge, RiskBadge, Stat } from "@/components/ui";
import { ColumnChart, CompositionBar, HBarBreakdown, MetricRow } from "@/components/charts";
import { CountUp } from "@/components/motion";
import { QuickApprove } from "@/components/quick-approve";
import { fmtDuration, j, timeAgo, LEVEL_META, SEVERITY_META, cn } from "@/lib/util";

export const metadata = { title: "Engineer Dashboard" };
export const dynamic = "force-dynamic";

export default async function EngineerDashboard({
  searchParams,
}: {
  searchParams: Promise<{ decision?: string; ref?: string }>;
}) {
  const { decision, ref } = await searchParams;
  const user = (await getSessionUser())!;

  const [total, pending, approved, revisions] = await Promise.all([
    db.submission.count(),
    db.submission.count({ where: { status: "READY_FOR_REVIEW" } }),
    db.submission.count({ where: { status: "APPROVED" } }),
    db.submission.count({ where: { status: "REVISION_REQUESTED" } }),
  ]);
  const avg = await db.submission.aggregate({
    _avg: { complianceScore: true, processingSeconds: true },
    _sum: { fCritical: true, fHigh: true, fMedium: true, fLow: true, fInfo: true },
  });
  const [recApprove, recRevision, analysesCompleted] = await Promise.all([
    db.submission.count({ where: { recommendation: "APPROVE" } }),
    db.submission.count({ where: { recommendation: "REQUEST_REVISION" } }),
    db.analysisRun.count({ where: { status: "DONE" } }),
  ]);
  const queue = await db.submission.findMany({
    where: { status: "READY_FOR_REVIEW" },
    orderBy: { submittedAt: "asc" },
    include: { org: true, run: { select: { resultsJson: true } } },
  });
  const recent = await db.submission.findMany({
    orderBy: { updatedAt: "desc" },
    take: 7,
    include: { org: true },
  });
  const notifications = await db.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  // Package Intelligence — 100% computed from the ingested drawing package
  const sheets = await db.drawingPage.findMany({ orderBy: { pageNo: "asc" } });
  type SheetStat = { cameras?: number; byLevel?: Record<string, number> };
  const perFloor = sheets.map((p) => {
    const st = j<SheetStat>(p.statsJson, {});
    return { label: p.camPrefix ?? `P${p.pageNo}`, value: st.cameras ?? 0 };
  });
  const packageLevels: Record<string, number> = {};
  let packageCams = 0;
  for (const p of sheets) {
    const st = j<SheetStat>(p.statsJson, {});
    packageCams += st.cameras ?? 0;
    for (const [lvl, n] of Object.entries(st.byLevel ?? {})) {
      packageLevels[lvl] = (packageLevels[lvl] ?? 0) + n;
    }
  }
  const LEVEL_ORDER = ["IDENTIFICATION", "RECOGNITION", "DETECTION", "CLIENT", "UNASSIGNED"];
  const packageMix = LEVEL_ORDER.filter((l) => packageLevels[l]).map((l) => ({
    label: LEVEL_META[l]?.label ?? l,
    value: packageLevels[l],
    color: LEVEL_META[l]?.color ?? "#64748b",
  }));

  const hour = new Date().getHours();
  const greet = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const sev = avg._sum;
  const severityRows = [
    { label: "Critical", value: sev.fCritical ?? 0, color: SEVERITY_META.CRITICAL.bar },
    { label: "High", value: sev.fHigh ?? 0, color: SEVERITY_META.HIGH.bar },
    { label: "Medium", value: sev.fMedium ?? 0, color: SEVERITY_META.MEDIUM.bar },
    { label: "Low", value: sev.fLow ?? 0, color: SEVERITY_META.LOW.bar },
    { label: "Informational", value: sev.fInfo ?? 0, color: SEVERITY_META.INFO.bar },
  ];

  return (
    <div className="animate-fade-up space-y-5">
      {decision && (
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-xl border px-5 py-3.5 text-sm font-semibold",
            decision === "approved"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-800"
          )}
        >
          {decision === "approved" ? <BadgeCheck className="size-5" /> : <FileWarning className="size-5" />}
          {decision === "approved"
            ? `Application ${ref} approved — the applicant has been notified and the certificate issued.`
            : `Revision requested for ${ref} — findings and recommendations shared with the applicant.`}
        </div>
      )}

      {/* greeting */}
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-bold tracking-tight text-ink">
            Good {greet}, {user.name.replace(/ Al .*$/, "")}
          </div>
          <div className="mt-0.5 text-sm text-slate-500">
            {today} · <span className="font-semibold text-gold-deep">{pending} application{pending === 1 ? "" : "s"}</span> awaiting your review
          </div>
        </div>
      </div>

      {/* KPI row */}
      <div className="stagger grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Total Applications" value={<CountUp value={total} />} sub="submitted through the portal" icon={<ClipboardList className="size-5" />} />
        <Stat label="Pending Reviews" value={<CountUp value={pending} />} sub="awaiting engineer action" icon={<Inbox className="size-5" />} />
        <Stat label="Approved" value={<CountUp value={approved} />} sub={`${total ? Math.round((approved / total) * 100) : 0}% of all applications`} icon={<BadgeCheck className="size-5" />} />
        <Stat label="Revision Requests" value={<CountUp value={revisions} />} sub="returned for correction" icon={<FileWarning className="size-5" />} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* review queue */}
        <Card className="xl:col-span-2" accent>
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div className="text-sm font-bold text-ink">Review Queue</div>
            <div className="text-xs text-slate-400">{queue.length} applications awaiting action</div>
          </div>
          {queue.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">Queue is clear — nothing awaiting review.</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-2.5 font-semibold">Application</th>
                  <th className="px-3 py-2.5 font-semibold">Sheet</th>
                  <th className="px-3 py-2.5 font-semibold">Score</th>
                  <th className="px-3 py-2.5 font-semibold">Risk</th>
                  <th className="px-3 py-2.5 font-semibold">AI Recommendation</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((s) => {
                  const floor = j<{ floor?: string }>(s.run?.resultsJson, {}).floor;
                  return (
                    <tr key={s.id} className="border-b border-line/60 transition last:border-0 hover:bg-gold-soft/25">
                      <td className="px-5 py-3">
                        <Link href={`/engineer/review/${s.id}`} className="font-mono text-[12px] font-bold text-gold-deep hover:underline">
                          {s.ref}
                        </Link>
                        <div className="max-w-56 truncate text-xs font-medium text-ink">{s.projectName}</div>
                        <div className="text-[11px] text-slate-400">
                          {s.org.name} · {timeAgo(s.submittedAt)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600">{floor ?? "—"}</td>
                      <td className="px-3 py-3 text-sm font-bold tabular-nums text-ink">
                        {s.complianceScore != null ? `${s.complianceScore}%` : "—"}
                      </td>
                      <td className="px-3 py-3"><RiskBadge risk={s.riskLevel} /></td>
                      <td className="px-3 py-3">
                        <RecBadge rec={s.recommendation} />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/engineer/review/${s.id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-gold hover:text-gold-deep"
                          >
                            <Eye className="size-3" /> Review
                          </Link>
                          {s.recommendation === "APPROVE" && <QuickApprove submissionId={s.id} refNo={s.ref} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>

        {/* AI performance */}
        <Card accent className="p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
            <Activity className="size-4 text-gold-deep" /> AI Performance
          </div>
          <div className="flex items-center justify-center py-1">
            <Gauge
              value={avg._avg.complianceScore != null ? Math.round(avg._avg.complianceScore) : null}
              label="Avg Compliance Score"
              size={128}
            />
          </div>
          <div className="mt-2">
            <MetricRow
              label="Average processing time"
              value={analysesCompleted > 0 ? fmtDuration(Math.round(avg._avg.processingSeconds ?? 0)) : "—"}
              sub={analysesCompleted > 0 ? "per application" : "no analyses yet"}
            />
            <MetricRow label="Manual review baseline" value="6.5 days" sub="industry benchmark" />
            <MetricRow label="Analyses completed" value={String(analysesCompleted)} />
          </div>
        </Card>
      </div>

      {/* Package Intelligence — real data from the ingested drawing package */}
      {sheets.length > 0 && packageCams > 0 && (
        <Card accent className="p-5">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-ink">Package Intelligence — Regional Medical Reference Laboratory</div>
            <div className="text-[11px] text-slate-400">
              Computed from the drawing package · <span className="tnum">{sheets.length}</span> sheets ·{" "}
              <span className="tnum">{packageCams}</span> cameras recognised
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-[1.5fr_1fr]">
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Cameras scheduled per floor sheet
              </div>
              <ColumnChart items={perFloor} height={110} />
            </div>
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Package device mix by coverage level
              </div>
              <CompositionBar segments={packageMix} />
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* recommendation status */}
        <Card accent className="p-5">
          <div className="mb-4 text-sm font-bold text-ink">Recommendation Status</div>
          <HBarBreakdown
            rows={[
              { label: "Recommended for Approval", value: recApprove, color: "#059669" },
              { label: "Requires Revision", value: recRevision, color: "#d97706" },
              { label: "Under Review", value: pending, color: "#2563eb" },
            ]}
          />
        </Card>

        {/* findings by severity */}
        <Card accent className="p-5">
          <div className="mb-4 text-sm font-bold text-ink">Findings by Severity</div>
          <HBarBreakdown rows={severityRows} />
        </Card>

        {/* recent + notifications */}
        <div className="space-y-4">
          <Card accent>
            <div className="border-b border-line px-5 py-3 text-sm font-bold text-ink">Recent Applications</div>
            <div>
              {recent.length === 0 && (
                <div className="px-5 py-8 text-center text-xs text-slate-400">
                  No applications yet — this list fills as submissions arrive.
                </div>
              )}
              {recent.map((s) => (
                <Link
                  key={s.id}
                  href={`/engineer/review/${s.id}`}
                  className="flex items-center justify-between gap-2 border-b border-line/60 px-5 py-2.5 transition last:border-0 hover:bg-gold-soft/30"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] font-bold text-gold-deep">{s.ref}</span>
                    <div className="truncate text-xs text-slate-600">{s.projectName}</div>
                  </div>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                    style={{
                      background:
                        s.status === "APPROVED" ? "#d1fae5" : s.status === "REVISION_REQUESTED" ? "#fef3c7" : s.status === "READY_FOR_REVIEW" ? "#dbeafe" : "#f1f5f9",
                      color:
                        s.status === "APPROVED" ? "#065f46" : s.status === "REVISION_REQUESTED" ? "#92400e" : s.status === "READY_FOR_REVIEW" ? "#1e40af" : "#475569",
                    }}
                  >
                    {s.status.replaceAll("_", " ")}
                  </span>
                </Link>
              ))}
            </div>
          </Card>
          <Card accent>
            <div className="flex items-center gap-2 border-b border-line px-5 py-3 text-sm font-bold text-ink">
              <Bell className="size-4 text-gold-deep" /> Notifications
            </div>
            {notifications.length === 0 ? (
              <div className="px-5 py-6 text-center text-xs text-slate-400">All caught up.</div>
            ) : (
              notifications.map((n) => (
                <Link key={n.id} href={n.href ?? "#"} className="block border-b border-line/60 px-5 py-2.5 last:border-0 hover:bg-gold-soft/30">
                  <div className="text-xs font-semibold text-ink">{n.title}</div>
                  <div className="truncate text-[11px] text-slate-500">{n.body}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] uppercase tracking-wide text-slate-400">
                    <Timer className="size-3" /> {timeAgo(n.createdAt)}
                  </div>
                </Link>
              ))
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
