"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { Card, RecBadge, RiskBadge } from "./ui";
import { QuickApprove } from "./quick-approve";

export type ReviewQueueItem = {
  id: string;
  ref: string;
  projectName: string;
  organizationName: string;
  submittedAgo: string;
  floor: string | null;
  complianceScore: number | null;
  riskLevel: string | null;
  recommendation: string | null;
};

const PAGE_SIZE = 5;

export function ReviewQueue({ items }: { items: ReviewQueueItem[] }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleItems = items.slice(start, start + PAGE_SIZE);

  return (
    <Card accent>
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <div className="text-sm font-bold text-ink">Review Queue</div>
        <div className="text-xs text-slate-400">
          {items.length} applications awaiting action
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-400">
          Queue is clear — nothing awaiting review.
        </div>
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
            {visibleItems.map((item) => (
              <tr
                key={item.id}
                className="border-b border-line/60 transition last:border-0 hover:bg-gold-soft/25"
              >
                <td className="px-5 py-3">
                  <Link
                    href={`/engineer/review/${item.id}`}
                    className="font-mono text-[12px] font-bold text-gold-deep hover:underline"
                  >
                    {item.ref}
                  </Link>
                  <div className="max-w-56 truncate text-xs font-medium text-ink">
                    {item.projectName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {item.organizationName} · {item.submittedAgo}
                  </div>
                </td>
                <td className="px-3 py-3 text-xs text-slate-600">
                  {item.floor ?? "—"}
                </td>
                <td className="px-3 py-3 text-sm font-bold tabular-nums text-ink">
                  {item.complianceScore != null
                    ? `${item.complianceScore}%`
                    : "—"}
                </td>
                <td className="px-3 py-3">
                  <RiskBadge risk={item.riskLevel} />
                </td>
                <td className="px-3 py-3">
                  <RecBadge rec={item.recommendation} />
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <Link
                      href={`/engineer/review/${item.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-gold hover:text-gold-deep"
                    >
                      <Eye className="size-3" /> Review
                    </Link>
                    {item.recommendation === "APPROVE" && (
                      <QuickApprove
                        submissionId={item.id}
                        refNo={item.ref}
                      />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {items.length > PAGE_SIZE && (
        <div className="flex items-center justify-between border-t border-line bg-parchment/40 px-5 py-3">
          <div className="text-xs text-slate-500">
            Showing {start + 1}–{Math.min(start + PAGE_SIZE, items.length)} of{" "}
            {items.length}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-gold hover:text-gold-deep disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-300"
            >
              <ChevronLeft className="size-3.5" /> Previous
            </button>
            <span className="min-w-20 text-center text-xs font-semibold text-slate-500">
              Page {currentPage} of {pageCount}
            </span>
            <button
              type="button"
              disabled={currentPage === pageCount}
              onClick={() => setPage(currentPage + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-gold hover:text-gold-deep disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-300"
            >
              Next <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
