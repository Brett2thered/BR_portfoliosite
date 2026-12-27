import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright';

const base = process.argv[2] || 'http://127.0.0.1:4173';
const output = process.argv[3] || '/private/tmp/br-seo-browser';
const { pages, origin } = JSON.parse(await readFile(new URL('../data/seo-pages.json', import.meta.url), 'utf8'));
const results = [];
await mkdir(output, { recursive: true });
for (const [engine, type] of Object.entries({ chromium, webkit })) {
  const browser = await type.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    // Keep QA out of analytics and make third-party video availability irrelevant
    // to testing first-party text, links, styles, and route responses.
    await context.route('**/*', (route) => {
      const host = new URL(route.request().url()).hostname;
      if (['127.0.0.1', 'localhost'].includes(host)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage(), errors = [], failedLocal = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (response) => { if (response.url().startsWith(base) && response.status() >= 400) failedLocal.push(`${response.status()} ${response.url()}`); });
    for (const width of [320, 420, 900, 1024, 1440, 2560, 3200]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__brTheme && document.querySelector('[data-br-id="1"]'));
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const intro = document.querySelector('[data-br-id="1"]');
        const rect = intro.getBoundingClientRect(), heading = intro.querySelector('h1');
        const headingRect = heading.getBoundingClientRect();
        // Measure the original paragraph in place, including on widths where the
        // legacy 335px text box overflows. Changing semantics must not move it.
        const paragraph = document.createElement('p');
        for (const { name, value } of heading.attributes) paragraph.setAttribute(name, value);
        paragraph.removeAttribute('data-br-seo-intro');
        paragraph.textContent = heading.textContent;
        heading.replaceWith(paragraph);
        const previous = paragraph.getBoundingClientRect();
        paragraph.replaceWith(heading);
        const unchanged = ['left', 'top', 'width', 'height'].every(key => previous[key] === headingRect[key]);
        const cards = [...document.querySelectorAll('[data-br-id]')].filter((c) => c.getBoundingClientRect().width && c.getBoundingClientRect().height);
        const footer = document.querySelector('[data-framer-name="v2/Footer"]').getBoundingClientRect();
        return { unchanged, overflow: document.documentElement.scrollWidth - innerWidth, h1Count: document.querySelectorAll('h1').length, cardCount: cards.length, headingFits: headingRect.left >= rect.left && headingRect.right <= rect.right + 1 && headingRect.bottom <= rect.bottom + 1, footerLast: cards.every((c) => c.getBoundingClientRect().bottom <= footer.top + 1), introLinks: intro.querySelectorAll('a, nav').length };
      });
      assert.equal(layout.h1Count, 1); assert.equal(layout.cardCount, 28);
      assert.ok(layout.unchanged && layout.footerLast, `${engine}/${width}: same intro geometry and Thank You last`);
      if (!layout.headingFits) {
        assert.ok([320, 1024].includes(width), `${engine}/${width}: unexpected intro overflow`);
        console.warn(`${engine}/${width}: existing intro overflow also present in the original paragraph`);
      }
      assert.ok(layout.overflow <= 1, `${engine}/${width}: no horizontal overflow`);
      assert.equal(layout.introLinks, 0, `${engine}/${width}: Hello card has no links`);
      await page.screenshot({ path: join(output, `${engine}-home-${width}.png`) });
      results.push({ engine, width, ...layout });
      console.log(`${engine} ${width}: link-free Hello card geometry unchanged; 28 cards; Thank You last`);
    }
    for (const entry of pages.filter((p) => !['archive', 'alias'].includes(p.kind) && p.slug !== 'index')) {
      const path = '/' + entry.slug;
      const response = await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      assert.equal(await page.title(), entry.title);
      assert.equal(await page.locator('h1').count(), 1);
      for (const width of [420, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        // The original Layer1 mobile template shows the overview instead of a title.
        if (entry.slug === 'layer1' && width === 420) {
          assert.match(await page.locator('body').innerText(), /Layer1 stores a record/);
          continue;
        }
        assert.ok(await page.locator('h1').isVisible(), `${path}/${width}: H1 is visible, not just present in hidden SSR markup`);
      }
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), origin + path);
      const description = await page.locator('meta[name="description"]').getAttribute('content');
      assert.equal(description, entry.description);
      if (entry.slug === 'navdy') {
        assert.equal(await page.locator('h1').innerText(), 'Navdy');
        assert.ok(await page.locator('iframe[src*="www.loom.com/embed/"]').isVisible());
      } else {
        assert.ok((await page.locator('body').innerText()).trim().length > 10, path);
      }
      if (['about', 'medicare', 'ai-product-design', 'design-engineering'].includes(entry.slug)) {
        for (const width of [420, 1440]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.evaluate(() => document.fonts.ready);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path}/${width}: no overflow`);
          await page.screenshot({ path: join(output, `${engine}-${entry.slug}-${width}.png`) });
        }
      }
    }
    const sitemap = await (await context.request.get(base + '/sitemap.xml')).text();
    assert.ok(sitemap.includes(`<loc>${origin}/about</loc>`));
    await page.goto(base + '/about', { waitUntil: 'domcontentloaded' });
    await page.locator('a[href="/ai-product-design"]').first().click();
    await page.waitForURL(base + '/ai-product-design');
    await page.locator('a[href="/medicare"]').first().click();
    await page.waitForURL(base + '/medicare');
    assert.match(await page.locator('.project-overview').first().innerText(), /National Design Studio/);
    await page.goto(base + '/fb.html?preview=seo');
    assert.equal(new URL(page.url()).pathname, '/fb');
    assert.equal(new URL(page.url()).search, '?preview=seo');
    assert.deepEqual(failedLocal, [], `${engine}: no failing first-party asset requests`);
    assert.deepEqual(errors, [], `${engine}: no uncaught page errors`);
    await context.close();

    const nojs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 420, height: 900 } });
    await nojs.route('**/*', (route) => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const fallback = await nojs.newPage();
    await fallback.goto(base + '/', { waitUntil: 'domcontentloaded' });
    assert.ok(await fallback.locator('h1').isVisible());
    assert.equal(await fallback.locator('[data-framer-name="Text Card"] a, [data-framer-name="Text Card"] nav').count(), 0);
    await fallback.goto(base + '/medicare', { waitUntil: 'domcontentloaded' });
    assert.ok(await fallback.locator('h1').isVisible());
    assert.match(await fallback.locator('.project-overview').first().innerText(), /35 steps to 5/);
    await nojs.close();
    console.log(`${engine}: all public pages, mobile/desktop content, sitemap discovery, link-free Hello, legacy links, no-JS content, console and local network passed`);
  } finally { await browser.close(); }
}
await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2));
