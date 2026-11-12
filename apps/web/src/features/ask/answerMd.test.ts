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

  it('leaves a number that is not a source as text', () => {
    expect(parseInline('see [7]', valid)).toEqual([{ k: 'text', s: 'see [7]' }]);
  });

  it('gives every real number in a list its own badge', () => {
    const cites = (t: string) =>
      parseInline(t, valid)
        .filter((i) => i.k === 'cite')
        .map((i) => (i.k === 'cite' ? i.n : 0));
    expect(cites('x [1, 2]')).toEqual([1, 2]);
    expect(cites('x [1,2]')).toEqual([1, 2]);
    expect(cites('x [1][2]')).toEqual([1, 2]);
    expect(cites('x [1, 9]')).toEqual([1]);
    expect(parseInline('x [8, 9]', valid)).toEqual([{ k: 'text', s: 'x [8, 9]' }]);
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

  it('reads a heading as a bold line', () => {
    expect(parseAnswer('## Title', valid)).toEqual([
      { k: 'p', inline: [{ k: 'strong', items: [{ k: 'text', s: 'Title' }] }] },
    ]);
  });
});
