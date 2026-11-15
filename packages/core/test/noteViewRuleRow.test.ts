import { describe, expect, it } from 'vitest';
import { parseRows } from '../src/noteView/bodyBlocks';
import { ruleRows } from '../src/noteView/ruleRow';

const rules = (body: string) => {
  let n = 0;
  return ruleRows(parseRows(body, () => ++n));
};

describe('ruleRows', () => {
  it('marks thematic breaks', () => {
    expect(rules('a\n---\n***\n___\nb')).toEqual([false, true, true, true, false]);
  });

  it('leaves list rows, short dashes and code alone', () => {
    expect(rules('- x\n--\n- [ ] y\n```\n---\n```\n---')).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });
});
