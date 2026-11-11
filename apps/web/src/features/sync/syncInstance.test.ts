import { describe, expect, it, vi } from 'vitest';
import { isLocalError } from './localError';
import {
  getSyncEngine,
  isLocalCopyGone,
  onSyncResumed,
  resumeSync,
  wipeLocalCopy,
} from './syncInstance';

describe('a wiped local copy', () => {
  it('opens no new store until sync resumes, then tells the savers', async () => {
    const resumed = vi.fn();
    onSyncResumed(resumed);

    await resumeSync();
    expect(resumed).not.toHaveBeenCalled();

    await wipeLocalCopy();
    expect(isLocalCopyGone()).toBe(true);
    const refused = await getSyncEngine().then(
      () => null,
      (e: unknown) => e,
    );
    expect(isLocalError(refused)).toBe(true);

    await resumeSync();
    expect(isLocalCopyGone()).toBe(false);
    expect(resumed).toHaveBeenCalledOnce();
  });
});
