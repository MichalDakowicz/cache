---
status: active
---
# Vault and Envs on the phone (M7)

## Now
Paused by the owner on 2026-12-22 after the first stage. No agent is running, the test rig is stopped.
Slices 1–3 are in `main` (PR #52, #49), reviewed, the web is deployed and the owner's phone has the build
(both 2026-12-22, on the owner's yes for that one deploy and that one install; the next ones need a new
yes).

Next: a new branch from `main`, then slice 4.

Before the phone can edit (slices 5 and 8):
- `refreshSecretsCopy` can finish after a save made on this phone and put the older row back in the copy.
  Fix: a counter in `copy.ts`, raised by `mirrorRow` and `forgetRows`; the refresh notes it first and reads
  again if it moved. Comparing `updated_at` misses new and deleted rows.
- Known offline, `getRow` answers from the copy, also for a write that reads first.
- Tests that each way out (password change, sign-out, removal, a policy changed elsewhere) drops the key.

Slice 1, not seen on a device: the "Couldn't save" card line, a vault that was never set up, the re-ask
after days, the offline limit, remote sign-out, password change, clearing the clipboard after Android
killed Cache, a Keystore that fails, a real fingerprint reader. Slice 12 covers them.

Defaults taken, the owner can overturn them:
- Going from Fingerprint to Nothing while locked asks for proof first; the web does not.
- After switching from Password to Fingerprint, the fingerprint works from the next password unlock on,
  as on the web.
- A copied password is cleared in the background even if something else was copied since: Android 10+
  does not let Cache look first.

For later slices:
- The env merge with its Undo still lives in the web's `envMergeActions`; slice 9 moves it to core
  together with its tests.
- Restoring an env file into a project that has one with the same name keeps both. Refusing it would
  need new wording from the owner.
- Example secrets in code and docs trip the repo's secret scan, and it reads every commit of a PR. Leave
  such values out from the first commit.

Rig: `private/android.md`, "M7 QA" (emulator `cache-m7`, local test server). Checks: `npm run
typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Slices
- [x] 1. **HIGH** Lock, key storage, ciphertext copy, dock, reading and copying logins. Boards 17,
  58–63, 78, 79. Covers P1–P6. `apps/mobile`, `packages/core/src/{secrets,lock,sync}`. Proof:
  independent review, a release build on the emulator, offline unlock in under a second.
- [x] 2. Shared vault and env rules in core, and env files in the web's Trash. Board 65. Covers the web
  half of P11. `packages/core/src/{vaultView,envView}`, `apps/web`. Proof: all checks
  green, and restore, Undo, delete, lock and offline tried in the browser against the test server.
- [x] 3. CI (PR #49): `.github/workflows/ci.yml` with the four checks above. The repo is public, so
  `ubuntu-latest`, never `self-hosted`. Its own PR to `main`, first: nothing merges without it.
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
