import { getDefaultUserId, prisma } from "@/lib/db/prisma";
import { runJobSearchAgent } from "@/lib/agents/job-search-agent";
import { runCoverLetterAgentBatch } from "@/lib/agents/cover-letter-agent";
import { runApplicationFillingAgent } from "@/lib/agents/application-filling-agent";
import { runPortalAccountAgent } from "@/lib/agents/portal-account-agent";
import type { AgentResult } from "@/lib/types";

/**
 * Orchestrates the full agent pipeline:
 * 1. Job Search → 2. Cover Letter → 2.5 Portal Account → 3. Application Filling
 *
 * Approval (step 4) always requires human action — never auto-runs.
 */
export async function runFullPipeline(userId?: string): Promise<{
  search: AgentResult;
  coverLetters: AgentResult;
  applications: AgentResult[];
}> {
  const uid = userId ?? getDefaultUserId();

  const search = await runJobSearchAgent(uid);
  const coverLetters = await runCoverLetterAgentBatch(uid);

  const jobsReady = await prisma.job.findMany({
    where: { userId: uid, status: "cover_letter_ready" },
  });

  const applications: AgentResult[] = [];
  for (const job of jobsReady) {
    const result = await processJobThroughPipeline(job.id, uid);
    applications.push(result.application);
  }

  return { search, coverLetters, applications };
}

export async function processJobThroughPipeline(
  jobId: string,
  userId?: string
): Promise<{
  coverLetter: AgentResult;
  portalAccount: AgentResult;
  application: AgentResult;
}> {
  const uid = userId ?? getDefaultUserId();

  const { runCoverLetterAgent } = await import("@/lib/agents/cover-letter-agent");
  const coverLetter = await runCoverLetterAgent(jobId, uid);

  // Agent 2.5: create / sign in to company portal before filling
  const portalAccount = await runPortalAccountAgent(jobId, uid, {
    headless: true,
  });

  if (
    !portalAccount.success &&
    portalAccount.data?.needsUserAction === true
  ) {
    return {
      coverLetter,
      portalAccount,
      application: {
        success: false,
        message: "Waiting for portal verification before filling application",
        jobId,
      },
    };
  }

  const application = await runApplicationFillingAgent(jobId, uid);

  return { coverLetter, portalAccount, application };
}
