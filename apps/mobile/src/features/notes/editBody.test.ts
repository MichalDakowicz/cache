import { describe, expect, it, vi } from 'vitest';

const row = { body: 'Old title\ntext', base: { updatedAt: 't1', body: 'Old title\ntext' } };
const updateRow = vi.fn(async (_t: string, _id: string, patch: { body: string }) => {
  row.body = patch.body;
});
vi.mock('../sync/writes', () => ({
  readRow: async () => ({ ...row }),
  updateRow: (...a: [string, string, { body: string }]) => updateRow(...a),
}));
vi.mock('./noteNav', () => ({ bridgeFor: () => undefined }));

const { editBody } = await import('./editBody');

describe('editBody on a closed note', () => {
  it('changes the row as it is now, on its version, never the text read earlier', async () => {
    const pending = editBody('n1', (b) => `${b}\nline`);
    // saved elsewhere before the change ran: a new title and text
    row.body = 'New title\nnewer';
    row.base = { updatedAt: 't2', body: 'New title\nnewer' };
    await pending;
    expect(updateRow).toHaveBeenCalledWith(
      'notes',
      'n1',
      { body: 'New title\nnewer\nline' },
      { updatedAt: 't2', body: 'New title\nnewer' },
    );
  });
});
