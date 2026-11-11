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
   `functions/link-title/index.ts` and `functions/link-title/lib.ts`.
3. Optional: set `LINK_TITLE_ORIGIN` in the edge runtime's environment to the address Cache is
   served from (scheme and host, no trailing slash, for example `https://cache.example.com`), to
   restrict cross-origin calls to it. Without it the function answers any origin (`*`); it still
   requires the owner's token.
4. Restart the edge runtime container.
