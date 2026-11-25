#!/bin/sh
set -e

# Ensure .env exists
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    echo "Creating tourism-travel .env from .env.example..."
    cp .env.example .env
fi

# Ensure node_modules exists and matches current package manifests
CURRENT_HASH="$(sha256sum package.json package-lock.json* 2>/dev/null)"
STORED_HASH="$(cat node_modules/.deps-hash 2>/dev/null || true)"

if [ ! -d "node_modules" ] || [ ! -d "node_modules/vite" ] || [ "$CURRENT_HASH" != "$STORED_HASH" ]; then
    echo "Installing travel frontend dependencies..."
    npm install
    printf '%s\n' "$CURRENT_HASH" > node_modules/.deps-hash
fi

exec "$@"
