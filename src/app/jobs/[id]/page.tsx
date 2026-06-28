"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge, FitScoreBadge } from "@/components/ui/Badge";
import { ApplicationHelperPanel } from "@/components/jobs/ApplicationHelperPanel";
import { formatSalary, formatDate } from "@/lib/utils";
import type { JobStatus } from "@/lib/types";
import { normalizeJobStatus } from "@/lib/types";
import {
  ArrowLeft,
  Building2,
  MapPin,
  DollarSign,
  Bookmark,
  Sparkles,
  CheckCircle,
  XCircle,
  Calendar,
  Ban,
  Gift,
} from "lucide-react";

interface JobDetail {
  id: string;
  title: string;
  company: string;
  location: string | null;
  remoteType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  employmentType: string | null;
  experienceLevel: string | null;
  description: string;
  applicationUrl: string | null;
  industry: string | null;
  fitScore: number | null;
  fitSummary: string | null;
  status: string;
  createdAt: string;
  coverLetter: { id: string; content: string; isEdited: boolean } | null;
  applicationAnswers: {
    id: string;
    fieldName: string;
    fieldLabel: string | null;
    value: string;
    isAutoFilled: boolean;
  }[];
  resume: { id: string; name: string; filePath: string | null } | null;
  completedApplication: { id: string; status: string } | null;
}

const TERMINAL_STATUSES = new Set([
  "applied",
  "skipped",
  "interview",
  "rejected",
  "offer",
]);

export default function JobDetailPage() {
  const params = useParams();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [coverLetter, setCoverLetter] = useState("");
  const [editingLetter, setEditingLetter] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);

  const fetchJob = useCallback(async () => {
    const res = await fetch(`/api/jobs/${params.id}`);
    if (res.ok) {
      const data = await res.json();
      const normalized = {
        ...data,
        status: normalizeJobStatus(data.status),
      };
      setJob(normalized);
      setCoverLetter(data.coverLetter?.content ?? "");
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    fetchJob();
  }, [fetchJob]);

  async function runAction(action: string, extra?: Record<string, unknown>) {
    setActionLoading(action);
    setMessage(null);
    setMessageIsError(false);
    const res = await fetch(`/api/jobs/${params.id}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const data = await res.json();
    setMessage(data.message ?? data.error ?? "Done");
    setMessageIsError(!res.ok || data.success === false);
    await fetchJob();
    setActionLoading(null);
  }

  async function saveCoverLetter() {
    await fetch(`/api/jobs/${params.id}/actions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: coverLetter }),
    });
    setEditingLetter(false);
    await fetchJob();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Job not found</p>
        <Link href="/dashboard" className="mt-4 text-brand-600 hover:underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  const status = job.status as JobStatus;
  const isTerminal = TERMINAL_STATUSES.has(status);
  const showHelper =
    status === "saved" || status === "ready" || (isTerminal && job.coverLetter);

  return (
    <div className="min-h-screen">
      <div className="flex">
        {/* Main content */}
        <div className={`flex-1 p-8 ${showHelper ? "lg:pr-4" : ""}`}>
        <Link
          href="/dashboard"
          className="mb-6 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>

        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{job.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <Building2 className="h-4 w-4" /> {job.company}
              </span>
              {job.location && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4" /> {job.location}
                  {job.remoteType && ` · ${job.remoteType}`}
                </span>
              )}
              <span className="flex items-center gap-1">
                <DollarSign className="h-4 w-4" />
                {formatSalary(job.salaryMin, job.salaryMax)}
              </span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <StatusBadge status={status} />
              <FitScoreBadge score={job.fitScore} size="md" />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {status === "new_matches" && (
              <>
                <Button
                  onClick={() => runAction("save")}
                  loading={actionLoading === "save"}
                >
                  <Bookmark className="h-4 w-4" /> Save Job
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => runAction("mark_status", { status: "skipped" })}
                  loading={actionLoading === "mark_status"}
                >
                  <XCircle className="h-4 w-4" /> Skip
                </Button>
              </>
            )}
            {status === "saved" && (
              <Button
                onClick={() => runAction("prepare_application")}
                loading={actionLoading === "prepare_application"}
              >
                <Sparkles className="h-4 w-4" /> Prepare Application
              </Button>
            )}
            {status === "ready" && (
              <Button
                variant="secondary"
                onClick={() => runAction("prepare_application")}
                loading={actionLoading === "prepare_application"}
              >
                <Sparkles className="h-4 w-4" /> Regenerate Materials
              </Button>
            )}
          </div>
        </div>

        {message && (
          <div
            className={`mb-6 rounded-lg p-3 text-sm ${
              messageIsError
                ? "bg-red-50 text-red-800"
                : "bg-brand-50 text-brand-800"
            }`}
          >
            {message}
          </div>
        )}

        {(status === "ready" || status === "saved") && (
          <Card className="mb-6 border-brand-200 bg-brand-50/40">
            <CardHeader title="How to apply" />
            <ol className="list-inside list-decimal space-y-2 text-sm text-gray-700">
              <li>
                Click <strong>Prepare Application</strong> to generate your cover
                letter and suggested answers.
              </li>
              <li>
                Use the <strong>Application Helper</strong> panel to copy materials
                into the company&apos;s form.
              </li>
              <li>
                Open the application URL in a new tab and fill out the form
                yourself — no auto-submit.
              </li>
              <li>
                Mark the outcome below when you&apos;re done (Applied, Skipped,
                etc.).
              </li>
            </ol>
          </Card>
        )}

        {(status === "ready" || isTerminal) && !isTerminal && (
          <Card className="mb-6">
            <CardHeader title="Mark outcome" />
            <p className="mb-4 text-sm text-gray-600">
              After you submit on the company site (or decide not to apply),
              update the status here to keep your tracker accurate.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="success"
                size="sm"
                onClick={() =>
                  runAction("mark_status", { status: "applied" })
                }
                loading={actionLoading === "mark_status"}
              >
                <CheckCircle className="h-4 w-4" /> Applied
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  runAction("mark_status", { status: "skipped" })
                }
                loading={actionLoading === "mark_status"}
              >
                <XCircle className="h-4 w-4" /> Skipped
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  runAction("mark_status", { status: "interview" })
                }
                loading={actionLoading === "mark_status"}
              >
                <Calendar className="h-4 w-4" /> Interview
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  runAction("mark_status", { status: "rejected" })
                }
                loading={actionLoading === "mark_status"}
              >
                <Ban className="h-4 w-4" /> Rejected
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  runAction("mark_status", { status: "offer" })
                }
                loading={actionLoading === "mark_status"}
              >
                <Gift className="h-4 w-4" /> Offer
              </Button>
            </div>
          </Card>
        )}

        {isTerminal && (
          <Card
            className={`mb-6 ${
              status === "applied" || status === "offer"
                ? "border-green-200 bg-green-50"
                : status === "skipped"
                  ? "border-gray-200 bg-gray-50"
                  : "border-blue-200 bg-blue-50"
            }`}
          >
            <div className="flex items-center gap-2">
              <StatusBadge status={status} />
              <span className="text-sm text-gray-600">
                Tracked in your application history
              </span>
            </div>
            {(status === "interview" ||
              status === "rejected" ||
              status === "offer" ||
              status === "applied") && (
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="text-xs text-gray-500">Update status:</span>
                {(["applied", "interview", "rejected", "offer"] as const).map(
                  (s) =>
                    s !== status ? (
                      <button
                        key={s}
                        type="button"
                        onClick={() =>
                          runAction("mark_status", { status: s })
                        }
                        className="text-xs text-brand-600 hover:underline"
                      >
                        {s}
                      </button>
                    ) : null
                )}
              </div>
            )}
          </Card>
        )}

        {job.fitSummary && (
          <Card className="mb-6">
            <CardHeader title="Fit Analysis" />
            <p className="text-sm text-gray-700">{job.fitSummary}</p>
          </Card>
        )}

        <Card>
          <CardHeader title="Job Description" />
          <div className="whitespace-pre-wrap text-sm text-gray-700">
            {job.description}
          </div>
        </Card>

        <Card className="mt-6">
          <CardHeader title="Details" />
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {job.employmentType && (
              <div>
                <dt className="text-gray-500">Type</dt>
                <dd className="font-medium">{job.employmentType}</dd>
              </div>
            )}
            {job.experienceLevel && (
              <div>
                <dt className="text-gray-500">Level</dt>
                <dd className="font-medium">{job.experienceLevel}</dd>
              </div>
            )}
            {job.industry && (
              <div>
                <dt className="text-gray-500">Industry</dt>
                <dd className="font-medium">{job.industry}</dd>
              </div>
            )}
            {job.resume && (
              <div>
                <dt className="text-gray-500">Resume</dt>
                <dd className="font-medium">{job.resume.name}</dd>
              </div>
            )}
            <div>
              <dt className="text-gray-500">Added</dt>
              <dd className="font-medium">{formatDate(job.createdAt)}</dd>
            </div>
          </dl>
        </Card>
        </div>

        {/* Side-by-side helper panel — desktop */}
        {showHelper && (
          <div className="hidden w-[min(420px,40vw)] shrink-0 border-l border-gray-200 bg-gray-50 p-4 lg:block">
            <ApplicationHelperPanel
              jobId={job.id}
              companyName={job.company}
              coverLetter={coverLetter}
              answers={job.applicationAnswers}
              resume={job.resume}
              applicationUrl={job.applicationUrl}
              editingLetter={editingLetter}
              onCoverLetterChange={setCoverLetter}
              onSaveCoverLetter={saveCoverLetter}
              onToggleEditLetter={() => setEditingLetter(!editingLetter)}
              onAnswersSaved={fetchJob}
              readOnly={isTerminal}
            />
          </div>
        )}
      </div>

      {/* Mobile helper — below content */}
      {showHelper && (
        <div className="border-t border-gray-200 p-4 lg:hidden">
          <ApplicationHelperPanel
            jobId={job.id}
            companyName={job.company}
            coverLetter={coverLetter}
            answers={job.applicationAnswers}
            resume={job.resume}
            applicationUrl={job.applicationUrl}
            editingLetter={editingLetter}
            onCoverLetterChange={setCoverLetter}
            onSaveCoverLetter={saveCoverLetter}
            onToggleEditLetter={() => setEditingLetter(!editingLetter)}
            onAnswersSaved={fetchJob}
            readOnly={isTerminal}
          />
        </div>
      )}
    </div>
  );
}
