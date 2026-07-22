import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ingestPdf } from "@/lib/pipeline/ingest";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData();
  const pdf = form.get("pdf");
  if (!(pdf instanceof File))
    return NextResponse.json({ error: "No PDF file provided" }, { status: 400 });
  const buffer = Buffer.from(await pdf.arrayBuffer());
  if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-")
    return NextResponse.json({ error: "The engineering drawings must be a PDF file" }, { status: 400 });

  const extras = form
    .getAll("extras")
    .filter((f): f is File => f instanceof File)
    .map((f) => f.name);

  try {
    const res = await ingestPdf(buffer, pdf.name);
    const pages = await db.drawingPage.findMany({
      where: { documentId: res.documentId },
      orderBy: { pageNo: "asc" },
    });
    return NextResponse.json({
      documentId: res.documentId,
      filename: res.filename,
      pageCount: res.pageCount,
      reused: res.reused,
      validation: res.validation,
      extras,
      pages: pages.map((p) => {
        const stats = JSON.parse(p.statsJson || "{}") as {
          cameras?: number;
          byLevel?: Record<string, number>;
        };
        return {
          id: p.id,
          pageNo: p.pageNo,
          floorLabel: p.floorLabel,
          camPrefix: p.camPrefix,
          width: p.width,
          height: p.height,
          cameraCount: stats.cameras ?? 0,
          levels: stats.byLevel ?? {},
          thumbUrl: `/api/pages/${p.id}/asset?type=thumb`,
          imageUrl: `/api/pages/${p.id}/asset?type=image`,
        };
      }),
    });
  } catch (e) {
    console.error("ingest failed", e);
    return NextResponse.json(
      { error: "The document could not be processed. Please upload a valid drawing PDF." },
      { status: 422 }
    );
  }
}
