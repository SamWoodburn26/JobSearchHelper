import { normalizeQuestionKey } from "@/lib/utils";
import type { FieldInputType } from "./types";

const SENSITIVE_PATTERNS = [
  /work\s*auth/i,
  /authorized?\s*to\s*work/i,
  /visa/i,
  /sponsor/i,
  /felon/i,
  /criminal/i,
  /gender/i,
  /race/i,
  /ethnic/i,
  /veteran/i,
  /disabilit/i,
  /eeo/i,
  /demographic/i,
  /sexual\s*orientation/i,
  /transgender/i,
  /lgbt/i,
];

const RESUME_PATTERNS = [/resume/i, /\bcv\b/i, /curriculum\s*vitae/i, /résumé/i];

const COVER_LETTER_PATTERNS = [
  /cover\s*letter/i,
  /motivation\s*letter/i,
  /letter\s*of\s*interest/i,
];

const SKIP_INPUT_TYPES = new Set([
  "hidden",
  "submit",
  "button",
  "image",
  "reset",
  "search",
]);

export function isSensitiveFieldLabel(label: string, name: string): boolean {
  const combined = `${label} ${name}`;
  return SENSITIVE_PATTERNS.some((p) => p.test(combined));
}

export function isResumeFieldLabel(label: string, name: string, inputType: string): boolean {
  if (inputType === "file") {
    const combined = `${label} ${name}`.toLowerCase();
    return (
      RESUME_PATTERNS.some((p) => p.test(combined)) ||
      combined.includes("attachment") ||
      combined.includes("upload")
    );
  }
  return RESUME_PATTERNS.some((p) => p.test(`${label} ${name}`));
}

export function isCoverLetterFieldLabel(
  label: string,
  name: string,
  inputType: string
): boolean {
  if (inputType === "file") {
    return COVER_LETTER_PATTERNS.some((p) => p.test(`${label} ${name}`));
  }
  return COVER_LETTER_PATTERNS.some((p) => p.test(`${label} ${name}`));
}

export function shouldSkipInputType(type: string): boolean {
  return SKIP_INPUT_TYPES.has(type.toLowerCase());
}

export function mapInputType(
  tagName: string,
  typeAttr: string
): FieldInputType {
  const type = typeAttr.toLowerCase();
  if (tagName === "textarea") return "textarea";
  if (tagName === "select") return "select";
  if (type === "email") return "email";
  if (type === "tel") return "tel";
  if (type === "url") return "url";
  if (type === "number") return "number";
  if (type === "file") return "file";
  if (type === "checkbox") return "checkbox";
  if (type === "radio") return "radio";
  if (type === "date") return "date";
  if (type === "text" || type === "") return "text";
  return "unknown";
}

export function buildFieldKey(
  label: string,
  name: string,
  index: number,
  usedKeys: Set<string>
): string {
  const base = normalizeQuestionKey(label || name || `field_${index}`) || `field_${index}`;
  let key = base;
  let n = 2;
  while (usedKeys.has(key)) {
    key = `${base}_${n}`;
    n++;
  }
  usedKeys.add(key);
  return key;
}

export interface RawDomField {
  name: string;
  id: string;
  label: string;
  placeholder: string;
  type: string;
  tagName: string;
  required: boolean;
  options: string[];
}
