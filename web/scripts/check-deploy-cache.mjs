// C3: the console's translation files are not content-hashed, so a deploy that changes the wording leaves a browser
// showing the old text until its own cache expires. deploy/default.conf has to send them with `Cache-Control: no-cache`
// (revalidate on every load, short 304 when nothing changed) and with the same security headers as every other
// location, since nginx drops inherited headers in a location that declares its own.
//
// This reads the deploy config and fails when that location is missing or stops setting either, so the header cannot be
// dropped by a later edit without CI saying so. It runs as `npm run check:deploy-cache` (plain Node, no build).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const conf = readFileSync(resolve(web, '../deploy/default.conf'), 'utf8');

const block = conf.match(/location ~ \^\/i18n\/\.\*\\\.json\$ \{([\s\S]*?)\n {4}\}/);
if (!block) {
  console.error('deploy/default.conf has no location for /i18n/*.json');
  console.error('Without it the translation files go out with no Cache-Control and a deploy leaves the old text cached.');
  process.exit(1);
}

const body = block[1];
const problems = [];
if (!/add_header Cache-Control "no-cache";/.test(body)) {
  problems.push('it does not set Cache-Control "no-cache"');
}
if (!/include \/etc\/nginx\/snippets\/console-headers\.conf;/.test(body)) {
  problems.push('it does not include the security headers (nginx drops inherited ones in a location that adds its own)');
}
if (!/try_files \$uri =404;/.test(body)) {
  problems.push('it does not refuse a missing file with 404');
}

if (problems.length > 0) {
  console.error(`the /i18n/*.json location is wrong: ${problems.join('; ')}`);
  process.exit(1);
}

console.log('/i18n/*.json is revalidated on every load, with the security headers');
