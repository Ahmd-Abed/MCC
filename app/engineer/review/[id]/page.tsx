import { notFound } from "next/navigation";
import { buildSubmissionView } from "@/lib/serialize";
import { AnalysisTheater } from "@/components/theater";
import { ReviewWorkspace } from "@/components/review";

export const dynamic = "force-dynamic";
export const metadata = { title: "Application Review" };

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const view = await buildSubmissionView(id);
  if (!view) notFound();
  if (view.status === "UNDER_ANALYSIS" && view.runId && view.runRunning) {
    return <AnalysisTheater runId={view.runId} />;
  }
  return <ReviewWorkspace view={view} />;
}
