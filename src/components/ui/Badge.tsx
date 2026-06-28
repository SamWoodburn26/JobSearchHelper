import { cn } from "@/lib/utils";
import type { JobStatus } from "@/lib/types";
import { JOB_STATUS_LABELS, JOB_STATUS_COLORS } from "@/lib/types";

interface BadgeProps {
  status: JobStatus;
  className?: string;
}

export function StatusBadge({ status, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        JOB_STATUS_COLORS[status],
        className
      )}
    >
      {JOB_STATUS_LABELS[status]}
    </span>
  );
}

interface FitScoreProps {
  score: number | null;
  size?: "sm" | "md";
}

export function FitScoreBadge({ score, size = "sm" }: FitScoreProps) {
  if (score === null) return null;

  const color =
    score >= 80
      ? "bg-green-100 text-green-800"
      : score >= 60
        ? "bg-yellow-100 text-yellow-800"
        : "bg-red-100 text-red-800";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-semibold",
        color,
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      )}
    >
      {score}% fit
    </span>
  );
}
