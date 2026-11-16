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
  it('lines up with the left edge of the trigger when asked, inside the window', () => {
    const p = placePopover(box(189, 100, 139), size, view, false, 'left');
    expect(p.left).toBe(189);
    expect(p.origin).toBe('69.5px 0');
    expect(placePopover(box(1100, 100), size, view, false, 'left').left).toBe(788);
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

describe('placePopover in a window narrower than the popover', () => {
  const phone = { w: 360, h: 640 };
  it('narrows it to the window minus its edges and keeps it on screen', () => {
    const p = placePopover(box(300, 100), { w: 400, h: 300 }, phone);
    expect(p.width).toBe(336);
    expect(p.left).toBe(12);
    expect(p.left + (p.width as number)).toBeLessThanOrEqual(phone.w - 12);
  });
  it('leaves a popover that fits alone', () => {
    expect(placePopover(box(300, 100), { w: 320, h: 300 }, phone).width).toBeUndefined();
    expect(placePopover(box(900, 100), size, view).width).toBeUndefined();
  });
  it('applies to a popover placed beside its trigger and to one opened from a menu', () => {
    const tall = { w: 360, h: 600 };
    expect(placePopover(box(300, 240), { w: 400, h: 470 }, tall).width).toBe(336);
    const point = { left: 200, top: 100, right: 200, bottom: 100 };
    const p = placePopover(point, { w: 400, h: 300 }, phone, true);
    expect(p.width).toBe(336);
    expect(p.left).toBe(12);
  });
});

type Box = { left: number; top: number; right: number; bottom: number };
/** The box a placement draws, for a popover of this size. */
function drawn(p: ReturnType<typeof placePopover>, w: number, h: number, viewH: number): Box {
  const height = Math.min(h, p.maxHeight ?? h);
  const top = p.top ?? viewH - (p.bottom as number) - height;
  return { left: p.left, top, right: p.left + w, bottom: top + height };
}
const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe('placePopover never covers its trigger', () => {
  const short = { w: 900, h: 600 };
  const tall = { w: 1440, h: 900 };
  const gen = { w: 380, h: 470 };

  it('in a short window it goes beside the trigger instead of over it', () => {
    // the detail's dice, mid-height: neither above nor below holds 470
    const trigger = box(820, 260);
    const p = placePopover(trigger, gen, short);
    expect(overlaps(drawn(p, gen.w, gen.h, short.h), trigger)).toBe(false);
    expect(p.left + gen.w).toBeLessThanOrEqual(trigger.left);
    expect(p.top).toBeGreaterThanOrEqual(12);
    expect(p.top! + gen.h).toBeLessThanOrEqual(short.h - 12);
  });
  it('beside on the right when the left has no room', () => {
    const trigger = box(40, 260);
    const p = placePopover(trigger, gen, short);
    expect(p.left).toBe(trigger.right + 8);
  });
  it('holds for triggers all over the window, in short and tall windows', () => {
    for (const view of [short, tall]) {
      for (let x = 20; x <= view.w - 60; x += 40) {
        for (let y = 20; y <= view.h - 60; y += 20) {
          const trigger = box(x, y);
          const p = placePopover(trigger, gen, view);
          expect(overlaps(drawn(p, gen.w, gen.h, view.h), trigger), `${x},${y}`).toBe(false);
        }
      }
    }
  });
  it('with room nowhere it takes the larger side and its content scrolls', () => {
    const narrow = { w: 400, h: 600 };
    const trigger = box(300, 240);
    const p = placePopover(trigger, gen, narrow);
    expect(p.maxHeight).toBeDefined();
    expect(p.maxHeight!).toBeLessThan(gen.h);
    const shown = drawn(p, gen.w, gen.h, narrow.h);
    expect(shown.top).toBeGreaterThanOrEqual(12);
    expect(shown.bottom).toBeLessThanOrEqual(narrow.h - 12);
  });
  it('a window shorter than the popover caps its height beside the trigger', () => {
    const p = placePopover(box(820, 100), { w: 380, h: 700 }, short);
    expect(p.maxHeight).toBe(600 - 24);
    expect(p.top).toBe(12);
  });
});
