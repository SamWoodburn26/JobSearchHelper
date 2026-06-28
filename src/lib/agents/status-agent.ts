import { prisma } from "@/lib/db/prisma";
import type { AgentResult, JobStatus, TrackerStatus } from "@/lib/types";
import { TRACKER_STATUSES } from "@/lib/types";

const TRACKER_SET = new Set<string>(TRACKER_STATUSES);

/**
 * Manually update job status. Tracker outcomes also sync CompletedApplication.
 * Does not automate login, submission, or any browser actions.
 */
export async function runStatusAgent(
  jobId: string,
  userId: string,
  status: JobStatus
): Promise<AgentResult> {
  try {
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId },
      include: {
        coverLetter: true,
        resume: true,
        completedApplication: true,
      },
    });

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    await prisma.job.update({
      where: { id: jobId },
      data: { status },
    });

    if (status === "skipped") {
      await prisma.agentLog.create({
        data: {
          userId,
          agentName: "status",
          action: "job_skipped",
          jobId,
          status: "success",
        },
      });
      return { success: true, message: "Job marked as skipped", jobId };
    }

    if (TRACKER_SET.has(status)) {
      const trackerStatus = status as TrackerStatus;
      const trackerData = {
        userId,
        resumeId: job.resumeId,
        company: job.company,
        jobTitle: job.title,
        jobUrl: job.applicationUrl,
        coverLetter: job.coverLetter?.content,
        status: trackerStatus,
        notes: "Tracked manually — you submitted on the company site",
      };

      if (job.completedApplication) {
        await prisma.completedApplication.update({
          where: { id: job.completedApplication.id },
          data: trackerData,
        });
      } else {
        await prisma.completedApplication.create({
          data: { jobId, ...trackerData },
        });
      }
    }

    await prisma.agentLog.create({
      data: {
        userId,
        agentName: "status",
        action: `marked_${status}`,
        jobId,
        status: "success",
      },
    });

    const label =
      status.charAt(0).toUpperCase() + status.slice(1).replace("_", " ");

    return {
      success: true,
      message: `Marked as ${label}`,
      jobId,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { success: false, message, jobId };
  }
}
