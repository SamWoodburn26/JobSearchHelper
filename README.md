# Job Automator — AI Command Center

An AI-powered job application automation platform where four specialized agents work together as a team to help you apply to jobs faster — while always requiring your approval before submission.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Dashboard (Next.js)                      │
├──────────┬──────────┬──────────────┬──────────────┬──────────┤
│ Agent 1  │ Agent 2  │  Agent 2.5   │   Agent 3    │ Agent 4  │
│ Job      │ Cover    │ Portal       │ Application  │ Approval │
│ Search   │ Letter   │ Account      │ Filling      │          │
├──────────┴──────────┴──────────────┴──────────────┴──────────┤
│              API Routes + Orchestrator                       │
├─────────────────────────────────────────────────────────────┤
│         Prisma ORM → SQLite (MVP) / PostgreSQL (prod)       │
└─────────────────────────────────────────────────────────────┘
```

## Portal automation (Agents 2.5 + 3)

Most company career sites require a login before you can apply. The pipeline handles this in two steps:

1. **Portal Account Agent** — Opens **real Google Chrome** (not headless Playwright Chromium) with a persistent user profile stored in `uploads/browser-profiles/`. It creates an account or signs in using your profile email and `PORTAL_ACCOUNT_PASSWORD`, then saves cookies for that portal domain.

2. **Application Filling Agent** — Reuses the same Chrome profile (already logged in), navigates to the application form, and fills fields from your profile and saved answers.

**Anti-bot / security:** Sites block automation browsers that expose `navigator.webdriver`. This app uses:
- Installed Chrome via `channel: "chrome"`
- Persistent profile (looks like a normal returning user)
- `--disable-blink-features=AutomationControlled` and init scripts that hide automation flags

**Human steps still required for:**
- CAPTCHA (job pauses at **Portal Verification** — complete in Chrome, click Continue)
- Email verification links
- SSO / LinkedIn-only apply flows

Add to `.env`:
```bash
PORTAL_ACCOUNT_PASSWORD=your_unique_secure_password
```

## Pipeline Stages

1. **New Matches** — Jobs found by the search agent
2. **Cover Letter Ready** — Personalized cover letter generated
3. **Application In Progress** — Portal account + form filling
4. **Portal Verification** — CAPTCHA or email verify needed (human step)
5. **Needs My Answer** — Agent paused for your input
6. **Ready for Approval** — Everything prepared, awaiting your review
7. **Submitted** — Approved and marked as submitted
8. **Skipped** — You chose to skip this job

## Quick Start

```bash
# Install dependencies (also downloads Playwright Chromium via postinstall)
npm install

# If browser automation fails with "Executable doesn't exist", run:
npm run playwright:install

# Set up environment
cp .env.example .env

# Create database and seed demo data
npm run db:push
npm run db:seed

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you'll land on the dashboard.

### First Steps

1. **Profile** — Review/edit your demo profile (pre-seeded)
2. **Settings** — Configure job search criteria
3. **Dashboard** — Click **"Run Full Pipeline"** to search mock jobs, generate cover letters, and fill applications
4. **Job Detail** — Answer any pending questions, then approve or skip

## Project Structure

```
src/
├── app/api/          # REST API routes
├── app/dashboard/    # Main pipeline view
├── app/profile/      # Profile editor
├── app/jobs/[id]/    # Job detail + approval
├── app/completed/    # Submitted applications
├── app/settings/     # Search criteria
├── components/       # UI components
└── lib/agents/       # The 4 agent implementations
```

## The Four Agents

| Agent | File | MVP | Future |
|-------|------|-----|--------|
| Job Search | `job-search-agent.ts` | Mock listings | LinkedIn, Indeed APIs |
| Cover Letter | `cover-letter-agent.ts` | Template generator | OpenAI / Claude |
| Portal Account | `portal-account-agent.ts` | Chrome + sign-up flow | Per-ATS adapters |
| Application Filling | `application-filling-agent.ts` | Playwright forms | Real submission |
| Approval | `approval-agent.ts` | DB mark submitted | Real form submission |

## Job Sources (Real APIs)

The app uses a **source adapter pattern** (`src/lib/job-sources/`) so new job boards can be plugged in without rewriting the search agent.

| Source | Covers | API Key | Status |
|--------|--------|---------|--------|
| **JSearch** | LinkedIn, Indeed, Glassdoor, ZipRecruiter, Monster | `JSEARCH_API_KEY` or `RAPIDAPI_KEY` | Ready |
| **Adzuna** | Adzuna listings + salary data | `ADZUNA_APP_ID` + `ADZUNA_APP_KEY` | Ready |
| **Handshake** | Student/new-grad jobs | Partnership required | Stub only |
| **Mock** | Demo data | None | Fallback when no keys set |

> **Note:** LinkedIn, Indeed, Glassdoor, and ZipRecruiter do not offer free public search APIs. JSearch aggregates listings from Google for Jobs (which indexes all major boards). Direct integrations require publisher partnerships.

### Connect real jobs

1. Get a free JSearch key at [openwebninja.com/api/jsearch](https://www.openwebninja.com/api/jsearch)
2. Add to `.env`: `JSEARCH_API_KEY=your_key`
3. Restart the dev server
4. Check **Settings → Job Sources** to confirm "Active"
5. Run **Search Jobs** on the dashboard

Optionally add Adzuna (free at [developer.adzuna.com](https://developer.adzuna.com/)) for supplementary listings.
