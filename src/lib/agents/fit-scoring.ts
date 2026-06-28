import type { Profile, JobPreferences } from "@prisma/client";
import type { FitAnalysis, JobListing } from "@/lib/types";
import { parseJsonArray } from "@/lib/utils";

/**
 * Fit scoring engine — compares job listings against user profile and preferences.
 * TODO: Enhance with embedding-based semantic similarity using OpenAI embeddings.
 */
export function scoreJobFit(
  job: JobListing,
  profile: Profile | null,
  preferences: JobPreferences | null
): FitAnalysis {
  const reasons: string[] = [];
  let score = 50; // baseline

  const userSkills = profile ? parseJsonArray<string>(profile.skills) : [];
  const prefSkills = preferences ? parseJsonArray<string>(preferences.skills) : [];
  const allUserSkills = Array.from(new Set([...userSkills, ...prefSkills])).map((s) =>
    s.toLowerCase()
  );

  const jobSkillsLower = job.requiredSkills.map((s) => s.toLowerCase());
  const matchedSkills = jobSkillsLower.filter((js) =>
    allUserSkills.some(
      (us) => us.includes(js) || js.includes(us) || similarity(us, js) > 0.7
    )
  );
  const missingSkills = job.requiredSkills.filter(
    (js) => !matchedSkills.includes(js.toLowerCase())
  );

  const skillMatchRatio =
    job.requiredSkills.length > 0
      ? matchedSkills.length / job.requiredSkills.length
      : 0.5;
  score += skillMatchRatio * 30;

  if (matchedSkills.length > 0) {
    reasons.push(
      `Matched ${matchedSkills.length}/${job.requiredSkills.length} required skills: ${matchedSkills.join(", ")}`
    );
  }
  if (missingSkills.length > 0) {
    reasons.push(`Missing skills: ${missingSkills.join(", ")}`);
    score -= missingSkills.length * 2;
  }

  // Remote preference
  if (preferences) {
    const remotePref = preferences.remotePreference;
    if (remotePref !== "any") {
      if (job.remoteType === remotePref) {
        score += 10;
        reasons.push(`Matches your ${remotePref} work preference`);
      } else {
        score -= 8;
        reasons.push(
          `Job is ${job.remoteType} but you prefer ${remotePref}`
        );
      }
    }

    // Salary range
    if (preferences.salaryMin && job.salaryMax) {
      if (job.salaryMax >= preferences.salaryMin) {
        score += 5;
        reasons.push("Salary range meets your minimum");
      } else {
        score -= 10;
        reasons.push("Salary may be below your minimum");
      }
    }

    // Employment type
    const empTypes = parseJsonArray<string>(preferences.employmentTypes);
    if (empTypes.length > 0) {
      if (empTypes.includes(job.employmentType)) {
        score += 5;
        reasons.push(`Matches ${job.employmentType} preference`);
      } else {
        score -= 5;
        reasons.push(`Job is ${job.employmentType}, you prefer ${empTypes.join("/")}`);
      }
    }

    // Experience level
    const expLevels = parseJsonArray<string>(preferences.experienceLevels);
    if (expLevels.length > 0 && expLevels.includes(job.experienceLevel)) {
      score += 5;
      reasons.push(`Matches ${job.experienceLevel} experience level`);
    }

    // Industry
    const industries = parseJsonArray<string>(preferences.industries);
    if (industries.length > 0 && industries.includes(job.industry)) {
      score += 5;
      reasons.push(`In preferred industry: ${job.industry}`);
    }

    // Company exclusions
    const excludeCompanies = parseJsonArray<string>(preferences.excludeCompanies);
    if (
      excludeCompanies.some(
        (c) => c.toLowerCase() === job.company.toLowerCase()
      )
    ) {
      score -= 30;
      reasons.push(`Company "${job.company}" is on your avoid list`);
    }

    // Company inclusions
    const includeCompanies = parseJsonArray<string>(preferences.includeCompanies);
    if (
      includeCompanies.some(
        (c) => c.toLowerCase() === job.company.toLowerCase()
      )
    ) {
      score += 15;
      reasons.push(`Company "${job.company}" is on your target list`);
    }

    // Job title match
    const jobTitles = parseJsonArray<string>(preferences.jobTitles);
    if (jobTitles.length > 0) {
      const titleMatch = jobTitles.some((t) =>
        job.title.toLowerCase().includes(t.toLowerCase())
      );
      if (titleMatch) {
        score += 10;
        reasons.push("Job title matches your search criteria");
      }
    }
  }

  // Work history relevance
  if (profile) {
    const workHistory = parseJsonArray<{ title: string; company: string }>(
      profile.workHistory
    );
    const relevantExp = workHistory.some(
      (w) =>
        job.title.toLowerCase().includes(w.title.toLowerCase().split(" ")[0]) ||
        job.company.toLowerCase() === w.company.toLowerCase()
    );
    if (relevantExp) {
      score += 8;
      reasons.push("Your work history aligns with this role");
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  const summary =
    score >= 80
      ? `Strong fit (${score}/100). ${reasons.slice(0, 2).join(". ")}.`
      : score >= 60
        ? `Moderate fit (${score}/100). ${reasons.slice(0, 2).join(". ")}.`
        : `Weak fit (${score}/100). ${reasons.slice(0, 2).join(". ")}.`;

  return {
    score,
    summary,
    matchedSkills: matchedSkills.map(
      (m) => job.requiredSkills.find((rs) => rs.toLowerCase() === m) ?? m
    ),
    missingSkills,
    reasons,
  };
}

function similarity(a: string, b: string): number {
  const longer = a.length > b.length ? a : b;
  const shorter = a.length > b.length ? b : a;
  if (longer.length === 0) return 1;
  const costs: number[] = [];
  for (let i = 0; i <= shorter.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= longer.length; j++) {
      if (i === 0) {
        costs[j] = j;
      } else if (j > 0) {
        let newValue = costs[j - 1];
        if (shorter.charAt(i - 1) !== longer.charAt(j - 1)) {
          newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
        }
        costs[j - 1] = lastValue;
        lastValue = newValue;
      }
    }
    if (i > 0) costs[longer.length] = lastValue;
  }
  return 1 - (costs[longer.length] ?? 0) / longer.length;
}
