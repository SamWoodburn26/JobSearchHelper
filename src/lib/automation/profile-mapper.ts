import { parseJsonArray } from "@/lib/utils";
import type { Profile } from "@prisma/client";
import type { DetectedField } from "./types";

type ValueResolver = (profile: Profile, context: FillContext) => string | undefined;

interface FillContext {
  company: string;
  industry?: string | null;
  coverLetter?: string | null;
}

const LABEL_RESOLVERS: Array<{ pattern: RegExp; resolve: ValueResolver }> = [
  {
    pattern: /first\s*name|given\s*name|fname/i,
    resolve: (p) => p.firstName ?? undefined,
  },
  {
    pattern: /last\s*name|family\s*name|surname|lname/i,
    resolve: (p) => p.lastName ?? undefined,
  },
  {
    pattern: /full\s*name|^name$/i,
    resolve: (p) => {
      if (p.firstName && p.lastName) return `${p.firstName} ${p.lastName}`;
      return p.firstName ?? p.lastName ?? undefined;
    },
  },
  {
    pattern: /e-?mail/i,
    resolve: (p) => p.email ?? undefined,
  },
  {
    pattern: /phone|mobile|cell/i,
    resolve: (p) => p.phone ?? undefined,
  },
  {
    pattern: /address|street/i,
    resolve: (p) => p.address ?? undefined,
  },
  {
    pattern: /\bcity\b|town/i,
    resolve: (p) => p.city ?? undefined,
  },
  {
    pattern: /state|province|region/i,
    resolve: (p) => p.state ?? undefined,
  },
  {
    pattern: /zip|postal/i,
    resolve: (p) => p.zipCode ?? undefined,
  },
  {
    pattern: /linkedin/i,
    resolve: (p) => p.linkedIn ?? undefined,
  },
  {
    pattern: /github/i,
    resolve: (p) => p.github ?? undefined,
  },
  {
    pattern: /portfolio|personal\s*site|website/i,
    resolve: (p) => p.portfolio ?? undefined,
  },
  {
    pattern: /salary|compensation|pay\s*expect/i,
    resolve: (p) => {
      if (p.salaryMin && p.salaryMax) return `$${p.salaryMin} - $${p.salaryMax}`;
      if (p.salaryMin) return `$${p.salaryMin}+`;
      return undefined;
    },
  },
  {
    pattern: /work\s*auth|authorized?\s*to\s*work/i,
    resolve: (p) => p.workAuth ?? undefined,
  },
  {
    pattern: /start\s*date|available|earliest/i,
    resolve: (p) => p.startDate ?? undefined,
  },
  {
    pattern: /years?\s*(of\s*)?experience|experience\s*years?/i,
    resolve: (p) => {
      const history = parseJsonArray<{ startDate: string }>(p.workHistory);
      if (history.length === 0) return undefined;
      const earliest = history.reduce((min, w) => {
        const year = parseInt(w.startDate.split("-")[0] || w.startDate, 10);
        return year < min ? year : min;
      }, new Date().getFullYear());
      const years = new Date().getFullYear() - earliest;
      return years > 0 ? String(years) : "1";
    },
  },
  {
    pattern: /why.*(company|us|role|position)|interest.*(company|role)|motivation/i,
    resolve: (p, ctx) => {
      if (!p.summary) return undefined;
      return `I am drawn to ${ctx.company} because of its reputation in ${ctx.industry ?? "the industry"}. ${p.summary}`;
    },
  },
  {
    pattern: /summary|about\s*you|tell\s*us\s*about/i,
    resolve: (p) => p.summary ?? undefined,
  },
];

function combinedFieldText(field: DetectedField): string {
  return `${field.label} ${field.name} ${field.placeholder ?? ""}`.trim();
}

export function resolveValueFromProfile(
  field: DetectedField,
  profile: Profile | null,
  context: FillContext
): string | undefined {
  if (field.isCoverLetterField && context.coverLetter) {
    return context.coverLetter;
  }

  if (!profile) return undefined;

  const text = combinedFieldText(field);

  for (const { pattern, resolve } of LABEL_RESOLVERS) {
    if (pattern.test(text)) {
      const value = resolve(profile, context);
      if (value) return value;
    }
  }

  // Fallback: match profile field names in input name attribute
  const nameLower = field.name.toLowerCase();
  const nameMap: Record<string, () => string | undefined> = {
    email: () => profile.email ?? undefined,
    phone: () => profile.phone ?? undefined,
    firstname: () => profile.firstName ?? undefined,
    first_name: () => profile.firstName ?? undefined,
    lastname: () => profile.lastName ?? undefined,
    last_name: () => profile.lastName ?? undefined,
    linkedin: () => profile.linkedIn ?? undefined,
    github: () => profile.github ?? undefined,
  };

  for (const [key, getter] of Object.entries(nameMap)) {
    if (nameLower.includes(key)) {
      const value = getter();
      if (value) return value;
    }
  }

  return undefined;
}
