import { describe, expect, it } from 'vitest';
import { paneBackStep } from './backStep';

const LIST = '#/vault';

describe('Back from an open login on a phone', () => {
  it('steps back when the entry before is the list', () => {
    expect(paneBackStep({ stack: ['#/notes', LIST, '#/vault/a'], i: 2 }, LIST)).toBe('back');
  });
  it('goes to the list when the login was opened from elsewhere', () => {
    expect(paneBackStep({ stack: ['#/notes', '#/vault/a'], i: 1 }, LIST)).toBe('list');
    expect(paneBackStep({ stack: ['#/vault/a'], i: 0 }, LIST)).toBe('list');
  });
  it('goes to the list after moving between logins on a wider screen', () => {
    expect(paneBackStep({ stack: [LIST, '#/vault/a', '#/vault/b'], i: 2 }, LIST)).toBe('list');
  });
  it('does nothing when the list is showing', () => {
    expect(paneBackStep({ stack: ['#/notes', LIST], i: 1 }, LIST)).toBeNull();
  });
});
