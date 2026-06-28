export interface FileAnswerPayload {
  kind: "file";
  resumeId: string;
  fileName: string;
  uploadedToForm: boolean;
}

export function serializeResumeFileAnswer(
  resume: { id: string; name: string },
  uploadedToForm: boolean
): string {
  const payload: FileAnswerPayload = {
    kind: "file",
    resumeId: resume.id,
    fileName: resume.name,
    uploadedToForm,
  };
  return JSON.stringify(payload);
}

export function parseFileAnswer(value: string): FileAnswerPayload | null {
  try {
    const parsed = JSON.parse(value);
    if (parsed?.kind === "file" && parsed.resumeId) {
      return parsed as FileAnswerPayload;
    }
  } catch {
    // plain text legacy value
  }
  return null;
}

export function formatFileAnswerDisplay(value: string): string {
  const file = parseFileAnswer(value);
  if (!file) return value;
  const status = file.uploadedToForm ? "attached to form" : "ready to attach";
  return `${file.fileName} (${status})`;
}
