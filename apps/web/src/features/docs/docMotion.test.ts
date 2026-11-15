import { describe, expect, it } from 'vitest';
import { centreInset, clip, growFrames, insetOf, shrinkFrames } from './docMotion';

const page = { left: 100, top: 80, width: 900, height: 600 };
const card = { left: 300, top: 200, width: 220, height: 160 };

describe('doc motion', () => {
  it('measures a card inside the page from each side', () => {
    expect(insetOf(card, page)).toEqual({ top: 120, left: 200, right: 480, bottom: 320 });
  });

  it('clamps a card that sticks out of the page at 0', () => {
    const off = { left: 50, top: -40, width: 220, height: 800 };
    expect(insetOf(off, page)).toEqual({ top: 0, left: 0, right: 730, bottom: 0 });
  });

  it('grows from the card: clipped to its box with its radius, then fully open', () => {
    const [from, mid, to] = growFrames(card, page);
    expect(from?.clipPath).toBe('inset(120px 480px 320px 200px round 14px)');
    expect(from?.opacity).toBe(0);
    expect(mid).toEqual({ opacity: 1, offset: 0.6 });
    expect(to?.clipPath).toBe('inset(0px 0px 0px 0px round 0px)');
  });

  it('with no card rises from a centred box about 92% of the page', () => {
    const i = centreInset(page);
    expect(i.left).toBe(36);
    expect(i.top).toBe(24);
    expect(growFrames(null, page)[0]?.clipPath).toBe(clip(i, 0));
  });

  it('shrinks back onto the card, or toward the centre without one', () => {
    expect(shrinkFrames(card, page).at(-1)?.clipPath).toBe(
      'inset(120px 480px 320px 200px round 14px)',
    );
    expect(shrinkFrames(null, page).at(-1)?.clipPath).toBe(clip(centreInset(page), 0));
  });
});
