import { describe, expect, it, vi } from 'vitest';
import type { UnsyncedEdits } from '@cache/core';
import { readForDisconnect, requestDisconnect } from './disconnectRequest';

const run = (found: UnsyncedEdits | 'none' | 'unknown') => {
  const r = {
    read: async () => found,
    disconnect: vi.fn(),
    confirm: vi.fn(),
    unreadable: vi.fn(),
  };
  return requestDisconnect(r).then(() => r);
};

describe('requestDisconnect', () => {
  it('goes straight through when everything is on the server', async () => {
    const r = await run('none');
    expect(r.disconnect).toHaveBeenCalledOnce();
    expect(r.confirm).not.toHaveBeenCalled();
  });

  it('asks first when edits would be lost', async () => {
    const edits = { edits: 2, items: [] };
    const r = await run(edits);
    expect(r.confirm).toHaveBeenCalledWith(edits);
    expect(r.disconnect).not.toHaveBeenCalled();
  });

  it('does nothing but say so when the copy cannot be read', async () => {
    const r = await run('unknown');
    expect(r.unreadable).toHaveBeenCalledOnce();
    expect(r.disconnect).not.toHaveBeenCalled();
  });
});

describe('readForDisconnect', () => {
  it('never says nothing is waiting for a copy that could not be opened', async () => {
    expect(
      await readForDisconnect(
        async () => 'none',
        () => true,
      ),
    ).toBe('unknown');
  });

  it('passes the answer through for a copy that was read', async () => {
    expect(
      await readForDisconnect(
        async () => 'none',
        () => false,
      ),
    ).toBe('none');
  });
});
