import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { load } from 'cheerio';
import { getTransformedRoutes } from '@vercel/routing-utils';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const origin = 'https://www.brett.red';
const publicSlugs = ['index', 'about', 'ai-product-design', 'anchormaps', 'anthem', 'arya', 'calendly', 'design-engineering', 'doc-ai', 'fb', 'intel', 'layer1', 'levels', 'medicare', 'mindos', 'navdy', 'orbi', 'triton-submarines'];
const archives = ['old-home', 'page', 'page-2'];
const production = JSON.parse(await read('vercel.json'));
const config = JSON.parse(await read('data/seo-routing.json').catch(() => JSON.stringify(production)));

test('production Markdown rewrites precede filesystem resolution, including the homepage', () => {
  const compiled = getTransformedRoutes(production);
  assert.equal(compiled.error, null);
  const files = compiled.routes.findIndex((r) => r.handle === 'filesystem');
  const markdown = compiled.routes.findIndex((r) => r.dest === '/markdown/index.md');
  assert.ok(markdown >= 0 && markdown < files, 'homepage Markdown must run before index.html filesystem hit');
  const host = compiled.routes.find((r) => r.has?.some((h) => h.type === 'host' && h.value === 'www.brettred.com'));
  for (const path of ['/', '/medicare', '/medicare/', '/prototypes/medicare/']) assert.ok(new RegExp(host.src).test(path), `host redirect matches ${path}`);
  const prototype = compiled.routes.find((r) => r.headers?.['X-Robots-Tag'] && new RegExp(r.src).test('/prototypes/medicare/'));
  assert.ok(prototype, 'production prototype header matches the real slash-terminated iframe URL');
});

test('all public pages have unique metadata, one H1 and resolved identity', async () => {
  const titles = new Set(), descriptions = new Set();
  for (const slug of publicSlugs) {
    const $ = load(await read(`export/${slug}.html`));
    const path = slug === 'index' ? '/' : `/${slug}`;
    assert.equal($('link[rel="canonical"]').attr('href'), origin + path, `${slug}: absolute canonical`);
    assert.equal($('h1').length, 1, `${slug}: exactly one H1`);
    const title = $('title').text(), description = $('meta[name="description"]').attr('content');
    assert.ok(title.includes('Brett Red') && title.length > 15, `${slug}: descriptive title`);
    assert.ok(description?.length >= 80, `${slug}: useful description`);
    assert.ok(!titles.has(title) && !descriptions.has(description), `${slug}: unique metadata`);
    titles.add(title); descriptions.add(description);
    assert.equal($('meta[property="og:url"]').attr('content'), origin + path);
    assert.equal($('meta[property="og:title"]').attr('content'), title);
    assert.equal($('meta[name="twitter:title"]').attr('content'), title);
    assert.ok(!$('meta[name="robots"]').attr('content')?.includes('noindex'));
    const schemas = $('script[type="application/ld+json"]').toArray().flatMap((el) => {
      const data = JSON.parse($(el).text()); return data['@graph'] || [data];
    });
    assert.ok(schemas.some((s) => s['@type'] === 'Person' && s['@id'] === origin + '/#person'), `${slug}: person definition`);
    assert.ok(schemas.some((s) => ['WebPage', 'ProfilePage'].includes(s['@type']) && s.url === origin + path), `${slug}: page schema`);
    assert.equal($('link[rel="alternate"][type="text/markdown"]').attr('href'), origin + (slug === 'index' ? '/index.md' : `/${slug}.md`));
  }
});

test('crawl rules allow public assets and distinguish search from training', async () => {
  const robots = await read('export/robots.txt');
  assert.ok(!/Disallow:\s*\/assets\//i.test(robots), 'project media must remain crawlable');
  assert.match(robots, /User-agent: OAI-SearchBot\nAllow: \//);
  assert.match(robots, /User-agent: GPTBot\nDisallow: \//);
  assert.match(robots, /Sitemap: https:\/\/www\.brett\.red\/sitemap.xml/);
});

test('sitemap includes only public canonicals, and every URL has a deployed route', async () => {
  const xml = await read('export/sitemap.xml');
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.equal(urls.length, publicSlugs.length);
  assert.equal(new Set(urls).size, urls.length);
  for (const slug of publicSlugs) {
    const path = slug === 'index' ? '/' : `/${slug}`;
    assert.ok(urls.includes(origin + path), slug);
    assert.ok(path === '/' || config.rewrites.some((r) => r.source === path && r.destination === `/${slug}.html` && !r.has), `${path}: clean route`);
    assert.ok(config.redirects?.some((r) => r.source === `/${slug}.html` && r.destination === path && r.permanent), `${slug}: legacy redirect`);
  }
  for (const slug of archives) {
    const $ = load(await read(`export/${slug}.html`));
    assert.match($('meta[name="robots"]').attr('content') || '', /noindex/);
    assert.ok(!urls.includes(origin + '/' + slug));
  }
});

test('Markdown discovery reflects actual page content, with typed static rewrites', async () => {
  const llms = await read('export/llms.txt');
  for (const slug of publicSlugs) {
    const path = slug === 'index' ? '/' : `/${slug}`;
    const md = await read(`export/markdown/${slug}.md`);
    assert.ok(md.includes(origin + path));
    assert.match(md, /^# /m);
    assert.ok(md.length > 250);
    assert.ok(!md.includes('<script') && !md.includes('data-framer'));
    assert.ok(llms.includes(origin + path), `${slug}: discovery entry`);
    assert.ok(config.rewrites.some((r) => r.source === path && r.has?.some((h) => h.key === 'accept') && r.destination === `/markdown/${slug}.md`));
    assert.ok(config.headers.some((r) => r.source === `/markdown/${slug}.md` && r.headers.some((h) => h.key === 'Content-Type' && h.value.startsWith('text/markdown'))));
  }
  assert.match(await read('export/markdown/medicare.md'), /I cut Medicare signup from 35 steps to 5/);
  assert.match(await read('export/markdown/fb.md'), /Sequoia/);
  assert.ok(!(await read('export/llms-full.txt')).includes('<script'));
});

test('Hello card stays link-free while crawlers can discover expertise pages', async () => {
  const $ = load(await read('export/index.html'));
  const intro = $('[data-framer-name="Text Card"]');
  assert.equal(intro.find('a, nav').length, 0, 'No discovery links in the Hello card');
  assert.equal($('.br-discovery-nav').length, 0);
  const sitemap = await read('export/sitemap.xml');
  const index = await read('export/llms.txt');
  for (const path of ['/about', '/ai-product-design', '/design-engineering']) {
    assert.ok(sitemap.includes(`<loc>${origin}${path}</loc>`), `${path}: sitemap discovery`);
    assert.ok(index.includes(origin + path), `${path}: agent index discovery`);
  }
  assert.equal($('.framer-14b0jhc').length, 0, 'remove obsolete hidden claims');
  const about = load(await read('export/about.html'));
  assert.equal(about('#selected-work').length, 1);
  for (const slug of ['ai-product-design', 'design-engineering', 'anchormaps', 'levels']) {
    assert.ok(about(`a[href="/${slug}"]`).length, `${slug}: visible discovery link`);
  }
  const md = await read('export/markdown/index.md');
  for (const name of ['1PRM AI', 'Cloud People', 'Doc.ai', 'Facebook Building 8', 'Anchor Maps']) assert.ok(md.includes(name), name);
  const full = await read('export/llms-full.txt');
  assert.doesNotMatch(full, /\$(?:159\.9|61\.4|22\.8)\s*m/i);
  assert.match(full, /\$127\.7 million/);
});

test('known alternate hosts permanently redirect without redirecting preview hosts', () => {
  for (const host of ['brettred.com', 'www.brettred.com', 'brett.red']) {
    assert.ok(config.redirects?.some((r) => r.has?.some((h) => h.type === 'host' && h.value === host) && r.destination === origin + '/:path' && r.permanent), host);
  }
});

test('public pages do not attribute the portfolio to Framer or advertise placeholder contact profiles', async () => {
  for (const slug of publicSlugs) {
    const $ = load(await read(`export/${slug}.html`));
    assert.equal($('a[href="mailto:email@email.com"], a[href="https://www.instagram.com/"], a[href="https://www.twitter.com/"]').length, 0, `${slug}: real portfolio links instead of template profiles`);
    assert.ok(!$('body').text().includes('© Framer Inc. 2023'), `${slug}: correct portfolio ownership`);
  }
});

test('every top-level HTML export has an explicit public/archive catalog decision', async () => {
  const files = (await readdir(new URL('export/', root))).filter((f) => f.endsWith('.html')).sort();
  assert.deepEqual(files, [...publicSlugs, ...archives, 'arya-2'].map((s) => s + '.html').sort());
});
