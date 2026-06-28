import type { MockFormField } from "@/lib/types";

/**
 * Mock application form fields simulating what Playwright would encounter.
 * TODO: Replace with Playwright browser automation that detects real form fields
 * from job application pages (Greenhouse, Lever, Workday, etc.)
 */
export function getMockApplicationForm(jobCompany: string): MockFormField[] {
  return [
    { name: "first_name", label: "First Name", type: "text", required: true },
    { name: "last_name", label: "Last Name", type: "text", required: true },
    { name: "email", label: "Email", type: "text", required: true },
    { name: "phone", label: "Phone Number", type: "text", required: true },
    { name: "address", label: "Address", type: "text", required: false },
    { name: "city", label: "City", type: "text", required: false },
    { name: "linkedin", label: "LinkedIn URL", type: "text", required: false },
    { name: "github", label: "GitHub URL", type: "text", required: false },
    { name: "portfolio", label: "Portfolio URL", type: "text", required: false },
    { name: "resume", label: "Resume", type: "file", required: true },
    { name: "cover_letter", label: "Cover Letter", type: "textarea", required: true },
    {
      name: "salary_expectation",
      label: "Salary Expectations",
      type: "text",
      required: true,
    },
    {
      name: "work_authorization",
      label: "Are you authorized to work in the US?",
      type: "select",
      required: true,
      sensitive: true,
      options: ["Yes", "No", "Require sponsorship"],
    },
    {
      name: "start_date",
      label: "Earliest Start Date",
      type: "text",
      required: true,
    },
    {
      name: "why_company",
      label: `Why do you want to work at ${jobCompany}?`,
      type: "textarea",
      required: true,
    },
    {
      name: "years_experience",
      label: "How many years of relevant experience do you have?",
      type: "text",
      required: true,
    },
    {
      name: "referral_source",
      label: "How did you hear about this position?",
      type: "select",
      required: false,
      options: ["LinkedIn", "Indeed", "Company Website", "Referral", "Other"],
    },
  ];
}
