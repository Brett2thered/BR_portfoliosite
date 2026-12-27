import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { load } from 'cheerio';

const base = process.argv[2] || 'http://127.0.0.1:4173';
const { pages, origin, alternateHosts } = JSON.parse(await readFile(new URL('../data/seo-pages.json', import.meta.url), 'utf8'));
const fetchLocal = (path, options = {}) => fetch(base + path, { redirect: 'manual', ...options });
const pathOf = (p) => p.slug === 'index' ? '/' : '/' + p.slug;
const internalTargets = new Set();
for (const page of pages.filter((p) => !['archive', 'alias'].includes(p.kind))) {
  const path = pathOf(page), response = await fetchLocal(path);
  assert.equal(response.status, 200, `${path}: no redirect or missing canonical`);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  assert.match(response.headers.get('vary'), /Accept/i);
  assert.match(response.headers.get('link'), /rel="alternate"; type="text\/markdown"/);
  const html = await response.text(), $ = load(html);
  assert.equal($('link[rel="canonical"]').attr('href'), origin + path);
  assert.equal($('title').text(), page.title);
  for (const el of $('a[href]').toArray()) {
    const href = $(el).attr('href');
    const target = new URL(href, origin + path);
    if (target.origin === origin) internalTargets.add(target.pathname + target.search);
  }
  const legacy = await fetchLocal(`/${page.slug}.html?preview=seo&source=test`);
  assert.equal(legacy.status, 308);
  assert.equal(legacy.headers.get('location'), `${path}?preview=seo&source=test`);
  if (path !== '/') {
    const slash = await fetchLocal(path + '/');
    assert.equal(slash.status, 308); assert.equal(slash.headers.get('location'), path);
  }
  const md = await fetchLocal(path, { headers: { Accept: 'text/markdown' } });
  assert.equal(md.status, 200);
  assert.match(md.headers.get('content-type'), /^text\/markdown; charset=utf-8$/);
  assert.ok(Number(md.headers.get('x-markdown-tokens')) > 0);
  const text = await md.text();
  assert.ok(text.includes(origin + path));
  const direct = await fetchLocal(`/${page.slug}.md`);
  assert.match(direct.headers.get('content-type'), /^text\/markdown/);
  assert.equal(await direct.text(), text, `${path}: one source for both Markdown URLs`);
  const stored = await fetchLocal(`/markdown/${page.slug}.md`);
  assert.match(stored.headers.get('content-type'), /^text\/markdown/);
  assert.equal(await stored.text(), text);
  for (const accept of ['*/*', 'text/html', 'text/markdown;q=0', 'text/html, text/markdown;q=0.000']) {
    const ordinary = await fetchLocal(path, { headers: { Accept: accept } });
    assert.match(ordinary.headers.get('content-type'), /^text\/html/, `${path}: ${accept}`);
    await ordinary.arrayBuffer();
  }
  for (const accept of ['text/markdown;q=0.5', 'text/markdown;q=1.0, text/html;q=0.5']) {
    const negotiated = await fetchLocal(path, { headers: { Accept: accept } });
    assert.match(negotiated.headers.get('content-type'), /^text\/markdown/, `${path}: ${accept}`);
    await negotiated.arrayBuffer();
  }
  console.log(`${path}: HTML, legacy/slash redirects, Markdown, discovery headers, and q=0 passed`);
}

for (const target of internalTargets) {
  const result = await fetch(base + target, { method: 'HEAD' });
  assert.equal(result.status, 200, `Internal link target ${target}`);
}
for (const page of pages.filter((p) => p.kind === 'archive')) {
  const r = await fetchLocal(pathOf(page));
  assert.equal(r.status, 200); assert.match(r.headers.get('x-robots-tag'), /noindex/);
  assert.match(await r.text(), /name="robots" content="noindex, follow"/);
}
const prototype = await fetchLocal('/prototypes/medicare/');
assert.equal(prototype.status, 200);
assert.match(prototype.headers.get('x-robots-tag') || '', /noindex/, 'prototype is usable but not a standalone search result');
await prototype.arrayBuffer();
for (const path of ['/robots.txt', '/llms.txt', '/llms-full.txt']) {
  const r = await fetchLocal(path); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /^text\/plain/); await r.arrayBuffer();
}
const sitemap = await fetchLocal('/sitemap.xml');
assert.equal(sitemap.status, 200); assert.match(sitemap.headers.get('content-type'), /^application\/xml/); await sitemap.arrayBuffer();
for (const path of ['/missing-project', '/missing-project.md', '/missing-image.png']) assert.equal((await fetchLocal(path)).status, 404);
const head = await fetchLocal('/medicare', { method: 'HEAD' }); assert.equal(head.status, 200); assert.equal(await head.text(), '');
const range = await fetchLocal('/assets/anchor-maps-loop.mp4', { headers: { Range: 'bytes=0-127' } });
assert.equal(range.status, 206); assert.equal((await range.arrayBuffer()).byteLength, 128);
assert.match(range.headers.get('content-range'), /^bytes 0-127\//);

function withHost(host, path = '/medicare?from=alternate') {
  return new Promise((resolve, reject) => {
    const req = http.get(base + path, { headers: { Host: host } }, (r) => { r.resume(); r.on('end', () => resolve({ status: r.statusCode, location: r.headers.location })); });
    req.on('error', reject);
  });
}
for (const host of alternateHosts) {
  for (const path of ['/?from=alternate', '/medicare?from=alternate', '/medicare/?from=alternate', '/prototypes/medicare/?from=alternate']) {
    const r = await withHost(host, path); assert.equal(r.status, 308); assert.equal(r.location, origin + path);
  }
}
for (const path of ['/arya-2', '/arya-2.html', '/arya-2/']) {
  const r = await fetchLocal(path + '?from=old'); assert.equal(r.status, 308); assert.equal(r.headers.get('location'), '/arya?from=old');
}
for (const host of ['preview.example.com', 'localhost', 'brettredXcom']) assert.equal((await withHost(host)).status, 200, 'do not redirect arbitrary or preview hosts');
console.log(`All ${pages.filter((p) => !['archive', 'alias'].includes(p.kind)).length} public routes and ${internalTargets.size} internal targets passed; crawl files, archives, aliases, domain/query redirects, HEAD, 404s and video ranges passed.`);
