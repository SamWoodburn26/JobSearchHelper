import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { stringifyJson } from "@/lib/utils";

export async function GET() {
  const userId = getDefaultUserId();
  const prefs = await prisma.jobPreferences.findUnique({ where: { userId } });
  return NextResponse.json(prefs);
}

export async function PUT(request: NextRequest) {
  const userId = getDefaultUserId();
  const body = await request.json();

  const prefs = await prisma.jobPreferences.upsert({
    where: { userId },
    create: {
      userId,
      jobTitles: stringifyJson(body.jobTitles ?? []),
      locations: stringifyJson(body.locations ?? []),
      remotePreference: body.remotePreference ?? "any",
      salaryMin: body.salaryMin,
      salaryMax: body.salaryMax,
      employmentTypes: stringifyJson(body.employmentTypes ?? []),
      experienceLevels: stringifyJson(body.experienceLevels ?? []),
      skills: stringifyJson(body.skills ?? []),
      industries: stringifyJson(body.industries ?? []),
      includeCompanies: stringifyJson(body.includeCompanies ?? []),
      excludeCompanies: stringifyJson(body.excludeCompanies ?? []),
    },
    update: {
      jobTitles: stringifyJson(body.jobTitles ?? []),
      locations: stringifyJson(body.locations ?? []),
      remotePreference: body.remotePreference ?? "any",
      salaryMin: body.salaryMin,
      salaryMax: body.salaryMax,
      employmentTypes: stringifyJson(body.employmentTypes ?? []),
      experienceLevels: stringifyJson(body.experienceLevels ?? []),
      skills: stringifyJson(body.skills ?? []),
      industries: stringifyJson(body.industries ?? []),
      includeCompanies: stringifyJson(body.includeCompanies ?? []),
      excludeCompanies: stringifyJson(body.excludeCompanies ?? []),
    },
  });

  return NextResponse.json(prefs);
}
