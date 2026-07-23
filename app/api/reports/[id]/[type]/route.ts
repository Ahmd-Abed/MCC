import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { getSessionUser } from "@/lib/auth";
import { db, STORAGE } from "@/lib/db";
import { buildSubmissionView } from "@/lib/serialize";

export const runtime = "nodejs";
export const maxDuration = 120;

async function loadDrawingImage(pageId?: string) {
  if (!pageId) return null;

  try {
    const page = await db.drawingPage.findUnique({
      where: { id: pageId },
      select: { imagePath: true },
    });
    if (!page?.imagePath) return null;

    const image = await sharp(await fs.readFile(path.join(STORAGE, page.imagePath)))
      .resize({ width: 1600, withoutEnlargement: true })
      .png()
      .toBuffer();

    return image.toString("base64");
  } catch (error) {
    console.warn("report drawing image unavailable", error);
    return null;
  }
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string; type: string }> },
) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const { id, type } = await ctx.params;
  if (type !== "compliance" && type !== "certificate") {
    return new NextResponse("Unknown report type", { status: 404 });
  }

  const view = await buildSubmissionView(id);
  if (!view) {
    return new NextResponse("Report not available for this submission", {
      status: 404,
    });
  }

  const configuredUrl = (
    process.env.MCC_API_BASE_URL ?? "http://localhost:5044"
  ).replace(/\/$/, "");
  const baseUrl = configuredUrl.endsWith("/api/v1")
    ? configuredUrl
    : `${configuredUrl}/api/v1`;
  const preview = new URL(req.url).searchParams.get("preview") === "1";
  const drawingImageBase64 =
    type === "compliance"
      ? await loadDrawingImage(view.page?.id)
      : null;

  try {
    const response = await fetch(
      `${baseUrl}/reports/${type}?preview=${preview}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: view.ref,
          projectName: view.projectName,
          organizationName: view.orgName,
          applicantName: view.applicantName,
          categoryLabel: view.categoryLabel,
          group: view.group,
          retentionDays: view.retentionDays,
          emirate: view.emirate,
          status: view.status,
          floor: view.floor,
          submittedAt: view.submittedAt,
          decidedAt: view.decidedAt,
          decidedBy: view.decidedBy,
          complianceScore: view.complianceScore,
          coverageScore: view.coverageScore,
          riskLevel: view.riskLevel,
          recommendation: view.recommendation,
          summary: view.summary,
          infoNotes: view.infoNotes,
          drawingImageBase64,
          drawingWidth: view.page?.width,
          drawingHeight: view.page?.height,
          checks: view.checks.map((check) => ({
            group: check.grp,
            title: check.title,
            clause: check.clause,
            result: check.result,
            detail: check.detail,
          })),
          findings: view.findings.map((finding) => ({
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
          roomReview: view.roomReview && {
            total: view.roomReview.totalCameras,
            confirmed: view.roomReview.reliableCameras,
            items: view.roomReview.cameras,
          },
          requiredAreaReview: view.requiredAreaReview && {
            total: view.requiredAreaReview.totalRequiredAreas,
            confirmed: view.requiredAreaReview.coveredAreas,
            items: view.requiredAreaReview.rooms,
          },
          installationReview: view.installationReview && {
            total: view.installationReview.totalCameras,
            confirmed: view.installationReview.completeCameras,
            items: view.installationReview.cameras,
          },
          fovReview: view.fovReview && {
            total: view.fovReview.totalCameras,
            confirmed: view.fovReview.confirmedCameras,
            items: view.fovReview.cameras,
          },
          resolutionReview: view.resolutionReview && {
            total: view.resolutionReview.totalCameras,
            confirmed: view.resolutionReview.passingCameras,
            items: view.resolutionReview.cameras,
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(120_000),
      },
    );

    if (!response.ok) {
      console.error(
        "report backend failed",
        response.status,
        await response.text(),
      );
      return new NextResponse("Report not available for this submission", {
        status: response.status === 400 ? 404 : 502,
      });
    }

    const body = await response.arrayBuffer();
    const contentType =
      response.headers.get("content-type") ??
      (preview ? "image/svg+xml" : "application/pdf");

    return new NextResponse(body, {
      headers: {
        "Content-Type": contentType,
        ...(preview
          ? {}
          : {
              "Content-Disposition": `inline; filename="${view.ref}-${type}.pdf"`,
            }),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("report backend request failed", error);
    return new NextResponse("Report service is unavailable", { status: 502 });
  }
}
