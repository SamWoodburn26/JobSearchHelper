const SUPPORTED_EXTENSIONS = [".pdf", ".docx", ".doc", ".txt", ".md"] as const;

export const ACCEPTED_RESUME_TYPES = SUPPORTED_EXTENSIONS.join(",");

export const ACCEPTED_RESUME_MIME = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "text/plain",
  "text/markdown",
].join(",");

export function getFileExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot).toLowerCase() : "";
}

export function isSupportedResumeFile(filename: string): boolean {
  const ext = getFileExtension(filename);
  return SUPPORTED_EXTENSIONS.includes(
    ext as (typeof SUPPORTED_EXTENSIONS)[number]
  );
}

/**
 * Extract plain text from uploaded resume files.
 * Supports PDF, DOCX, and plain text.
 *
 * TODO: Add .doc (legacy Word) via word-extractor if needed
 * TODO: Use OpenAI vision API for scanned/image-based PDFs
 */
export async function extractTextFromResume(
  buffer: Buffer,
  filename: string
): Promise<string> {
  const ext = getFileExtension(filename);

  switch (ext) {
    case ".pdf":
      return extractFromPdf(buffer);
    case ".docx":
      return extractFromDocx(buffer);
    case ".txt":
    case ".md":
      return buffer.toString("utf-8");
    default:
      throw new Error(
        `Unsupported file type "${ext}". Use PDF, DOCX, TXT, or MD.`
      );
  }
}

async function extractFromPdf(buffer: Buffer): Promise<string> {
  const { pdf } = await import("pdf-parse");
  const result = await pdf(new Uint8Array(buffer));
  return normalizeText(result.text ?? "");
}

async function extractFromDocx(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return normalizeText(result.value ?? "");
}

function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[ \u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
