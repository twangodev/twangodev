# twango.dev deployment

Cloudflare Workers Builds watches `twangodev/twangodev` at the repository root.
The `twangodev` Worker serves the prerendered SvelteKit site from Workers Static Assets.

| Branch  | Build command                                                      | Deploy command                                    |
| ------- | ------------------------------------------------------------------ | ------------------------------------------------- |
| `main`  | `bun install --frozen-lockfile && bun run build:workers`           | `bunx --no-install cf deploy --prebuilt`          |
| Preview | `bun install --frozen-lockfile && bun run build:workers --preview` | `bunx --no-install cf previews deploy --prebuilt` |

Set `BUN_VERSION` to the version in `package.json` and `SKIP_DEPENDENCY_INSTALL=1` in both build environments.
The build runs the tests, formatting and Svelte checks before packaging the Worker.

## Data refresh

Under **Settings → Build → Build variables and secrets**, set `FLIGHT_RADAR_USERNAME`
and the encrypted `JETBRAINS_MARKETPLACE_TOKEN` for production only.
Create the token in [JetBrains Marketplace](https://plugins.jetbrains.com/author/me/tokens).
Without a token, Jetplay can show total downloads but has no daily history.
Flight exports use `uvx`. A clean build can recover the last published flight snapshot
from `/flight-log.json` if the export is unavailable.

Create a [deploy hook](https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/)
for `main` and save its full URL as the production **runtime** secret `DEPLOY_HOOK_URL`.
The cron handler posts to the hook every three hours at minute zero UTC.
Previews omit the schedule and hook. To refresh immediately, retry a production build.

## Verification and recovery

Run `bun run check:deployment https://twango.dev "$(git rev-parse HEAD)"` to check the
published revision, redirects, deep links, feeds, flight log, OpenPGP keys and 404 page.
Use a preview URL to test a branch. Omit the revision when testing an older deployment.

The apex is a Workers custom domain. A Cloudflare redirect rule sends `www.twango.dev`
to the apex with the path and query intact. Routine builds leave domain changes separate.
To attach the apex to a replacement deployment, first verify the Worker on `workers.dev`.
Then, from a production build, run `bun run cf-wrangler build --mode cutover` and
`bunx --no-install cf workers triggers deploy --prebuilt --dry-run` to review the targets.
Remove `--dry-run` to apply them.

For a bad release, roll back to a verified Worker version under **Deployments**.
Fix or revert the change on `main` before the next scheduled rebuild.
