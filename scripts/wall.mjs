// Client-only anti-adblock wall (FerranSalguero/admin#406). No dependencies.
//   GN_WALL=1 node scripts/wall.mjs [--root <dir>]
// Without GN_WALL=1 it touches nothing. With it: copies the 4 client files of ../wall into
// <root>/gn-wall/ and rewrites the HTML (drops gn-ads.js and gn-paywall.js, adds standalone.js).
// Idempotent. Revert = `git revert` of the commit that ran it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HTML_FILES = ['index.html', 'legal.html', 'privacy.html'];
const SNIPPET =
  '<script type="module" src="/gn-wall/standalone.js" data-gn-wall data-app-id="worthit" data-ad-client="ca-pub-2992269112655291"></script>';

const OLD_LOADERS = [
  // gn-ads.js with its comment, the wall comment + gn-paywall.js, and any direct AdSense tag
  /[ \t]*<!-- AdSense loaded via shared[^>]*-->\r?\n/g,
  /[ \t]*<script[^>]*gn-ads\.js[^>]*><\/script>\r?\n/g,
  /[ \t]*<!-- Anti-adblock wall, right beside[\s\S]*?-->\r?\n/g,
  /[ \t]*<script[^>]*gn-paywall\.js[^>]*><\/script>\r?\n/g,
  /[ \t]*<script[^>]*pagead2\.googlesyndication\.com[^>]*><\/script>\r?\n/g,
];

export function rewriteHtml(html) {
  let out = html;
  for (const re of OLD_LOADERS) out = out.replace(re, '');
  if (out.includes('/gn-wall/standalone.js')) return out;
  // Standalone goes at the end of <body>, i.e. after app.js (ads are requested once the session is known).
  if (!/<\/body>/i.test(out)) throw new Error('no </body> found');
  return out.replace(/([ \t]*)<\/body>/i, `$1    ${SNIPPET}\n$1</body>`);
}

export async function applyWall(root, env = process.env) {
  if (env.GN_WALL !== '1') return { changed: false, files: [] };
  const wallDir = env.GN_WALL_DIR
    ? resolve(env.GN_WALL_DIR)
    : resolve(fileURLToPath(new URL('../../wall', import.meta.url)));
  const copyScript = join(wallDir, 'scripts', 'copy-client.mjs');
  if (!existsSync(copyScript)) throw new Error(`wall package not found: ${wallDir}`);
  const { copyWallClient } = await import(pathToFileURL(copyScript).href);
  const files = copyWallClient(join(root, 'gn-wall'));
  for (const name of HTML_FILES) {
    const file = join(root, name);
    const before = readFileSync(file, 'utf8');
    const after = rewriteHtml(before);
    if (after !== before) writeFileSync(file, after);
    files.push(file);
  }
  return { changed: true, files };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--root');
  const root = resolve(i > 0 ? process.argv[i + 1] : fileURLToPath(new URL('..', import.meta.url)));
  const res = await applyWall(root);
  if (!res.changed) console.log('wall: GN_WALL is not 1, nothing changed');
  else for (const f of res.files) console.log(`wall: ${f}`);
}
