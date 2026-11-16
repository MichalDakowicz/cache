import { describe, expect, it } from 'vitest';
import { placeMenu } from './menuPlace';

describe('placeMenu', () => {
  it('opens at the point when there is room', () => {
    expect(placeMenu(100, 80, 200, 150, 1000, 800)).toEqual({
      left: 100,
      top: 80,
      flipX: false,
      flipY: false,
    });
  });

  it('flips to the other side of the point near the right and bottom', () => {
    expect(placeMenu(900, 700, 200, 150, 1000, 800)).toEqual({
      left: 700,
      top: 550,
      flipX: true,
      flipY: true,
    });
  });

  it('keeps a menu wider than the room left of the point inside the window', () => {
    // 304 wide in a 360 wide window: neither side has room, the 8 px margin holds it
    const at = placeMenu(200, 100, 304, 200, 360, 700);
    expect(at.left).toBe(8);
    expect(at.left + 304).toBeLessThanOrEqual(360 - 8);
  });

  it('keeps the flipped position for a point within the margin of the right and bottom edge', () => {
    // as before: the flipped menu ends at the point, inside the window, so it does not move
    expect(placeMenu(996, 796, 200, 150, 1000, 800)).toMatchObject({ left: 796, top: 646 });
  });

  it('pulls a menu back inside the window when its far edge would still leave it', () => {
    const at = placeMenu(358, 100, 304, 200, 360, 700);
    expect(at.left + 304).toBeLessThanOrEqual(360);
    expect(at.left).toBeGreaterThanOrEqual(8);
  });

  it('pins a taller-than-window menu to the top margin', () => {
    expect(placeMenu(50, 300, 200, 900, 1000, 600).top).toBe(8);
  });
});
