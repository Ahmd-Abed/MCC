import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ items: [] });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();
  if (q.length < 2) return NextResponse.json({ items: [] });

  const scope = user.role === "APPLICANT" ? { orgId: user.orgId! } : {};
  const rows = await db.submission.findMany({
    where: scope,
    orderBy: { submittedAt: "desc" },
    take: 200,
    include: { org: { select: { name: true } } },
  });
  const items = rows
    .filter(
      (s) =>
        s.ref.toLowerCase().includes(q) ||
        s.projectName.toLowerCase().includes(q) ||
        s.org.name.toLowerCase().includes(q)
    )
    .slice(0, 8)
    .map((s) => ({
      id: s.id,
      ref: s.ref,
      projectName: s.projectName,
      status: s.status,
      org: s.org.name,
      href:
        user.role === "APPLICANT"
          ? `/applicant/submissions/${s.id}`
          : `/engineer/review/${s.id}`,
    }));
  return NextResponse.json({ items });
}
