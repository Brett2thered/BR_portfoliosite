import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { load } from 'cheerio';

const siteRoot = new URL('../', import.meta.url).pathname;
const exportDir = join(siteRoot, 'export');
const sitemapPath = join(exportDir, 'sitemap.xml');
const catalog = JSON.parse(await readFile(join(siteRoot, 'data/seo-pages.json'), 'utf8'));
const origin = catalog.origin;

const escapeXml = (value) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;'
})[character]);

const htmlFiles = (await readdir(exportDir))
  .filter((file) => file.endsWith('.html'))
  .sort();

const urls = new Set();
for (const file of htmlFiles) {
  const html = await readFile(join(exportDir, file), 'utf8');
  const $ = load(html);
  const record = catalog.pages.find((page) => file === `${page.slug}.html`);
  if (!record) throw new Error(`Unclassified HTML page: ${file}`);
  if (/noindex/i.test($('meta[name="robots"]').attr('content') || '')) continue;
  if (record.kind === 'archive') throw new Error(`Archive is missing noindex: ${file}`);
  const canonical = $('link[rel="canonical"]');
  if (canonical.length !== 1) throw new Error(`Expected one canonical in ${file}`);
  const url = canonical.attr('href');

  if (!url) {
    throw new Error(`Missing canonical URL metadata in ${file}`);
  }
  if (new URL(url).origin !== origin) {
    throw new Error(`Canonical URL in ${file} is outside ${origin}: ${url}`);
  }
  const expected = origin + (record.slug === 'index' ? '/' : `/${record.slug}`);
  if (url !== expected) throw new Error(`Unexpected canonical in ${file}: ${url}`);
  if (urls.has(url)) throw new Error(`Duplicate canonical in ${file}: ${url}`);
  urls.add(url);
}

const entries = [...urls]
  .sort()
  .map((url) => `  <url><loc>${escapeXml(url)}</loc></url>`)
  .join('\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;

await mkdir(dirname(sitemapPath), { recursive: true });
await writeFile(sitemapPath, sitemap, 'utf8');
