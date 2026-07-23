import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildSubmissionView } from "@/lib/serialize";
import { AnalysisTheater } from "@/components/theater";
import { SubmissionDetail } from "@/components/submission-detail";

export const dynamic = "force-dynamic";
export const metadata = { title: "Submission" };

export default async function EngineerSubmissionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = (await getSessionUser())!;
  const owner = await db.submission.findUnique({
    where: { id },
    select: { applicantId: true },
  });
  if (!owner) notFound();
  if (owner.applicantId !== user.id) redirect("/engineer/submissions");

  const view = await buildSubmissionView(id);
  if (!view) notFound();

  if (view.status === "UNDER_ANALYSIS" && view.runId && view.runRunning) {
    return <AnalysisTheater runId={view.runId} />;
  }
  return <SubmissionDetail view={view} />;
}
