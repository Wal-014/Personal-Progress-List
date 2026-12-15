# Development

Everything beyond the quick start in the [README](../README.md#running-locally): every command, accounts against a local database, generated images and the brand images.

## Requirements

- Node.js 24, the version CI uses, to generate the cube, face and flag images and to run the checks.
- A modern browser and a static file server, such as Python 3.
- Docker, only for the local Supabase stack.

## Commands

```bash
npm ci                        # install the asset and check tools
npm run assets                # generate the cube, face and flag images (git-ignored output)
python -m http.server 8000    # then open http://localhost:8000

npm run lint                  # ESLint over the app, the service worker and the tests
npm test                      # unit tests with node:test (tests/)
npm run levels                # download the community sheet into data/levels.json (git-ignored)
npm run nlw                   # read the NLW Classic and Platformer tabs into data/nlw.json (git-ignored)
npm run site                  # copy the files the site serves into _site/ (git-ignored), as the deploy does
npm run site -- development   # the same for the dev site: accounts off, Supabase out of the CSP, _site/_headers

# Accounts against a local Supabase stack (needs Docker)
npx supabase@2.122.0 start    # applies supabase/migrations and supabase/config.toml
npm run test:db               # database tests in tests/db/: RLS, constraints, limits, sync, public profiles
npx supabase@2.122.0 db reset # rebuild the local database from the migrations
```

When serving the repository directly, the service worker is unstamped, so use a hard reload or bump `CACHE` in `sw.js` after editing an image.

On Windows, `iniciar.bat` starts the same server and opens the browser. On macOS and Linux, `iniciar.command` does the same with `python3`. Both scripts install dependencies if needed and regenerate the cube, face and flag images before starting the server.

The first visit starts an empty profile. The fictional demo profile used by tests and the card screenshots is `tests/fixtures/demo-profile.js`. Without `data/levels.json` the app still works; it just cannot fill creators and difficulties from the sheet.

## Accounts against the local stack

The app always talks to the hosted project in `js/config.js`. To try accounts against the local stack, route requests to `https://mjgklvdnuhbnyucytaji.supabase.co` to `http://127.0.0.1:54321` and use the local publishable key, as the browser tests in [cloud-accounts.md](cloud-accounts.md#development) do. Google sign-in only works against the hosted project.

## Environment variables

The app reads no environment variables: the Supabase URL and publishable key in `js/config.js` are public, and none of the other services needs an API key. Maintainers who push `supabase/config.toml` to the hosted project with `npx supabase@2.122.0 config push` need these in their own environment, never in the repository:

| Variable | Description |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | A Supabase personal access token (Account → Access Tokens) with access to the project. |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` | The Google OAuth client ID from the project's Google Cloud console. |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` | The secret of that Google OAuth client. |

## Generated images

`npm run assets` cuts the atlases `assets-src/cubes.webp` and `assets-src/faces.webp` into `assets/cubes/` and `assets/faces/`. The face atlas is lossless, and the generated faces use lossy WebP to keep downloads small. The command also generates 64×48 WebP country flags in `assets/flags/` from the pinned `flag-icons` npm package and copies the package licence alongside them. `scripts/build-cubes.py` rebuilds the cube atlas from the GDBrowser Icon Kit using Pillow and requests.

## Brand images

The banner is drawn in `docs/brand/banner.html` and the promotional card, also the site's link preview image, in `docs/brand/card.html`. Both share `docs/brand/brand.css` (the app's Nebula palette, metallic rims and its Oxanium and Inter fonts) and the app screenshots in `docs/brand/card/` (demo profile, English, Nebula theme, 1440x900, after the AREDL sync). With a server at the repository root (`python -m http.server 8000 --bind 127.0.0.1`, so the fonts load), regenerate them with

```bash
npx -y playwright@1.63.0 screenshot --viewport-size "1280,640" "http://localhost:8000/docs/brand/banner.html" docs/brand/banner.jpg
npx -y playwright@1.63.0 screenshot --viewport-size "1200,630" "http://localhost:8000/docs/brand/card.html" docs/brand/card-3.jpg
```

Chat apps cache link previews by URL, so a redesigned card gets a new file name, written in `og:image` in `index.html` and in `SITE_FILES` in `scripts/build-site.js`. Retake the screenshots when the screens they show change. The favicon source is `docs/brand/favicon.svg`; render it to `favicon.png` at 64x64 with a transparent background, for example with Playwright's `page.screenshot({ omitBackground: true })`.

## Repository language

Write issues, pull requests, commit messages, change explanations and documentation in English. Capture previews with the interface set to English and use English sample content, captions and filenames. The application supports English and Spanish.
