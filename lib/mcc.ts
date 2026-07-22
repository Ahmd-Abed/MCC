import fs from "fs/promises";

export type MccRuleResult = {
  ruleId: string;
  group: string;
  title: string;
  clause: string;
  status: "PASS" | "FAIL" | "WARNING" | "NA" | "INSUFFICIENT_EVIDENCE";
  detail: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
  description: string;
  impact: string;
  recommendation: string;
  affectedCameraIds: string[];
  requiredAreaCount: number;
  coveredRequiredAreaCount: number;
  affectedRooms: MccRequiredAreaReview[];
};

export type MccRequiredAreaReview = {
  pageNumber: number;
  floorCode: string | null;
  roomNumber: string | null;
  roomName: string;
  requirement: string;
  requiredCoverage: string;
  status: "MISSING_COVERAGE" | "INSUFFICIENT_LEVEL";
  reason: string;
  cameraIds: string[];
  confidence: number;
  x: number | null;
  y: number | null;
  w: number | null;
  h: number | null;
};

export type MccAnalysis = {
  complianceScore: number | null;
  coverageScore: number | null;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  recommendation: "APPROVE" | "REQUEST_REVISION" | "MANUAL_REVIEW";
  summary: string;
  infoNotes: string[];
  ruleResults: MccRuleResult[];
};

type MccCameraIssue = {
  ruleCode: string;
  message: string;
  confidence: number | null;
};

type MccCamera = {
  id: string;
  type: number | string | null;
  resolution: string | null;
  mountingHeightMeters: number | null;
  roomName: string | null;
  roomNumber: string | null;
  roomAssociationConfidence: number | null;
  issues: MccCameraIssue[];
};

export type MccDrawingResult = {
  analysis: MccAnalysis;
  pages: { cameras: MccCamera[] }[];
};

export type RoomReviewCamera = {
  cameraId: string;
  elementId: string | null;
  roomName: string | null;
  roomNumber: string | null;
  confidence: number | null;
  message: string;
  x: number | null;
  y: number | null;
  w: number | null;
  h: number | null;
};

export type RoomReviewSummary = {
  totalCameras: number;
  reliableCameras: number;
  cameras: RoomReviewCamera[];
};

export type InstallationReviewCamera = {
  cameraId: string;
  elementId: string | null;
  resolution: string | null;
  mountingHeightMeters: number | null;
  confidence: number | null;
  messages: string[];
  x: number | null;
  y: number | null;
  w: number | null;
  h: number | null;
};

export type InstallationReviewSummary = {
  totalCameras: number;
  completeCameras: number;
  cameras: InstallationReviewCamera[];
};

export type ResolutionReviewCamera = {
  cameraId: string;
  elementId: string | null;
  resolution: string | null;
  status: "BELOW_MINIMUM" | "MISSING" | "MANUAL_REVIEW";
  confidence: number | null;
  messages: string[];
  x: number | null;
  y: number | null;
  w: number | null;
  h: number | null;
};

export type ResolutionReviewSummary = {
  totalCameras: number;
  passingCameras: number;
  cameras: ResolutionReviewCamera[];
};

export type FovReviewCamera = {
  cameraId: string;
  elementId: string | null;
  coverageType: string;
  expectedColour: string | null;
  status: "MISSING" | "MANUAL_REVIEW";
  message: string;
  x: number | null;
  y: number | null;
  w: number | null;
  h: number | null;
};

export type FovReviewSummary = {
  totalCameras: number;
  confirmedCameras: number;
  cameras: FovReviewCamera[];
};

export type RequiredAreaReviewRoom = MccRequiredAreaReview & {
  elementId: string | null;
};

export type RequiredAreaReviewSummary = {
  totalRequiredAreas: number;
  coveredAreas: number;
  rooms: RequiredAreaReviewRoom[];
};

type DrawingResponse = {
  result?: { analysis?: MccAnalysis; pages?: { cameras: MccCamera[] }[] };
  isSuccess?: boolean;
  errorMessageEn?: string | null;
};

/** Sends the original PDF and tells the backend which page to analyze. */
export async function analyzeDrawingPdf(
  pdfPath: string,
  filename: string,
  pageNumber: number,
  categoryCode: string
): Promise<MccDrawingResult> {
  const configuredUrl = (process.env.MCC_API_BASE_URL ?? "http://localhost:5044").replace(/\/$/, "");
  const baseUrl = configuredUrl.endsWith("/api/v1") ? configuredUrl : `${configuredUrl}/api/v1`;
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    throw new Error(`Invalid PDF page ${pageNumber}.`);
  }

  const bytes = new Uint8Array(await fs.readFile(pdfPath));
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "application/pdf" }), filename);
  form.append("pageNumber", String(pageNumber));
  form.append("categoryCode", categoryCode);

  const response = await fetch(`${baseUrl}/drawings/analyze`, {
    method: "POST",
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(10 * 60 * 1000),
  });
  const payload = (await response.json()) as DrawingResponse;

  if (!response.ok || payload.isSuccess === false || !payload.result?.analysis) {
    throw new Error(payload.errorMessageEn || `MCC backend returned HTTP ${response.status}.`);
  }

  return {
    analysis: payload.result.analysis,
    pages: payload.result.pages ?? [],
  };
}
