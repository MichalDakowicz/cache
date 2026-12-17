import { describe, expect, it } from 'vitest';
import { parseDoc, parseNote, selectDocView, selectView } from '../src/noteWork/rows';
import type { ViewRow } from '../src/sync/types';

const noteFromRow = parseNote;
const docFromRow = parseDoc;
const selectNotes = (rows: ViewRow[], view: 'notes' | 'archive' | 'trash') =>
  selectView(rows.map(parseNote), view);
const selectDocs = (rows: ViewRow[], view: 'docs' | 'trash') =>
  selectDocView(rows.map(parseDoc), view);

const row = (id: string, extra: Record<string, unknown> = {}): ViewRow => ({
  id,
  title: id,
  body: `body ${id}`,
  updated_at: '2026-01-01T10:00:00.000Z',
  created_at: '2026-01-01T09:00:00.000Z',
  pending: false,
  base: null,
  snapshot: null,
  ...extra,
});
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe('the place of a note or doc', () => {
  it('reads the workspace and the folder off the row', () => {
    const placed = row('a', { workspace_id: 'w1', folder_id: 'f1' });
    for (const item of [parseNote(placed), parseDoc(placed)])
      expect(item).toMatchObject({ workspaceId: 'w1', folderId: 'f1' });
    for (const item of [parseNote(row('b')), parseDoc(row('b'))]) expect(item.folderId).toBeNull();
  });
});

describe('noteFromRow', () => {
  it('maps the columns, the checklist and the joined tags', () => {
    const note = noteFromRow(
      row('a', {
        body: '- [x] milk\n- [ ] eggs',
        pinned: true,
        tint: 'sage',
        archived_at: '2026-02-01T00:00:00Z',
        note_tags: [{ tags: { name: 'b' } }, { tags: null }, { tags: { name: 'a' } }],
      }),
    );
    expect(note.checklist.map((c) => c.checked)).toEqual([true, false]);
    expect(note).toMatchObject({
      pinned: true,
      tint: 'sage',
      archivedAt: '2026-02-01T00:00:00Z',
      trashedAt: null,
      remindAt: null,
      tags: ['a', 'b'],
    });
  });

  it('maps the keep-out flag, off for a row that never had it', () => {
    expect(noteFromRow(row('a', { ai_excluded: true })).aiExcluded).toBe(true);
    expect(noteFromRow(row('a')).aiExcluded).toBe(false);
    expect(docFromRow(row('d', { ai_excluded: true })).aiExcluded).toBe(true);
    expect(docFromRow(row('d')).aiExcluded).toBe(false);
  });

  it('copes with a row that has no joined tags yet', () => {
    expect(noteFromRow(row('a')).tags).toEqual([]);
  });
});

describe('docFromRow', () => {
  it('maps the columns and the joined tags', () => {
    const doc = docFromRow(row('d', { from_note_id: 'n', doc_tags: [{ tags: { name: 'x' } }] }));
    expect(doc).toMatchObject({ fromNoteId: 'n', tags: ['x'], trashedAt: null });
  });
});

describe('selectNotes', () => {
  const rows = [
    row('old', { updated_at: '2026-01-01T00:00:00.000Z' }),
    row('new', { updated_at: '2026-03-01T00:00:00.000Z' }),
    row('pin', { pinned: true, updated_at: '2026-02-01T00:00:00.000Z' }),
    row('arch', { archived_at: '2026-01-05T00:00:00Z' }),
    row('bin', { trashed_at: '2026-01-06T00:00:00Z' }),
    row('both', { archived_at: '2026-01-05T00:00:00Z', trashed_at: '2026-01-06T00:00:00Z' }),
  ];

  it('lists live notes pinned first, then newest edit first', () => {
    expect(ids(selectNotes(rows, 'notes'))).toEqual(['pin', 'new', 'old']);
  });
  it('keeps the archive to archived notes that are not trashed', () => {
    expect(ids(selectNotes(rows, 'archive'))).toEqual(['arch']);
  });
  it('puts every trashed note in the trash', () => {
    expect(ids(selectNotes(rows, 'trash')).sort()).toEqual(['bin', 'both']);
  });
  it('orders by the instant, not the text, when the clocks write different formats', () => {
    const mixed = [
      row('local', { updated_at: '2026-03-01T10:00:00.500Z' }),
      row('server', { updated_at: '2026-03-01T10:00:00.123456+00:00' }),
    ];
    expect(ids(selectNotes(mixed, 'notes'))).toEqual(['local', 'server']);
  });
});

describe('selectDocs', () => {
  const rows = [
    row('a', { updated_at: '2026-01-01T00:00:00Z' }),
    row('b', { updated_at: '2026-02-01T00:00:00Z' }),
    row('t', { trashed_at: '2026-02-02T00:00:00Z' }),
  ];
  it('lists live docs newest first and the trash apart', () => {
    expect(ids(selectDocs(rows, 'docs'))).toEqual(['b', 'a']);
    expect(ids(selectDocs(rows, 'trash'))).toEqual(['t']);
  });
});
