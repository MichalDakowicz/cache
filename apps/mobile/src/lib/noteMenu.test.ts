import { describe, expect, it } from 'vitest';
import { noteMenuRows, type MenuRow } from './noteMenu';

const labels = (rows: MenuRow[]) => rows.map((r) => (r.kind === 'sep' ? '-' : r.label)).join(' | ');
const note = { pinned: false, aiExcluded: false };

describe('noteMenuRows', () => {
  it('is the ⋯ sheet of board 12', () => {
    expect(labels(noteMenuRows(note, 'notes', 'sheet'))).toBe(
      '- | Pin | Add tag… | Move to workspace… | Keep out of AI | Copy text | Make it a doc | - | Archive | Delete',
    );
  });

  it('is the long-press popover of board 13', () => {
    const rows = noteMenuRows({ pinned: true, aiExcluded: true }, 'notes', 'popover');
    expect(labels(rows)).toBe(
      'Open | Unpin | Copy text | Let AI read it | Make it a doc | Add tag… | Move to workspace… | - | Archive | Delete',
    );
  });

  it('offers Unarchive and Move in the Archive', () => {
    expect(labels(noteMenuRows(note, 'archive', 'sheet'))).toContain('Unarchive');
    expect(labels(noteMenuRows(note, 'archive', 'popover'))).toContain('Move to workspace…');
  });

  it('has Restore and Delete forever in the Trash', () => {
    expect(labels(noteMenuRows(note, 'trash', 'popover'))).toBe(
      'Open | Copy text | - | Restore | Delete forever',
    );
    expect(labels(noteMenuRows(note, 'trash', 'sheet'))).toBe(
      'Copy text | - | Restore | Delete forever',
    );
    expect(labels(noteMenuRows(note, 'trash', 'popover'))).not.toContain('Move to workspace…');
  });

  it('marks the destructive row', () => {
    const rows = noteMenuRows(note, 'notes', 'popover');
    expect(rows.filter((r) => r.kind === 'row' && r.danger).length).toBe(1);
  });

  it('puts Try again and Discard first while the server refused the edit', () => {
    expect(labels(noteMenuRows(note, 'notes', 'sheet', true))).toBe(
      '- | Try again | Discard | - | Pin | Add tag… | Move to workspace… | Keep out of AI | Copy text | Make it a doc | - | Archive | Delete',
    );
    expect(labels(noteMenuRows(note, 'trash', 'sheet', true))).toBe(
      'Try again | Discard | - | Copy text | - | Restore | Delete forever',
    );
    expect(
      labels(noteMenuRows(note, 'notes', 'popover', true)).startsWith(
        'Try again | Discard | - | Open',
      ),
    ).toBe(true);
  });
});
