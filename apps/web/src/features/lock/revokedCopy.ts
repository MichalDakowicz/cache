import { wipeAiLocal } from '../ask/wipe';
import { clearAllDrafts } from '../docs/draft';
import { wipeLocalCopy } from '../sync/syncInstance';
import { forgetDeviceKey } from './deviceKey';

/**
 * This device was removed in Settings → Devices: its copy of notes and docs, the edit queue and the
 * drafts go (drafts hold plaintext notes; the wipe also stops savers writing new ones).
 */
export async function wipeRevokedDevice(): Promise<void> {
  clearAllDrafts();
  wipeAiLocal();
  await wipeLocalCopy();
  await forgetDeviceKey();
}
