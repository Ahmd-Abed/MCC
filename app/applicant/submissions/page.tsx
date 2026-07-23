import Link from "next/link";
import { ChevronRight, FilePlus2, FolderOpen } from "lucide-react";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { Card, EmptyState, StatusBadge } from "@/components/ui";
import { fmtDate, j, scoreColor } from "@/lib/util";

export const metadata = { title: "My Submissions" };
export const dynamic = "force-dynamic";

export default async function SubmissionsListPage() {
  const user = (await getSessionUser())!;
  const submissionsPath =
    user.role === "ENGINEER"
      ? "/engineer/submissions"
      : "/applicant/submissions";
  const newSubmissionPath =
    user.role === "ENGINEER" ? "/engineer/new" : "/applicant/new";
  const submissions = await db.submission.findMany({
    where:
      user.role === "ENGINEER"
        ? { applicantId: user.id }
        : { orgId: user.orgId! },
    orderBy: { submittedAt: "desc" },
    include: { run: { select: { resultsJson: true } } },
  });

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex items-center justify-between">
        <div className="text-sm text-slate-500">
          {submissions.length} submissions ·{" "}
          {submissions.filter((s) => s.status === "APPROVED").length} approved
        </div>
        <Link
          href={newSubmissionPath}
          className="inline-flex items-center gap-2 rounded-lg border border-mcc-red bg-transparent px-4 py-2.5 text-sm font-bold text-mcc-red shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-mcc-red hover:text-white hover:shadow-[0_8px_20px_rgba(200,18,46,0.2)] active:translate-y-0 active:shadow-sm"
        >
          <FilePlus2 className="size-4" /> New Surveillance Design Submission
        </Link>
      </div>

      {submissions.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="size-8" />}
          title="No submissions yet"
          sub="Start a new surveillance design submission to see the AI smart review in action."
        />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-parchment/70 text-left text-[11px] uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3 font-semibold">Reference</th>
                <th className="px-5 py-3 font-semibold">Project</th>
                <th className="px-5 py-3 font-semibold">Sheet</th>
                <th className="px-5 py-3 font-semibold">Submitted</th>
                <th className="px-5 py-3 font-semibold">Score</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-2 py-3" />
              </tr>
            </thead>
            <tbody className="stagger">
              {submissions.map((s) => {
                const floor = j<{ floor?: string }>(
                  s.run?.resultsJson,
                  {},
                ).floor;
                return (
                  <tr
                    key={s.id}
                    className="group border-b border-line/60 transition last:border-0 hover:bg-gold-soft/30"
                  >
                    <td className="px-5 py-3.5">
                      <Link
                        href={`${submissionsPath}/${s.id}`}
                        className="font-mono text-[13px] font-semibold text-gold-deep"
                      >
                        {s.ref}
                      </Link>
                      {s.version > 1 && (
                        <span className="ml-2 rounded bg-ink px-1.5 py-0.5 text-[10px] font-bold text-gold">
                          V{s.version}
                        </span>
                      )}
                    </td>
                    <td className="max-w-64 truncate px-5 py-3.5 font-medium text-ink">
                      {s.projectName}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {floor ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {fmtDate(s.submittedAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      {s.complianceScore != null ? (
                        <span className="flex items-center gap-2">
                          <span className="font-semibold tabular-nums text-ink">
                            {s.complianceScore}%
                          </span>
                          <span className="h-1 w-12 overflow-hidden rounded-full bg-slate-100">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${s.complianceScore}%`,
                                background: scoreColor(s.complianceScore),
                              }}
                            />
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="px-2 py-3.5">
                      <Link
                        href={`${submissionsPath}/${s.id}`}
                        aria-label="Open"
                      >
                        <ChevronRight className="size-4 text-slate-300 transition group-hover:text-gold-deep" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
