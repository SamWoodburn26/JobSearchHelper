import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";

export async function GET(request: NextRequest) {
  const userId = getDefaultUserId();
  const { searchParams } = new URL(request.url);

  const company = searchParams.get("company");
  const status = searchParams.get("status");
  const roleType = searchParams.get("roleType");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const where: Record<string, unknown> = { userId };

  if (company) where.company = { contains: company };
  if (status) {
    // Support legacy "submitted" filter as alias for "applied"
    where.status = status === "applied" ? { in: ["applied", "submitted"] } : status;
  }
  if (roleType) where.jobTitle = { contains: roleType };
  if (from || to) {
    where.submittedAt = {};
    if (from) (where.submittedAt as Record<string, Date>).gte = new Date(from);
    if (to) (where.submittedAt as Record<string, Date>).lte = new Date(to);
  }

  const applications = await prisma.completedApplication.findMany({
    where,
    orderBy: { submittedAt: "desc" },
    include: {
      job: { select: { applicationUrl: true, location: true, remoteType: true } },
      resume: { select: { name: true } },
    },
  });

  return NextResponse.json(applications);
}

export async function PATCH(request: NextRequest) {
  const userId = getDefaultUserId();
  const { id, status, notes } = await request.json();

  const app = await prisma.completedApplication.findFirst({
    where: { id, userId },
  });

  if (!app) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const updated = await prisma.completedApplication.update({
    where: { id },
    data: { status, notes },
  });

  if (status && ["applied", "interview", "rejected", "offer"].includes(status)) {
    await prisma.job.update({
      where: { id: app.jobId },
      data: { status },
    });
  }

  return NextResponse.json(updated);
}
