"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { CheckCircle2, XCircle, AlertCircle, ExternalLink } from "lucide-react";

interface JobSourceStatus {
  id: string;
  name: string;
  description: string;
  boards: string[];
  enabled: boolean;
  configured: boolean;
  requiresKey: string;
  signupUrl?: string;
  note?: string;
}

export function JobSourcesPanel() {
  const [sources, setSources] = useState<JobSourceStatus[]>([]);
  const [activeSources, setActiveSources] = useState<string[]>([]);
  const [usingMockFallback, setUsingMockFallback] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/job-sources")
      .then((r) => r.json())
      .then((data) => {
        setSources(data.sources ?? []);
        setActiveSources(data.activeSources ?? []);
        setUsingMockFallback(data.usingMockFallback ?? false);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Card>
        <div className="h-24 animate-pulse rounded-lg bg-gray-100" />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Job Sources"
        description="Connect APIs to pull real jobs from LinkedIn, Indeed, Glassdoor, and more"
      />

      {usingMockFallback && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Using mock data</p>
            <p className="mt-1 text-amber-700">
              Add a JSearch or Adzuna API key to your <code>.env</code> file to
              search real job boards. See <code>.env.example</code> for setup.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {sources.map((source) => {
          const isActive = activeSources.includes(source.id);
          return (
            <div
              key={source.id}
              className={`rounded-lg border p-4 ${
                isActive
                  ? "border-green-200 bg-green-50/50"
                  : "border-gray-200"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    {isActive ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                    ) : source.configured ? (
                      <AlertCircle className="h-4 w-4 text-amber-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-gray-400" />
                    )}
                    <h3 className="font-medium text-gray-900">{source.name}</h3>
                    {isActive && (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-gray-600">
                    {source.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {source.boards.map((board) => (
                      <span
                        key={board}
                        className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                      >
                        {board}
                      </span>
                    ))}
                  </div>
                  {source.note && (
                    <p className="mt-2 text-xs text-gray-500">{source.note}</p>
                  )}
                  <p className="mt-1 text-xs text-gray-400">
                    Requires: {source.requiresKey}
                  </p>
                </div>
                {source.signupUrl && !source.configured && (
                  <a
                    href={source.signupUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex shrink-0 items-center gap-1 text-xs text-brand-600 hover:underline"
                  >
                    Get API key
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
