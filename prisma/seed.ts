import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const userId = process.env.DEFAULT_USER_ID ?? "local-user-1";

  const user = await prisma.user.upsert({
    where: { id: userId },
    update: {},
    create: {
      id: userId,
      email: "you@example.com",
      name: "Demo User",
    },
  });

  await prisma.profile.upsert({
    where: { userId: user.id },
    update: {},
    create: {
      userId: user.id,
      firstName: "Alex",
      lastName: "Johnson",
      email: "alex.johnson@email.com",
      phone: "(555) 123-4567",
      city: "San Francisco",
      state: "CA",
      country: "US",
      linkedIn: "https://linkedin.com/in/alexjohnson",
      github: "https://github.com/alexjohnson",
      portfolio: "https://alexjohnson.dev",
      summary:
        "Full stack software engineer with 5+ years building scalable web applications using React, TypeScript, and Node.js.",
      skills: JSON.stringify([
        "TypeScript",
        "React",
        "Node.js",
        "Next.js",
        "PostgreSQL",
        "AWS",
        "Tailwind CSS",
        "Python",
      ]),
      education: JSON.stringify([
        {
          school: "University of California",
          degree: "B.S.",
          field: "Computer Science",
          startYear: "2015",
          endYear: "2019",
        },
      ]),
      workHistory: JSON.stringify([
        {
          company: "TechCorp",
          title: "Senior Software Engineer",
          startDate: "2021-03",
          endDate: "present",
          description:
            "Led development of customer-facing dashboard serving 50k+ users. Built microservices with Node.js and PostgreSQL.",
        },
        {
          company: "StartupXYZ",
          title: "Full Stack Developer",
          startDate: "2019-06",
          endDate: "2021-02",
          description:
            "Built MVP from scratch using React and Express. Implemented CI/CD pipeline and deployed on AWS.",
        },
      ]),
      salaryMin: 120000,
      salaryMax: 160000,
      workAuth: "Yes",
      startDate: "2 weeks notice",
    },
  });

  await prisma.jobPreferences.upsert({
    where: { userId: user.id },
    update: {},
    create: {
      userId: user.id,
      jobTitles: JSON.stringify([
        "Software Engineer",
        "Full Stack Engineer",
        "Frontend Developer",
      ]),
      locations: JSON.stringify(["Remote", "San Francisco", "New York"]),
      remotePreference: "any",
      salaryMin: 100000,
      salaryMax: 180000,
      employmentTypes: JSON.stringify(["full-time", "contract"]),
      experienceLevels: JSON.stringify(["mid", "senior"]),
      skills: JSON.stringify([
        "TypeScript",
        "React",
        "Node.js",
        "Python",
        "PostgreSQL",
      ]),
      industries: JSON.stringify(["Technology", "Artificial Intelligence"]),
      includeCompanies: JSON.stringify([]),
      excludeCompanies: JSON.stringify([]),
    },
  });

  await prisma.resume.upsert({
    where: { id: "default-resume" },
    update: {},
    create: {
      id: "default-resume",
      userId: user.id,
      name: "Default Resume",
      content: `Alex Johnson
Full Stack Software Engineer

EXPERIENCE
Senior Software Engineer | TechCorp | 2021 – Present
- Led development of customer dashboard serving 50k+ users
- Built microservices with Node.js, TypeScript, and PostgreSQL
- Mentored 3 junior engineers

Full Stack Developer | StartupXYZ | 2019 – 2021
- Built MVP from scratch using React and Express
- Implemented CI/CD and deployed on AWS

EDUCATION
B.S. Computer Science | University of California | 2019

SKILLS
TypeScript, React, Node.js, Next.js, PostgreSQL, AWS, Python, Tailwind CSS`,
      isDefault: true,
    },
  });

  console.log("Seed completed for user:", user.id);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
