import { describe, expect, it } from 'vitest';
import { keepsDraft, newFormAddress, NEW_LOGIN_ID, staleNewAddress } from './formAddress';

describe('where a new login form lives', () => {
  it('has its own address on a phone and none on a wider screen', () => {
    expect(newFormAddress(true)).toBe(NEW_LOGIN_ID);
    expect(newFormAddress(false)).toBeNull();
  });
});

describe('whether an open form keeps its draft', () => {
  it('a wider screen is as before: new stays at the list address, a saved one at its own', () => {
    expect(keepsDraft(null, null, null)).toBe(true);
    expect(keepsDraft(null, 'a', null)).toBe(false);
    expect(keepsDraft('a', 'a', null)).toBe(true);
    expect(keepsDraft('a', 'b', null)).toBe(false);
    expect(keepsDraft('a', null, null)).toBe(false);
  });
  it('on a phone a new form stays at its address and Back to the list closes it', () => {
    expect(keepsDraft(null, NEW_LOGIN_ID, NEW_LOGIN_ID)).toBe(true);
    expect(keepsDraft(null, null, NEW_LOGIN_ID)).toBe(false);
    expect(keepsDraft(null, 'a', NEW_LOGIN_ID)).toBe(false);
  });
});

describe('a new-form address with no form', () => {
  it('is left on a phone only', () => {
    expect(staleNewAddress(NEW_LOGIN_ID, false, true)).toBe(true);
    expect(staleNewAddress(NEW_LOGIN_ID, true, true)).toBe(false);
    expect(staleNewAddress(NEW_LOGIN_ID, false, false)).toBe(false);
    expect(staleNewAddress(null, false, true)).toBe(false);
  });
});
