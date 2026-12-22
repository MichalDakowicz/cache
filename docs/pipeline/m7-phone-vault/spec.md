# Vault and Envs on the phone (M7)

**Goal:** on the phone I can look up, copy, add, change and delete any login, one-time code or `.env`
value. Looking up and copying also works offline, and secrets open only the way this phone's settings
say.
**Not doing:** import, autofill in other apps, Ask / Find / Research, editing secrets offline (it says
"Could not reach the server", as on the web), comparing env files, the `.env.example` check, saving a
file to disk.

**Screens:** boards 58–79 in `design/mobile/index.html`, plus 09, 17 and 65 as redrawn there
(`node scripts/serve-design.mjs`, then `/design/mobile/`). They replace a `screens.md`. Dashed
"proposed" outlines are board notes, never UI. When a board is silent, the shipped web app decides.

## Behaviour
- The same rules as the web, from shared code in `packages/core` (`secrets`, `lock`, `vaultView`,
  `envView`); nothing is copied between the apps.
- Opening secrets follows "Showing passwords and envs" on this phone. Nothing: the key waits in the
  Keystore. Password: the key is only in memory. Fingerprint: the stored key itself needs the
  fingerprint, and a newly enrolled one makes Cache ask for the password.
- Secrets lock again after "Secrets stay open for", by the clock, also while Cache is in the
  background. The password is asked every few days and after "Offline for longer than".
- Only ciphertext is stored in the phone's copy. No secret or key reaches a log, a draft or an error.
- Signing out here or from another device, a removed device and a password change delete the key;
  signing out and removal delete the rows too.
- A copied secret is hidden from Android's clipboard preview and cleared on time.
- A save that fails says so and keeps what was typed.
- Copying takes one tap from an open login. Android Back goes up one level.

## Agreed with the user
- 2026-12-22: M7 includes adding, changing and deleting, not only viewing.
- 2026-12-22: boards 58–79 approved, with every "Proposal:" written under them.
- 2026-12-22: the dock has names under its icons (24 px) while they fit, icons only (26 px) when not:
  a very narrow screen or large text. Icons alone at 20 px were too small and at 36 px gigantic on
  the owner's phone. No status dot. A card that could not be saved
  says so itself, like "Edited in two places"; offline and waiting edits show only in Settings →
  Connection. Phone only: the web keeps its dot.
- 2026-12-22: in: password generator, password history, scanning a one-time key with the camera,
  "Paste .env". Off the phone: comparing env files, the `.env.example` check, saving to disk.
- 2026-12-22: Trash lists deleted env files and projects, on the phone and the web.
- 2026-12-22: tests use a throwaway local server with made-up logins and their own emulator. The
  owner's vault, their server and `cache-qa` are never used for tests.
- 2026-12-22: PRs are merged without asking once CI is green and the proof is in. **Deploys, migrations
  and server changes still need their "yes", every time.**
- 2026-12-22: every merged change to the mobile app is installed on the owner's phone without asking.
- Older decisions: `docs/decisions.md` (search "fingerprint", "Offline limit", "Vault/envs offline").

## Decided by me
- Deleted env cards read "matro / .env.production" or just "matro"; restoring says "Moved back to
  envs": the closest wording to the logins' own.

## Risk
High: passwords and keys. Slices marked HIGH get `pipeline-senior` and their own review. Way back: the
phone only adds a local key and ciphertext rows, so uninstalling the slice (previous APK) or signing
out clears them; nothing on the server changes shape and there is no migration. A failed edit must
never overwrite a stored value with an empty one.

## Proof
On the emulator `cache-m7` against the local test server, compared with the boards in both themes.
- P1: each policy (Nothing, password, fingerprint) opens secrets cold and warm, and a wrong password
  or a cancelled prompt does not (screenshots)
- P2: after enrolling another fingerprint Cache asks for the password (recording)
- P3: secrets are locked when coming back after the limit, also after the app was killed (output)
- P4: airplane mode and a restart: a login and an env value still open and copy (screenshots)
- P5: a copied password is hidden in Android's preview and gone on time while another app is in front
  (screenshot, output)
- P6: the app's files hold no known fake password and no key, and none after signing out (output)
- P7: a login added, changed and deleted on the phone shows on a second client, and the other way
  (output, screenshots)
- P8: the same for an env project, file and key, and for a pasted `.env` with Undo (screenshots)
- P9: a save without a connection says so and the text is still there (screenshot)
- P10: search finds a login and an env key by name, and shows only "Vault is locked" while locked
  (screenshots)
- P11: deleted logins, env files and projects come back from Trash, phone and web (screenshots)
