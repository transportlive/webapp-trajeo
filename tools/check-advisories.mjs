/**
 * Fails when a package that ends up in the app has a known advisory, high or critical.
 *
 *   EXPO_PUBLIC_API_URL=https://api.example.org npx expo export --platform all --source-maps --no-bytecode --output-dir <folder>
 *   node tools/check-advisories.mjs <folder>
 *
 * The source maps name what is shipped. "Production" dependencies would not do: they hold the build
 * tools of Expo, whose advisories are listed without failing.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** An exception needs a reason that was checked. Remove it once nothing reports it any more. */
const UNFIXED = 'only the ES module 0.5.1 is corrected and query-string 7, imposed by expo-router 56, cannot load it; the app never decodes with it, e2e/live.mjs opens such a link';
const ACCEPTED = {
  'GHSA-qr28-fpjm-wq7f': UNFIXED,
  'GHSA-vcc3-ghjq-m6fr': UNFIXED,
};
const BLOCKING = ['high', 'critical'];

const folder = process.argv[2];
if (!folder) throw new Error('usage: node tools/check-advisories.mjs <folder of an export with source maps>');

const maps = readdirSync(folder, { recursive: true }).filter((file) => file.endsWith('.map'));
const shipped = new Set();
for (const file of maps) {
  for (const source of JSON.parse(readFileSync(join(folder, file), 'utf8')).sources) {
    const [path] = /node_modules\/(?:.*\/node_modules\/)?(?:@[^/]+\/)?[^/]+/.exec(source) ?? [];
    if (path) shipped.add(path);
  }
}
if (!shipped.has('node_modules/react-native')) throw new Error(`no source map of the phone apps in ${folder}`);

// npm exits with an error as soon as there is one advisory: only its answer counts.
const { stdout } = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const { vulnerabilities, message } = JSON.parse(stdout);
if (!vulnerabilities) throw new Error(`npm audit gave no answer: ${message}`);

const used = new Set();
let failed = false;
for (const { name, nodes, via } of Object.values(vulnerabilities)) {
  const isShipped = nodes.some((path) => shipped.has(path));
  // The others only depend on a package that has its own entry.
  for (const { url, title, severity } of via.filter((item) => typeof item === 'object')) {
    const id = url.split('/').pop();
    const reason = ACCEPTED[id];
    if (reason) used.add(id);
    const blocks = isShipped && BLOCKING.includes(severity) && !reason;
    failed ||= blocks;
    console.log(`${blocks ? 'FAIL' : 'info'}  ${name} (${severity}, ${isShipped ? 'shipped' : 'not shipped'}) ${id} ${title}${reason ? `\n      accepted: ${reason}` : ''}`);
  }
}
for (const id of Object.keys(ACCEPTED)) if (!used.has(id)) console.log(`info  ${id} is no longer reported: remove its exception`);
console.log(`${shipped.size} packages shipped, ${maps.length} source maps read`);
process.exitCode = failed ? 1 : 0;
