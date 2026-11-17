import { describe, expect, it } from 'vitest';
import { shouldWipeOnSignIn } from '../src/lock/signInWipe';

const base = {
  previousServer: 'https://a.test',
  address: 'https://a.test',
  previousOwner: 'u1',
  owner: 'u1',
};

describe('shouldWipeOnSignIn', () => {
  it('keeps the copy for the same server and the same owner', () => {
    expect(shouldWipeOnSignIn(base)).toBe(false);
  });
  it('wipes for another server, but never for a first connect', () => {
    expect(shouldWipeOnSignIn({ ...base, address: 'https://b.test' })).toBe(true);
    expect(shouldWipeOnSignIn({ ...base, previousServer: null })).toBe(false);
  });
  it('wipes for another owner at the same address', () => {
    expect(shouldWipeOnSignIn({ ...base, owner: 'u2' })).toBe(true);
  });
  it('does not guess when an owner is unknown', () => {
    expect(shouldWipeOnSignIn({ ...base, previousOwner: null })).toBe(false);
    expect(shouldWipeOnSignIn({ ...base, owner: null })).toBe(false);
  });
});
