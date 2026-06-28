import { prisma } from "@/lib/db/prisma";
import type { AgentResult } from "@/lib/types";

/**
 * AGENT 4: Human Approval + Submission Agent
 *
 * NEVER submits without explicit human approval.
 * MVP marks as submitted in database — real submission via Playwright comes later.
 *
 * TODO: Implement real submission with Playwright:
 *   - Open application URL in browser
 *   - Fill any remaining fields
 *   - Upload resume and cover letter files
 *   - Click submit ONLY after user approval flag is set
 *   - Capture confirmation screenshot
 *   - Handle CAPTCHAs (pause and notify user)
 */
export async function runApprovalAgent(
  jobId: string,
  userId: string,
  action: "approve" | "skip"
): Promise<AgentResult> {
  try {
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId },
      include: {
        coverLetter: true,
        applicationAnswers: true,
        applicationQuestions: true,
        resume: true,
      },
    });

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    if (action === "skip") {
      await prisma.job.update({
        where: { id: jobId },
        data: { status: "skipped" },
      });

      await prisma.agentLog.create({
        data: {
          userId,
          agentName: "approval",
          action: "job_skipped",
          jobId,
          status: "success",
        },
      });

      return { success: true, message: "Job skipped", jobId };
    }

    // Safety check — only approve from ready_for_approval status
    if (job.status !== "ready_for_approval") {
      const pending = job.applicationQuestions.filter(
        (q) => q.status === "pending"
      );
      if (pending.length > 0) {
        return {
          success: false,
          message: `Cannot approve — ${pending.length} unanswered question(s) remain`,
          jobId,
        };
      }
    }

    // TODO: Playwright — actually submit the application here
    // await submitApplicationWithPlaywright(job);

    // MVP: Mark as submitted in database
    await prisma.job.update({
      where: { id: jobId },
      data: { status: "submitted" },
    });

    await prisma.completedApplication.create({
      data: {
        jobId,
        userId,
        resumeId: job.resumeId,
        company: job.company,
        jobTitle: job.title,
        jobUrl: job.applicationUrl,
        coverLetter: job.coverLetter?.content,
        status: "submitted",
        notes: "Marked complete in tracker — Playwright submit not enabled yet",
      },
    });

    await prisma.agentLog.create({
      data: {
        userId,
        agentName: "approval",
        action: "application_submitted",
        jobId,
        details: JSON.stringify({
          note: "MVP mock submission — TODO: Playwright real submit",
        }),
        status: "success",
      },
    });

    return {
      success: true,
      message:
        "Application approved and marked complete (browser form was not auto-submitted)",
      jobId,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { success: false, message, jobId };
  }
}

export async function getApprovalReview(jobId: string, userId: string) {
  return prisma.job.findFirst({
    where: { id: jobId, userId },
    include: {
      coverLetter: true,
      applicationAnswers: true,
      applicationQuestions: true,
      resume: true,
    },
  });
}
