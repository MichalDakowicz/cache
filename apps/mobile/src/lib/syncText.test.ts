import { describe, expect, it } from 'vitest';
import { CONFLICT_LINE, footLabel } from './syncText';

const calm = { conflicted: false, refused: false, elsewhere: false, edited: 'Edited just now' };

describe('footLabel', () => {
  it('says when it was edited when nothing is wrong', () => {
    expect(footLabel(calm)).toBe('Edited just now');
  });

  it('puts a conflict before everything', () => {
    expect(footLabel({ ...calm, conflicted: true, refused: true, elsewhere: true })).toBe(
      CONFLICT_LINE,
    );
  });

  it('then a refusal, then a change from another device', () => {
    expect(footLabel({ ...calm, refused: true, elsewhere: true })).toBe("Couldn't save");
    expect(footLabel({ ...calm, elsewhere: true })).toBe('Updated on another device');
  });
});
