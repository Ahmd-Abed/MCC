import Link from "next/link";
import { Suspense } from "react";
import {
  Activity,
  ArrowRight,
  Award,
  BadgeCheck,
  Camera,
  CircleAlert,
  Download,
  FilePlus2,
  FileWarning,
  Hourglass,
  Landmark,
  RefreshCcw,
  ScanSearch,
  Send,
  TrendingUp,
} from "lucide-react";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { Card, Gauge, Stat, StatusBadge } from "@/components/ui";
import { ColumnChart, MetricRow } from "@/components/charts";
import { CountUp } from "@/components/motion";
import {
  ClauseBreakdownCard,
  ClauseBreakdownSkeleton,
  RecentActivityCard,
  RecentActivitySkeleton,
} from "@/components/dashboard-parts";
import {
  cn,
  fmtDuration,
  j,
  scoreColor,
  SEVERITY_META,
  timeAgo,
} from "@/lib/util";

export const metadata = { title: "Company Dashboard" };
export const dynamic = "force-dynamic";

export default async function ApplicantDashboard() {
  const user = (await getSessionUser())!;
  const orgId = user.orgId!;

  const subs = await db.submission.findMany({
    where: { orgId },
    orderBy: { submittedAt: "asc" },
    include: { run: { select: { resultsJson: true, status: true } } },
  });
  // NOTE: `notifications` and `clauseGroups` are intentionally NOT fetched
  // here — they are loaded inside their own Suspense-wrapped Server
  // Components (`RecentActivityCard`, `ClauseBreakdownCard`) so a slow
  // aggregate query cannot block the rest of the dashboard from streaming.

  // ── all figures below derive from this organisation's real submissions ──
  const total = subs.length;
  const analysing = subs.filter((s) => s.status === "UNDER_ANALYSIS");
  const awaiting = subs.filter((s) => s.status === "READY_FOR_REVIEW");
  const approved = subs.filter((s) => s.status === "APPROVED");
  const needsAction = subs.filter((s) => s.status === "REVISION_REQUESTED");
  const superseded = subs.filter((s) => s.status === "SUPERSEDED");
  const decided = approved.length + needsAction.length + superseded.length;
  const approvalRate =
    decided > 0 ? Math.round((approved.length / decided) * 100) : null;

  const scored = subs.filter((s) => s.complianceScore != null);
  const avgScore = scored.length
    ? Math.round(
        scored.reduce((a, s) => a + (s.complianceScore ?? 0), 0) /
          scored.length,
      )
    : null;

  const turnarounds = subs
    .filter((s) => s.decidedAt)
    .map((s) => (s.decidedAt!.getTime() - s.submittedAt.getTime()) / 1000);
  const avgTurnaround = turnarounds.length
    ? Math.round(turnarounds.reduce((a, b) => a + b, 0) / turnarounds.length)
    : null;

  const devicesReviewed = subs.reduce((a, s) => {
    const stats = j<{ stats?: { total?: number } }>(
      s.run?.resultsJson,
      {},
    ).stats;
    return a + (stats?.total ?? 0);
  }, 0);

  const sevRows = [
    {
      label: "Critical",
      value: subs.reduce((a, s) => a + s.fCritical, 0),
      color: SEVERITY_META.CRITICAL.bar,
    },
    {
      label: "High",
      value: subs.reduce((a, s) => a + s.fHigh, 0),
      color: SEVERITY_META.HIGH.bar,
    },
    {
      label: "Medium",
      value: subs.reduce((a, s) => a + s.fMedium, 0),
      color: SEVERITY_META.MEDIUM.bar,
    },
    {
      label: "Low",
      value: subs.reduce((a, s) => a + s.fLow, 0),
      color: SEVERITY_META.LOW.bar,
    },
  ];
  const hasFindings = sevRows.some((r) => r.value > 0);

  const scoreCols = scored.map((s) => ({
    label: s.ref.slice(-5),
    value: s.complianceScore!,
    color: scoreColor(s.complianceScore),
  }));

  const hour = new Date().getHours();
  const greet = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const statusLine =
    needsAction.length > 0
      ? `${needsAction.length} design${needsAction.length === 1 ? "" : "s"} need${needsAction.length === 1 ? "s" : ""} your action`
      : analysing.length + awaiting.length > 0
        ? `${analysing.length + awaiting.length} design${analysing.length + awaiting.length === 1 ? "" : "s"} with MCC now`
        : total > 0
          ? "all submissions are up to date"
          : "ready for your first smart submission";

  return (
    <div className="animate-fade-up space-y-5">
      {/* greeting hero */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-2xl font-bold tracking-tight text-ink">
            Good {greet}, {user.name.replace(/ Al .*$/, "")}
          </div>
          <div className="mt-0.5 text-sm text-slate-500">
            {today} ·{" "}
            <span className="flex-inline items-center gap-1.5">
              <Landmark className="mr-1 inline size-3.5 text-gold-deep" />
              {user.org?.name}
            </span>{" "}
            · <span className="font-semibold text-gold-deep">{statusLine}</span>
          </div>
        </div>
        <Link
          href="/applicant/new"
          className="inline-flex items-center gap-2 rounded-xl border border-mcc-red bg-transparent px-5 py-3 text-sm font-bold text-mcc-red shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-mcc-red hover:text-white hover:shadow-[0_10px_28px_rgba(200,18,46,0.22)] active:translate-y-0 active:shadow-sm"
        >
          <FilePlus2 className="size-4.5" /> New Surveillance Design Submission
        </Link>
      </div>

      {total === 0 ? (
        /* ── first-run onboarding ── */
        <Card accent className="p-10">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-gold-soft">
              <Send className="size-7 text-gold-deep" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight text-ink">
              Submit your first surveillance design
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
              Upload your engineering drawings and the AI platform interprets
              every sheet, analyses camera coverage and verifies it against the
              MCC Manual of Standards — in under a minute.
            </p>
            <div className="stagger mx-auto mt-8 grid max-w-xl grid-cols-1 gap-3 text-left md:grid-cols-3">
              {[
                { icon: <ScanSearch className="size-4.5" />, t: "1 · Upload", d: "PDF drawings — sheets, devices and zones are recognised automatically" },
                { icon: <Activity className="size-4.5" />, t: "2 · Smart Review", d: "Backend analysis of seven MCC checks, with evidence-based results" },
                { icon: <Award className="size-4.5" />, t: "3 · Decision", d: "MCC engineer validates — report and approval certificate issued" },
              ].map((s) => (
                <div
                  key={s.t}
                  className="rounded-xl border border-line bg-parchment/50 p-4"
                >
                  <div className="flex size-8 items-center justify-center rounded-lg bg-white text-gold-deep shadow-sm">
                    {s.icon}
                  </div>
                  <div className="mt-2.5 text-[13px] font-bold text-ink">
                    {s.t}
                  </div>
                  <div className="mt-1 text-xs leading-5 text-slate-500">
                    {s.d}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 text-[11px] text-slate-400">
              Your dashboard analytics — approval rate, compliance trends and
              MCC feedback — build up here from real submissions.
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* KPI row */}
          <div className="stagger grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Stat
              label="Designs Submitted"
              value={<CountUp value={total} />}
              sub="all through the portal"
              icon={<Send className="size-5" />}
            />
            <Stat
              label="With MCC Now"
              value={<CountUp value={analysing.length + awaiting.length} />}
              sub={`${analysing.length} analysing · ${awaiting.length} awaiting validation`}
              icon={<Hourglass className="size-5" />}
            />
            <Stat
              label="Approved"
              value={<CountUp value={approved.length} />}
              sub={
                approvalRate != null
                  ? `${approvalRate}% approval rate`
                  : "no decisions yet"
              }
              icon={<BadgeCheck className="size-5" />}
            />
            <Stat
              label="Needs Your Action"
              value={<CountUp value={needsAction.length} />}
              sub="returned for revision"
              icon={<FileWarning className="size-5" />}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            {/* requires action */}
            <Card accent className="xl:col-span-2">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <div className="text-sm font-bold text-ink">
                  Requires Your Action
                </div>
                <div className="text-xs text-slate-400">
                  {needsAction.length} returned for revision
                </div>
              </div>
              {needsAction.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                  <BadgeCheck className="size-8 text-emerald-600" />
                  <div className="text-sm font-bold text-ink">
                    All clear — nothing waiting on you
                  </div>
                  <div className="text-xs text-slate-500">
                    Designs returned by the MCC engineer will appear here with
                    their findings.
                  </div>
                </div>
              ) : (
                needsAction.map((s) => (
                  <div
                    key={s.id}
                    className="border-b border-line/60 px-5 py-4 last:border-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <Link
                            href={`/applicant/submissions/${s.id}`}
                            className="font-mono text-[12px] font-bold text-gold-deep hover:underline"
                          >
                            {s.ref}
                          </Link>
                          <span className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            <CircleAlert className="size-3" />
                            {s.fCritical + s.fHigh + s.fMedium + s.fLow}{" "}
                            findings · {s.fCritical} critical
                          </span>
                        </div>
                        <div className="mt-1 truncate text-[13px] font-semibold text-ink">
                          {s.projectName}
                        </div>
                        {s.decisionComment && (
                          <div className="mt-1.5 line-clamp-2 max-w-xl text-xs leading-4 text-slate-500">
                            <span className="font-semibold text-amber-800">
                              Engineer:
                            </span>{" "}
                            {s.decisionComment}
                          </div>
                        )}
                      </div>
                      <Link
                        href={`/applicant/submissions/${s.id}`}
                        className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-600"
                      >
                        <RefreshCcw className="size-3.5" /> Review & Resubmit
                      </Link>
                    </div>
                  </div>
                ))
              )}

              {/* pipeline */}
              <div className="border-t border-line bg-parchment/40 px-5 py-3.5">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Currently with MCC
                </div>
                {analysing.length + awaiting.length === 0 ? (
                  <div className="py-2 text-xs text-slate-400">
                    Nothing in review right now.
                  </div>
                ) : (
                  (() => {
                    const withMcc = [...analysing, ...awaiting];
                    const preview = withMcc.slice(0, 5);
                    const remaining = withMcc.length - preview.length;
                    return (
                      <div className="space-y-2">
                        {preview.map((s) => (
                          <Link
                            key={s.id}
                            href={`/applicant/submissions/${s.id}`}
                            className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition hover:bg-gold-soft/40"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={cn(
                                  "size-2 shrink-0 rounded-full",
                                  s.status === "UNDER_ANALYSIS"
                                    ? "animate-glow-pulse bg-violet-500"
                                    : "bg-blue-500",
                                )}
                              />
                              <span className="font-mono text-[11px] font-bold text-gold-deep">
                                {s.ref}
                              </span>
                              <span className="truncate text-xs text-slate-600">
                                {s.projectName}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2 text-[11px] text-slate-400">
                              {s.status === "UNDER_ANALYSIS"
                                ? "AI analysing…"
                                : `awaiting engineer · ${timeAgo(s.submittedAt)}`}
                              <StatusBadge status={s.status} />
                            </span>
                          </Link>
                        ))}
                        {remaining > 0 && (
                          <Link
                            href="/applicant/submissions"
                            className="mt-1 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-mcc-red transition hover:bg-mcc-red/5"
                          >
                            View {remaining} more{" "}
                            <ArrowRight className="size-3" />
                          </Link>
                        )}
                      </div>
                    );
                  })()
                )}
              </div>
            </Card>

            {/* design quality */}
            <Card accent className="p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
                <TrendingUp className="size-4 text-gold-deep" /> Design Quality
              </div>
              <div className="flex items-center justify-center py-1">
                <Gauge
                  value={avgScore}
                  label="Avg Compliance Score"
                  size={124}
                />
              </div>
              <div className="mt-2">
                <MetricRow
                  label="Approval rate"
                  value={approvalRate != null ? `${approvalRate}%` : "—"}
                  sub={
                    decided
                      ? `${approved.length}/${decided} decided`
                      : "no decisions yet"
                  }
                />
                <MetricRow
                  label="Avg decision turnaround"
                  value={
                    avgTurnaround != null ? fmtDuration(avgTurnaround) : "—"
                  }
                  sub="submission → decision"
                />
                <MetricRow
                  label="Devices interpreted by AI"
                  value={String(devicesReviewed)}
                  sub="across your submissions"
                />
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
            {/* score per submission */}
            <Card accent className="self-start p-5">
              <div className="mb-4 text-sm font-bold text-ink">
                Compliance Score by Submission
              </div>
              {scoreCols.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Scores appear once analyses complete.
                </div>
              ) : (
                <ColumnChart items={scoreCols.slice(-24)} height={140} />
              )}
            </Card>

            {/* what MCC flags — streams in independently */}
            <Suspense fallback={<ClauseBreakdownSkeleton />}>
              <ClauseBreakdownCard
                orgId={orgId}
                sevRows={sevRows}
                hasFindings={hasFindings}
              />
            </Suspense>

            {/* approvals & certificates + activity */}
            <div className="space-y-4">
              <Card accent>
                <div className="flex items-center gap-2 border-b border-line px-5 py-3 text-sm font-bold text-ink">
                  <Award className="size-4 text-gold-deep" /> Approvals &
                  Certificates
                </div>
                {approved.length === 0 ? (
                  <div className="px-5 py-6 text-center text-xs text-slate-400">
                    Approved designs and their certificates appear here.
                  </div>
                ) : (
                  approved
                    .slice(-4)
                    .reverse()
                    .map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-3 border-b border-line/60 px-5 py-2.5 last:border-0"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/applicant/submissions/${s.id}`}
                            className="font-mono text-[11px] font-bold text-gold-deep hover:underline"
                          >
                            {s.ref}
                          </Link>
                          <div className="truncate text-xs text-slate-600">
                            {s.projectName}
                          </div>
                        </div>
                        <a
                          href={`/api/reports/${s.id}/certificate`}
                          target="_blank"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <Download className="size-3" /> Certificate
                        </a>
                      </div>
                    ))
                )}
              </Card>

              {/* recent activity — notifications stream independently */}
              <Suspense fallback={<RecentActivitySkeleton />}>
                <RecentActivityCard userId={user.id} />
              </Suspense>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-line bg-white px-5 py-3 text-xs text-slate-400">
            <span className="flex items-center gap-2">
              <Camera className="size-3.5 text-gold-deep" />
              All figures are computed live from your organisation&apos;s
              submissions.
            </span>
            <Link
              href="/applicant/submissions"
              className="inline-flex items-center gap-1 font-semibold text-gold-deep hover:underline"
            >
              View all submissions <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
