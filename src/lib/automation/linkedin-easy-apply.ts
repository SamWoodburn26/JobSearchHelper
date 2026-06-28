import type { Page } from "playwright";
import type { DetectedField, FieldFillOutcome } from "./types";
import {
  buildFieldKey,
  isCoverLetterFieldLabel,
  isResumeFieldLabel,
  isSensitiveFieldLabel,
  mapInputType,
  type RawDomField,
} from "./field-utils";

const LINKEDIN_JOB_URL =
  /linkedin\.com\/jobs(?:\/view|\/collections|\/search|\/apply)/i;

const MODAL_SELECTORS = [
  '[data-test-modal-id="easy-apply-modal"]',
  ".jobs-easy-apply-modal",
  'div[role="dialog"][aria-labelledby*="apply"]',
  'div[role="dialog"]',
].join(", ");

export function isLinkedInJobUrl(url: string): boolean {
  return LINKEDIN_JOB_URL.test(url);
}

export async function isLinkedInEasyApplyContext(page: Page): Promise<boolean> {
  if (!page.url().includes("linkedin.com")) return false;
  const modal = page.locator(MODAL_SELECTORS).first();
  if (await modal.isVisible().catch(() => false)) return true;
  const easyApply = page.getByRole("button", { name: /easy apply/i }).first();
  return easyApply.isVisible().catch(() => false);
}

export async function clickLinkedInEasyApplyIfNeeded(page: Page): Promise<Page> {
  const modal = page.locator(MODAL_SELECTORS).first();
  if (await modal.isVisible().catch(() => false)) return page;

  const easyApply = page
    .getByRole("button", { name: /easy apply/i })
    .first();
  if (await easyApply.isVisible().catch(() => false)) {
    await easyApply.click({ timeout: 8000 }).catch(() => undefined);
    await page.waitForTimeout(2000);
  }

  return page;
}

async function extractFieldsFromLinkedInModal(page: Page): Promise<RawDomField[]> {
  return page.locator(MODAL_SELECTORS).first().evaluate((modal) => {
    const skipTypes = new Set([
      "hidden",
      "submit",
      "button",
      "image",
      "reset",
      "search",
    ]);

    const results: Array<{
      name: string;
      id: string;
      label: string;
      placeholder: string;
      type: string;
      tagName: string;
      required: boolean;
      options: string[];
    }> = [];

    function getLabel(el: HTMLElement): string {
      const id = el.getAttribute("id");
      if (id) {
        const labelEl = modal.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (labelEl?.textContent?.trim()) return labelEl.textContent.trim();
      }

      const aria = el.getAttribute("aria-label");
      if (aria?.trim()) return aria.trim();

      const fieldset = el.closest("fieldset");
      const legend = fieldset?.querySelector("legend");
      if (legend?.textContent?.trim()) return legend.textContent.trim();

      const parentLabel = el.closest("label");
      if (parentLabel?.textContent?.trim()) {
        const clone = parentLabel.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("input, textarea, select").forEach((n) => n.remove());
        const text = clone.textContent?.trim();
        if (text) return text;
      }

      const container = el.closest(
        '[data-test-form-element], .jobs-easy-apply-form-section__group, .fb-dash-form-element'
      );
      if (container) {
        const heading = container.querySelector(
          "label, legend, h3, h4, p, span[data-test-form-element-title]"
        );
        if (heading?.textContent?.trim()) return heading.textContent.trim();
      }

      const placeholder = el.getAttribute("placeholder");
      if (placeholder?.trim()) return placeholder.trim();

      return el.getAttribute("name") || el.getAttribute("id") || "";
    }

    modal.querySelectorAll("input, textarea, select").forEach((node) => {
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
  }).catch(() => [] as RawDomField[]);
}

export async function collectLinkedInStepFields(
  page: Page
): Promise<DetectedField[]> {
  const raw = await extractFieldsFromLinkedInModal(page);
  if (raw.length === 0) return [];

  const usedKeys = new Set<string>();
  const fields: DetectedField[] = [];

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
      frameIndex: 0,
      frameUrl: page.url(),
      id: item.id || undefined,
      placeholder: item.placeholder || undefined,
      options: item.options.length > 0 ? item.options : undefined,
    });
  });

  return fields;
}

export async function isLinkedInWizardReviewStep(page: Page): Promise<boolean> {
  const review = page.getByRole("button", { name: /review/i }).first();
  if (await review.isVisible().catch(() => false)) return true;

  const submit = page.getByRole("button", { name: /submit application/i }).first();
  return submit.isVisible().catch(() => false);
}

export async function clickLinkedInWizardNext(page: Page): Promise<boolean> {
  const candidates = [
    page.getByRole("button", { name: /^next$/i }).first(),
    page.getByRole("button", { name: /^continue$/i }).first(),
    page.locator('button[aria-label*="next step" i]').first(),
    page.locator('button[aria-label*="Continue to next" i]').first(),
    page
      .locator(".jobs-easy-apply-footer button.artdeco-button--primary")
      .filter({ hasText: /^(next|continue)$/i })
      .first(),
  ];

  for (const button of candidates) {
    if (!(await button.isVisible().catch(() => false))) continue;
    if (await button.isDisabled().catch(() => true)) continue;
    await button.click({ timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(1500);
    return true;
  }

  return false;
}

export function hasBlockingUnansweredRequired(
  outcomes: FieldFillOutcome[]
): boolean {
  return outcomes.some((o) => o.needsUserAnswer && o.field.required);
}

export interface LinkedInStepFillCallbacks {
  fillFields: (fields: DetectedField[]) => Promise<FieldFillOutcome[]>;
}

/** Walk LinkedIn Easy Apply steps: fill each screen, click Next until review or blocked. */
export async function runLinkedInMultiStepFill(
  page: Page,
  callbacks: LinkedInStepFillCallbacks,
  options?: { maxSteps?: number }
): Promise<{ stepsCompleted: number; stoppedForUser: boolean }> {
  const maxSteps = options?.maxSteps ?? 15;
  let stepsCompleted = 0;
  let stoppedForUser = false;

  for (let step = 0; step < maxSteps; step++) {
    await page.waitForTimeout(1000);

    const fields = await collectLinkedInStepFields(page);
    if (fields.length === 0) break;

    const stepOutcomes = await callbacks.fillFields(fields);
    stepsCompleted = step + 1;

    if (hasBlockingUnansweredRequired(stepOutcomes)) {
      stoppedForUser = true;
      break;
    }

    if (await isLinkedInWizardReviewStep(page)) break;

    const advanced = await clickLinkedInWizardNext(page);
    if (!advanced) break;
  }

  return { stepsCompleted, stoppedForUser };
}
