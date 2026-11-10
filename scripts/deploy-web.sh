#!/usr/bin/env bash
# Build the web app and publish it to your own server over ssh.
#
#   CACHE_HOST=user@host \
#   CACHE_API_URL=https://api.example.com \
#   CACHE_SUPABASE_ENV=path/to/supabase/.env \
#   [CACHE_REMOTE_DIR=cache-web] \
#   bash scripts/deploy-web.sh
#
# CACHE_HOST          ssh target
# CACHE_API_URL       public URL of your Supabase API, written into config.json
# CACHE_SUPABASE_ENV  .env on the server holding ANON_KEY; read there, never printed
# CACHE_REMOTE_DIR    web root on the server (default: cache-web); a leading ~/ or a
#                     relative path means your home directory there
set -euo pipefail

usage() {
  sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 1
}

: "${CACHE_HOST:=}" "${CACHE_API_URL:=}" "${CACHE_SUPABASE_ENV:=}"
CACHE_REMOTE_DIR="${CACHE_REMOTE_DIR:-cache-web}"
if [ -z "$CACHE_HOST" ] || [ -z "$CACHE_API_URL" ] || [ -z "$CACHE_SUPABASE_ENV" ]; then
  echo "Missing CACHE_HOST, CACHE_API_URL or CACHE_SUPABASE_ENV." >&2
  usage
fi

cd "$(dirname "$0")/.."
npm run build -w @cache/web
tmp="$(mktemp)"
tar -C apps/web/dist -czf "$tmp" --exclude=config.json.example .
scp -q -- "$tmp" "$CACHE_HOST:/tmp/cacheweb.tgz"
rm -f "$tmp"

# Values travel as %q-escaped arguments to a fixed script read from stdin, never spliced into it.
ssh -- "$CACHE_HOST" "bash -s -- $(printf '%q ' "$CACHE_REMOTE_DIR" "$CACHE_SUPABASE_ENV" "$CACHE_API_URL")" <<'REMOTE'
set -e
home_path() { case "$1" in "~/"*) printf '%s' "$HOME/${1#"~/"}" ;; *) printf '%s' "$1" ;; esac; }
root="$(home_path "$1")"
envfile="$(home_path "$2")"
api="$3"
key="$(grep '^ANON_KEY=' "$envfile" | cut -d= -f2-)"
[ -n "$key" ] || { echo "No ANON_KEY in $envfile" >&2; exit 1; }
cd "$root"
rm -rf dist.new
mkdir dist.new
tar -xzf /tmp/cacheweb.tgz -C dist.new
printf '{"apiUrl":"%s","anonKey":"%s"}' "$api" "$key" > dist.new/config.json
rm -rf dist.old
[ -d dist ] && mv dist dist.old
mv dist.new dist
rm /tmp/cacheweb.tgz
REMOTE
