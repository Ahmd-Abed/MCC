/**
 * Streaming subsections of the applicant dashboard.
 *
 * These live in their own file so they can be wrapped in `<Suspense>` from
 * `app/applicant/page.tsx`. Each async component owns its OWN database
 * query — a slow query (e.g. the `findings.groupBy` aggregation) no longer
 * blocks the rest of the page from streaming, and each card shows a
 * dedicated skeleton until its data resolves.
 *
 * All exports here are Server Components (no `"use client"`), so their
 * data fetches run on the server and the HTML streams down as it becomes
 * available.
 */
import Link from "next/link";
import { Activity } from "lucide-react";
import { db } from "@/lib/db";
import { Card } from "@/components/ui";
import { HBarBreakdown, type BarRow } from "@/components/charts";
import { timeAgo } from "@/lib/util";

const CLAUSE_COLORS = ["#8b0d20", "#c8122e", "#e63b52", "#f9b1bc"];

/** "What MCC Flags Most" — findings groupBy + severity totals from parent. */
export async function ClauseBreakdownCard({
  orgId,
  sevRows,
  hasFindings,
}: {
  orgId: string;
  sevRows: BarRow[];
  hasFindings: boolean;
}) {
  const clauseGroups = await db.finding.groupBy({
    by: ["clause"],
    where: { severity: { not: "INFO" }, run: { submission: { orgId } } },
    _count: { _all: true },
    orderBy: { _count: { clause: "desc" } },
    take: 4,
  });

  return (
    <Card accent className="self-start p-5">
      <div className="mb-1 text-sm font-bold text-ink">What MCC Flags Most</div>
      <div className="mb-4 text-[11px] text-slate-400">
        Recurring clauses across your findings — fix these at design time.
      </div>
      {!hasFindings ? (
        <div className="py-6 text-center text-xs text-slate-400">
          No findings raised against your designs yet. <br /> Clause statistics
          build up here.
        </div>
      ) : (
        <>
          <HBarBreakdown
            rows={clauseGroups.map((c, i) => ({
              label: c.clause,
              value: c._count._all,
              color:
                CLAUSE_COLORS[i] ?? CLAUSE_COLORS[CLAUSE_COLORS.length - 1],
            }))}
          />
          <div className="mt-4 border-t border-line pt-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Findings by severity
            </div>
            <HBarBreakdown rows={sevRows} />
          </div>
        </>
      )}
    </Card>
  );
}

/** Streaming placeholder mirroring `ClauseBreakdownCard` layout. */
export function ClauseBreakdownSkeleton() {
  return (
    <Card accent className="self-start p-5">
      <div className="skel h-4 w-40" />
      <div className="mt-1.5 skel h-3 w-56 max-w-full" />
      <div className="mt-4 space-y-3">
        {[85, 68, 52, 38].map((w, i) => (
          <div key={i} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="skel h-3 w-28" />
              <div className="skel h-3 w-6" />
            </div>
            <div className="skel h-2 rounded-full" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-2 border-t border-line pt-3">
        <div className="skel h-2.5 w-32" />
        {[72, 58, 44, 30].map((w, i) => (
          <div key={i} className="flex items-center justify-between gap-3">
            <div className="skel h-3 w-20 shrink-0" />
            <div className="skel h-2 rounded-full" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Recent Activity — latest 5 notifications for the current user. */
export async function RecentActivityCard({ userId }: { userId: string }) {
  const notifications = await db.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  return (
    <Card accent>
      <div className="flex items-center gap-2 border-b border-line px-5 py-3 text-sm font-bold text-ink">
        <Activity className="size-4 text-gold-deep" /> Recent Activity
      </div>
      {notifications.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-slate-400">
          Decisions and updates appear here.
        </div>
      ) : (
        notifications.map((n) => (
          <Link
            key={n.id}
            href={n.href ?? "#"}
            className="block border-b border-line/60 px-5 py-2.5 last:border-0 hover:bg-gold-soft/30"
          >
            <div className="text-xs font-semibold text-ink">{n.title}</div>
            <div className="truncate text-[11px] text-slate-500">{n.body}</div>
            <div className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-400">
              {timeAgo(n.createdAt)}
            </div>
          </Link>
        ))
      )}
    </Card>
  );
}

/** Streaming placeholder mirroring `RecentActivityCard` layout. */
export function RecentActivitySkeleton() {
  return (
    <Card accent>
      <div className="border-b border-line px-5 py-3">
        <div className="skel h-4 w-40" />
      </div>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="space-y-1.5 border-b border-line/60 px-5 py-2.5 last:border-0"
        >
          <div className="skel h-3 w-52 max-w-full" />
          <div className="skel h-3 w-72 max-w-full" />
          <div className="skel h-2 w-24" />
        </div>
      ))}
    </Card>
  );
}
