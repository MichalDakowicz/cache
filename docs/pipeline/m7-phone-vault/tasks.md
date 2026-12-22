---
status: active
---
# Vault and Envs on the phone (M7)

## Now
Branch `feat/mobile-vault`, draft PR #52, root checkout, everything committed. Boards (PR #51) and CI
(PR #49) are in `main`. Slices 2 and 3 are done. Slice 1 is built and passed its QA on the emulator,
but it is HIGH and has had no independent review, so it is not ticked. No agent is running.

Next, in this order:
1. Independent review of slices 1 and 2 (`git diff origin/main...`), with the points below.
2. Fix what it finds, tick slice 1, then slice 4.

For the review:
- `refreshSecretsCopy` can finish after a save made on this phone and put the older row back in the
  copy. Settle it before the phone can edit (slices 5 and 8).
- `refreshSecretsCopy` checks for a session once and then reads five tables. If the session ends in
  between, the server answers with empty lists, which would empty the copy.
- On the test server a realtime subscriber that is not signed in gets an empty event when a vault row
  changes. Not checked on the real server.
- Clearing a copied password while Cache is in the background also clears something copied later from
  another app: Android 10+ does not let Cache look first.

Slice 1, seen on the final build: list and detail in both themes, copy with the hidden preview, masked
again after the background, Back, no match, offline cold start, fingerprint (unlock, cancel, a newly
enrolled finger falls back to the password), nothing secret in the log or in the app's files, disconnect
removes the key. Seen only on the build before: clearing the clipboard and locking in the background,
wrong password.
Slice 1, not seen on a device: the "Couldn't save" card line, a vault that was never set up, the re-ask
after days, the offline limit, remote sign-out, password change, clearing the clipboard after Android
killed Cache, a Keystore that fails, a real fingerprint reader.

Defaults taken, the owner can overturn them:
- Going from Fingerprint to Nothing while locked asks for proof first; the web does not.
- After switching from Password to Fingerprint, the fingerprint works from the next password unlock on,
  as on the web.

For later slices:
- The env merge with its Undo still lives in the web's `envMergeActions`; slice 9 moves it to core
  together with its tests.
- Restoring an env file into a project that has one with the same name keeps both. Refusing it would
  need new wording from the owner.
- The page-close fix (`d8919ea`) helps the live web only after a deploy: ask the owner.
- Example secrets in code and docs trip the repo's secret scan, and it reads every commit of a PR. Leave
  such values out from the first commit.

Rig: `private/android.md`, "M7 QA" (emulator `cache-m7`, local test server). Checks: `npm run
typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Slices
- [ ] 1. **HIGH** Lock, key storage, ciphertext copy, dock, reading and copying logins. Boards 17,
  58–63, 78, 79. Covers P1–P6. `apps/mobile`, `packages/core/src/{secrets,lock,sync}`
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
