import { describe, expect, it } from 'vitest';
import { inlineTokens, syntaxRanges } from './mdInline';

describe('nested inline', () => {
  it('reads *** as italic around bold', () => {
    const [t] = inlineTokens('***x***');
    expect(t).toMatchObject({ type: 'italic', text: '**x**', at: 1, open: [0, 1], close: [6, 7] });
    expect(t?.children?.[0]).toMatchObject({
      type: 'bold',
      text: 'x',
      at: 3,
      open: [1, 3],
      close: [4, 6],
    });
  });
  it('keeps bold around italic text', () => {
    const [t] = inlineTokens('**bold *x* here**');
    expect(t?.type).toBe('bold');
    expect(t?.children?.map((c) => [c.type, c.text])).toEqual([
      ['text', 'bold '],
      ['italic', 'x'],
      ['text', ' here'],
    ]);
  });
  it('reads bold inside strike', () => {
    const [t] = inlineTokens('~~**x**~~');
    expect(t?.type).toBe('strike');
    expect(t?.children?.[0]).toMatchObject({ type: 'bold', text: 'x', at: 4 });
  });
  it('keeps separate bold runs apart and flat tokens childless', () => {
    expect(inlineTokens('**a** b **c**').map((t) => [t.type, t.text])).toEqual([
      ['bold', 'a'],
      ['text', ' b '],
      ['bold', 'c'],
    ]);
    expect(inlineTokens('**a**')[0]?.children).toBeUndefined();
  });
  it('lists the faint syntax of every level in order', () => {
    expect(syntaxRanges('***x***', 0)).toEqual([
      [0, 1],
      [1, 3],
      [4, 6],
      [6, 7],
    ]);
  });
  it('lets italic hold bold', () => {
    for (const line of ['***a** b*', '*a **b***', '*a **b** c*']) {
      const tokens = inlineTokens(line);
      expect(tokens).toHaveLength(1);
      expect(tokens[0]?.type).toBe('italic');
      expect(tokens[0]?.children?.some((c) => c.type === 'bold')).toBe(true);
    }
  });
  it('survives star-only and deep lines', () => {
    expect(inlineTokens('*****').every((t) => t.type === 'text')).toBe(true);
    const long = '*'.repeat(20000);
    expect(() => inlineTokens(long)).not.toThrow();
    expect(() => inlineTokens('*a '.repeat(5000) + '*'.repeat(5000))).not.toThrow();
  });
  it('takes a longer closing tilde run whole', () => {
    expect(inlineTokens('~~a~~~')[0]).toMatchObject({ type: 'strike', text: 'a~' });
    expect(inlineTokens('~~a~~ b')[0]?.type).toBe('strike');
  });
});
