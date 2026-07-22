import path from "path";
import { db, STORAGE } from "../db";
import { analyzeDrawingPdf, type FovReviewCamera, type InstallationReviewCamera, type RequiredAreaReviewRoom, type ResolutionReviewCamera, type RoomReviewCamera } from "../mcc";
import { j } from "../util";

export const STAGES = [
  { key: "upload", label: "Upload & Validation", ms: 200 },
  { key: "interpretation", label: "AI Drawing Interpretation", ms: 200 },
  { key: "coverage", label: "Coverage Analysis", ms: 200 },
  { key: "verification", label: "Compliance Verification", ms: 200 },
  { key: "report", label: "Report Generation", ms: 200 },
];

export async function getSetting(key: string, fallback: string) {
  const row = await db.setting.findUnique({ where: { key } });
  return row?.value ?? fallback;
}

export async function setSetting(key: string, value: string) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function allocateRef(): Promise<string> {
  const next = await db.$transaction(async (tx) => {
    const row = await tx.setting.upsert({
      where: { key: "nextRef" },
      create: { key: "nextRef", value: "148" },
      update: {},
    });
    const n = parseInt(row.value, 10);
    await tx.setting.update({ where: { key: "nextRef" }, data: { value: String(n + 1) } });
    return n;
  });
  return `MCC-DXB-2026-${String(next).padStart(5, "0")}`;
}

type ItemLite = {
  kind: string;
  metaJson: string | null;
};

function cameraStats(items: ItemLite[]) {
  const cameras = items.filter((item) => item.kind === "CAMERA");
  const byLevel: Record<string, number> = {};
  let withTags = 0;
  let hiRes = 0;
  let subRes = 0;
  let maxHeight = 0;

  for (const camera of cameras) {
    const meta = j<Record<string, unknown>>(camera.metaJson, {});
    const level = (meta.level as string) ?? "UNASSIGNED";
    byLevel[level] = (byLevel[level] ?? 0) + 1;
    if (meta.res) withTags++;
    const width = (meta.resW as number) ?? 0;
    const height = (meta.resH as number) ?? 0;
    if (width >= 2560 || height >= 1440) hiRes++;
    if (meta.res && width * Math.max(height, 1) < 1920 * 1080) subRes++;
    if (typeof meta.heightM === "number") maxHeight = Math.max(maxHeight, meta.heightM);
  }

  return { total: cameras.length, byLevel, withTags, hiRes, subRes, maxHeight };
}

function cameraId(value: string) {
  return value.toUpperCase().match(/CAM\s*-\s*\d+/)?.[0].replace(/\s/g, "") ?? value.trim().toUpperCase();
}

function roomKey(value: string | null | undefined) {
  return (value ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function resolutionSize(value: string | null) {
  const match = value?.match(/(\d{3,4})\D+(\d{3,4})/);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : null;
}

function fovEvidence(value: number | string | null) {
  const key = typeof value === "number"
    ? String(value)
    : (value ?? "").replace(/[\s_-]/g, "").toUpperCase();
  const known: Record<string, { type: string; colour: string }> = {
    "1": { type: "Detection", colour: "Blue" },
    DETECTION: { type: "Detection", colour: "Blue" },
    "2": { type: "Recognition", colour: "Green" },
    RECOGNITION: { type: "Recognition", colour: "Green" },
    "3": { type: "Identification", colour: "Red" },
    IDENTIFICATION: { type: "Identification", colour: "Red" },
    "6": { type: "Client Requirement", colour: "Separate category" },
    CLIENTREQUIREMENT: { type: "Client Requirement", colour: "Separate category" },
  };
  if (known[key]) return { ...known[key], status: "CONFIRMED" as const };
  if (!key || key === "0" || key === "UNKNOWN") {
    return { type: "Unknown", colour: null, status: "MISSING" as const };
  }
  return { type: String(value), colour: null, status: "MANUAL_REVIEW" as const };
}

/** Requests backend analysis for the selected PDF sheet and persists only its real AI results. */
export async function createRun(submissionId: string) {
  const submission = await db.submission.findUniqueOrThrow({
    where: { id: submissionId },
    include: { document: { include: { pages: true } } },
  });
  if (!submission.document) throw new Error("Submission has no PDF document");

  const pageIds = j<string[]>(submission.selectedPagesJson, []);
  const page = submission.document.pages.find((candidate) => pageIds.includes(candidate.id)) ??
    submission.document.pages[0];
  if (!page) throw new Error("Submission has no drawing page");

  const items = await db.extractedItem.findMany({ where: { pageId: page.id } });
  const masks = j<Record<string, { pct: number }>>(page.masksJson, {});
  const startedAt = Date.now();
  const drawing = await analyzeDrawingPdf(
    path.join(STORAGE, "uploads", `${submission.document.id}.pdf`),
    submission.document.filename,
    page.pageNo,
    submission.category
  );
  const analysis = drawing.analysis;
  const affectedCameraIds = (ruleId: string) => new Set(
    (analysis.ruleResults.find((rule) => rule.ruleId === ruleId)?.affectedCameraIds ?? []).map(cameraId)
  );
  const roomAffected = affectedCameraIds("MCC-GEN-26");
  const installationAffected = affectedCameraIds("MCC-GEN-27");
  const fovAffected = affectedCameraIds("MCC-GEN-28");
  const requiredAreaRule = analysis.ruleResults.find((rule) => rule.ruleId === "MCC-AREA-HC-01");
  const cameraElements = new Map(
    items
      .filter((item) => item.kind === "CAMERA")
      .map((item) => [cameraId(item.label), item])
  );
  const roomElements = items.filter((item) => item.kind === "ROOM" || item.kind === "ZONE");
  const requiredAreaRooms: RequiredAreaReviewRoom[] = (requiredAreaRule?.affectedRooms ?? []).map((room) => {
    const number = roomKey(room.roomNumber);
    const name = roomKey(room.roomName);
    const element = roomElements.find((item) =>
      number ? roomKey(item.code) === number : roomKey(item.label) === name
    );
    return {
      ...room,
      elementId: element?.id ?? null,
    };
  });
  const totalCameras = drawing.pages.reduce((total, drawingPage) => total + drawingPage.cameras.length, 0);
  const reviewCameras: RoomReviewCamera[] = drawing.pages.flatMap((drawingPage) =>
    drawingPage.cameras.flatMap((camera) => {
      if (!roomAffected.has(cameraId(camera.id))) return [];
      const issue = camera.issues.find((item) => item.ruleCode.startsWith("CAMERA-ROOM-"));
      const element = cameraElements.get(cameraId(camera.id));
      return [{
        cameraId: camera.id,
        elementId: element?.id ?? null,
        roomName: camera.roomName,
        roomNumber: camera.roomNumber,
        confidence: camera.roomAssociationConfidence,
        message: issue?.message ?? analysis.ruleResults.find((rule) => rule.ruleId === "MCC-GEN-26")?.detail ?? "Room or area association requires review.",
        x: element?.x ?? null,
        y: element?.y ?? null,
        w: element?.w ?? null,
        h: element?.h ?? null,
      }];
    })
  );
  const installationReviewCameras: InstallationReviewCamera[] = drawing.pages.flatMap((drawingPage) =>
    drawingPage.cameras.flatMap((camera) => {
      if (!installationAffected.has(cameraId(camera.id))) return [];
      const issues = camera.issues.filter((item) => !item.ruleCode.startsWith("CAMERA-ROOM-"));
      const element = cameraElements.get(cameraId(camera.id));
      const confidences = issues
        .map((issue) => issue.confidence)
        .filter((confidence): confidence is number => typeof confidence === "number");
      return [{
        cameraId: camera.id,
        elementId: element?.id ?? null,
        resolution: camera.resolution,
        mountingHeightMeters: camera.mountingHeightMeters,
        confidence: confidences.length > 0 ? Math.min(...confidences) : null,
        messages: issues.length > 0
          ? issues.map((issue) => issue.message)
          : [analysis.ruleResults.find((rule) => rule.ruleId === "MCC-GEN-27")?.detail ?? "Camera installation details require review."],
        x: element?.x ?? null,
        y: element?.y ?? null,
        w: element?.w ?? null,
        h: element?.h ?? null,
      }];
    })
  );
  const resolutionReviewCameras: ResolutionReviewCamera[] = drawing.pages.flatMap((drawingPage) =>
    drawingPage.cameras.flatMap((camera) => {
      const issues = camera.issues.filter((item) => item.ruleCode.startsWith("CAMERA-RESOLUTION-"));
      const size = resolutionSize(camera.resolution);
      const belowMinimum = size != null && (size.width < 1920 || size.height < 1080);
      if (!belowMinimum && issues.length === 0) return [];
      const element = cameraElements.get(cameraId(camera.id));
      const confidences = issues
        .map((issue) => issue.confidence)
        .filter((confidence): confidence is number => typeof confidence === "number");
      const messages = belowMinimum
        ? [`Resolution '${camera.resolution}' is below the required minimum of 1920x1080.`, ...issues.map((issue) => issue.message)]
        : issues.map((issue) => issue.message);
      return [{
        cameraId: camera.id,
        elementId: element?.id ?? null,
        resolution: camera.resolution,
        status: camera.resolution == null ? "MISSING" as const : belowMinimum ? "BELOW_MINIMUM" as const : "MANUAL_REVIEW" as const,
        confidence: confidences.length > 0 ? Math.min(...confidences) : null,
        messages,
        x: element?.x ?? null,
        y: element?.y ?? null,
        w: element?.w ?? null,
        h: element?.h ?? null,
      }];
    })
  );
  const fovReviewCameras: FovReviewCamera[] = drawing.pages.flatMap((drawingPage) =>
    drawingPage.cameras.flatMap((camera) => {
      if (!fovAffected.has(cameraId(camera.id))) return [];
      const evidence = fovEvidence(camera.type);
      const element = cameraElements.get(cameraId(camera.id));
      return [{
        cameraId: camera.id,
        elementId: element?.id ?? null,
        coverageType: evidence.type,
        expectedColour: evidence.colour,
        status: evidence.status === "CONFIRMED" ? "MANUAL_REVIEW" as const : evidence.status,
        message: evidence.status === "CONFIRMED"
          ? analysis.ruleResults.find((rule) => rule.ruleId === "MCC-GEN-28")?.detail ?? "FOV coverage colour requires review."
          : evidence.status === "MISSING"
          ? "No recognised FOV coverage colour is associated with this camera."
          : `Coverage type '${evidence.type}' is outside the standard MCC colour categories and requires manual review.`,
        x: element?.x ?? null,
        y: element?.y ?? null,
        w: element?.w ?? null,
        h: element?.h ?? null,
      }];
    })
  );

  const checkRows = analysis.ruleResults.map((rule, sort) => ({
    checkId: rule.ruleId,
    grp: rule.group,
    title: rule.title,
    clause: rule.clause,
    result: rule.status,
    detail: rule.detail,
    sort,
  }));
  const findingRows = analysis.ruleResults
    .filter((rule) => rule.status === "FAIL" || rule.status === "WARNING")
    .map((rule, sort) => {
      const location = rule.affectedRooms?.[0];
      return {
        code: rule.ruleId,
        severity: ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"].includes(rule.severity)
          ? rule.severity
          : rule.status === "FAIL" ? "HIGH" : "MEDIUM",
        title: rule.title,
        clause: rule.clause,
        description: rule.description || rule.detail,
        impact: rule.impact || "The drawing requires engineering review.",
        recommendation: rule.recommendation || "Review and update the drawing evidence.",
        pageId: page.id,
        x: location?.x ?? null,
        y: location?.y ?? null,
        w: location?.w ?? null,
        h: location?.h ?? null,
        sort,
      };
    });

  const results = {
    floor: page.floorLabel,
    summary: analysis.summary,
    infoNotes: analysis.infoNotes,
    compliance: analysis.complianceScore,
    coverage: analysis.coverageScore,
    risk: analysis.riskLevel,
    recommendation: analysis.recommendation,
    roomReview: {
      totalCameras,
      reliableCameras: Math.max(0, totalCameras - reviewCameras.length),
      cameras: reviewCameras,
    },
    installationReview: {
      totalCameras,
      completeCameras: Math.max(0, totalCameras - installationReviewCameras.length),
      cameras: installationReviewCameras,
    },
    resolutionReview: {
      totalCameras,
      passingCameras: Math.max(0, totalCameras - resolutionReviewCameras.length),
      cameras: resolutionReviewCameras,
    },
    fovReview: {
      totalCameras,
      confirmedCameras: Math.max(0, totalCameras - fovReviewCameras.length),
      cameras: fovReviewCameras,
    },
    requiredAreaReview: {
      totalRequiredAreas: requiredAreaRule?.requiredAreaCount ?? 0,
      coveredAreas: requiredAreaRule?.coveredRequiredAreaCount ?? 0,
      rooms: requiredAreaRooms,
    },
    stats: cameraStats(items),
    masksPct: masks,
    nElements: items.length,
    nChecks: checkRows.length,
    nFindings: findingRows.length,
    processingSeconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
  };
  const scenario = analysis.recommendation === "APPROVE"
    ? "COMPLIANT"
    : analysis.recommendation === "REQUEST_REVISION" ? "REVISION" : "UNKNOWN";

  return db.analysisRun.create({
    data: {
      submissionId,
      scenario,
      pageId: page.id,
      stagePlanJson: JSON.stringify(STAGES),
      resultsJson: JSON.stringify(results),
      findings: { create: findingRows },
      checks: { create: checkRows },
    },
  });
}

type StagePlan = { key: string; label: string; ms: number }[];

function progressOf(startedAt: Date, plan: StagePlan) {
  const elapsed = Date.now() - startedAt.getTime();
  const total = plan.reduce((sum, stage) => sum + stage.ms, 0);
  let accumulated = 0;
  let stageIdx = plan.length - 1;
  let stagePct = 1;

  for (let index = 0; index < plan.length; index++) {
    if (elapsed < accumulated + plan[index].ms) {
      stageIdx = index;
      stagePct = (elapsed - accumulated) / plan[index].ms;
      break;
    }
    accumulated += plan[index].ms;
  }

  const done = elapsed >= total;
  return {
    stageIdx: done ? plan.length - 1 : stageIdx,
    stagePct: done ? 1 : stagePct,
    overallPct: Math.min(1, elapsed / total),
    done,
  };
}

async function finalizeRun(runId: string) {
  const claimed = await db.analysisRun.updateMany({
    where: { id: runId, status: "RUNNING" },
    data: { status: "DONE", completedAt: new Date() },
  });
  if (claimed.count === 0) return;

  const run = await db.analysisRun.findUniqueOrThrow({
    where: { id: runId },
    include: { submission: { include: { org: true } }, findings: true },
  });
  const results = j<Record<string, unknown>>(run.resultsJson, {});
  const severityCount = (severity: string) =>
    run.findings.filter((finding) => finding.severity === severity).length;
  const compliance = typeof results.compliance === "number" ? results.compliance : null;
  const coverage = typeof results.coverage === "number" ? results.coverage : null;
  const recommendation = results.recommendation as string;

  await db.submission.update({
    where: { id: run.submissionId },
    data: {
      status: "READY_FOR_REVIEW",
      complianceScore: compliance,
      coverageScore: coverage,
      riskLevel: results.risk as string,
      recommendation,
      fCritical: severityCount("CRITICAL"),
      fHigh: severityCount("HIGH"),
      fMedium: severityCount("MEDIUM"),
      fLow: severityCount("LOW"),
      fInfo: severityCount("INFO"),
      processingSeconds: results.processingSeconds as number,
    },
  });
  await db.auditEvent.create({
    data: {
      submissionId: run.submissionId,
      actor: "AI Platform",
      action: "ANALYSIS_COMPLETED",
      detail: compliance == null
        ? `Automated scoring withheld — ${recommendation === "REQUEST_REVISION" ? "revision required" : "routed for manual review"}`
        : `Compliance ${compliance}% · ${results.risk} risk · ${
            recommendation === "APPROVE"
              ? "Recommended for approval"
              : recommendation === "REQUEST_REVISION"
                ? "Revision recommended"
                : "Manual review required"
          }`,
    },
  });

  if (!run.submission.isSeed) {
    const engineers = await db.user.findMany({ where: { role: "ENGINEER" } });
    const attention = recommendation !== "APPROVE";
    await db.notification.createMany({
      data: engineers.map((engineer) => ({
        userId: engineer.id,
        title: attention ? "Application Requires Attention" : "New Application Ready for Review",
        body: `${run.submission.ref} · ${run.submission.org.name} · ${results.floor as string} — ${
          attention ? `${run.findings.length} findings raised` : "recommended for approval"
        }`,
        href: `/engineer/review/${run.submissionId}`,
      })),
    });
  }
}

export async function runView(runId: string, full: boolean) {
  const run = await db.analysisRun.findUnique({
    where: { id: runId },
    include: {
      submission: true,
      findings: { orderBy: { sort: "asc" } },
      checks: { orderBy: { sort: "asc" } },
    },
  });
  if (!run) return null;

  const plan = j<StagePlan>(run.stagePlanJson, []);
  const progress = progressOf(run.startedAt, plan);
  if (progress.done && run.status === "RUNNING") await finalizeRun(run.id);

  const results = j<Record<string, unknown>>(run.resultsJson, {});
  const reveal = (stage: number, count: number) =>
    progress.stageIdx > stage || progress.done
      ? count
      : progress.stageIdx === stage ? Math.ceil(progress.stagePct * count) : 0;
  const brief = {
    runId: run.id,
    status: progress.done ? "DONE" : "RUNNING",
    done: progress.done,
    stageIdx: progress.stageIdx,
    stagePct: Math.round(progress.stagePct * 100) / 100,
    overallPct: Math.round(progress.overallPct * 100) / 100,
    revealElements: reveal(1, (results.nElements as number) ?? 0),
    revealCoverage: progress.done || progress.stageIdx >= 2
      ? progress.stageIdx === 2 ? progress.stagePct : 1
      : 0,
    revealChecks: reveal(3, (results.nChecks as number) ?? 0),
    revealFindings: reveal(3, (results.nFindings as number) ?? 0),
    scores: progress.done
      ? {
          compliance: results.compliance as number | null,
          coverage: results.coverage as number | null,
          risk: results.risk as string,
          recommendation: results.recommendation as string,
        }
      : null,
    submissionStatus: progress.done ? "READY_FOR_REVIEW" : run.submission.status,
  };
  if (!full) return brief;

  const page = run.pageId
    ? await db.drawingPage.findUnique({ where: { id: run.pageId } })
    : null;
  const items = page
    ? await db.extractedItem.findMany({ where: { pageId: page.id } })
    : [];
  items.sort((first, second) => first.y - second.y || first.x - second.x);

  return {
    ...brief,
    stages: plan.map((stage) => ({ key: stage.key, label: stage.label })),
    scenario: run.scenario,
    submission: {
      id: run.submission.id,
      ref: run.submission.ref,
      projectName: run.submission.projectName,
    },
    results: {
      floor: results.floor,
      summary: results.summary,
      infoNotes: results.infoNotes,
      stats: results.stats,
      masksPct: results.masksPct,
      compliance: results.compliance as number | null,
      coverage: results.coverage as number | null,
      risk: results.risk,
      recommendation: results.recommendation,
      roomReview: results.roomReview,
      installationReview: results.installationReview,
      resolutionReview: results.resolutionReview,
      fovReview: results.fovReview,
      requiredAreaReview: results.requiredAreaReview,
    },
    page: page
      ? {
          id: page.id,
          floorLabel: page.floorLabel,
          width: page.width,
          height: page.height,
          imageUrl: `/api/pages/${page.id}/asset?type=image`,
          thumbUrl: `/api/pages/${page.id}/asset?type=thumb`,
          masks: Object.fromEntries(
            Object.keys(j<Record<string, unknown>>(page.masksJson, {})).map((level) => [
              level,
              `/api/pages/${page.id}/asset?type=mask-${level.toLowerCase()}`,
            ])
          ),
        }
      : null,
    elements: items.map((item) => ({
      id: item.id,
      kind: item.kind,
      label: item.label,
      code: item.code,
      meta: j<Record<string, unknown>>(item.metaJson, {}),
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
    })),
    checks: run.checks.map((check) => ({
      checkId: check.checkId,
      grp: check.grp,
      title: check.title,
      clause: check.clause,
      result: check.result,
      detail: check.detail,
    })),
    findings: run.findings.map((finding) => ({
      id: finding.id,
      code: finding.code,
      severity: finding.severity,
      title: finding.title,
      clause: finding.clause,
      description: finding.description,
      impact: finding.impact,
      recommendation: finding.recommendation,
      x: finding.x,
      y: finding.y,
      w: finding.w,
      h: finding.h,
    })),
  };
}
