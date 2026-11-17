import { describe, expect, it } from 'vitest';
import { footLabel } from './syncText';

const calm = { refused: false, elsewhere: false, edited: 'Edited just now' };

describe('footLabel', () => {
  it('says when it was edited when nothing is wrong', () => {
    expect(footLabel(calm)).toBe('Edited just now');
  });

  it('puts a refusal before a change from another device', () => {
    expect(footLabel({ ...calm, refused: true, elsewhere: true })).toBe("Couldn't save");
    expect(footLabel({ ...calm, elsewhere: true })).toBe('Updated on another device');
  });
});
