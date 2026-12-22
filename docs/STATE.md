# Cache — state and handoff

What is going on now, what is open, and what bites. No personal hosts, keys, IPs or paths here
(those are listed in `CLAUDE.local.md`, which is gitignored).

- Owner decisions: `docs/decisions.md`. Search it before you decide or ask.
- Finished units, what is built and its known limits: `docs/archive/state-2026-12-22.md`.
- Running work: `docs/pipeline/`. Build order: `docs/TASKS.md`.

_Last updated: 2026-12-22._

## Current unit

- NOW: M7, Vault and Envs on the phone, viewing and editing. Everything about it (goal, decisions,
  slices, where it stands) is in `docs/pipeline/m7-phone-vault/`; start with `tasks.md`.
- Parked: videos. Waiting behind the phone: AI unit 6 (Tidy diff, merge hint, tag suggestions).

## Open questions (ask the owner, a/b/c/d)

- None open for unit 4.

- None open. Answered 2026-11-11: a device revoked while closed wipes its copy and queue as soon
  as the server refuses it (offline expiry keeps the copy until then); old QA data deleted (15
  docs, 29 notes); docs slash-command menu gets a board later as its own unit; "Secrets stay
  open for" / "Clear copied secrets after" become per-device rows in the Settings unit.

## Known risks

- Research web results depend on Mojeek answering the server. Mojeek shows a proof-of-work
  CAPTCHA to bursts and to plain scripted requests (SearXNG marks the engine inactive upstream
  for that reason); through SearXNG at ~1.5 s spacing it answered every query on 2026-11-13. If
  it starts answering with the CAPTCHA, Research shows "Couldn't reach SearXNG" and writes from
  notes; Wikipedia alone only adds exact-title articles. Next fallback: a key-based engine.
- Tools: a read-only tool runs without asking, so text the model read (notes, web pages, other
  tool results) can steer it into putting note text in a read-only tool's arguments. Notes are
  unmasked by the owner's choice; notes with credentials should be kept out of AI or moved to the
  vault. DNS rebinding can land one MCP request (with its token) on another address before the
  post-check; no pinning in the edge runtime. Tool results are saved with the chat in plaintext.
- Tools: tool definitions take a quarter of the window at most; on 4k/8k contexts large servers
  are offered without schemas or partly.
- Research not verified live: a write-up reaching the 380 s cap and continuing (unit-tested only),
  a kept research question sent with "Ask now", Save as note/doc of a research turn.
- Fetching result pages reveals the server's address to those sites; DNS rebinding to private
  services on ports 80/443 stays a residual risk (re-check after fetch); restricting the edge
  container's egress (docs/self-hosting.md) matters more now that any search-result host is
  fetched.

- AI unit 2 not verified live: a real model pull (only the input was opened; the pull path,
  continuation and the "Couldn't pull" line are unit-tested), an answer reaching the 380 s cap, the
  "Ask about this" text menu on a real selection, Save as a doc. The edge worker wall limit is
  400 s (`workerTimeoutMs` in the stack's functions `main` router); keep stream caps under it.
- The proxy now lets any container on the Cache stack network call /api/chat and /api/pull, not
  only the edge functions container (restricting by container IP is fragile; revisit if other
  containers join that network).
- Notes are indexed unmasked (owner's choice), so Find and Sources snippets can show
  credential-looking lines from notes.

- AI search cutoff 0.68 was tuned on 8 notes (relevant 0.49–0.65, unrelated ≥ 0.70); a short
  nonsense query can still land near a note that is itself random text ("zxqv" → a note holding a
  random string, 0.657). Revisit as notes grow.
- The repo checks don't type-check `supabase/functions/ai/index.ts` and the files only it imports
  (Deno imports). Before deploying the function, type-check it with a temporary tsconfig mapping
  `npm:@supabase/supabase-js@…` to node_modules and a small `Deno` declaration.
- The first Ctrl K query after the search model was unloaded falls back to words only (cold load
  ≈ 1.6 s vs the 800 ms budget); the palette warms the model on open and embed calls keep it 30 min.

- `link-title`: DNS rebinding between the address check and the fetch can't be pinned in the
  edge runtime; mitigated by a re-check after fetching. Recommend restricting the edge
  container's egress (documented in `docs/self-hosting.md`).
- Not verified in a real browser: the corner countdown (needs a timed secrets policy), Windows
  Hello, Firefox's masked password field, Ctrl+click on a link in a note's title line,
  clipboard-dependent toasts (the test browser blocks the clipboard).
- `apps/web/src/lib/mdTable.ts` has an unused `pipeRanges` helper — remove it.
- `apps/web/src/lib/links.ts` has its own `/^www\./` rule (also strips `www.com`); move it to
  core `stripWww` when that file is next touched.
- `packages/core/test/import.test.ts` is 301 lines (cap 300): split it when next touched.

## Project gotchas

- Vite on Windows serves half-written files: touch + curl every written file, workspace packages
  too (a stale `packages/core` module broke a reload with "does not provide an export").
- The vault secrets window is 5 minutes in the QA pane: Haiku testers are too slow for vault QA;
  the orchestrator runs vault checks itself in one or two javascript calls right after the unlock.
- QA QR images: generate with the `qrcode` npm package in the scratchpad (fake key
  `JBSWY3DPEHPK3PXP`), inject as data URLs, dispatch synthetic paste/drop/change events.
- Check chains must stop on a failed `npm test` (grep alone hides failures): check the exit code.
- Tests that wait for async crypto must wait for the result (`vi.waitFor`), not one macrotask.
- Haiku testers: tool steps are slow — toasts (3–8 s) expire before a click; poll for
  `.toast.show` and click its button in the same javascript call. Ref clicks can land off-screen;
  prefer javascript `.click()`.
- The test browser blocks clipboard writes and downloads; don't count those as app bugs.
- Plain-http title fetches: the edge runtime ignores a custom `Host` header.
- Policies use `public.cache_is_owner()` for RLS; new tables inherit no TRUNCATE etc.
- A config file bind-mounted on its own into a container: `sed -i` replaces the file (new inode),
  so the container keeps the old one; restart the container (a reload is not enough).
- The public API sits behind a proxy that cuts responses at 100 s; the `ai` function stops work at
  ~60 s. Edge workers: 150 s idle limit, 150 MB memory.
- Ollama on the server is shared with other projects: one request at a time, two models loaded.
  Count only bad payloads / 400 / 413 / 422 as a row's fault; timeouts and 5xx mean "Ollama busy".
- Moving web modules into core can create import cycles that only break at runtime in the
  browser ("Cannot access 'x' before initialization" at module load); typecheck, tests and the
  production build all passed while the web dev app crashed (2026-11-17, aiIndexing ↔ writes).
  After any refactor across web/core, load the web app in the browser before committing.
- Phone QA: `adb shell monkey -p … 1` injects one random key event, so the first screenshot after
  it can show Android's grey focus highlight over the capture field (not an app bug; it goes with
  the first touch). In Git Bash set `MSYS_NO_PATHCONV=1` before `adb shell … /sdcard/…`.
- Applying a migration file that was edited after it was applied changes nothing: re-apply the
  changed objects (e.g. `create or replace` the function) and check them with `pg_get_functiondef`.

- Function tests that import `supabase/functions/ai/*` from `packages/core/test` type-check those
  files under core's tsconfig: keep the imported helpers free of relative runtime imports (TS5097).
- Vault-style popovers right-align to their trigger; a trigger on the left needs `align: 'left'`.
- The pane freezes fade-ins until a screenshot: "missing" Sources/pills in a screenshot are usually
  a frozen animation; check computed opacity or take a second screenshot.

## Test data rules

- Create only notes/docs/vault items/env projects named "QA …" / "qa-…" with obviously fake
  values (`fake-…`, `example.test`, RFC TOTP key `JBSWY3DPEHPK3PXP`). Never type a real
  password. Delete QA data permanently when done (check titles before deleting).
- The owner's real notes and docs live in the same instance: testers never touch anything they
  didn't create.

## Reminders for the owner

- None open (owner marked them done 2026-11-15). Done: PRs #17, #18, #19 merged and the web
  deployed (20261115124542); the pasted password changed (owner); the "serwer" note is kept out
  of AI (its card still shows the sudo line); this pane opens without asking (owner's choice for
  this browser, see below). The homeserver MCP HTTP mode is on branch `feat/mcp-http-mode` in the
  homeserver repo, not merged there.

- The browser pane's policies (changed by the owner on 2026-11-12): opens without asking, nothing
  for secrets, Lock after Never, offline limit Never.
- The four stale "Chrome on Windows" device rows are gone (checked 2026-11-11 late); Settings →
  Devices lists this computer and one other Chrome on Windows that opens without asking.
- Password changed by the owner on 2026-11-12 (the old one was pasted in a chat); all other
  sessions ended, so the other browsers sign in again with the new password.

## Remaining work after this unit

- Owner, 2026-11-15: the aim is to move fully from Google Keep, so the mobile app comes next and
  must be fully usable on its own; on the PC the website is enough for now (the Electron desktop
  app waits). In parallel, the web UI gets a responsive pass for narrow windows, split screen and
  phone width. A Chrome extension that works with the server directly is a new task (Brief
  4b87c423).

1. Mobile app (Expo, `apps/mobile`) to replace Google Keep, with the Keep import.
2. Responsive web UI (narrow, split screen, phone width): done and deployed 2026-11-16 (PRs #24, #25).
3. AI unit 6 (Tidy / hints).
4. Self-hosting release.
5. Desktop (Electron), browser extension (desktop-based 2eacec42 or server-based 4b87c423).
6. Pasted images and videos (storage bucket), agent access (needs boards), CLI.
