import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { stringifyJson } from "@/lib/utils";
import { extractProfileFromResumeText, mergeProfileData } from "@/lib/resume/extract-profile";
import { saveUploadedResume } from "@/lib/resume/resume-service";
import type { ProfileData } from "@/lib/types";
import { parseJsonArray } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function profileFromDb(
  record: NonNullable<Awaited<ReturnType<typeof prisma.profile.findUnique>>>
): Partial<ProfileData> {
  return {
    firstName: record.firstName ?? undefined,
    lastName: record.lastName ?? undefined,
    email: record.email ?? undefined,
    phone: record.phone ?? undefined,
    address: record.address ?? undefined,
    city: record.city ?? undefined,
    state: record.state ?? undefined,
    zipCode: record.zipCode ?? undefined,
    country: record.country ?? undefined,
    linkedIn: record.linkedIn ?? undefined,
    github: record.github ?? undefined,
    portfolio: record.portfolio ?? undefined,
    summary: record.summary ?? undefined,
    skills: parseJsonArray<string>(record.skills),
    education: parseJsonArray(record.education),
    workHistory: parseJsonArray(record.workHistory),
    salaryMin: record.salaryMin ?? undefined,
    salaryMax: record.salaryMax ?? undefined,
    workAuth: record.workAuth ?? undefined,
    startDate: record.startDate ?? undefined,
  };
}

export async function POST(request: NextRequest) {
  const userId = getDefaultUserId();

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const saveProfile = formData.get("saveProfile") === "true";
    const overwrite = formData.get("overwrite") === "true";

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No file uploaded. Use field name 'file'." },
        { status: 400 }
      );
    }

    const { resume, rawText } = await saveUploadedResume(userId, file, {
      setAsDefault: true,
    });

    const warnings: string[] = [];
    let extractedFields: string[] = [];
    let merged: Partial<ProfileData> = {};

    if (rawText.length >= 20) {
      const extracted = extractProfileFromResumeText(rawText);
      extractedFields = extracted.extractedFields;
      warnings.push(...extracted.warnings);

      const existingProfile = await prisma.profile.findUnique({
        where: { userId },
      });

      merged = mergeProfileData(
        existingProfile ? profileFromDb(existingProfile) : {},
        extracted.profile,
        overwrite
      );
    } else {
      warnings.push(
        "Could not extract much text from this file — it is saved for applications, but profile auto-fill may be limited."
      );
    }

    let savedProfile = null;

    if (saveProfile && rawText.length >= 20) {
      savedProfile = await prisma.profile.upsert({
        where: { userId },
        create: {
          userId,
          firstName: merged.firstName,
          lastName: merged.lastName,
          email: merged.email,
          phone: merged.phone,
          address: merged.address,
          city: merged.city,
          state: merged.state,
          zipCode: merged.zipCode,
          country: merged.country,
          linkedIn: merged.linkedIn,
          github: merged.github,
          portfolio: merged.portfolio,
          summary: merged.summary,
          skills: stringifyJson(merged.skills ?? []),
          education: stringifyJson(merged.education ?? []),
          workHistory: stringifyJson(merged.workHistory ?? []),
          salaryMin: merged.salaryMin,
          salaryMax: merged.salaryMax,
          workAuth: merged.workAuth,
          startDate: merged.startDate,
        },
        update: {
          firstName: merged.firstName,
          lastName: merged.lastName,
          email: merged.email,
          phone: merged.phone,
          address: merged.address,
          city: merged.city,
          state: merged.state,
          zipCode: merged.zipCode,
          country: merged.country,
          linkedIn: merged.linkedIn,
          github: merged.github,
          portfolio: merged.portfolio,
          summary: merged.summary,
          skills: stringifyJson(merged.skills ?? []),
          education: stringifyJson(merged.education ?? []),
          workHistory: stringifyJson(merged.workHistory ?? []),
          salaryMin: merged.salaryMin,
          salaryMax: merged.salaryMax,
          workAuth: merged.workAuth,
          startDate: merged.startDate,
        },
      });
    }

    return NextResponse.json({
      success: true,
      profile: merged,
      extractedFields,
      warnings,
      resumeId: resume.id,
      resumeName: resume.name,
      isDefault: true,
      textPreview: rawText.slice(0, 500),
      saved: !!savedProfile,
      message: saveProfile && savedProfile
        ? `Resume saved for applications and profile updated (${extractedFields.length} fields detected)`
        : `Resume saved for applications${extractedFields.length > 0 ? ` — ${extractedFields.length} profile fields detected` : ""}`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Resume import failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
