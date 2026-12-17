import { describe, expect, it } from 'vitest';
import { toggleMarker } from './toggleMarker';

const mark = (text: string, start: number, end: number, m: string) => {
  const o = toggleMarker(text, start, end, m);
  return `${o.text.slice(0, o.start)}[${o.text.slice(o.start, o.end)}]${o.text.slice(o.end)}`;
};

describe('toggleMarker', () => {
  it('wraps a selection and keeps it selected', () => {
    expect(mark('a word here', 2, 6, '**')).toBe('a **[word]** here');
  });
  it('unwraps markers just outside the selection', () => {
    expect(mark('a **word** here', 4, 8, '**')).toBe('a [word] here');
  });
  it('unwraps markers inside the selection', () => {
    expect(mark('a **word** here', 2, 10, '**')).toBe('a [word] here');
  });
  it('inserts a pair at the caret', () => {
    expect(mark('ab', 1, 1, '`')).toBe('a`[]`b');
  });
  it('removes an empty pair at the caret', () => {
    expect(mark('a****b', 3, 3, '**')).toBe('a[]b');
    expect(mark('a~~~~b', 3, 3, '~~')).toBe('a[]b');
  });
  it('keeps bold and italic apart', () => {
    expect(mark('**x**', 2, 3, '*')).toBe('***[x]***');
    expect(mark('***x***', 3, 4, '*')).toBe('**[x]**');
    expect(mark('***x***', 3, 4, '**')).toBe('*[x]*');
    expect(mark('*x*', 1, 2, '**')).toBe('***[x]***');
    expect(mark('**x**', 0, 5, '*')).toBe('*[**x**]*');
  });
  it('wraps next to unrelated markers mid-word', () => {
    expect(mark('foo*bar', 4, 7, '*')).toBe('foo**[bar]*');
    expect(mark('foo*bar*baz', 4, 7, '*')).toBe('foo[bar]baz');
  });
  it('handles Polish characters', () => {
    expect(mark('zażółć gęślą', 7, 12, '*')).toBe('zażółć *[gęślą]*');
    expect(mark('zażółć *gęślą*', 8, 13, '*')).toBe('zażółć [gęślą]');
  });
  it('merges mixed runs into one wrap, and a second press unwraps it', () => {
    expect(mark('**a** b **c**', 0, 13, '**')).toBe('**[a b c]**');
    expect(mark('**a b c**', 2, 7, '**')).toBe('[a b c]');
    expect(mark('`a` and `b`', 0, 11, '`')).toBe('`[a and b]`');
    expect(mark('*a* b *c*', 0, 9, '*')).toBe('*[a b c]*');
    expect(mark('~~a~~ b ~~c~~', 0, 13, '~~')).toBe('~~[a b c]~~');
  });
  it('leaves other markers alone when merging', () => {
    expect(mark('**a** *b*', 0, 9, '*')).toBe('*[**a** b]*');
    expect(mark('**x *y* z**', 0, 11, '**')).toBe('[x *y* z]');
  });
  it('strips only real markers when merging', () => {
    expect(mark('2 * 3 * 4', 0, 9, '*')).toBe('*[2 * 3 * 4]*');
    expect(mark('a*b', 0, 3, '*')).toBe('*[a*b]*');
    expect(mark('$5 ** 2', 0, 7, '**')).toBe('**[$5 ** 2]**');
    expect(mark('`a**b` and **c**', 0, 16, '**')).toBe('**[`a**b` and c]**');
    expect(mark('https://a.com/*x* and *y*', 0, 25, '*')).toBe('*[https://a.com/*x* and y]*');
    expect(mark('`a` and ``b``', 0, 13, '`')).toBe('`[a and b]`');
    expect(mark('~~a~~ ~b~', 0, 9, '~~')).toBe('~~[a ~b~]~~');
  });
  it('splits the token around a selection inside it', () => {
    expect(mark('**a b c**', 4, 5, '**')).toBe('**a** [b] **c**');
    expect(mark('**a b**', 2, 3, '**')).toBe('[a] **b**');
    expect(mark('**a b**', 4, 5, '**')).toBe('**a** [b]');
    expect(mark('*a b c*', 3, 4, '*')).toBe('*a* [b] *c*');
    expect(mark('~~a b c~~', 4, 5, '~~')).toBe('~~a~~ [b] ~~c~~');
    expect(mark('**a *b* c**', 5, 6, '**')).toBe('**a** *[b]* **c**');
    expect(mark('*a **b** c*', 5, 6, '*')).toBe('*a* **[b]** *c*');
  });
  it('does not hold plain text with the token it splits', () => {
    expect(mark('**x y *i* z**', 4, 5, '**')).toBe('**x** [y] **' + '*i* z**');
    expect(mark('**one two #tag three**', 6, 9, '**')).toBe('**one** [two] **#tag three**');
  });
  it('keeps spaces at the selection edges outside the markers', () => {
    expect(mark('a word b', 2, 7, '**')).toBe('a **[word]** b');
    expect(mark('a  b', 1, 2, '**')).toBe('a **[]** b');
  });
});
