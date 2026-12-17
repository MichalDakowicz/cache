import { describe, expect, it } from 'vitest';
import { currentHeading, headingRow, outlineOf } from './docOutline';

describe('outline', () => {
  const items = outlineOf('# A\ntext\n## B\n```\n# not\n```\n## C');
  it('lists headings outside code', () => {
    expect(items.map((i) => i.text)).toEqual(['A', 'B', 'C']);
  });
  it('has nothing to show (the button hides) without headings', () => {
    expect(outlineOf('just text\nmore')).toHaveLength(0);
  });
  it('finds the heading a line sits under', () => {
    expect(currentHeading(items, 1)).toBe(0);
    expect(currentHeading(items, 3)).toBe(1);
    expect(currentHeading(items, 6)).toBe(2);
    expect(currentHeading([], 0)).toBe(-1);
  });
});

describe('headingRow', () => {
  const item = { level: 2, text: 'B', line: 2 };
  it('follows the picked heading when lines move around it', () => {
    expect(headingRow(item, 3, [1, 2, 3], ['# A', 'x', '## B'])).toBe(2);
    expect(headingRow(item, 3, [9, 1, 2, 3], ['new', '# A', 'x', '## B'])).toBe(3);
  });
  it('gives -1 when the heading is gone or its line says something else', () => {
    expect(headingRow(item, 3, [1, 2], ['# A', 'x'])).toBe(-1);
    expect(headingRow(item, 3, [1, 2, 3], ['# A', 'x', 'plain now'])).toBe(-1);
    expect(headingRow(item, 3, [1, 2, 3], ['# A', 'x', '## C'])).toBe(-1);
    expect(headingRow(item, undefined, [1], ['## B'])).toBe(-1);
  });
});
