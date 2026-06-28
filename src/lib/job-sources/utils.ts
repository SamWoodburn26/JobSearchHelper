import type { JobListing, PreferencesInput } from "./types";
import { parseJsonArray } from "@/lib/utils";
import {
  buildSearchQueries,
  getLocationsFromPrefs,
  jobMatchesPreferredLocations,
  jobMatchesPreferredTitles,
} from "./location-utils";

export function prefArray(
  prefs: PreferencesInput,
  key:
    | "jobTitles"
    | "locations"
    | "employmentTypes"
    | "experienceLevels"
    | "skills"
    | "industries"
    | "includeCompanies"
    | "excludeCompanies"
): string[] {
  if (!prefs) return [];
  const val = prefs[key];
  if (Array.isArray(val)) return val;
  return parseJsonArray<string>(val as string);
}

const SKILL_KEYWORDS = [
  "typescript",
  "javascript",
  "python",
  "react",
  "node.js",
  "nodejs",
  "next.js",
  "java",
  "aws",
  "docker",
  "kubernetes",
  "postgresql",
  "sql",
  "mongodb",
  "graphql",
  "rest",
  "api",
  "tailwind",
  "css",
  "html",
  "go",
  "rust",
  "c++",
  "machine learning",
  "ai",
  "langchain",
  "figma",
  "agile",
  "scrum",
  "ci/cd",
  "terraform",
  "redis",
  "kafka",
];

export function buildSearchQuery(prefs: PreferencesInput): string {
  const queries = buildSearchQueries(prefs);
  return queries[0] ?? "software engineer jobs in United States";
}

export { buildSearchQueries } from "./location-utils";

export function extractSkillsFromDescription(description: string): string[] {
  const lower = description.toLowerCase();
  const found = SKILL_KEYWORDS.filter((skill) => lower.includes(skill));
  return Array.from(new Set(found.map((s) => s.charAt(0).toUpperCase() + s.slice(1))));
}

export function normalizePublisherSource(publisher: string): string {
  const p = publisher.toLowerCase();
  if (p.includes("linkedin")) return "linkedin";
  if (p.includes("indeed")) return "indeed";
  if (p.includes("glassdoor")) return "glassdoor";
  if (p.includes("ziprecruiter") || p.includes("zip recruiter")) return "ziprecruiter";
  if (p.includes("handshake")) return "handshake";
  if (p.includes("monster")) return "monster";
  if (p.includes("careerbuilder")) return "careerbuilder";
  if (p.includes("simplyhired")) return "simplyhired";
  return p.replace(/\s+/g, "_").slice(0, 32) || "unknown";
}

export function normalizeRemoteType(
  isRemote?: boolean | null,
  description?: string
): string {
  if (isRemote === true) return "remote";
  const lower = (description ?? "").toLowerCase();
  if (lower.includes("hybrid")) return "hybrid";
  if (lower.includes("remote")) return "remote";
  if (lower.includes("on-site") || lower.includes("onsite")) return "on-site";
  return "unknown";
}

export function normalizeEmploymentType(raw?: string | null): string {
  if (!raw) return "full-time";
  const lower = raw.toLowerCase();
  if (lower.includes("contract")) return "contract";
  if (lower.includes("part")) return "part-time";
  if (lower.includes("intern")) return "internship";
  return "full-time";
}

export function mapExperienceLevel(requirements?: string): string {
  if (!requirements) return "mid";
  if (requirements.includes("no_experience")) return "entry";
  if (requirements.includes("under_3")) return "mid";
  if (requirements.includes("more_than_3")) return "senior";
  return "mid";
}

export function filterListingsByPreferences(
  listings: JobListing[],
  prefs: PreferencesInput
): JobListing[] {
  if (!prefs) return listings;

  let filtered = [...listings];

  const excludeCompanies = prefArray(prefs, "excludeCompanies");
  const jobTitles = prefArray(prefs, "jobTitles");
  const locations = getLocationsFromPrefs(prefs);

  if (excludeCompanies.length > 0) {
    filtered = filtered.filter(
      (j) =>
        !excludeCompanies.some(
          (c) => c.toLowerCase() === j.company.toLowerCase()
        )
    );
  }

  if (jobTitles.length > 0) {
    filtered = filtered.filter((j) =>
      jobMatchesPreferredTitles(j.title, jobTitles)
    );
  }

  if (locations.length > 0) {
    filtered = filtered.filter((j) =>
      jobMatchesPreferredLocations(j, locations, prefs.remotePreference)
    );
  }

  if (prefs.remotePreference && prefs.remotePreference !== "any") {
    filtered = filtered.filter(
      (j) =>
        j.remoteType === prefs.remotePreference ||
        j.remoteType === "unknown"
    );
  }

  if (prefs.salaryMin) {
    filtered = filtered.filter(
      (j) => !j.salaryMax || j.salaryMax >= prefs.salaryMin!
    );
  }

  return filtered;
}

export function dedupeListings(listings: JobListing[]): JobListing[] {
  const seen = new Set<string>();
  return listings.filter((j) => {
    const key = `${j.source}:${j.externalId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
