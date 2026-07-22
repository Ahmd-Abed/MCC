import { NextRequest, NextResponse } from "next/server";
import { runView } from "@/lib/pipeline/analyze";
import { getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const full = new URL(req.url).searchParams.get("full") === "1";
  const view = await runView(id, full);
  if (!view) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } });
}
