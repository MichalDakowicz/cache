---
status: active
---
# Vault and Envs on the phone (M7)

## Now
Branch `feat/mobile-vault` (from `docs/mobile-vault-boards`, PR #47, boards and docs only, waiting for
the owner's yes to merge). Slices 1 and 2 are being built by two agents started from the old
orchestrator chat. Nothing else is running.
Next: written when both are in.

Rig: `private/android.md`, "M7 QA" (emulator `cache-m7`, local test server). Checks: `npm run
typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Slices
- [ ] 1. **HIGH** Lock, key storage, ciphertext copy, dock, reading and copying logins. Boards 17,
  58–63, 78, 79. Covers P1–P6. `apps/mobile`, `packages/core/src/{secrets,lock,sync}`
- [ ] 2. Shared vault and env rules in core, and env files in the web's Trash. Board 65. Covers the web
  half of P11. `packages/core/src/{vaultView,envView}`, `apps/web`
- [ ] 3. CI: `.github/workflows/ci.yml` with the four checks above. The repo is public, so
  `ubuntu-latest`, never `self-hosted`. Small, its own PR to `main`; do it first, the other PRs need it.
- [ ] 4. Open env file, read only: project list, file, show, copy a value, Copy file. Boards 70, 71
  (without "Paste .env" and "KEY=value"). Covers P4 for envs. `apps/mobile/src/features/envs`
- [ ] 5. **HIGH** New login, edit, delete with Undo, the ⋯ sheet and the hold menu. Boards 62 (right),
  64, 66. Covers P7, P9. `apps/mobile/src/features/vault`
- [ ] 6. Password generator and password history. Boards 68, 69. `apps/mobile/src/features/vault`
- [ ] 7. One-time key: typed, pasted, from a screenshot, scanned. Board 67. Reuses `useQrScan`.
  `apps/mobile/src/features/{vault,connect}`
- [ ] 8. **HIGH** Env editing: change a value, add a key, rename, delete with Undo, new project and
  file, the menus. Boards 72, 74–76. Covers P8, P9. `apps/mobile/src/features/envs`
- [ ] 9. **HIGH** "Paste .env" with the merge, its toast and Undo; never blanks a stored value. Boards
  71, 73. Covers P8. `apps/mobile/src/features/envs`
- [ ] 10. Trash on the phone: logins, env files and projects. Board 65. Covers P11.
- [ ] 11. Search: logins, env files and keys by name, and the "Vault is locked" row. Board 77. Covers
  P10. `apps/mobile/src/features/search`
- [ ] 12. Finish: every proof once on the final build, boards against screenshots in both themes,
  `docs/STATE.md`, `docs/TASKS.md`, remove the test rig (`private/android.md` says how), and offer the
  owner the APK.
