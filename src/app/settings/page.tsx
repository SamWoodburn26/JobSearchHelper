"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { Card, CardHeader } from "@/components/ui/Card";
import { parseJsonArray } from "@/lib/utils";
import type { JobPreferencesData, RemotePreference } from "@/lib/types";
import { Save } from "lucide-react";
import { JobSourcesPanel } from "@/components/settings/JobSourcesPanel";

const defaultPrefs: JobPreferencesData = {
  jobTitles: [],
  locations: [],
  remotePreference: "any",
  employmentTypes: [],
  experienceLevels: [],
  skills: [],
  industries: [],
  includeCompanies: [],
  excludeCompanies: [],
};

export default function SettingsPage() {
  const [prefs, setPrefs] = useState<JobPreferencesData>(defaultPrefs);
  const [jobTitlesInput, setJobTitlesInput] = useState("");
  const [locationsInput, setLocationsInput] = useState("");
  const [skillsInput, setSkillsInput] = useState("");
  const [industriesInput, setIndustriesInput] = useState("");
  const [includeInput, setIncludeInput] = useState("");
  const [excludeInput, setExcludeInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/preferences")
      .then((r) => r.json())
      .then((data) => {
        if (data) {
          setPrefs({
            jobTitles: parseJsonArray<string>(data.jobTitles),
            locations: parseJsonArray<string>(data.locations),
            remotePreference: (data.remotePreference ?? "any") as RemotePreference,
            salaryMin: data.salaryMin ?? undefined,
            salaryMax: data.salaryMax ?? undefined,
            employmentTypes: parseJsonArray<string>(data.employmentTypes),
            experienceLevels: parseJsonArray<string>(data.experienceLevels),
            skills: parseJsonArray<string>(data.skills),
            industries: parseJsonArray<string>(data.industries),
            includeCompanies: parseJsonArray<string>(data.includeCompanies),
            excludeCompanies: parseJsonArray<string>(data.excludeCompanies),
          });
          setJobTitlesInput(parseJsonArray<string>(data.jobTitles).join(", "));
          setLocationsInput(parseJsonArray<string>(data.locations).join(", "));
          setSkillsInput(parseJsonArray<string>(data.skills).join(", "));
          setIndustriesInput(
            parseJsonArray<string>(data.industries).join(", ")
          );
          setIncludeInput(
            parseJsonArray<string>(data.includeCompanies).join(", ")
          );
          setExcludeInput(
            parseJsonArray<string>(data.excludeCompanies).join(", ")
          );
        }
      });
  }, []);

  function splitInput(value: string): string[] {
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);

    const payload = {
      ...prefs,
      jobTitles: splitInput(jobTitlesInput),
      locations: splitInput(locationsInput),
      skills: splitInput(skillsInput),
      industries: splitInput(industriesInput),
      includeCompanies: splitInput(includeInput),
      excludeCompanies: splitInput(excludeInput),
    };

    try {
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setMessage("Settings saved successfully");
        setPrefs(payload);
      }
    } finally {
      setSaving(false);
    }
  }

  function toggleEmploymentType(type: string) {
    setPrefs((p) => ({
      ...p,
      employmentTypes: p.employmentTypes.includes(type)
        ? p.employmentTypes.filter((t) => t !== type)
        : [...p.employmentTypes, type],
    }));
  }

  function toggleExperienceLevel(level: string) {
    setPrefs((p) => ({
      ...p,
      experienceLevels: p.experienceLevels.includes(level)
        ? p.experienceLevels.filter((l) => l !== level)
        : [...p.experienceLevels, level],
    }));
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="mt-1 text-gray-500">
            Configure job search criteria and agent preferences
          </p>
        </div>
        <Button onClick={handleSave} loading={saving}>
          <Save className="h-4 w-4" />
          Save Settings
        </Button>
      </div>

      {message && (
        <div className="mb-6 rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {message}
        </div>
      )}

      <div className="space-y-6">
        <JobSourcesPanel />

        <Card>
          <CardHeader
            title="Job Search Criteria"
            description="Used by the Job Search Agent to find matching positions"
          />
          <div className="space-y-4">
            <Input
              label="Job Titles (comma-separated)"
              placeholder="Software Engineer, Full Stack Developer..."
              value={jobTitlesInput}
              onChange={(e) => setJobTitlesInput(e.target.value)}
            />
            <Input
              label="Locations (comma-separated)"
              placeholder="Long Island, Huntington, Melville, Remote..."
              value={locationsInput}
              onChange={(e) => setLocationsInput(e.target.value)}
            />
            <p className="text-xs text-gray-500">
              List towns or regions separated by commas. The search runs across
              Long Island and your top towns automatically — not just the first
              entry.
            </p>
            <Select
              label="Remote Preference"
              value={prefs.remotePreference}
              onChange={(e) =>
                setPrefs((p) => ({
                  ...p,
                  remotePreference: e.target.value as RemotePreference,
                }))
              }
              options={[
                { value: "any", label: "Any" },
                { value: "remote", label: "Remote only" },
                { value: "hybrid", label: "Hybrid" },
                { value: "on-site", label: "On-site" },
              ]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Minimum Salary"
                type="number"
                value={prefs.salaryMin ?? ""}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    salaryMin: parseInt(e.target.value) || undefined,
                  }))
                }
              />
              <Input
                label="Maximum Salary"
                type="number"
                value={prefs.salaryMax ?? ""}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    salaryMax: parseInt(e.target.value) || undefined,
                  }))
                }
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Employment Type" />
          <div className="flex flex-wrap gap-2">
            {["full-time", "part-time", "contract"].map((type) => (
              <button
                key={type}
                onClick={() => toggleEmploymentType(type)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  prefs.employmentTypes.includes(type)
                    ? "bg-brand-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Experience Level" />
          <div className="flex flex-wrap gap-2">
            {["entry", "mid", "senior", "lead"].map((level) => (
              <button
                key={level}
                onClick={() => toggleExperienceLevel(level)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
                  prefs.experienceLevels.includes(level)
                    ? "bg-brand-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Skills & Industries" />
          <div className="space-y-4">
            <Input
              label="Preferred Skills (comma-separated)"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
            />
            <Input
              label="Preferred Industries (comma-separated)"
              value={industriesInput}
              onChange={(e) => setIndustriesInput(e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Company Filters" />
          <div className="space-y-4">
            <Input
              label="Target Companies (comma-separated)"
              placeholder="Companies you want to apply to"
              value={includeInput}
              onChange={(e) => setIncludeInput(e.target.value)}
            />
            <Input
              label="Avoid Companies (comma-separated)"
              placeholder="Companies to skip"
              value={excludeInput}
              onChange={(e) => setExcludeInput(e.target.value)}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="AI & Automation"
            description="Coming soon — configure AI models and automation schedule"
          />
          <div className="space-y-3 rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
            <p>
              <strong>AI Model:</strong> Placeholder (TODO: OpenAI GPT-4 /
              Claude)
            </p>
            <p>
              <strong>Cover Letter Tone:</strong> Professional, warm, natural
              (default)
            </p>
            <p>
              <strong>Auto-search Schedule:</strong> Manual (TODO: cron /
              scheduled runs)
            </p>
            <p>
              <strong>Approval Required:</strong> Always (cannot be disabled)
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
