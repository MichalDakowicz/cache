import { describe, expect, it, vi } from 'vitest';

vi.mock('../../native/storage', () => ({ keyValue: {} }));

const { insertPicked } = await import('./docPickInsert');

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`;
const HEAD = `![Front](cache-image:${id(1)} "header")`;
const ATT = `![](cache-image:${id(3)} "attachment")`;
const PIC = `![](cache-image:${id(2)})`;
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
});
