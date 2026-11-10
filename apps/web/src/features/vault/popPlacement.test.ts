import { describe, expect, it } from 'vitest';
import { placePopover } from './popPlacement';

const view = { w: 1200, h: 800 };
const size = { w: 400, h: 300 };
const box = (left: number, top: number, w = 32, h = 32) => ({
  left,
  top,
  right: left + w,
  bottom: top + h,
});

describe('placePopover', () => {
  it('opens below a trigger near the top, right-aligned to it', () => {
    const p = placePopover(box(900, 100), size, view);
    expect(p.top).toBe(140);
    expect(p.bottom).toBeUndefined();
    expect(p.left).toBe(532);
    expect(p.origin).toBe('384px 0');
  });
  it('opens above a trigger near the bottom and keeps its bottom edge beside it', () => {
    const p = placePopover(box(900, 700), size, view);
    expect(p.top).toBeUndefined();
    expect(p.bottom).toBe(800 - (700 - 300 - 8) - 300);
    expect(p.origin.endsWith('100%')).toBe(true);
  });
  it('stays inside the window on the left', () => {
    expect(placePopover(box(40, 100), size, view).left).toBe(12);
  });
  it('a point opens below unless there is no room, then above', () => {
    const point = (y: number) => ({ left: 300, top: y, right: 300, bottom: y });
    expect(placePopover(point(400), size, view, true).top).toBe(408);
    expect(placePopover(point(700), size, view, true).top).toBeUndefined();
  });
  it('grows rightwards from a point', () => {
    const p = placePopover({ left: 300, top: 200, right: 300, bottom: 200 }, size, view, true);
    expect(p.left).toBe(300);
    expect(p.origin).toBe('0px 0');
  });
});
