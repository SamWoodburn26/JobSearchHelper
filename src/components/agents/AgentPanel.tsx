"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Search, Trash2 } from "lucide-react";

interface AgentPanelProps {
  onRefresh: () => void;
}

export function AgentPanel({ onRefresh }: AgentPanelProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  async function runSearch() {
    setLoading("job_search");
    setMessage(null);
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: "job_search" }),
      });
      const data = await res.json();
      setMessage(data.message ?? "Search completed");
      onRefresh();
    } catch {
      setMessage("Failed to run job search");
    } finally {
      setLoading(null);
    }
  }

  async function clearAllJobs() {
    setLoading("clear");
    setMessage(null);
    try {
      const res = await fetch("/api/jobs", { method: "DELETE" });
      const data = await res.json();
      setMessage(data.message ?? "Jobs cleared");
      setConfirmClear(false);
      onRefresh();
    } catch {
      setMessage("Failed to clear jobs");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Job Search</h2>
          <p className="mt-1 text-sm text-gray-500">
            Find matching roles from your connected sources, then save the ones
            you want to apply to
          </p>
        </div>
        {!confirmClear ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmClear(true)}
            disabled={loading !== null}
          >
            <Trash2 className="h-4 w-4" />
            Clear Pipeline
          </Button>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
            <span className="text-sm text-red-800">Clear active jobs?</span>
            <Button
              variant="danger"
              size="sm"
              onClick={clearAllJobs}
              loading={loading === "clear"}
            >
              Confirm
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmClear(false)}
            >
              Cancel
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4">
        <Button
          onClick={runSearch}
          loading={loading === "job_search"}
          disabled={loading !== null && loading !== "job_search"}
        >
          <Search className="h-4 w-4" />
          {loading === "job_search" ? "Searching…" : "Search Jobs"}
        </Button>
      </div>

      <p className="mt-4 text-xs text-gray-500">
        You review and submit every application yourself — this tool prepares
        cover letters and answers to copy into company forms.
      </p>

      {message && (
        <div className="mt-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">
          {message}
        </div>
      )}
    </div>
  );
}
