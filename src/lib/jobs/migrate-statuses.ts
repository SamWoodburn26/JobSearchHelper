import { prisma } from "@/lib/db/prisma";
import { LEGACY_STATUS_MAP } from "@/lib/types";

const LEGACY_STATUSES = Object.keys(LEGACY_STATUS_MAP);

/** One-time migration of legacy pipeline statuses to assistant workflow */
export async function migrateLegacyJobStatuses(userId: string): Promise<number> {
  const legacyJobs = await prisma.job.findMany({
    where: { userId, status: { in: LEGACY_STATUSES } },
    select: { id: true, status: true },
  });

  if (legacyJobs.length === 0) return 0;

  await Promise.all(
    legacyJobs.map((job) =>
      prisma.job.update({
        where: { id: job.id },
        data: { status: LEGACY_STATUS_MAP[job.status] ?? "new_matches" },
      })
    )
  );

  return legacyJobs.length;
}
