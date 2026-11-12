import { describe, expect, it } from 'vitest';
import { rowToDoc } from '../src/docs/query';
import { rowToNote } from '../src/notes/query';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { QueuedOp, ServerRow } from '../src/sync/types';
import { applyQueue } from '../src/sync/view';

const noteRow = {
  id: 'n',
  title: 't',
  body: 'b',
  pinned: false,
  tint: null,
  remind_at: null,
  archived_at: null,
  trashed_at: null,
  created_at: 'c',
  updated_at: 'u',
};

describe('keep out of AI in the data layer', () => {
  it('reads the flag off a note and a doc row, off when the column is missing', () => {
    expect(rowToNote({ ...noteRow, ai_excluded: true }).aiExcluded).toBe(true);
    expect(rowToNote(noteRow).aiExcluded).toBe(false);
    const doc = {
      id: 'd',
      title: 't',
      body: 'b',
      from_note_id: null,
      trashed_at: null,
      created_at: 'c',
      updated_at: 'u',
    };
    expect(rowToDoc({ ...doc, ai_excluded: true }).aiExcluded).toBe(true);
    expect(rowToDoc(doc).aiExcluded).toBe(false);
  });

  it('shows a queued flag on top of the server row and starts a created row off', () => {
    const snapshot: ServerRow[] = [
      { id: 'n', body: 'b', title: 'b', updated_at: 'u', ai_excluded: false },
    ];
    const flag = (patch: Record<string, unknown>, kind: QueuedOp['kind'], id: string): QueuedOp =>
      ({
        seq: 1,
        table: 'notes',
        id,
        kind,
        patch,
        baseUpdatedAt: 'u',
        baseBody: null,
        at: 'now',
      }) as QueuedOp;
    const [shown] = applyQueue(snapshot, [flag({ ai_excluded: true }, 'update', 'n')], 'notes');
    expect(shown).toMatchObject({ ai_excluded: true, pending: true });
    const [made] = applyQueue([], [flag({ body: 'x', title: 'x' }, 'create', 'new')], 'notes');
    expect(made).toMatchObject({ ai_excluded: false });
    const [doc] = applyQueue(
      [],
      [{ ...flag({ body: 'x', title: 'x' }, 'create', 'd'), table: 'docs' }],
      'docs',
    );
    expect(doc).toMatchObject({ ai_excluded: false });
  });

  it('keeps the last write when the flag is flipped twice offline', async () => {
    const store = createMemoryStore();
    const op = (value: boolean) => ({
      table: 'notes' as const,
      id: 'n',
      kind: 'update' as const,
      patch: { ai_excluded: value },
      baseUpdatedAt: 'u',
      baseBody: null,
      at: 'now',
    });
    await store.enqueue(op(true));
    const merged = await store.enqueue(op(false));
    expect(merged.patch).toEqual({ ai_excluded: false });
  });
});
