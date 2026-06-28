"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { FileText, Upload, CheckCircle2, Loader2 } from "lucide-react";
import { formatDate } from "@/lib/utils";

interface ResumeRecord {
  id: string;
  name: string;
  filePath: string | null;
  isDefault: boolean;
  createdAt: string;
}

export function ApplicationResume({ refreshKey = 0 }: { refreshKey?: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [defaultResume, setDefaultResume] = useState<ResumeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const fetchResumes = useCallback(async () => {
    const res = await fetch("/api/resumes");
    const data = await res.json();
    setResumes(data.resumes ?? []);
    setDefaultResume(data.defaultResume ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchResumes();
  }, [fetchResumes, refreshKey]);

  async function uploadFile(file: File) {
    setUploading(true);
    setMessage(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/resumes", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error ?? "Upload failed");
        return;
      }
      setMessage(data.message);
      await fetchResumes();
    } catch {
      setMessage("Could not upload resume");
    } finally {
      setUploading(false);
    }
  }

  async function setActive(resumeId: string) {
    const res = await fetch("/api/resumes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resumeId }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage(data.message);
      await fetchResumes();
    }
  }

  return (
    <Card>
      <CardHeader
        title="Application Resume"
        description="This file is attached when agents fill out job applications"
      />

      {loading ? (
        <div className="h-16 animate-pulse rounded-lg bg-gray-100" />
      ) : defaultResume ? (
        <div className="flex items-start gap-3 rounded-lg border border-green-200 bg-green-50/50 p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-green-900">{defaultResume.name}</p>
            <p className="mt-1 text-sm text-green-700">
              Active resume for applications
              {defaultResume.filePath && " · file saved locally"}
            </p>
            <p className="mt-1 text-xs text-green-600">
              Uploaded {formatDate(defaultResume.createdAt)}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => inputRef.current?.click()}
            loading={uploading}
          >
            Replace
          </Button>
        </div>
      ) : (
        <div className="rounded-lg border-2 border-dashed border-gray-300 p-6 text-center">
          <FileText className="mx-auto h-8 w-8 text-gray-400" />
          <p className="mt-2 text-sm font-medium text-gray-700">
            No resume uploaded yet
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Upload a PDF or DOCX to use in applications
          </p>
          <Button
            className="mt-4"
            size="sm"
            onClick={() => inputRef.current?.click()}
            loading={uploading}
          >
            <Upload className="h-4 w-4" />
            Upload Resume
          </Button>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.doc,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) uploadFile(file);
          e.target.value = "";
        }}
      />

      {resumes.length > 1 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
            Previous uploads
          </p>
          <div className="space-y-2">
            {resumes
              .filter((r) => !r.isDefault)
              .map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2 text-sm"
                >
                  <span className="text-gray-700">{r.name}</span>
                  <button
                    onClick={() => setActive(r.id)}
                    className="text-xs text-brand-600 hover:underline"
                  >
                    Use for applications
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {message && (
        <p className="mt-3 text-sm text-brand-700">{message}</p>
      )}
    </Card>
  );
}
