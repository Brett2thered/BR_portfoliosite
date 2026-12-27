import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { load } from 'cheerio';

const { origin, pages } = JSON.parse(await readFile(new URL('../data/seo-pages.json', import.meta.url)));
const base = new URL(process.argv[2] || origin).origin;
const read = async (path, accept, status = 200) => {
  const response = await fetch(base + path, {
    redirect: 'manual', headers: { Accept: accept }, signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, status, path + ' ' + accept);
  if (status === 200) assert.ok(response.headers.get('content-type')?.startsWith(accept), path + ' expected ' + accept);
  return response;
};
const xml = load(await (await read('/sitemap.xml', 'application/xml')).text(), { xml: true });
const listed = xml('url > loc').map((_, node) => xml(node).text()).get().sort();
const published = pages.filter(page => !['archive', 'alias'].includes(page.kind));
const pathOf = page => page.slug === 'index' ? '/' : '/' + page.slug;
assert.deepEqual(listed, published.map(page => origin + pathOf(page)).sort(), 'Sitemap must match the public catalog');

const failures = [];
for (const page of published) {
  const path = pathOf(page);
  try {
    const alternate = await read(path, 'text/markdown');
    assert.ok((await alternate.text()).includes('Canonical: ' + origin + path));
    const html = load(await (await read(path, 'text/html')).text());
    assert.equal(html('link[rel="canonical"]').attr('href'), origin + path);
    assert.equal(html('title').text(), page.title);
    assert.doesNotMatch(html('meta[name="robots"]').attr('content') || '', /noindex/i);
    const legacy = await read('/' + page.slug + '.html', 'text/html', 308);
    assert.equal(new URL(legacy.headers.get('location'), base).href, base + path);
    await legacy.arrayBuffer();
    console.log(path, 'OK');
  } catch (error) {
    console.error(path, error.message); failures.push(path + ' ' + error.message);
  }
}
for (const file of ['/robots.txt', '/llms.txt', '/llms-full.txt']) {
  const text = await (await read(file, 'text/plain')).text();
  assert.ok(text.includes(origin + '/'), file);
}
assert.deepEqual(failures, []);
console.log(base, published.length, 'pages passed, including Markdown, canonicals, legacy redirects and discovery files');
