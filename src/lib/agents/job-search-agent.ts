import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { scoreJobFit } from "@/lib/agents/fit-scoring";
import { searchAllSources } from "@/lib/job-sources";
import type { AgentResult } from "@/lib/types";

/**
 * AGENT 1: Job Search Agent
 *
 * Searches real job boards via source adapters, scores fit, and saves to database.
 *
 * Active sources (when API keys are set):
 *   - JSearch → LinkedIn, Indeed, Glassdoor, ZipRecruiter, Monster, etc.
 *   - Adzuna → official free API with salary filters
 *   - Handshake → stub (requires university partnership)
 *
 * Falls back to mock data when no API keys are configured.
 *
 * TODO: Add direct integrations when partnerships are approved:
 *   - Indeed Publisher API
 *   - LinkedIn Talent Solutions (partner-only)
 *   - Greenhouse / Lever / Workday board scrapers
 */
export async function runJobSearchAgent(userId?: string): Promise<AgentResult> {
  const uid = userId ?? getDefaultUserId();

  try {
    const [profile, preferences, existingJobs] = await Promise.all([
      prisma.profile.findUnique({ where: { userId: uid } }),
      prisma.jobPreferences.findUnique({ where: { userId: uid } }),
      prisma.job.findMany({
        where: { userId: uid },
        select: { externalId: true, source: true },
      }),
    ]);

    const existingKeys = new Set(
      existingJobs.map((j) => `${j.source}:${j.externalId}`)
    );

    const { listings, results, sourcesUsed } = await searchAllSources({
      profile,
      preferences,
    });

    const newListings = listings.filter(
      (j) => !existingKeys.has(`${j.source}:${j.externalId}`)
    );

    const createdJobs: string[] = [];
    const sourceCounts: Record<string, number> = {};

    for (const listing of newListings) {
      const fit = scoreJobFit(listing, profile, preferences);

      const job = await prisma.job.create({
        data: {
          userId: uid,
          externalId: listing.externalId,
          source: listing.source,
          title: listing.title,
          company: listing.company,
          location: listing.location,
          remoteType: listing.remoteType,
          salaryMin: listing.salaryMin,
          salaryMax: listing.salaryMax,
          employmentType: listing.employmentType,
          experienceLevel: listing.experienceLevel,
          description: listing.description,
          applicationUrl: listing.applicationUrl,
          industry: listing.industry,
          fitScore: fit.score,
          fitSummary: fit.summary,
          status: "new_matches",
        },
      });

      createdJobs.push(job.id);
      sourceCounts[listing.source] = (sourceCounts[listing.source] ?? 0) + 1;
    }

    const errors = results
      .filter((r) => r.error)
      .map((r) => `${r.sourceId}: ${r.error}`);

    await prisma.agentLog.create({
      data: {
        userId: uid,
        agentName: "job_search",
        action: "search_completed",
        details: JSON.stringify({
          sourcesUsed,
          found: newListings.length,
          totalFetched: listings.length,
          sourceCounts,
          errors: errors.length > 0 ? errors : undefined,
          jobIds: createdJobs,
        }),
        status: errors.length > 0 && createdJobs.length === 0 ? "error" : "success",
      },
    });

    const sourceSummary = Object.entries(sourceCounts)
      .map(([src, n]) => `${n} from ${src}`)
      .join(", ");

    const message =
      createdJobs.length > 0
        ? `Found ${createdJobs.length} new job matches${sourceSummary ? ` (${sourceSummary})` : ""}`
        : errors.length > 0
          ? `No new jobs found. Errors: ${errors.join("; ")}`
          : "No new job matches (all results already in database or filters too strict)";

    return {
      success: createdJobs.length > 0 || errors.length === 0,
      message,
      data: {
        count: createdJobs.length,
        jobIds: createdJobs,
        sourcesUsed,
        sourceCounts,
        errors: errors.length > 0 ? errors : undefined,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await prisma.agentLog.create({
      data: {
        userId: uid,
        agentName: "job_search",
        action: "search_failed",
        details: JSON.stringify({ error: message }),
        status: "error",
      },
    });
    return { success: false, message };
  }
}
