import { prisma } from "@/lib/db/prisma";
import { createStealthBrowser } from "@/lib/automation/browser-context";
import { getDomainFromUrl, saveStorageState } from "@/lib/automation/browser-session";
import {
  detectCaptcha,
  detectEmailVerification,
  runPortalAccountFlow,
  type PortalAccountStatus,
} from "@/lib/automation/portal-auth";
import type { AgentResult } from "@/lib/types";
import type { Page } from "playwright";

const APPLY_PATTERNS = [
  /apply now/i,
  /apply for this job/i,
  /apply to this job/i,
  /apply for job/i,
  /start application/i,
  /^apply$/i,
];

async function safeWait(page: Page, ms: number): Promise<void> {
  if (page.isClosed()) return;
  await page.waitForTimeout(ms).catch(() => undefined);
}

async function navigateToApplyPage(page: Page, applicationUrl: string): Promise<Page> {
  await page.goto(applicationUrl, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await safeWait(page, 2000);

  const context = page.context();

  for (const pattern of APPLY_PATTERNS) {
    const link = page.getByRole("link", { name: pattern }).first();
    if (await link.isVisible().catch(() => false)) {
      try {
        const [newPage] = await Promise.all([
          context.waitForEvent("page", { timeout: 8000 }),
          link.click({ timeout: 5000 }),
        ]);
        await newPage.waitForLoadState("domcontentloaded").catch(() => undefined);
        await safeWait(newPage, 2000);
        return newPage;
      } catch {
        await safeWait(page, 2000);
        return page;
      }
    }

    const button = page.getByRole("button", { name: pattern }).first();
    if (await button.isVisible().catch(() => false)) {
      try {
        const [newPage] = await Promise.all([
          context.waitForEvent("page", { timeout: 8000 }),
          button.click({ timeout: 5000 }),
        ]);
        await newPage.waitForLoadState("domcontentloaded").catch(() => undefined);
        await safeWait(newPage, 2000);
        return newPage;
      } catch {
        await safeWait(page, 2000);
        return page;
      }
    }
  }

  return page;
}

function mapAuthToJobStatus(
  authStatus: PortalAccountStatus
): "needs_portal_verification" | "application_in_progress" {
  if (
    authStatus === "captcha_required" ||
    authStatus === "pending_verification" ||
    authStatus === "manual_required"
  ) {
    return "needs_portal_verification";
  }
  return "application_in_progress";
}

/**
 * AGENT 2.5: Portal Account Agent
 *
 * Opens the company's careers portal in real Chrome (persistent profile),
 * creates an account or signs in, and saves the session for the filling agent.
 *
 * Pauses for human help when CAPTCHA or email verification is required.
 */
export async function runPortalAccountAgent(
  jobId: string,
  userId: string,
  options?: { keepBrowserOpen?: boolean; headless?: boolean }
): Promise<AgentResult> {
  try {
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId },
    });

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    if (!job.applicationUrl) {
      await prisma.job.update({
        where: { id: jobId },
        data: {
          portalDomain: null,
          portalAccountStatus: "not_needed",
        },
      });
      return {
        success: true,
        message: "No application URL — portal account not required",
        jobId,
        data: { skipped: true },
      };
    }

    const domain = getDomainFromUrl(job.applicationUrl);
    const profile = await prisma.profile.findUnique({ where: { userId } });

    const existingAccount = await prisma.portalAccount.findUnique({
      where: { userId_domain: { userId, domain } },
    });

    if (existingAccount?.status === "active") {
      await prisma.job.update({
        where: { id: jobId },
        data: {
          portalDomain: domain,
          portalAccountStatus: "active",
        },
      });
      return {
        success: true,
        message: `Portal account already active for ${domain}`,
        jobId,
        data: { domain, reused: true },
      };
    }

    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: "application_in_progress",
        portalDomain: domain,
        portalAccountStatus: "creating",
      },
    });

    const keepOpen = options?.keepBrowserOpen ?? false;
    const browser = await createStealthBrowser({
      userId,
      headless: options?.headless ?? false,
      useChrome: true,
    });

    let page = browser.page;

    try {
      page = await navigateToApplyPage(page, job.applicationUrl);
      const authResult = await runPortalAccountFlow(page, profile);

      if (authResult.captchaRequired || authResult.emailVerificationRequired) {
        if (keepOpen) browser.retain();

        await savePortalAccountRecord(userId, domain, profile?.email ?? "", authResult.status);
        await prisma.job.update({
          where: { id: jobId },
          data: {
            status: "needs_portal_verification",
            portalAccountStatus: authResult.status,
          },
        });

        await prisma.agentLog.create({
          data: {
            userId,
            agentName: "portal_account",
            action: authResult.captchaRequired ? "captcha_required" : "email_verification",
            jobId,
            details: JSON.stringify({ domain, message: authResult.message }),
            status: "pending",
          },
        });

        return {
          success: false,
          message: authResult.message ?? "Portal verification required",
          jobId,
          data: {
            needsUserAction: true,
            domain,
            captchaRequired: authResult.captchaRequired,
            emailVerificationRequired: authResult.emailVerificationRequired,
          },
        };
      }

      await saveStorageState(userId, job.applicationUrl, browser.context);

      const accountStatus: PortalAccountStatus = authResult.authenticated
        ? "active"
        : authResult.status;

      await savePortalAccountRecord(userId, domain, profile?.email ?? "", accountStatus);

      await prisma.job.update({
        where: { id: jobId },
        data: {
          portalDomain: domain,
          portalAccountStatus: accountStatus,
          status: authResult.authenticated
            ? "application_in_progress"
            : mapAuthToJobStatus(accountStatus),
        },
      });

      await prisma.agentLog.create({
        data: {
          userId,
          agentName: "portal_account",
          action: authResult.createdAccount ? "account_created" : "account_login",
          jobId,
          details: JSON.stringify({
            domain,
            authenticated: authResult.authenticated,
            message: authResult.message,
          }),
          status: authResult.authenticated ? "success" : "partial",
        },
      });

      if (keepOpen && !authResult.authenticated) browser.retain();

      return {
        success: authResult.authenticated,
        message:
          authResult.message ??
          (authResult.authenticated
            ? `Portal account ready on ${domain}`
            : `Could not complete portal sign-up on ${domain}`),
        jobId,
        data: { domain, authenticated: authResult.authenticated },
      };
    } finally {
      if (!keepOpen) await browser.release();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await prisma.job.update({
      where: { id: jobId },
      data: { portalAccountStatus: "failed" },
    }).catch(() => undefined);

    return { success: false, message, jobId };
  }
}

async function savePortalAccountRecord(
  userId: string,
  domain: string,
  email: string,
  status: PortalAccountStatus | "creating" | "not_needed"
): Promise<void> {
  if (status === "creating" || status === "not_needed") return;

  await prisma.portalAccount.upsert({
    where: { userId_domain: { userId, domain } },
    create: { userId, domain, email, status },
    update: { email, status, updatedAt: new Date() },
  });
}

/**
 * After user completes CAPTCHA or email verification in the open browser,
 * re-check portal state and continue the pipeline.
 */
export async function continuePortalVerification(
  jobId: string,
  userId: string
): Promise<AgentResult> {
  const job = await prisma.job.findFirst({ where: { id: jobId, userId } });
  if (!job?.applicationUrl) {
    return { success: false, message: "Job not found", jobId };
  }

  const domain = getDomainFromUrl(job.applicationUrl);
  const browser = await createStealthBrowser({ userId, headless: false });

  try {
    let page = await navigateToApplyPage(browser.page, job.applicationUrl);

    const captcha = await detectCaptcha(page);
    const emailVerify = await detectEmailVerification(page);

    if (captcha) {
      browser.retain();
      return {
        success: false,
        message: "CAPTCHA still present — complete it in the browser window",
        jobId,
        data: { needsUserAction: true },
      };
    }

    if (emailVerify) {
      browser.retain();
      return {
        success: false,
        message: "Email not verified yet — check your inbox, then try again",
        jobId,
        data: { needsUserAction: true },
      };
    }

    await saveStorageState(userId, job.applicationUrl, browser.context);
    await savePortalAccountRecord(
      userId,
      domain,
      (await prisma.profile.findUnique({ where: { userId } }))?.email ?? "",
      "active"
    );

    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: "application_in_progress",
        portalAccountStatus: "active",
      },
    });

    return {
      success: true,
      message: "Portal verified — ready to fill application",
      jobId,
    };
  } finally {
    await browser.release();
  }
}

/**
 * Opens real Chrome with the portal so the user can manually create an account.
 */
export async function openPortalForManualSetup(
  jobId: string,
  userId: string
): Promise<AgentResult> {
  const job = await prisma.job.findFirst({ where: { id: jobId, userId } });
  if (!job?.applicationUrl) {
    return { success: false, message: "No application URL", jobId };
  }

  const browser = await createStealthBrowser({ userId, headless: false });
  const page = await navigateToApplyPage(browser.page, job.applicationUrl);
  browser.retain();

  return {
    success: true,
    message:
      "Chrome opened on the company portal. Create your account, then click Continue Portal Setup.",
    jobId,
    data: { pageUrl: page.url() },
  };
}
