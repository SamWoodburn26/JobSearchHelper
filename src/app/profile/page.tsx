"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Card, CardHeader } from "@/components/ui/Card";
import { parseJsonArray } from "@/lib/utils";
import type { EducationEntry, WorkHistoryEntry, ProfileData } from "@/lib/types";
import { Plus, Trash2, Save } from "lucide-react";
import { ResumeImport } from "@/components/profile/ResumeImport";
import { ApplicationResume } from "@/components/profile/ApplicationResume";

const emptyProfile: ProfileData = {
  skills: [],
  education: [],
  workHistory: [],
};

export default function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData>(emptyProfile);
  const [skillsInput, setSkillsInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [resumeRefresh, setResumeRefresh] = useState(0);

  function applyImportedProfile(imported: ProfileData, skillsText: string) {
    setProfile((prev) => ({
      ...prev,
      ...imported,
      skills: imported.skills ?? prev.skills,
      education: imported.education?.length
        ? imported.education
        : prev.education,
      workHistory: imported.workHistory?.length
        ? imported.workHistory
        : prev.workHistory,
    }));
    if (skillsText) setSkillsInput(skillsText);
    setMessage("Resume data applied — review the fields below and save when ready");
  }

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((data) => {
        if (data.profile) {
          const p = data.profile;
          setProfile({
            firstName: p.firstName ?? "",
            lastName: p.lastName ?? "",
            email: p.email ?? "",
            phone: p.phone ?? "",
            address: p.address ?? "",
            city: p.city ?? "",
            state: p.state ?? "",
            zipCode: p.zipCode ?? "",
            country: p.country ?? "",
            linkedIn: p.linkedIn ?? "",
            github: p.github ?? "",
            portfolio: p.portfolio ?? "",
            summary: p.summary ?? "",
            skills: parseJsonArray<string>(p.skills),
            education: parseJsonArray<EducationEntry>(p.education),
            workHistory: parseJsonArray<WorkHistoryEntry>(p.workHistory),
            salaryMin: p.salaryMin ?? undefined,
            salaryMax: p.salaryMax ?? undefined,
            workAuth: p.workAuth ?? "",
            startDate: p.startDate ?? "",
          });
          setSkillsInput(parseJsonArray<string>(p.skills).join(", "));
        }
      });
  }, []);

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    const skills = skillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...profile, skills }),
      });
      if (res.ok) {
        setMessage("Profile saved successfully");
        setProfile((p) => ({ ...p, skills }));
      }
    } finally {
      setSaving(false);
    }
  }

  function addEducation() {
    setProfile((p) => ({
      ...p,
      education: [
        ...p.education,
        { school: "", degree: "", field: "", startYear: "", endYear: "" },
      ],
    }));
  }

  function addWorkHistory() {
    setProfile((p) => ({
      ...p,
      workHistory: [
        ...p.workHistory,
        {
          company: "",
          title: "",
          startDate: "",
          endDate: "",
          description: "",
        },
      ],
    }));
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Profile</h1>
          <p className="mt-1 text-gray-500">
            Your info powers all four agents — keep it up to date
          </p>
        </div>
        <Button onClick={handleSave} loading={saving}>
          <Save className="h-4 w-4" />
          Save Profile
        </Button>
      </div>

      {message && (
        <div className="mb-6 rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {message}
        </div>
      )}

      <div className="space-y-6">
        <ApplicationResume refreshKey={resumeRefresh} />

        <ResumeImport
          currentProfile={profile}
          onApply={applyImportedProfile}
          onSaved={() => {
            setMessage("Profile saved from resume import");
            setResumeRefresh((n) => n + 1);
          }}
        />

        <Card>
          <CardHeader title="Personal Information" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="First Name"
              value={profile.firstName ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, firstName: e.target.value }))
              }
            />
            <Input
              label="Last Name"
              value={profile.lastName ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, lastName: e.target.value }))
              }
            />
            <Input
              label="Email"
              type="email"
              value={profile.email ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, email: e.target.value }))
              }
            />
            <Input
              label="Phone"
              value={profile.phone ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, phone: e.target.value }))
              }
            />
            <Input
              label="City"
              value={profile.city ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, city: e.target.value }))
              }
            />
            <Input
              label="State"
              value={profile.state ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, state: e.target.value }))
              }
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Links" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="LinkedIn"
              value={profile.linkedIn ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, linkedIn: e.target.value }))
              }
            />
            <Input
              label="GitHub"
              value={profile.github ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, github: e.target.value }))
              }
            />
            <Input
              label="Portfolio"
              value={profile.portfolio ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, portfolio: e.target.value }))
              }
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Professional Summary" />
          <Textarea
            rows={4}
            placeholder="Brief summary of your experience and goals..."
            value={profile.summary ?? ""}
            onChange={(e) =>
              setProfile((p) => ({ ...p, summary: e.target.value }))
            }
          />
        </Card>

        <Card>
          <CardHeader title="Skills" />
          <Input
            label="Skills (comma-separated)"
            placeholder="TypeScript, React, Node.js, Python..."
            value={skillsInput}
            onChange={(e) => setSkillsInput(e.target.value)}
          />
        </Card>

        <Card>
          <CardHeader
            title="Work History"
            action={
              <Button variant="secondary" size="sm" onClick={addWorkHistory}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            }
          />
          <div className="space-y-4">
            {profile.workHistory.map((job, i) => (
              <div
                key={i}
                className="rounded-lg border border-gray-200 p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">
                    Position {i + 1}
                  </span>
                  <button
                    onClick={() =>
                      setProfile((p) => ({
                        ...p,
                        workHistory: p.workHistory.filter((_, j) => j !== i),
                      }))
                    }
                    className="text-red-500 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Company"
                    value={job.company}
                    onChange={(e) => {
                      const updated = [...profile.workHistory];
                      updated[i] = { ...job, company: e.target.value };
                      setProfile((p) => ({ ...p, workHistory: updated }));
                    }}
                  />
                  <Input
                    label="Title"
                    value={job.title}
                    onChange={(e) => {
                      const updated = [...profile.workHistory];
                      updated[i] = { ...job, title: e.target.value };
                      setProfile((p) => ({ ...p, workHistory: updated }));
                    }}
                  />
                  <Input
                    label="Start Date"
                    placeholder="2021-03"
                    value={job.startDate}
                    onChange={(e) => {
                      const updated = [...profile.workHistory];
                      updated[i] = { ...job, startDate: e.target.value };
                      setProfile((p) => ({ ...p, workHistory: updated }));
                    }}
                  />
                  <Input
                    label="End Date"
                    placeholder="present"
                    value={job.endDate}
                    onChange={(e) => {
                      const updated = [...profile.workHistory];
                      updated[i] = { ...job, endDate: e.target.value };
                      setProfile((p) => ({ ...p, workHistory: updated }));
                    }}
                  />
                </div>
                <div className="mt-3">
                  <Textarea
                    label="Description"
                    rows={2}
                    value={job.description}
                    onChange={(e) => {
                      const updated = [...profile.workHistory];
                      updated[i] = { ...job, description: e.target.value };
                      setProfile((p) => ({ ...p, workHistory: updated }));
                    }}
                  />
                </div>
              </div>
            ))}
            {profile.workHistory.length === 0 && (
              <p className="text-sm text-gray-500">
                No work history added yet.
              </p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Education"
            action={
              <Button variant="secondary" size="sm" onClick={addEducation}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            }
          />
          <div className="space-y-4">
            {profile.education.map((edu, i) => (
              <div
                key={i}
                className="grid gap-3 rounded-lg border border-gray-200 p-4 sm:grid-cols-2"
              >
                <Input
                  label="School"
                  value={edu.school}
                  onChange={(e) => {
                    const updated = [...profile.education];
                    updated[i] = { ...edu, school: e.target.value };
                    setProfile((p) => ({ ...p, education: updated }));
                  }}
                />
                <Input
                  label="Degree"
                  value={edu.degree}
                  onChange={(e) => {
                    const updated = [...profile.education];
                    updated[i] = { ...edu, degree: e.target.value };
                    setProfile((p) => ({ ...p, education: updated }));
                  }}
                />
                <Input
                  label="Field of Study"
                  value={edu.field}
                  onChange={(e) => {
                    const updated = [...profile.education];
                    updated[i] = { ...edu, field: e.target.value };
                    setProfile((p) => ({ ...p, education: updated }));
                  }}
                />
                <div className="flex gap-3">
                  <Input
                    label="Start Year"
                    value={edu.startYear}
                    onChange={(e) => {
                      const updated = [...profile.education];
                      updated[i] = { ...edu, startYear: e.target.value };
                      setProfile((p) => ({ ...p, education: updated }));
                    }}
                  />
                  <Input
                    label="End Year"
                    value={edu.endYear}
                    onChange={(e) => {
                      const updated = [...profile.education];
                      updated[i] = { ...edu, endYear: e.target.value };
                      setProfile((p) => ({ ...p, education: updated }));
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Application Defaults" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Salary Minimum"
              type="number"
              value={profile.salaryMin ?? ""}
              onChange={(e) =>
                setProfile((p) => ({
                  ...p,
                  salaryMin: parseInt(e.target.value) || undefined,
                }))
              }
            />
            <Input
              label="Salary Maximum"
              type="number"
              value={profile.salaryMax ?? ""}
              onChange={(e) =>
                setProfile((p) => ({
                  ...p,
                  salaryMax: parseInt(e.target.value) || undefined,
                }))
              }
            />
            <Input
              label="Work Authorization"
              placeholder="Yes / No / Require sponsorship"
              value={profile.workAuth ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, workAuth: e.target.value }))
              }
            />
            <Input
              label="Earliest Start Date"
              value={profile.startDate ?? ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, startDate: e.target.value }))
              }
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
