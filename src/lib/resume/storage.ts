import fs from "fs/promises";
import path from "path";
import { getFileExtension } from "./extract-text";

const UPLOAD_ROOT = path.join(process.cwd(), "uploads", "resumes");

export function getResumeUploadPath(
  userId: string,
  resumeId: string,
  filename: string
): string {
  const ext = getFileExtension(filename) || ".bin";
  return path.join(UPLOAD_ROOT, userId, `${resumeId}${ext}`);
}

export async function saveResumeFile(
  userId: string,
  resumeId: string,
  buffer: Buffer,
  filename: string
): Promise<string> {
  const filePath = getResumeUploadPath(userId, resumeId, filename);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);
  return filePath;
}

export function getResumeDisplayName(filename: string): string {
  return filename.replace(/\.[^.]+$/, "") || "My Resume";
}
