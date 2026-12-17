import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(web, '../front');
const to = resolve(web, 'public/visitor-assets');
const generated = resolve(web, 'lib/generated');
mkdirSync(to, { recursive: true });
mkdirSync(generated, { recursive: true });
// Run only the two checked-in data literals; no user input or remote scripts.
const context = { window: {} };
for (const file of ['data.js', 'assets/credits.js']) {
  runInNewContext(readFileSync(resolve(source, file), 'utf8'), context, { filename: file, timeout: 1000 });
}
writeFileSync(resolve(generated, 'kitchens.json'), JSON.stringify(context.window.XJ_DATA));
writeFileSync(resolve(generated, 'credits.json'), JSON.stringify(context.window.XJ_CREDITS));
copyFileSync(resolve(source, 'visitor.css'), resolve(web, 'app/visitor.css'));
for (const name of readdirSync(resolve(source, 'assets'))) {
  if (/^\d+\.jpg$/.test(name)) copyFileSync(resolve(source, 'assets', name), resolve(to, name));
}
