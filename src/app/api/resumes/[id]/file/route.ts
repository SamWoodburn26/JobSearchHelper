import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();

  const resume = await prisma.resume.findFirst({
    where: { id: params.id, userId },
  });

  if (!resume?.filePath) {
    return NextResponse.json({ error: "Resume file not found" }, { status: 404 });
  }

  try {
    const buffer = await fs.readFile(resume.filePath);
    const ext = path.extname(resume.filePath).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/octet-stream";

    const downloadName = `${resume.name}${ext}`;

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${downloadName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not read resume file" }, { status: 500 });
  }
}
