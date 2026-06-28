import fs from "fs/promises";
import path from "path";
import type { BrowserContext, Frame, Page } from "playwright";
import { normalizeQuestionKey } from "@/lib/utils";
import { serializeResumeFileAnswer } from "./answer-serialization";
import {
  saveStorageState,
} from "./browser-session";
import { attemptPortalAuth, isApplicationForm, isOAuthProviderPage } from "./portal-auth";
import {
  clickLinkedInEasyApplyIfNeeded,
  isLinkedInEasyApplyContext,
  isLinkedInJobUrl,
  runLinkedInMultiStepFill,
} from "./linkedin-easy-apply";
import { createStealthBrowser, getLoginWallGuidance } from "./browser-context";
import {
  buildFieldKey,
  isCoverLetterFieldLabel,
  isResumeFieldLabel,
  isSensitiveFieldLabel,
  mapInputType,
  type RawDomField,
} from "./field-utils";
import { resolveValueFromProfile } from "./profile-mapper";
import type {
  DetectedField,
  FieldFillOutcome,
  PlaywrightFillOptions,
  PlaywrightFillResult,
} from "./types";

const SCREENSHOT_DIR = path.join(process.cwd(), "uploads", "screenshots");

async function extractFieldsFromFrame(frame: Frame): Promise<RawDomField[]> {
  return frame.evaluate(() => {
    const skipTypes = new Set([
      "hidden",
      "submit",
      "button",
      "image",
      "reset",
      "search",
    ]);

    const results: RawDomField[] = [];

    function getLabel(el: HTMLElement): string {
      const id = el.getAttribute("id");
      if (id) {
        const labelEl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (labelEl?.textContent?.trim()) return labelEl.textContent.trim();
      }

      const aria = el.getAttribute("aria-label");
      if (aria?.trim()) return aria.trim();

      const labelledBy = el.getAttribute("aria-labelledby");
      if (labelledBy) {
        const labelNode = document.getElementById(labelledBy);
        if (labelNode?.textContent?.trim()) return labelNode.textContent.trim();
      }

      const parentLabel = el.closest("label");
      if (parentLabel?.textContent?.trim()) {
        const clone = parentLabel.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("input, textarea, select").forEach((n) => n.remove());
        const text = clone.textContent?.trim();
        if (text) return text;
      }

      const fieldset = el.closest("fieldset");
      const legend = fieldset?.querySelector("legend");
      if (legend?.textContent?.trim()) return legend.textContent.trim();

      const container = el.closest(
        ".field, .form-group, .input-wrapper, [class*='field'], [class*='question']"
      );
      if (container) {
        const heading = container.querySelector("label, .label, h3, h4, p");
        if (heading?.textContent?.trim()) return heading.textContent.trim();
      }

      const placeholder = el.getAttribute("placeholder");
      if (placeholder?.trim()) return placeholder.trim();

      return el.getAttribute("name") || el.getAttribute("id") || "";
    }

    const elements = document.querySelectorAll("input, textarea, select");
    elements.forEach((node) => {
      const el = node as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
      const tagName = el.tagName.toLowerCase();
      const typeAttr = tagName === "input" ? el.type || "text" : tagName;

      if (skipTypes.has(typeAttr.toLowerCase())) return;
      if (el.getAttribute("aria-hidden") === "true") return;

      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return;

      const label = getLabel(el as HTMLElement);
      const options =
        tagName === "select"
          ? Array.from((el as HTMLSelectElement).options)
              .map((o) => o.textContent?.trim() || o.value)
              .filter(Boolean)
          : [];

      results.push({
        name: el.getAttribute("name") || "",
        id: el.getAttribute("id") || "",
        label,
        placeholder: el.getAttribute("placeholder") || "",
        type: typeAttr,
        tagName,
        required: el.required || el.getAttribute("aria-required") === "true",
        options,
      });
    });

    return results;
  });
}

function detectFieldsFromFrames(
  frameData: Array<{ frameIndex: number; frameUrl: string; raw: RawDomField[] }>
): DetectedField[] {
  const usedKeys = new Set<string>();
  const fields: DetectedField[] = [];

  for (const { frameIndex, frameUrl, raw } of frameData) {
    raw.forEach((item, index) => {
      const inputType = mapInputType(item.tagName, item.type);
      const label = item.label || item.placeholder || item.name || item.id;
      const fieldKey = buildFieldKey(label, item.name, index, usedKeys);

      fields.push({
        fieldKey,
        name: item.name,
        label,
        inputType,
        tagName: item.tagName,
        required: item.required,
        sensitive: isSensitiveFieldLabel(label, item.name),
        isResumeField: isResumeFieldLabel(label, item.name, item.type),
        isCoverLetterField: isCoverLetterFieldLabel(label, item.name, item.type),
        frameIndex,
        frameUrl,
        id: item.id || undefined,
        placeholder: item.placeholder || undefined,
        options: item.options.length > 0 ? item.options : undefined,
      });
    });
  }

  return fields;
}

function getFrameLocator(page: Page, frameIndex: number): Frame {
  const frames = page.frames();
  return frames[frameIndex] ?? page.mainFrame();
}

function resolveFieldLocator(frame: Frame, field: DetectedField) {
  if (field.id) {
    return frame.locator(`#${field.id.replace(/:/g, "\\:")}`);
  }
  if (field.name) {
    return frame.locator(
      `${field.tagName}[name="${field.name.replace(/"/g, '\\"')}"]`
    );
  }
  if (field.label) {
    return frame.getByLabel(field.label, { exact: false });
  }
  if (field.placeholder) {
    return frame.getByPlaceholder(field.placeholder, { exact: false });
  }
  return null;
}

async function fillFieldInBrowser(
  page: Page,
  field: DetectedField,
  value: string,
  resumeFilePath?: string | null
): Promise<boolean> {
  const frame = getFrameLocator(page, field.frameIndex);
  const locator = resolveFieldLocator(frame, field);
  if (!locator) return false;

  try {
    const count = await locator.count();
    if (count === 0) return false;

    const target = locator.first();

    if (field.inputType === "file") {
      const filePath = field.isResumeField ? resumeFilePath : null;
      if (!filePath) return false;
      await target.setInputFiles(filePath);
      return true;
    }

    if (field.inputType === "select" && field.options?.length) {
      try {
        await target.selectOption({ label: value });
        return true;
      } catch {
        await target.selectOption(value);
        return true;
      }
    }

    if (field.inputType === "checkbox") {
      const checked = ["yes", "true", "1", "on"].includes(value.toLowerCase());
      await target.setChecked(checked);
      return true;
    }

    if (field.inputType === "radio") {
      try {
        await frame.getByRole("radio", { name: new RegExp(value, "i") }).first().check();
        return true;
      } catch {
        const groupLabel = field.label;
        if (groupLabel) {
          const inGroup = frame
            .locator("fieldset, [data-test-form-element]")
            .filter({ hasText: groupLabel })
            .getByRole("radio", { name: new RegExp(value, "i") })
            .first();
          if ((await inGroup.count()) > 0) {
            await inGroup.check();
            return true;
          }
        }
      }
      return false;
    }

    await target.fill(value);
    return true;
  } catch {
    return false;
  }
}

async function safeWait(page: Page, ms: number): Promise<void> {
  if (page.isClosed()) return;
  await page.waitForTimeout(ms).catch(() => undefined);
}

async function clickApplyEntryPoints(page: Page): Promise<Page> {
  const applyPatterns = [
    /apply now/i,
    /apply for this job/i,
    /apply to this job/i,
    /apply for job/i,
    /start application/i,
    /submit application/i,
    /^apply$/i,
  ];

  const context = page.context();

  for (const pattern of applyPatterns) {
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

async function navigateToApplicationForm(
  page: Page,
  profile: PlaywrightFillOptions["profile"],
  skipPortalAuth?: boolean,
  applicationUrl?: string
): Promise<{ page: Page; authMessage?: string }> {
  let activePage = page;
  let authMessage: string | undefined;

  const linkedInApply =
    isLinkedInJobUrl(applicationUrl ?? page.url()) ||
    (await isLinkedInEasyApplyContext(page));

  if (linkedInApply) {
    activePage = await clickLinkedInEasyApplyIfNeeded(activePage);
    return {
      page: activePage,
      authMessage:
        "LinkedIn Easy Apply — sign in to LinkedIn in Chrome if prompted, then use Fill Application.",
    };
  }

  for (let step = 0; step < 4; step++) {
    activePage = await clickApplyEntryPoints(activePage);
    await safeWait(activePage, 1500);

    if (await isOAuthProviderPage(activePage)) {
      await activePage.goBack({ waitUntil: "domcontentloaded" }).catch(() => undefined);
      await safeWait(activePage, 1500);
      authMessage = "Avoided LinkedIn/Google OAuth — using email login instead";
      continue;
    }

    if (await isApplicationForm(activePage)) {
      return { page: activePage, authMessage };
    }

    if (!skipPortalAuth) {
      const authResult = await attemptPortalAuth(activePage, profile);
      authMessage = authResult.message;

      if (authResult.captchaRequired || authResult.emailVerificationRequired) {
        return { page: activePage, authMessage };
      }

      if (await isOAuthProviderPage(activePage)) {
        await activePage.goBack({ waitUntil: "domcontentloaded" }).catch(() => undefined);
        await safeWait(activePage, 1500);
        continue;
      }

      if (authResult.authenticated && (await isApplicationForm(activePage))) {
        return { page: activePage, authMessage };
      }
    }

    activePage = await clickApplyEntryPoints(activePage);
    await safeWait(activePage, 1500);

    if (await isApplicationForm(activePage)) {
      return { page: activePage, authMessage };
    }
  }

  return { page: activePage, authMessage };
}

async function collectFieldsFromPage(page: Page) {
  const frameData: Array<{
    frameIndex: number;
    frameUrl: string;
    raw: Awaited<ReturnType<typeof extractFieldsFromFrame>>;
  }> = [];

  const frames = page.frames();
  for (let i = 0; i < frames.length; i++) {
    try {
      const raw = await extractFieldsFromFrame(frames[i]);
      if (raw.length > 0) {
        frameData.push({
          frameIndex: i,
          frameUrl: frames[i].url(),
          raw,
        });
      }
    } catch {
      // frame may be cross-origin
    }
  }

  return detectFieldsFromFrames(frameData);
}

function resolveSavedValue(
  field: DetectedField,
  savedFieldAnswers: Map<string, string> | undefined,
  savedAnswers: Map<string, string>
): string | undefined {
  if (savedFieldAnswers?.size) {
    const byKey = savedFieldAnswers.get(field.fieldKey);
    if (byKey) return byKey;

    const byLabel = savedFieldAnswers.get(normalizeQuestionKey(field.label));
    if (byLabel) return byLabel;

    if (field.name) {
      const byName = savedFieldAnswers.get(field.name);
      if (byName) return byName;
    }
  }

  const key = normalizeQuestionKey(field.label);
  return savedAnswers.get(key);
}

export async function fillApplicationWithPlaywright(
  options: PlaywrightFillOptions
): Promise<PlaywrightFillResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  let stealthHandle: Awaited<ReturnType<typeof createStealthBrowser>> | null =
    null;
  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let screenshotPath: string | undefined;
  let resumeUploaded = false;
  let authMessage: string | undefined;
  let sessionSaved = false;
  const keepOpen = options.keepBrowserOpen === true;
  const headless =
    options.headless ?? process.env.PLAYWRIGHT_HEADLESS !== "false";

  try {
    stealthHandle = await createStealthBrowser({
      userId: options.userId,
      headless: keepOpen ? false : headless,
      useChrome: true,
    });

    context = stealthHandle.context;
    page = stealthHandle.page;

    await page.goto(options.applicationUrl, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    await safeWait(page, 2000);
    const navigation = await navigateToApplicationForm(
      page,
      options.profile,
      options.skipPortalAuth,
      options.applicationUrl
    );
    page = navigation.page;
    authMessage = navigation.authMessage;

    const contextFill = {
      company: options.company,
      industry: options.industry,
      coverLetter: options.coverLetter,
    };

    const outcomes: FieldFillOutcome[] = [];
    const filledFieldKeys = new Set<string>();

    const fillFieldList = async (
      fieldList: DetectedField[]
    ): Promise<FieldFillOutcome[]> => {
      const stepOutcomes: FieldFillOutcome[] = [];

      for (const field of fieldList) {
        if (filledFieldKeys.has(field.fieldKey)) continue;

        if (
          field.inputType === "file" &&
          field.isResumeField &&
          options.resumeFilePath
        ) {
          const uploaded = await fillFieldInBrowser(
            page!,
            field,
            options.resumeFilePath,
            options.resumeFilePath
          );
          if (uploaded) resumeUploaded = true;

          const outcome: FieldFillOutcome = {
            field,
            value:
              options.resumeId && options.resumeName
                ? serializeResumeFileAnswer(
                    { id: options.resumeId, name: options.resumeName },
                    uploaded
                  )
                : options.resumeName ?? "Resume",
            filledInBrowser: uploaded,
            needsUserAnswer: false,
          };
          stepOutcomes.push(outcome);
          outcomes.push(outcome);
          filledFieldKeys.add(field.fieldKey);
          continue;
        }

        if (field.inputType === "file") {
          const outcome: FieldFillOutcome = {
            field,
            needsUserAnswer: field.required,
            filledInBrowser: false,
            reason: "File upload field — not auto-filled",
          };
          stepOutcomes.push(outcome);
          outcomes.push(outcome);
          filledFieldKeys.add(field.fieldKey);
          continue;
        }

        let value: string | undefined;

        value = resolveSavedValue(
          field,
          options.savedFieldAnswers,
          options.savedAnswers
        );

        if (!value) {
          value = resolveValueFromProfile(field, options.profile, contextFill);
        }

        if (!value) {
          const key = normalizeQuestionKey(field.label);
          value = options.savedAnswers.get(key);
        }

        if (!value && field.sensitive) {
          const outcome: FieldFillOutcome = {
            field,
            needsUserAnswer: true,
            filledInBrowser: false,
            reason: "Sensitive field — requires your answer",
          };
          stepOutcomes.push(outcome);
          outcomes.push(outcome);
          filledFieldKeys.add(field.fieldKey);
          continue;
        }

        if (!value && field.required) {
          const outcome: FieldFillOutcome = {
            field,
            needsUserAnswer: true,
            filledInBrowser: false,
            reason: "Required field with no profile match",
          };
          stepOutcomes.push(outcome);
          outcomes.push(outcome);
          filledFieldKeys.add(field.fieldKey);
          continue;
        }

        if (!value) {
          const outcome: FieldFillOutcome = {
            field,
            needsUserAnswer: false,
            filledInBrowser: false,
          };
          stepOutcomes.push(outcome);
          outcomes.push(outcome);
          filledFieldKeys.add(field.fieldKey);
          continue;
        }

        const filledInBrowser = await fillFieldInBrowser(page!, field, value);
        const outcome: FieldFillOutcome = {
          field,
          value,
          filledInBrowser,
          needsUserAnswer: false,
        };
        stepOutcomes.push(outcome);
        outcomes.push(outcome);
        filledFieldKeys.add(field.fieldKey);
      }

      return stepOutcomes;
    };

    const linkedInApply =
      isLinkedInJobUrl(options.applicationUrl) ||
      isLinkedInJobUrl(page.url()) ||
      (await isLinkedInEasyApplyContext(page));

    let fields: DetectedField[] = [];

    if (linkedInApply) {
      const linkedInResult = await runLinkedInMultiStepFill(page, {
        fillFields: fillFieldList,
      });

      fields = outcomes.map((o) => o.field);

      if (fields.length === 0) {
        errors.push(
          "No LinkedIn Easy Apply fields detected. Sign in to LinkedIn in Chrome, open the job, and click Easy Apply."
        );
      }

      if (linkedInResult.stoppedForUser) {
        warnings.push(
          `LinkedIn Easy Apply paused on step ${linkedInResult.stepsCompleted} — answer the questions below in the app, then click Fill Application again to continue.`
        );
      } else if (linkedInResult.stepsCompleted > 0) {
        warnings.push(
          `LinkedIn Easy Apply: filled ${linkedInResult.stepsCompleted} step(s). Review in Chrome before submitting.`
        );
      }
    } else {
      fields = await collectFieldsFromPage(page);

      if (fields.length === 0) {
        errors.push(
          "No application form fields detected. The page may require login or use an unsupported layout."
        );
      }

      await fillFieldList(fields);
    }

    await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
    screenshotPath = path.join(SCREENSHOT_DIR, `${options.jobId}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    // Second pass: upload resume to any unmatched file input if not yet uploaded
    if (!resumeUploaded && options.resumeFilePath) {
      const fileFields = fields.filter((f) => f.inputType === "file");
      for (const field of fileFields) {
        const uploaded = await fillFieldInBrowser(
          page!,
          field,
          options.resumeFilePath,
          options.resumeFilePath
        );
        if (uploaded) {
          resumeUploaded = true;
          outcomes.push({
            field,
            value:
              options.resumeId && options.resumeName
                ? serializeResumeFileAnswer(
                    { id: options.resumeId, name: options.resumeName },
                    true
                  )
                : options.resumeName ?? "Resume",
            filledInBrowser: true,
            needsUserAnswer: false,
          });
          break;
        }
      }
    }

    if (options.resumeFilePath && !resumeUploaded) {
      warnings.push(
        "Resume PDF could not be uploaded — no matching file input found on the page."
      );
    }

    // Persist login session for future visits to this portal
    if (context) {
      try {
        await saveStorageState(options.userId, page!.url(), context);
        sessionSaved = true;
      } catch {
        warnings.push("Could not save browser session for this portal");
      }
    }

    const loginWallGuidance = getLoginWallGuidance(page!.url());
    if (loginWallGuidance) {
      warnings.push(loginWallGuidance);
    }

    if (keepOpen && context) {
      stealthHandle.retain();
      if (page) {
        warnings.push(
          loginWallGuidance
            ? "Chrome is open at the sign-in page. Complete login there, then continue to the application."
            : "Real Chrome is open with your application. Review and submit there, then close the window."
        );
      }
    }

    return {
      success: fields.length > 0,
      pageUrl: page!.url(),
      fields,
      outcomes,
      screenshotPath,
      resumeUploaded,
      errors,
      warnings,
      authMessage,
      sessionSaved,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Playwright error";
    errors.push(message);
    return {
      success: false,
      pageUrl: options.applicationUrl,
      fields: [],
      outcomes: [],
      screenshotPath,
      resumeUploaded,
      errors,
      warnings,
      authMessage,
      sessionSaved,
    };
  } finally {
    if (!keepOpen && stealthHandle) await stealthHandle.release();
  }
}
