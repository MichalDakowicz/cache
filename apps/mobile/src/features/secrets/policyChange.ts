import { keepsKey, type Policy } from '@cache/core';
import { currentPolicy } from '../device/deviceState';
import { changePolicy } from '../device/policy';
import { passwordDue } from '../lock/lockStore';
import { forgetKey, loadKeyBytes, saveKey } from './keyKeeper';
import { secretsSession } from './session';
import { offlineTooLong } from './unlock';

/**
 * Changes what this phone asks before showing secrets, and moves or deletes the kept key at once.
 * A weaker way in (nothing, or the fingerprint) is only taken from someone who can open them now:
 * an open session, or the current method. 'needs-password' means neither was there.
 */
export async function changeSecretsPolicy(next: Policy): Promise<'done' | 'needs-password'> {
  const from = currentPolicy().secrets;
  if (next === from) return 'done';
  const loosens = next !== 'password';
  // reading the kept key is the proof, and what is moved to the new place
  const bytes = loosens && !passwordDue() && !offlineTooLong() ? await loadKeyBytes(from) : null;
  try {
    if (loosens && !bytes && !secretsSession()) return 'needs-password';
    await applySecretsPolicy(next, bytes);
    return 'done';
  } finally {
    bytes?.fill(0);
  }
}

/** For a change already proven; without bytes the next unlock stores the key. */
export async function applySecretsPolicy(next: Policy, bytes: Uint8Array | null): Promise<void> {
  const from = currentPolicy().secrets;
  await changePolicy({ secrets: next });
  const now = currentPolicy().secrets;
  // the server refused, or the fingerprint was not confirmed: the key stays where it is
  if (now === from) return;
  await forgetKey();
  if (bytes && keepsKey(now)) await saveKey(now, bytes);
}
