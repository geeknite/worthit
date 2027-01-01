import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const script = join(repo, 'scripts', 'wall.mjs');
const HTML = ['index.html', 'legal.html', 'privacy.html'];

function tempCopy() {
  const dir = mkdtempSync(join(tmpdir(), 'worthit-wall-'));
  for (const f of [...HTML, 'app.js']) cpSync(join(repo, f), join(dir, f));
  return dir;
}
function run(dir, gn) {
  const env = { ...process.env };
  delete env.GN_WALL;
  if (gn !== undefined) env.GN_WALL = gn;
  return execFileSync(process.execPath, [script, '--root', dir], { env, encoding: 'utf8' });
}
const read = (d, f) => readFileSync(join(d, f), 'utf8');

for (const gn of [undefined, '0', 'true']) {
  test(`GN_WALL=${gn}: nothing changes`, () => {
    const dir = tempCopy();
    try {
      run(dir, gn);
      for (const f of HTML) assert.equal(read(dir, f), read(repo, f));
      assert.equal(existsSync(join(dir, 'gn-wall')), false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('GN_WALL=1: standalone present, no old loaders, idempotent', () => {
  const dir = tempCopy();
  try {
    run(dir, '1');
    for (const f of ['standalone.js', 'popup.js', 'detect.js', 'strings.js'])
      assert.ok(existsSync(join(dir, 'gn-wall', f)), f);
    for (const f of HTML) {
      const html = read(dir, f);
      assert.equal(html.match(/\/gn-wall\/standalone\.js/g).length, 1, f);
      assert.ok(html.indexOf('standalone.js') > html.indexOf('<body'), f);
      assert.doesNotMatch(html, /gn-ads\.js|gn-paywall\.js|googlesyndication|adsbygoogle\.js/, f);
      assert.match(html, /gn-analytics\.js/, 'analytics loader untouched');
    }
    const once = HTML.map((f) => read(dir, f));
    run(dir, '1');
    assert.deepEqual(HTML.map((f) => read(dir, f)), once);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
