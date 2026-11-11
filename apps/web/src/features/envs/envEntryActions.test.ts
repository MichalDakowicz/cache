import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvEntry, SecretSession } from '@cache/core';
import { dismissToast, undoToast } from '../../lib/toast';

const core = vi.hoisted(() => ({
  deleteEnvEntry: vi.fn(),
  listEnvEntries: vi.fn(),
  patchEnvEntry: vi.fn(),
  restoreEnvEntry: vi.fn(),
}));
vi.mock('@cache/core', async () => ({
  ...(await vi.importActual<object>('@cache/core')),
  ...core,
}));
const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => live.session }));

const { buildEntryActions } = await import('./envEntryActions');
const { envScope } = await import('./envDeps');
const { dropEnvUndo } = await import('./envUndoStore');

const session = {} as SecretSession;
const meta = { createdAt: '', updatedAt: '' };
const kv = (id: string, key: string, value: string, pos: number): EnvEntry => ({
  type: 'entry',
  key,
  value,
  quote: '',
  exported: false,
  id,
  pos,
  ...meta,
});
const flush = () => new Promise((r) => setTimeout(r, 0));

let deps: Parameters<typeof envScope>[0]['current'];
const make = () => buildEntryActions(envScope({ current: deps }));

beforeEach(() => {
  dropEnvUndo();
  live.session = session;
  Object.values(core).forEach((f) => f.mockReset());
  deps = {
    session,
    tree: [
      {
        project: { id: 'p1', name: 'App', ...meta },
        files: [
          {
            file: { id: 'f1', name: '.env', ...meta },
            entries: [kv('a', 'PORT', '8080', 0), kv('b', 'HOST', 'fake-host', 1)],
          },
        ],
      },
    ],
    reload: vi.fn().mockResolvedValue(undefined),
    reloadFile: vi.fn().mockResolvedValue(undefined),
    selectedId: 'f1',
    select: vi.fn(),
  };
});
afterEach(() => dismissToast());

describe('edits write only the field being edited', () => {
  it('a value edit patches the value and reloads the file only', async () => {
    core.patchEnvEntry.mockResolvedValue({});
    expect(await make().setValue('a', 'fake-new')).toBe(true);
    expect(core.patchEnvEntry).toHaveBeenCalledWith(session, 'a', { value: 'fake-new' });
    expect(deps.reloadFile).toHaveBeenCalledWith('f1');
    expect(deps.reload).not.toHaveBeenCalled();
  });
  it('a rename patches the key, after checking the file as the server has it', async () => {
    core.listEnvEntries.mockResolvedValue([kv('a', 'PORT', '1', 0), kv('c', 'NEWKEY', '2', 2)]);
    expect(await make().renameKey('a', 'NEWKEY')).toEqual({ kind: 'duplicate', id: 'c' });
    expect(core.patchEnvEntry).not.toHaveBeenCalled();
    core.patchEnvEntry.mockResolvedValue({});
    expect(await make().renameKey('a', 'OTHER')).toEqual({ kind: 'ok' });
    expect(core.patchEnvEntry).toHaveBeenCalledWith(session, 'a', { key: 'OTHER' });
  });
  it('a failed save tells the field it was not saved', async () => {
    core.listEnvEntries.mockResolvedValue([]);
    core.patchEnvEntry.mockRejectedValue(new Error('offline'));
    expect(await make().setValue('a', 'x')).toBe(false);
    expect(await make().renameKey('a', 'OTHER')).toEqual({ kind: 'failed' });
  });
});

describe('removing a key', () => {
  it('Undo puts it back by its old position through the order-keeping restore', async () => {
    core.deleteEnvEntry.mockResolvedValue(undefined);
    core.restoreEnvEntry.mockResolvedValue({});
    make().remove('b');
    await flush();
    undoToast();
    await flush();
    expect(core.restoreEnvEntry).toHaveBeenCalledWith(
      session,
      'f1',
      expect.objectContaining({ key: 'HOST' }),
      1,
    );
    expect(deps.reloadFile).toHaveBeenLastCalledWith('f1');
  });
});
