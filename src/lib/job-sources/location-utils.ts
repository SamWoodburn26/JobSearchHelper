import type { JobListing, PreferencesInput } from "./types";
import { parseJsonArray } from "@/lib/utils";

function prefArray(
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

/** Flatten locations — handles entries that were saved as one comma-separated string */
export function parseLocations(raw: string[]): string[] {
  const expanded = raw.flatMap((entry) =>
    entry
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  return Array.from(new Set(expanded));
}

export function getLocationsFromPrefs(prefs: PreferencesInput): string[] {
  return parseLocations(prefArray(prefs, "locations"));
}

const LONG_ISLAND_TOWNS = new Set(
  [
    "huntington",
    "huntington station",
    "melville",
    "plainview",
    "hicksville",
    "syosset",
    "jericho",
    "woodbury",
    "bethpage",
    "farmingdale",
    "massapequa",
    "massapequa park",
    "seaford",
    "wantagh",
    "levittown",
    "east meadow",
    "westbury",
    "garden city",
    "mineola",
    "carle place",
    "new hyde park",
    "floral park",
    "rockville centre",
    "lynbrook",
    "valley stream",
    "freeport",
    "baldwin",
    "oceanside",
    "long beach",
    "glen cove",
    "port washington",
    "great neck",
    "roslyn",
    "manhasset",
    "commack",
    "smithtown",
    "hauppauge",
    "nesconset",
    "st. james",
    "st james",
    "kings park",
    "northport",
    "east northport",
    "ronkonkoma",
    "bohemia",
    "holbrook",
    "holtsville",
    "patchogue",
    "blue point",
    "sayville",
    "bayport",
    "oakdale",
    "islip",
    "east islip",
    "bay shore",
    "brentwood",
    "deer park",
    "babylon",
    "west babylon",
    "lindenhurst",
    "copiague",
    "amityville",
    "medford",
    "coram",
    "selden",
    "centereach",
    "lake grove",
    "stony brook",
    "setauket",
    "port jefferson",
    "port jefferson station",
    "mount sinai",
    "miller place",
    "rocky point",
    "wading river",
    "riverhead",
    "hampton bays",
    "westhampton",
    "westhampton beach",
    "southampton",
    "east hampton",
  ].map((s) => s.toLowerCase())
);

export function isLongIslandArea(locations: string[]): boolean {
  const lower = locations.map((l) => l.toLowerCase());
  if (lower.some((l) => l.includes("long island"))) return true;

  const liMatches = lower.filter((l) =>
    LONG_ISLAND_TOWNS.has(l) ||
    Array.from(LONG_ISLAND_TOWNS).some((t) => l.includes(t) || t.includes(l))
  );
  return liMatches.length >= 3 || locations.length >= 8;
}

/** Broad regions + a few specific towns to query job APIs with */
export function getSearchLocationTerms(locations: string[]): string[] {
  const normalized = parseLocations(locations);
  if (normalized.length === 0) return ["United States"];

  const terms: string[] = [];
  const lower = normalized.map((l) => l.toLowerCase());

  if (lower.includes("remote")) {
    terms.push("Remote");
  }

  if (isLongIslandArea(normalized)) {
    terms.push("Long Island, NY");
    terms.push("Nassau County, NY");
    terms.push("Suffolk County, NY");
  }

  const specificTowns = normalized.filter((l) => {
    const low = l.toLowerCase();
    return low !== "remote" && low !== "new york" && low !== "united states";
  });

  const maxTownQueries = parseInt(process.env.JOB_SEARCH_LOCATION_BATCHES ?? "4", 10);
  for (const town of specificTowns.slice(0, maxTownQueries)) {
    const hasState = /\b(AZ|CA|CO|CT|FL|GA|IL|MA|MD|NC|NJ|NY|PA|TX|VA|WA)\b/i.test(town);
    terms.push(hasState ? town : `${town}, NY`);
  }

  if (lower.includes("new york")) {
    terms.push("New York, NY");
  }

  if (terms.length === 0) {
    terms.push(normalized[0]);
  }

  return Array.from(new Set(terms));
}

export function buildSearchQueries(prefs: PreferencesInput): string[] {
  const jobTitles = prefArray(prefs, "jobTitles");
  const title = jobTitles[0] ?? "software engineer";
  const regions = getSearchLocationTerms(getLocationsFromPrefs(prefs));

  return regions.map((region) => {
    if (region.toLowerCase() === "remote") {
      return `${title} remote jobs`;
    }
    return `${title} jobs in ${region}`;
  });
}

export function jobMatchesPreferredLocations(
  job: Pick<JobListing, "location" | "remoteType" | "description">,
  locations: string[],
  remotePreference?: string
): boolean {
  if (locations.length === 0) return true;

  const normalized = parseLocations(locations);
  const jobLoc = job.location.toLowerCase();
  const jobDesc = job.description.toLowerCase();

  const remoteOk = remotePreference !== "on-site";
  if (
    remoteOk &&
    (job.remoteType === "remote" ||
      jobLoc.includes("remote") ||
      jobDesc.includes("work from home"))
  ) {
    return true;
  }

  for (const pref of normalized) {
    const low = pref.toLowerCase();
    if (low === "remote") continue;
    if (jobLoc.includes(low) || jobDesc.includes(low)) return true;
  }

  if (isLongIslandArea(normalized)) {
    if (jobLoc.includes("long island")) return true;

    for (const town of normalized) {
      const low = town.toLowerCase();
      if (low === "new york" || low === "remote") continue;
      if (jobLoc.includes(low)) return true;
    }

    // Accept any NY-state listing when searching a broad Long Island list
    if (
      jobLoc.includes(", ny") ||
      jobLoc.endsWith(" ny") ||
      jobLoc.includes("new york")
    ) {
      return true;
    }
  }

  if (normalized.length >= 5) {
    const stateHints = [" ny", ", ny", "new york", "n.y."];
    if (stateHints.some((h) => jobLoc.includes(h))) return true;
  }

  return false;
}

export function jobMatchesPreferredTitles(
  jobTitle: string,
  preferredTitles: string[]
): boolean {
  if (preferredTitles.length === 0) return true;

  const title = jobTitle.toLowerCase();

  return preferredTitles.some((pref) => {
    const p = pref.toLowerCase().trim();
    if (!p) return false;
    if (title.includes(p)) return true;

    const words = p.split(/\s+/).filter((w) => w.length > 3);
    if (words.length === 0) return false;
    const matched = words.filter((w) => title.includes(w)).length;
    return matched >= Math.ceil(words.length * 0.5);
  });
}
