import type { Browser, BrowserContext } from "playwright";

/** Keeps headed browsers alive after the API handler returns. */
const openBrowsers = new Set<Browser>();
const openContexts = new Set<BrowserContext>();

export function retainBrowser(browser: Browser): void {
  openBrowsers.add(browser);
  browser.on("disconnected", () => {
    openBrowsers.delete(browser);
  });
}

export function retainBrowserContext(context: BrowserContext): void {
  openContexts.add(context);
  context.on("close", () => {
    openContexts.delete(context);
  });
}

export function getOpenBrowserCount(): number {
  return openBrowsers.size + openContexts.size;
}
