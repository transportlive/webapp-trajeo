/** What the checks of the app and those of its image share. Importing it starts nothing. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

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

/** Two runs on one machine must not share a mock: one would find the accounts of the other, then lose its server. */
export async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

export async function startMock(port) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const mock = spawn('node', ['tools/mock/server.ts'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  try {
    await until(() => {
      assert.equal(mock.exitCode, null, 'the mock API stopped');
      return fetch(`http://localhost:${port}/v1/config`).then((response) => response.ok, () => false);
    }, 'mock API');
  } catch (error) {
    mock.kill();
    throw error;
  }
  return mock;
}
