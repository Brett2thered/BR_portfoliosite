import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { load } from 'cheerio';
import TurndownService from 'turndown';
import { getTransformedRoutes } from '@vercel/routing-utils';

const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('data/seo-pages.json', root), 'utf8'));
const { origin, pages, alternateHosts } = catalog;
const isPublic = (page) => !['archive', 'alias'].includes(page.kind);
const publicPages = pages.filter(isPublic);
const pathOf = ({ slug }) => slug === 'index' ? '/' : `/${slug}`;
const markdownPath = ({ slug }) => `/${slug}.md`;
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const person = { '@type': 'Person', '@id': `${origin}/#person`, name: 'Brett Red', url: `${origin}/`, jobTitle: 'Product Design Leader and Design Engineer', description: pages.find((page) => page.kind === 'home').description,
  knowsAbout: ['AI product design', 'Healthcare UX', 'Design engineering', 'Spatial interfaces', 'Interactive prototyping'] };
const write = async (path, text) => {
  const url = new URL(path, root);
  const old = await readFile(url, 'utf8').catch(() => null);
  if (old !== text) await writeFile(url, text);
};

function cleanHref(href) {
  if (!href || /^(?:mailto:|tel:|javascript:|data:|#)/i.test(href)) return href;
  let url;
  try { url = new URL(href, origin + '/'); } catch { return href; }
  if (![new URL(origin).hostname, ...alternateHosts].includes(url.hostname)) return href;
  const page = pages.find((p) => [`/${p.slug}.html`, pathOf(p)].includes(url.pathname));
  if (!page) return href;
  return (page.aliasOf ? '/' + page.aliasOf : pathOf(page)) + url.search + url.hash;
}

function updateHead(html, page) {
  const path = page.aliasOf ? '/' + page.aliasOf : pathOf(page), canonical = origin + path;
  const before = load(html);
  const image = before('meta[property="og:image"]').attr('content');
  const imageUrl = new URL(image || '/assets/og-image.png', origin + '/').href;
  const pageSchema = { '@type': page.kind === 'profile' ? 'ProfilePage' : 'WebPage', '@id': `${canonical}#webpage`, name: page.title, description: page.description, url: canonical, mainEntity: { '@id': person['@id'] }, author: { '@id': person['@id'] }, isPartOf: { '@id': `${origin}/#website` }, inLanguage: 'en' };
  const graph = [person, { '@type': 'WebSite', '@id': `${origin}/#website`, name: 'Brett Red', url: origin + '/', publisher: { '@id': person['@id'] } }, pageSchema];
  if (page.kind === 'project') {
    const workId = `${canonical}#project`;
    pageSchema.mainEntity = { '@id': workId };
    graph.push({ '@type': 'CreativeWork', '@id': workId, name: page.title.replace(/ \| Brett Red$/, ''), description: page.description, url: canonical, creator: { '@id': person['@id'] } });
  }
  if (page.slug !== 'index') graph.push({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Brett Red', item: origin + '/' }, { '@type': 'ListItem', position: 2, name: page.title.replace(/ \| Brett Red$/, ''), item: canonical }] });
  const metadata = `<!-- br-seo:start -->
  <title>${escape(page.title)}</title>
  <meta name="description" content="${escape(page.description)}">
  <meta name="robots" content="${!isPublic(page) ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
  <link rel="canonical" href="${canonical}">
  <link rel="author" href="${origin}/about">
  <meta property="og:type" content="${page.kind === 'project' ? 'article' : 'website'}">
  <meta property="og:site_name" content="Brett Red">
  <meta property="og:title" content="${escape(page.title)}">
  <meta property="og:description" content="${escape(page.description)}">
  <meta property="og:url" content="${canonical}">
  ${imageUrl ? `<meta property="og:image" content="${escape(imageUrl)}">` : ''}
  <meta name="twitter:card" content="${imageUrl ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:title" content="${escape(page.title)}">
  <meta name="twitter:description" content="${escape(page.description)}">
  ${imageUrl ? `<meta name="twitter:image" content="${escape(imageUrl)}">` : ''}
  ${isPublic(page) ? `<link rel="alternate" type="text/markdown" href="${origin}${markdownPath(page)}" title="Markdown version">` : ''}
  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')}</script>
  <!-- br-seo:end -->`;
  let head = html.slice(0, html.indexOf('</head>'));
  const rest = html.slice(html.indexOf('</head>'));
  head = head.replace(/\s*<!-- br-seo:start -->[\s\S]*?<!-- br-seo:end -->/g, '')
    .replace(/\s*<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/\s*<meta\b(?=[^>]*(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+"))[^>]*>/gi, '')
    .replace(/\s*<link\b(?=[^>]*rel="(?:canonical|alternate|author)")[^>]*>/gi, '')
    .replace(/\s*<script\b[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '');
  return (head.trimEnd() + '\n  ' + metadata + '\n').replace(/[\t ]+$/gm, '') + rest;
}

function updateBody(html, page) {
  // Rewrite anchors only: never touch media paths, script contents or Framer data.
  html = html.replace(/<a\b[^>]*>/g, (tag) => tag.replace(/\bhref="([^"]*)"/, (_, href) => `href="${escape(cleanHref(href.replaceAll('&amp;', '&')))}"`));
  if (!isPublic(page)) return html;
  if (page.slug === 'calendly') html = html.replaceAll('href="/old-home"', 'href="/"');
  const templateLinks = [
    ['https://www.instagram.com/', '/about', 'Instagram', 'About Brett'],
    ['https://www.twitter.com/', '/about#selected-work', 'Twitter', 'Selected work'],
    ['mailto:email@email.com', '/calendly', 'Mail', 'Connect'],
  ];
  for (const [oldHref, href, oldLabel, label] of templateLinks) {
    html = html.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, (anchor) => anchor.includes(`href="${oldHref}"`)
      ? anchor.replace(`href="${oldHref}"`, `href="${href}"`).replace(new RegExp(`>${oldLabel}<`, 'g'), `>${label}<`)
      : anchor);
  }
  html = html.replaceAll('© Framer Inc. 2023', '© Brett Red');
  if (page.slug === 'index') {
    // Remove the legacy offscreen profile. Preserve the exact visible introduction.
    html = html.replace(/<div class="framer-14b0jhc"[^>]*>[\s\S]*?<\/div>/, '')
      .replace(/<p([^>]*class="framer-text"[^>]*)>(I’m Brett Red, a hands[ -]on product design leader[^<]*)<\/p>/,
        '<h1$1 data-br-seo-intro>$2</h1>');
    const labels = {
      'Anchor Player': 'Anchor Maps on the App Store',
      'Arya Works': 'Arya Works',
      'New Project': '1PRM AI',
      'Cloud People': 'Cloud People',
      'Meta': 'Facebook Building 8 — Sequoia prototype',
      'Doc.ai': 'Doc.ai — healthcare product design',
      'Levels': 'Levels Health — wearable interaction design',
    };
    html = html.replace(/<a\b[^>]*data-framer-name="([^"]+)"[^>]*>/g, (tag, name) =>
      labels[name] && !tag.includes('aria-label=') ? tag.slice(0, -1) + ` aria-label="${escape(labels[name])}">` : tag);
  }
  if (page.slug === 'about' && !html.includes('id="selected-work"')) {
    html = html.replace('<section class="section"><p class="section-label">Go deeper', '<section class="section" id="selected-work"><p class="section-label">Go deeper');
  }
  if (page.slug === 'navdy') html = html.replace('>Portfolio</h1>', '>Navdy</h1>');
  // Keep one document title; secondary legacy project headings become H2s.
  let first = true;
  html = html.replace(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/g, (tag, attrs, content) => {
    if (first) { first = false; return tag; }
    return `<h2${attrs}>${content}</h2>`;
  });
  if (!html.includes('<h1')) throw Error(`Missing visible H1 in ${page.slug}`);
  return html;
}

function toMarkdown(html, page) {
  const $ = load(html);
  $('script,style,canvas,svg,noscript,button,[aria-hidden="true"],iframe[src*="framer.com/edit"],.framer-14b0jhc,.br-ascii-loader,.br-card-skeleton').remove();
  $('[hidden], [style*="display: none"], [style*="display:none"]').remove();
  // Responsive duplicates and one-word chips are unhelpful without their card artwork.
  if (page.kind === 'home') {
    $('a[data-framer-name="Levels"]').slice(1).remove();
    $('a[aria-label]').each((_, el) => {
      const link = $(el);
      if (link.attr('data-framer-name') === 'Reference Card' || link.text().trim().length > 20) return;
      link.text(link.attr('aria-label')).wrap('<p></p>');
    });
  }
  $('.ledger-item b, .masthead a, .footer span').after(' ');
  $('blockquote cite').before(' — ');
  $('iframe').each((_, el) => {
    const src = $(el).attr('src'), title = $(el).attr('title') || (page.kind === 'contact' ? 'Schedule a call with Brett Red' : page.kind === 'home' ? 'Brett Red — introduction' : page.title.split(' — ')[0] + ' walkthrough');
    if (src && !src.startsWith('data:')) $(el).replaceWith(`<p><a href="${escape(new URL(src, origin + pathOf(page)).href)}">${escape(title)}</a></p>`);
    else $(el).remove();
  });
  $('video').each((_, el) => {
    const src = $(el).attr('src') || $(el).find('source').first().attr('src');
    const title = $(el).attr('aria-label') || 'Project animation';
    $(el).replaceWith(src ? `<p><a href="${escape(new URL(src, origin + pathOf(page)).href)}">${escape(title)}</a></p>` : '');
  });
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (/^javascript:/i.test(href)) { $(el).removeAttr('href'); return; }
    try { $(el).attr('href', new URL(href, origin + pathOf(page)).href); } catch { $(el).removeAttr('href'); }
  });
  $('img').each((_, el) => {
    const alt = $(el).attr('alt'), src = $(el).attr('src');
    if (!alt || !src || src.startsWith('data:')) $(el).remove();
    else $(el).replaceWith(`<p><a href="${escape(new URL(src, origin + pathOf(page)).href)}">Image: ${escape(alt)}</a></p>`);
  });
  const converter = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced' });
  const body = converter.turndown($('body').html()).replace(/\[\s*\]\([^)]+\)/g, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  return `# ${page.title.replace(/ \| Brett Red$/, '')}\n\n${page.description}\n\nCanonical: ${origin}${pathOf(page)}\n\n---\n\n${body}\n\n---\n\n[About Brett Red](${origin}/about) · [Selected work](${origin}/about#selected-work) · [Contact Brett](${origin}/calendly)\n`;
}

await mkdir(new URL('export/markdown/', root), { recursive: true });
const markdownBySlug = new Map();
for (const page of pages) {
  let html = await readFile(new URL(`export/${page.slug}.html`, root), 'utf8');
  html = updateBody(updateHead(html, page), page);
  await write(`export/${page.slug}.html`, html);
  if (isPublic(page)) {
    const markdown = toMarkdown(html, page);
    markdownBySlug.set(page.slug, markdown);
    await write(`export/markdown/${page.slug}.md`, markdown);
  } else if (page.aliasOf) {
    await write(`export/markdown/${page.slug}.md`, `# Arya Works has moved\n\nRead the complete case study at ${origin}/${page.aliasOf}.\n\nMarkdown: ${origin}/${page.aliasOf}.md\n`);
  }
}

await write('export/llms.txt', `# Brett Red\n\n> Product design leadership, AI product design, and design engineering.\n\nThe linked HTML and Markdown contain the same portfolio facts. Project demos and videos supplement the written case studies.\n\n## Pages\n\n${publicPages.map((p) => `- [${p.title}](${origin}${pathOf(p)}): ${p.description} [Markdown](${origin}${markdownPath(p)})`).join('\n')}\n\n## Complete text\n\n- [All public pages in Markdown](${origin}/llms-full.txt)\n- [XML sitemap](${origin}/sitemap.xml)\n\nPortfolio claims are first-party accounts unless a page links to independent evidence. Medicare is a portfolio prototype, not a government or enrollment service.\n`);
await write('export/llms-full.txt', publicPages.map((p) => markdownBySlug.get(p.slug)).join('\n\n---\n\n'));

await write('export/robots.txt', `# Public pages and rendering resources are crawlable.\nUser-agent: *\nAllow: /\nDisallow: /index.html.bak\nDisallow: /index.html.prehover\n\n# Search/retrieval is allowed independently of model training.\nUser-agent: OAI-SearchBot\nAllow: /\nDisallow: /index.html.bak\nDisallow: /index.html.prehover\n\nUser-agent: Claude-SearchBot\nUser-agent: Claude-User\nAllow: /\nDisallow: /index.html.bak\nDisallow: /index.html.prehover\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /\n\nSitemap: ${origin}/sitemap.xml\n\n# Content usage preferences; support varies between crawlers.\nContent-Signal: ai-train=no, search=yes, ai-input=yes\n`);

// Static alternatives need no function, account, API key or runtime HTML conversion.
// q=0 explicitly opts out. Wildcard Accept values retain normal browser HTML.
const acceptMarkdown = '(?:^|.*,\\s*)text/markdown(?:\\s*;\\s*q=(?:1(?:\\.0{1,3})?|0\\.(?:[1-9][0-9]{0,2}|0[1-9][0-9]?|00[1-9])))?\\s*(?:,.*)?$';
const hasMarkdown = [{ type: 'header', key: 'accept', value: acceptMarkdown }];
const typedMarkdown = (p) => [
  { key: 'Content-Type', value: 'text/markdown; charset=utf-8' },
  { key: 'X-Markdown-Tokens', value: String(Math.ceil(markdownBySlug.get(p.slug).length / 4)) },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
];
const config = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  buildCommand: 'npm run build', outputDirectory: 'export',
  redirects: [
    ...['/index.html.bak', '/index.html.prehover'].map((source) => ({ source, destination: '/', permanent: true })),
    ...alternateHosts.map((host) => ({ source: '/:path(.*)', has: [{ type: 'host', value: host }], destination: origin + '/:path', permanent: true })),
    { source: '/api/home-markdown', destination: '/index.md', permanent: true },
    ...pages.filter((p) => p.kind === 'alias').flatMap((p) => [pathOf(p), `/${p.slug}.html`, `/${p.slug}/`].map((source) => ({ source, destination: '/' + p.aliasOf, permanent: true }))),
    ...pages.filter((p) => p.kind === 'alias').flatMap((p) => [`/${p.slug}.md`, `/markdown/${p.slug}.md`].map((source) => ({ source, destination: '/' + p.aliasOf + '.md', permanent: true }))),
    ...publicPages.flatMap((p) => [{ source: `/${p.slug}.html`, destination: pathOf(p), permanent: true }, ...(p.slug === 'index' ? [] : [{ source: `/${p.slug}/`, destination: pathOf(p), permanent: true }])]),
  ],
  headers: [
    ...publicPages.flatMap((p) => [
      { source: pathOf(p), headers: [{ key: 'Vary', value: 'Accept' }, { key: 'Link', value: `<${markdownPath(p)}>; rel="alternate"; type="text/markdown", </sitemap.xml>; rel="index"; type="application/xml", </llms.txt>; rel="describedby"; type="text/plain"` }] },
      { source: pathOf(p), has: hasMarkdown, headers: typedMarkdown(p) },
      { source: markdownPath(p), headers: typedMarkdown(p) },
      { source: `/markdown/${p.slug}.md`, headers: typedMarkdown(p) },
    ]),
    ...pages.filter((p) => p.kind === 'archive').flatMap((p) => [pathOf(p), `/${p.slug}.html`].map((source) => ({ source, headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }] }))),
    ...['/llms.txt', '/llms-full.txt', '/robots.txt'].map((source) => ({ source, headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] })),
    { source: '/sitemap.xml', headers: [{ key: 'Content-Type', value: 'application/xml; charset=utf-8' }] },
    { source: '/prototypes/:path(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }] },
  ],
  rewrites: [
    ...publicPages.map((p) => ({ source: pathOf(p), has: hasMarkdown, destination: `/markdown/${p.slug}.md` })),
    ...publicPages.map((p) => ({ source: markdownPath(p), destination: `/markdown/${p.slug}.md` })),
    ...pages.filter((p) => p.slug !== 'index' && p.kind !== 'alias').map((p) => ({ source: pathOf(p), destination: `/${p.slug}.html` })),
  ],
};
const validated = getTransformedRoutes(config);
if (validated.error) throw Error(`Invalid Vercel routing: ${JSON.stringify(validated.error)}`);
// Vercel's high-level rewrites run AFTER filesystem hits. Move all these
// deliberately exact static rewrites before filesystem so '/' negotiation
// cannot be bypassed by index.html. The preview executes this same route list.
const routes = [...validated.routes.filter((route) => route.handle !== 'filesystem'), { handle: 'filesystem' }];
await write('data/seo-routing.json', JSON.stringify(config, null, 2) + '\n');
await write('vercel.json', JSON.stringify({ $schema: config.$schema, buildCommand: config.buildCommand, outputDirectory: config.outputDirectory, routes }, null, 2) + '\n');
console.log(`SEO built: ${publicPages.length} public pages, 3 noindex archives, consolidated Arya alias, static Markdown and ordered discovery routes.`);
