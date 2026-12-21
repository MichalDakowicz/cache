import { describe, expect, it, vi } from 'vitest';

vi.mock('../../native/storage', () => ({ keyValue: {} }));

const { insertPicked } = await import('./docPickInsert');

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`;
const HEAD = `![Front](cache-image:${id(1)} "header")`;
const ATT = `![](cache-image:${id(3)} "attachment")`;
const PIC = `![](cache-image:${id(2)})`;
const PIC2 = `![](cache-image:${id(4)})`;
const DOC = [HEAD, '# Title', 'one', 'two', ATT].join('\n');

describe('a picture put into a doc', () => {
  it('goes on its own line after the caret line', () => {
    expect(insertPicked(DOC, [PIC], 1)).toBe([HEAD, '# Title', 'one', PIC, 'two', ATT].join('\n'));
  });

  it('goes at the end of the text, above the attachments, when no line was edited', () => {
    expect(insertPicked(DOC, [PIC], null)).toBe([HEAD, '# Title', 'one', 'two', PIC, ATT].join('\n'));
  });

  it('goes at the end when the caret line is gone', () => {
    expect(insertPicked(DOC, [PIC], 9)).toBe(insertPicked(DOC, [PIC], null));
  });

  const at = (text: string, row: number | null) => insertPicked(text, [PIC], row);
  const TABLE = ['| a | b |', '|---|---|', '| 1 | 2 |'];

  it('goes after the whole table, from its header cell or a body row', () => {
    const want = [...TABLE, PIC].join('\n');
    expect(at(TABLE.join('\n'), 0)).toBe(want);
    expect(at(TABLE.join('\n'), 2)).toBe(want);
  });

  it('goes after the whole code fence, from its opening line or inside it', () => {
    const fence = ['```', 'code', '```', 'after'].join('\n');
    const want = ['```', 'code', '```', PIC, 'after'].join('\n');
    expect(at(fence, 0)).toBe(want);
    expect(at(fence, 1)).toBe(want);
  });

  it('leaves no stray blank line from an empty caret line, and fills an empty doc', () => {
    expect(at('a\n\nb', 1)).toBe(['a', PIC, 'b'].join('\n'));
    expect(at('', null)).toBe(PIC);
    expect(at('', 0)).toBe(PIC);
  });

  it('adds no empty line when it ends the text or sits before another picture', () => {
    expect(at('a\nb', 1)).toBe(['a', 'b', PIC].join('\n'));
    expect(at(['a', PIC2].join('\n'), 0)).toBe(['a', PIC, PIC2].join('\n'));
  });

  it('keeps empty lines that were there', () => {
    expect(at('a\n\n\nb', 0)).toBe(['a', PIC, '', '', 'b'].join('\n'));
  });

  it('goes above a code fence that is never closed', () => {
    expect(at('a\n```\ncode', 2)).toBe(['a', PIC, '```', 'code'].join('\n'));
    expect(at('a\n```\ncode', null)).toBe(['a', PIC, '```', 'code'].join('\n'));
  });
});
