import { describe, expect, it } from 'vitest';
import { revokesDevice } from './revoked';

describe('revokesDevice', () => {
  it('is true only for a change that signs out this device', () => {
    const change = { type: 'update', id: 'me', revoked: true } as const;
    expect(revokesDevice(change, 'me')).toBe(true);
    expect(revokesDevice(change, 'other')).toBe(false);
    expect(revokesDevice(change, null)).toBe(false);
    expect(revokesDevice({ ...change, revoked: false }, 'me')).toBe(false);
  });
});
