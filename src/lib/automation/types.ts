export type FieldInputType =
  | "text"
  | "email"
  | "tel"
  | "url"
  | "number"
  | "textarea"
  | "select"
  | "file"
  | "checkbox"
  | "radio"
  | "date"
  | "unknown";

export interface DetectedField {
  fieldKey: string;
  name: string;
  label: string;
  inputType: FieldInputType;
  tagName: string;
  required: boolean;
  sensitive: boolean;
  isResumeField: boolean;
  isCoverLetterField: boolean;
  frameIndex: number;
  frameUrl: string;
  id?: string;
  placeholder?: string;
  options?: string[];
}

export interface FieldFillOutcome {
  field: DetectedField;
  value?: string;
  filledInBrowser: boolean;
  needsUserAnswer: boolean;
  reason?: string;
}

export interface PlaywrightFillResult {
  success: boolean;
  pageUrl: string;
  fields: DetectedField[];
  outcomes: FieldFillOutcome[];
  screenshotPath?: string;
  resumeUploaded: boolean;
  errors: string[];
  warnings: string[];
  authMessage?: string;
  sessionSaved?: boolean;
}

export interface PlaywrightFillOptions {
  applicationUrl: string;
  jobId: string;
  userId: string;
  company: string;
  industry?: string | null;
  coverLetter?: string | null;
  resumeFilePath?: string | null;
  resumeId?: string | null;
  resumeName?: string | null;
  profile: import("@prisma/client").Profile | null;
  savedAnswers: Map<string, string>;
  /** Saved answers from this job's applicationAnswers records (for re-fill) */
  savedFieldAnswers?: Map<string, string>;
  headless?: boolean;
  keepBrowserOpen?: boolean;
  /** Skip sign-up when portal account agent already ran */
  skipPortalAuth?: boolean;
}
