import { describe, expect, it } from 'vitest';
import { generateDataKey } from '@cache/crypto';
import {
  createSession,
  deviceKeyOf,
  openJson,
  sealJson,
  sessionFromKey,
  sessionFromRawKey,
} from './session';

describe('device key', () => {
  it('is non-extractable and rebuilds a session that opens what the first sealed', async () => {
    const first = await createSession(await generateDataKey());
    const key = deviceKeyOf(first);
    expect(key.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();

    const row = await sealJson(first, { password: 'hunter2' });
    const second = sessionFromKey(key);
    expect(await openJson(second, row)).toEqual({ password: 'hunter2' });

    first.lock();
    expect(first.locked).toBe(true);
    expect(second.locked).toBe(false);
  });

  it('refuses a locked session and an extractable key', async () => {
    const session = await createSession(await generateDataKey());
    const raw = await generateDataKey();
    session.lock();
    expect(() => deviceKeyOf(session)).toThrow();
    expect(() => sessionFromKey(raw)).toThrow();
  });
});

describe('session from raw key bytes', () => {
  it('opens what a session made from the same key sealed, and holds no extractable key', async () => {
    const dataKey = await generateDataKey();
    const first = await createSession(dataKey);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
    const second = await sessionFromRawKey(raw);
    expect(deviceKeyOf(second).extractable).toBe(false);
    const row = await sealJson(first, { password: 'hunter2' });
    expect(await openJson(second, row)).toEqual({ password: 'hunter2' });
  });

  it('refuses bytes that are not a 32-byte key', async () => {
    await expect(sessionFromRawKey(new Uint8Array(16))).rejects.toMatchObject({ code: 'corrupt' });
  });
});
