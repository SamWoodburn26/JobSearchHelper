import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { normalizeJobStatus } from "@/lib/types";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();

  const job = await prisma.job.findFirst({
    where: { id: params.id, userId },
    include: {
      coverLetter: true,
      applicationAnswers: { orderBy: { fieldName: "asc" } },
      applicationQuestions: { orderBy: { createdAt: "asc" } },
      resume: true,
      completedApplication: true,
    },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...job,
    status: normalizeJobStatus(job.status),
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();
  const body = await request.json();

  const job = await prisma.job.findFirst({
    where: { id: params.id, userId },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const updated = await prisma.job.update({
    where: { id: params.id },
    data: {
      status: body.status,
      resumeId: body.resumeId,
    },
  });

  return NextResponse.json(updated);
}
