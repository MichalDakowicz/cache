import { describe, expect, it, vi } from 'vitest';

const row = vi.hoisted(() => ({ ids: [] as string[], tokens: [] as string[] }));
vi.mock('../sync/writes', () => ({
  readRow: async (_table: string, id: string) => (row.ids.includes(id) ? { id } : null),
}));
vi.mock('../sync/drafts', () => ({ newDocDraftTokens: () => row.tokens }));
import { docMade, docStored, onDocMade } from './docPictures';

describe('pictures of a new doc', () => {
  it('are handed over once, when their doc is stored', () => {
    const then = vi.fn();
    onDocMade('d1', then);
    docMade('other');
    expect(then).not.toHaveBeenCalled();
    docMade('d1');
    docMade('d1');
    expect(then).toHaveBeenCalledTimes(1);
  });

  it('a doc that is still a draft may come, one that is neither is gone', async () => {
    row.ids = ['d1'];
    row.tokens = ['000-d2'];
    expect(await docStored('d1')).toBe(true);
    expect(await docStored('d2')).toBeNull();
    expect(await docStored('d3')).toBe(false);
  });
});
