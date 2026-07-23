"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, destroySession, getSessionUser } from "@/lib/auth";
import { allocateRef, createRun } from "@/lib/pipeline/analyze";
import { categoryById } from "@/lib/domain/categories";
import { resetAndSeed } from "@/lib/seed-core";

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.password !== password) redirect("/login?error=1");
  await createSession(user.id);
  redirect(user.role === "ENGINEER" ? "/engineer" : "/applicant");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/** demo convenience — jump between personas without the login screen */
export async function switchPersonaAction(email: string) {
  const user = await db.user.findUnique({ where: { email } });
  if (!user) redirect("/login");
  await createSession(user.id);
  redirect(user.role === "ENGINEER" ? "/engineer" : "/applicant");
}

export async function createSubmissionAction(input: {
  projectName: string;
  categoryId: string;
  emirate: string;
  description: string;
  declarations: string[];
  documentId: string;
  pageId: string;
}) {
  const user = await getSessionUser();
  if (
    !user ||
    (user.role !== "APPLICANT" && user.role !== "ENGINEER") ||
    !user.orgId
  )
    redirect("/login");
  const cat = categoryById(input.categoryId);
  const ref = await allocateRef();
  const submission = await db.submission.create({
    data: {
      ref,
      projectName: input.projectName.slice(0, 120),
      category: cat.id,
      categoryGroup: cat.group,
      retentionDays: cat.days,
      emirate: input.emirate,
      description: input.description?.slice(0, 800) || null,
      declarationsJson: JSON.stringify(input.declarations),
      status: "UNDER_ANALYSIS",
      applicantId: user.id,
      applicantName: user.name,
      orgId: user.orgId,
      documentId: input.documentId,
      selectedPagesJson: JSON.stringify([input.pageId]),
    },
  });
  await db.auditEvent.create({
    data: {
      submissionId: submission.id,
      actor: user.name,
      action: "SUBMITTED",
      detail: "Design package submitted for smart review",
    },
  });
  await createRun(submission.id);
  redirect(
    user.role === "ENGINEER"
      ? `/engineer/submissions/${submission.id}`
      : `/applicant/submissions/${submission.id}`,
  );
}

export async function decideAction(input: {
  submissionId: string;
  decision: "APPROVE" | "REQUEST_REVISION";
  comment?: string;
}) {
  const user = await getSessionUser();
  if (!user || user.role !== "ENGINEER") redirect("/login");
  const submission = await db.submission.findUniqueOrThrow({
    where: { id: input.submissionId },
  });
  if (submission.status !== "READY_FOR_REVIEW") redirect("/engineer");
  const approved = input.decision === "APPROVE";
  await db.submission.update({
    where: { id: submission.id },
    data: {
      status: approved ? "APPROVED" : "REVISION_REQUESTED",
      decidedAt: new Date(),
      decidedBy: user.name,
      decisionComment: input.comment?.slice(0, 600) || null,
    },
  });
  await db.auditEvent.create({
    data: {
      submissionId: submission.id,
      actor: user.name,
      action: approved ? "APPROVED" : "REVISION_REQUESTED",
      detail: input.comment || (approved ? "Approved from engineer dashboard" : "Revision requested"),
    },
  });
  await db.notification.create({
    data: {
      userId: submission.applicantId,
      title: approved ? "✅ Application Approved" : "⚠ Revision Required",
      body: `${submission.ref} · ${submission.projectName} — ${
        approved
          ? "your compliance report and approval certificate are available"
          : "review the findings and submit a revised design"
      }`,
      href: `/applicant/submissions/${submission.id}`,
    },
  });
  revalidatePath("/engineer");
  redirect(`/engineer?decision=${approved ? "approved" : "revision"}&ref=${submission.ref}`);
}

export async function resubmitAction(input: { submissionId: string; pageId: string }) {
  const user = await getSessionUser();
  if (
    !user ||
    (user.role !== "APPLICANT" && user.role !== "ENGINEER") ||
    !user.orgId
  )
    redirect("/login");
  const parent = await db.submission.findUniqueOrThrow({
    where: { id: input.submissionId },
  });
  if (parent.orgId !== user.orgId || parent.status !== "REVISION_REQUESTED")
    redirect(`/applicant/submissions/${parent.id}`);

  const baseRef = parent.ref.split("-R")[0];
  const version = parent.version + 1;
  const revised = await db.submission.create({
    data: {
      ref: `${baseRef}-R${version - 1}`,
      version,
      parentId: parent.id,
      projectName: parent.projectName,
      category: parent.category,
      categoryGroup: parent.categoryGroup,
      retentionDays: parent.retentionDays,
      emirate: parent.emirate,
      description: parent.description,
      declarationsJson: parent.declarationsJson,
      status: "UNDER_ANALYSIS",
      applicantId: user.id,
      applicantName: user.name,
      orgId: user.orgId,
      documentId: parent.documentId,
      selectedPagesJson: JSON.stringify([input.pageId]),
    },
  });
  await db.submission.update({
    where: { id: parent.id },
    data: { status: "SUPERSEDED" },
  });
  await db.auditEvent.createMany({
    data: [
      {
        submissionId: parent.id,
        actor: user.name,
        action: "RESUBMITTED",
        detail: `Revised design submitted as ${revised.ref}`,
      },
      {
        submissionId: revised.id,
        actor: user.name,
        action: "SUBMITTED",
        detail: `Revision of ${parent.ref} addressing the review findings`,
      },
    ],
  });
  await createRun(revised.id);
  redirect(
    user.role === "ENGINEER"
      ? `/engineer/submissions/${revised.id}`
      : `/applicant/submissions/${revised.id}`,
  );
}

export async function markNotificationsReadAction() {
  const user = await getSessionUser();
  if (!user) return;
  await db.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
}

export async function resetDemoAction() {
  await resetAndSeed();
  revalidatePath("/", "layout");
  redirect("/demo?reset=1");
}
