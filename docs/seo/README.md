# SEO and agent discovery

## Source of truth

`data/seo-pages.json` owns the primary origin (`https://www.brett.red`), alternate hosts, page titles/descriptions, and public/archive/alias classification. There are 18 public top-level pages, three retained noindex archives, and the old `/arya-2` presentation consolidated into `/arya`. No project source is deleted.

Run `npm run build` before publishing. It regenerates metadata, identity/page/project JSON-LD, canonical links, plain-text crawl rules, Markdown alternatives, `llms.txt`, `llms-full.txt`, Vercel routes, and the canonical sitemap. SEO regression tests run as part of the build. New top-level HTML files must receive a deliberate catalog classification; the sitemap build rejects unknown pages, duplicate canonicals, and unexpected origins.

The homepage Hello card intentionally has **no navigation links**. Discovery is through robots.txt → sitemap.xml, Link response headers, the agent-readable indexes, and the existing About/project pages. Do not add hidden SEO copy or restore navigation inside the Hello card during publishing. These pages remain public and serve the same content to people and agents.

Markdown is derived from each HTML page, not maintained as a separate summary. Scripts, styles, decorative loaders, hidden content, and Framer editor embeds are removed; project prose and useful media/demo links remain. No fabricated transcript, date, client result, Apple role, award, or endorsement is added.

## URLs and response behavior

- Public paths use clean URLs, for example `/medicare` and `/design-engineering`.
- Old public `.html` paths permanently redirect to their canonical clean paths, preserving queries.
- Known alternate hosts (`brettred.com`, `www.brettred.com`, `brett.red`) permanently redirect to `www.brett.red`, including root and slash-terminated paths. Preview domains and localhost do not redirect.
- Browser/default requests receive HTML. Explicit `Accept: text/markdown` requests receive the generated Markdown, with `Vary: Accept`, `Content-Type: text/markdown`, and an estimated `X-Markdown-Tokens` value (not an exact model tokenizer count). `q=0` is not opted in. The explicit media type, optionally with q, is supported; use the stable `.md` URL for other negotiation preferences.
- Stable alternatives are `/index.md`, `/medicare.md`, etc. The response Link header and HTML alternate links advertise them. `/llms.txt` indexes the public pages; `/llms-full.txt` combines their text. Neither is a promise of ranking or inclusion in AI answers.
- Public media, scripts, and styles are crawlable. OAI-SearchBot and Claude search/user bots are allowed; GPTBot, ClaudeBot and Google-Extended are disallowed for model-training use, consistent with the existing `ai-train=no` preference. robots.txt and Content Signals are voluntary crawler instructions, not access control.
- The old `/api/home-markdown` endpoint redirects to `/index.md`; no function is needed for primary negotiation.
- `old-home`, `page`, `page-2`, and the standalone Medicare prototype are noindex; they remain usable. This does not hide them from people or secure their contents.

## Preview and checks

```sh
npm run build
npm run preview
npm run test:seo
npm run test:seo-http
npm run test:seo-browser
npm run test:seo-idempotency
npm run test:spacing
npm run test:stats
npm run test:anthem
npm run test:intel
npm run test:medicare
npm run test:medicare-hover
npm run test:medicare-timeline
```

The preview at `http://127.0.0.1:4173/` executes the same compiled, ordered `routes` array written to `vercel.json` and serves real static files, including HEAD and byte ranges for video. This is not a deployed Vercel environment. The build validates configuration with Vercel’s own routing compiler. It writes the high-level generated routing specification to `data/seo-routing.json` for inspection, then places exact negotiation rewrites before filesystem resolution in the production route list. This ordering matters: high-level Vercel `rewrites` otherwise run after the homepage’s index.html filesystem hit. Root and trailing-slash regex behavior are explicitly tested. `@vercel/routing-utils` uses a narrowly scoped `path-to-regexp@6.3.0` security override; recheck `npm audit` when updating it.

Browser SEO screenshots and measurements default to `/private/tmp/br-seo-browser/`. Chromium and WebKit cover homepage layouts at 320, 420, 900, 1024, 1440, 2560 and 3200px, all public pages, visible navigation, legacy links, JavaScript-free reading, and first-party console/network failures. Third-party analytics and embeds are blocked in that suite to avoid polluting analytics and to isolate first-party correctness; the existing project-specific suites test embedded interactions separately.

## After deploying

1. Run `npm run test:seo-live` to check the published sitemap, metadata, redirects and Markdown. Check the actual production host, all sitemap URLs, HTML/Markdown response headers, redirects, and CDN cache separation again. Local preview checks do not prove a live deployment has those rules.
2. Verify the canonical domain in Google Search Console and Bing Webmaster Tools. Submit `/sitemap.xml`; inspect the homepage and priority case studies. Record selected canonicals, index coverage, queries/impressions/clicks and crawl failures. No verification tokens or account ownership are invented here.
3. In the existing GA4 property `G-E9WKM6FF0H`, report organic and identifiable AI referral sessions alongside contact/scheduling conversions. Referral data is incomplete for some AI visits. Search Console reports Google AI-feature traffic within overall Web performance, not a complete separate AI-visibility metric.
4. Add edited transcripts/captions once the actual video narration is available. Publish VideoObject metadata only when the real thumbnail, upload date, title and embed/content URLs can be verified; do not guess required dates.
5. Review the older case-study prose with Brett for exact roles, dates, team contributions, and evidence behind outcomes. The duplicate `/arya-2` presentation now redirects to `/arya` and is not separately indexed or advertised.
6. Add independently verified recognition and legitimate client/publication/profile links where available. Do not self-publish an unsupported “top 10” ranking or an implied Apple endorsement.
