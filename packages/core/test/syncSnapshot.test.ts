import { describe, expect, it } from 'vitest';
import { applyQueue } from '../src/sync/view';
import type { QueuedOp, ServerRow } from '../src/sync/types';

const row: ServerRow = {
  id: 'n1',
  updated_at: '2026-11-11T10:00:00Z',
  body: 'server text',
  edited_by: 'dev-2',
};

const edit: QueuedOp = {
  seq: 1,
  table: 'notes',
  id: 'n1',
  kind: 'update',
  patch: { body: 'typed here' },
  baseUpdatedAt: row.updated_at,
  baseBody: 'server text',
  at: '2026-11-11T10:00:05Z',
};

describe('the view row snapshot', () => {
  it('is the server text and its device, also with an edit queued on top', () => {
    const [clean] = applyQueue([row], [], 'notes');
    const [queued] = applyQueue([row], [edit], 'notes');
    const snapshot = { updatedAt: row.updated_at, body: 'server text', editedBy: 'dev-2' };
    expect(clean?.snapshot).toEqual(snapshot);
    expect(queued?.snapshot).toEqual(snapshot);
    expect(queued?.body).toBe('typed here');
  });

  it('is empty for a row that only exists as a queued create', () => {
    const create: QueuedOp = { ...edit, id: 'n2', kind: 'create', baseUpdatedAt: null };
    const rows = applyQueue([row], [create], 'notes');
    expect(rows.find((r) => r.id === 'n2')?.snapshot).toBeNull();
  });
});
