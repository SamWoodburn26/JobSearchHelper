import type { EducationEntry, ProfileData, WorkHistoryEntry } from "@/lib/types";

export interface ExtractedProfileResult {
  profile: Partial<ProfileData>;
  extractedFields: string[];
  warnings: string[];
}

const SECTION_HEADERS =
  /^(skills|technical skills|core competencies|technologies|experience|work experience|employment history|professional experience|work history|education|academic background|summary|professional summary|profile|objective|about me|contact|projects)$/i;

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_RE =
  /(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}/;
const LINKEDIN_RE =
  /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+\/?/i;
const GITHUB_RE =
  /(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+\/?/i;
const URL_RE = /https?:\/\/[^\s)]+/gi;
const DATE_RANGE_RE =
  /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\b\d{1,2}\/\d{4}|\b\d{4})\s*[-–—to]+\s*(\b(?:present|current|now|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\b\d{1,2}\/\d{4}|\b\d{4}))/i;
const YEAR_RANGE_RE = /(\d{4})\s*[-–—]\s*(\d{4}|present|current)/i;

/**
 * Parse resume plain text into structured profile fields using heuristics.
 *
 * TODO: Replace or augment with OpenAI structured extraction for higher accuracy:
 *   const completion = await openai.chat.completions.create({
 *     model: "gpt-4o",
 *     response_format: { type: "json_object" },
 *     messages: [{ role: "user", content: `Extract profile JSON from:\n${text}` }],
 *   });
 */
export function extractProfileFromResumeText(
  text: string
): ExtractedProfileResult {
  const warnings: string[] = [];
  const extractedFields: string[] = [];
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const profile: Partial<ProfileData> = {
    skills: [],
    education: [],
    workHistory: [],
  };

  const email = text.match(EMAIL_RE)?.[0];
  if (email) {
    profile.email = email;
    extractedFields.push("email");
  }

  const phone = text.match(PHONE_RE)?.[0];
  if (phone) {
    profile.phone = phone.replace(/\s+/g, " ").trim();
    extractedFields.push("phone");
  }

  const linkedIn = text.match(LINKEDIN_RE)?.[0];
  if (linkedIn) {
    profile.linkedIn = linkedIn.startsWith("http")
      ? linkedIn
      : `https://${linkedIn}`;
    extractedFields.push("linkedIn");
  }

  const github = text.match(GITHUB_RE)?.[0];
  if (github) {
    profile.github = github.startsWith("http") ? github : `https://${github}`;
    extractedFields.push("github");
  }

  const urls = text.match(URL_RE) ?? [];
  const portfolio = urls.find(
    (u) =>
      !u.toLowerCase().includes("linkedin.com") &&
      !u.toLowerCase().includes("github.com")
  );
  if (portfolio) {
    profile.portfolio = portfolio;
    extractedFields.push("portfolio");
  }

  const name = extractName(lines, email);
  if (name.firstName) {
    profile.firstName = name.firstName;
    profile.lastName = name.lastName;
    extractedFields.push("name");
  }

  const sections = splitIntoSections(lines);

  const summary = sections.get("summary") ?? sections.get("objective");
  if (summary) {
    profile.summary = summary.slice(0, 1200);
    extractedFields.push("summary");
  }

  const skillsText =
    sections.get("skills") ?? sections.get("technical skills");
  if (skillsText) {
    profile.skills = parseSkills(skillsText);
    if (profile.skills.length > 0) extractedFields.push("skills");
  }

  const experienceText =
    sections.get("experience") ??
    sections.get("work experience") ??
    sections.get("professional experience");
  if (experienceText) {
    profile.workHistory = parseWorkHistory(experienceText);
    if (profile.workHistory.length > 0) extractedFields.push("workHistory");
  }

  const educationText = sections.get("education");
  if (educationText) {
    profile.education = parseEducation(educationText);
    if (profile.education.length > 0) extractedFields.push("education");
  }

  if (extractedFields.length === 0) {
    warnings.push(
      "Could not detect structured sections. Try a text-based PDF or DOCX with clear headings (Experience, Education, Skills)."
    );
  }

  if (!profile.workHistory?.length && !profile.education?.length) {
    warnings.push(
      "No work history or education found — you may need to fill these in manually."
    );
  }

  return { profile, extractedFields, warnings };
}

function extractName(
  lines: string[],
  email?: string
): { firstName?: string; lastName?: string } {
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const line = lines[i];
    if (SECTION_HEADERS.test(line)) continue;
    if (EMAIL_RE.test(line) || PHONE_RE.test(line) || /https?:\/\//i.test(line))
      continue;
    if (line.length > 50 || line.includes("@")) continue;
    if (/^(resume|curriculum vitae|cv)$/i.test(line)) continue;

    const words = line.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 5) {
      return {
        firstName: words[0],
        lastName: words.slice(1).join(" "),
      };
    }
  }

  if (email) {
    const local = email.split("@")[0];
    const parts = local.split(/[._-]/).filter(Boolean);
    if (parts.length >= 2) {
      return {
        firstName: capitalize(parts[0]),
        lastName: capitalize(parts.slice(1).join(" ")),
      };
    }
  }

  return {};
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function splitIntoSections(lines: string[]): Map<string, string> {
  const sections = new Map<string, string>();
  let currentKey: string | null = null;
  const currentLines: string[] = [];

  function flush() {
    if (currentKey && currentLines.length > 0) {
      sections.set(currentKey, currentLines.join("\n").trim());
    }
    currentLines.length = 0;
  }

  for (const line of lines) {
    const headerMatch = line.match(/^([A-Za-z][A-Za-z\s]{2,30})$/);
    if (headerMatch && SECTION_HEADERS.test(line.trim())) {
      flush();
      currentKey = line.trim().toLowerCase();
      continue;
    }

    if (currentKey) {
      currentLines.push(line);
    }
  }

  flush();
  return sections;
}

function parseSkills(text: string): string[] {
  const items = text
    .split(/[\n,•|·]/)
    .map((s) => s.replace(/^[-*•]\s*/, "").trim())
    .filter((s) => s.length > 1 && s.length < 60);

  return Array.from(new Set(items)).slice(0, 40);
}

function parseWorkHistory(text: string): WorkHistoryEntry[] {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 10);
  const entries: WorkHistoryEntry[] = [];

  for (const block of blocks) {
    const entry = parseWorkBlock(block);
    if (entry) entries.push(entry);
  }

  if (entries.length === 0) {
    const lines = text.split("\n").filter(Boolean);
    if (lines.length >= 2) {
      entries.push({
        company: lines[1] ?? "",
        title: lines[0] ?? "",
        startDate: "",
        endDate: "",
        description: lines.slice(2).join(" ").slice(0, 500),
      });
    }
  }

  return entries.slice(0, 10);
}

function parseWorkBlock(block: string): WorkHistoryEntry | null {
  const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;

  const dateMatch =
    block.match(DATE_RANGE_RE) ?? block.match(YEAR_RANGE_RE);

  let startDate = "";
  let endDate = "";
  if (dateMatch) {
    startDate = normalizeDate(dateMatch[1]);
    endDate = normalizeDate(dateMatch[2]);
  }

  const titleLine = lines[0];
  const companyLine = lines[1] ?? "";

  const pipeParts = titleLine.split("|").map((p) => p.trim());
  let title = titleLine;
  let company = companyLine;

  if (pipeParts.length >= 2) {
    title = pipeParts[0];
    company = pipeParts[1];
    if (pipeParts[2] && !startDate) {
      const dates = pipeParts[2].match(YEAR_RANGE_RE);
      if (dates) {
        startDate = dates[1];
        endDate = dates[2];
      }
    }
  } else if (/\bat\b/i.test(titleLine)) {
    const atSplit = titleLine.split(/\s+at\s+/i);
    title = atSplit[0] ?? titleLine;
    company = atSplit[1] ?? companyLine;
  }

  const descriptionStart = dateMatch ? 1 : 2;
  const description = lines
    .slice(descriptionStart)
    .filter((l) => !DATE_RANGE_RE.test(l) && !YEAR_RANGE_RE.test(l))
    .join(" ")
    .slice(0, 600);

  if (!title && !company) return null;

  return {
    title: title.replace(DATE_RANGE_RE, "").replace(YEAR_RANGE_RE, "").trim(),
    company: company.replace(DATE_RANGE_RE, "").replace(YEAR_RANGE_RE, "").trim(),
    startDate,
    endDate,
    description,
  };
}

function parseEducation(text: string): EducationEntry[] {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 5);
  const entries: EducationEntry[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const line = lines.join(" | ");
    const yearMatch = line.match(YEAR_RANGE_RE);

    const degreeMatch = line.match(
      /\b(B\.?S\.?|B\.?A\.?|M\.?S\.?|M\.?A\.?|M\.?B\.?A\.?|Ph\.?D\.?|Bachelor|Master|Associate)[^|,\n]*/i
    );

    entries.push({
      degree: degreeMatch?.[0]?.trim() ?? lines[0] ?? "",
      field: extractFieldOfStudy(line),
      school: extractSchool(line, lines),
      startYear: yearMatch?.[1] ?? "",
      endYear: yearMatch?.[2] ?? "",
    });
  }

  return entries.slice(0, 5);
}

function extractFieldOfStudy(line: string): string {
  const inMatch = line.match(/\bin\s+([A-Za-z\s]+?)(?:\s*\||\s*$|\s*\d{4})/i);
  return inMatch?.[1]?.trim() ?? "";
}

function extractSchool(line: string, lines: string[]): string {
  const uniMatch = line.match(
    /(?:University|College|Institute|School)[^|,\n]*/i
  );
  if (uniMatch) return uniMatch[0].trim();
  return lines[lines.length > 1 ? 1 : 0] ?? "";
}

function normalizeDate(raw: string): string {
  const lower = raw.toLowerCase().trim();
  if (lower === "present" || lower === "current" || lower === "now") {
    return "present";
  }
  const year = raw.match(/\d{4}/)?.[0];
  return year ?? raw.trim();
}

/** Merge extracted data into existing profile — extracted values fill empty fields */
export function mergeProfileData(
  existing: Partial<ProfileData>,
  extracted: Partial<ProfileData>,
  overwrite = false
): ProfileData {
  const scalar = <K extends keyof ProfileData>(key: K): ProfileData[K] | undefined => {
    const ext = extracted[key];
    const cur = existing[key];
    if (overwrite && ext !== undefined && ext !== "") return ext as ProfileData[K];
    if (cur !== undefined && cur !== "" && cur !== null) return cur as ProfileData[K];
    return ext as ProfileData[K];
  };

  return {
    firstName: scalar("firstName") ?? "",
    lastName: scalar("lastName") ?? "",
    email: scalar("email") ?? "",
    phone: scalar("phone") ?? "",
    address: scalar("address") ?? "",
    city: scalar("city") ?? "",
    state: scalar("state") ?? "",
    zipCode: scalar("zipCode") ?? "",
    country: scalar("country") ?? "",
    linkedIn: scalar("linkedIn") ?? "",
    github: scalar("github") ?? "",
    portfolio: scalar("portfolio") ?? "",
    summary: scalar("summary") ?? "",
    skills:
      overwrite && extracted.skills?.length
        ? extracted.skills
        : mergeArrays(existing.skills, extracted.skills),
    education:
      overwrite && extracted.education?.length
        ? extracted.education
        : mergeArrays(existing.education, extracted.education),
    workHistory:
      overwrite && extracted.workHistory?.length
        ? extracted.workHistory
        : mergeArrays(existing.workHistory, extracted.workHistory),
    salaryMin: scalar("salaryMin"),
    salaryMax: scalar("salaryMax"),
    workAuth: scalar("workAuth") ?? "",
    startDate: scalar("startDate") ?? "",
  };
}

function mergeArrays<T>(existing?: T[], incoming?: T[]): T[] {
  const a = existing ?? [];
  const b = incoming ?? [];
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  return [...a, ...b];
}
