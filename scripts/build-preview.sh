#!/bin/sh
set -eu

# Workers Builds checks out a shallow clone. Article dates need the full history.
if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
    git fetch --unshallow --no-tags https://github.com/twangodev/twangodev.git "$(git rev-parse HEAD)"
fi

bun run build
bun run test
bun run check
