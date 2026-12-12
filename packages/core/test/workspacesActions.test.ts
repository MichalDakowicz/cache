import { describe, expect, it, vi } from 'vitest';
import {
  createWorkspaceActions,
  type SyncEngine,
  type Workspace,
  type WorkspaceWork,
} from '../src/index';

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  updated_at: 'u',
  created_at: '2026-01-01',
  ...extra,
});

function setup(rows: Record<string, ReturnType<typeof row>[]>) {
  const work = {
    list: vi.fn(async () => [] as Workspace[]),
    create: vi.fn(async (name = '') => ({ id: 'new', name }) as Workspace),
    rename: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    restore: vi.fn(async () => undefined),
    move: vi.fn(async () => undefined),
  } satisfies WorkspaceWork;
  const deps = {
    work,
    getEngine: async () => ({ rows: async (t: string) => rows[t] ?? [] }) as unknown as SyncEngine,
    toast: vi.fn(),
    remember: vi.fn(),
    openDelete: vi.fn(),
    fail: vi.fn(),
  };
  return { work, deps, actions: createWorkspaceActions(deps) };
}
const base = {
  workspaces: [row('main', { name: 'Main', is_main: true }), row('lab', { name: 'Home lab' })],
};

describe('create', () => {
  it('makes a trimmed name and shows it', async () => {
    const { actions, work, deps } = setup(base);
    await actions.create('  Lab ');
    expect(work.create).toHaveBeenCalledWith('Lab');
    expect(deps.remember).toHaveBeenCalledWith('new');
  });
  it('moves the item in from a Move list, keeps the view and says so', async () => {
    const { actions, work, deps } = setup(base);
    await actions.create('Lab', { table: 'notes', id: 'n1' });
    expect(work.move).toHaveBeenCalledWith('notes', 'n1', 'new');
    expect(deps.remember).not.toHaveBeenCalled();
    expect(deps.toast).toHaveBeenCalledWith('Moved to Lab');
  });
  it('tells fail about an error instead of throwing', async () => {
    const { actions, work, deps } = setup(base);
    work.create.mockRejectedValueOnce(new Error('no'));
    await actions.create('x');
    expect(deps.fail).toHaveBeenCalledOnce();
  });
});

describe('askDelete', () => {
  it('deletes an empty workspace at once, with an Undo that restores it', async () => {
    const { actions, work, deps } = setup(base);
    await actions.askDelete('lab');
    expect(work.remove).toHaveBeenCalledWith('lab', 'move');
    const [text, options] = deps.toast.mock.calls[0] ?? [];
    expect(text).toBe('Workspace deleted');
    options?.undo?.();
    await Promise.resolve();
    expect(work.restore).toHaveBeenCalledWith('lab');
  });
  it('asks when it holds notes or docs, counting both', async () => {
    const { actions, work, deps } = setup({
      ...base,
      notes: [row('n1', { workspace_id: 'lab' })],
      docs: [
        row('d1', { workspace_id: 'lab' }),
        row('d2', { workspace_id: 'lab', trashed_at: 't' }),
      ],
    });
    await actions.askDelete('lab');
    expect(deps.openDelete).toHaveBeenCalledWith('lab', 2);
    expect(work.remove).not.toHaveBeenCalled();
  });
  it('never deletes Main', async () => {
    const { actions, work, deps } = setup(base);
    await actions.askDelete('main');
    expect(work.remove).not.toHaveBeenCalled();
    expect(deps.openDelete).not.toHaveBeenCalled();
  });
});

describe('remove and move', () => {
  it('says where moved items went', async () => {
    const { actions, work, deps } = setup(base);
    await actions.remove('lab', 'move', 12);
    expect(work.remove).toHaveBeenCalledWith('lab', 'move');
    expect(deps.toast).toHaveBeenCalledWith('Workspace deleted · 12 moved to Main');
  });
  it('names the target, or just says Moved', async () => {
    const { actions, deps } = setup(base);
    await actions.move('docs', 'd1', { name: 'Home lab', id: 'lab' } as Workspace);
    await actions.move('docs', 'd1', { name: '', id: 'x' } as Workspace);
    expect(deps.toast.mock.calls.map((c) => c[0])).toEqual(['Moved to Home lab', 'Moved']);
  });
});
