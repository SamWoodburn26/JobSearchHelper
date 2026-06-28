import type { Page } from "playwright";
import type { Profile } from "@prisma/client";

export type PortalAccountStatus =
  | "active"
  | "pending_verification"
  | "captcha_required"
  | "manual_required"
  | "failed";

export interface PortalAuthResult {
  attempted: boolean;
  authenticated: boolean;
  createdAccount: boolean;
  captchaRequired: boolean;
  emailVerificationRequired: boolean;
  status: PortalAccountStatus;
  message?: string;
}

export function getPortalPassword(): string | undefined {
  return process.env.PORTAL_ACCOUNT_PASSWORD?.trim() || undefined;
}

async function safeWait(page: Page, ms: number): Promise<void> {
  if (page.isClosed()) return;
  await page.waitForTimeout(ms).catch(() => undefined);
}

export async function detectCaptcha(page: Page): Promise<boolean> {
  if (page.isClosed()) return false;

  const captchaSelectors = [
    'iframe[src*="recaptcha"]',
    'iframe[src*="hcaptcha"]',
    'iframe[title*="captcha" i]',
    ".g-recaptcha",
    ".h-captcha",
    "#captcha",
    '[data-sitekey]',
    '[class*="captcha" i]',
  ];

  for (const selector of captchaSelectors) {
    const count = await page.locator(selector).count().catch(() => 0);
    if (count > 0) return true;
  }

  const bodyText = await page.locator("body").innerText().catch(() => "");
  return /verify you are human|captcha|security check|robot/i.test(bodyText);
}

export async function detectEmailVerification(page: Page): Promise<boolean> {
  const bodyText = await page.locator("body").innerText().catch(() => "");
  return /check your email|verify your email|confirmation email|activate your account/i.test(
    bodyText
  );
}

/** True when the browser left the job portal for an external OAuth provider. */
export async function isOAuthProviderPage(page: Page): Promise<boolean> {
  const url = page.url();
  if (/linkedin\.com\/jobs/i.test(url)) return false;
  if (/linkedin\.com\/(login|uas|checkpoint|oauth)/i.test(url)) return true;
  return /accounts\.google|login\.microsoftonline|appleid\.apple/i.test(url);
}

/** Sign-up / login pages (first name + password, etc.) are not job application forms. */
export async function isRegistrationOrLoginForm(page: Page): Promise<boolean> {
  if (page.isClosed()) return false;

  const hasPassword =
    (await page.locator('input[type="password"]').count().catch(() => 0)) > 0;
  if (!hasPassword) return false;

  const bodyText = await page.locator("body").innerText().catch(() => "");
  if (
    /sign up|sign in|log in|create account|register|join now|continue with email|already a member/i.test(
      bodyText
    )
  ) {
    return true;
  }

  const emailCount = await page
    .locator('input[type="email"], input[name*="email" i], input[id*="email" i]')
    .count()
    .catch(() => 0);
  return emailCount > 0;
}

/** Login / sign-up walls are not application forms (email+password alone does not count). */
export async function isApplicationForm(page: Page): Promise<boolean> {
  if (page.isClosed()) return false;
  if (await isOAuthProviderPage(page)) return false;

  const url = page.url();
  if (/linkedin\.com\/jobs/i.test(url)) {
    const easyApplyModal = await page
      .locator(
        '[data-test-modal-id="easy-apply-modal"], .jobs-easy-apply-modal'
      )
      .first()
      .isVisible()
      .catch(() => false);
    if (easyApplyModal) return true;
  }

  if (/jobleads\.com\/register/i.test(url)) return false;

  const fileInputs = await page.locator('input[type="file"]').count().catch(() => 0);
  const textareas = await page.locator("textarea").count().catch(() => 0);

  // Registration pages often have first/last/phone — only count as application with resume/cover letter fields
  if (await isRegistrationOrLoginForm(page)) {
    if (fileInputs === 0 && textareas === 0) return false;
  }

  const bodyText = await page.locator("body").innerText().catch(() => "");
  if (/sign up to view job|continue with google|continue with email/i.test(bodyText)) {
    if (fileInputs === 0 && textareas === 0) return false;
  }

  if (fileInputs > 0 || textareas > 0) return true;

  const applicationFieldCount = await page
    .locator(
      [
        'input[name*="phone" i]',
        'input[name*="resume" i]',
        'input[name*="address" i]',
        'input[autocomplete="tel"]',
        'select[name*="country" i]',
      ].join(", ")
    )
    .count()
    .catch(() => 0);
  if (applicationFieldCount >= 1 && fileInputs + textareas > 0) return true;

  const passwordCount = await page
    .locator('input[type="password"]')
    .count()
    .catch(() => 0);
  const textInputCount = await page
    .locator('input[type="text"], input[type="tel"], input[type="url"], input:not([type])')
    .count()
    .catch(() => 0);

  // Several free-text fields and no password → likely an application, not login
  if (textInputCount >= 3 && passwordCount === 0) return true;

  return false;
}

async function fillIfEmpty(
  page: Page,
  selectors: string[],
  value: string
): Promise<boolean> {
  if (!value.trim()) return false;

  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if ((await locator.count()) === 0) continue;
    if (!(await locator.isVisible().catch(() => false))) continue;

    const current = await locator.inputValue().catch(() => "");
    if (current.trim()) return true;

    await locator.fill(value);
    return true;
  }
  return false;
}

async function fillByLabelIfEmpty(
  page: Page,
  labelPattern: RegExp,
  value: string
): Promise<boolean> {
  if (!value.trim()) return false;

  const locator = page.getByLabel(labelPattern).first();
  if ((await locator.count()) === 0) return false;
  if (!(await locator.isVisible().catch(() => false))) return false;

  const tag = await locator.evaluate((el) => el.tagName.toLowerCase()).catch(() => "");
  if (tag === "select") {
    const selected = await locator.inputValue().catch(() => "");
    if (selected.trim()) return true;
    await locator
      .selectOption({ label: value })
      .catch(() => locator.selectOption({ value: value }))
      .catch(() => undefined);
    return true;
  }

  const current = await locator.inputValue().catch(() => "");
  if (current.trim()) return true;

  await locator.fill(value);
  return true;
}

async function fillAuthField(
  page: Page,
  options: {
    labelPatterns: RegExp[];
    selectors: string[];
    value: string | undefined;
  }
): Promise<boolean> {
  const { labelPatterns, selectors, value } = options;
  if (!value?.trim()) return false;

  for (const pattern of labelPatterns) {
    if (await fillByLabelIfEmpty(page, pattern, value)) return true;
  }
  return fillIfEmpty(page, selectors, value);
}

async function fillAllPasswordFields(page: Page, password: string): Promise<void> {
  if (!password.trim()) return;

  const fields = page.locator('input[type="password"]');
  const count = await fields.count().catch(() => 0);

  for (let i = 0; i < count; i++) {
    const field = fields.nth(i);
    if (!(await field.isVisible().catch(() => false))) continue;

    const current = await field.inputValue().catch(() => "");
    if (current.trim()) continue;

    await field.fill(password);
  }
}

async function handleAuthCheckboxes(page: Page): Promise<void> {
  const termsPatterns = [/terms/i, /agree/i, /consent/i, /privacy/i, /accept/i];
  const marketingPatterns = [/newsletter/i, /marketing/i, /promotional/i, /sms/i];

  const checkboxes = page.locator('input[type="checkbox"]');
  const count = await checkboxes.count().catch(() => 0);

  for (let i = 0; i < count; i++) {
    const box = checkboxes.nth(i);
    if (!(await box.isVisible().catch(() => false))) continue;
    if (await box.isChecked().catch(() => false)) continue;

    const contextText = await box
      .evaluate((el) => {
        const label = el.id
          ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
          : el.closest("label");
        const parent = el.closest("div, li, p, span");
        return `${label?.textContent ?? ""} ${parent?.textContent ?? ""} ${el.getAttribute("name") ?? ""}`;
      })
      .catch(() => "");

    if (marketingPatterns.some((p) => p.test(contextText))) continue;

    if (termsPatterns.some((p) => p.test(contextText))) {
      await box.check({ force: true }).catch(() => undefined);
    }
  }
}

/**
 * Fills common sign-up / login fields from the user profile.
 * Handles first/last name, contact info, location, links, and password confirmation.
 */
async function fillRegistrationFields(
  page: Page,
  profile: Profile,
  email: string,
  password: string
): Promise<void> {
  const fullName =
    profile.firstName && profile.lastName
      ? `${profile.firstName} ${profile.lastName}`
      : profile.firstName ?? profile.lastName ?? "";

  const authFields: Array<{
    labelPatterns: RegExp[];
    selectors: string[];
    value: string | undefined;
  }> = [
    {
      labelPatterns: [/first\s*name/i, /given\s*name/i],
      selectors: [
        'input[name*="first" i]',
        'input[id*="first" i]',
        'input[placeholder*="first" i]',
        'input[autocomplete="given-name"]',
      ],
      value: profile.firstName ?? undefined,
    },
    {
      labelPatterns: [/last\s*name/i, /family\s*name/i, /surname/i],
      selectors: [
        'input[name*="last" i]',
        'input[id*="last" i]',
        'input[placeholder*="last" i]',
        'input[autocomplete="family-name"]',
      ],
      value: profile.lastName ?? undefined,
    },
    {
      labelPatterns: [/full\s*name/i, /^name$/i],
      selectors: [
        'input[name*="fullname" i]',
        'input[name="name"]',
        'input[id*="fullname" i]',
        'input[autocomplete="name"]',
      ],
      value: fullName || undefined,
    },
    {
      labelPatterns: [/e-?mail/i],
      selectors: [
        'input[type="email"]',
        'input[name*="email" i]',
        'input[id*="email" i]',
        'input[placeholder*="email" i]',
        'input[autocomplete="email"]',
      ],
      value: email,
    },
    {
      labelPatterns: [/phone/i, /mobile/i, /cell/i],
      selectors: [
        'input[type="tel"]',
        'input[name*="phone" i]',
        'input[id*="phone" i]',
        'input[placeholder*="phone" i]',
        'input[autocomplete="tel"]',
      ],
      value: profile.phone ?? undefined,
    },
    {
      labelPatterns: [/address/i, /street/i],
      selectors: [
        'input[name*="address" i]',
        'input[id*="address" i]',
        'input[autocomplete="street-address"]',
      ],
      value: profile.address ?? undefined,
    },
    {
      labelPatterns: [/\bcity\b/i, /town/i],
      selectors: ['input[name*="city" i]', 'input[id*="city" i]', 'input[autocomplete="address-level2"]'],
      value: profile.city ?? undefined,
    },
    {
      labelPatterns: [/state/i, /province/i, /region/i],
      selectors: [
        'input[name*="state" i]',
        'input[id*="state" i]',
        'input[autocomplete="address-level1"]',
      ],
      value: profile.state ?? undefined,
    },
    {
      labelPatterns: [/zip/i, /postal/i],
      selectors: [
        'input[name*="zip" i]',
        'input[name*="postal" i]',
        'input[autocomplete="postal-code"]',
      ],
      value: profile.zipCode ?? undefined,
    },
    {
      labelPatterns: [/country/i],
      selectors: ['select[name*="country" i]', 'select[id*="country" i]', 'input[name*="country" i]'],
      value: profile.country ?? undefined,
    },
    {
      labelPatterns: [/linkedin/i],
      selectors: ['input[name*="linkedin" i]', 'input[id*="linkedin" i]'],
      value: profile.linkedIn ?? undefined,
    },
    {
      labelPatterns: [/github/i],
      selectors: ['input[name*="github" i]', 'input[id*="github" i]'],
      value: profile.github ?? undefined,
    },
    {
      labelPatterns: [/portfolio/i, /website/i, /personal\s*site/i],
      selectors: [
        'input[name*="portfolio" i]',
        'input[name*="website" i]',
        'input[type="url"]',
      ],
      value: profile.portfolio ?? undefined,
    },
  ];

  for (const field of authFields) {
    await fillAuthField(page, field);
  }

  await fillAllPasswordFields(page, password);
  await handleAuthCheckboxes(page);
}

async function clickFirstMatching(
  page: Page,
  patterns: RegExp[],
  options?: { excludeSocial?: boolean }
): Promise<boolean> {
  for (const pattern of patterns) {
    const link = page.getByRole("link", { name: pattern }).first();
    if (await link.isVisible().catch(() => false)) {
      if (options?.excludeSocial && (await isSocialOAuthElement(link))) continue;
      await link.click({ timeout: 5000 }).catch(() => undefined);
      await safeWait(page, 1500);
      return true;
    }

    const button = page.getByRole("button", { name: pattern }).first();
    if (await button.isVisible().catch(() => false)) {
      if (options?.excludeSocial && (await isSocialOAuthElement(button))) continue;
      await button.click({ timeout: 5000 }).catch(() => undefined);
      await safeWait(page, 1500);
      return true;
    }
  }
  return false;
}

async function isSocialOAuthElement(
  locator: ReturnType<Page["locator"]>
): Promise<boolean> {
  const text = (await locator.innerText().catch(() => "")).toLowerCase();
  const href = (await locator.getAttribute("href").catch(() => "")) ?? "";
  return (
    /linkedin|google|facebook|apple|microsoft|sso/i.test(text) ||
    /linkedin|google|facebook|apple|oauth/i.test(href)
  );
}

async function hasPasswordField(page: Page): Promise<boolean> {
  return (
    (await page.locator('input[type="password"]').count().catch(() => 0)) > 0
  );
}

/** Prefer email/password over LinkedIn or Google OAuth on aggregator sites. */
async function preferEmailLoginPath(page: Page): Promise<boolean> {
  const emailPatterns = [
    /continue with email/i,
    /apply with email/i,
    /sign in with email/i,
    /log in with email/i,
    /use email instead/i,
    /email and password/i,
  ];

  for (const pattern of emailPatterns) {
    const button = page.getByRole("button", { name: pattern }).first();
    if (await button.isVisible().catch(() => false)) {
      await button.click({ timeout: 5000 }).catch(() => undefined);
      await safeWait(page, 2000);
      return true;
    }

    const link = page.getByRole("link", { name: pattern }).first();
    if (await link.isVisible().catch(() => false)) {
      await link.click({ timeout: 5000 }).catch(() => undefined);
      await safeWait(page, 2000);
      return true;
    }
  }

  return false;
}

function buildAuthResult(
  partial: Partial<PortalAuthResult> & Pick<PortalAuthResult, "attempted">
): PortalAuthResult {
  return {
    authenticated: false,
    createdAccount: false,
    captchaRequired: false,
    emailVerificationRequired: false,
    status: "manual_required",
    ...partial,
  };
}

/**
 * Agent 2.5 — Portal account creation / login.
 *
 * Uses email + PORTAL_ACCOUNT_PASSWORD (never LinkedIn/Google OAuth).
 * Detects CAPTCHA and email verification so the pipeline can pause for human help.
 */
export async function runPortalAccountFlow(
  page: Page,
  profile: Profile | null
): Promise<PortalAuthResult> {
  const password = getPortalPassword();
  const email = profile?.email?.trim();

  if (!email || !password) {
    return buildAuthResult({
      attempted: false,
      status: "manual_required",
      message: !password
        ? "Set PORTAL_ACCOUNT_PASSWORD in .env to enable automatic portal account creation"
        : "Add your email to Profile before applying",
    });
  }

  if (!profile) {
    return buildAuthResult({
      attempted: false,
      status: "manual_required",
      message: "Profile required for portal account creation",
    });
  }

  if (await isOAuthProviderPage(page)) {
    return buildAuthResult({
      attempted: true,
      status: "manual_required",
      message:
        "Landed on LinkedIn/Google sign-in — use email login on the job site instead. Going back.",
    });
  }

  if (await detectCaptcha(page)) {
    return buildAuthResult({
      attempted: true,
      captchaRequired: true,
      status: "captcha_required",
      message: "CAPTCHA detected — complete it in the browser window, then click Continue",
    });
  }

  if (await isApplicationForm(page)) {
    return buildAuthResult({
      attempted: false,
      authenticated: true,
      status: "active",
      message: "Already on application form (logged in)",
    });
  }

  // Step 1: choose email login on aggregator walls (JobLeads, etc.)
  await preferEmailLoginPath(page);

  if (await isOAuthProviderPage(page)) {
    await page.goBack({ waitUntil: "domcontentloaded" }).catch(() => undefined);
    await safeWait(page, 1500);
    await preferEmailLoginPath(page);
  }

  // Step 2: open sign-in / register (never social OAuth)
  await clickFirstMatching(
    page,
    [
      /continue with email/i,
      /apply with email/i,
      /create account/i,
      /sign up/i,
      /register/i,
      /new user/i,
      /join now/i,
    ],
    { excludeSocial: true }
  );

  if (!(await hasPasswordField(page))) {
    await clickFirstMatching(page, [/sign in/i, /log in/i], {
      excludeSocial: true,
    });
  }

  // Email-first flows (Workday, etc.)
  if (!(await hasPasswordField(page))) {
    const emailFilled = await fillIfEmpty(
      page,
      [
        'input[type="email"]',
        'input[name*="email" i]',
        'input[id*="email" i]',
        'input[autocomplete="email"]',
      ],
      email
    );

    if (emailFilled) {
      await clickFirstMatching(
        page,
        [/continue/i, /next/i, /sign in/i, /log in/i],
        { excludeSocial: true }
      );
      await safeWait(page, 2000);
    }
  }

  if (await detectCaptcha(page)) {
    return buildAuthResult({
      attempted: true,
      captchaRequired: true,
      status: "captcha_required",
      message: "CAPTCHA detected — complete it in the browser window, then click Continue",
    });
  }

  if (await isOAuthProviderPage(page)) {
    return buildAuthResult({
      attempted: true,
      status: "manual_required",
      message: "Redirected to social login — complete email sign-in manually in Chrome",
    });
  }

  // Step 3: fill profile fields (name, email, phone, etc.) + password
  await fillRegistrationFields(page, profile, email, password);

  const onAuthPage =
    (await isRegistrationOrLoginForm(page)) ||
    (await hasPasswordField(page)) ||
    (await isApplicationForm(page));

  if (!onAuthPage) {
    return buildAuthResult({
      attempted: true,
      status: "manual_required",
      message: "Could not find email/password sign-in on this portal",
    });
  }

  let submitted = await clickFirstMatching(
    page,
    [/create account/i, /sign up/i, /register/i, /create profile/i],
    { excludeSocial: true }
  );

  if (!submitted) {
    submitted = await clickFirstMatching(
      page,
      [/sign in/i, /log in/i, /submit/i, /continue/i],
      { excludeSocial: true }
    );
  }

  if (submitted) {
    await safeWait(page, 3000);
  }

  if (await detectCaptcha(page)) {
    return buildAuthResult({
      attempted: true,
      captchaRequired: true,
      status: "captcha_required",
      message: "CAPTCHA detected after submit — complete it in the browser, then click Continue",
    });
  }

  if (await detectEmailVerification(page)) {
    return buildAuthResult({
      attempted: true,
      createdAccount: true,
      emailVerificationRequired: true,
      status: "pending_verification",
      message: "Check your email to verify the account, then click Continue",
    });
  }

  const onForm = await isApplicationForm(page);
  const authenticated = onForm || !(await hasPasswordField(page));

  return buildAuthResult({
    attempted: true,
    authenticated,
    createdAccount: submitted,
    status: authenticated ? "active" : "manual_required",
    message: authenticated
      ? "Signed in with email — application form accessible"
      : "Sign-in incomplete — finish email login in Chrome, then click Apply",
  });
}

/** @deprecated Use runPortalAccountFlow */
export async function attemptPortalAuth(
  page: Page,
  profile: Profile | null
): Promise<PortalAuthResult> {
  return runPortalAccountFlow(page, profile);
}

export function getPortalPasswordHint(): string {
  return getPortalPassword()
    ? "Portal password configured"
    : "Add PORTAL_ACCOUNT_PASSWORD to .env for automatic account creation on job portals";
}
