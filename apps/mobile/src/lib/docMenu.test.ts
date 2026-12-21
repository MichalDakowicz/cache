import { describe, expect, it } from 'vitest';
import { docMenuRows, type DocMenuRow } from './docMenu';

const labels = (rows: DocMenuRow[]) => rows.map((r) => (r.kind === 'sep' ? '---' : r.label));

describe('docMenuRows', () => {
  it('lists the notes-view popover rows with Open first', () => {
    expect(labels(docMenuRows({ aiExcluded: false }, 'notes', 'popover'))).toEqual([
      'Open',
      'Copy text',
      'Keep out of AI',
      'Move to…',
      '---',
      'Delete',
    ]);
  });

  it('omits Open in the notes-view sheet and flips AI label when excluded', () => {
    expect(labels(docMenuRows({ aiExcluded: true }, 'notes', 'sheet'))).toEqual([
      'Add image',
      'Copy text',
      'Let AI read it',
      'Move to…',
      '---',
      'Delete',
    ]);
  });

  it('lists trash-view rows', () => {
    const expected = ['Copy text', '---', 'Restore', 'Delete forever'];
    expect(labels(docMenuRows({ aiExcluded: false }, 'trash', 'popover'))).toEqual([
      'Open',
      ...expected,
    ]);
    expect(labels(docMenuRows({ aiExcluded: false }, 'trash', 'sheet'))).toEqual(expected);
  });

  it('puts Try again and Discard first when the server refused the doc', () => {
    expect(labels(docMenuRows({ aiExcluded: false }, 'notes', 'sheet', true))).toEqual([
      'Try again',
      'Discard',
      '---',
      'Add image',
      'Copy text',
      'Keep out of AI',
      'Move to…',
      '---',
      'Delete',
    ]);
    expect(labels(docMenuRows({ aiExcluded: false }, 'trash', 'popover', true))).toEqual([
      'Try again',
      'Discard',
      '---',
      'Open',
      'Copy text',
      '---',
      'Restore',
      'Delete forever',
    ]);
  });
});
