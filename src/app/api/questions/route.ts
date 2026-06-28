import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { answerApplicationQuestion } from "@/lib/agents/application-filling-agent";

export async function POST(request: NextRequest) {
  const userId = getDefaultUserId();
  const { questionId, answer, saveForFuture = true } = await request.json();

  if (!questionId || !answer) {
    return NextResponse.json(
      { error: "questionId and answer are required" },
      { status: 400 }
    );
  }

  const result = await answerApplicationQuestion(
    questionId,
    answer,
    userId,
    saveForFuture
  );

  return NextResponse.json(result);
}

export async function GET() {
  const userId = getDefaultUserId();

  const questions = await prisma.applicationQuestion.findMany({
    where: { status: "pending", job: { userId } },
    include: {
      job: { select: { id: true, title: true, company: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json(questions);
}
