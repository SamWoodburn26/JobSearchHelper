import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import {
  saveUploadedResume,
  setDefaultResume,
  getDefaultResume,
} from "@/lib/resume/resume-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const userId = getDefaultUserId();

  const [resumes, defaultResume] = await Promise.all([
    prisma.resume.findMany({
      where: { userId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        filePath: true,
        isDefault: true,
        createdAt: true,
      },
    }),
    getDefaultResume(userId),
  ]);

  return NextResponse.json({ resumes, defaultResume });
}

export async function POST(request: NextRequest) {
  const userId = getDefaultUserId();

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const { resume } = await saveUploadedResume(userId, file, {
      setAsDefault: true,
    });

    return NextResponse.json({
      success: true,
      resume,
      message: `"${resume.name}" uploaded and set as your application resume`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Resume upload failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  const userId = getDefaultUserId();
  const { resumeId } = await request.json();

  if (!resumeId) {
    return NextResponse.json({ error: "resumeId required" }, { status: 400 });
  }

  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, userId },
  });

  if (!resume) {
    return NextResponse.json({ error: "Resume not found" }, { status: 404 });
  }

  await setDefaultResume(userId, resumeId);

  return NextResponse.json({
    success: true,
    message: `"${resume.name}" is now your application resume`,
  });
}
