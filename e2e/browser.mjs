/** What the checks of the app and those of its image share. Starts nothing. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const BROWSERS = [
  process.env.E2E_BROWSER,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
export const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };

export function findBrowser() {
  const path = BROWSERS.find((candidate) => candidate && existsSync(candidate));
  assert.ok(path, 'no Chromium browser found: set E2E_BROWSER');
  return path;
}

export async function until(check, what, timeoutMs = 10_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`timeout: ${what}`);
}
