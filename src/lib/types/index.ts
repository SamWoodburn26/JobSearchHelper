// Shared types for the Job Application Assistant

export const JOB_STATUSES = [
  "new_matches",
  "saved",
  "ready",
  "applied",
  "skipped",
  "interview",
  "rejected",
  "offer",
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

/** Statuses shown in the application tracker */
export const TRACKER_STATUSES = [
  "applied",
  "interview",
  "rejected",
  "offer",
] as const;

export type TrackerStatus = (typeof TRACKER_STATUSES)[number];

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  new_matches: "New Matches",
  saved: "Saved",
  ready: "Ready to Apply",
  applied: "Applied",
  skipped: "Skipped",
  interview: "Interview",
  rejected: "Rejected",
  offer: "Offer",
};

export const JOB_STATUS_COLORS: Record<JobStatus, string> = {
  new_matches: "bg-blue-100 text-blue-800",
  saved: "bg-purple-100 text-purple-800",
  ready: "bg-emerald-100 text-emerald-800",
  applied: "bg-green-100 text-green-800",
  skipped: "bg-gray-100 text-gray-600",
  interview: "bg-sky-100 text-sky-800",
  rejected: "bg-red-100 text-red-800",
  offer: "bg-amber-100 text-amber-900",
};

/** Map legacy pipeline statuses to the assistant workflow */
export const LEGACY_STATUS_MAP: Record<string, JobStatus> = {
  cover_letter_ready: "saved",
  application_in_progress: "ready",
  needs_portal_verification: "saved",
  needs_my_answer: "ready",
  ready_for_approval: "ready",
  submitted: "applied",
};

export function normalizeJobStatus(status: string): JobStatus {
  if ((JOB_STATUSES as readonly string[]).includes(status)) {
    return status as JobStatus;
  }
  return LEGACY_STATUS_MAP[status] ?? "new_matches";
}

export type RemotePreference = "remote" | "hybrid" | "on-site" | "any";

export interface EducationEntry {
  school: string;
  degree: string;
  field: string;
  startYear: string;
  endYear: string;
}

export interface WorkHistoryEntry {
  company: string;
  title: string;
  startDate: string;
  endDate: string;
  description: string;
}

export interface JobPreferencesData {
  jobTitles: string[];
  locations: string[];
  remotePreference: RemotePreference;
  salaryMin?: number;
  salaryMax?: number;
  employmentTypes: string[];
  experienceLevels: string[];
  skills: string[];
  industries: string[];
  includeCompanies: string[];
  excludeCompanies: string[];
}

export interface ProfileData {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  linkedIn?: string;
  github?: string;
  portfolio?: string;
  summary?: string;
  skills: string[];
  education: EducationEntry[];
  workHistory: WorkHistoryEntry[];
  salaryMin?: number;
  salaryMax?: number;
  workAuth?: string;
  startDate?: string;
}

export interface JobListing {
  externalId: string;
  source: string;
  title: string;
  company: string;
  location: string;
  remoteType: string;
  salaryMin?: number;
  salaryMax?: number;
  employmentType: string;
  experienceLevel: string;
  description: string;
  applicationUrl: string;
  industry: string;
  requiredSkills: string[];
}

/** @deprecated Use JobListing — kept for backward compatibility */
export type MockJobListing = JobListing;

export interface FitAnalysis {
  score: number;
  summary: string;
  matchedSkills: string[];
  missingSkills: string[];
  reasons: string[];
}

export interface AgentResult {
  success: boolean;
  message: string;
  jobId?: string;
  data?: Record<string, unknown>;
}

export type AgentName =
  | "job_search"
  | "cover_letter"
  | "application_questions"
  | "status";

export interface MockFormField {
  name: string;
  label: string;
  type: "text" | "textarea" | "select" | "file" | "checkbox";
  required: boolean;
  sensitive?: boolean;
  options?: string[];
}
