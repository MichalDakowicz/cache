import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFolder } from '../folders/model';
import { folderFilter } from '../folders/scope';
import { searchAll } from './api';
import { searchRows } from './local';
import { searchWithFallback } from './withFallback';

const rpc = vi.fn();
const from = vi.fn();

vi.mock('../auth', () => ({ getClient: () => ({ rpc, from }) }));

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: [], error: null });
  from.mockReset();
});

describe('searchAll with folder scope', () => {
  it('sends the folder as p_folder next to the workspace, and nothing without one', async () => {
    await searchAll('nas', { workspace: 'w1', folder: 'f1' });
    await searchAll('nas', { workspace: 'w1', folder: null });
    expect(rpc.mock.calls).toEqual([
      ['search_all', { q: '(nas:*)', lim: 20, p_workspace: 'w1', p_folder: 'f1' }],
      ['search_all', { q: '(nas:*)', lim: 20, p_workspace: 'w1' }],
    ]);
  });

  it.each(['PGRST202', ''])(
    'uses scoped local search for a folder RPC that returns 404 (%s)',
    async (code) => {
      rpc.mockResolvedValue({
        data: null,
        error: { message: 'no such function', code },
        status: 404,
      });
      const updated_at = '2026-01-01T00:00:00Z';
      const folders = [
        parseFolder({ id: 'f1', updated_at }),
        parseFolder({ id: 'child', parent_id: 'f1', updated_at }),
        parseFolder({ id: 'f2', updated_at }),
      ];
      const notes = ['f1', 'child', 'f2'].map((id) => ({
        id,
        title: 'NAS',
        body: 'disks',
        folder_id: id,
        updated_at,
      }));
      const found = await searchWithFallback({
        offline: false,
        server: () => searchAll('nas', { folder: 'f1' }),
        local: () =>
          searchRows('nas', { notes: notes.filter(folderFilter('f1', folders)), docs: [] }, 10),
      });
      expect(found.offline).toBe(true);
      expect(found.results.map((r) => r.id).sort()).toEqual(['child', 'f1']);
      expect(from).not.toHaveBeenCalled();
    },
  );
});
