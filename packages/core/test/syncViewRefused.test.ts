import { describe, expect, it } from 'vitest';
import { isRefused, refusedKeys, savedLabel } from '../src/syncView/refused';

describe('refused rows', () => {
  const keys = refusedKeys([{ table: 'notes', id: 'n1' }]);
  it('finds a refused row by table and id, and no unsaved or unknown one', () => {
    expect(isRefused(keys, 'notes', 'n1')).toBe(true);
    expect(isRefused(keys, 'docs', 'n1')).toBe(false);
    expect(isRefused(keys, 'notes', null)).toBe(false);
  });
  it('reads "Couldn\'t save" in place of the edited time while refused', () => {
    expect(savedLabel(true, 'Edited just now')).toBe("Couldn't save");
    expect(savedLabel(false, 'Edited just now')).toBe('Edited just now');
    expect(savedLabel(false, 'Edited just now', true)).toBe('Updated on another device');
    expect(savedLabel(true, 'Edited just now', true)).toBe("Couldn't save");
  });
});
