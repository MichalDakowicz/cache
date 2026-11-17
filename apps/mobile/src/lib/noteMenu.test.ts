import { describe, expect, it } from 'vitest';
import { menuHead, noteMenuRows, type MenuRow } from './noteMenu';

const labels = (rows: MenuRow[]) => rows.map((r) => (r.kind === 'sep' ? '-' : r.label)).join(' | ');
const note = { pinned: false, aiExcluded: false };

describe('noteMenuRows', () => {
  it('is the ⋯ sheet of board 12', () => {
    expect(labels(noteMenuRows(note, 'notes', 'sheet'))).toBe(
      '- | Pin | Add tag… | Keep out of AI | Copy text | Make it a doc | - | Archive | Delete',
    );
  });

  it('is the long-press popover of board 13', () => {
    const rows = noteMenuRows({ pinned: true, aiExcluded: true }, 'notes', 'popover');
    expect(labels(rows)).toBe(
      'Open | Unpin | Copy text | Let AI read it | Make it a doc | Add tag… | - | Archive | Delete',
    );
  });

  it('offers Unarchive in the Archive', () => {
    expect(labels(noteMenuRows(note, 'archive', 'sheet'))).toContain('Unarchive');
  });

  it('has Restore and Delete forever in the Trash', () => {
    expect(labels(noteMenuRows(note, 'trash', 'popover'))).toBe(
      'Open | Copy text | - | Restore | Delete forever',
    );
    expect(labels(noteMenuRows(note, 'trash', 'sheet'))).toBe(
      'Copy text | - | Restore | Delete forever',
    );
  });

  it('marks the destructive row', () => {
    const rows = noteMenuRows(note, 'notes', 'popover');
    expect(rows.filter((r) => r.kind === 'row' && r.danger).length).toBe(1);
  });
});

describe('menuHead', () => {
  it('uses the title, else the first words, else Note', () => {
    expect(menuHead({ body: 'Cabin\nfirewood', title: 'Cabin' })).toBe('Cabin');
    expect(menuHead({ body: '\nbuy milk and eggs', title: '' })).toBe('buy milk and eggs');
    expect(menuHead({ body: '', title: '' })).toBe('Note');
  });
});
