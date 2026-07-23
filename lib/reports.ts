import {
  PDFDocument,
  PDFFont,
  PDFPage,
  StandardFonts,
  rgb,
  type RGB,
} from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import fs from "fs";
import path from "path";
import { renderPage as renderPdfPage } from "./pipeline/poppler";
import { db, STORAGE } from "./db";

/** first-page PNG preview next to a generated PDF (best-effort) */
export async function ensurePdfThumb(pdfAbs: string): Promise<string | null> {
  const thumbAbs = pdfAbs.replace(/\.pdf$/, "-thumb.png");
  if (fs.existsSync(thumbAbs)) return thumbAbs;
  try {
    await renderPdfPage(
      pdfAbs,
      1,
      path.dirname(pdfAbs),
      path.basename(thumbAbs, ".png"),
      34,
    );
    return fs.existsSync(thumbAbs) ? thumbAbs : null;
  } catch {
    return null;
  }
}
import { j } from "./util";
import { categoryById } from "./domain/categories";
import { CHECK_GROUP_LABEL } from "./domain/checks";
import type { FovReviewSummary, InstallationReviewSummary, RequiredAreaReviewSummary, ResolutionReviewSummary, RoomReviewSummary } from "./mcc";

const GOLD = rgb(0.784, 0.071, 0.18);
const GOLD_DARK = rgb(0.549, 0.051, 0.126);
const INK = rgb(0.09, 0.11, 0.14);
const GREY = rgb(0.42, 0.45, 0.5);
const LIGHT = rgb(0.96, 0.95, 0.92);
const WHITE = rgb(1, 1, 1);
const BRAND_LOGO = path.join(
  process.cwd(),
  "public",
  "MCC_LOGO_Transparent.png",
);
const REPORT_TEMPLATE = path.join(process.cwd(), "lib", "reports.ts");

const SEV_COLOR: Record<string, RGB> = {
  CRITICAL: rgb(0.86, 0.15, 0.15),
  HIGH: rgb(0.92, 0.35, 0.05),
  MEDIUM: rgb(0.85, 0.47, 0.02),
  LOW: rgb(0.15, 0.39, 0.92),
  INFO: rgb(0.39, 0.45, 0.55),
};
const RES_COLOR: Record<string, RGB> = {
  PASS: rgb(0.02, 0.59, 0.41),
  FAIL: rgb(0.86, 0.15, 0.15),
  WARNING: rgb(0.85, 0.47, 0.02),
  NA: rgb(0.58, 0.64, 0.72),
  INFO: rgb(0.15, 0.39, 0.92),
};

/** map characters WinAnsi (StandardFonts) cannot encode */
const S = (t: string) =>
  (t ?? "")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/[✅⚠️✔☑]/g, "")
    .replace(/…/g, "...")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x00-\xFF–—×·°]/g, "");

function wrap(
  text: string,
  font: PDFFont,
  size: number,
  maxW: number,
): string[] {
  const words = S(text ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(t, size) > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

function chip(
  page: PDFPage,
  x: number,
  y: number,
  rawLabel: string,
  color: RGB,
  font: PDFFont,
) {
  const label = S(rawLabel);
  const w = font.widthOfTextAtSize(label, 7) + 10;
  page.drawRectangle({ x, y: y - 3, width: w, height: 13, color });
  page.drawText(label, { x: x + 5, y, size: 7, font, color: WHITE });
  return w;
}

async function loadSubmission(submissionId: string) {
  return db.submission.findUnique({
    where: { id: submissionId },
    include: {
      org: true,
      document: true,
      run: {
        include: {
          findings: { orderBy: { sort: "asc" } },
          checks: { orderBy: { sort: "asc" } },
        },
      },
    },
  });
}

async function qrPng(text: string) {
  return QRCode.toBuffer(text, {
    margin: 0,
    width: 256,
    color: { dark: "#141a22" },
  });
}

async function brandLogoPng() {
  return sharp(BRAND_LOGO)
    .resize({ width: 1200, withoutEnlargement: false })
    .png()
    .toBuffer();
}

function cachedReportIsCurrent(reportPath: string) {
  try {
    const generatedAt = fs.statSync(reportPath).mtimeMs;
    return (
      generatedAt >=
      Math.max(
        fs.statSync(BRAND_LOGO).mtimeMs,
        fs.statSync(REPORT_TEMPLATE).mtimeMs,
      )
    );
  } catch {
    return false;
  }
}

function footer(page: PDFPage, font: PDFFont, pageNo: number, ref: string) {
  const { width } = page.getSize();
  page.drawLine({
    start: { x: 40, y: 46 },
    end: { x: width - 40, y: 46 },
    thickness: 0.5,
    color: GOLD,
  });
  page.drawText(
    "MCC Smart Design Approval Platform — automated engineering review (demonstration build)",
    {
      x: 40,
      y: 34,
      size: 7,
      font,
      color: GREY,
    },
  );
  page.drawText(`${ref} · Page ${pageNo}`, {
    x: width - 130,
    y: 34,
    size: 7,
    font,
    color: GREY,
  });
}

export async function ensureComplianceReport(
  submissionId: string,
): Promise<string> {
  const existing = await db.report.findUnique({
    where: { submissionId_type: { submissionId, type: "COMPLIANCE" } },
  });
  if (existing && cachedReportIsCurrent(path.join(STORAGE, existing.path))) {
    return path.join(STORAGE, existing.path);
  }
  const s = await loadSubmission(submissionId);
  if (!s || !s.run) throw new Error("Submission or analysis not found");
  const results = j<Record<string, unknown>>(s.run.resultsJson, {});
  const roomReview =
    (results.roomReview as RoomReviewSummary | undefined) ?? null;
  const installationReview =
    (results.installationReview as InstallationReviewSummary | undefined) ??
    null;
  const resolutionReview =
    (results.resolutionReview as ResolutionReviewSummary | undefined) ?? null;
  const fovReview = (results.fovReview as FovReviewSummary | undefined) ?? null;
  const requiredAreaReview = (results.requiredAreaReview as RequiredAreaReviewSummary | undefined) ?? null;
  const cat = categoryById(s.category);
  const page0 = s.run.pageId
    ? await db.drawingPage.findUnique({ where: { id: s.run.pageId } })
    : null;

  const pdf = await PDFDocument.create();
  const helv = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const brand = await pdf.embedPng(await brandLogoPng());
  let pageNo = 0;
  const A4: [number, number] = [595.28, 841.89];

  const newPage = () => {
    const p = pdf.addPage(A4);
    pageNo++;
    footer(p, helv, pageNo, s.ref);
    return p;
  };

  // ── Cover ────────────────────────────────────────────────────────────────
  const cover = newPage();
  cover.drawRectangle({
    x: 0,
    y: 770,
    width: 595.28,
    height: 71.89,
    color: INK,
  });
  cover.drawRectangle({ x: 0, y: 766, width: 595.28, height: 4, color: GOLD });
  cover.drawRectangle({
    x: 493,
    y: 776,
    width: 62,
    height: 62,
    color: WHITE,
  });
  cover.drawImage(brand, { x: 497, y: 780, width: 54, height: 54 });
  cover.drawText("SMART DESIGN APPROVAL PLATFORM", {
    x: 40,
    y: 812,
    size: 11,
    font: bold,
    color: WHITE,
  });
  cover.drawText("AI-Assisted Surveillance Design Review", {
    x: 40,
    y: 796,
    size: 9,
    font: helv,
    color: WHITE,
  });
  cover.drawText("Automated engineering compliance report", {
    x: 40,
    y: 782,
    size: 8,
    font: helv,
    color: WHITE,
  });

  cover.drawText("Surveillance Design", {
    x: 40,
    y: 700,
    size: 30,
    font: bold,
    color: INK,
  });
  cover.drawText("Compliance Report", {
    x: 40,
    y: 666,
    size: 30,
    font: bold,
    color: INK,
  });
  cover.drawText(s.ref, {
    x: 40,
    y: 636,
    size: 14,
    font: bold,
    color: GOLD_DARK,
  });

  const meta: [string, string][] = [
    ["Project", s.projectName],
    ["Applicant", `${s.applicantName} — ${s.org.name}`],
    ["Entity category", cat.label],
    [
      "Grouping / retention",
      `Group ${cat.group} · ${cat.days}-day video storage`,
    ],
    ["Emirate", s.emirate],
    ["Reviewed sheet", (results.floor as string) ?? "—"],
    ["Submitted", s.submittedAt.toDateString()],
    ["Report generated", new Date().toDateString()],
    [
      "Reference standard",
      "MCC Manual of Standards for Surveillance Devices V2.0 (2023)",
    ],
  ];
  let y = 596;
  for (const [k, v] of meta) {
    cover.drawText(k.toUpperCase(), {
      x: 40,
      y,
      size: 7,
      font: bold,
      color: GREY,
    });
    for (const line of wrap(v, helv, 10, 380)) {
      cover.drawText(line, { x: 165, y, size: 10, font: helv, color: INK });
      y -= 13;
    }
    y -= 5;
  }

  // score band
  const boxes: [string, string, RGB][] = [
    [
      "COMPLIANCE SCORE",
      typeof results.compliance === "number" ? `${results.compliance}%` : "—",
      GOLD_DARK,
    ],
    [
      "COVERAGE SCORE",
      typeof results.coverage === "number" ? `${results.coverage}%` : "—",
      GOLD_DARK,
    ],
    [
      "RISK LEVEL",
      (results.risk as string) ?? "—",
      results.risk === "HIGH"
        ? SEV_COLOR.CRITICAL
        : results.risk === "MEDIUM"
          ? SEV_COLOR.MEDIUM
          : RES_COLOR.PASS,
    ],
    [
      "AI RECOMMENDATION",
      results.recommendation === "APPROVE"
        ? "APPROVE"
        : results.recommendation === "REQUEST_REVISION"
          ? "REVISION"
          : "MANUAL",
      results.recommendation === "APPROVE"
        ? RES_COLOR.PASS
        : results.recommendation === "REQUEST_REVISION"
          ? SEV_COLOR.MEDIUM
          : SEV_COLOR.INFO,
    ],
  ];
  let bx = 40;
  for (const [label, value, color] of boxes) {
    cover.drawRectangle({
      x: bx,
      y: y - 74,
      width: 122,
      height: 64,
      color: LIGHT,
    });
    cover.drawRectangle({
      x: bx,
      y: y - 74,
      width: 122,
      height: 3,
      color: GOLD,
    });
    cover.drawText(label, {
      x: bx + 10,
      y: y - 26,
      size: 6.5,
      font: bold,
      color: GREY,
    });
    cover.drawText(value, {
      x: bx + 10,
      y: y - 52,
      size: value.length > 8 ? 13 : 20,
      font: bold,
      color,
    });
    bx += 131;
  }
  y -= 100;

  cover.drawText("EXECUTIVE SUMMARY", {
    x: 40,
    y,
    size: 8,
    font: bold,
    color: GOLD_DARK,
  });
  y -= 16;
  for (const line of wrap((results.summary as string) ?? "", helv, 9.5, 515)) {
    cover.drawText(line, {
      x: 40,
      y,
      size: 9.5,
      font: helv,
      color: INK,
      lineHeight: 13,
    });
    y -= 13;
  }
  y -= 10;
  const sevCounts = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"].map(
    (sv) =>
      [sv, s.run!.findings.filter((f) => f.severity === sv).length] as const,
  );
  let cx = 40;
  for (const [sv, n] of sevCounts) {
    cx += chip(cover, cx, y, `${sv}: ${n}`, SEV_COLOR[sv], bold) + 6;
  }

  const qr = await pdf.embedPng(await qrPng(`MCC-VERIFY:${s.ref}`));
  cover.drawImage(qr, { x: 495, y: 60, width: 60, height: 60 });
  cover.drawText("Scan to verify submission", {
    x: 487,
    y: 52,
    size: 6.5,
    font: helv,
    color: GREY,
  });

  // ── Compliance checklist ────────────────────────────────────────────────
  let p = newPage();
  p.drawText("Compliance Verification Checklist", {
    x: 40,
    y: 790,
    size: 16,
    font: bold,
    color: INK,
  });
  p.drawText(
    "Checked against the MCC Manual of Standards for Surveillance Devices V2.0",
    { x: 40, y: 772, size: 8.5, font: helv, color: GREY },
  );
  y = 745;
  let lastGrp = "";
  for (const c of s.run.checks) {
    const detailLines = c.detail ? wrap(c.detail, helv, 8, 430) : [];
    const titleLines = wrap(c.title, bold, 9, 380);
    const blockH = 16 + titleLines.length * 11 + detailLines.length * 10;
    if (y - blockH < 70) {
      p = newPage();
      y = 780;
      lastGrp = "";
    }
    if (c.grp !== lastGrp) {
      lastGrp = c.grp;
      p.drawRectangle({
        x: 40,
        y: y - 4,
        width: 515,
        height: 16,
        color: LIGHT,
      });
      p.drawText(
        CHECK_GROUP_LABEL[c.grp as keyof typeof CHECK_GROUP_LABEL] ?? c.grp,
        { x: 46, y, size: 8.5, font: bold, color: GOLD_DARK },
      );
      y -= 24;
    }
    chip(p, 40, y, c.result, RES_COLOR[c.result] ?? GREY, bold);
    let ty = y;
    for (const line of titleLines) {
      p.drawText(line, { x: 110, y: ty, size: 9, font: bold, color: INK });
      ty -= 11;
    }
    p.drawText(S(c.clause), { x: 500, y, size: 7.5, font: helv, color: GREY });
    y = ty - 1;
    for (const line of detailLines) {
      p.drawText(line, { x: 110, y, size: 8, font: helv, color: GREY });
      y -= 10;
    }
    y -= 8;
  }

  // ── Room association review ────────────────────────────────────────────
  if (roomReview && roomReview.cameras.length > 0) {
    const drawReviewHeader = (continued = false) => {
      p = newPage();
      p.drawText(
        `Room & Area Name Validation${continued ? " (continued)" : ""}`,
        { x: 40, y: 790, size: 16, font: bold, color: INK },
      );
      if (!continued) {
        p.drawText(
          `${roomReview.reliableCameras} of ${roomReview.totalCameras} cameras have reliable room associations. ${roomReview.cameras.length} require manual review.`,
          { x: 40, y: 768, size: 9, font: helv, color: GREY },
        );
      }
      y = continued ? 755 : 735;
      p.drawRectangle({
        x: 40,
        y: y - 5,
        width: 515,
        height: 18,
        color: LIGHT,
      });
      p.drawText("CAMERA", { x: 46, y, size: 7, font: bold, color: GOLD_DARK });
      p.drawText("ROOM / AREA", {
        x: 125,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      p.drawText("CONFIDENCE", {
        x: 330,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      p.drawText("STATUS", {
        x: 420,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      y -= 24;
    };

    drawReviewHeader();
    for (const camera of roomReview.cameras) {
      if (y < 80) drawReviewHeader(true);
      const room = camera.roomName
        ? `${camera.roomNumber ? `${camera.roomNumber} - ` : ""}${camera.roomName}`
        : "Unassigned";
      const confidence =
        typeof camera.confidence === "number"
          ? `${Math.round(camera.confidence * 100)}%`
          : "-";
      p.drawText(S(camera.cameraId), {
        x: 46,
        y,
        size: 8.5,
        font: bold,
        color: INK,
      });
      p.drawText(wrap(room, helv, 8, 190)[0], {
        x: 125,
        y,
        size: 8,
        font: helv,
        color: INK,
      });
      p.drawText(confidence, { x: 330, y, size: 8, font: helv, color: INK });
      p.drawText("Manual review", {
        x: 420,
        y,
        size: 8,
        font: bold,
        color: SEV_COLOR.MEDIUM,
      });
      p.drawLine({
        start: { x: 40, y: y - 7 },
        end: { x: 555, y: y - 7 },
        thickness: 0.35,
        color: rgb(0.88, 0.86, 0.8),
      });
      y -= 23;
    }
    y -= 8;
    p.drawText("RECOMMENDATION", {
      x: 40,
      y,
      size: 7,
      font: bold,
      color: GREY,
    });
    y -= 12;
    for (const line of wrap(
      "Verify the room and area labels and confirm each listed camera association on the drawing.",
      helv,
      8.5,
      515,
    )) {
      p.drawText(line, { x: 40, y, size: 8.5, font: helv, color: INK });
      y -= 11;
    }
  }

  // Required-area coverage review
  if (requiredAreaReview && requiredAreaReview.rooms.length > 0) {
    const drawRequiredAreaHeader = (continued = false) => {
      p = newPage();
      p.drawText(`Required-Area Coverage Review${continued ? " (continued)" : ""}`, { x: 40, y: 790, size: 16, font: bold, color: INK });
      if (!continued) {
        p.drawText(
          `${requiredAreaReview.coveredAreas} of ${requiredAreaReview.totalRequiredAreas} MCC-required locations have confirmed camera coverage; ${requiredAreaReview.rooms.length} do not.`,
          { x: 40, y: 768, size: 9, font: helv, color: GREY }
        );
      }
      y = continued ? 755 : 735;
      p.drawRectangle({ x: 40, y: y - 5, width: 515, height: 18, color: LIGHT });
      p.drawText("LOCATION", { x: 46, y, size: 7, font: bold, color: GOLD_DARK });
      p.drawText("REQUIREMENT", { x: 285, y, size: 7, font: bold, color: GOLD_DARK });
      p.drawText("RESULT", { x: 445, y, size: 7, font: bold, color: GOLD_DARK });
      y -= 24;
    };

    drawRequiredAreaHeader();
    for (const room of requiredAreaReview.rooms) {
      const explanation = "No camera FOV is confirmed for this required location.";
      const explanationLines = wrap(explanation, helv, 7.5, 490).slice(0, 2);
      const rowHeight = 25 + explanationLines.length * 9;
      if (y - rowHeight < 65) drawRequiredAreaHeader(true);
      const location = `${room.roomNumber ? `${room.roomNumber} - ` : ""}${room.roomName}`;
      p.drawText(wrap(location, helv, 8, 225)[0], { x: 46, y, size: 8, font: helv, color: INK });
      p.drawText(S(room.requirement), { x: 285, y, size: 8, font: helv, color: INK });
      p.drawText("No coverage", { x: 445, y, size: 8, font: bold, color: SEV_COLOR.MEDIUM });
      let explanationY = y - 13;
      for (const line of explanationLines) {
        p.drawText(line, { x: 46, y: explanationY, size: 7.5, font: helv, color: GREY });
        explanationY -= 9;
      }
      p.drawLine({ start: { x: 40, y: y - rowHeight + 7 }, end: { x: 555, y: y - rowHeight + 7 }, thickness: 0.35, color: rgb(0.88, 0.86, 0.8) });
      y -= rowHeight;
    }
    y -= 8;
    p.drawText("RECOMMENDATION", { x: 40, y, size: 7, font: bold, color: GREY });
    y -= 12;
    for (const line of wrap("Add or redirect a camera FOV for each listed location. Entrance requirements apply to coverage of the doorway, not placement of a camera inside the room.", helv, 8.5, 515)) {
      p.drawText(line, { x: 40, y, size: 8.5, font: helv, color: INK });
      y -= 11;
    }
  }

  // Camera installation details review
  if (installationReview && installationReview.cameras.length > 0) {
    const drawInstallationHeader = (continued = false) => {
      p = newPage();
      p.drawText(
        `Camera Names & Installation Details${continued ? " (continued)" : ""}`,
        { x: 40, y: 790, size: 16, font: bold, color: INK },
      );
      if (!continued) {
        p.drawText(
          `${installationReview.completeCameras} of ${installationReview.totalCameras} cameras have complete, reliable installation details. ${installationReview.cameras.length} require manual review.`,
          { x: 40, y: 768, size: 9, font: helv, color: GREY },
        );
      }
      y = continued ? 755 : 735;
      p.drawRectangle({
        x: 40,
        y: y - 5,
        width: 515,
        height: 18,
        color: LIGHT,
      });
      p.drawText("CAMERA", { x: 46, y, size: 7, font: bold, color: GOLD_DARK });
      p.drawText("RESOLUTION", {
        x: 120,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      p.drawText("HEIGHT", {
        x: 210,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      p.drawText("CONFIDENCE", {
        x: 265,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      p.drawText("ISSUE", { x: 345, y, size: 7, font: bold, color: GOLD_DARK });
      y -= 24;
    };

    drawInstallationHeader();
    for (const camera of installationReview.cameras) {
      const issueLines = wrap(camera.messages.join(" "), helv, 7.5, 205).slice(
        0,
        2,
      );
      const rowHeight = Math.max(23, issueLines.length * 9 + 9);
      if (y - rowHeight < 65) drawInstallationHeader(true);
      const confidence =
        typeof camera.confidence === "number"
          ? `${Math.round(camera.confidence * 100)}%`
          : "-";
      p.drawText(S(camera.cameraId), {
        x: 46,
        y,
        size: 8.5,
        font: bold,
        color: INK,
      });
      p.drawText(S(camera.resolution ?? "Missing"), {
        x: 120,
        y,
        size: 8,
        font: helv,
        color: INK,
      });
      p.drawText(
        camera.mountingHeightMeters == null
          ? "Missing"
          : `${camera.mountingHeightMeters} m`,
        { x: 210, y, size: 8, font: helv, color: INK },
      );
      p.drawText(confidence, { x: 265, y, size: 8, font: helv, color: INK });
      issueLines.forEach((line, index) =>
        p.drawText(line, {
          x: 345,
          y: y - index * 9,
          size: 7.5,
          font: helv,
          color: SEV_COLOR.MEDIUM,
        }),
      );
      p.drawLine({
        start: { x: 40, y: y - rowHeight + 8 },
        end: { x: 555, y: y - rowHeight + 8 },
        thickness: 0.35,
        color: rgb(0.88, 0.86, 0.8),
      });
      y -= rowHeight;
    }
  }

  // FOV coverage colour review
  if (fovReview && fovReview.cameras.length > 0) {
    const drawFovHeader = (continued = false) => {
      p = newPage();
      p.drawText(`FOV Coverage Colours${continued ? " (continued)" : ""}`, {
        x: 40,
        y: 790,
        size: 16,
        font: bold,
        color: INK,
      });
      if (!continued) {
        p.drawText(
          `${fovReview.confirmedCameras} of ${fovReview.totalCameras} cameras have a recognised FOV colour category. ${fovReview.cameras.length} require attention.`,
          { x: 40, y: 768, size: 9, font: helv, color: GREY },
        );
      }
      y = continued ? 755 : 735;
      p.drawRectangle({
        x: 40,
        y: y - 5,
        width: 515,
        height: 18,
        color: LIGHT,
      });
      p.drawText("CAMERA", { x: 46, y, size: 7, font: bold, color: GOLD_DARK });
      p.drawText("COVERAGE TYPE", {
        x: 145,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      p.drawText("EXPECTED COLOUR", {
        x: 295,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      p.drawText("STATUS", {
        x: 435,
        y,
        size: 7,
        font: bold,
        color: GOLD_DARK,
      });
      y -= 24;
    };

    drawFovHeader();
    for (const camera of fovReview.cameras) {
      if (y < 80) drawFovHeader(true);
      p.drawText(S(camera.cameraId), {
        x: 46,
        y,
        size: 8.5,
        font: bold,
        color: INK,
      });
      p.drawText(S(camera.coverageType), {
        x: 145,
        y,
        size: 8,
        font: helv,
        color: INK,
      });
      p.drawText(S(camera.expectedColour ?? "Not detected"), {
        x: 295,
        y,
        size: 8,
        font: helv,
        color: INK,
      });
      p.drawText(camera.status === "MISSING" ? "Missing" : "Manual review", {
        x: 435,
        y,
        size: 8,
        font: bold,
        color: SEV_COLOR.MEDIUM,
      });
      p.drawLine({
        start: { x: 40, y: y - 7 },
        end: { x: 555, y: y - 7 },
        thickness: 0.35,
        color: rgb(0.88, 0.86, 0.8),
      });
      y -= 23;
    }
  }

  // Minimum resolution review
  if (resolutionReview && resolutionReview.cameras.length > 0) {
    p = newPage();
    p.drawText("Minimum 1920x1080 Resolution", {
      x: 40,
      y: 790,
      size: 16,
      font: bold,
      color: INK,
    });
    p.drawText(
      `${resolutionReview.passingCameras} of ${resolutionReview.totalCameras} cameras have confirmed compliant resolution. ${resolutionReview.cameras.length} require attention.`,
      { x: 40, y: 768, size: 9, font: helv, color: GREY },
    );
    y = 735;
    p.drawRectangle({ x: 40, y: y - 5, width: 515, height: 18, color: LIGHT });
    p.drawText("CAMERA", { x: 46, y, size: 7, font: bold, color: GOLD_DARK });
    p.drawText("EXTRACTED RESOLUTION", {
      x: 130,
      y,
      size: 7,
      font: bold,
      color: GOLD_DARK,
    });
    p.drawText("REQUIRED", {
      x: 275,
      y,
      size: 7,
      font: bold,
      color: GOLD_DARK,
    });
    p.drawText("CONFIDENCE", {
      x: 365,
      y,
      size: 7,
      font: bold,
      color: GOLD_DARK,
    });
    p.drawText("STATUS", { x: 455, y, size: 7, font: bold, color: GOLD_DARK });
    y -= 24;
    for (const camera of resolutionReview.cameras) {
      const confidence =
        typeof camera.confidence === "number"
          ? `${Math.round(camera.confidence * 100)}%`
          : "-";
      const failed = camera.status === "BELOW_MINIMUM";
      p.drawText(S(camera.cameraId), {
        x: 46,
        y,
        size: 8.5,
        font: bold,
        color: INK,
      });
      p.drawText(S(camera.resolution ?? "Missing"), {
        x: 130,
        y,
        size: 8,
        font: helv,
        color: INK,
      });
      p.drawText("1920x1080", { x: 275, y, size: 8, font: helv, color: INK });
      p.drawText(confidence, { x: 365, y, size: 8, font: helv, color: INK });
      p.drawText(failed ? "Below minimum" : "Manual review", {
        x: 455,
        y,
        size: 7.5,
        font: bold,
        color: failed ? SEV_COLOR.CRITICAL : SEV_COLOR.MEDIUM,
      });
      p.drawLine({
        start: { x: 40, y: y - 7 },
        end: { x: 555, y: y - 7 },
        thickness: 0.35,
        color: rgb(0.88, 0.86, 0.8),
      });
      y -= 23;
    }
  }

  // ── Findings ────────────────────────────────────────────────────────────
  const findings = s.run.findings;
  if (findings.length) {
    p = newPage();
    p.drawText("Findings & Recommendations", {
      x: 40,
      y: 790,
      size: 16,
      font: bold,
      color: INK,
    });
    y = 760;
    const imgAbs = page0 ? path.join(STORAGE, page0.imagePath) : null;
    for (const f of findings) {
      const desc = wrap(f.description, helv, 8.5, 320);
      const impact = wrap(f.impact, helv, 8.5, 320);
      const reco = wrap(f.recommendation, helv, 8.5, 320);
      const blockH =
        46 + (desc.length + impact.length + reco.length) * 10.5 + 36;
      const imgH = 118;
      const needed = Math.max(blockH, imgH + 30);
      if (y - needed < 70) {
        p = newPage();
        y = 780;
      }
      chip(p, 40, y, f.severity, SEV_COLOR[f.severity] ?? GREY, bold);
      p.drawText(S(`${f.code} — ${f.title}`), {
        x: 40,
        y: y - 18,
        size: 10.5,
        font: bold,
        color: INK,
      });
      p.drawText(S(f.clause), {
        x: 40,
        y: y - 31,
        size: 7.5,
        font: helv,
        color: GOLD_DARK,
      });
      let ty = y - 47;
      const section = (label: string, lines: string[]) => {
        p.drawText(label, { x: 40, y: ty, size: 7, font: bold, color: GREY });
        ty -= 10.5;
        for (const line of lines) {
          p.drawText(line, { x: 40, y: ty, size: 8.5, font: helv, color: INK });
          ty -= 10.5;
        }
        ty -= 4;
      };
      section("DESCRIPTION", desc);
      section("IMPACT", impact);
      section("RECOMMENDED CORRECTIVE ACTION", reco);

      if (
        imgAbs &&
        page0 &&
        f.x != null &&
        f.y != null &&
        f.w != null &&
        f.h != null
      ) {
        try {
          const mX = 0.65,
            mY = 0.65;
          const left = Math.max(0, Math.round((f.x - f.w * mX) * page0.width));
          const top = Math.max(0, Math.round((f.y - f.h * mY) * page0.height));
          const cw = Math.min(
            page0.width - left,
            Math.round(f.w * (1 + 2 * mX) * page0.width),
          );
          const ch = Math.min(
            page0.height - top,
            Math.round(f.h * (1 + 2 * mY) * page0.height),
          );
          const snip = await sharp(imgAbs)
            .extract({ left, top, width: cw, height: ch })
            .resize(480)
            .png()
            .toBuffer();
          const img = await pdf.embedPng(snip);
          const drawW = 165;
          const drawH = Math.min(imgH, (img.height / img.width) * drawW);
          p.drawImage(img, {
            x: 390,
            y: y - 20 - drawH,
            width: drawW,
            height: drawH,
          });
          p.drawRectangle({
            x: 390,
            y: y - 20 - drawH,
            width: drawW,
            height: drawH,
            borderColor: SEV_COLOR[f.severity] ?? GREY,
            borderWidth: 1,
          });
        } catch {
          // snippet is decorative — never fail the report over it
        }
      }
      y -= needed;
      p.drawLine({
        start: { x: 40, y: y + 10 },
        end: { x: 555, y: y + 10 },
        thickness: 0.4,
        color: rgb(0.88, 0.86, 0.8),
      });
    }
  }

  // ── Annotated sheet ─────────────────────────────────────────────────────
  if (page0) {
    const land = pdf.addPage([841.89, 595.28]);
    pageNo++;
    footer(land, helv, pageNo, s.ref);
    land.drawText(`Annotated Drawing — ${page0.floorLabel}`, {
      x: 40,
      y: 560,
      size: 14,
      font: bold,
      color: INK,
    });
    try {
      const buf = await sharp(path.join(STORAGE, page0.imagePath))
        .resize(1600)
        .png()
        .toBuffer();
      const img = await pdf.embedPng(buf);
      const maxW = 761,
        maxH = 470;
      const scale = Math.min(maxW / img.width, maxH / img.height);
      const w = img.width * scale,
        h = img.height * scale;
      const ox = 40,
        oy = 70;
      land.drawImage(img, { x: ox, y: oy, width: w, height: h });
      land.drawRectangle({
        x: ox,
        y: oy,
        width: w,
        height: h,
        borderColor: GREY,
        borderWidth: 0.6,
      });
      findings.forEach((f, i) => {
        if (f.x == null || f.y == null || f.w == null || f.h == null) return;
        const rx = ox + f.x * w;
        const ry = oy + h - (f.y + f.h) * h;
        land.drawRectangle({
          x: rx,
          y: ry,
          width: f.w * w,
          height: f.h * h,
          borderColor: SEV_COLOR[f.severity] ?? GREY,
          borderWidth: 1.4,
        });
        land.drawCircle({
          x: rx,
          y: ry + f.h * h,
          size: 8,
          color: SEV_COLOR[f.severity] ?? GREY,
        });
        land.drawText(String(i + 1), {
          x: rx - 2.4,
          y: ry + f.h * h - 3,
          size: 8,
          font: bold,
          color: WHITE,
        });
      });
      const warningCameras = new Map(
        [
          ...(roomReview?.cameras ?? []),
          ...(installationReview?.cameras ?? []),
          ...(resolutionReview?.cameras ?? []),
          ...(fovReview?.cameras ?? []),
        ].map(
          (camera) => [camera.elementId ?? camera.cameraId, camera] as const,
        ),
      );
      const resolutionFailures = new Set(
        resolutionReview?.cameras
          .filter((camera) => camera.status === "BELOW_MINIMUM")
          .map((camera) => camera.elementId ?? camera.cameraId) ?? [],
      );
      warningCameras.forEach((camera) => {
        if (
          camera.x == null ||
          camera.y == null ||
          camera.w == null ||
          camera.h == null
        )
          return;
        const cx = ox + (camera.x + camera.w / 2) * w;
        const cy = oy + h - (camera.y + camera.h / 2) * h;
        const color = resolutionFailures.has(
          camera.elementId ?? camera.cameraId,
        )
          ? SEV_COLOR.CRITICAL
          : SEV_COLOR.MEDIUM;
        land.drawCircle({
          x: cx,
          y: cy,
          size: 7,
          color,
          borderColor: WHITE,
          borderWidth: 1,
        });
        land.drawText("!", {
          x: cx - 1.2,
          y: cy - 3,
          size: 8,
          font: bold,
          color: WHITE,
        });
      });
    } catch {
      land.drawText("Drawing image unavailable.", {
        x: 40,
        y: 300,
        size: 10,
        font: helv,
        color: GREY,
      });
    }
  }

  const bytes = await pdf.save();
  const rel = path.join("reports", `${s.ref}-compliance-report.pdf`);
  const abs = path.join(STORAGE, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, bytes);
  await ensurePdfThumb(abs);
  await db.report.upsert({
    where: { submissionId_type: { submissionId, type: "COMPLIANCE" } },
    create: { submissionId, type: "COMPLIANCE", path: rel },
    update: { path: rel },
  });
  return abs;
}

export async function ensureCertificate(submissionId: string): Promise<string> {
  const existing = await db.report.findUnique({
    where: { submissionId_type: { submissionId, type: "CERTIFICATE" } },
  });
  if (existing && cachedReportIsCurrent(path.join(STORAGE, existing.path))) {
    return path.join(STORAGE, existing.path);
  }
  const s = await loadSubmission(submissionId);
  if (!s) throw new Error("Submission not found");
  if (s.status !== "APPROVED")
    throw new Error("Certificate available only for approved submissions");
  const results = j<Record<string, unknown>>(s.run?.resultsJson ?? null, {});
  const cat = categoryById(s.category);

  const pdf = await PDFDocument.create();
  const times = await pdf.embedFont(StandardFonts.TimesRoman);
  const timesB = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const helv = await pdf.embedFont(StandardFonts.Helvetica);
  const helvB = await pdf.embedFont(StandardFonts.HelveticaBold);
  const brand = await pdf.embedPng(await brandLogoPng());
  const page = pdf.addPage([841.89, 595.28]);
  const { width: W, height: H } = page.getSize();

  page.drawRectangle({
    x: 0,
    y: 0,
    width: W,
    height: H,
    color: rgb(0.99, 0.985, 0.97),
  });
  page.drawRectangle({
    x: 18,
    y: 18,
    width: W - 36,
    height: H - 36,
    borderColor: GOLD,
    borderWidth: 2.4,
  });
  page.drawRectangle({
    x: 26,
    y: 26,
    width: W - 52,
    height: H - 52,
    borderColor: GOLD_DARK,
    borderWidth: 0.8,
  });

  const center = (
    rawText: string,
    y: number,
    size: number,
    font: PDFFont,
    color = INK,
  ) => {
    const text = S(rawText);
    const w = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: (W - w) / 2, y, size, font, color });
  };

  page.drawImage(brand, { x: W / 2 - 27, y: 510, width: 54, height: 54 });
  center("SMART DESIGN APPROVAL PLATFORM", 497, 8.5, helvB, GOLD_DARK);
  page.drawLine({
    start: { x: 300, y: 484 },
    end: { x: W - 300, y: 484 },
    thickness: 1,
    color: GOLD,
  });

  center("CERTIFICATE OF DESIGN APPROVAL", 448, 30, timesB);
  center(
    "This is to certify that the surveillance system design for",
    406,
    12,
    times,
    GREY,
  );
  center(s.projectName, 378, 20, timesB, INK);
  center(
    `submitted by ${s.org.name} under reference ${s.ref}`,
    352,
    12,
    times,
    GREY,
  );
  center(
    `${cat.label} — Group ${cat.group} (${cat.days}-day retention) · ${(results.floor as string) ?? "Reviewed sheets"} · ${s.emirate}`,
    330,
    10.5,
    times,
    GREY,
  );
  center(
    "has been reviewed by the AI Smart Design Approval Platform and found compliant with the",
    298,
    12,
    times,
    INK,
  );
  center(
    "MCC Manual of Standards for Surveillance Devices — Version 2.0 (2023)",
    280,
    12,
    timesB,
    INK,
  );

  const scoreLine = `Compliance Score ${s.complianceScore ?? "—"}%   ·   Coverage Score ${s.coverageScore ?? "—"}%   ·   Risk Level ${s.riskLevel ?? "—"}`;
  center(scoreLine, 246, 12, helvB, GOLD_DARK);
  center(
    `Approved on ${(s.decidedAt ?? new Date()).toDateString()} by ${s.decidedBy ?? "MCC Engineer"}`,
    224,
    10.5,
    times,
    GREY,
  );

  page.drawLine({
    start: { x: 120, y: 120 },
    end: { x: 320, y: 120 },
    thickness: 0.8,
    color: INK,
  });
  page.drawText("Reviewing Engineer", {
    x: 172,
    y: 106,
    size: 9,
    font: helv,
    color: GREY,
  });
  page.drawLine({
    start: { x: W - 320, y: 120 },
    end: { x: W - 120, y: 120 },
    thickness: 0.8,
    color: INK,
  });
  page.drawText("Monitoring and Control Center", {
    x: W - 285,
    y: 106,
    size: 9,
    font: helv,
    color: GREY,
  });

  const qr = await pdf.embedPng(await qrPng(`MCC-CERT:${s.ref}`));
  page.drawImage(qr, { x: W / 2 - 32, y: 84, width: 64, height: 64 });
  center(
    "Demonstration document — generated by the MCC Smart Design Approval Platform demo",
    46,
    7,
    helv,
    GREY,
  );

  const bytes = await pdf.save();
  const rel = path.join("reports", `${s.ref}-approval-certificate.pdf`);
  const abs = path.join(STORAGE, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, bytes);
  await ensurePdfThumb(abs);
  await db.report.upsert({
    where: { submissionId_type: { submissionId, type: "CERTIFICATE" } },
    create: { submissionId, type: "CERTIFICATE", path: rel },
    update: { path: rel },
  });
  return abs;
}
