import { describe, expect, it } from 'vitest';
import { currentHeading, outlineOf } from './docOutline';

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
