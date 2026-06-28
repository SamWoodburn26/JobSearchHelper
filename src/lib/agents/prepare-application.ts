import { prisma } from "@/lib/db/prisma";
import type { AgentResult } from "@/lib/types";
import { runCoverLetterAgent } from "./cover-letter-agent";
import { runApplicationQuestionsAgent } from "./application-questions-agent";

/**
 * Prepare application materials: cover letter + common question answers.
 * Sets job status to ready when complete.
 */
export async function prepareApplication(
  jobId: string,
  userId: string
): Promise<AgentResult> {
  const job = await prisma.job.findFirst({
    where: { id: jobId, userId },
    include: { resume: true, coverLetter: true },
  });

  if (!job) {
    return { success: false, message: "Job not found" };
  }

  const defaultResume = await prisma.resume.findFirst({
    where: { userId, isDefault: true },
  });

  if (!job.resumeId && defaultResume) {
    await prisma.job.update({
      where: { id: jobId },
      data: { resumeId: defaultResume.id },
    });
  }

  const coverResult = await runCoverLetterAgent(jobId, userId, {
    force: Boolean(job.coverLetter),
  });
  const answersResult = await runApplicationQuestionsAgent(jobId, userId);

  await prisma.job.update({
    where: { id: jobId },
    data: { status: "ready" },
  });

  const messages = [coverResult.message, answersResult.message].filter(Boolean);

  return {
    success: coverResult.success && answersResult.success,
    message: messages.join(" · "),
    jobId,
    data: {
      coverLetter: coverResult.data,
      answers: answersResult.data,
    },
  };
}
