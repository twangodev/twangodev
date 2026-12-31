#!/bin/sh
set -eu

if [ "${1:-}" = "--preview" ]; then
    export CLOUDFLARE_PREVIEW_BUILD=true
fi

# Fetch the public history for git log --follow without relying on a saved remote.
shallow=$(git rev-parse --is-shallow-repository)
if [ "$shallow" = true ]; then
    git fetch --unshallow --no-tags https://github.com/twangodev/twangodev.git "$(git rev-parse HEAD)"
fi

# Building cobe generates its declarations for svelte-check.
bun run build
bun run test
bun run check

# Select the Worker explicitly because this Bun workspace also contains cobe.
./node_modules/.bin/cf-wrangler build
./node_modules/.bin/tsc --noEmit -p worker/tsconfig.json
