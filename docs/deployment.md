# twango.dev deployment

Cloudflare Workers Builds watches `twangodev/twangodev` at the repository root.
The `twangodev` Worker serves the prerendered SvelteKit site from Workers Static Assets.

| Branch  | Build command                                                      | Deploy command                                    |
| ------- | ------------------------------------------------------------------ | ------------------------------------------------- |
| `main`  | `bun install --frozen-lockfile && bun run build:workers`           | `bunx --no-install cf deploy --prebuilt`          |
| Preview | `bun install --frozen-lockfile && bun run build:workers --preview` | `bunx --no-install cf previews deploy --prebuilt` |

Set `BUN_VERSION` to the version in `package.json` and `SKIP_DEPENDENCY_INSTALL=1` in both build environments.
The build runs tests and checks before deployment. Production builds use Docker to
package the flight exporter. Branch previews and Vite use the public production endpoints.

## Data refresh

Set `FLIGHT_RADAR_USERNAME` and `JETBRAINS_MARKETPLACE_TOKEN` as production
runtime secrets under **Settings → Variables and Secrets**. Only the daily
download history needs the [Marketplace token](https://plugins.jetbrains.com/author/me/tokens).

| Public endpoint    | Refresh after a request                                          |
| ------------------ | ---------------------------------------------------------------- |
| `/api/jetplay`     | 15 minutes for the total, 3 hours for the daily history          |
| `/api/librivox`    | 3 hours, reusing the chart when the mirror revision is unchanged |
| `/flight-log.json` | 1 hour                                                           |

Browsers and Cloudflare cache each response for 60 seconds. The zone's **Respect
Worker browser TTL for site data** cache rule lets those paths use the Worker's
`Cache-Control` header. Previews use `global_fetch_strictly_public` to reach
the same public URLs as browsers.

On a cache miss, the `DataRefresh` Durable Object reads the last successful snapshot from SQLite.
The first request for a source waits for the initial fetch. Later visitors get the
saved result immediately while expired data refreshes in the background.
Concurrent requests share one refresh per source. A failed refresh keeps the last
good data and retries on the next request after five minutes.

Only flight refreshes start the private `mfr24` container. It sleeps after 30 seconds
of inactivity. Data refreshes never trigger a build.

## Verification and recovery

Run `bun run check:deployment https://twango.dev "$(git rev-parse HEAD)"` to check the
published revision, redirects, deep links, feeds, live data, OpenPGP keys and 404 page.
Use a preview URL to test a branch. Omit the revision when testing an older deployment.

The apex is a Workers custom domain. A Cloudflare redirect rule sends `www.twango.dev`
to the apex with the path and query intact. Routine builds leave domain changes separate.
To attach the apex to a replacement deployment, first verify the Worker on `workers.dev`.
Then, from a production build, run `bun run cf-wrangler build --mode cutover` and
`bunx --no-install cf workers triggers deploy --prebuilt --dry-run` to review the targets.
Remove `--dry-run` to apply them.

For a bad release, roll back to a verified Worker version under **Deployments**.
Fix or revert the change on `main` before deploying again.
