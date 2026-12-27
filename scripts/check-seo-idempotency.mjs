import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
async function fingerprint() {
  const html = (await readdir(new URL('export/', root))).filter((f) => f.endsWith('.html')).sort().map((f) => 'export/' + f);
  const md = (await readdir(new URL('export/markdown/', root))).sort().map((f) => 'export/markdown/' + f);
  const paths = [...html, ...md, 'export/robots.txt', 'export/sitemap.xml', 'export/llms.txt', 'export/llms-full.txt', 'vercel.json', 'data/seo-routing.json'];
  const hash = createHash('sha256');
  for (const path of paths) { hash.update(path); hash.update(await readFile(new URL(path, root))); }
  return hash.digest('hex');
}
execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'pipe' });
const before = await fingerprint();
execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'pipe' });
const after = await fingerprint();
assert.equal(after, before, 'Two publish builds must produce byte-identical HTML, Markdown, routing, and discovery files');
console.log(`Idempotent publish build passed: ${after}`);
