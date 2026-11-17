import { describe, expect, it } from 'vitest';
import { bodyBlocks } from '@cache/core';
import { appendReminder } from './reminderRow';

const ids = () => {
  let n = 100;
  return () => ++n;
};

describe('appendReminder', () => {
  it('adds a new plain row after the last one with the caret at its end', () => {
    const rows = bodyBlocks.parseRows('milk\n- [ ] eggs', ids());
    const edit = appendReminder(rows, ids());
    expect(edit.rows).toHaveLength(3);
    expect(edit.rows[2]?.text).toBe('remind me ');
    expect(edit.rows[2]?.check).toBe(false);
    expect(edit.focus).toEqual({ id: edit.rows[2]?.id, offset: 10 });
  });
  it('reuses an empty last row', () => {
    const rows = bodyBlocks.parseRows('milk\n', ids());
    const edit = appendReminder(rows, ids());
    expect(edit.rows).toHaveLength(2);
    expect(edit.rows[1]?.text).toBe('remind me ');
  });
});
