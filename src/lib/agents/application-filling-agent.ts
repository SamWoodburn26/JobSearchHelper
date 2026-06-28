import { prisma } from "@/lib/db/prisma";
import { getMockApplicationForm } from "@/lib/data/mock-forms";
import { parseJsonArray, normalizeQuestionKey } from "@/lib/utils";
import { fillApplicationWithPlaywright } from "@/lib/automation/playwright-filler";
import { runPortalAccountAgent } from "@/lib/agents/portal-account-agent";
import { getDomainFromUrl } from "@/lib/automation/browser-session";
import {
  getDefaultResume,
  getResumeAnswerLabel,
} from "@/lib/resume/resume-service";
import {
  parseFileAnswer,
  serializeResumeFileAnswer,
} from "@/lib/automation/answer-serialization";
import type { Profile } from "@prisma/client";
import type { AgentResult } from "@/lib/types";

/** Fields we can auto-fill from profile — used for mock fallback only */
const PROFILE_FIELD_MAP: Record<string, (p: Profile) => string | undefined> = {
  first_name: (p) => p.firstName ?? undefined,
  last_name: (p) => p.lastName ?? undefined,
  email: (p) => p.email ?? undefined,
  phone: (p) => p.phone ?? undefined,
  address: (p) => p.address ?? undefined,
  city: (p) => p.city ?? undefined,
  linkedin: (p) => p.linkedIn ?? undefined,
  github: (p) => p.github ?? undefined,
  portfolio: (p) => p.portfolio ?? undefined,
  salary_expectation: (p) => {
    if (p.salaryMin && p.salaryMax) return `$${p.salaryMin} - $${p.salaryMax}`;
    if (p.salaryMin) return `$${p.salaryMin}+`;
    return undefined;
  },
  work_authorization: (p) => p.workAuth ?? undefined,
  start_date: (p) => p.startDate ?? undefined,
  years_experience: (p) => {
    const history = parseJsonArray<{ startDate: string; endDate: string }>(
      p.workHistory
    );
    if (history.length === 0) return undefined;
    const earliest = history.reduce((min, w) => {
      const year = parseInt(w.startDate.split("-")[0] || w.startDate, 10);
      return year < min ? year : min;
    }, new Date().getFullYear());
    const years = new Date().getFullYear() - earliest;
    return years > 0 ? String(years) : "1";
  },
};

function buildSavedFieldAnswers(
  answers: Array<{
    fieldName: string;
    fieldLabel: string | null;
    value: string;
  }>,
  questions: Array<{
    fieldName: string;
    question: string;
    answer: string | null;
    status: string;
  }>
): Map<string, string> {
  const map = new Map<string, string>();

  for (const a of answers) {
    const fileAnswer = parseFileAnswer(a.value);
    if (fileAnswer) continue;

    map.set(a.fieldName, a.value);
    if (a.fieldLabel) {
      map.set(normalizeQuestionKey(a.fieldLabel), a.value);
    }
  }

  for (const q of questions) {
    if (q.status !== "answered" || !q.answer) continue;
    map.set(q.fieldName, q.answer);
    map.set(normalizeQuestionKey(q.question), q.answer);
  }

  return map;
}

async function runPlaywrightFillForJob(
  jobId: string,
  userId: string,
  job: {
    applicationUrl: string;
    company: string;
    industry: string | null;
    coverLetter: { content: string; isEdited: boolean } | null;
  },
  profile: Profile | null,
  defaultResume: Awaited<ReturnType<typeof getDefaultResume>>,
  savedMap: Map<string, string>,
  savedFieldAnswers: Map<string, string>,
  options?: {
    keepBrowserOpen?: boolean;
    headless?: boolean;
    skipPortalAuth?: boolean;
  }
) {
  return fillApplicationWithPlaywright({
    applicationUrl: job.applicationUrl,
    jobId,
    userId,
    company: job.company,
    industry: job.industry,
    coverLetter: job.coverLetter?.content,
    resumeFilePath: defaultResume?.filePath,
    resumeId: defaultResume?.id,
    resumeName: defaultResume?.name,
    profile,
    savedAnswers: savedMap,
    savedFieldAnswers,
    keepBrowserOpen: options?.keepBrowserOpen,
    headless: options?.headless,
    skipPortalAuth: options?.skipPortalAuth,
  });
}

/**
 * AGENT 3: Application Filling Agent
 *
 * Opens the real application URL with Playwright, detects form fields for that
 * specific job, uploads the resume PDF, and fills answers from profile data.
 * Does not submit — review and approval happen in the UI first.
 */
export async function runApplicationFillingAgent(
  jobId: string,
  userId: string
): Promise<AgentResult> {
  try {
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId },
      include: {
        coverLetter: true,
        applicationAnswers: true,
        applicationQuestions: true,
      },
    });

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    await prisma.job.update({
      where: { id: jobId },
      data: { status: "application_in_progress" },
    });

    const profile = await prisma.profile.findUnique({ where: { userId } });
    const defaultResume = await getDefaultResume(userId);
    const savedAnswers = await prisma.savedManualAnswer.findMany({
      where: { userId },
    });
    const savedMap = new Map(
      savedAnswers.map((a) => [a.questionKey, a.answer])
    );

    if (defaultResume) {
      await prisma.job.update({
        where: { id: jobId },
        data: { resumeId: defaultResume.id },
      });
    }

    await prisma.applicationAnswer.deleteMany({ where: { jobId } });
    await prisma.applicationQuestion.deleteMany({ where: { jobId } });

    if (job.applicationUrl) {
      // Ensure portal account exists before filling (Agent 2.5)
      const domain = getDomainFromUrl(job.applicationUrl);
      const portalReady =
        job.portalAccountStatus === "active" ||
        (await prisma.portalAccount.findUnique({
          where: { userId_domain: { userId, domain } },
        }))?.status === "active";

      if (!portalReady) {
        const portalResult = await runPortalAccountAgent(jobId, userId, {
          headless: true,
        });
        if (!portalResult.success && portalResult.data?.needsUserAction) {
          return {
            success: false,
            message:
              portalResult.message ??
              "Complete portal sign-up before filling application",
            jobId,
            data: portalResult.data,
          };
        }
      }

      return await fillFromRealApplication({
        jobId,
        userId,
        job,
        profile,
        defaultResume,
        savedMap,
        skipPortalAuth: portalReady,
      });
    }

    return await fillFromMockForm({
      jobId,
      userId,
      job,
      profile,
      defaultResume,
      savedMap,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { success: false, message, jobId };
  }
}

async function fillFromRealApplication({
  jobId,
  userId,
  job,
  profile,
  defaultResume,
  savedMap,
  skipPortalAuth,
}: {
  jobId: string;
  userId: string;
  job: {
    applicationUrl: string | null;
    company: string;
    industry: string | null;
    coverLetter: { content: string; isEdited: boolean } | null;
  };
  profile: Profile | null;
  defaultResume: Awaited<ReturnType<typeof getDefaultResume>>;
  savedMap: Map<string, string>;
  skipPortalAuth?: boolean;
}): Promise<AgentResult> {
  const fillResult = await runPlaywrightFillForJob(
    jobId,
    userId,
    { ...job, applicationUrl: job.applicationUrl! },
    profile,
    defaultResume,
    savedMap,
    new Map(),
    { headless: true, skipPortalAuth: skipPortalAuth ?? false }
  );

  const unansweredQuestions: string[] = [];
  const savedFieldKeys = new Set<string>();

  for (const outcome of fillResult.outcomes) {
    const { field } = outcome;
    if (savedFieldKeys.has(field.fieldKey)) continue;
    savedFieldKeys.add(field.fieldKey);

    if (outcome.needsUserAnswer) {
      const question = await prisma.applicationQuestion.create({
        data: {
          jobId,
          question: field.label,
          fieldName: field.fieldKey,
          isRequired: field.required,
          isSensitive: field.sensitive,
          status: "pending",
        },
      });
      unansweredQuestions.push(question.id);
      continue;
    }

    if (outcome.value) {
      await prisma.applicationAnswer.create({
        data: {
          jobId,
          fieldName: field.fieldKey,
          fieldLabel: field.label,
          value: outcome.value,
          isAutoFilled: outcome.filledInBrowser,
        },
      });
    }
  }

  // Ensure resume is recorded even if only uploaded without a labeled field
  if (
    defaultResume &&
    fillResult.resumeUploaded &&
    !Array.from(savedFieldKeys).some((k) => k.includes("resume"))
  ) {
    const hasResumeAnswer = await prisma.applicationAnswer.count({
      where: { jobId, fieldName: { contains: "resume" } },
    });
    if (hasResumeAnswer === 0) {
      await prisma.applicationAnswer.create({
        data: {
          jobId,
          fieldName: "resume",
          fieldLabel: "Resume / CV",
          value: serializeResumeFileAnswer(defaultResume, true),
          isAutoFilled: true,
        },
      });
    }
  }

  const newStatus =
    unansweredQuestions.length > 0
      ? "needs_my_answer"
      : fillResult.success
        ? "ready_for_approval"
        : "needs_my_answer";

  await prisma.job.update({
    where: { id: jobId },
    data: { status: newStatus },
  });

  const warningText =
    fillResult.warnings.length > 0 ? ` ${fillResult.warnings.join(" ")}` : "";
  const errorText =
    fillResult.errors.length > 0 ? ` ${fillResult.errors.join(" ")}` : "";

  await prisma.agentLog.create({
    data: {
      userId,
      agentName: "application_filling",
      action: unansweredQuestions.length > 0 ? "needs_answers" : "form_filled",
      jobId,
      details: JSON.stringify({
        source: "playwright",
        pageUrl: fillResult.pageUrl,
        fieldCount: fillResult.fields.length,
        filledCount: fillResult.outcomes.filter((o) => o.value).length,
        unanswered: unansweredQuestions.length,
        resumeUploaded: fillResult.resumeUploaded,
        resumeId: defaultResume?.id,
        screenshotPath: fillResult.screenshotPath,
        warnings: fillResult.warnings,
        errors: fillResult.errors,
        authMessage: fillResult.authMessage,
        sessionSaved: fillResult.sessionSaved,
      }),
      status: fillResult.success ? "success" : "partial",
    },
  });

  if (!fillResult.success && fillResult.fields.length === 0) {
    return {
      success: false,
      message: `Could not detect application form at ${job.applicationUrl}.${errorText}${warningText}`,
      jobId,
    };
  }

  return {
    success: true,
    message:
      unansweredQuestions.length > 0
        ? `Detected ${fillResult.fields.length} fields from the company's application — ${unansweredQuestions.length} need your answer.${warningText}`
        : `Filled ${fillResult.fields.length} fields from the company's application (not submitted yet).${warningText}`,
    jobId,
    data: {
      unansweredCount: unansweredQuestions.length,
      fieldCount: fillResult.fields.length,
      resumeUploaded: fillResult.resumeUploaded,
      source: "playwright",
    },
  };
}

async function fillFromMockForm({
  jobId,
  userId,
  job,
  profile,
  defaultResume,
  savedMap,
}: {
  jobId: string;
  userId: string;
  job: {
    company: string;
    industry: string | null;
    coverLetter: { content: string; isEdited: boolean } | null;
  };
  profile: Profile | null;
  defaultResume: Awaited<ReturnType<typeof getDefaultResume>>;
  savedMap: Map<string, string>;
}): Promise<AgentResult> {
  const formFields = getMockApplicationForm(job.company);
  const unansweredQuestions: string[] = [];

  for (const field of formFields) {
    let value: string | undefined;

    if (field.name === "cover_letter" && job.coverLetter) {
      value = job.coverLetter.content;
    }

    if (field.name === "resume" && defaultResume) {
      value = defaultResume.filePath
        ? serializeResumeFileAnswer(defaultResume, false)
        : getResumeAnswerLabel(defaultResume);
    }

    if (!value && profile && PROFILE_FIELD_MAP[field.name]) {
      value = PROFILE_FIELD_MAP[field.name](profile);
    }

    if (!value && field.name === "why_company" && profile?.summary) {
      value = `I am drawn to ${job.company} because of its reputation in ${job.industry ?? "the industry"}. ${profile.summary}`;
    }

    if (!value) {
      const key = normalizeQuestionKey(field.label);
      value = savedMap.get(key);
    }

    if (!value && field.sensitive) {
      const question = await prisma.applicationQuestion.create({
        data: {
          jobId,
          question: field.label,
          fieldName: field.name,
          isRequired: field.required,
          isSensitive: true,
          status: "pending",
        },
      });
      unansweredQuestions.push(question.id);
      continue;
    }

    if (!value && field.required) {
      const question = await prisma.applicationQuestion.create({
        data: {
          jobId,
          question: field.label,
          fieldName: field.name,
          isRequired: field.required,
          isSensitive: field.sensitive ?? false,
          status: "pending",
        },
      });
      unansweredQuestions.push(question.id);
      continue;
    }

    if (value) {
      await prisma.applicationAnswer.create({
        data: {
          jobId,
          fieldName: field.name,
          fieldLabel: field.label,
          value,
          isAutoFilled:
            field.name !== "cover_letter" || !job.coverLetter?.isEdited,
        },
      });
    }
  }

  const newStatus =
    unansweredQuestions.length > 0
      ? "needs_my_answer"
      : "ready_for_approval";

  await prisma.job.update({
    where: { id: jobId },
    data: { status: newStatus },
  });

  await prisma.agentLog.create({
    data: {
      userId,
      agentName: "application_filling",
      action: unansweredQuestions.length > 0 ? "needs_answers" : "form_filled",
      jobId,
      details: JSON.stringify({
        source: "mock",
        filled: formFields.length - unansweredQuestions.length,
        unanswered: unansweredQuestions.length,
        resumeId: defaultResume?.id,
        note: "No application URL — used generic form template",
      }),
      status: "success",
    },
  });

  return {
    success: true,
    message:
      unansweredQuestions.length > 0
        ? `Application partially filled (no apply URL) — ${unansweredQuestions.length} question(s) need your answer`
        : "Application form filled from template (no apply URL on this job)",
    jobId,
    data: { unansweredCount: unansweredQuestions.length, source: "mock" },
  };
}

export async function answerApplicationQuestion(
  questionId: string,
  answer: string,
  userId: string,
  saveForFuture = true
): Promise<AgentResult> {
  const question = await prisma.applicationQuestion.findFirst({
    where: { id: questionId },
    include: { job: true },
  });

  if (!question || question.job.userId !== userId) {
    return { success: false, message: "Question not found" };
  }

  await prisma.applicationQuestion.update({
    where: { id: questionId },
    data: { answer, status: "answered" },
  });

  await prisma.applicationAnswer.create({
    data: {
      jobId: question.jobId,
      fieldName: question.fieldName,
      fieldLabel: question.question,
      value: answer,
      isAutoFilled: false,
    },
  });

  if (saveForFuture) {
    const questionKey = normalizeQuestionKey(question.question);
    await prisma.savedManualAnswer.upsert({
      where: {
        userId_questionKey: { userId, questionKey },
      },
      create: {
        userId,
        questionKey,
        question: question.question,
        answer,
      },
      update: { answer },
    });
  }

  const pending = await prisma.applicationQuestion.count({
    where: { jobId: question.jobId, status: "pending" },
  });

  if (pending === 0) {
    await prisma.job.update({
      where: { id: question.jobId },
      data: { status: "ready_for_approval" },
    });
  }

  return {
    success: true,
    message:
      pending === 0
        ? "All questions answered — ready for approval"
        : "Answer saved",
    jobId: question.jobId,
  };
}

/**
 * Opens a visible browser with the application pre-filled using saved answers
 * and persisted portal login session. User reviews and submits in that window.
 */
export async function openPrefilledApplication(
  jobId: string,
  userId: string
): Promise<AgentResult> {
  const job = await prisma.job.findFirst({
    where: { id: jobId, userId },
    include: {
      coverLetter: true,
      applicationAnswers: true,
      applicationQuestions: true,
      resume: true,
    },
  });

  if (!job?.applicationUrl) {
    return {
      success: false,
      message: "No application URL for this job",
      jobId,
    };
  }

  const profile = await prisma.profile.findUnique({ where: { userId } });
  const defaultResume =
    job.resume ?? (await getDefaultResume(userId));
  const savedAnswers = await prisma.savedManualAnswer.findMany({
    where: { userId },
  });
  const savedMap = new Map(
    savedAnswers.map((a) => [a.questionKey, a.answer])
  );
  const savedFieldAnswers = buildSavedFieldAnswers(
    job.applicationAnswers,
    job.applicationQuestions
  );

  const fillResult = await runPlaywrightFillForJob(
    jobId,
    userId,
    { ...job, applicationUrl: job.applicationUrl },
    profile,
    defaultResume,
    savedMap,
    savedFieldAnswers,
    { keepBrowserOpen: true, headless: false, skipPortalAuth: false }
  );

  await prisma.agentLog.create({
    data: {
      userId,
      agentName: "application_filling",
      action: "opened_prefilled_browser",
      jobId,
      details: JSON.stringify({
        pageUrl: fillResult.pageUrl,
        fieldCount: fillResult.fields.length,
        filledCount: fillResult.outcomes.filter((o) => o.filledInBrowser).length,
        sessionSaved: fillResult.sessionSaved,
        authMessage: fillResult.authMessage,
      }),
      status: fillResult.success ? "success" : "partial",
    },
  });

  if (fillResult.errors.length > 0 && !fillResult.pageUrl) {
    return {
      success: false,
      message: `Could not open pre-filled application.${fillResult.errors.length ? ` ${fillResult.errors.join(" ")}` : ""}`,
      jobId,
    };
  }

  const warningText =
    fillResult.warnings.length > 0 ? ` ${fillResult.warnings.join(" ")}` : "";
  const errorText =
    fillResult.fields.length === 0 && fillResult.errors.length > 0
      ? ` ${fillResult.errors.join(" ")}`
      : "";

  return {
    success: true,
    message:
      fillResult.fields.length > 0
        ? `A Chrome window opened with your pre-filled application.${warningText}`
        : `A Chrome window opened at the application page.${errorText}${warningText} Complete any remaining fields manually.`,
    jobId,
    data: { pageUrl: fillResult.pageUrl },
  };
}

/**
 * Re-syncs saved answers to the live portal (headless). Call after editing answers in the app.
 */
export async function syncApplicationToPortal(
  jobId: string,
  userId: string
): Promise<AgentResult> {
  const job = await prisma.job.findFirst({
    where: { id: jobId, userId },
    include: {
      coverLetter: true,
      applicationAnswers: true,
      applicationQuestions: true,
      resume: true,
    },
  });

  if (!job?.applicationUrl) {
    return { success: false, message: "No application URL for this job", jobId };
  }

  const profile = await prisma.profile.findUnique({ where: { userId } });
  const defaultResume =
    job.resume ?? (await getDefaultResume(userId));
  const savedAnswers = await prisma.savedManualAnswer.findMany({
    where: { userId },
  });
  const savedMap = new Map(
    savedAnswers.map((a) => [a.questionKey, a.answer])
  );
  const savedFieldAnswers = buildSavedFieldAnswers(
    job.applicationAnswers,
    job.applicationQuestions
  );

  const fillResult = await runPlaywrightFillForJob(
    jobId,
    userId,
    { ...job, applicationUrl: job.applicationUrl },
    profile,
    defaultResume,
    savedMap,
    savedFieldAnswers,
    { headless: true, skipPortalAuth: true }
  );

  return {
    success: fillResult.success,
    message: fillResult.success
      ? `Synced ${fillResult.outcomes.filter((o) => o.filledInBrowser).length} fields to the portal.${fillResult.warnings.length ? ` ${fillResult.warnings.join(" ")}` : ""}`
      : `Sync failed.${fillResult.errors.length ? ` ${fillResult.errors.join(" ")}` : ""}`,
    jobId,
  };
}
