import { chromium, Browser, BrowserContext } from 'playwright';
import { PATHS, TIMEOUTS } from '../config';
import fs from 'fs';
import path from 'path';

let browser: Browser | null = null;

/**
 * Launch browser with persistent profile for maintaining ChatGPT session
 * Note: This is kept for backwards compatibility but getPersistentContext is preferred
 */
export async function launchBrowser(headless: boolean = false): Promise<Browser> {
  if (browser) {
    return browser;
  }

  browser = await chromium.launch({
    headless,
    args: [
      '--disable-blink-features=AutomationControlled',
    ],
  });

  return browser;
}

/**
 * Get persistent browser context (with saved session)
 */
export async function getPersistentContext(headless: boolean = false): Promise<BrowserContext> {
  // Ensure profile directory exists
  if (!fs.existsSync(PATHS.BROWSER_PROFILE)) {
    fs.mkdirSync(PATHS.BROWSER_PROFILE, { recursive: true });
  }

  const context = await chromium.launchPersistentContext(PATHS.BROWSER_PROFILE, {
    headless,
    viewport: { width: 1280, height: 800 },
    args: [
      '--disable-blink-features=AutomationControlled',
    ],
  });

  return context;
}

/**
 * Launch a regular browser (for creating multiple contexts)
 */
export async function launchRegularBrowser(headless: boolean = false): Promise<Browser> {
  if (browser) {
    return browser;
  }

  browser = await chromium.launch({
    headless,
    args: [
      '--disable-blink-features=AutomationControlled',
    ],
  });

  return browser;
}

/**
 * Create a new browser context with cookies from persistent profile
 */
export async function createContextWithSession(browser: Browser): Promise<BrowserContext> {
  const cookiesPath = path.join(PATHS.BROWSER_PROFILE, 'cookies.json');
  
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });

  // Load cookies if they exist
  if (fs.existsSync(cookiesPath)) {
    const cookies = JSON.parse(fs.readFileSync(cookiesPath, 'utf-8'));
    await context.addCookies(cookies);
  }

  return context;
}

/**
 * Save cookies from context to persistent storage
 */
export async function saveCookies(context: BrowserContext): Promise<void> {
  const cookiesPath = path.join(PATHS.BROWSER_PROFILE, 'cookies.json');
  const cookies = await context.cookies();
  
  if (!fs.existsSync(PATHS.BROWSER_PROFILE)) {
    fs.mkdirSync(PATHS.BROWSER_PROFILE, { recursive: true });
  }
  
  fs.writeFileSync(cookiesPath, JSON.stringify(cookies, null, 2));
}

/**
 * Close the browser instance
 */
export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}

/**
 * Check if browser profile exists (user has logged in before)
 */
export function hasExistingProfile(): boolean {
  const cookiesPath = path.join(PATHS.BROWSER_PROFILE, 'cookies.json');
  return fs.existsSync(cookiesPath) || fs.existsSync(path.join(PATHS.BROWSER_PROFILE, 'Default'));
}
