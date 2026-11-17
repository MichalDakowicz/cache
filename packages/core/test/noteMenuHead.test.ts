import { describe, expect, it } from 'vitest';
import { menuHead } from '../src/noteWork/noteMenuHead';

describe('menuHead', () => {
  it('is the title, or the first words of a note without one', () => {
    expect(menuHead({ body: 'Cabin\nfirewood', title: 'Cabin' })).toBe('Cabin');
    expect(menuHead({ body: '\nbuy milk and eggs', title: '' })).toBe('buy milk and eggs');
    expect(menuHead({ body: '', title: '' })).toBe('Note');
  });
});
