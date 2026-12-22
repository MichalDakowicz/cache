# Goal

_Set 2026-12-22 · status: moved. The goal now lives in `docs/pipeline/m7-phone-vault/`; work from there. This file is history._

**Goal.** On the phone I can look up, copy, add, change and delete any login, one-time code or
`.env` value. Looking up and copying also works offline, and secrets open only the way this phone's
settings say (M7).

**In scope.**
- A · Phone boards for Vault and Envs in `design/mobile/`, drawn from the approved narrow-width web
  boards, approved by the owner before any app code: place in the dock, the lock, Vault list and
  login, Envs list and file, editing, search results, and the empty, offline and error states.
- B · Opening secrets: Nothing, password or fingerprint, and the timers already in Settings (stay
  open, clear copied, offline limit); vault and env ciphertext in the phone's local copy.
- C · Vault: list, open, show, copy, live one-time code, add, change, delete (editing added by the
  owner, 2026-12-22).
- D · Envs: projects, files and keys, show and copy a value, copy the whole file, add, change,
  delete.
- E · Search finds logins and env keys by name.
- F · The new dock (icons only, tighter, no status dot; board 58), the failed-save line on cards
  (board 17), and deleted env files in Trash on the phone and the web (board 65).
- Password generator, password history, scanning a one-time key, "Paste .env" (boards 67–69, 71, 73).

**Not in this goal.** Import, autofill in other apps, Ask / Find / Research, editing secrets offline
(it says "Could not reach the server", as on the web), comparing env files, the `.env.example` check
and saving a file to disk on the phone.

## Done when

### Works
- [ ] Every flow runs on the emulator online and after a restart; reading and copying also offline;
  changes made on the web show up and changes made on the phone reach the web · proof: emulator run
- [ ] typecheck, lint, test, build green · proof: orchestrator run

### Looks
- [ ] Matches the approved boards in both themes · proof: emulator screenshots next to the boards

### Feels
- [ ] Copying takes one tap from an open login; Android Back goes up one level; nothing stutters
  while the password is checked · proof: tester run

### Holds up
- [ ] Only ciphertext is stored on the phone and nothing secret reaches logs · proof: tests + audit
- [ ] With fingerprint, the key itself needs the fingerprint, and a newly enrolled fingerprint makes
  Cache ask for the password · proof: emulator run + audit
- [ ] A copied secret is hidden from Android's clipboard preview and cleared on time · proof:
  emulator run
- [ ] Signing out, here or from another device, wipes the key and every row · proof: tests +
  emulator run
- [ ] An edit that fails says so and keeps what was typed · proof: emulator run
- [ ] Final Opus audit: no blocker or major · proof: audit report

### Shipped
- [ ] Boards PR, then app PR(s), opened; merge and APK on the owner's yes; TASKS and STATE updated ·
  proof: PR links

## Testing

Made-up logins on a throwaway local server (Docker on the owner's PC, owner's yes 2026-12-22) and an
emulator of its own, so no agent opens the owner's vault. Removed when M7 is done.

## Changes
- 2026-12-22: editing on the phone added (approved by the user)
- 2026-12-22: boards approved with their proposals; F and the four extras added (approved by the user)
