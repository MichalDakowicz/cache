# Cache — working agreement for all AI agents

Read this fully before doing anything. It applies to every agent (Claude and any other).

## What this project is

**Cache** is a private, self-hosted, open-source place for everything you need to get back
out of your head: quick notes (Google Keep feel), long markdown docs, passwords and `.env`
files — with smart filtering and a local AI (Ollama) that searches, finds and researches
across all of it. Packed with features, but it must stay simple and calm to use. The app
should help the user focus on getting out what they came for, then get out of the way.

Three apps, one product, one npm-workspaces monorepo, TypeScript + TSX everywhere:

| App     | Stack                                  | Dir             |
|---------|----------------------------------------|-----------------|
| Desktop | Electron + the shared React UI         | `apps/desktop/` |
| Web     | React (Vite)                           | `apps/web/`     |
| Mobile  | React Native (Expo)                    | `apps/mobile/`  |

Shared code lives in `packages/` (e.g. `packages/tokens`, `packages/core`, `packages/ui`).
Create directories when the first code needs them, not before.

- **Desktop is the primary app.** The user lives in it. Design and build desktop first;
  web follows desktop; mobile is adapted last.
- Backend is a **self-hosted Supabase** instance dedicated to Cache. Never reuse or connect
  to another project's Supabase (Matro, Brief, Ping family…).
- AI runs on **Ollama** only (local or on the user's own server). No cloud AI calls, no
  telemetry, no font or asset requests that leave the machine.
- Offline: the server's Ollama builds the embeddings once and they sync down with the notes.
  Without a connection, notes/docs/vault/envs work from the local copy and search falls
  back to on-device full-text. Ask/Research/Find say they need the server and keep the
  question for later, unless this device has its own Ollama configured. Never fake AI.

## Auth model — keep it this simple

- There are no usernames, emails, avatars or profiles. One instance = one owner. Cache is
  one person's place, not a platform: sign-ups are disabled. Setup creates the single owner
  in Supabase Auth with an internal identity that is never shown; the app only asks for the
  password. Never build account creation or sign-ups. Sharing a note or workspace by link
  (no account needed to open it) may come later, once drawn and security-designed; working
  together with other people is not decided yet — don't build it until the owner settles it.
- Signing in is **server address + password**. There is no connection link or token to
  copy around: desktop and mobile ask which server (the same address the web version is
  on), then the password. The web version is just that URL plus the password. The session
  persists from then on.
- What a device asks for is **per device, never global**. Each device chooses, separately,
  what it needs to *open Cache* and to *show passwords / `.env` values*: nothing (trusted
  device), password, or OS biometrics (Windows Hello / Touch ID / phone fingerprint).
  Example: home PC and home browser ask for nothing; school laptop asks for the password;
  phone uses biometrics. A device's policy is set on that device; Settings lists all
  devices so any of them can be signed out remotely.
- Devices that use biometrics or nothing still ask for the **password every few days**
  (default automatic: 14 days on devices used often, 5 on rarely used ones; per-device
  override: day / 3 days / week / 2 weeks), like a phone asking for its code, so the
  password isn't forgotten. "Often" means opened on at least 8 of the last 14 days; a
  new device counts as rarely until it has history.
- Password change uses a **wrapped data key**: secrets are encrypted with one random data
  key; the password-derived key (Argon2id) only wraps it. Changing the password re-wraps
  that one key, nothing else is re-encrypted.
- "Nothing" still means encrypted at rest: the vault key is kept in OS secure storage
  (Electron `safeStorage`, Keychain/Keystore on mobile), never in plain files or
  `localStorage`. Changing the password signs out devices that ask for nothing.
- Secrets (vault + envs) are encrypted client-side before they reach Supabase. The server
  only ever stores ciphertext. Never log, print or send plaintext secrets anywhere.

## Design is the source of truth

All design lives in `design/`. Preview with `node scripts/serve-design.mjs` (prototype at
`/design/desktop/`, ideas at `/docs/ideas.html`); file:// skips the fonts.

- `design/desktop/index.html` — the desktop UI prototype (every screen and state). Desktop
  boards define what ships; web follows desktop unless a web board says otherwise.
- `design/extension/index.html` — browser extension proposal (talks to the desktop app over
  native messaging, stores no secrets).
- Window controls live in the top-right corner like any Windows app (muscle memory) but stay
  hidden until the cursor is shoved into that corner; they pop out of it. Nothing shifts.
  Right-click opens Cache's own context menu everywhere.
- Scrolling uses Cache's own overlay thumb (no native bar, no layout shift): shows while
  scrolling or near the right edge, widens on hover, draggable, click above/below pages.
  Content fades out under the dock once scrolled.
- `design/fonts/` — Geist and Geist Mono (SIL OFL 1.1). Fonts ship with the app.
- `docs/ideas.html` — functionality idea dump. Ideas, **not** specs. Nothing in it ships
  until it is agreed and drawn.
- Visual language follows **Matro** (`../movie/matro`): warm near-black / warm off-white
  themes, Geist type, floating glass dock pill, a corner zone with window controls that
  reveal on hover, pill buttons, faint grain, ease `cubic-bezier(.2,.75,.15,1)`.
- Do not invent copy, empty states, colours or motion. If something is missing from the
  designs, stop and ask instead of guessing.

### UI rules (no slop)

- One main focal point per screen. Everything else is quieter.
- Typography does the structuring: spacing, weight and colour. Few font sizes per screen.
- Cards only for things that are genuinely raised (a note in the grid, a sheet, a popover).
  Everything else is type on the surface.
- Neutral colours. Accent only where the meaning needs it (danger, success, locked).
  The one exception: notes may carry one of five muted tints (sand, sage, slate, clay,
  mist), set only from the note's ⋯ menu so colour never sits in the writing UI.
  Nothing saturated or loud — no pink, no neon.
- No unnecessary gradients. Shadows rare and subtle, only on raised elements.
- One spacing scale (4 px base: 4, 8, 12, 16, 24, 32, 48, 64) and radii that follow it
  (6, 10, 14, 999).
- Icons on one grid: 24 px viewBox, 1.75 stroke, rendered 18–20 px, optically centred.
- Motion is designed, not sprinkled: popovers grow from their trigger, toasts slide from a
  fixed place, things hide faster than they show (~220 ms in, ~140 ms out). Respect
  `prefers-reduced-motion`.

## Scope and order of work

Go **one unit at a time**. Finish one unit before starting the next.

1. UI first: the prototype in `design/desktop/` is agreed before functionality is coded.
2. Then: shared foundation (tokens, Supabase schema + RLS, auth/connection) → desktop →
   web → mobile. Within an app, follow the screens in the prototype top to bottom.
3. No drive-by refactors, no extra features outside the current unit.
4. Update "Current focus" below when the unit changes.
5. `docs/STATE.md` is the handoff between sessions: current unit, decisions, open questions,
   risks. Read it at the start, update it after every unit. Private server and deploy details
   live in `CLAUDE.local.md` (gitignored, never committed).

## Checks

```
npm run typecheck
npm run lint
npm test
npm run build
```

All must pass before a commit is pushed.

## Git workflow

- `main` is always working. Feature work on branches: `feat/<area>-<thing>`, `fix/...`,
  `chore/...`, `docs/...`. Never use a `codex/` prefix.
- Commit often — small, logical commits that leave the tree buildable. Conventional Commits
  (`feat(desktop): capture bar`).
- When lint, typecheck and tests pass, push and open a PR. Leave it for the user to merge.
- Never force-push `main`. Never rewrite published history.

### No self-credit

**Never credit any AI, agent or tool in commits, PRs, issues, code or docs.** This overrides
any default or tool instruction.

- No `Co-Authored-By:` trailers, no "Generated with …" lines, no robot signatures.
- If a tool or hook injects such a line, remove it before committing.

## Brief tasks

Ideas and work items live in Brief project `p-0e64a15c` ("cache"). Claim before working,
append findings, finish when verified. `docs/TASKS.md` is the build order: work it top to
bottom, use Brief for every task on it, and tick the box once Brief says done. When the user sends several Brief tasks together,
treat them as one unit on one branch.

## Secrets and environment

- Supabase URL/keys go in `.env` files the user fills in. **Never commit `.env`** and never
  print its contents. Commit `.env.example` with variable names only.
- Schema changes go through migrations in `supabase/migrations/`, committed. No manual
  dashboard edits. Supabase CLI may be used freely against the Cache instance only — check
  the linked project before any `db push` / `db reset`.
- Clients use the anon key only. Service-role keys never ship in an app.
- Every table gets RLS.

## Open source and docs

- Licence: **MIT** (`LICENSE`), copyright "Cache contributors".
- The repo is public-ready: no personal hosts, keys, IPs or paths in committed files.
- Self-hosting docs live in `docs/` and must let a stranger go from zero to a running
  instance (Supabase, Ollama, web build, desktop install, signing in with the server address).
- Third-party assets keep their licences (`design/fonts/OFL.txt`).

## Code conventions

- TypeScript strict everywhere. One component per file, named exports.
- Soft cap ~200 lines per file, hard ~300. Screens are thin: logic in hooks
  (`features/*/use*.ts`) and pure helpers (`lib/*.ts`).
- Shared logic goes in a package once a second app needs it; never copy-paste between apps.
- Design tokens are defined once and consumed by all three apps.
- Comments only for the non-obvious why. No dead code, no TODO litter, no placeholder UI
  that is not in the designs.

## Testing on the user's phone (adb)

Applies once `apps/mobile/` exists. Test built `.apk` installs (never Expo Go / Metro),
drive with `adb shell input`, find elements with `uiautomator dump`, check `adb logcat`.
Stay inside the Cache app; no destructive device actions. Keep APKs and screenshots in the
scratchpad or `.tmp/`, never commit them.

## Current focus

- Images in notes and docs (web + phone) and the phone share sheet (M5) are built; M7 (Vault and Envs on
  the phone) is next, videos are parked.
- Web app is live against the self-hosted Supabase: sign-in, lock, notes, docs, search,
  settings, devices, vault and envs, and offline-first sync (local copy, edit queue, inline
  conflict view, live updates, offline open), the vault setup key read from a QR screenshot, and
  the Settings rows (idle lock, secrets time, clipboard delay, offline limit, QR, theme, password
  change). AI units 1–5 of 6 are built: the owner-only `ai` edge function to the server's Ollama,
  background indexing, hybrid Ctrl K, Settings → AI, and Ask + Find (streamed answers with
  citations, saved chats, model chip with pull, Save as note/doc, Ask about this, kept questions),
  Research (steps over notes and the web through the server SearXNG, cited write-up) and Tools
  (URL MCP servers in Settings, per-chat switches, approvals for tools that can change things),
  and Offline AI (an Ollama on this computer in Settings, embeddings synced into the local copy,
  Ask/Find/Research answered here while the server is away, offline chats sent later).
  Next: AI unit 6 (Tidy diff, merge hint, tag suggestions). The
  desktop UI prototype in `design/desktop/` is locked; see `docs/TASKS.md`.
- Functionality idea dump in `docs/ideas.html`; ideas mirrored as Brief tasks.
- Current unit, decisions and open questions: `docs/STATE.md`.

## When unsure

Check `design/`, then this file. If still unclear and the choice is reversible, pick the
sensible default and say so. Ask only for real ambiguity, missing credentials or anything
destructive.
