/**
 * Draws public/share.jpg, the picture shown when a page of the site is shared, and public/logo-64.png.
 * Needs a Chromium browser, like the end-to-end checks: `node tools/build-share.mjs`.
 */
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { findBrowser } from '../e2e/browser.mjs';

const path = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const APP = JSON.parse(readFileSync(path('identity.json'), 'utf8')).name;
const data = (type, bytes) => `data:${type};base64,${bytes.toString('base64')}`;
const mascot = data('image/png', await sharp(path('assets/brand/mascot-source.webp')).extract({ left: 102, top: 34, width: 1063, height: 1174 }).resize({ height: 520 }).png().toBuffer());
const font = (name) => data('font/ttf', readFileSync(path(`node_modules/@expo-google-fonts/sofia-sans/${name}`)));

const html = `<!DOCTYPE html><html lang="fr"><style>
@font-face { font-family: Sofia; font-weight: 800; src: url(${font('800ExtraBold/SofiaSans_800ExtraBold.ttf')}) }
@font-face { font-family: Sofia; font-weight: 500; src: url(${font('500Medium/SofiaSans_500Medium.ttf')}) }
body { margin: 0; width: 1200px; height: 630px; display: flex; align-items: center; background: #D3E5F6; color: #141A1C; font-family: Sofia }
div { width: 600px; padding: 0 0 0 80px }
h1 { margin: 0 0 20px; font-size: 104px; line-height: 1; letter-spacing: -2px }
p { margin: 0; font-size: 42px; font-weight: 500; line-height: 1.25 }
img { height: 520px; margin: 0 auto }
</style><div><h1>${APP}</h1><p>Bus, trams, métros et trains de Belgique en direct sur une carte</p></div><img src="${mascot}" alt=""></html>`;

const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await sharp(await page.screenshot()).jpeg({ quality: 82, mozjpeg: true }).toFile(path('public/share.jpg'));
} finally {
  await browser.close();
}
await sharp(path('public/icon-512.png')).resize(64, 64).png({ palette: true, compressionLevel: 9 }).toFile(path('public/logo-64.png'));
for (const name of ['share.jpg', 'logo-64.png']) console.log(name, statSync(path(`public/${name}`)).size);
