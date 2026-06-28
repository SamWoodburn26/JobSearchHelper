import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { runJobSearchAgent } from "@/lib/agents/job-search-agent";
import { migrateLegacyJobStatuses } from "@/lib/jobs/migrate-statuses";
import { JOB_STATUSES, normalizeJobStatus } from "@/lib/types";

export async function GET() {
  const userId = getDefaultUserId();
  await migrateLegacyJobStatuses(userId);

  const jobs = await prisma.job.findMany({
    where: { userId },
    orderBy: [{ fitScore: "desc" }, { createdAt: "desc" }],
    include: {
      coverLetter: { select: { id: true, isEdited: true } },
      applicationAnswers: { select: { id: true } },
    },
  });

  const normalized = jobs.map((j) => ({
    ...j,
    status: normalizeJobStatus(j.status),
  }));

  const grouped = JOB_STATUSES.reduce(
    (acc, status) => {
      acc[status] = normalized.filter((j) => j.status === status);
      return acc;
    },
    {} as Record<string, typeof normalized>
  );

  return NextResponse.json({ jobs: normalized, grouped, total: normalized.length });
}

/** Clear jobs from the pipeline (keeps tracker outcomes unless includeTracker=true). */
export async function DELETE(request: NextRequest) {
  const userId = getDefaultUserId();
  const { searchParams } = new URL(request.url);
  const includeTracker = searchParams.get("includeTracker") === "true";

  const trackerStatuses = ["applied", "interview", "rejected", "offer", "skipped"];
  const where = includeTracker
    ? { userId }
    : { userId, status: { notIn: trackerStatuses } };

  const result = await prisma.job.deleteMany({ where });

  return NextResponse.json({
    success: true,
    deleted: result.count,
    message:
      result.count > 0
        ? `Cleared ${result.count} job${result.count === 1 ? "" : "s"}`
        : "No jobs to clear",
  });
}
