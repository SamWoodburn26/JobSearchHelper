export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { runCoverLetterAgent } from "@/lib/agents/cover-letter-agent";
import { runApplicationQuestionsAgent } from "@/lib/agents/application-questions-agent";
import { prepareApplication } from "@/lib/agents/prepare-application";
import { runStatusAgent } from "@/lib/agents/status-agent";
import type { JobStatus } from "@/lib/types";
import { JOB_STATUSES } from "@/lib/types";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();
  const body = await request.json();
  const { action, status } = body;

  switch (action) {
    case "save": {
      const job = await prisma.job.findFirst({
        where: { id: params.id, userId },
      });
      if (!job) {
        return NextResponse.json({ error: "Job not found" }, { status: 404 });
      }
      await prisma.job.update({
        where: { id: params.id },
        data: { status: "saved" },
      });
      return NextResponse.json({
        success: true,
        message: "Job saved to your list",
      });
    }
    case "generate_cover_letter": {
      const result = await runCoverLetterAgent(params.id, userId);
      return NextResponse.json(result);
    }
    case "generate_answers": {
      const result = await runApplicationQuestionsAgent(params.id, userId);
      return NextResponse.json(result);
    }
    case "prepare_application": {
      const result = await prepareApplication(params.id, userId);
      return NextResponse.json(result);
    }
    case "mark_status": {
      if (!status || !(JOB_STATUSES as readonly string[]).includes(status)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }
      const result = await runStatusAgent(
        params.id,
        userId,
        status as JobStatus
      );
      return NextResponse.json(result);
    }
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();
  const { content } = await request.json();

  const job = await prisma.job.findFirst({
    where: { id: params.id, userId },
    include: { coverLetter: true },
  });

  if (!job?.coverLetter) {
    return NextResponse.json({ error: "Cover letter not found" }, { status: 404 });
  }

  const updated = await prisma.coverLetter.update({
    where: { id: job.coverLetter.id },
    data: { content, isEdited: true },
  });

  return NextResponse.json(updated);
}
