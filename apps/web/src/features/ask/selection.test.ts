import { describe, expect, it } from 'vitest';
import { askAboutText, insideNotes } from './selection';

/** An element that is "inside" the selectors it lists, as `closest` would answer. */
const el = (inside: string[]) => ({
  nodeType: 1,
  parentElement: null,
  closest: (selector: string) => (inside.some((s) => selector.includes(s)) ? {} : null),
});
const target = (inside: string[]) =>
  ({ ...el(inside), closest: el(inside).closest }) as unknown as Element;
const selection = (node: ReturnType<typeof el>, text: string) => ({
  rangeCount: 1,
  getRangeAt: () => ({ commonAncestorContainer: node }),
  toString: () => text,
});

describe('askAboutText', () => {
  it('offers the selected text when it sits in notes or docs', () => {
    const notes = el(['"notes"']);
    expect(askAboutText(target(['"notes"']), selection(notes, ' hello '))).toBe('hello');
  });

  it('refuses a selection that spans outside notes', () => {
    const outside = el([]);
    expect(askAboutText(target(['"notes"']), selection(outside, 'x'))).toBeNull();
  });

  it('refuses without a range, and inside vault, envs or a layer', () => {
    expect(
      askAboutText(target(['"notes"']), {
        rangeCount: 0,
        getRangeAt: () => ({}) as never,
        toString: () => 'x',
      }),
    ).toBeNull();
    expect(insideNotes(el(['"notes"', '"vault"']))).toBe(false);
    expect(insideNotes(el(['"notes"', 'aria-modal']))).toBe(false);
    expect(insideNotes(el(['"notes"']))).toBe(true);
  });
});
