import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { runJobSearchAgent } from "@/lib/agents/job-search-agent";
import { runCoverLetterAgent } from "@/lib/agents/cover-letter-agent";
import { runApplicationQuestionsAgent } from "@/lib/agents/application-questions-agent";

export async function POST(request: NextRequest) {
  const userId = getDefaultUserId();
  const { agent, jobId } = await request.json();

  switch (agent) {
    case "job_search": {
      const result = await runJobSearchAgent(userId);
      return NextResponse.json(result);
    }
    case "cover_letter": {
      if (!jobId) {
        return NextResponse.json(
          { error: "jobId required for cover_letter" },
          { status: 400 }
        );
      }
      const result = await runCoverLetterAgent(jobId, userId);
      return NextResponse.json(result);
    }
    case "application_questions": {
      if (!jobId) {
        return NextResponse.json(
          { error: "jobId required for application_questions" },
          { status: 400 }
        );
      }
      const result = await runApplicationQuestionsAgent(jobId, userId);
      return NextResponse.json(result);
    }
    default:
      return NextResponse.json({ error: "Unknown agent" }, { status: 400 });
  }
}

export async function GET() {
  const userId = getDefaultUserId();

  const logs = await prisma.agentLog.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json(logs);
}
