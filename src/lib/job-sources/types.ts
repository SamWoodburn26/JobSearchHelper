import type { JobPreferences, Profile } from "@prisma/client";
import type { JobPreferencesData } from "@/lib/types";

/** Normalized job listing from any source adapter */
export interface JobListing {
  externalId: string;
  source: string; // linkedin | indeed | glassdoor | ziprecruiter | adzuna | mock | etc.
  title: string;
  company: string;
  location: string;
  remoteType: string; // remote | hybrid | on-site | unknown
  salaryMin?: number;
  salaryMax?: number;
  employmentType: string;
  experienceLevel: string;
  description: string;
  applicationUrl: string;
  industry: string;
  requiredSkills: string[];
  postedAt?: string;
}

export interface JobSearchContext {
  profile: Profile | null;
  preferences: JobPreferences | null;
}

export interface JobSourceResult {
  sourceId: string;
  listings: JobListing[];
  error?: string;
}

export interface JobSourceStatus {
  id: string;
  name: string;
  description: string;
  boards: string[]; // e.g. ["LinkedIn", "Indeed"] for aggregators
  enabled: boolean;
  configured: boolean;
  requiresKey: string;
  signupUrl?: string;
  note?: string;
}

export interface JobSourceAdapter {
  id: string;
  name: string;
  boards: string[];
  isConfigured(): boolean;
  getStatus(): JobSourceStatus;
  search(ctx: JobSearchContext): Promise<JobSourceResult>;
}

export type PreferencesInput = JobPreferencesData | JobPreferences | null;
