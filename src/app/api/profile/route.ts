import { NextRequest, NextResponse } from "next/server";
import { prisma, getDefaultUserId } from "@/lib/db/prisma";
import { stringifyJson } from "@/lib/utils";

export async function GET() {
  const userId = getDefaultUserId();

  const [profile, resumes] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.resume.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
  ]);

  return NextResponse.json({ profile, resumes });
}

export async function PUT(request: NextRequest) {
  const userId = getDefaultUserId();
  const body = await request.json();

  const profile = await prisma.profile.upsert({
    where: { userId },
    create: {
      userId,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      phone: body.phone,
      address: body.address,
      city: body.city,
      state: body.state,
      zipCode: body.zipCode,
      country: body.country,
      linkedIn: body.linkedIn,
      github: body.github,
      portfolio: body.portfolio,
      summary: body.summary,
      skills: stringifyJson(body.skills ?? []),
      education: stringifyJson(body.education ?? []),
      workHistory: stringifyJson(body.workHistory ?? []),
      salaryMin: body.salaryMin,
      salaryMax: body.salaryMax,
      workAuth: body.workAuth,
      startDate: body.startDate,
    },
    update: {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      phone: body.phone,
      address: body.address,
      city: body.city,
      state: body.state,
      zipCode: body.zipCode,
      country: body.country,
      linkedIn: body.linkedIn,
      github: body.github,
      portfolio: body.portfolio,
      summary: body.summary,
      skills: stringifyJson(body.skills ?? []),
      education: stringifyJson(body.education ?? []),
      workHistory: stringifyJson(body.workHistory ?? []),
      salaryMin: body.salaryMin,
      salaryMax: body.salaryMax,
      workAuth: body.workAuth,
      startDate: body.startDate,
    },
  });

  return NextResponse.json(profile);
}
