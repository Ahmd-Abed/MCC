import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { getSessionUser } from "@/lib/auth";
import { ensureCertificate, ensureComplianceReport, ensurePdfThumb } from "@/lib/reports";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string; type: string }> }
) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { id, type } = await ctx.params;
  const preview = new URL(req.url).searchParams.get("preview") === "1";
  try {
    const abs =
      type === "certificate"
        ? await ensureCertificate(id)
        : await ensureComplianceReport(id);
    if (preview) {
      const thumb = await ensurePdfThumb(abs);
      if (!thumb) return new NextResponse("No preview", { status: 404 });
      const png = await fs.readFile(thumb);
      return new NextResponse(new Uint8Array(png), {
        headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
      });
    }
    const buf = await fs.readFile(abs);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${path.basename(abs)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("report generation failed", e);
    return new NextResponse("Report not available for this submission", { status: 404 });
  }
}
