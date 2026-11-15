import { describe, expect, it } from 'vitest';
import { clearBox, layoutBox, type MasonryBox, type Memo } from './masonryBox';

const card = (h: number) => ({ style: { width: '', transform: '' }, offsetHeight: h });
const make = () => {
  const children = [card(100), card(40), card(60)];
  const box: MasonryBox = { clientWidth: 492, style: { height: '' }, dataset: {}, children };
  return { box, children, memo: { width: 0, placed: false } as Memo };
};

describe('masonry box', () => {
  it('places in grid, clears in list, places again in grid', () => {
    const { box, children, memo } = make();
    layoutBox(box, 12, memo);
    expect(box.style.height).not.toBe('');
    expect(children.every((c) => c.style.transform && c.style.width)).toBe(true);
    expect(box.dataset.glide).toBe('off');

    clearBox(box, memo);
    expect(box.style.height).toBe('');
    expect(children.every((c) => c.style.transform === '' && c.style.width === '')).toBe(true);

    layoutBox(box, 12, memo);
    expect(children[1]?.style.transform).toBe('translate(252px, 0px)');
    expect(box.dataset.glide).toBe('off');
    layoutBox(box, 12, memo);
    expect(box.dataset.glide).toBe('on');
  });
});
