import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";

const SCREENSHOT_DIR = path.join(process.cwd(), "uploads", "screenshots");

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getDefaultUserId();

  const job = await prisma.job.findFirst({
    where: { id: params.id, userId },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const screenshotPath = path.join(SCREENSHOT_DIR, `${params.id}.png`);

  try {
    const buffer = await fs.readFile(screenshotPath);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "No application screenshot yet — run Fill Application first" },
      { status: 404 }
    );
  }
}
