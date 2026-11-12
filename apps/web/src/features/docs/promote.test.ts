import type { Note } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  createRow: vi.fn(async () => ({ id: 'd1' })),
  readRow: vi.fn(),
  updateRow: vi.fn(async () => undefined),
}));
vi.mock('../sync/writes', () => ({
  createRow: h.createRow,
  readRow: h.readRow,
  updateRow: h.updateRow,
  removeRow: vi.fn(),
}));
vi.mock('../../lib/toast', () => ({ toast: vi.fn() }));
vi.mock('../../lib/appEvents', () => ({ emitAppEvent: vi.fn() }));

import { makeDoc } from './promote';

const note = (aiExcluded: boolean) => ({ id: 'n1', aiExcluded }) as unknown as Note;

beforeEach(() => vi.clearAllMocks());

describe('making a doc from a note', () => {
  it.each([
    [true, true],
    [false, false],
  ])('carries the keep-out flag over (note kept out: %s)', async (kept, expected) => {
    h.readRow.mockResolvedValue({ id: 'n1', body: 'hello', ai_excluded: kept });
    const done = vi.fn();
    makeDoc(note(kept), undefined, { done });
    await vi.waitFor(() => expect(done).toHaveBeenCalled());
    expect(h.createRow).toHaveBeenCalledWith(
      'docs',
      expect.objectContaining({ from_note_id: 'n1', ai_excluded: expected }),
    );
  });
});
