<p align="center">
  <img alt="Personal Progress List - track and rank your hardest Geometry Dash levels" src="docs/brand/banner.jpg" width="880" />
</p>

<p align="center">
  <a href="https://github.com/Wal-014/Personal-Progress-List/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Wal-014/Personal-Progress-List/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://github.com/Wal-014/Personal-Progress-List/actions/workflows/security.yml"><img alt="Security" src="https://github.com/Wal-014/Personal-Progress-List/actions/workflows/security.yml/badge.svg" /></a>
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-no%20framework-26337e?logo=javascript&logoColor=white" />
  <img alt="PWA" src="https://img.shields.io/badge/PWA-installable-26337e?logo=pwa&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/license-all%20rights%20reserved-26337e" />
</p>

<p align="center">
  <b>Track the hardest Geometry Dash levels you have beaten, in a list you rank yourself.</b><br>
  Attempts, play time, deaths by percent, ratings and a timeline of your completions, styled after the level editor. Use it on this device without an account, or sign in with Google to keep your progress on every device and share it by link.
</p>

<p align="center">
  <a href="https://wal-014.github.io/Personal-Progress-List/">Live demo</a> ·
  <a href="https://github.com/Wal-014/Personal-Progress-List/issues">Report a bug</a> ·
  <a href="#running-locally">Run it locally</a>
</p>

> Personal project. Not affiliated with RobTop Games, Geometry Dash or the AREDL.

---

## What it does

- **Your own ranking** — Classic and Platformer lists of the levels you have beaten, ordered by drag and drop, with each level's AREDL position, thumbnail and in-game difficulty face.
- **Level details** — attempts, play time, completion date, video, enjoyment, a rating from four criteria, tags, notes and a deaths-by-percent histogram, next to the level's AREDL/AREPL and Global Demonlist positions and its [NLW](https://docs.google.com/spreadsheets/d/1YxUE2kkvhT2E6AjnkvTf-o8iu_shSLbuFkEFcZOvieA) tier.
- **Level search** — find any rated level by ID or name as you type, plus unrated and newly rated ones through [GDHistory](https://history.geometrydash.eu); picking a result fills in the form ([data sources](docs/level-data-providers.md)).
- **Wishlists** — levels you want to play, from *Not started* to *Completed*, with the runs you record while a level is in progress, and completed levels sent to your lists.
- **Statistics, comparison and estimates** — totals, averages, rankings and a timeline of your completions; two levels side by side; and an estimate of where a new level would fall in your ranking, based on your own attempts and play time.
- **Always up to date** — AREDL and Global Demonlist positions, creators and difficulties refresh on their own when they are more than 12 hours old.
- **With or without an account** — use it in this browser with no sign-up, or sign in with Google to sync every device, work offline and share a read-only public profile by link.
- **Yours to style** — six colour themes, four backgrounds, English and Spanish, and an installable app that opens without a connection.

Every feature in detail: [docs/features.md](docs/features.md).

## How it works

```mermaid
flowchart LR
    GS["📊 Community and NLW sheets"] -->|daily| CI["✅ GitHub Actions<br/>lint · test · deploy"]
    CI -->|static site · data/levels.json| GH["🚀 GitHub Pages"]
    GH --> B["🖥️ Browser app"]
    B <--> LS[("💾 localStorage")]
    B <-->|"Google sign-in · RLS"| SB[("🗄️ Supabase<br/>Auth · Postgres")]
    B --> R["🔀 Level relay<br/>Cloudflare Worker"]
    R --> G["🔎 GDHistory"]
    B --> A["🏆 AREDL · Global Demonlist"]
    B --> T["🖼️ Level Thumbnails · YouTube"]
```

A static site with no bundler: plain HTML, CSS and classic scripts (not ES modules), so `index.html` also runs straight from disk. Each script uses what the previous ones in `index.html` define, and user actions are wired through `data-act` attributes. The browser never downloads the sheets from Google: the deploy job publishes trimmed copies of the community and NLW sheets as `data/levels.json` and `data/nlw.json`. GDHistory sends no CORS headers, so a small Cloudflare Worker in [`relay/`](relay/README.md) calls it for the app.

Without an account, profiles stay in `localStorage`. With one, every save lands in a local cache first and then syncs only the changed rows to Supabase, where Row Level Security limits each account to its own rows. A service worker keeps the app's own files for offline use.

More in [architecture](docs/architecture.md), [cloud accounts](docs/cloud-accounts.md), [level data providers](docs/level-data-providers.md) and [design tokens](docs/design-tokens.md).

**Stack:** HTML · CSS · JavaScript (no framework) · SortableJS · Supabase (Auth, Postgres 17, supabase-js) · GitHub Pages · Cloudflare Workers · GitHub Actions

## Running locally

Needs Node.js 24 and Python 3 (or any static file server).

```bash
npm ci                        # install the asset and check tools
npm run assets                # generate the cube, face and flag images (git-ignored)
python -m http.server 8000    # then open http://localhost:8000

npm run lint                  # ESLint
npm test                      # unit tests with node:test
```

On Windows, `iniciar.bat` does all three steps and opens the browser; on macOS and Linux, `iniciar.command` does the same. The app reads no environment variables: the Supabase URL and publishable key in `js/config.js` are public by design. The first visit starts an empty profile.

[docs/development.md](docs/development.md) covers the other scripts (sheet data, site builds), database tests against a local Supabase stack, the variables maintainers need to configure the hosted project, and how to regenerate the banner, the link preview card and the favicon.

## Deployment

Pull requests target `development`, which deploys a dev site with accounts turned off; a release pull request from `development` to `main` deploys the [live site](https://wal-014.github.io/Personal-Progress-List/) to GitHub Pages, only after lint, unit tests and database tests pass; pull requests also need the security scans. Database migrations reach the hosted project only from `main`, and a daily run refreshes the sheet data. The deploy secrets (`CLOUDFLARE_API_TOKEN`, `SUPABASE_DB_URL`) live in GitHub environments limited to the branch that deploys. Workflows, release versions, backups and first-time setup are in [docs/deployment.md](docs/deployment.md).

## Security

- **No secrets in the app** — the site only holds Supabase's publishable key; secret and service-role keys are never used or stored, and `tests/secrets.test.js` fails if one appears. Deploy secrets live in branch-limited GitHub environments, and `tests/dev-environment.test.js` checks that no pull request job can read them.
- **Row Level Security** — every table has owner-only policies, public profiles add read-only ones, and notes and settings never get one. `tests/db/` proves one account cannot read or change another's rows and anonymous visitors cannot write.
- **Server-side limits** — check constraints on every column, per-account row caps and a write budget (HTTP 429), server-stamped versions, and deleted rows archived for 30 days.
- **Google-only sign-in for now** — email and password sign-in is built but switched off (`EMAIL_AUTH` in `js/config.js`).
- **Level relay** — answers only the site's and the dev site's origins, rejects parameters outside its allowlist, rate-limits each IP and sends its own security headers ([relay/README.md](relay/README.md)).
- **Content Security Policy** — a `<meta>` policy in `index.html` sets `default-src 'self'`, scripts and styles only from the app itself, network requests only to the APIs above, images only from the thumbnail hosts, `object-src 'none'`, `base-uri 'self'` and `form-action 'none'`, with a strict referrer policy. GitHub Pages cannot send `frame-ancestors` or `nosniff` headers; the dev site adds them.
- **Escaped output and validated imports** — user text goes through `escapeHtml` (`js/utils.js`), and `tests/public-view.test.js` renders a profile made of script payloads on every screen; imported backups must pass `isValidProfileData` (`js/state.js`), and profiles brought into an account are cleaned to the database limits first.
- **Personal data stays out of git** — `.gitignore` excludes `private/`, `*.profile.json` and `*-backup*.json`.
- **Locked-down pipeline** — actions pinned to commit SHAs, a read-only workflow token except for the Pages deploy, encrypted database backups, and gitleaks, semgrep, osv-scanner and zizmor on every pull request.

## Contributing

Report bugs and ideas in the [issue tracker](https://github.com/Wal-014/Personal-Progress-List/issues). Pull requests go to `development`. Issues, pull requests, commits and documentation are written in English, and previews are captured with the interface in English ([repository language](docs/development.md#repository-language)).

## License

All rights reserved. The code is published for viewing only; see [`LICENSE`](LICENSE).

Credits: level search and data from [GDHistory](https://history.geometrydash.eu), difficulty faces from [GDBrowser](https://gdbrowser.com), positions from the [All Rated Extreme Demons List](https://aredl.net) ([API](https://api.aredl.net/v2/docs)), IDs, creators and difficulties from the [Geometry Dash community sheet of rated levels](https://docs.google.com/spreadsheets/d/1BBx9X8IYBtr7dA5cWu_smM2XBkLZzCXy7TjeEWRgag0), level thumbnails from [Level Thumbnails](https://levelthumbs.prevter.me). Geometry Dash © RobTop Games.
