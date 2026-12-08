# Architecture

How Personal Progress List is put together: the layout, where data comes from and goes, how the scripts load and how the app works offline. Accounts have their own document, [cloud-accounts.md](cloud-accounts.md); the level data providers are compared in [level-data-providers.md](level-data-providers.md).

## Overview

```mermaid
flowchart LR
    GS["📊 Community sheet<br/>Google Sheets"] -->|daily| CI
    NLW["📊 NLW sheet<br/>Classic and Platformer tabs"] -->|daily| CI
    SRC["🧩 assets-src/<br/>image atlases"]
    SRC -->|npm run assets| CI
    CI["✅ GitHub Actions<br/>lint · test · deploy"] -->|data/levels.json · data/nlw.json| GH
    GH["🚀 GitHub Pages"] -->|static files| B["🖥️ Browser app<br/>index.html + js/"]
    B <--> LS[("💾 localStorage<br/>local profiles · account cache")]
    B <-->|"RLS · sync_push / sync_pull"| SB[("🗄️ Supabase<br/>Auth · Postgres")]
    SB -.->|Google sign-in| GO["🔑 Google OAuth"]
    B --> SW["⚙️ Service worker<br/>sw.js"]
    CI -->|development branch| DV["🧪 Dev site<br/>Cloudflare Worker · no accounts"]
    CI -->|migrations on main| SB
    DV --> R
    CI -->|relay/ changes| R
    B --> R["🔀 Level relay<br/>Cloudflare Worker"]
    R --> G["🔎 GDHistory API<br/>unrated · newly rated · downloads"]
    B --> A["🏆 AREDL / AREPL API"]
    B --> GDL["Global Demonlist API<br/>classic positions"]
    B --> T["🖼️ Level Thumbnails"]
    B --> Y["▶️ YouTube thumbnails"]
```

## Layout

Every screen shares a fixed sidebar and a centred Personal Progress List header. Below 1280px the sidebar opens as a keyboard-accessible drawer. On phones and short screens (up to 900px wide or 500px tall) the whole page scrolls, so the header and the page title move out of view, and a Back to top button appears after one screen of scrolling. On wider screens the list controls scroll away with the cards inside the list column, and the same button returns that column to its controls. The profile menu contains account or local-profile actions and tag management; page title rows contain the primary creation actions. Public profiles use the same navigation without editing controls.

## Accounts and local profiles

Accounts live in [Supabase](https://supabase.com): Auth for Google sign-in and Postgres for the data, one row per level, wishlist item, tag and setting, with Row Level Security on every table so each account can only read and write its own rows, and anyone can read the public parts of a profile its owner made public. The browser talks to it with the publishable key in `js/config.js`, which is public by design; the Supabase client (`vendor/supabase.js`, the supabase-js version pinned in `package.json`) is loaded only when an account feature is used. Every save writes a per-account cache in `localStorage` first and then sends only the changed rows, with the version each one had, to `sync_push`; the server stamps new versions, reports conflicts and refuses writes past each account's row caps and write budget. The cache is also what the app shows first on the next visit, so it opens instantly and works offline. [cloud-accounts.md](cloud-accounts.md) describes the schema, the access rules, the sync protocol, the migration of local profiles and operations; [threat-models/2026-11-11-supabase-accounts.md](threat-models/2026-11-11-supabase-accounts.md) lists the threats and their tests.

Without an account, profiles live in the browser's `localStorage` and only leave it when you download a backup from **Local data**; tabs open on the same device stay in sync.

## Level data and what each service receives

Level IDs appear in the requests to Level Thumbnails, which looks thumbnails up by ID, and to the level relay, which receives search text and, during sync, the IDs of saved levels whose rating tier is still unknown, and passes them on to GDHistory. The relay stores nothing; Cloudflare keeps its request logs for a few days. YouTube receives only the video ID of a saved video link, the AREDL API only the requests for its two full lists, and Global Demonlist only a request for its full classic list.

The browser never contacts Google: the deploy job downloads the community sheet (`scripts/build-levels.js`) and publishes a slim copy, `data/levels.json` (about 59,000 levels as `[id, name, creator, difficulty index or -1, platformer, rating tier index or -1]`, roughly 1 MB compressed). The app loads it from the site for searches, sync and wishlist enrichment; cached five-field copies still work with an unknown tier. The same job reads only the Classic and Platformer tabs of the [Non-Listworthy Extreme Demons spreadsheet](https://docs.google.com/spreadsheets/d/1YxUE2kkvhT2E6AjnkvTf-o8iu_shSLbuFkEFcZOvieA) (`scripts/build-nlw.js`) into `data/nlw.json`: each tab's tiers with the color the sheet paints them, and its levels as `[id, name, creators, tier index]` (about 70 KB). The CSV export gives the levels and the sheet's HTML view gives the colors.

A level found in both sources keeps GDHistory's values and takes from the sheet only what GDHistory does not know, such as a creator it shows as "-". After a relay failure the app sends it no request for five minutes; a search that lost the relay carries on with the sheet alone, and the next search after those five minutes tries it again. The AREDL lists provide AREDL/AREPL positions, and Global Demonlist provides classic positions by Geometry Dash ID. Both sync independently on the same 12-hour schedule; a failed provider preserves its saved positions. A sync downloads the two AREDL lists once, and creators come from the sheet copy instead of one AREDL request per level.

[GDHistory](https://history.geometrydash.eu/api/) sends no CORS headers, so a browser app cannot call it directly; the relay in [`relay/`](../relay/README.md), a Cloudflare Worker, calls it and answers only the site's origin. The app no longer uses GDBrowser for level data because it has put its API behind a Cloudflare challenge more than once, and getting around that would defeat its purpose. [level-data-providers.md](level-data-providers.md) compares every provider considered. Thumbnails keep coming from Level Thumbnails, since neither service serves them.

## Scripts

The scripts are classic scripts, not ES modules, so the app also works by opening `index.html` directly from disk. That is why the load order in `index.html` matters: each file uses what the previous ones define (`config` → `i18n` → `utils` → `state` → `api` → `sheet` → `relay` → `gd` → `cloud` → `account` → `cloud-model` → `sync` → `public-view` → `local-migration` → `components/` → `render` → `events` → `main`). User actions are wired through `data-act` attributes handled in `js/events.js`.

`eslint.config.js` reads the script list in `index.html` so that names shared between the classic scripts count as defined and no local variable can hide one of them. `tests/load-scripts.js` runs the scripts a test needs in one shared `vm` context, the same way the page does, and `tests/globals.test.js` fails when two scripts declare the same top-level name or when one is never used.

## Offline use and updates

The service worker serves images under `assets/` cache-first. The build adds a hash of every published file except the worker and `data/` to the cache name, so any code, style or image release installs a new worker while the daily data refresh does not. Open tabs look for a new worker when they come back into view, when the connection returns and every 30 minutes; a tab with nothing to lose reloads once, and one with an open dialog, an edited level or account changes still uploading shows an update notice instead. Activation deletes only the app's own older caches. Other app files are network-first and fall back to the cache offline. It only caches the app's own files, never API responses.

## Fonts, styles and third-party files

The app uses self-hosted Inter for controls and body text and Oxanium for headings and display values. Their SIL OFL licences are in `fonts/`. Shared appearance scales and palettes live in `css/tokens.css`; see [design tokens](design-tokens.md). SortableJS 1.15.2 and supabase-js are self-hosted in `vendor/` (MIT, notices kept in the files), because the Content Security Policy only allows the app's own fonts and scripts. The difficulty faces in `assets/faces/` are generated from `assets-src/faces.webp`, a WebP atlas of the game's sprites taken from GDBrowser and centred on one canvas so every halo lines up. Serving them from the site keeps them working offline.
