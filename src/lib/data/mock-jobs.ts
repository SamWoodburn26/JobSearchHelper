import type { JobListing } from "@/lib/types";

/**
 * Mock job listings for MVP development.
 * TODO: Replace with real job board API integrations:
 *   - LinkedIn Jobs API / scraping
 *   - Indeed API
 *   - Greenhouse, Lever, Workday career pages
 *   - Adzuna, JSearch, or other job aggregation APIs
 */
export const MOCK_JOB_LISTINGS: JobListing[] = [
  {
    externalId: "mock-001",
    source: "mock",
    title: "Senior Full Stack Engineer",
    company: "TechFlow Inc",
    location: "San Francisco, CA",
    remoteType: "hybrid",
    salaryMin: 140000,
    salaryMax: 180000,
    employmentType: "full-time",
    experienceLevel: "senior",
    industry: "Technology",
    applicationUrl: "https://example.com/apply/techflow-senior-fs",
    requiredSkills: ["TypeScript", "React", "Node.js", "PostgreSQL", "AWS"],
    description: `TechFlow Inc is looking for a Senior Full Stack Engineer to join our growing platform team.

Responsibilities:
- Build and maintain scalable web applications using React and Node.js
- Design RESTful APIs and integrate with PostgreSQL databases
- Collaborate with product and design teams on new features
- Mentor junior engineers and participate in code reviews
- Deploy and monitor services on AWS

Requirements:
- 5+ years of software engineering experience
- Strong proficiency in TypeScript, React, and Node.js
- Experience with PostgreSQL and cloud infrastructure (AWS preferred)
- Excellent communication and teamwork skills
- Bachelor's degree in Computer Science or equivalent experience`,
  },
  {
    externalId: "mock-002",
    source: "mock",
    title: "Frontend Developer",
    company: "DesignHub",
    location: "Remote",
    remoteType: "remote",
    salaryMin: 90000,
    salaryMax: 120000,
    employmentType: "full-time",
    experienceLevel: "mid",
    industry: "Design",
    applicationUrl: "https://example.com/apply/designhub-frontend",
    requiredSkills: ["React", "TypeScript", "CSS", "Tailwind CSS", "Figma"],
    description: `DesignHub is a design-first SaaS company seeking a Frontend Developer passionate about beautiful, accessible UIs.

Responsibilities:
- Develop responsive React components with TypeScript
- Work closely with designers to implement pixel-perfect interfaces
- Optimize frontend performance and accessibility
- Write unit and integration tests

Requirements:
- 3+ years of frontend development experience
- Expert knowledge of React, TypeScript, and modern CSS
- Experience with Tailwind CSS and design systems
- Portfolio demonstrating UI craftsmanship`,
  },
  {
    externalId: "mock-003",
    source: "mock",
    title: "Software Engineer - AI Platform",
    company: "Nexus AI",
    location: "New York, NY",
    remoteType: "hybrid",
    salaryMin: 150000,
    salaryMax: 200000,
    employmentType: "full-time",
    experienceLevel: "senior",
    industry: "Artificial Intelligence",
    applicationUrl: "https://example.com/apply/nexus-ai-platform",
    requiredSkills: ["Python", "TypeScript", "Machine Learning", "LangChain", "Docker"],
    description: `Nexus AI is building the next generation of AI-powered developer tools. Join our platform engineering team.

Responsibilities:
- Build AI agent orchestration systems using LangChain/LangGraph
- Develop APIs for model inference and workflow management
- Create developer-facing SDKs and documentation
- Optimize ML pipeline performance

Requirements:
- 4+ years of software engineering experience
- Experience with Python and TypeScript
- Familiarity with LLM APIs and agent frameworks
- Strong system design skills`,
  },
  {
    externalId: "mock-004",
    source: "mock",
    title: "Junior Web Developer",
    company: "StartupLab",
    location: "Austin, TX",
    remoteType: "on-site",
    salaryMin: 65000,
    salaryMax: 85000,
    employmentType: "full-time",
    experienceLevel: "entry",
    industry: "Technology",
    applicationUrl: "https://example.com/apply/startuplab-junior",
    requiredSkills: ["JavaScript", "HTML", "CSS", "React"],
    description: `StartupLab is an early-stage startup looking for a motivated Junior Web Developer.

Responsibilities:
- Build features for our web application using React
- Fix bugs and improve existing functionality
- Learn from senior team members
- Participate in agile ceremonies

Requirements:
- 0-2 years of professional experience
- Knowledge of JavaScript, HTML, CSS
- Familiarity with React (bootcamp or personal projects OK)
- Eagerness to learn and grow`,
  },
  {
    externalId: "mock-005",
    source: "mock",
    title: "DevOps Engineer",
    company: "CloudScale",
    location: "Seattle, WA",
    remoteType: "remote",
    salaryMin: 130000,
    salaryMax: 165000,
    employmentType: "full-time",
    experienceLevel: "mid",
    industry: "Cloud Infrastructure",
    applicationUrl: "https://example.com/apply/cloudscale-devops",
    requiredSkills: ["AWS", "Docker", "Kubernetes", "Terraform", "CI/CD"],
    description: `CloudScale provides infrastructure solutions for enterprise clients. We need a DevOps Engineer to scale our platform.

Responsibilities:
- Manage AWS infrastructure with Terraform
- Build and maintain CI/CD pipelines
- Monitor system health and incident response
- Implement security best practices

Requirements:
- 3+ years of DevOps/SRE experience
- Strong AWS and Kubernetes knowledge
- Experience with Infrastructure as Code (Terraform)
- Scripting skills in Python or Bash`,
  },
  {
    externalId: "mock-006",
    source: "mock",
    title: "Product Engineer",
    company: "FinTech Solutions",
    location: "Chicago, IL",
    remoteType: "hybrid",
    salaryMin: 110000,
    salaryMax: 145000,
    employmentType: "full-time",
    experienceLevel: "mid",
    industry: "Finance",
    applicationUrl: "https://example.com/apply/fintech-product-eng",
    requiredSkills: ["TypeScript", "React", "Node.js", "SQL", "Product Sense"],
    description: `FinTech Solutions is revolutionizing personal finance. We're hiring a Product Engineer who bridges engineering and product.

Responsibilities:
- Own features end-to-end from spec to deployment
- Work directly with customers to understand pain points
- Build data-driven dashboards and financial tools
- Collaborate with compliance team on regulatory requirements

Requirements:
- 3+ years full stack development
- TypeScript/React/Node.js proficiency
- Strong product intuition and user empathy
- Experience in fintech or regulated industries a plus`,
  },
  {
    externalId: "mock-007",
    source: "mock",
    title: "Contract Full Stack Developer",
    company: "AgencyWorks",
    location: "Remote",
    remoteType: "remote",
    salaryMin: 80000,
    salaryMax: 100000,
    employmentType: "contract",
    experienceLevel: "mid",
    industry: "Agency",
    applicationUrl: "https://example.com/apply/agencyworks-contract",
    requiredSkills: ["Next.js", "TypeScript", "PostgreSQL", "Tailwind CSS"],
    description: `AgencyWorks needs a contract Full Stack Developer for a 6-month client project.

Responsibilities:
- Build a client dashboard using Next.js
- Integrate with third-party APIs
- Deliver weekly progress updates
- Hand off documentation at project end

Requirements:
- 3+ years experience with Next.js and TypeScript
- Available for 6-month contract
- Strong communication for client-facing work
- Portfolio of shipped projects`,
  },
  {
    externalId: "mock-008",
    source: "mock",
    title: "Backend Engineer",
    company: "DataPipe",
    location: "Denver, CO",
    remoteType: "remote",
    salaryMin: 120000,
    salaryMax: 155000,
    employmentType: "full-time",
    experienceLevel: "senior",
    industry: "Data",
    applicationUrl: "https://example.com/apply/datapipe-backend",
    requiredSkills: ["Python", "PostgreSQL", "Redis", "Kafka", "Microservices"],
    description: `DataPipe processes billions of events daily. We need a Backend Engineer to scale our data pipeline.

Responsibilities:
- Design and build high-throughput data processing services
- Optimize PostgreSQL queries and database schemas
- Implement event-driven architecture with Kafka
- Ensure 99.9% uptime for critical pipelines

Requirements:
- 5+ years backend engineering experience
- Expert-level Python and SQL skills
- Experience with distributed systems and message queues
- Track record of building reliable data infrastructure`,
  },
];
