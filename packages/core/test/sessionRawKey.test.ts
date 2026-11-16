import { describe, expect, it, vi } from 'vitest';
import { sessionFromRawKey } from '../src/secrets';

describe('sessionFromRawKey', () => {
  it('zeroes its own copy of the key bytes once imported', async () => {
    const spy = vi.spyOn(crypto.subtle, 'importKey');
    const key = crypto.getRandomValues(new Uint8Array(32));
    const session = await sessionFromRawKey(key);
    expect(session.locked).toBe(false);
    const handed = spy.mock.calls[0]?.[1] as Uint8Array;
    expect(handed).not.toBe(key);
    expect(handed.every((b) => b === 0)).toBe(true);
    spy.mockRestore();
  });
});
