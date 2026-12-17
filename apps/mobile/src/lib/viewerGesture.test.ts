import { describe, expect, it } from 'vitest';
import {
  clampPan,
  claimsMove,
  clampZoom,
  pageDrag,
  panLimit,
  landedPage,
  pinchZoom,
  swipePage,
} from './viewerGesture';

const both = { before: true, after: true };

describe('viewer gestures', () => {
  it('keeps the zoom between 1 and 4', () => {
    expect(clampZoom(0.4)).toBe(1);
    expect(clampZoom(9)).toBe(4);
    expect(pinchZoom(1, 100, 250)).toBe(2.5);
    expect(pinchZoom(2, 100, 400)).toBe(4);
    expect(pinchZoom(2, 100, 20)).toBe(1);
    expect(pinchZoom(2, 0, 50)).toBe(2);
  });

  it('lets a zoomed picture move only as far as its edges', () => {
    expect(panLimit(1, 400)).toBe(0);
    expect(panLimit(3, 400)).toBe(400);
    expect(clampPan(1, { w: 400, h: 800 }, { x: 50, y: -50 })).toEqual({ x: 0, y: 0 });
    expect(clampPan(2, { w: 400, h: 800 }, { x: 900, y: -900 })).toEqual({ x: 200, y: -400 });
    expect(clampPan(2, { w: 400, h: 800 }, { x: 10, y: 20 })).toEqual({ x: 10, y: 20 });
  });

  it('pages on a long or a fast swipe, in the direction the finger came from', () => {
    expect(swipePage(-150, 0, 400, both)).toBe(1);
    expect(swipePage(150, 0, 400, both)).toBe(-1);
    expect(swipePage(-20, -0.8, 400, both)).toBe(1);
    expect(swipePage(-60, -0.1, 400, both)).toBe(0);
  });

  it('stays on the first and last picture', () => {
    expect(swipePage(200, 0, 400, { before: false, after: true })).toBe(0);
    expect(swipePage(-200, 0, 400, { before: true, after: false })).toBe(0);
    expect(pageDrag(90, { before: false, after: true })).toBe(30);
    expect(pageDrag(-90, { before: true, after: true })).toBe(-90);
  });
});

describe('landedPage', () => {
  it('pages only when the settle ran to its end', () => {
    expect(landedPage(true, 1)).toBe(1);
    expect(landedPage(true, 0)).toBe(0);
    expect(landedPage(false, 1)).toBeNull();
  });
});

describe('claimsMove', () => {
  it('takes a sideways swipe at 1×, and any move when zoomed or pinched', () => {
    expect(claimsMove(1, 1, { dx: -160, dy: 20 })).toBe(true);
    expect(claimsMove(1, 1, { dx: 4, dy: 0 })).toBe(false);
    expect(claimsMove(1, 1, { dx: 10, dy: 40 })).toBe(false);
    expect(claimsMove(1, 2, { dx: 0, dy: 30 })).toBe(true);
    expect(claimsMove(2, 1, { dx: 0, dy: 0 })).toBe(true);
  });
});
