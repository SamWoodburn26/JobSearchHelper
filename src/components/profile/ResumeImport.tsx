"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import type { ProfileData } from "@/lib/types";
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";

interface ResumeImportProps {
  currentProfile: Partial<ProfileData>;
  onApply: (profile: ProfileData, skillsText: string) => void;
  onSaved?: () => void;
}

interface ImportResult {
  profile: ProfileData;
  extractedFields: string[];
  warnings: string[];
  resumeName: string;
  saved: boolean;
  message: string;
}

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  linkedIn: "LinkedIn",
  github: "GitHub",
  portfolio: "Portfolio",
  summary: "Summary",
  skills: "Skills",
  workHistory: "Work history",
  education: "Education",
};

export function ResumeImport({
  currentProfile,
  onApply,
  onSaved,
}: ResumeImportProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [overwrite, setOverwrite] = useState(false);

  const uploadFile = useCallback(
    async (file: File, saveProfile: boolean) => {
      setLoading(true);
      setError(null);
      setResult(null);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("saveProfile", String(saveProfile));
      formData.append("overwrite", String(overwrite));

      try {
        const res = await fetch("/api/profile/import", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();

        if (!res.ok) {
          setError(data.error ?? "Import failed");
          return;
        }

        const importResult: ImportResult = {
          profile: data.profile,
          extractedFields: data.extractedFields ?? [],
          warnings: data.warnings ?? [],
          resumeName: data.resumeName,
          saved: data.saved,
          message: data.message,
        };

        setResult(importResult);

        if (saveProfile) {
          const skillsText = (data.profile.skills ?? []).join(", ");
          onApply(data.profile, skillsText);
          onSaved?.();
        }
      } catch {
        setError("Network error — could not upload resume");
      } finally {
        setLoading(false);
      }
    },
    [overwrite, onApply, onSaved]
  );

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (file) uploadFile(file, false);
  }

  function applyToForm() {
    if (!result) return;
    const skillsText = (result.profile.skills ?? []).join(", ");
    onApply(result.profile, skillsText);
  }

  async function applyAndSave() {
    if (!result) return;
    setLoading(true);
    const skills = result.profile.skills ?? [];
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...result.profile, skills }),
      });
      if (res.ok) {
        onApply(result.profile, skills.join(", "));
        onSaved?.();
        setResult((r) =>
          r ? { ...r, saved: true, message: "Profile saved successfully" } : r
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Import Resume"
        description="Upload to auto-fill your profile and set as your application resume"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging
            ? "border-brand-400 bg-brand-50"
            : "border-gray-300 hover:border-brand-300 hover:bg-gray-50"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.doc,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        {loading ? (
          <div className="flex flex-col items-center gap-2 text-gray-600">
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
            <p className="text-sm">Parsing your resume...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <Upload className="h-8 w-8 text-gray-400" />
            <p className="text-sm font-medium text-gray-700">
              Drop your resume here or click to browse
            </p>
            <p className="text-xs text-gray-500">PDF, DOCX, TXT up to 5 MB</p>
          </div>
        )}
      </div>

      <label className="mt-3 flex items-center gap-2 text-sm text-gray-600">
        <input
          type="checkbox"
          checked={overwrite}
          onChange={(e) => setOverwrite(e.target.checked)}
          className="rounded border-gray-300 text-brand-600 focus:ring-brand-500"
        />
        Overwrite existing profile fields with resume data
      </label>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-4 rounded-lg border border-green-200 bg-green-50/50 p-4">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-green-600" />
            <div>
              <p className="font-medium text-green-900">{result.message}</p>
              <p className="mt-1 flex items-center gap-1 text-sm text-green-700">
                <FileText className="h-3.5 w-3.5" />
                {result.resumeName}
              </p>
            </div>
          </div>

          {result.extractedFields.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                Detected fields
              </p>
              <div className="flex flex-wrap gap-1.5">
                {result.extractedFields.map((field) => (
                  <span
                    key={field}
                    className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-green-800 shadow-sm"
                  >
                    {FIELD_LABELS[field] ?? field}
                  </span>
                ))}
              </div>
            </div>
          )}

          {result.warnings.length > 0 && (
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              {result.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          )}

          {!result.saved && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={applyToForm}>
                Apply to Form
              </Button>
              <Button size="sm" variant="success" onClick={applyAndSave}>
                Apply & Save Profile
              </Button>
            </div>
          )}
        </div>
      )}

      {Object.keys(currentProfile).length > 0 && !result && (
        <p className="mt-3 text-xs text-gray-500">
          Tip: Imported data fills empty fields by default. Enable overwrite to
          replace existing values.
        </p>
      )}
    </Card>
  );
}
