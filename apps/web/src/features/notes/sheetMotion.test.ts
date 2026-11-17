import { describe, expect, it } from 'vitest';
import { squashTo } from './sheetMotion';

describe('squashTo', () => {
  it('moves and scales the sheet onto the card', () => {
    const card = { left: 100, top: 50, width: 300, height: 200 };
    const sheet = { left: 0, top: 0, width: 600, height: 400 };
    expect(squashTo(card, sheet)).toBe('translate(100px,50px) scale(0.5,0.5)');
  });
});
