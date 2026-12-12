import { afterEach, describe, expect, it } from 'vitest';
import type { ViewRow } from '@cache/core';
import { docBaseOf, docFromRow, forgetDocs, selectDocs } from './docRows';

const row = (id: string, over: Record<string, unknown> = {}): ViewRow =>
  ({
    id,
    title: 'Doc',
    body: '# Doc',
    updated_at: '2026-11-09T12:00:00Z',
    created_at: '2026-11-09T11:00:00Z',
    pending: false,
    base: { updatedAt: '2026-11-09T12:00:00Z', body: '# Doc' },
    snapshot: null,
    ...over,
  }) as ViewRow;

afterEach(forgetDocs);

describe('docFromRow', () => {
  it('returns the same reference when nothing changed and updates its remembered base', () => {
    const first = docFromRow(row('d1'));
    const nextBase = { updatedAt: '2026-11-09T12:05:00Z', body: '# Doc' };
    const second = docFromRow(row('d1', { base: nextBase }));
    expect(second).toBe(first);
    expect(docBaseOf(second)).toEqual(nextBase);
  });

  it('returns a new object when tags or body change', () => {
    const first = docFromRow(row('d1', { doc_tags: [{ tags: { name: 'a' } }] }));
    const second = docFromRow(row('d1', { doc_tags: [{ tags: { name: 'b' } }] }));
    expect(second).not.toBe(first);
    expect(second.tags).toEqual(['b']);
  });
});

describe('selectDocs', () => {
  it('keeps non-trashed docs in notes view and trashed docs only in trash, newest first', () => {
    const rows = [
      row('old', { updated_at: '2026-11-09T10:00:00Z' }),
      row('new', { updated_at: '2026-11-09T12:00:00Z' }),
      row('gone', { updated_at: '2026-11-09T13:00:00Z', trashed_at: '2026-11-09T13:00:00Z' }),
    ];
    expect(selectDocs(rows, 'notes').map((d) => d.id)).toEqual(['new', 'old']);
    expect(selectDocs(rows, 'trash').map((d) => d.id)).toEqual(['gone']);
  });
});
