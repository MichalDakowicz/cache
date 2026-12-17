# Self-hosting

## Link titles (optional edge function)

When a link is pasted into a note, Cache can show the page title instead of the bare URL. The
`link-title` edge function does this on your own Supabase stack, so no third-party service sees
your links.

- **What it does.** The signed-in owner's app sends a URL. The function fetches the page from your
  server, reads the `og:title` or `<title>`, stores `url` and `title` in the `link_titles` table
  (nothing else from the page) and returns the title. Each URL is fetched once; later requests
  are answered from the table.
- **Who can call it.** Only the owner. The function runs the database's own `cache_is_owner()`
  check with the caller's token and never uses the service role key.
- **What it refuses.** Only `http`/`https` on ports 80 and 443, no credentials in the URL. The
  hostname is resolved first and anything pointing at loopback, private, link-local, CGNAT,
  multicast or unspecified addresses (IPv4 and IPv6) or at container host names is refused, and
  every redirect hop (at most three) is checked again. Requests time out after 5 seconds and at
  most 256 KB of an HTML response is read (the 5 seconds include the DNS lookup). The title is
  decoded using the page's declared charset (header or `<meta>`). A page that loads but has no title
  is remembered for 7 days; failures (timeouts, errors, refused hosts) are never stored.
- **Residual risk: DNS rebinding.** The edge runtime's `fetch` resolves the host name again by
  itself and cannot be pinned to the address that was checked (https needs the certificate checked
  for the name, and a custom `Host` header is not honoured for http). The function re-checks the
  name right after the response and discards the title if it now points at a private address, but a
  request could already have been sent there. Treat that as a limit of the application-level check
  and restrict the edge runtime container's egress at the Docker network level so it can reach the
  public internet but not your LAN, the Docker host or other containers (for example a dedicated
  network plus firewall rules that drop private and link-local ranges, including
  `169.254.169.254`).

### Deploy

1. Apply the migration `supabase/migrations/20261110230000_link_titles.sql` to your Cache database.
2. Copy the folder `supabase/functions/link-title` into the functions volume of your Supabase
   stack (the directory served by the edge runtime, next to `main`), so it ends up as
   `functions/link-title/index.ts` and `functions/link-title/lib.ts`. Also copy the folder
   `supabase/functions/_shared` to `functions/_shared` (the address and page-reading helpers that
   `link-title` and `ai` both import).
3. Optional: set `LINK_TITLE_ORIGIN` in the edge runtime's environment to the address Cache is
   served from (scheme and host, no trailing slash, for example `https://cache.example.com`), to
   restrict cross-origin calls to it. Without it the function answers any origin (`*`); it still
   requires the owner's token.
4. Restart the edge runtime container.

## AI (Ollama and the `ai` edge function)

Cache's AI runs on your own [Ollama](https://ollama.com). The browser and the apps never talk to
Ollama; an owner-only edge function, `ai`, does, so the server keeps one index of your notes and
docs. It reads notes and docs only. Vault items and `.env` values never reach it, the index, a
prompt or a log.

- **What it does.** It reports whether Ollama is reachable and which models it has, builds an
  index of your notes and docs (each split into pieces and embedded), and answers search queries
  by words and meaning together. If Ollama is down, search quietly uses words only.
- **Who can call it.** Only the owner, exactly like `link-title`: the caller's token is checked
  with `cache_is_owner()` and every query runs under that token and row-level security. The
  service role key is never used.
- **Request time.** The function stops a request at about 60 seconds. A reverse proxy or CDN in
  front of the API may cut requests earlier than you expect (for example at 100 seconds), and a
  cut request loses its answer; the limit keeps the function inside it. A row that cannot be
  embedded in that time is retried later and set aside after three tries, then tried again a day
  later.

### Set up

1. Install Ollama on the machine that runs your Supabase stack and pull the models:
   `ollama pull gemma4:e4b` (chat) and `ollama pull embeddinggemma` (search, 768 dimensions).
   Other chat models work; a search model must produce 768 dimensions.
2. Ollama listens on `127.0.0.1:11434`, which containers cannot reach. Find the gateway address
   and subnet of your Supabase stack's Docker network:
   `docker network inspect <stack>_default` (`Gateway` and `Subnet` under `IPAM`).
3. Copy `deploy/ollama-proxy/` to the machine and put that gateway address into `nginx.conf` in
   place of `<cache-network-gateway>` and the subnet in place of `<cache-network-subnet>`. Start the proxy with `docker compose up -d` in that folder.
   It listens on `<gateway>:11435` and answers only addresses in that subnet and lets only `/api/version`, `/api/tags`,
   `/api/show`, `/api/ps`, `/api/embed`, `/api/chat` and `/api/pull` through to Ollama; every other path gets 403.
4. Add `OLLAMA_URL: http://<gateway>:11435` to the environment of the edge functions service in
   your Supabase stack's compose file.
5. Apply the migrations `supabase/migrations/20261112120000_ai_index.sql` and then
   `supabase/migrations/20261112130000_ai_index_marks.sql` to your Cache database.
6. Copy the folder `supabase/functions/ai` into the functions volume, next to `link-title`, so it
   ends up as `functions/ai/index.ts` (with `lib.ts`, `chunk.ts`, `budget.ts`, `ctx.ts`,
   `embed.ts`, `indexing.ts`, `ollama.ts`, `runtime.ts`, `search.ts`, `status.ts` and `sweep.ts`
   beside it).
7. Optional: set `AI_ORIGIN` in the edge runtime's environment to the address Cache is served
   from, as for `link-title`.
8. Recreate the edge functions container so it picks up `OLLAMA_URL`.

The first time the app opens afterwards it indexes your notes and docs in the background; a
shared Ollama may need a few seconds to load the search model for the first piece.

### Research with web access (optional)

Research can search the web through your own [SearXNG](https://docs.searxng.org/) and read the
best few result pages. Cache never talks to a search engine itself, and nothing from your notes is
sent anywhere: only short search queries written from your question go to SearXNG, and only the
pages SearXNG returned are fetched.

1. Run a SearXNG for Cache, bound to loopback only, with the JSON format enabled and the
   `mojeek` and `wikipedia` engines (neither needs an API key). Cache asks for exactly those two
   per request and never changes SearXNG's settings; if `mojeek` is not enabled, every search
   comes back empty. Mojeek is marked inactive in SearXNG's defaults, so switch it on. A
   `settings.yml` that does this:

   ```yaml
   use_default_settings:
     engines:
       keep_only: [mojeek, wikipedia]
   server:
     limiter: false
     image_proxy: false
   search:
     formats: [json]
   engines:
     - name: mojeek
       inactive: false
       disabled: false
     - name: wikipedia
       # Articles as results too, not only infoboxes, so Research can cite and read them.
       display_type: [infobox, list]
       disabled: false
   ```

   Run the `searxng/searxng` image with this file mounted at `/etc/searxng/settings.yml`, a
   random `SEARXNG_SECRET` in its environment and its port published on `127.0.0.1` only.
   Searches of one run are sent about 1.5 s apart because Mojeek answers bursts with a CAPTCHA;
   while it does, Research says it could not reach SearXNG.
2. Make it reachable from the edge functions container the same way as Ollama: a second `server`
   block in the proxy's `nginx.conf`, listening on `<cache-network-gateway>` at another port (for
   example `8081`), with the same `allow <cache-network-subnet>; deny all;`, that passes only
   `GET /search` and `GET /healthz` to SearXNG and answers every other path with 403:

   ```
   location = /search { proxy_pass http://127.0.0.1:<searxng-port>; }
   location = /healthz { proxy_pass http://127.0.0.1:<searxng-port>; }
   location / { return 403; }
   ```

   A rate limit on `/search` keeps a stuck client from hammering Mojeek: put
   `limit_req_zone $binary_remote_addr zone=cache_search:1m rate=30r/m;` in the `http` block and
   `limit_req zone=cache_search burst=10 nodelay;` in `location = /search` (a run needs at most 5).

3. Add `SEARXNG_URL: http://<gateway>:8081` next to `OLLAMA_URL` in the environment of the edge
   functions service and recreate that container. Without `SEARXNG_URL`, Research runs on your
   notes only.
4. Apply `supabase/migrations/20261112200000_ai_research.sql`, copy the updated
   `supabase/functions/ai` folder and the `supabase/functions/_shared` folder (as for `link-title`),
   and restart the edge functions container.

Pages are read through the same private-address guard as link titles (only http and https on ports
80 and 443, every resolved address must be public, at most three redirects, 5 seconds and 256 KB
per page, text or HTML only), so restricting the container's egress as described above applies to
Research too. A run uses up to 5 searches and 8 pages. The write-up continues across requests when
one request's time runs out, for up to about ten minutes in all.

### Tools (MCP servers, optional)

Ask and Research can call tools of MCP servers you add in Settings. The `ai` function reaches them
over HTTP from the edge functions container, so a server on your network (for example
`http://192.168.x.x:8931/mcp`) must be reachable from that container; loopback, link-local and
cloud-metadata addresses are always refused. Approvals for tools that change things are kept in the
`ai_tool_pending` table by the function using `SUPABASE_SERVICE_ROLE_KEY`, which a standard Supabase
stack already passes to the edge functions container. Apply
`supabase/migrations/20261113090000_ai_tools.sql`, copy the updated `supabase/functions/ai` and
`supabase/functions/_shared` folders and restart the edge functions container.

As with link titles, a server's host name could in theory be re-pointed at a refused address between
the check and the request (DNS rebinding): the edge runtime cannot pin the address, so the request
may still be sent, but its answer is discarded. Servers you add yourself are as trusted as the
network you put them on.

## Images

Pictures in notes and docs live in a private Storage bucket, `images`, that
`supabase/migrations/20261216100000_images.sql` creates with its access policies. Policies on
`storage.objects` can only be made by the role that owns it (`supabase_storage_admin`), so apply
this migration as `supabase_admin`, or as a role that is a member of `supabase_storage_admin`. If
the role you use is neither, the migration fails at that step, after its earlier parts have run,
so apply it in one transaction (`psql -1 -v ON_ERROR_STOP=1 -f …`; the Supabase CLI already wraps
each migration in one) and a failure leaves nothing half done. Either run it with
`-U supabase_admin`, or first run, as `supabase_admin`:

```sql
grant supabase_storage_admin to postgres;
```

To try it first without keeping anything, run `supabase/tests/images_migration_check.sql` with
`psql -v ON_ERROR_STOP=1 -f …` as that same role: it applies the migration and checks it inside
one transaction that is rolled back.

Then apply `supabase/migrations/20261217100000_images_line_match.sql` the same way: it makes the
server count an image only where its token sits alone on its line, as the apps do. Its own
rolled-back check is `supabase/tests/images_line_match_check.sql`.
