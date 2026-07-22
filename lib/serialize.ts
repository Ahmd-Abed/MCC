import { db } from "./db";
import { j } from "./util";
import { categoryById } from "./domain/categories";
import { runView } from "./pipeline/analyze";
import type { FovReviewSummary, InstallationReviewSummary, RequiredAreaReviewSummary, ResolutionReviewSummary, RoomReviewSummary } from "./mcc";

export type SubmissionView = NonNullable<Awaited<ReturnType<typeof buildSubmissionView>>>;

export async function buildSubmissionView(id: string) {
  const s0 = await db.submission.findUnique({ where: { id }, include: { run: true } });
  if (!s0) return null;
  // let a due analysis finalize before rendering
  if (s0.run && s0.run.status === "RUNNING") await runView(s0.run.id, false);

  const s = await db.submission.findUnique({
    where: { id },
    include: {
      org: true,
      run: {
        include: {
          findings: { orderBy: { sort: "asc" } },
          checks: { orderBy: { sort: "asc" } },
        },
      },
      document: { include: { pages: { orderBy: { pageNo: "asc" } } } },
      audits: { orderBy: { createdAt: "asc" } },
      parent: { select: { id: true, ref: true } },
      revisions: { select: { id: true, ref: true, status: true } },
    },
  });
  if (!s) return null;

  const cat = categoryById(s.category);
  const results = j<Record<string, unknown>>(s.run?.resultsJson ?? null, {});
  const pageIds = j<string[]>(s.selectedPagesJson, []);
  const page = s.document?.pages.find((p) => pageIds.includes(p.id)) ?? null;

  // previous-revision data for the compare view
  let parentCompare: {
    ref: string;
    complianceScore: number | null;
    coverageScore: number | null;
    findings: { id: string; code: string; severity: string; title: string; x: number | null; y: number | null; w: number | null; h: number | null }[];
    page: { id: string; floorLabel: string; width: number; height: number; imageUrl: string; thumbUrl: string; masks: Record<string, string> } | null;
  } | null = null;
  if (s.parentId) {
    const parent = await db.submission.findUnique({
      where: { id: s.parentId },
      include: { run: { include: { findings: { orderBy: { sort: "asc" } } } } },
    });
    if (parent) {
      const pPageIds = j<string[]>(parent.selectedPagesJson, []);
      const pPage = s.document?.pages.find((p) => pPageIds.includes(p.id)) ?? null;
      parentCompare = {
        ref: parent.ref,
        complianceScore: parent.complianceScore,
        coverageScore: parent.coverageScore,
        findings:
          parent.run?.findings.map((f) => ({
            id: f.id, code: f.code, severity: f.severity, title: f.title,
            x: f.x, y: f.y, w: f.w, h: f.h,
          })) ?? [],
        page: pPage
          ? {
              id: pPage.id,
              floorLabel: pPage.floorLabel,
              width: pPage.width,
              height: pPage.height,
              imageUrl: `/api/pages/${pPage.id}/asset?type=image`,
              thumbUrl: `/api/pages/${pPage.id}/asset?type=thumb`,
              masks: Object.fromEntries(
                Object.keys(j<Record<string, unknown>>(pPage.masksJson, {})).map((lvl) => [
                  lvl,
                  `/api/pages/${pPage.id}/asset?type=mask-${lvl.toLowerCase()}`,
                ])
              ) as Record<string, string>,
            }
          : null,
      };
    }
  }

  return {
    pageStats: page ? j<Record<string, unknown> | null>(page.statsJson, null) : null,
    masksPct: (results.masksPct as Record<string, { pct: number }>) ?? {},
    parentCompare,
    id: s.id,
    ref: s.ref,
    version: s.version,
    status: s.status,
    projectName: s.projectName,
    categoryLabel: cat.label,
    group: s.categoryGroup,
    retentionDays: s.retentionDays,
    emirate: s.emirate,
    description: s.description,
    applicantName: s.applicantName,
    orgName: s.org.name,
    submittedAt: s.submittedAt.toISOString(),
    decidedAt: s.decidedAt?.toISOString() ?? null,
    decidedBy: s.decidedBy,
    decisionComment: s.decisionComment,
    complianceScore: s.complianceScore,
    coverageScore: s.coverageScore,
    riskLevel: s.riskLevel,
    recommendation: s.recommendation,
    processingSeconds: s.processingSeconds,
    floor: (results.floor as string) ?? page?.floorLabel ?? null,
    summary: (results.summary as string) ?? null,
    infoNotes: (results.infoNotes as string[]) ?? [],
    roomReview: (results.roomReview as RoomReviewSummary | undefined) ?? null,
    installationReview: (results.installationReview as InstallationReviewSummary | undefined) ?? null,
    resolutionReview: (results.resolutionReview as ResolutionReviewSummary | undefined) ?? null,
    fovReview: (results.fovReview as FovReviewSummary | undefined) ?? null,
    requiredAreaReview: (results.requiredAreaReview as RequiredAreaReviewSummary | undefined) ?? null,
    runId: s.run?.id ?? null,
    runDone: s.run?.status === "DONE",
    runRunning: s.run?.status === "RUNNING",
    page: page
      ? {
          id: page.id,
          floorLabel: page.floorLabel,
          width: page.width,
          height: page.height,
          imageUrl: `/api/pages/${page.id}/asset?type=image`,
          thumbUrl: `/api/pages/${page.id}/asset?type=thumb`,
          masks: Object.fromEntries(
            Object.keys(j<Record<string, unknown>>(page.masksJson, {})).map((lvl) => [
              lvl,
              `/api/pages/${page.id}/asset?type=mask-${lvl.toLowerCase()}`,
            ])
          ) as Record<string, string>,
        }
      : null,
    elements: page
      ? (await db.extractedItem.findMany({ where: { pageId: page.id } }))
          .sort((a, b) => a.y - b.y || a.x - b.x)
          .map((i) => ({
            id: i.id,
            kind: i.kind,
            label: i.label,
            code: i.code,
            meta: j<Record<string, unknown>>(i.metaJson, {}),
            x: i.x,
            y: i.y,
            w: i.w,
            h: i.h,
          }))
      : [],
    findings:
      s.run?.findings.map((f) => ({
        id: f.id,
        code: f.code,
        severity: f.severity,
        title: f.title,
        clause: f.clause,
        description: f.description,
        impact: f.impact,
        recommendation: f.recommendation,
        x: f.x,
        y: f.y,
        w: f.w,
        h: f.h,
      })) ?? [],
    checks:
      s.run?.checks.map((c) => ({
        checkId: c.checkId,
        grp: c.grp,
        title: c.title,
        clause: c.clause,
        result: c.result,
        detail: c.detail,
      })) ?? [],
    audits: s.audits.map((a) => ({
      actor: a.actor,
      action: a.action,
      detail: a.detail,
      at: a.createdAt.toISOString(),
    })),
    parent: s.parent,
    child: s.revisions[0] ?? null,
    docPages:
      s.document?.pages.map((p) => {
        const st = j<{ cameras?: number }>(p.statsJson, {});
        return {
          id: p.id,
          pageNo: p.pageNo,
          floorLabel: p.floorLabel,
          camPrefix: p.camPrefix,
          cameraCount: st.cameras ?? 0,
          thumbUrl: `/api/pages/${p.id}/asset?type=thumb`,
        };
      }) ?? [],
  };
}
