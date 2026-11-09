# Cache web

The web version is a static build. It reads `/config.json` from the address it is served on, so
the Supabase URL and anon key never live in the bundle or in git.

Run locally:

```sh
npm run dev -w @cache/web
```

For local development, copy `public/config.json.example` to `public/config.json` and fill it in.

Deploy: build, then write `config.json` next to `index.html` from your environment.

```sh
npm run build -w @cache/web
printf '{"apiUrl":"%s","anonKey":"%s"}' "$SUPABASE_URL" "$SUPABASE_ANON_KEY" > apps/web/dist/config.json
```

`config.json` is gitignored. Use the anon key only, never the service-role key.
