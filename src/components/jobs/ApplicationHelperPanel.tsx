"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { parseJsonArray } from "@/lib/utils";
import { downloadCoverLetterPdf } from "@/lib/cover-letter/download-pdf";
import type { EducationEntry, WorkHistoryEntry } from "@/lib/types";
import {
  Copy,
  Check,
  FileText,
  User,
  MessageSquare,
  ExternalLink,
  Download,
} from "lucide-react";

interface ApplicationAnswer {
  id: string;
  fieldName: string;
  fieldLabel: string | null;
  value: string;
}

interface ApplicationHelperPanelProps {
  jobId: string;
  companyName: string;
  coverLetter: string;
  answers: ApplicationAnswer[];
  resume: { id: string; name: string; filePath: string | null } | null;
  applicationUrl: string | null;
  editingLetter: boolean;
  onCoverLetterChange: (value: string) => void;
  onSaveCoverLetter: () => void;
  onToggleEditLetter: () => void;
  onAnswersSaved: () => void;
  readOnly?: boolean;
}

type Tab = "resume" | "cover_letter" | "answers";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-700"
      title="Copy to clipboard"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-green-600" /> Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" /> Copy
        </>
      )}
    </button>
  );
}

export function ApplicationHelperPanel({
  jobId,
  companyName,
  coverLetter,
  answers,
  resume,
  applicationUrl,
  editingLetter,
  onCoverLetterChange,
  onSaveCoverLetter,
  onToggleEditLetter,
  onAnswersSaved,
  readOnly = false,
}: ApplicationHelperPanelProps) {
  const [tab, setTab] = useState<Tab>("resume");
  const [profile, setProfile] = useState<{
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    city?: string;
    state?: string;
    linkedIn?: string;
    github?: string;
    portfolio?: string;
    summary?: string;
    skills: string[];
    education: EducationEntry[];
    workHistory: WorkHistoryEntry[];
    workAuth?: string;
    startDate?: string;
    salaryMin?: number;
    salaryMax?: number;
  } | null>(null);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [savingAnswers, setSavingAnswers] = useState(false);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((data) => {
        if (data.profile) {
          setProfile({
            ...data.profile,
            skills: parseJsonArray<string>(data.profile.skills),
            education: parseJsonArray<EducationEntry>(data.profile.education),
            workHistory: parseJsonArray<WorkHistoryEntry>(
              data.profile.workHistory
            ),
          });
        }
      });
  }, []);

  useEffect(() => {
    const drafts: Record<string, string> = {};
    for (const a of answers) {
      drafts[a.id] = a.value;
    }
    setAnswerDrafts(drafts);
  }, [answers]);

  async function saveAnswers() {
    setSavingAnswers(true);
    try {
      const payload = answers.map((a) => ({
        id: a.id,
        value: answerDrafts[a.id] ?? a.value,
      }));
      await fetch(`/api/jobs/${jobId}/answers`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: payload }),
      });
      onAnswersSaved();
    } finally {
      setSavingAnswers(false);
    }
  }

  function openApplication() {
    if (applicationUrl) {
      window.open(applicationUrl, "_blank", "noopener,noreferrer");
    }
  }

  const tabs: { id: Tab; label: string; icon: typeof User }[] = [
    { id: "resume", label: "Resume Info", icon: User },
    { id: "cover_letter", label: "Cover Letter", icon: FileText },
    { id: "answers", label: "Answers", icon: MessageSquare },
  ];

  const fullName = profile
    ? [profile.firstName, profile.lastName].filter(Boolean).join(" ")
    : "";

  return (
    <div className="sticky top-4 flex h-[calc(100vh-2rem)] flex-col rounded-xl border border-brand-200 bg-white shadow-lg">
      <div className="border-b border-brand-100 bg-brand-50/50 px-4 py-3">
        <h2 className="font-semibold text-gray-900">Application Helper</h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Copy materials into the company form — you submit manually
        </p>
        {applicationUrl && !readOnly && (
          <Button
            size="sm"
            className="mt-3 w-full"
            onClick={openApplication}
          >
            <ExternalLink className="h-4 w-4" />
            Open Application in New Tab
          </Button>
        )}
      </div>

      <div className="flex border-b border-gray-100">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-medium transition-colors ${
              tab === t.id
                ? "border-b-2 border-brand-600 text-brand-700"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {tab === "resume" && (
          <div className="space-y-4 text-sm">
            {!profile ? (
              <p className="text-gray-500">Loading profile…</p>
            ) : (
              <>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium text-gray-900">Contact</span>
                    <CopyButton
                      text={[
                        fullName,
                        profile.email,
                        profile.phone,
                        [profile.city, profile.state].filter(Boolean).join(", "),
                        profile.linkedIn,
                      ]
                        .filter(Boolean)
                        .join("\n")}
                    />
                  </div>
                  <dl className="space-y-1 text-gray-600">
                    {fullName && (
                      <div>
                        <dt className="text-xs text-gray-400">Name</dt>
                        <dd>{fullName}</dd>
                      </div>
                    )}
                    {profile.email && (
                      <div>
                        <dt className="text-xs text-gray-400">Email</dt>
                        <dd>{profile.email}</dd>
                      </div>
                    )}
                    {profile.phone && (
                      <div>
                        <dt className="text-xs text-gray-400">Phone</dt>
                        <dd>{profile.phone}</dd>
                      </div>
                    )}
                    {profile.linkedIn && (
                      <div>
                        <dt className="text-xs text-gray-400">LinkedIn</dt>
                        <dd className="break-all">{profile.linkedIn}</dd>
                      </div>
                    )}
                    {profile.github && (
                      <div>
                        <dt className="text-xs text-gray-400">GitHub</dt>
                        <dd className="break-all">{profile.github}</dd>
                      </div>
                    )}
                    {profile.workAuth && (
                      <div>
                        <dt className="text-xs text-gray-400">Work auth</dt>
                        <dd>{profile.workAuth}</dd>
                      </div>
                    )}
                    {profile.startDate && (
                      <div>
                        <dt className="text-xs text-gray-400">Start date</dt>
                        <dd>{profile.startDate}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                {profile.summary && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium text-gray-900">Summary</span>
                      <CopyButton text={profile.summary} />
                    </div>
                    <p className="text-gray-600">{profile.summary}</p>
                  </div>
                )}

                {profile.skills.length > 0 && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium text-gray-900">Skills</span>
                      <CopyButton text={profile.skills.join(", ")} />
                    </div>
                    <p className="text-gray-600">{profile.skills.join(", ")}</p>
                  </div>
                )}

                {profile.workHistory.length > 0 && (
                  <div>
                    <span className="font-medium text-gray-900">Experience</span>
                    <ul className="mt-2 space-y-2">
                      {profile.workHistory.map((w, i) => (
                        <li key={i} className="rounded-lg bg-gray-50 p-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-gray-800">
                                {w.title} · {w.company}
                              </p>
                              <p className="text-xs text-gray-500">
                                {w.startDate} – {w.endDate || "Present"}
                              </p>
                            </div>
                            <CopyButton
                              text={`${w.title} at ${w.company} (${w.startDate} – ${w.endDate || "Present"}): ${w.description}`}
                            />
                          </div>
                          {w.description && (
                            <p className="mt-1 text-xs text-gray-600">
                              {w.description}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {resume && (
                  <div className="rounded-lg border border-gray-200 p-3">
                    <span className="text-xs font-medium text-gray-500">
                      Resume file
                    </span>
                    <p className="mt-1 font-medium text-gray-800">
                      {resume.name}
                    </p>
                    {resume.filePath && (
                      <Link
                        href={`/api/resumes/${resume.id}/file`}
                        target="_blank"
                        className="mt-2 inline-flex items-center gap-1 text-sm text-brand-600 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open PDF
                      </Link>
                    )}
                  </div>
                )}

                <Link
                  href="/profile"
                  className="block text-center text-xs text-brand-600 hover:underline"
                >
                  Edit profile →
                </Link>
              </>
            )}
          </div>
        )}

        {tab === "cover_letter" && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-gray-900">
                Cover letter
              </span>
              <div className="flex items-center gap-2">
                {coverLetter && <CopyButton text={coverLetter} />}
                {coverLetter && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCoverLetterPdf(coverLetter, companyName)
                    }
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                    title="Download as PDF"
                  >
                    <Download className="h-3.5 w-3.5" /> PDF
                  </button>
                )}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={onToggleEditLetter}
                    className="text-xs text-brand-600 hover:underline"
                  >
                    {editingLetter ? "Preview" : "Edit"}
                  </button>
                )}
              </div>
            </div>
            {editingLetter && !readOnly ? (
              <div className="space-y-2">
                <Textarea
                  rows={14}
                  value={coverLetter}
                  onChange={(e) => onCoverLetterChange(e.target.value)}
                  className="text-sm"
                />
                <Button size="sm" onClick={onSaveCoverLetter}>
                  Save
                </Button>
              </div>
            ) : coverLetter ? (
              <p className="whitespace-pre-wrap text-sm text-gray-700">
                {coverLetter}
              </p>
            ) : (
              <p className="text-sm text-gray-500">
                No cover letter yet. Prepare your application to generate one.
              </p>
            )}
          </div>
        )}

        {tab === "answers" && (
          <div className="space-y-3">
            {answers.length === 0 ? (
              <p className="text-sm text-gray-500">
                No suggested answers yet. Prepare your application to generate
                them.
              </p>
            ) : (
              answers.map((a) => {
                const label = a.fieldLabel ?? a.fieldName;
                const value = answerDrafts[a.id] ?? a.value;
                return (
                  <div
                    key={a.id}
                    className="rounded-lg border border-gray-100 bg-gray-50 p-3"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-gray-800">
                        {label}
                      </span>
                      <CopyButton text={value} />
                    </div>
                    {readOnly ? (
                      <p className="whitespace-pre-wrap text-sm text-gray-600">
                        {value}
                      </p>
                    ) : (
                      <Textarea
                        rows={Math.min(6, Math.max(2, Math.ceil(value.length / 60)))}
                        value={value}
                        onChange={(e) =>
                          setAnswerDrafts((d) => ({
                            ...d,
                            [a.id]: e.target.value,
                          }))
                        }
                        className="text-sm"
                      />
                    )}
                  </div>
                );
              })
            )}
            {answers.length > 0 && !readOnly && (
              <Button
                size="sm"
                className="w-full"
                onClick={saveAnswers}
                loading={savingAnswers}
              >
                Save Answers
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
