// C2: a route the app has and the deploy config does not answers 404 to a refresh, a bookmark or a shared link.
//
// deploy/default.conf sends the app's own routes to index.html through one location line whose list mirrors
// web/src/app/app.routes.ts. This reads both files and fails on a route that is in one and not the other, so the next
// page added to the console cannot repeat it. It runs in CI as `npm run check:deploy-routes` (plain Node, no build).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(web, '..');

/** The first segment of every route the app can draw, so `clinics/:id` counts as `clinics`. */
function appRoutes() {
  const source = readFileSync(resolve(web, 'src/app/app.routes.ts'), 'utf8');
  const segments = new Set();
  for (const [, path] of source.matchAll(/path:\s*'([^']*)'/g)) {
    const segment = path.split('/')[0];
    // '' is the shell itself and '**' is the catch-all: neither is a page of its own.
    if (segment && segment !== '**' && !segment.startsWith(':')) {
      segments.add(segment);
    }
  }
  return [...segments].sort();
}

/** The paths the deploy config sends to index.html, read from its own location line. */
function servedByDeploy() {
  const conf = readFileSync(resolve(repo, 'deploy/default.conf'), 'utf8');
  const line = conf.match(/location ~ \^\/\(\?:([^)]+)\)\(\?:\/\.\*\)\?\$ \{/);
  if (!line) {
    throw new Error('deploy/default.conf has no client-route location line to compare against');
  }
  return line[1]
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean)
    .sort();
}

const app = appRoutes();
const served = servedByDeploy();
const missing = app.filter((segment) => !served.includes(segment));
const extra = served.filter((segment) => !app.includes(segment));

if (missing.length > 0) {
  console.error(`deploy/default.conf does not serve: ${missing.join(', ')}`);
  console.error('A refresh, a bookmark or a shared link to those paths answers 404. Add them to the location line.');
  process.exit(1);
}

// An entry with no route behind it is a stale line, not a broken page: say so, but it does not fail the build.
if (extra.length > 0) {
  console.warn(`deploy/default.conf also serves paths with no route today: ${extra.join(', ')}`);
}

console.log(`deploy/default.conf serves all ${app.length} routes of app.routes.ts`);
