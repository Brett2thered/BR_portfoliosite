# Home-screen cards — cheat sheet

The home page (`export/index.html`) has **28 unique visible cards**, including Orbi, across responsive 1–5-column layouts. The authored export also contains one hidden duplicate Levels card.
Each card's **name** is its Framer layer name (`data-framer-name`). The small pill on each
card is its **category chip** (Work / Stats / Reference …) — chips repeat, so the name is
the real identifier.

- **Visual key:** `export/cards-cheatsheet.png` — same layout with `#number  Name` overlaid on every card.
- **Source of truth:** `export/theme.js` registers unique card IDs and one `CARD_ORDER` for every layout. The legacy inventory below retains its original numbering; it is not the runtime ID map.

## Fixed responsive ordering

- Hello and Brett's introductory video are always first and second in Column 1. On mobile they are the first two cards in the single feed.
- Opening: **Hello → introductory video → Medicare → 1PRM → Cloud People → Anchor Maps → doc.ai**.
- The remaining non-stat sequence is unchanged: Meta, Levels, Anthem, Orbi, Abdullah, Arya, Navdy, Nir Eyal, Triton, Intel, patchworks, Scott Snibbe, Resident Designer, Wonder Workshop, Ted Goldstein, Education, Hack, TEDx.
- The three stats follow that content, in ranking/capital/rating order. Their styling is not part of ordering changes.
- Breakpoints (CSS viewport widths): **1** below 834; **2** from 834; **3** from 1024; **4** from 2560; **5** from 3200.
- Wider placement reserves Column 1's first two slots for Hello/video, then distributes the rest round-robin starting in Column 2. Orbi and Abdullah share a slot so the project sits directly above the reference. No height measurements, shortest-column placement, loading-dependent reordering or card clones.
- Every outer card wrapper has CSS `order:0` at every breakpoint. All columns share 20px gutters and gaps; Column 5 inherits the same fluid card styling. Thank You remains outside and below the complete feed.
- Regression: `npm run test:responsive-layout` (both engines, boundary widths, forward/reverse resizing, delayed media/fonts, cold wide loads, node identity and editor coverage).

Numbering is reading order: Column 1 top→bottom, then Column 2, then Column 3.

## Medicare addition

- Runtime ID: **27**, Framer name: **Medicare**.
- Native link: `medicare.html`; readable route: `/medicare`.
- Static card is the first entry in authored Column 2. Runtime ordering puts it third on mobile and at the top of Column 2 on wider layouts. Thank You remains last.
- Hero: original `assets/medicare/hero-reference.png`, animated through clipped SVG layers with viewport suspension and reduced-motion support. No pause button or footer caption. Hover/keyboard focus switches to the official National Design Studio wordmark on a monochrome field and pauses hidden motion; the link still opens the Medicare case study.
- Source template: `scripts/templates/medicare-card.html`; rebuild with `npm run medicare-card` (also runs before publishing).
- Working prototype: `prototypes/medicare/`, isolated from the portfolio in a sandboxed iframe and clearly marked as sample content.
- Timeline alignment: `scripts/templates/medicare-timeline.css` is inlined by the prototype builder; dots and connector share one responsive axis. Verify with `npm run test:medicare-timeline` (embedded/standalone, normal/retina densities, answer/reset states).

## Native stats cards

- Ranking, capital, and rating retain runtime IDs **8, 11, 23**, appear after other portfolio content, and preserve their existing visual styling.
- Source of truth: the three definitions in `scripts/build-stats-cards.mjs`. Run `npm run stats-cards` to rebuild their static HTML (also runs before publishing).
- Styling: `export/stats-cards.css`, with the original heavy white system-display metrics and layered, translucent halo shadows; card-relative type, intrinsic height, consistent padding, and CSS-only rating stars. Metric presentation: `1%`, `$127.7 m`, `4.9`. No images, SVG, canvas, or runtime rendering.
- Direct preview anchors: `#stats-ranking`, `#stats-capital`, `#stats-rating`.
- Responsive regression: `npm run test:stats`, including 200% text and no-script/no-image/no-font fallbacks.

---

## Column 1

| # | Card name | Chip | Links to | Cover | Notes |
|---|-----------|------|----------|-------|-------|
| 1 | **Text Card** | Hello | — | — | Intro headline: "I'm Brett Red, a hands-on product design leader…" |
| 2 | **Brett Player** | — | — | (video) | Intro video, no chip/link |
| 3 | **Anchor Player** | Maps | Anchor Maps (App Store) | (video) | Anchor Maps app promo video |
| 4 | **Arya Works** | Work | aryahealth.ai | `img_1.png` | Arya Health |
| 5 | **Reference Card** | Reference | linkedin.com/in/mrshakur | `img_0.jpg` | Testimonial — **Abdullah** |
| 6 | **Ranked Designer** | Stats | — | — | Stat: "top 1% of Designers" (AngelList/Wellfound) |
| 7 | **Navdy** | Work | youtu.be/pKL4PJICS40 | `img_6.png` | Navdy |
| 8 | **Intel** | Work | intel.html | `img_4.png` | Intel / GE energy-saving animation campaign |

## Column 2

| # | Card name | Chip | Links to | Cover | Notes |
|---|-----------|------|----------|-------|-------|
| 9 | **New Project** | Hustle | 1prm.ai | `1PRM_cover_boomerang.mp4` | The "Hustle" card → 1PRM |
| 10 | **Levels** | Wearable | levels.html | `img_13.png` | Levels |
| 11 | **Triton Player** | Transport | triton-submarines.html | (video) | Triton Submarines project and interactive walkthrough |
| 12 | **Stats Card** | Stats | — | — | Stat: "$127.7 million collectively raised by teams I’ve helped found, build and grow with" |
| 13 | **Meta** | Work | fb.html | `img_9.gif` | Meta / Facebook |
| 14 | **Reference Card** | Reference | nirandfar.com | `img_12.png` | Testimonial — **Nir Eyal** |
| 15 | **Reference Card** | Reference | linkedin.com/in/snibbe/ | `scott-snibbe.webp` | Testimonial — **Scott Snibbe** |
| 16 | **Hack** | Hack | — | `img_10.png` | Hackathon |
| 17 | **Levels** | Wearable | levels.html | `img_13.png` | ⚠️ Duplicate of #10 (same name/link/cover) |
| 18 | **Resident Designer Video** | Social | — | (video) | "Resident Designer" video |

## Column 3

| # | Card name | Chip | Links to | Cover | Notes |
|---|-----------|------|----------|-------|-------|
| 19 | **Cloud People** | work | confident-article-208320.framer.app | — | chip is lowercase "work" |
| 20 | **Doc.ai** | Ai | doc-ai.html | — | Doc.ai |
| 21 | **Hiro** | Work | hiroscience.vercel.app | `img_15.png` | Hiro Science |
| 22 | **Stats w/ Dark Stars** | Stats | — | — | Stat: "highest ranked AR app in the Apple App Store" |
| 23 | **Reference Card** | Reference | linkedin.com/in/tedgoldstein | `img_21.png` | Testimonial — **Ted Goldstein** |
| 24 | **Education Card** | Hello | — | `img_18.png` | chip "Hello" looks mislabeled (vs "Education") |
| 25 | **Anthem** | Work | anthem.html | `img_22.jpg` | Anthem / Health OS case study |
| 26 | **TedX / MindOS** | — | /mindos | `assets/mindos/ideas.mp4` + MindOS/TEDx logos | Spatial thinking case study; runtime ID 22 |
| 27 | **Wonder** | Work | makewonder.com/dash/ | `img_23.png` | Wonder Workshop |

---

## Distinct card names (for quick lookup)

Text Card · Brett Player · Anchor Player · Arya Works · Reference Card ×4 · Ranked Designer ·
Navdy · Intel · New Project (1PRM) · Levels ×2 · Triton Player · Stats Card · Meta · Hack ·
Resident Designer Video · Cloud People · Doc.ai · Hiro · Stats w/ Dark Stars · Education Card ·
Anthem · TedX · Wonder

## Things worth a look
- **#10 / #17 Levels are duplicates** — identical name, link (`levels.html`) and cover (`img_13.png`); the runtime intentionally keeps only one visible.
- **Repeated names** are by design in Framer but ambiguous in code: 4× "Reference Card", 2× "Levels". Disambiguated above by person/link/cover.
- **Chip inconsistencies:** `#19 Cloud People` chip is lowercase "work"; `#24 Education Card` chip says "Hello" (probably should be "Education").

## MindOS / TEDx

- The existing TEDx card (runtime ID **22**, Framer name **TedX**) links to `/mindos`; its position in `CARD_ORDER` is unchanged.
- Cover: the full original concept animation loops continuously in view. The supplied MindOS SVG appears, dissolves into the artwork, then returns across the loop seam; its opacity and scale follow the video clock. TEDx remains visible throughout. Reduced motion holds the MindOS logo; offscreen and hidden-tab playback pauses and resumes in sync.
- Page: the existing Overview / Approach format, original concept animation, four interaction demos, and the existing YouTube video `yFmuxjGLdQI`. The local `TedX.mp4` is reference material only and is not shipped.
- Assets and source notes: `export/assets/mindos/README.md`. Card styling and playback are isolated in `export/mindos.css` and `export/mindos-cover.js`.
