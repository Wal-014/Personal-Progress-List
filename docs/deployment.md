# Deployment

How a change goes from a pull request to the dev site and production, what the workflows run, and the one-time repository setup.

## Branches

Work reaches production in two steps. Pull requests target the `development` branch; merging one deploys the dev site, <https://ppl-dev.waquermaster.workers.dev/>, where the change can be checked running. When `development` looks right, a release pull request from `development` to `main` ships it to production at <https://wal-014.github.io/Personal-Progress-List/>. An urgent fix may target `main` directly, and `main` is then merged back into `development`. `main` stays the default branch because scheduled workflows run there.

## Dev site

The dev site is an assets-only Cloudflare Worker (`dev-site/wrangler.jsonc`) on the same account as the relay. It is built from the same files with `npm run site -- development`, which turns accounts off (`ACCOUNTS` in `js/config.js`) and removes the Supabase project from its Content Security Policy, because there is no dev database: it can never read or write production accounts. Its responses carry `X-Robots-Tag: noindex`, so search engines leave it out; the address is not secret, only unlisted. It uses the production relay, which allows its origin. Account and database changes are tested by the `db` job and on the local Supabase stack instead.

## CI workflow

The `CI` workflow (`.github/workflows/ci.yml`) runs lint and tests on every pull request and on every push to `main` and `development`.

- **Dev deploy.** On `development`, the `deploy-dev` job builds the dev site and deploys it with Wrangler from the relay's lockfile and the `development` environment's `CLOUDFLARE_API_TOKEN` secret; if the community sheet is unavailable it deploys production's copy of `data/levels.json`.
- **Production deploy.** On `main`, a second job deploys the site to GitHub Pages only after the checks pass, so a merge goes live only when CI is green. Both deploy jobs generate the cube, face and flag images with `npm run assets` before packaging the site.
- **What is published.** `npm run site` (`scripts/build-site.js`) copies only the files the site serves into `_site/`, the folder that is published, so source atlases, tests, docs and tooling stay off the live site; `tests/site.test.js` fails if the page, the service worker or a script needs a file outside that list.
- **Daily data refresh.** `npm run levels` publishes a fresh copy of the community sheet and `npm run nlw` one of the NLW tabs, and the workflow runs every day at 05:23 UTC to refresh both. `npm run nlw` starts from the live `data/nlw.json`, so a tab whose layout changed or that does not download keeps its last good copy while the other tab updates; an NLW failure only warns and never holds back a deploy. The daily run skips `ci` and `db` because the commit already passed them when it was pushed.
- **Sheet outages.** If the sheet cannot be downloaded or has far fewer levels than expected, a push to `main` still deploys with the `data/levels.json` that is live, under a warning on the run, so a sheet outage does not hold back code changes; the scheduled and manual runs fail instead and the previous version stays live.
- **Database.** A `db` job starts a local Supabase stack and runs the database tests; the deploy waits for it too. Database migrations reach the hosted project only from `main`: the `migrate-prod` job reads `SUPABASE_DB_URL` from the production environment, `github-pages`, and runs `supabase db push` before the Pages deploy, so the site never meets a schema older than it expects. The daily run still waits for `migrate-prod`, which retries any pending migration that failed on a push and changes nothing when none are pending. Migrations therefore have to work with the version of the site that is live until the deploy finishes.

## Release version

The Settings footer on GitHub Pages shows the version in `RELEASE_LINE` in `scripts/build-site.js`: the `deploy` job sets `PRODUCTION_RELEASE=true` and the production build stamps that value into `js/config.js`. Bump it in each release pull request according to SemVer. Local and development builds show `v0.1.0-dev`.

## Other workflows

- **Relay.** The level relay deploys on its own: the `Relay` workflow (`.github/workflows/relay.yml`) runs the tests and deploys the Worker to Cloudflare when a push to `main` changes `relay/`, with the `cloudflare-relay` environment's `CLOUDFLARE_API_TOKEN` secret ([relay/README.md](../relay/README.md)).
- **Security.** The `Security` workflow (`.github/workflows/security.yml`) runs on every pull request and every push to `main`, but not on the daily schedule, with one job per scanner: gitleaks (secrets, including git history), semgrep (vulnerable code), osv-scanner (vulnerable dependencies in `package-lock.json`) and zizmor (unsafe workflow configuration).
- **Backup.** The `Backup` workflow (`.github/workflows/backup.yml`) dumps the hosted database every Monday at 05:17 UTC, and on demand from the Actions tab. It encrypts the dump with [age](https://age-encryption.org) for the public keys in `supabase/backup-recipients.txt` and keeps only the encrypted file as a 90-day artifact. Its one secret, `SUPABASE_DB_URL`, lives in the `github-pages` environment and holds the session pooler connection string with the database password. Restoring, rollback and monitoring are in [cloud-accounts.md](cloud-accounts.md#operations).
- **Dependabot.** `.github/dependabot.yml` proposes weekly updates for the npm dev tools, the relay's Wrangler and the pinned actions, against `development`.

## First-time setup

Done once by a repository admin:

1. **Settings → Pages → Build and deployment → Source:** choose **GitHub Actions**, so Pages stops publishing every push and waits for the CI deploy job.
2. In **Settings → Environments**, limit each environment to one branch under **Deployment branches**. Both `development` (branch `development`) and `cloudflare-relay` (branch `main`) hold `CLOUDFLARE_API_TOKEN` ([how to create it](../relay/README.md#deploy-a-change)). The `github-pages` environment (branch `main`) holds `SUPABASE_DB_URL` for `migrate-prod` and Backup, which share production's environment with the Pages deploy. The repository keeps no Actions secrets of its own.
3. **Settings → Rules → Rulesets:** add a ruleset for `main` and `development` that requires a pull request and the **ci**, **db**, **gitleaks**, **semgrep**, **osv-scanner** and **zizmor** status checks, and blocks deletions and force pushes, so a failing PR cannot be merged.
