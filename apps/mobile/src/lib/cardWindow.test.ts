import { describe, expect, it } from 'vitest';
import { IMAGE_MARGIN, nearScreen } from './cardWindow';

describe('nearScreen', () => {
  it('is true on screen and a margin around it, false further off', () => {
    expect(nearScreen(100, 200, 800)).toBe(true);
    expect(nearScreen(800 + IMAGE_MARGIN - 1, 200, 800)).toBe(true);
    expect(nearScreen(800 + IMAGE_MARGIN, 200, 800)).toBe(false);
    expect(nearScreen(-IMAGE_MARGIN - 200, 200, 800)).toBe(false);
    expect(nearScreen(-IMAGE_MARGIN - 199, 200, 800)).toBe(true);
  });
});
