# Orchestration: project

How agents ship and track this project. Rules and testing live in CLAUDE.md; the goal lives in
goal.md; the session handoff is `docs/STATE.md` (handoff.md only points to it).

## Project

- Root: `cache` (npm-workspaces monorepo)
- Layout: `apps/web` (Vite React), `apps/mobile` (Expo, Android), `apps/desktop` (waits),
  `packages/core`, `packages/tokens`, `packages/ui`; `supabase/` migrations and edge functions
- Design source: `design/desktop/index.html` (web follows desktop); phone boards in
  `design/mobile/`
- Task list: `docs/TASKS.md` → "Order" (mobile track first)
- Brief: `p-0e64a15c` ("cache")
- Regression pass at session start: only when stale

## Shipping

- Autonomy: push. Commit and push the feature branch, open the PR, merge it once CI is green and the
  proof is in (owner, 2026-12-22); ask before every deploy.
- Branch: one per unit, `feat/mobile-<thing>` from an up-to-date `main` (TASKS naming); base
  `main`
- Deploy: see `local.md` (private, gitignored) or `CLAUDE.local.md`
- Smoke-test URL: see `local.md`
- Always ask first: migrations, server or infra changes, anything touching the owner's data

## Testing

CLAUDE.md "Checks" and "Testing on the user's phone (adb)", plus CLAUDE.local.md "Dev servers"
and "QA environment". Web QA runs in the owner's unlocked `seed` tab on `localhost:5200`: never
reload it, never type the password, QA data only ("QA …"), deleted after.

## Models

builder, tester: `claude-sonnet-5-6` · gap auditor: `claude-opus-5-6` (owner, 2026-12-21). Start them
with `delegate_task` and the exact id: the native `sonnet` alias still ran 5.5 on that day.

## Open questions

<!-- Waiting on the owner. Never resolve these yourself. -->
- None yet.
