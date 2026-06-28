import fs from "fs/promises";
import fsSync from "fs";
import net from "net";
import path from "path";
import { spawn, type ChildProcess } from "child_process";
import type { Browser, BrowserContext, Page } from "playwright";
import { retainBrowser, retainBrowserContext } from "./browser-registry";

const PROFILE_ROOT = path.join(process.cwd(), "uploads", "browser-profiles");

/** Reduces bot-detection flags sites use to block Playwright. */
const STEALTH_INIT_SCRIPT = `
  Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  Object.defineProperty(navigator, "languages", { get: () => ["en-US", "en"] });
  Object.defineProperty(navigator, "plugins", { get: () => [1, 2, 3, 4, 5] });
  window.chrome = { runtime: {} };
`;

const CHROME_ARGS = [
  "--disable-blink-features=AutomationControlled",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-infobars",
];

const PROFILE_IN_USE_MESSAGE =
  "Your Job Automator Chrome profile is already open. Close the Chrome window opened by Job Automator (look for the window on this job), then try again.";

const CDP_PORT_FILE = ".job-automator-cdp-port";

export interface StealthBrowserHandle {
  context: BrowserContext;
  page: Page;
  /** Close the browser when automation is done. */
  release: () => Promise<void>;
  /** Keep browser open after the API handler returns. */
  retain: () => void;
}

export interface CreateStealthBrowserOptions {
  userId: string;
  /** Use installed Google Chrome instead of bundled Chromium. Default true. */
  useChrome?: boolean;
  headless?: boolean;
  /** When true, always launch a fresh Chrome window (default for headed mode). */
  freshLaunch?: boolean;
}

interface ChromeCdpSession {
  browser: Browser | null;
  context: BrowserContext;
  page: Page;
  childProcess: ChildProcess | null;
  spawnedByUs: boolean;
}

function profileDirForUser(userId: string): string {
  return path.join(PROFILE_ROOT, userId.replace(/[^a-zA-Z0-9_-]/g, "_"));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getChromeExecutablePath(): string | null {
  const fromEnv = process.env.CHROME_EXECUTABLE_PATH;
  if (fromEnv) {
    try {
      fsSync.accessSync(fromEnv);
      return fromEnv;
    } catch {
      // fall through
    }
  }

  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];

  for (const candidate of candidates) {
    try {
      fsSync.accessSync(candidate);
      return candidate;
    } catch {
      // try next
    }
  }

  return null;
}

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not allocate a free port"));
        return;
      }
      const port = address.port;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
    server.on("error", reject);
  });
}

function isProfileLocked(userDataDir: string): boolean {
  return fsSync.existsSync(path.join(userDataDir, "SingletonLock"));
}

async function readStoredCdpPort(userDataDir: string): Promise<number | null> {
  try {
    const content = await fs.readFile(
      path.join(userDataDir, CDP_PORT_FILE),
      "utf-8"
    );
    const port = Number.parseInt(content.trim(), 10);
    if (port > 0 && (await isCdpAlive(port))) return port;
  } catch {
    // no stored port
  }
  return null;
}

async function writeStoredCdpPort(
  userDataDir: string,
  port: number
): Promise<void> {
  await fs.writeFile(path.join(userDataDir, CDP_PORT_FILE), String(port));
}

async function clearStoredCdpPort(userDataDir: string): Promise<void> {
  try {
    await fs.unlink(path.join(userDataDir, CDP_PORT_FILE));
  } catch {
    // already gone
  }
}

/** Find a live Chrome CDP port when the profile is locked but port files are missing. */
async function discoverCdpPortFromProcess(
  userDataDir: string
): Promise<number | null> {
  try {
    const { execSync } = await import("child_process");
    const output = execSync("ps ax -o command=", {
      encoding: "utf-8",
      timeout: 5000,
    });
    const needle = `user-data-dir=${userDataDir}`;
    for (const line of output.split("\n")) {
      if (!line.includes(needle) || !line.includes("remote-debugging-port=")) {
        continue;
      }
      const match = line.match(/--remote-debugging-port=(\d+)/);
      if (!match) continue;
      const port = Number.parseInt(match[1], 10);
      if (port > 0 && (await isCdpAlive(port))) {
        await writeStoredCdpPort(userDataDir, port);
        return port;
      }
    }
  } catch {
    // ps unavailable or no matching process
  }
  return null;
}

async function resolveExistingCdpPort(
  userDataDir: string
): Promise<number | null> {
  return (
    (await readStoredCdpPort(userDataDir)) ??
    (await readDevToolsActivePort(userDataDir)) ??
    (await discoverCdpPortFromProcess(userDataDir)) ??
    null
  );
}

async function readDevToolsActivePort(userDataDir: string): Promise<number | null> {
  try {
    const content = await fs.readFile(
      path.join(userDataDir, "DevToolsActivePort"),
      "utf-8"
    );
    const port = Number.parseInt(content.split("\n")[0]?.trim() ?? "", 10);
    return Number.isFinite(port) && port > 0 ? port : null;
  } catch {
    return null;
  }
}

async function isCdpAlive(port: number): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForCdp(
  preferredPort: number,
  userDataDir: string,
  timeoutMs = 30000
): Promise<number> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const existingPort = await resolveExistingCdpPort(userDataDir);
    const ports = Array.from(
      new Set([existingPort, preferredPort].filter((p): p is number => p != null))
    );

    for (const port of ports) {
      if (await isCdpAlive(port)) return port;
    }

    await sleep(250);
  }

  throw new Error("Chrome did not expose a debugging port in time");
}

async function killChromeForProfile(userDataDir: string): Promise<void> {
  try {
    const { execSync } = await import("child_process");
    const output = execSync("ps ax -o pid=,command=", {
      encoding: "utf-8",
      timeout: 5000,
    });
    const needle = `user-data-dir=${userDataDir}`;
    for (const line of output.split("\n")) {
      if (!line.includes(needle)) continue;
      const pidMatch = line.trim().match(/^(\d+)/);
      if (!pidMatch) continue;
      try {
        process.kill(Number.parseInt(pidMatch[1], 10), "SIGTERM");
      } catch {
        // already exited
      }
    }
  } catch {
    // ps unavailable
  }

  await clearStoredCdpPort(userDataDir);
  for (const name of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
    try {
      await fs.unlink(path.join(userDataDir, name));
    } catch {
      // already gone
    }
  }
  await sleep(1000);
}

async function connectOverCdp(port: number): Promise<ChromeCdpSession> {
  const { chromium } = await import("playwright");
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context = browser.contexts()[0];
  if (!context) {
    await browser.close().catch(() => undefined);
    throw new Error("Chrome started but no browser context was available");
  }

  try {
    await context.addInitScript(STEALTH_INIT_SCRIPT);
  } catch {
    // Some CDP sessions do not allow context init scripts.
  }

  const page = context.pages()[0] ?? (await context.newPage());

  return {
    browser,
    context,
    page,
    childProcess: null,
    spawnedByUs: false,
  };
}

/** Reattach to Chrome we already launched for this profile. */
async function connectToExistingChrome(
  userDataDir: string
): Promise<ChromeCdpSession | null> {
  const port = await resolveExistingCdpPort(userDataDir);
  if (!port) return null;
  return connectOverCdp(port);
}

/**
 * Launches real Google Chrome as a normal desktop process, then attaches via CDP.
 * Google OAuth rejects Playwright-launched browsers; this path avoids those flags.
 */
async function spawnExternalChrome(
  userDataDir: string,
  options: { headless?: boolean; retry?: number } = {}
): Promise<ChromeCdpSession> {
  const headless = options.headless ?? false;
  const retry = options.retry ?? 0;

  const chromePath = getChromeExecutablePath();
  if (!chromePath) {
    throw new Error(
      "Google Chrome is not installed. Install Chrome or set CHROME_EXECUTABLE_PATH in .env"
    );
  }

  if (isProfileLocked(userDataDir)) {
    try {
      const existing = await connectToExistingChrome(userDataDir);
      if (existing) return existing;
    } catch {
      await killChromeForProfile(userDataDir);
    }
  }

  const port = await findFreePort();
  const chromeArgs = [
    `--remote-debugging-port=${port}`,
    `--remote-debugging-address=127.0.0.1`,
    `--user-data-dir=${userDataDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-blink-features=AutomationControlled",
  ];

  if (headless) {
    chromeArgs.push("--headless=new", "--window-size=1280,900");
  } else {
    chromeArgs.push("--new-window");
  }

  const childProcess = spawn(chromePath, chromeArgs, {
    detached: true,
    stdio: "ignore",
  });
  childProcess.unref();

  await sleep(800);

  if (childProcess.exitCode !== null && childProcess.exitCode !== 0) {
    throw new Error(
      `Chrome exited immediately (code ${childProcess.exitCode}). ${PROFILE_IN_USE_MESSAGE}`
    );
  }

  if (childProcess.exitCode === 0) {
    if (retry >= 1) {
      throw new Error(PROFILE_IN_USE_MESSAGE);
    }
    try {
      const existing = await connectToExistingChrome(userDataDir);
      if (existing) return existing;
    } catch {
      await killChromeForProfile(userDataDir);
    }
    return spawnExternalChrome(userDataDir, { headless, retry: retry + 1 });
  }

  const activePort = await waitForCdp(port, userDataDir);
  await writeStoredCdpPort(userDataDir, activePort);
  const session = await connectOverCdp(activePort);
  return {
    ...session,
    childProcess,
    spawnedByUs: true,
  };
}

async function createRealChromeSession(
  userDataDir: string,
  options: { headless?: boolean; freshLaunch?: boolean }
): Promise<ChromeCdpSession> {
  if (options.freshLaunch) {
    await killChromeForProfile(userDataDir);
    return spawnExternalChrome(userDataDir, { headless: options.headless });
  }

  const port = await resolveExistingCdpPort(userDataDir);
  if (port) {
    try {
      return await connectOverCdp(port);
    } catch (error) {
      console.warn(
        `[browser] Existing Chrome session unusable (${error instanceof Error ? error.message : error}); restarting`
      );
      await killChromeForProfile(userDataDir);
    }
  }
  return spawnExternalChrome(userDataDir, { headless: options.headless });
}

async function createPlaywrightPersistentSession(
  userDataDir: string,
  headless: boolean,
  useChrome: boolean
): Promise<ChromeCdpSession> {
  if (isProfileLocked(userDataDir)) {
    try {
      const existing = await connectToExistingChrome(userDataDir);
      if (existing) return existing;
    } catch {
      await killChromeForProfile(userDataDir);
    }
  }

  const { chromium } = await import("playwright");
  const launchOptions = {
    headless,
    args: CHROME_ARGS,
    viewport: headless ? { width: 1280, height: 900 } : null,
    locale: "en-US",
    timezoneId: "America/New_York",
    ignoreDefaultArgs: ["--enable-automation"],
    acceptDownloads: true,
  };

  let context: BrowserContext;
  if (useChrome) {
    try {
      context = await chromium.launchPersistentContext(userDataDir, {
        ...launchOptions,
        channel: "chrome",
      });
    } catch {
      context = await chromium.launchPersistentContext(userDataDir, launchOptions);
    }
  } else {
    context = await chromium.launchPersistentContext(userDataDir, launchOptions);
  }

  await context.addInitScript(STEALTH_INIT_SCRIPT);
  const page = context.pages()[0] ?? (await context.newPage());

  return {
    browser: context.browser(),
    context,
    page,
    childProcess: null,
    spawnedByUs: true,
  };
}

function toHandle(
  session: ChromeCdpSession,
  userDataDir: string
): StealthBrowserHandle {
  let retained = false;
  const { browser, context, page, childProcess, spawnedByUs } = session;

  return {
    context,
    page,
    release: async () => {
      if (retained) return;
      if (browser) {
        await browser.close().catch(() => undefined);
      } else {
        await context.close().catch(() => undefined);
      }
      if (spawnedByUs && childProcess?.pid) {
        try {
          process.kill(childProcess.pid, "SIGTERM");
        } catch {
          // already closed
        }
        await clearStoredCdpPort(userDataDir);
      }
    },
    retain: () => {
      retained = true;
      retainBrowserContext(context);
      if (browser) retainBrowser(browser);
    },
  };
}

/**
 * Launches a persistent Chrome profile for the user.
 *
 * Headed mode always uses real Google Chrome via CDP (never Playwright Chromium).
 * Headless automation prefers CDP reuse, then Playwright persistent context.
 */
export async function createStealthBrowser(
  options: CreateStealthBrowserOptions
): Promise<StealthBrowserHandle> {
  const userDataDir = profileDirForUser(options.userId);
  await fs.mkdir(userDataDir, { recursive: true });

  const headless = options.headless ?? false;
  const useChrome = options.useChrome ?? true;
  const freshLaunch = options.freshLaunch ?? !headless;

  if (useChrome) {
    try {
      const session = await createRealChromeSession(userDataDir, {
        headless,
        freshLaunch,
      });
      return toHandle(session, userDataDir);
    } catch (error) {
      if (!headless) {
        throw error instanceof Error
          ? error
          : new Error("Could not open Google Chrome");
      }
      console.warn(
        `[browser] CDP Chrome unavailable (${error instanceof Error ? error.message : error}); using headless Playwright`
      );
    }
  }

  const session = await createPlaywrightPersistentSession(
    userDataDir,
    headless,
    useChrome
  );
  return toHandle(session, userDataDir);
}

export function getBrowserProfilePath(userId: string): string {
  return profileDirForUser(userId);
}

/** Sites that gate the real application behind account creation or OAuth. */
export function getLoginWallGuidance(url: string): string | undefined {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host.includes("jobleads.com")) {
      return "JobLeads requires a free account. The agent will click Continue with email and sign in using your profile email + PORTAL_ACCOUNT_PASSWORD, then click Apply.";
    }
  } catch {
    // ignore invalid URLs
  }
  return undefined;
}
