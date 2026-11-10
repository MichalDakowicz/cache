import { describe, expect, it } from 'vitest';
import { neighbourId, pickSelected, withoutIds } from './vaultSelection';

const list = ['a', 'b', 'c'].map((id) => ({ id }));

describe('which login is selected', () => {
  it('is the first only when the address has no id', () => {
    expect(pickSelected(list, null)?.id).toBe('a');
    expect(pickSelected([], null)).toBeNull();
  });
  it('is the addressed login when the list shows it', () => {
    expect(pickSelected(list, 'b')?.id).toBe('b');
  });
  it('is nothing when the id is trashed, filtered out or unknown', () => {
    expect(pickSelected(list, 'gone')).toBeNull();
    expect(pickSelected(list.slice(0, 1), 'c')).toBeNull();
  });
});

describe('selection after a trash', () => {
  it('moves to the next login, else the previous, else none', () => {
    expect(neighbourId(list, 'a')).toBe('b');
    expect(neighbourId(list, 'b')).toBe('c');
    expect(neighbourId(list, 'c')).toBe('b');
    expect(neighbourId([{ id: 'a' }], 'a')).toBeNull();
    expect(neighbourId(list, 'zzz')).toBeNull();
  });
});

describe('logins on their way to the trash', () => {
  it('stay out of a read that comes back before the server has them', () => {
    expect(withoutIds(list, new Set(['b'])).map((i) => i.id)).toEqual(['a', 'c']);
  });
  it('come back once they are no longer hidden', () => {
    expect(withoutIds(list, new Set())).toBe(list);
  });
});
