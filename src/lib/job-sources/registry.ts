import type { JobSourceAdapter, JobSearchContext, JobSourceResult } from "./types";
import { mockSource } from "./mock-source";
import { jsearchSource } from "./jsearch-source";
import { adzunaSource } from "./adzuna-source";
import { handshakeSource } from "./handshake-source";
import {
  filterListingsByPreferences,
  dedupeListings,
} from "./utils";

const ALL_SOURCES: JobSourceAdapter[] = [
  jsearchSource,
  adzunaSource,
  handshakeSource,
  mockSource,
];

export function getJobSources(): JobSourceAdapter[] {
  return ALL_SOURCES;
}

export function getActiveSources(): JobSourceAdapter[] {
  const realSources = ALL_SOURCES.filter(
    (s) => s.id !== "mock" && s.isConfigured()
  );

  if (realSources.length > 0) {
    return realSources;
  }

  // Fallback to mock when no API keys configured
  if (mockSource.isConfigured()) {
    return [mockSource];
  }

  return [];
}

export function getAllSourceStatuses() {
  return ALL_SOURCES.map((s) => s.getStatus());
}

export async function searchAllSources(
  ctx: JobSearchContext
): Promise<{
  listings: ReturnType<typeof dedupeListings>;
  results: JobSourceResult[];
  sourcesUsed: string[];
}> {
  const sources = getActiveSources();
  const results: JobSourceResult[] = [];

  for (const source of sources) {
    const result = await source.search(ctx);
    results.push(result);
  }

  let listings = results.flatMap((r) => r.listings);
  listings = filterListingsByPreferences(listings, ctx.preferences);
  listings = dedupeListings(listings);

  return {
    listings,
    results,
    sourcesUsed: sources.map((s) => s.id),
  };
}
