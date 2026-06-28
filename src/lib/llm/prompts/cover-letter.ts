import { parseJsonArray } from "@/lib/utils";
import type { Profile } from "@prisma/client";
import type { OllamaMessage } from "../ollama";

const MAX_RESUME_CHARS = 6_000;
const MAX_JOB_DESC_CHARS = 8_000;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n\n[... truncated for length ...]`;
}

function formatProfileSection(profile: Profile | null): string {
  if (!profile) return "No structured profile on file.";

  const skills = parseJsonArray<string>(profile.skills);
  const education = parseJsonArray<{
    school: string;
    degree: string;
    field: string;
    startYear: string;
    endYear: string;
  }>(profile.education);
  const workHistory = parseJsonArray<{
    company: string;
    title: string;
    startDate: string;
    endDate: string;
    description: string;
  }>(profile.workHistory);

  const lines: string[] = [];

  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  if (name) lines.push(`Name: ${name}`);
  if (profile.email) lines.push(`Email: ${profile.email}`);
  if (profile.phone) lines.push(`Phone: ${profile.phone}`);
  if (profile.city || profile.state) {
    lines.push(
      `Location: ${[profile.city, profile.state, profile.country].filter(Boolean).join(", ")}`
    );
  }
  if (profile.linkedIn) lines.push(`LinkedIn: ${profile.linkedIn}`);
  if (profile.github) lines.push(`GitHub: ${profile.github}`);
  if (profile.portfolio) lines.push(`Portfolio: ${profile.portfolio}`);
  if (profile.summary) lines.push(`\nSummary:\n${profile.summary}`);
  if (skills.length) lines.push(`\nSkills: ${skills.join(", ")}`);
  if (profile.workAuth) lines.push(`Work authorization: ${profile.workAuth}`);
  if (profile.startDate) lines.push(`Available start: ${profile.startDate}`);

  if (workHistory.length) {
    lines.push("\nWork history:");
    for (const role of workHistory) {
      lines.push(
        ` ${role.title} at ${role.company} (${role.startDate}  ${role.endDate || "Present"})`
      );
      if (role.description) lines.push(`  ${role.description}`);
    }
  }

  if (education.length) {
    lines.push("\nEducation:");
    for (const edu of education) {
      lines.push(
        ` ${edu.degree} in ${edu.field}, ${edu.school} (${edu.startYear} – ${edu.endYear})`
      );
    }
  }

  return lines.join("\n");
}

export function buildCoverLetterPrompt(input: {
  profile: Profile | null;
  resumeText: string | null;
  jobTitle: string;
  company: string;
  jobDescription: string;
}): OllamaMessage[] {
  const candidateName =
    [input.profile?.firstName, input.profile?.lastName]
      .filter(Boolean)
      .join(" ") || "the candidate";

  const system = `You are an expert cover letter writer for job applications.

Write ONE professional cover letter tailored to the specific job posting.

Rules:
- Use ONLY facts from the candidate's resume and profile. Never invent employers, degrees, skills, or achievements.
- Length: 250–400 words.
- Tone: professional, specific, and confident — not generic or overly flowery.
- Structure: greeting, 3–4 short paragraphs, sign-off with the candidate's real name.
- Reference concrete skills and experience that match the job description.
- Explain genuine interest in the company and role using details from the job posting when possible.
- Output plain text only. No markdown, bullet lists, headers, or meta-commentary.
- After you write the letter you MUST read it over and fix any grammatical errors, like extra hyphens.
- You MUST begin the letter with first line: 'Samantha Woodburn' second line 'scwoodburn9203@gmail.com'.`;

  const user = `Write a cover letter for this application.

## Candidate profile
${formatProfileSection(input.profile)}

## Resume
${input.resumeText ? truncate(input.resumeText, MAX_RESUME_CHARS) : "No resume text available — rely on profile data only."}

## Job
Title: ${input.jobTitle}
Company: ${input.company}

Description:
${truncate(input.jobDescription, MAX_JOB_DESC_CHARS)}

Sign the letter as: ${candidateName}`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}
