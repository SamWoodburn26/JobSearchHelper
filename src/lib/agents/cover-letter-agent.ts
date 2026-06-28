import { prisma } from "@/lib/db/prisma";
import { getDefaultResume } from "@/lib/resume/resume-service";
import { ollamaChat, getOllamaModelName } from "@/lib/llm/ollama";
import { buildCoverLetterPrompt } from "@/lib/llm/prompts/cover-letter";
import type { Profile, Resume } from "@prisma/client";
import type { AgentResult } from "@/lib/types";

export interface CoverLetterAgentOptions {
  /** Regenerate even if a cover letter already exists */
  force?: boolean;
}

async function resolveResumeText(
  userId: string,
  jobResume: Resume | null
): Promise<string | null> {
  const resume = jobResume ?? (await getDefaultResume(userId));
  if (!resume?.content) return null;
  const text = resume.content.trim();
  if (!text || text.startsWith("[Binary resume:")) return null;
  return text;
}

/**
 * Generate a tailored cover letter via local Ollama using resume, profile, and job description.
 */
export async function generateCoverLetterWithOllama(input: {
  profile: Profile | null;
  resumeText: string | null;
  jobTitle: string;
  company: string;
  jobDescription: string;
}): Promise<string> {
  const messages = buildCoverLetterPrompt(input);
  return ollamaChat(messages);
}

export async function runCoverLetterAgent(
  jobId: string,
  userId: string,
  options: CoverLetterAgentOptions = {}
): Promise<AgentResult> {
  const { force = false } = options;

  try {
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId },
      include: { coverLetter: true, resume: true },
    });

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    if (job.coverLetter && !force) {
      return { success: true, message: "Cover letter already exists", jobId };
    }

    const [profile, resumeText] = await Promise.all([
      prisma.profile.findUnique({ where: { userId } }),
      resolveResumeText(userId, job.resume),
    ]);

    const content = await generateCoverLetterWithOllama({
      profile,
      resumeText,
      jobTitle: job.title,
      company: job.company,
      jobDescription: job.description,
    });

    if (job.coverLetter) {
      await prisma.coverLetter.update({
        where: { id: job.coverLetter.id },
        data: { content, isEdited: false },
      });
    } else {
      await prisma.coverLetter.create({
        data: { jobId, content },
      });
    }

    const model = getOllamaModelName();

    await prisma.agentLog.create({
      data: {
        userId,
        agentName: "cover_letter",
        action: job.coverLetter ? "letter_regenerated" : "letter_generated",
        jobId,
        details: JSON.stringify({ model, source: "ollama" }),
        status: "success",
      },
    });

    return {
      success: true,
      message: `Cover letter generated with Ollama (${model})`,
      jobId,
      data: { content, model },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    await prisma.agentLog.create({
      data: {
        userId,
        agentName: "cover_letter",
        action: "letter_failed",
        jobId,
        details: JSON.stringify({ error: message }),
        status: "error",
      },
    }).catch(() => {});

    return { success: false, message, jobId };
  }
}

export async function runCoverLetterAgentBatch(
  userId: string
): Promise<AgentResult> {
  const jobs = await prisma.job.findMany({
    where: { userId, status: "new_matches" },
    include: { coverLetter: true },
  });

  const results = [];
  for (const job of jobs) {
    if (!job.coverLetter) {
      const result = await runCoverLetterAgent(job.id, userId);
      results.push(result);
    }
  }

  return {
    success: true,
    message: `Generated ${results.length} cover letters`,
    data: { count: results.length },
  };
}
