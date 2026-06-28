"use client";

import Link from "next/link";
import {
  MapPin,
  Building2,
  DollarSign,
  ExternalLink,
  XCircle,
  Bookmark,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBadge, FitScoreBadge } from "@/components/ui/Badge";
import { formatSalary } from "@/lib/utils";
import type { JobStatus } from "@/lib/types";
import { normalizeJobStatus } from "@/lib/types";

interface JobCardProps {
  job: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    remoteType: string | null;
    salaryMin: number | null;
    salaryMax: number | null;
    fitScore: number | null;
    status: string;
    source?: string;
    applicationAnswers?: { id: string }[];
  };
  onSave?: (jobId: string) => void;
  onSkip?: (jobId: string) => void;
  saving?: boolean;
  skipping?: boolean;
}

const SOURCE_LABELS: Record<string, string> = {
  linkedin: "LinkedIn",
  indeed: "Indeed",
  glassdoor: "Glassdoor",
  ziprecruiter: "ZipRecruiter",
  handshake: "Handshake",
  adzuna: "Adzuna",
  mock: "Mock",
};

export function JobCard({
  job,
  onSave,
  onSkip,
  saving,
  skipping,
}: JobCardProps) {
  const status = normalizeJobStatus(job.status);
  const answerCount = job.applicationAnswers?.length ?? 0;
  const canSave = status === "new_matches";
  const canSkip = !["skipped", "applied", "interview", "rejected", "offer"].includes(
    status
  );

  return (
    <div className="group flex flex-col rounded-xl border border-gray-200 bg-white shadow-sm transition-all hover:border-brand-300 hover:shadow-md">
      <Link href={`/jobs/${job.id}`} className="block flex-1 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-semibold text-gray-900 group-hover:text-brand-700">
              {job.title}
            </h3>
            <div className="mt-1 flex items-center gap-1.5 text-sm text-gray-600">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              {job.company}
            </div>
          </div>
          <FitScoreBadge score={job.fitScore} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
          {job.location && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {job.location}
              {job.remoteType && ` · ${job.remoteType}`}
            </span>
          )}
          <span className="flex items-center gap-1">
            <DollarSign className="h-3.5 w-3.5" />
            {formatSalary(job.salaryMin, job.salaryMax)}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StatusBadge status={status as JobStatus} />
            {job.source && job.source !== "mock" && (
              <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {SOURCE_LABELS[job.source] ?? job.source}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {answerCount > 0 && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                {answerCount} answers
              </span>
            )}
            <ExternalLink className="h-4 w-4 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100" />
          </div>
        </div>
      </Link>

      {(canSave || canSkip) && (onSave || onSkip) && (
        <div className="flex border-t border-gray-100">
          {canSave && onSave && (
            <Button
              variant="ghost"
              size="sm"
              className="flex-1 rounded-none text-brand-600 hover:bg-brand-50"
              loading={saving}
              onClick={() => onSave(job.id)}
            >
              <Bookmark className="h-4 w-4" />
              Save
            </Button>
          )}
          {canSkip && onSkip && (
            <Button
              variant="ghost"
              size="sm"
              className="flex-1 rounded-none text-gray-500 hover:bg-red-50 hover:text-red-600"
              loading={skipping}
              onClick={() => onSkip(job.id)}
            >
              <XCircle className="h-4 w-4" />
              Skip
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
