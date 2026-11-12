import { describe, expect, it } from 'vitest';
import { parseAnswer, parseInline } from './answerMd';

const valid = new Set([1, 2]);

describe('parseInline', () => {
  it('turns bold, code and real citations into nodes', () => {
    expect(parseInline('a **b** `c` [1]', valid)).toEqual([
      { k: 'text', s: 'a ' },
      { k: 'strong', items: [{ k: 'text', s: 'b' }] },
      { k: 'text', s: ' ' },
      { k: 'code', s: 'c' },
      { k: 'text', s: ' ' },
      { k: 'cite', n: 1 },
    ]);
  });

  it('drops a marker that is not a source, with the space before it', () => {
    expect(parseInline('see [7]', valid)).toEqual([{ k: 'text', s: 'see' }]);
    expect(parseInline('a [8, 7] b', valid)).toEqual([{ k: 'text', s: 'a b' }]);
  });

  it('leaves a range with no real source as written', () => {
    expect(parseInline('x in [0-9]', new Set([20]))).toEqual([{ k: 'text', s: 'x in [0-9]' }]);
    expect(parseInline('x in [0–1]', new Set([20]))).toEqual([{ k: 'text', s: 'x in [0–1]' }]);
  });

  it('gives every real number in a list its own badge', () => {
    const cites = (t: string) =>
      parseInline(t, valid)
        .filter((i) => i.k === 'cite')
        .map((i) => (i.k === 'cite' ? i.n : 0));
    expect(cites('x [1, 2]')).toEqual([1, 2]);
    expect(cites('x [1,2]')).toEqual([1, 2]);
    expect(cites('x [1][2]')).toEqual([1, 2]);
    expect(cites('x [8, 1]')).toEqual([1]);
  });

  it('renders code inside bold and inside a list item', () => {
    expect(parseInline('**`docs/TASKS.md`**', valid)).toEqual([
      { k: 'strong', items: [{ k: 'code', s: 'docs/TASKS.md' }] },
    ]);
    const [list] = parseAnswer('- `docs/TASKS.md`: tick boxes', valid);
    expect(list).toMatchObject({
      k: 'ul',
      items: [
        [
          { k: 'code', s: 'docs/TASKS.md' },
          { k: 'text', s: ': tick boxes' },
        ],
      ],
    });
  });

  it('never makes nodes out of HTML', () => {
    expect(parseInline('<img src=x onerror=1>', valid)).toEqual([
      { k: 'text', s: '<img src=x onerror=1>' },
    ]);
  });

  it('keeps an unfinished bold as typed while it streams', () => {
    expect(parseInline('so **bol', valid)).toEqual([{ k: 'text', s: 'so **bol' }]);
  });
});

describe('parseAnswer', () => {
  it('splits paragraphs and groups list lines', () => {
    const blocks = parseAnswer('One\n\n- a\n- b\n\n1. x\n2. y', valid);
    expect(blocks.map((b) => b.k)).toEqual(['p', 'ul', 'ol']);
    expect(blocks[1]).toMatchObject({ items: [[{ s: 'a' }], [{ s: 'b' }]] });
  });

  it('reads # to ### as a heading and deeper ones as a bold line', () => {
    for (const mark of ['#', '##', '###']) {
      expect(parseAnswer(mark + ' Title', valid)).toEqual([
        { k: 'h', inline: [{ k: 'text', s: 'Title' }] },
      ]);
    }
    expect(parseAnswer('#### Deep', valid)).toEqual([
      { k: 'p', inline: [{ k: 'strong', items: [{ k: 'text', s: 'Deep' }] }] },
    ]);
  });

  it('gives each known number of [2][3] and [2, 3] its own badge and drops unknown ones', () => {
    const ok = new Set([2, 3]);
    const cites = (t: string) => parseInline(t, ok).flatMap((i) => (i.k === 'cite' ? [i.n] : []));
    expect(cites('a [2][3]')).toEqual([2, 3]);
    expect(cites('a [2, 3]')).toEqual([2, 3]);
    expect(cites('a [2, 9][7]')).toEqual([2]);
  });
});

describe('range citations', () => {
  const four = new Set([1, 2, 3, 4]);
  const cites = (t: string) =>
    parseInline(t, four)
      .filter((i) => i.k === 'cite')
      .map((i) => (i.k === 'cite' ? i.n : 0));
  it('draws one badge per source in [1-3], and none for unknown numbers', () => {
    expect(cites('x [1-3]')).toEqual([1, 2, 3]);
    expect(cites('x [2–4, 9]')).toEqual([2, 3, 4]);
    expect(parseInline('a [8-9] b', four)).toEqual([{ k: 'text', s: 'a [8-9] b' }]);
  });
  it('leaves a marker inside a code span that runs over two lines as code', () => {
    const [p] = parseAnswer('use `a\n[1]` then [2]', four);
    expect(p).toMatchObject({ k: 'p' });
    const inline = p && 'inline' in p ? p.inline : [];
    expect(inline.filter((i) => i.k === 'cite')).toEqual([{ k: 'cite', n: 2 }]);
    expect(inline).toContainEqual({ k: 'code', s: 'a [1]' });
  });
});
