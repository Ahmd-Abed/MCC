import { cookies } from "next/headers";
import { createHmac } from "crypto";
import { cache } from "react";
import { db } from "./db";

const SECRET = "mcc-demo-portal-2026";
const sign = (v: string) =>
  createHmac("sha256", SECRET).update(v).digest("hex").slice(0, 24);

export async function createSession(userId: string) {
  const jar = await cookies();
  jar.set("mcc_session", `${userId}.${sign(userId)}`, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete("mcc_session");
}

export const getSessionUser = cache(async function getSessionUser() {
  const jar = await cookies();
  const raw = jar.get("mcc_session")?.value;
  if (!raw) return null;
  const dot = raw.indexOf(".");
  if (dot < 0) return null;
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!id || sig !== sign(id)) return null;
  return db.user.findUnique({ where: { id }, include: { org: true } });
});
