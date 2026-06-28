"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Card, CardHeader } from "@/components/ui/Card";
import {
  formatFileAnswerDisplay,
  parseFileAnswer,
} from "@/lib/automation/answer-serialization";
import { Edit, Save, X, FileText, ExternalLink, AlertCircle } from "lucide-react";

export interface ApplicationAnswer {
  id: string;
  fieldName: string;
  fieldLabel: string | null;
  value: string;
  isAutoFilled: boolean;
}

export interface PendingQuestion {
  id: string;
  question: string;
  fieldName: string;
  answer: string | null;
  isSensitive: boolean;
}

interface ApplicationAnswersEditorProps {
  jobId: string;
  answers: ApplicationAnswer[];
  pendingQuestions?: PendingQuestion[];
  readOnly?: boolean;
  defaultEditing?: boolean;
  onSaved?: () => void;
  formSource?: "playwright" | "mock" | null;
}

const LONG_FIELDS = new Set([
  "cover_letter",
  "why_company",
  "description",
  "summary",
  "additional_info",
]);

function questionDraftKey(id: string) {
  return `question:${id}`;
}

function isLongField(fieldName: string, value: string): boolean {
  return LONG_FIELDS.has(fieldName) || value.length > 120;
}

export function ApplicationAnswersEditor({
  jobId,
  answers,
  pendingQuestions = [],
  readOnly = false,
  defaultEditing = false,
  onSaved,
  formSource,
}: ApplicationAnswersEditorProps) {
  const [editing, setEditing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const hasPending = pendingQuestions.length > 0;
  const hasAnswers = answers.length > 0;
  const showReview = hasPending || hasAnswers;

  useEffect(() => {
    const initial: Record<string, string> = {};
    for (const q of pendingQuestions) {
      initial[questionDraftKey(q.id)] = q.answer ?? "";
    }
    for (const a of answers) {
      initial[a.id] = a.value;
    }
    setDrafts(initial);
    setDirty(false);
  }, [answers, pendingQuestions]);

  useEffect(() => {
    if ((defaultEditing || hasPending) && !readOnly && showReview) {
      setEditing(true);
    }
  }, [defaultEditing, hasPending, readOnly, showReview]);

  function startEditing() {
    const initial: Record<string, string> = {};
    for (const q of pendingQuestions) {
      initial[questionDraftKey(q.id)] = q.answer ?? "";
    }
    for (const a of answers) {
      initial[a.id] = a.value;
    }
    setDrafts(initial);
    setEditing(true);
    setMessage(null);
  }

  function cancelEditing() {
    const initial: Record<string, string> = {};
    for (const q of pendingQuestions) {
      initial[questionDraftKey(q.id)] = q.answer ?? "";
    }
    for (const a of answers) {
      initial[a.id] = a.value;
    }
    setDrafts(initial);
    setEditing(false);
    setDirty(false);
    setMessage(null);
  }

  function updateDraft(id: string, value: string) {
    setDrafts((prev) => ({ ...prev, [id]: value }));
    setDirty(true);
  }

  async function saveAll() {
    setSaving(true);
    setMessage(null);

    try {
      const unanswered = pendingQuestions.filter((q) => {
        const value = (drafts[questionDraftKey(q.id)] ?? "").trim();
        return !value;
      });

      if (unanswered.length > 0) {
        setMessage(
          `Please fill in ${unanswered.length} required question${unanswered.length > 1 ? "s" : ""} before saving.`
        );
        return;
      }

      for (const q of pendingQuestions) {
        const value = (drafts[questionDraftKey(q.id)] ?? "").trim();
        if (!value) continue;

        const res = await fetch("/api/questions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId: q.id, answer: value }),
        });
        const data = await res.json();
        if (!res.ok) {
          setMessage(data.error ?? data.message ?? "Failed to save answer");
          return;
        }
      }

      if (answers.length > 0) {
        const payload = answers.map((a) => ({
          id: a.id,
          value: drafts[a.id] ?? a.value,
        }));

        const res = await fetch(`/api/jobs/${jobId}/answers`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: payload }),
        });

        const data = await res.json();
        if (!res.ok) {
          setMessage(data.error ?? "Failed to save answers");
          return;
        }
      }

      setMessage("Application answers saved");
      setEditing(hasPending ? true : false);
      setDirty(false);
      onSaved?.();
    } catch {
      setMessage("Failed to save answers");
    } finally {
      setSaving(false);
    }
  }

  if (!showReview) return null;

  const description = readOnly
    ? undefined
    : hasPending
      ? "Fill in the highlighted questions and review auto-filled fields before approving"
      : formSource === "playwright"
        ? "Fields detected from the company's application page — review before approving"
        : "Review and edit auto-filled fields before approving";

  return (
    <Card className={hasPending ? "border-orange-200 ring-1 ring-orange-100" : undefined}>
      <CardHeader
        title="Application Answers"
        description={description}
        action={
          !readOnly && (
            <div className="flex gap-2">
              {!editing ? (
                <Button variant="ghost" size="sm" onClick={startEditing}>
                  <Edit className="h-4 w-4" />
                  Edit
                </Button>
              ) : (
                <>
                  {!hasPending && (
                    <Button variant="ghost" size="sm" onClick={cancelEditing}>
                      <X className="h-4 w-4" />
                      Cancel
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={saveAll}
                    loading={saving}
                    disabled={!dirty && !hasPending}
                  >
                    <Save className="h-4 w-4" />
                    Save
                  </Button>
                </>
              )}
            </div>
          )
        }
      />

      {hasPending && !readOnly && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {pendingQuestions.length} question
            {pendingQuestions.length > 1 ? "s" : ""} need your answer before
            this application can be approved.
          </span>
        </div>
      )}

      <div className="space-y-4">
        {pendingQuestions.map((q) => {
          const draftKey = questionDraftKey(q.id);
          const value = drafts[draftKey] ?? q.answer ?? "";
          const long = isLongField(q.fieldName, value);

          return (
            <div
              key={q.id}
              className="rounded-lg border border-orange-200 bg-orange-50/50 p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-gray-900">
                  {q.question}
                  {q.isSensitive && (
                    <span className="ml-1 text-xs font-normal text-red-500">
                      (sensitive)
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs font-medium text-orange-700">
                  Needs answer
                </span>
              </div>

              {readOnly ? (
                <p className="whitespace-pre-wrap text-sm text-gray-600">
                  {value || "—"}
                </p>
              ) : editing ? (
                long ? (
                  <Textarea
                    rows={Math.min(
                      12,
                      Math.max(3, Math.ceil(value.length / 80))
                    )}
                    value={value}
                    onChange={(e) => updateDraft(draftKey, e.target.value)}
                    placeholder="Type your answer..."
                  />
                ) : (
                  <Input
                    value={value}
                    onChange={(e) => updateDraft(draftKey, e.target.value)}
                    placeholder="Type your answer..."
                  />
                )
              ) : (
                <p className="whitespace-pre-wrap text-sm text-gray-600">
                  {value || "—"}
                </p>
              )}
            </div>
          );
        })}

        {answers.map((a) => {
          const label = a.fieldLabel ?? a.fieldName;
          const value = drafts[a.id] ?? a.value;
          const fileAnswer = parseFileAnswer(value);
          const long = !fileAnswer && isLongField(a.fieldName, value);
          const displayValue = fileAnswer
            ? formatFileAnswerDisplay(value)
            : value;

          return (
            <div
              key={a.id}
              className={`rounded-lg border p-3 ${
                editing
                  ? "border-brand-200 bg-white"
                  : "border-gray-100 bg-gray-50"
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-gray-700">
                  {label}
                </span>
                <span
                  className={`shrink-0 text-xs ${
                    a.isAutoFilled ? "text-blue-600" : "text-emerald-600"
                  }`}
                >
                  {a.isAutoFilled ? "Auto-filled" : "Edited"}
                </span>
              </div>

              {readOnly || fileAnswer ? (
                <div className="space-y-2">
                  {fileAnswer ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-2 text-sm text-gray-700">
                        <FileText className="h-4 w-4" />
                        {displayValue}
                      </span>
                      <Link
                        href={`/api/resumes/${fileAnswer.resumeId}/file`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-sm text-brand-600 hover:underline"
                      >
                        View PDF
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap text-sm text-gray-600">
                      {a.value}
                    </p>
                  )}
                </div>
              ) : editing ? (
                long ? (
                  <Textarea
                    rows={Math.min(
                      12,
                      Math.max(3, Math.ceil(value.length / 80))
                    )}
                    value={value}
                    onChange={(e) => updateDraft(a.id, e.target.value)}
                  />
                ) : (
                  <Input
                    value={value}
                    onChange={(e) => updateDraft(a.id, e.target.value)}
                  />
                )
              ) : (
                <p className="whitespace-pre-wrap text-sm text-gray-600">
                  {displayValue}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {editing && (dirty || hasPending) && !readOnly && (
        <div className="mt-4 flex justify-end">
          <Button onClick={saveAll} loading={saving}>
            <Save className="h-4 w-4" />
            Save All Answers
          </Button>
        </div>
      )}

      {message && (
        <p className="mt-3 text-sm text-brand-700">{message}</p>
      )}
    </Card>
  );
}
