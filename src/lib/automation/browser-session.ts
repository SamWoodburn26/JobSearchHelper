import fs from "fs/promises";
import path from "path";
import type { BrowserContext } from "playwright";

const SESSION_DIR = path.join(process.cwd(), "uploads", "browser-sessions");

export function getDomainFromUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    return hostname || "unknown";
  } catch {
    return "unknown";
  }
}

function sessionPath(userId: string, domain: string): string {
  const safeDomain = domain.replace(/[^a-zA-Z0-9.-]/g, "_");
  return path.join(SESSION_DIR, userId, `${safeDomain}.json`);
}

export async function loadStorageState(
  userId: string,
  url: string
): Promise<string | undefined> {
  const file = sessionPath(userId, getDomainFromUrl(url));
  try {
    await fs.access(file);
    return file;
  } catch {
    return undefined;
  }
}

export async function saveStorageState(
  userId: string,
  url: string,
  context: BrowserContext
): Promise<void> {
  const file = sessionPath(userId, getDomainFromUrl(url));
  await fs.mkdir(path.dirname(file), { recursive: true });
  await context.storageState({ path: file });
}
