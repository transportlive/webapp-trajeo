/**
 * What the end-to-end checks share.
 * Builds the web app against the mock API, serves both and drives an installed
 * Chromium browser. Nothing leaves this machine: the base map is stubbed.
 * E2E_BROWSER gives the path of the browser when it is not found alone.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const MOCK_PORT = 8097;
export const API = `http://localhost:${MOCK_PORT}`;
const BROWSERS = [
  process.env.E2E_BROWSER,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
export const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };

/** Address of the built app, known once it is served. */
export let base;
let browser;
let mock;
let site;
let dist;

/** The sample policy of deploy/, with the API of this run instead of the example. */
function hostHeaders() {
  const [everywhere] = readFileSync(join(root, 'deploy/_headers'), 'utf8').split('\n/_expo/');
  const headers = [...everywhere.matchAll(/^ {2}([\w-]+): (.+)$/gm)].map(([, name, value]) => [
    name,
    value.replaceAll('https://api.example.org', API).replaceAll('wss://api.example.org', API.replace('http', 'ws')),
  ]);
  assert.ok(headers.some(([name]) => name === 'Content-Security-Policy'));
  // Plain HTTP here.
  return Object.fromEntries(headers.filter(([name]) => name !== 'Strict-Transport-Security'));
}

function serve(folder) {
  const headers = hostHeaders();
  const server = createServer((request, response) => {
    // Names of exported files need no decoding, and a malformed address must reach the app.
    const path = join(folder, normalize(new URL(request.url, 'http://x').pathname));
    const file = extname(path) && existsSync(path) ? path : join(folder, 'index.html');
    response.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

export async function until(check, what, timeoutMs = 10_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`timeout: ${what}`);
}

/** A page with a stubbed base map. `prepare` adds the answers of one scenario. */
export async function open(path, prepare, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-BE', serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) errors.push(message.text());
  });
  const requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  await page.route(/tiles\.openfreemap\.org/, (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] }, headers: CORS }));
  await prepare?.(page);
  await page.goto(base + path);
  return { page, errors, requests, text: () => page.locator('#root').innerText(), close: () => context.close() };
}

export const feedMode = (mode) => (page) =>
  page.route(`${API}/v1/config`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), feedMode: mode } });
  });

before(async () => {
  const executablePath = BROWSERS.find((path) => path && existsSync(path));
  assert.ok(executablePath, 'no Chromium browser found: set E2E_BROWSER');
  dist = mkdtempSync(join(tmpdir(), 'navibee-e2e-'));
  execFileSync('npm', ['run', '-s', 'worker'], { cwd: root });
  // --clear: Metro would otherwise reuse the API address of an earlier build.
  execFileSync('npx', ['expo', 'export', '--clear', '--platform', 'web', '--output-dir', dist], {
    cwd: root,
    env: { ...process.env, EXPO_PUBLIC_API_URL: API, EXPO_PUBLIC_LOCAL_BUILD: '1', CI: '1' },
    stdio: 'ignore',
  });
  mock = spawn('node', ['tools/mock/server.ts'], { cwd: root, env: { ...process.env, PORT: String(MOCK_PORT) }, stdio: 'ignore' });
  await until(() => fetch(`${API}/v1/config`).then((response) => response.ok, () => false), 'mock API');
  site = await serve(dist);
  base = `http://localhost:${site.address().port}`;
  browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-unsafe-swiftshader'] });
});

after(async () => {
  await browser?.close();
  site?.close();
  mock?.kill();
  if (dist) rmSync(dist, { recursive: true, force: true });
});

export const newPassword = () => `Test-${Math.random().toString(36).slice(2)}-Bus`;

/** From the profile page, back on the profile page. */
export async function register(page, email, password) {
  await page.getByRole('button', { name: 'Créer un compte' }).click();
  const field = (name) => page.getByLabel(name, { exact: true });
  await field('E-mail').fill(email);
  await field('Mot de passe').fill(password);
  await field('Pseudonyme').fill('Essai');
  await field('Date de naissance (JJ/MM/AAAA)').fill('24/05/1998');
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByText(email).first().waitFor();
}

export const anyVehicle = async () => (await fetch(`${API}/v1/vehicles`).then((response) => response.json())).items.find((item) => !item.stale && !item.estimated && item.carrierId === 'tec');

export const nearNamur = (target) =>
  target.addInitScript(() => localStorage.setItem('navibee.preferences', JSON.stringify({ welcomed: true, lastView: { center: { lat: 50.4669, lon: 4.8675 }, zoom: 14 } })));
