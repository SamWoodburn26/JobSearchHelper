import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();
  const { answerId, value } = await request.json();

  if (!answerId || value === undefined) {
    return NextResponse.json(
      { error: "answerId and value are required" },
      { status: 400 }
    );
  }

  const answer = await prisma.applicationAnswer.findFirst({
    where: { id: answerId, jobId: params.id },
    include: { job: true },
  });

  if (!answer || answer.job.userId !== userId) {
    return NextResponse.json({ error: "Answer not found" }, { status: 404 });
  }

  const updated = await prisma.applicationAnswer.update({
    where: { id: answerId },
    data: { value: String(value), isAutoFilled: false },
  });

  return NextResponse.json({ success: true, answer: updated });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();
  const { answers } = (await request.json()) as {
    answers: { id: string; value: string }[];
  };

  if (!Array.isArray(answers) || answers.length === 0) {
    return NextResponse.json(
      { error: "answers array is required" },
      { status: 400 }
    );
  }

  const job = await prisma.job.findFirst({
    where: { id: params.id, userId },
    include: { applicationAnswers: true },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const validIds = new Set(job.applicationAnswers.map((a) => a.id));

  for (const { id, value } of answers) {
    if (!validIds.has(id)) continue;
    await prisma.applicationAnswer.update({
      where: { id },
      data: { value: String(value), isAutoFilled: false },
    });
  }

  const updatedAnswers = await prisma.applicationAnswer.findMany({
    where: { jobId: params.id },
    orderBy: { fieldName: "asc" },
  });

  return NextResponse.json({
    success: true,
    answers: updatedAnswers,
    message: "Application answers saved",
  });
}
