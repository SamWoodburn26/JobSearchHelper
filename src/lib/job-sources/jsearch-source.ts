import type {
  JobListing,
  JobSourceAdapter,
  JobSearchContext,
  JobSourceStatus,
} from "./types";
import {
  extractSkillsFromDescription,
  normalizePublisherSource,
  normalizeRemoteType,
  normalizeEmploymentType,
  mapExperienceLevel,
  prefArray,
} from "./utils";
import { buildSearchQueries } from "./location-utils";

interface JSearchJob {
  job_id: string;
  job_title?: string;
  employer_name?: string;
  job_city?: string;
  job_state?: string;
  job_country?: string;
  job_description?: string;
  job_apply_link?: string;
  job_publisher?: string;
  job_employment_type?: string;
  job_is_remote?: boolean;
  job_min_salary?: number;
  job_max_salary?: number;
  job_salary_period?: string;
}

interface JSearchResponse {
  status?: string;
  data?: JSearchJob[];
  message?: string;
}

function getJSearchConfig(): {
  url: string;
  headers: Record<string, string>;
} | null {
  const openWebKey = process.env.JSEARCH_API_KEY;
  if (openWebKey) {
    return {
      url: "https://api.openwebninja.com/jsearch/search",
      headers: { "x-api-key": openWebKey },
    };
  }

  const rapidKey = process.env.RAPIDAPI_KEY;
  if (rapidKey) {
    return {
      url: "https://jsearch.p.rapidapi.com/search",
      headers: {
        "x-rapidapi-key": rapidKey,
        "x-rapidapi-host": "jsearch.p.rapidapi.com",
      },
    };
  }

  return null;
}

function annualizeSalary(
  amount?: number,
  period?: string
): number | undefined {
  if (!amount) return undefined;
  const p = (period ?? "YEAR").toUpperCase();
  if (p === "HOUR") return Math.round(amount * 2080);
  if (p === "MONTH") return Math.round(amount * 12);
  return Math.round(amount);
}

function mapJSearchJob(job: JSearchJob): JobListing {
  const description = job.job_description ?? "";
  const location = [job.job_city, job.job_state, job.job_country]
    .filter(Boolean)
    .join(", ");

  return {
    externalId: job.job_id,
    source: normalizePublisherSource(job.job_publisher ?? "jsearch"),
    title: job.job_title ?? "Untitled Position",
    company: job.employer_name ?? "Unknown Company",
    location: location || "Not specified",
    remoteType: normalizeRemoteType(job.job_is_remote, description),
    salaryMin: annualizeSalary(job.job_min_salary, job.job_salary_period),
    salaryMax: annualizeSalary(job.job_max_salary, job.job_salary_period),
    employmentType: normalizeEmploymentType(job.job_employment_type),
    experienceLevel: "mid",
    description,
    applicationUrl: job.job_apply_link ?? "",
    industry: "Technology",
    requiredSkills: extractSkillsFromDescription(description),
  };
}

async function fetchJSearchPage(
  config: { url: string; headers: Record<string, string> },
  query: string,
  prefs: JobSearchContext["preferences"]
): Promise<JSearchJob[]> {
  const country = process.env.JOB_SEARCH_COUNTRY ?? "us";

  const params = new URLSearchParams({
    query,
    page: "1",
    num_pages: process.env.JOB_SEARCH_PAGES ?? "1",
    country,
    date_posted: process.env.JOB_SEARCH_DATE_POSTED ?? "month",
  });

  if (prefs?.remotePreference === "remote") {
    params.set("work_from_home", "true");
  }

  const employmentTypes = prefArray(prefs, "employmentTypes");
  const jsearchTypes = employmentTypes
    .map((t) => {
      if (t === "full-time") return "FULLTIME";
      if (t === "part-time") return "PARTTIME";
      if (t === "contract") return "CONTRACTOR";
      return null;
    })
    .filter(Boolean);
  if (jsearchTypes.length > 0) {
    params.set("employment_types", jsearchTypes.join(","));
  }

  const res = await fetch(`${config.url}?${params}`, {
    headers: config.headers,
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`JSearch API error ${res.status}: ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as JSearchResponse;
  return json.data ?? [];
}

export const jsearchSource: JobSourceAdapter = {
  id: "jsearch",
  name: "JSearch",
  boards: [
    "LinkedIn",
    "Indeed",
    "Glassdoor",
    "ZipRecruiter",
    "Monster",
    "CareerBuilder",
  ],

  isConfigured() {
    return getJSearchConfig() !== null;
  },

  getStatus(): JobSourceStatus {
    const configured = this.isConfigured();
    return {
      id: "jsearch",
      name: "JSearch (Job Aggregator)",
      description:
        "Real-time listings from Google for Jobs — covers LinkedIn, Indeed, Glassdoor, ZipRecruiter, and more",
      boards: this.boards,
      enabled: configured,
      configured,
      requiresKey: "JSEARCH_API_KEY or RAPIDAPI_KEY",
      signupUrl: "https://www.openwebninja.com/api/jsearch",
      note: configured
        ? "Connected — searches pull from major job boards"
        : "Add JSEARCH_API_KEY (openwebninja.com) or RAPIDAPI_KEY (rapidapi.com/jsearch)",
    };
  },

  async search(ctx: JobSearchContext) {
    const config = getJSearchConfig();
    if (!config) {
      return {
        sourceId: "jsearch",
        listings: [],
        error: "JSearch API key not configured",
      };
    }

    const prefs = ctx.preferences;
    const queries = buildSearchQueries(prefs);
    const maxQueries = parseInt(
      process.env.JOB_SEARCH_MAX_QUERIES ?? "6",
      10
    );
    const queriesToRun = queries.slice(0, maxQueries);

    const expLevels = prefArray(prefs, "experienceLevels");
    const requirements: string[] = [];
    if (expLevels.includes("entry")) requirements.push("no_experience");
    if (expLevels.includes("senior"))
      requirements.push("more_than_3_years_experience");

    const allJobs: JSearchJob[] = [];
    const errors: string[] = [];

    for (const query of queriesToRun) {
      try {
        const jobs = await fetchJSearchPage(config, query, prefs);
        allJobs.push(...jobs);
      } catch (err) {
        errors.push(
          err instanceof Error ? `${query}: ${err.message}` : `Failed: ${query}`
        );
      }
    }

    const seen = new Set<string>();
    const listings: JobListing[] = [];

    for (const job of allJobs) {
      if (seen.has(job.job_id)) continue;
      seen.add(job.job_id);
      listings.push(mapJSearchJob(job));
    }

    if (expLevels.length > 0) {
      listings.forEach((l) => {
        l.experienceLevel = mapExperienceLevel(requirements.join(","));
      });
    }

    if (listings.length === 0 && errors.length > 0) {
      return {
        sourceId: "jsearch",
        listings: [],
        error: errors.join("; "),
      };
    }

    return { sourceId: "jsearch", listings };
  },
};
