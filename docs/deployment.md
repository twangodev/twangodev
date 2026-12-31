# twango.dev deployment

[Deploy static site](https://github.com/twangodev/twangodev/actions/workflows/deploy.yml)
runs on pushes to `main`, daily at 06:17 UTC, and on **Run workflow** for `main`.
GitHub Actions builds the site, runs tests and checks, refreshes three JSON files,
and uploads `build/` to the `twangodev` Worker.
Cloudflare serves static files. The browser can cache the JSON for one minute.

Production uses `bun run cf-wrangler build --mode production` and
`bunx --no-install cf deploy --prebuilt`. Cloudflare requires the empty
`DataRefresh` class while the previous namespace exists. It has no binding.
The site never reads the old cache or starts the flight container.

## GitHub Actions settings

| Repository setting            | Type     | Purpose                                                                                               |
| ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID`       | Variable | Account hosting the Worker                                                                            |
| `CLOUDFLARE_API_TOKEN`        | Secret   | [API token](https://dash.cloudflare.com/profile/api-tokens) with Workers Scripts Edit on that account |
| `FLIGHT_RADAR_USERNAME`       | Variable | Public profile for the `mfr24` flight export                                                          |
| `JETBRAINS_MARKETPLACE_TOKEN` | Secret   | [Marketplace token](https://plugins.jetbrains.com/author/me/tokens) for daily Jetplay downloads       |

The build writes public airport and route fields to `/flight-log.json`, download
totals and history to `/api/jetplay`, and mirror activity to `/api/librivox`.
If a source fails, the build reuses its last valid published data and logs a
warning. GitHub Actions reads backups and verifies the deployment through the
production Worker's `workers.dev` address because the custom domain can block
automated requests. If neither copy is usable, the build stops and production stays live.

## Local and branch previews

Run `bun install --frozen-lockfile`, `bun run build`, then `bun run preview` to
serve the finished site locally with Cloudflare's routing and headers.
Without credentials the build uses published flight data and download history.
`bun run dev` proxies the three data URLs to production.

Workers Builds handles previews for non-production branches. Exclude `*` from
production build watch paths so only GitHub Actions publishes `main`.
Set `BUN_VERSION` to the version in `package.json` and `SKIP_DEPENDENCY_INSTALL=1`
for previews. Build with `bun install --frozen-lockfile && sh scripts/build-preview.sh`
and deploy with `bunx --no-install cf previews deploy ./build`.

## Verification and recovery

Run `bun run check:deployment https://twango.dev "$(git rev-parse HEAD)"` to check the
published commit, data, redirects, deep links, feeds, OpenPGP keys and 404 page.
Use the preview URL to check a branch. Omit the revision for an older deployment.

The apex is a Workers custom domain. A Cloudflare rule redirects `www.twango.dev`
to the apex with the path and query intact. Deployments leave DNS unchanged.

For a bad release, roll back to a verified static version under **Deployments**.
Fix or revert the change on `main` before the next scheduled build.
