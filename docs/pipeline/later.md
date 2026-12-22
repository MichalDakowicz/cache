# Later

Findings that nobody meets in ordinary use. Rules: the pipeline skill's `merge.md`, "Fix now or later".

- [ ] Share sheet: pictures still being copied are lost, when Android kills Cache while a card you typed on is waiting.
- [ ] Share sheet: the keyboard does not open by itself, when a waiting card comes back after Android killed Cache.
- [ ] Doc pictures: the first checklist item splits in two, when a photo is added with the caret on the blank row above it after Android rebuilt the screen (`insertImageRows`, shared with the web).
- [ ] Doc pictures: the picture lands one row too high, when the title reopens as a list item or code after Android rebuilt the screen.
- [ ] Camera: the photo is lost, when it is accepted more than 5 minutes after opening the camera and Android killed Cache meanwhile.
- [ ] Doc pictures: a picture pasted from the keyboard vanishes, when the caret leaves the line before the copy finishes.
- [ ] Vault: with a network but an unreachable server, the phone and the web wait 7 to 30 seconds before the copy answers; the web also when it knows it is offline (`askServer`).
- [ ] Vault: a refresh still running while the phone moves to another server writes the old server's encrypted rows into the new copy (`mirrorTable`).
- [ ] Vault: the kept key can be written again, when the phone is removed during a switch between Nothing and Fingerprint (`policyChange.ts`).
- [ ] Vault: setting the clock back lengthens the open window by the time the app slept (`isExpired`).
- [ ] Realtime: someone who is not signed in learns that a vault or env row changed, without its id or content. Seen on the test server, not checked on the real one.
- [ ] App lock on the phone: the notes behind the lock screen can still be read by accessibility services such as TalkBack.
