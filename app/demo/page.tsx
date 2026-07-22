import { redirect } from "next/navigation";
import { CheckCircle2, KeyRound, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { Card } from "@/components/ui";
import { ResetButton } from "@/components/demo-controls";
import { Shell } from "@/components/shell";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const { reset } = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [submissions, documents, findings] = await Promise.all([
    db.submission.count(),
    db.document.count(),
    db.finding.count(),
  ]);

  return (
    <Shell user={{ name: user.name, title: user.title, org: user.org?.name, role: user.role }}>
      <div className="mx-auto max-w-4xl animate-fade-up space-y-5">
        {reset && (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="size-5" /> Reset complete — the portal is ready for real submissions.
          </div>
        )}

        <Card accent className="p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <Sparkles className="size-4 text-gold-deep" /> Live MCC analysis
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Uploaded PDFs are analyzed by the MCC backend using seven configured checks. Scores, findings, risk, and recommendations are no longer generated from frontend scenarios.
          </p>
        </Card>

        <Card accent className="p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <KeyRound className="size-4 text-gold-deep" /> Demo personas
          </div>
          <div className="mt-3 grid gap-2.5 md:grid-cols-2 text-[13px]">
            <div className="rounded-lg bg-parchment px-3.5 py-2.5">
              <div className="font-semibold text-ink">Eng. Sara Al Mansoori — Applicant</div>
              <div className="font-mono text-xs text-slate-500">applicant@alnoor-demo.ae · Demo@2026</div>
            </div>
            <div className="rounded-lg bg-parchment px-3.5 py-2.5">
              <div className="font-semibold text-ink">Eng. Khalid Al Suwaidi — MCC Engineer</div>
              <div className="font-mono text-xs text-slate-500">engineer@mcc-demo.ae · Demo@2026</div>
            </div>
          </div>
        </Card>

        <Card className="flex items-center justify-between p-6">
          <div className="text-xs text-slate-500">
            {submissions} submissions · {documents} drawing package(s) · {findings} findings on record.
          </div>
          <ResetButton />
        </Card>
      </div>
    </Shell>
  );
}
