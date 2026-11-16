import { describe, expect, it } from 'vitest';
import { placementAnchor } from './qrPlacement';

const opened = { left: 10, top: 20, right: 90, bottom: 60 };
const moved = { left: 200, top: 300, right: 280, bottom: 340 };

describe('placementAnchor', () => {
  it('keeps the box from opening on wide screens, without measuring', () => {
    let measured = 0;
    const at = placementAnchor(
      opened,
      () => {
        measured++;
        return moved;
      },
      1024,
    );
    expect(at).toBe(opened);
    expect(measured).toBe(0);
  });
  it('measures the pill again on compact and phone widths', () => {
    expect(placementAnchor(opened, () => moved, 1023)).toEqual(moved);
    expect(placementAnchor(opened, () => moved, 360)).toEqual(moved);
  });
  it('falls back to the opening box when the pill is gone', () => {
    expect(placementAnchor(opened, () => null, 360)).toBe(opened);
  });
});
