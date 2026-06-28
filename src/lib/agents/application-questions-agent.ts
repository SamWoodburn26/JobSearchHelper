import { prisma } from "@/lib/db/prisma";
import { parseJsonArray } from "@/lib/utils";
import type { Profile } from "@prisma/client";
import type { AgentResult } from "@/lib/types";

interface SuggestedAnswer {
  fieldName: string;
  fieldLabel: string;
  value: string;
  sensitive?: boolean;
}

/**
 * Generates short, copy-ready answers for common application questions
 * using profile data and the job description.
 */
export function generateCommonAnswers(
  profile: Profile | null,
  jobTitle: string,
  company: string,
  jobDescription: string
): SuggestedAnswer[] {
  const firstName = profile?.firstName ?? "";
  const lastName = profile?.lastName ?? "";
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || "Candidate";
  const summary = profile?.summary ?? "a motivated professional";
  const skills = profile ? parseJsonArray<string>(profile.skills) : [];
  const workHistory = profile
    ? parseJsonArray<{
        company: string;
        title: string;
        description: string;
      }>(profile.workHistory)
    : [];
  const recentRole = workHistory[0];
  const topSkills = skills.slice(0, 4).join(", ");

  const descLower = jobDescription.toLowerCase();
  const matchedSkills = skills.filter((s) =>
    descLower.includes(s.toLowerCase())
  );
  const skillHighlight =
    matchedSkills.length > 0
      ? matchedSkills.slice(0, 3).join(", ")
      : topSkills || "relevant technologies";

  const salaryAnswer =
    profile?.salaryMin && profile?.salaryMax
      ? `$${profile.salaryMin.toLocaleString()} – $${profile.salaryMax.toLocaleString()} annually, flexible based on total compensation`
      : profile?.salaryMin
        ? `From $${profile.salaryMin.toLocaleString()} annually, open to discussion`
        : "Open to discussion based on the full compensation package";

  const answers: SuggestedAnswer[] = [
    {
      fieldName: "why_company",
      fieldLabel: "Why do you want to work at this company?",
      value: `I'm drawn to ${company} because of its focus on meaningful work and the chance to contribute as a ${jobTitle}. The role aligns with where I want to grow next, and I'd value being part of a team that cares about quality and impact.`,
    },
    {
      fieldName: "why_role",
      fieldLabel: "Why are you interested in this role?",
      value: `This ${jobTitle} position matches my strengths in ${skillHighlight} and the kind of problems I enjoy solving. I'm excited to bring hands-on experience${recentRole ? ` from my work as ${recentRole.title} at ${recentRole.company}` : ""} to help ${company} deliver strong results.`,
    },
    {
      fieldName: "about_yourself",
      fieldLabel: "Tell us about yourself",
      value: `I'm ${fullName}, ${summary}.${recentRole ? ` Most recently I worked as ${recentRole.title} at ${recentRole.company}.` : ""} I bring experience with ${skillHighlight} and I'm looking for a ${jobTitle} role where I can contribute from day one.`,
    },
    {
      fieldName: "salary_expectations",
      fieldLabel: "Salary expectations",
      value: salaryAnswer,
    },
    {
      fieldName: "start_date",
      fieldLabel: "When can you start?",
      value: profile?.startDate ?? "Available to start within two weeks of an offer, with flexibility if needed.",
    },
    {
      fieldName: "work_authorization",
      fieldLabel: "Work authorization",
      value:
        profile?.workAuth ??
        "Please confirm your work authorization status before submitting.",
      sensitive: !profile?.workAuth,
    },
  ];

  if (profile?.linkedIn) {
    answers.push({
      fieldName: "linkedin",
      fieldLabel: "LinkedIn profile",
      value: profile.linkedIn,
    });
  }

  if (profile?.github) {
    answers.push({
      fieldName: "github",
      fieldLabel: "GitHub profile",
      value: profile.github,
    });
  }

  if (profile?.portfolio) {
    answers.push({
      fieldName: "portfolio",
      fieldLabel: "Portfolio / website",
      value: profile.portfolio,
    });
  }

  return answers;
}

export async function runApplicationQuestionsAgent(
  jobId: string,
  userId: string
): Promise<AgentResult> {
  try {
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId },
      include: { applicationAnswers: true },
    });

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    if (job.applicationAnswers.length > 0) {
      return {
        success: true,
        message: "Application answers already generated",
        jobId,
        data: { count: job.applicationAnswers.length },
      };
    }

    const profile = await prisma.profile.findUnique({ where: { userId } });
    const suggestions = generateCommonAnswers(
      profile,
      job.title,
      job.company,
      job.description
    );

    await prisma.applicationAnswer.createMany({
      data: suggestions.map((a) => ({
        jobId,
        fieldName: a.fieldName,
        fieldLabel: a.fieldLabel,
        value: a.value,
        isAutoFilled: true,
      })),
    });

    await prisma.agentLog.create({
      data: {
        userId,
        agentName: "application_questions",
        action: "answers_generated",
        jobId,
        details: JSON.stringify({ count: suggestions.length }),
        status: "success",
      },
    });

    return {
      success: true,
      message: `Generated ${suggestions.length} suggested answers`,
      jobId,
      data: { count: suggestions.length },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { success: false, message, jobId };
  }
}
