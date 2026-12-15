// Stamps the service worker with this build's version and the full list of files to precache.
// Render runs this as the build command on every deploy, so every push produces a new SW version,
// which installed apps pick up and apply automatically.
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url).pathname;
const include = ['index.html', 'manifest.json', 'styles', 'src', 'assets', 'vendor'];
const files = [];
const walk = p => { const st = statSync(p); if (st.isDirectory()) readdirSync(p).forEach(f => walk(join(p, f))); else files.push(relative(root, p)); };
include.forEach(f => walk(join(root, f)));
files.sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(root, f)));
const version = (process.env.RENDER_GIT_COMMIT || '').slice(0, 10) || hash.digest('hex').slice(0, 12);
const sw = readFileSync(join(root, 'sw.template.js'), 'utf8')
  .replace('__VERSION__', version)
  .replace('__FILES__', JSON.stringify(['./', ...files.map(f => './' + f)], null, 0));
writeFileSync(join(root, 'sw.js'), sw);
writeFileSync(join(root, 'version.json'), JSON.stringify({ version, built: new Date().toISOString(), files: files.length }) + '\n');
console.log(`sw.js stamped with version ${version} and ${files.length} files`);
