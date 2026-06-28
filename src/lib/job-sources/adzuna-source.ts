import type {
  JobListing,
  JobSourceAdapter,
  JobSearchContext,
  JobSourceStatus,
} from "./types";
import { extractSkillsFromDescription, normalizeRemoteType, prefArray } from "./utils";
import { buildSearchQueries, getLocationsFromPrefs } from "./location-utils";

interface AdzunaJob {
  id: string;
  title: string;
  company?: { display_name?: string };
  location?: { display_name?: string };
  description: string;
  redirect_url: string;
  salary_min?: number;
  salary_max?: number;
  contract_type?: string;
  created?: string;
}

interface AdzunaResponse {
  results?: AdzunaJob[];
  count?: number;
}

function mapAdzunaJob(job: AdzunaJob): JobListing {
  const description = job.description ?? "";
  return {
    externalId: String(job.id),
    source: "adzuna",
    title: job.title,
    company: job.company?.display_name ?? "Unknown Company",
    location: job.location?.display_name ?? "Not specified",
    remoteType: normalizeRemoteType(null, description),
    salaryMin: job.salary_min ? Math.round(job.salary_min) : undefined,
    salaryMax: job.salary_max ? Math.round(job.salary_max) : undefined,
    employmentType: job.contract_type?.toLowerCase().includes("contract")
      ? "contract"
      : "full-time",
    experienceLevel: "mid",
    description,
    applicationUrl: job.redirect_url,
    industry: "General",
    requiredSkills: extractSkillsFromDescription(description),
    postedAt: job.created,
  };
}

export const adzunaSource: JobSourceAdapter = {
  id: "adzuna",
  name: "Adzuna",
  boards: ["Adzuna"],

  isConfigured() {
    return !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);
  },

  getStatus(): JobSourceStatus {
    const configured = this.isConfigured();
    return {
      id: "adzuna",
      name: "Adzuna",
      description: "Free official job search API with salary data",
      boards: ["Adzuna"],
      enabled: configured,
      configured,
      requiresKey: "ADZUNA_APP_ID + ADZUNA_APP_KEY",
      signupUrl: "https://developer.adzuna.com/",
      note: configured
        ? "Connected — supplementary listings with salary filters"
        : "Free signup at developer.adzuna.com",
    };
  },

  async search(ctx: JobSearchContext) {
    const appId = process.env.ADZUNA_APP_ID;
    const appKey = process.env.ADZUNA_APP_KEY;

    if (!appId || !appKey) {
      return {
        sourceId: "adzuna",
        listings: [],
        error: "Adzuna credentials not configured",
      };
    }

    const prefs = ctx.preferences;
    const jobTitles = prefArray(prefs, "jobTitles");
    const what = jobTitles[0] ?? "software engineer";
    const searchQueries = buildSearchQueries(prefs);
    const whereTerms = getLocationsFromPrefs(prefs).filter(
      (l) => l.toLowerCase() !== "remote"
    );
    const country = process.env.ADZUNA_COUNTRY ?? "us";

    const allListings: JobListing[] = [];
    const seen = new Set<string>();
    const whereBatch = whereTerms.length > 0 ? whereTerms.slice(0, 3) : [""];

    for (const where of whereBatch) {
      const params = new URLSearchParams({
        app_id: appId,
        app_key: appKey,
        results_per_page: "20",
        what,
        "content-type": "application/json",
      });

      if (where) params.set("where", where);
      if (prefs?.salaryMin) params.set("salary_min", String(prefs.salaryMin));
      if (prefs?.salaryMax) params.set("salary_max", String(prefs.salaryMax));
      if (prefs?.remotePreference === "remote")
        params.set("what", `${what} remote`);

      try {
        const url = `https://api.adzuna.com/v1/api/jobs/${country}/search/1?${params}`;
        const res = await fetch(url, { next: { revalidate: 0 } });

        if (!res.ok) continue;

        const json = (await res.json()) as AdzunaResponse;
        for (const job of json.results ?? []) {
          const listing = mapAdzunaJob(job);
          if (!seen.has(listing.externalId)) {
            seen.add(listing.externalId);
            allListings.push(listing);
          }
        }
      } catch {
        // try next location
      }
    }

    if (allListings.length > 0) {
      return { sourceId: "adzuna", listings: allListings };
    }

    // Fallback single search using first query region
    const params = new URLSearchParams({
      app_id: appId,
      app_key: appKey,
      results_per_page: "20",
      what,
      "content-type": "application/json",
    });

    const fallbackWhere = searchQueries[0]?.match(/jobs in (.+)$/i)?.[1];
    if (fallbackWhere) params.set("where", fallbackWhere);

    try {
      const url = `https://api.adzuna.com/v1/api/jobs/${country}/search/1?${params}`;
      const res = await fetch(url, { next: { revalidate: 0 } });

      if (!res.ok) {
        const text = await res.text();
        return {
          sourceId: "adzuna",
          listings: [],
          error: `Adzuna API error ${res.status}: ${text.slice(0, 200)}`,
        };
      }

      const json = (await res.json()) as AdzunaResponse;
      const listings = (json.results ?? []).map(mapAdzunaJob);

      return { sourceId: "adzuna", listings };
    } catch (err) {
      return {
        sourceId: "adzuna",
        listings: [],
        error: err instanceof Error ? err.message : "Adzuna request failed",
      };
    }
  },
};
