import { PrismaClient } from "@prisma/client";
import path from "path";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is required. Configure the Supabase PostgreSQL connection string.");
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({ datasources: { db: { url } } });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export const STORAGE = process.env.STORAGE_PATH ?? path.join(process.cwd(), "storage");
export const SOURCE_PDF = process.env.SOURCE_PDF_PATH ?? path.join(process.cwd(), "source-data", "Project.pdf");
