import fs from "fs";
import path from "path";
import { db, SOURCE_PDF, STORAGE } from "./db";
import { ingestFromFile } from "./pipeline/ingest";
import { setSetting } from "./pipeline/analyze";

export type SeedSummary = { users: number; documentPages: number };

/**
 * Reset to a CLEAN portal:
 *  - every submission, analysis, finding, report, notification and audit event
 *    is deleted — "My Submissions" and the engineer dashboard start empty and
 *    only ever show real activity performed through the UI;
 *  - demo accounts, settings and the ingested drawing package are kept so a
 *    new submission can start immediately (uploads dedupe by content hash).
 */
export async function resetAndSeed(): Promise<SeedSummary> {
  await db.notification.deleteMany();
  await db.auditEvent.deleteMany();
  await db.report.deleteMany();
  await db.finding.deleteMany();
  await db.checkResult.deleteMany();
  await db.analysisRun.deleteMany();
  await db.submission.deleteMany();

  const reportsDir = path.join(STORAGE, "reports");
  if (fs.existsSync(reportsDir)) fs.rmSync(reportsDir, { recursive: true, force: true });

  await setSetting("nextRef", "101");

  // ── accounts (stable across resets) ───────────────────────────────────
  await db.user.deleteMany();
  await db.organization.deleteMany();

  const alnoor = await db.organization.create({
    data: { name: "Al Noor Engineering Consultants", type: "CONSULTANT", licenseNo: "CN-2214087" },
  });
  const mcc = await db.organization.create({
    data: { name: "Monitoring and Control Center", type: "AUTHORITY", licenseNo: "MCC-HQ" },
  });

  await db.user.create({
    data: {
      email: "applicant@alnoor-demo.ae", password: "Demo@2026", role: "APPLICANT",
      name: "Eng. Sara Al Mansoori", title: "Senior ELV Design Engineer", orgId: alnoor.id,
    },
  });
  await db.user.create({
    data: {
      email: "engineer@mcc-demo.ae", password: "Demo@2026", role: "ENGINEER",
      name: "Eng. Khalid Al Suwaidi", title: "Design Approval Engineer", orgId: mcc.id,
    },
  });

  // ── drawing package (kept/ingested once — content-derived, not activity) ──
  let documentPages = 0;
  if (fs.existsSync(SOURCE_PDF)) {
    const res = await ingestFromFile(SOURCE_PDF);
    documentPages = res.pageCount;
  }

  return { users: 2, documentPages };
}
