import { prisma } from "@/lib/db/prisma";
import {
  extractTextFromResume,
  getFileExtension,
  isSupportedResumeFile,
} from "./extract-text";
import { saveResumeFile, getResumeDisplayName } from "./storage";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export async function setDefaultResume(
  userId: string,
  resumeId: string
): Promise<void> {
  await prisma.resume.updateMany({
    where: { userId },
    data: { isDefault: false },
  });
  await prisma.resume.update({
    where: { id: resumeId, userId },
    data: { isDefault: true },
  });
}

export async function getDefaultResume(userId: string) {
  return (
    (await prisma.resume.findFirst({
      where: { userId, isDefault: true },
    })) ??
    (await prisma.resume.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }))
  );
}

export interface SaveUploadedResumeResult {
  resume: Awaited<ReturnType<typeof prisma.resume.create>>;
  rawText: string;
  filePath: string;
}

export async function saveUploadedResume(
  userId: string,
  file: File,
  options: { setAsDefault?: boolean } = {}
): Promise<SaveUploadedResumeResult> {
  if (!isSupportedResumeFile(file.name)) {
    throw new Error(
      "Unsupported file type. Please upload a PDF, DOCX, TXT, or MD file."
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("File too large. Maximum size is 5 MB.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let rawText = "";

  try {
    rawText = await extractTextFromResume(buffer, file.name);
  } catch {
    rawText = "";
  }

  const resume = await prisma.resume.create({
    data: {
      userId,
      name: getResumeDisplayName(file.name),
      content: rawText || `[Binary resume: ${file.name}]`,
      isDefault: false,
    },
  });

  const filePath = await saveResumeFile(userId, resume.id, buffer, file.name);

  const updated = await prisma.resume.update({
    where: { id: resume.id },
    data: { filePath },
  });

  if (options.setAsDefault !== false) {
    await setDefaultResume(userId, resume.id);
  }

  return { resume: updated, rawText, filePath };
}

export function getResumeAnswerLabel(resume: {
  name: string;
  filePath: string | null;
}): string {
  if (resume.filePath) {
    const ext = getFileExtension(resume.filePath);
    return `${resume.name}${ext}`;
  }
  return resume.name;
}
