"use client";

import { useEffect, useState, useCallback } from "react";
import { JobCard } from "@/components/jobs/JobCard";
import { AgentPanel } from "@/components/agents/AgentPanel";
import { JOB_STATUSES, JOB_STATUS_LABELS } from "@/lib/types";
import type { JobStatus } from "@/lib/types";

interface Job {
  id: string;
  title: string;
  company: string;
  location: string | null;
  remoteType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  fitScore: number | null;
  status: string;
  applicationAnswers?: { id: string }[];
}

export default function DashboardPage() {
  const [grouped, setGrouped] = useState<Record<string, Job[]>>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<JobStatus | "all">("all");
  const [skippingId, setSkippingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/jobs");
      const data = await res.json();
      setGrouped(data.grouped ?? {});
      setTotal(data.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  async function skipJob(jobId: string) {
    setSkippingId(jobId);
    try {
      await fetch(`/api/jobs/${jobId}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_status", status: "skipped" }),
      });
      await fetchJobs();
    } finally {
      setSkippingId(null);
    }
  }

  async function saveJob(jobId: string) {
    setSavingId(jobId);
    try {
      await fetch(`/api/jobs/${jobId}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save" }),
      });
      await fetchJobs();
    } finally {
      setSavingId(null);
    }
  }

  const displayJobs =
    activeTab === "all"
      ? Object.values(grouped).flat()
      : grouped[activeTab] ?? [];

  const stageCounts = JOB_STATUSES.reduce(
    (acc, status) => {
      acc[status] = grouped[status]?.length ?? 0;
      return acc;
    },
    {} as Record<JobStatus, number>
  );

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-gray-500">
          Your job application assistant — {total} jobs tracked
        </p>
      </div>

      <div className="mb-8">
        <AgentPanel onRefresh={fetchJobs} />
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => setActiveTab("all")}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            activeTab === "all"
              ? "bg-brand-600 text-white"
              : "bg-white text-gray-600 hover:bg-gray-100"
          }`}
        >
          All ({total})
        </button>
        {JOB_STATUSES.map((status) => (
          <button
            key={status}
            onClick={() => setActiveTab(status)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              activeTab === status
                ? "bg-brand-600 text-white"
                : "bg-white text-gray-600 hover:bg-gray-100"
            }`}
          >
            {JOB_STATUS_LABELS[status]} ({stageCounts[status]})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      ) : displayJobs.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-300 py-16 text-center">
          <p className="text-lg font-medium text-gray-600">No jobs yet</p>
          <p className="mt-2 text-sm text-gray-500">
            Click &quot;Search Jobs&quot; to find roles, then save the ones you
            want to apply to
          </p>
        </div>
      ) : activeTab === "all" ? (
        <div className="space-y-8">
          {JOB_STATUSES.map((status) => {
            const jobs = grouped[status];
            if (!jobs?.length) return null;
            return (
              <section key={status}>
                <h2 className="mb-4 text-lg font-semibold text-gray-800">
                  {JOB_STATUS_LABELS[status]}
                  <span className="ml-2 text-sm font-normal text-gray-500">
                    ({jobs.length})
                  </span>
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {jobs.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      onSave={saveJob}
                      onSkip={skipJob}
                      saving={savingId === job.id}
                      skipping={skippingId === job.id}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayJobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              onSave={saveJob}
              onSkip={skipJob}
              saving={savingId === job.id}
              skipping={skippingId === job.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
