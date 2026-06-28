"use client";

import { useEffect, useState, useCallback } from "react";
import { Input, Select } from "@/components/ui/Input";
import { Card, CardHeader } from "@/components/ui/Card";
import { formatDate } from "@/lib/utils";
import { Building2, ExternalLink } from "lucide-react";

interface CompletedApp {
  id: string;
  company: string;
  jobTitle: string;
  jobUrl: string | null;
  submittedAt: string;
  status: string;
  notes: string | null;
  resume: { name: string } | null;
}

const STATUS_STYLES: Record<string, string> = {
  applied: "bg-green-100 text-green-800",
  submitted: "bg-green-100 text-green-800",
  interview: "bg-blue-100 text-blue-800",
  offer: "bg-purple-100 text-purple-800",
  rejected: "bg-gray-100 text-gray-600",
};

const STATUS_LABELS: Record<string, string> = {
  applied: "Applied",
  submitted: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

export default function CompletedPage() {
  const [applications, setApplications] = useState<CompletedApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    company: "",
    status: "",
    roleType: "",
  });

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.company) params.set("company", filters.company);
    if (filters.status) params.set("status", filters.status);
    if (filters.roleType) params.set("roleType", filters.roleType);

    const res = await fetch(`/api/completed?${params}`);
    const data = await res.json();
    setApplications(data);
    setLoading(false);
  }, [filters]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Application Tracker
        </h1>
        <p className="mt-1 text-gray-500">
          Jobs you&apos;ve applied to and their outcomes
        </p>
      </div>

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Filter by Company"
            placeholder="e.g. TechFlow"
            value={filters.company}
            onChange={(e) =>
              setFilters((f) => ({ ...f, company: e.target.value }))
            }
          />
          <Select
            label="Status"
            value={filters.status}
            onChange={(e) =>
              setFilters((f) => ({ ...f, status: e.target.value }))
            }
            options={[
              { value: "", label: "All statuses" },
              { value: "applied", label: "Applied" },
              { value: "interview", label: "Interview" },
              { value: "rejected", label: "Rejected" },
              { value: "offer", label: "Offer" },
            ]}
          />
          <Input
            label="Filter by Role"
            placeholder="e.g. Engineer"
            value={filters.roleType}
            onChange={(e) =>
              setFilters((f) => ({ ...f, roleType: e.target.value }))
            }
          />
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-300 py-16 text-center">
          <p className="text-lg font-medium text-gray-600">
            No tracked applications yet
          </p>
          <p className="mt-2 text-sm text-gray-500">
            Mark jobs as Applied from the job detail page after you submit on
            the company site
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {applications.map((app) => (
            <Card key={app.id} padding>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-gray-900">
                    {app.jobTitle}
                  </h3>
                  <div className="mt-1 flex items-center gap-1 text-sm text-gray-600">
                    <Building2 className="h-3.5 w-3.5" />
                    {app.company}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500">
                    <span>Applied {formatDate(app.submittedAt)}</span>
                    {app.resume && <span>Resume: {app.resume.name}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      STATUS_STYLES[app.status] ?? "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {STATUS_LABELS[app.status] ?? app.status}
                  </span>
                  {app.jobUrl && (
                    <a
                      href={app.jobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>
              {app.notes && (
                <p className="mt-2 text-xs text-gray-500">{app.notes}</p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
