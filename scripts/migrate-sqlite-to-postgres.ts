import { execFileSync } from "node:child_process";
import path from "node:path";
import { db } from "../lib/db";

const sqliteFile = path.join(process.cwd(), "data", "demo.db");

function rows<T>(table: string): T[] {
  const json = execFileSync("sqlite3", ["-json", sqliteFile, `SELECT * FROM "${table}"`], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return json.trim() ? (JSON.parse(json) as T[]) : [];
}

function date(value: unknown): Date | null {
  if (value == null) return null;
  return new Date(typeof value === "number" ? value : String(value));
}

async function main() {
  const destinationRows = await Promise.all([
    db.user.count(),
    db.organization.count(),
    db.document.count(),
    db.submission.count(),
  ]);
  if (destinationRows.some((count) => count !== 0)) {
    throw new Error(
      `Supabase destination is not empty (${destinationRows.join(", ")}); migration aborted without changes.`,
    );
  }

  const organizations = rows<any>("Organization");
  const users = rows<any>("User");
  const settings = rows<any>("Setting");
  const documents = rows<any>("Document").map((row) => ({
    ...row,
    createdAt: date(row.createdAt)!,
  }));
  const drawingPages = rows<any>("DrawingPage");
  const extractedItems = rows<any>("ExtractedItem");
  const submissions = rows<any>("Submission").map((row) => ({
    ...row,
    decidedAt: date(row.decidedAt),
    submittedAt: date(row.submittedAt)!,
    updatedAt: date(row.updatedAt)!,
    isSeed: Boolean(row.isSeed),
  }));
  const analysisRuns = rows<any>("AnalysisRun").map((row) => ({
    ...row,
    startedAt: date(row.startedAt)!,
    completedAt: date(row.completedAt),
    notified: Boolean(row.notified),
  }));
  const findings = rows<any>("Finding");
  const checks = rows<any>("CheckResult");
  const reports = rows<any>("Report").map((row) => ({
    ...row,
    createdAt: date(row.createdAt)!,
  }));
  const notifications = rows<any>("Notification").map((row) => ({
    ...row,
    createdAt: date(row.createdAt)!,
    readAt: date(row.readAt),
  }));
  const audits = rows<any>("AuditEvent").map((row) => ({
    ...row,
    createdAt: date(row.createdAt)!,
  }));

  await db.organization.createMany({ data: organizations });
  await db.user.createMany({ data: users });
  await db.setting.createMany({ data: settings });
  await db.document.createMany({ data: documents });
  await db.drawingPage.createMany({ data: drawingPages });
  await db.extractedItem.createMany({ data: extractedItems });
  await db.submission.createMany({ data: submissions });
  await db.analysisRun.createMany({ data: analysisRuns });
  await db.finding.createMany({ data: findings });
  await db.checkResult.createMany({ data: checks });
  await db.report.createMany({ data: reports });
  await db.notification.createMany({ data: notifications });
  await db.auditEvent.createMany({ data: audits });

  console.log(
    JSON.stringify({
      organizations: organizations.length,
      users: users.length,
      settings: settings.length,
      documents: documents.length,
      drawingPages: drawingPages.length,
      extractedItems: extractedItems.length,
      submissions: submissions.length,
      analysisRuns: analysisRuns.length,
      findings: findings.length,
      checks: checks.length,
      reports: reports.length,
      notifications: notifications.length,
      audits: audits.length,
    }),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
