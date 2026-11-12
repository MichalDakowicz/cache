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

  it('offers nothing inside a note or doc that is kept out of AI', () => {
    const kept = el(['"notes"', 'data-ai-excluded']);
    expect(askAboutText(target(['"notes"', 'data-ai-excluded']), selection(kept, 'x'))).toBeNull();
  });

  it('refuses a drag that reaches into a kept-out card from a normal one', () => {
    const keptCard = {};
    const grid = { ...el(['"notes"']), querySelectorAll: () => [keptCard] };
    const across = (hits: boolean) => ({
      rangeCount: 1,
      getRangeAt: () => ({ commonAncestorContainer: grid, intersectsNode: () => hits }),
      toString: () => 'x',
    });
    expect(askAboutText(target(['"notes"']), across(true))).toBeNull();
    expect(askAboutText(target(['"notes"']), across(false))).toBe('x');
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
