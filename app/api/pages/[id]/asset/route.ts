import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { db, STORAGE } from "@/lib/db";
import { j } from "@/lib/util";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const type = new URL(req.url).searchParams.get("type") ?? "image";
  const page = await db.drawingPage.findUnique({ where: { id } });
  if (!page) return new NextResponse("Not found", { status: 404 });

  let rel: string | undefined;
  if (type === "image") rel = page.imagePath;
  else if (type === "thumb") rel = page.thumbPath;
  else if (type.startsWith("mask-")) {
    const level = type.slice(5).toUpperCase();
    rel = j<Record<string, { path: string }>>(page.masksJson, {})[level]?.path;
  }
  if (!rel) return new NextResponse("Not found", { status: 404 });

  try {
    const buf = await fs.readFile(path.join(STORAGE, rel));
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
