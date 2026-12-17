import { describe, expect, it, vi } from 'vitest';
import { createEpoch } from '../../lib/epoch';
import { guardPaste } from './pasteGuard';

describe('a paste across a sign-out', () => {
  it('is deleted, not added, when it arrives after the run it was made in', () => {
    const epoch = createEpoch();
    const mine = epoch.generation();
    const live = () => !epoch.forgotten() && epoch.generation() === mine;
    const take = vi.fn();
    const drop = vi.fn();
    const paste = guardPaste(live, take, drop);
    paste({ uri: 'file:///cache/pasted-images/1.png' });
    expect(take).toHaveBeenCalledOnce();
    epoch.forget();
    paste({ uri: 'file:///cache/pasted-images/2.png' });
    // signed in again: still not this run's
    epoch.start();
    paste({ uri: 'file:///cache/pasted-images/3.png' });
    expect(take).toHaveBeenCalledOnce();
    expect(drop.mock.calls).toEqual([
      ['file:///cache/pasted-images/2.png'],
      ['file:///cache/pasted-images/3.png'],
    ]);
  });
});
