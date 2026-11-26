#!/bin/sh
set -eu

APP_DIR="${APP_DIR:-/app}"

# Allow both `docker run <image> auth:status` and
# `docker run <image> appctl auth:status`.
if [ "${1:-}" = "appctl" ]; then
  shift
fi

if [ "$#" -eq 0 ]; then
  exec node "$APP_DIR/apps/frontend/appctl-client.mjs" help
fi

# Default (and Dockerfile CMD) starts the standalone Next server.
# `node` is accepted for backwards compatibility with old `CMD` overrides.
if [ "$1" = "server" ] || [ "$1" = "node" ]; then
  exec node "$APP_DIR/apps/frontend/server.js"
fi

# Management commands call the live server's authenticated internal endpoint
# from a small local client process.
exec node "$APP_DIR/apps/frontend/appctl-client.mjs" "$@"
