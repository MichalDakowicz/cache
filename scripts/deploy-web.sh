#!/usr/bin/env bash
# Build the web app and publish it to the home server. Usage: CACHE_HOST=user@host scripts/deploy-web.sh
# The anon key is read on the server from the Supabase stack's .env and never leaves it.
set -euo pipefail
: "${CACHE_HOST:?set CACHE_HOST to the ssh target}"
: "${CACHE_API_URL:?set CACHE_API_URL to the public API url}"
cd "$(dirname "$0")/.."
npm run build -w @cache/web
tmp="$(mktemp)"
tar -C apps/web/dist -czf "$tmp" --exclude=config.json.example .
scp -q "$tmp" "$CACHE_HOST:/tmp/cacheweb.tgz"
rm -f "$tmp"
ssh "$CACHE_HOST" "set -e
cd ~/cache-web; rm -rf dist.new; mkdir dist.new; tar -xzf /tmp/cacheweb.tgz -C dist.new
K=\$(grep '^ANON_KEY=' ~/supabase-hosting/projects/cache/.env | cut -d= -f2-)
printf '{\"apiUrl\":\"%s\",\"anonKey\":\"%s\"}' '$CACHE_API_URL' \"\$K\" > dist.new/config.json
rm -rf dist.old; [ -d dist ] && mv dist dist.old; mv dist.new dist; rm /tmp/cacheweb.tgz"
