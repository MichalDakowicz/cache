import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvEntry, SecretSession } from '@cache/core';
import { dismissToast, undoToast } from '../../lib/toast';

const core = vi.hoisted(() => ({
  addEnvEntries: vi.fn(),
  createEnvFile: vi.fn(),
  deleteEnvEntry: vi.fn(),
  importDotenv: vi.fn(),
  listEnvEntries: vi.fn(),
  patchEnvEntry: vi.fn(),
  trashEnvFile: vi.fn(),
}));
vi.mock('@cache/core', async () => ({
  ...(await vi.importActual<object>('@cache/core')),
  ...core,
}));
const toasts = vi.hoisted(() => ({ texts: [] as string[] }));
vi.mock('../../lib/toast', async () => {
  const actual = await vi.importActual<typeof import('../../lib/toast')>('../../lib/toast');
  return {
    ...actual,
    toast: (text: string, options?: Parameters<typeof actual.toast>[1]) => {
      toasts.texts.push(text);
      actual.toast(text, options);
    },
  };
});
const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => live.session }));

const { buildMergeActions, readEnvText } = await import('./envMergeActions');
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
const make = () => buildMergeActions(envScope({ current: deps }));

beforeEach(() => {
  dropEnvUndo();
  live.session = session;
  Object.values(core).forEach((f) => f.mockReset());
  toasts.texts.length = 0;
  deps = {
    session,
    tree: [
      {
        project: { id: 'p1', name: 'App', ...meta },
        files: [
          {
            file: { id: 'f1', name: '.env', ...meta },
            entries: [kv('a', 'PORT', '8080', 0)],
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

describe('merge', () => {
  it('plans against the lines the server holds now and reloads only that file', async () => {
    core.listEnvEntries.mockResolvedValue([kv('a', 'PORT', '9090', 0)]);
    core.addEnvEntries.mockResolvedValue([{ id: 'n1', type: 'entry' }]);
    core.patchEnvEntry.mockResolvedValue({});
    await make().paste('f1', 'PORT=1\nNEW=fake-value-1\n');
    expect(core.addEnvEntries).toHaveBeenCalledWith(session, 'f1', expect.any(Array), {
      skipKnownKeys: true,
    });
    expect(core.patchEnvEntry).toHaveBeenCalledWith(session, 'a', { value: '1', quote: '' });
    expect(deps.reloadFile).toHaveBeenCalledWith('f1');
    expect(deps.reload).not.toHaveBeenCalled();
    expect(toasts.texts.at(-1)).toBe('Added 1 key · updated 1');
  });

  it('keeps what was done when it stops halfway, says so, and Undo takes it back', async () => {
    core.listEnvEntries.mockResolvedValue([kv('a', 'PORT', '8080', 0), kv('b', 'HOST', 'x', 1)]);
    core.addEnvEntries.mockResolvedValue([{ id: 'n1', type: 'entry' }]);
    core.patchEnvEntry
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({});
    await make().paste('f1', 'PORT=1\nHOST=2\nNEW=fake-value-1\n');
    expect(toasts.texts.at(-1)).toBe('Added 1 key · updated 1 · Could not reach the server');
    expect(deps.reloadFile).toHaveBeenCalledWith('f1');
    core.deleteEnvEntry.mockResolvedValue(undefined);
    undoToast();
    await flush();
    expect(core.deleteEnvEntry).toHaveBeenCalledWith('n1');
    expect(core.patchEnvEntry).toHaveBeenLastCalledWith(session, 'a', { value: '8080', quote: '' });
  });

  it('says only the server message when nothing was done', async () => {
    core.listEnvEntries.mockResolvedValue([]);
    core.addEnvEntries.mockRejectedValue(new Error('offline'));
    await make().paste('f1', 'NEW=fake-value-1\n');
    expect(toasts.texts).toEqual(['Could not reach the server']);
  });

  it('stops without a word when secrets lock between updates', async () => {
    core.listEnvEntries.mockResolvedValue([kv('a', 'PORT', '8080', 0), kv('b', 'HOST', 'x', 1)]);
    core.patchEnvEntry.mockImplementation(async () => {
      live.session = null;
      return {};
    });
    await make().paste('f1', 'PORT=1\nHOST=2\n');
    expect(core.patchEnvEntry).toHaveBeenCalledTimes(1);
    expect(toasts.texts).toEqual([]);
  });

  it('ignores a second paste while one is running, and allows one after', async () => {
    let release: (v: EnvEntry[]) => void = () => undefined;
    core.listEnvEntries.mockReturnValueOnce(new Promise<EnvEntry[]>((r) => (release = r)));
    core.addEnvEntries.mockResolvedValue([{ id: 'n1', type: 'entry' }]);
    const actions = make();
    const first = actions.paste('f1', 'NEW=fake-value-1\n');
    await actions.paste('f1', 'NEW=fake-value-1\n');
    expect(core.listEnvEntries).toHaveBeenCalledTimes(1);
    release([]);
    await first;
    expect(core.addEnvEntries).toHaveBeenCalledTimes(1);
    core.listEnvEntries.mockResolvedValue([]);
    await actions.paste('f1', 'OTHER=fake-value-2\n');
    expect(core.addEnvEntries).toHaveBeenCalledTimes(2);
  });
});

const dropped = (name: string, text: string) =>
  ({ name, size: text.length, text: () => Promise.resolve(text) }) as File;

describe('drop on the list', () => {
  it('adds a new file with Undo that moves it to the trash', async () => {
    core.createEnvFile.mockResolvedValue({ id: 'f2', name: '.env.production', ...meta });
    core.importDotenv.mockResolvedValue(1);
    core.trashEnvFile.mockResolvedValue(undefined);
    await make().dropOnList('p1', dropped('.env.production', 'KEY=fake-value-1\n'));
    expect(core.createEnvFile).toHaveBeenCalledWith(session, 'p1', '.env.production');
    expect(deps.select).toHaveBeenCalledWith('f2');
    expect(toasts.texts.at(-1)).toBe('Added .env.production');
    undoToast();
    await flush();
    expect(core.trashEnvFile).toHaveBeenCalledWith('f2');
    expect(deps.reload).toHaveBeenCalledTimes(2);
  });

  it('merges into an existing file of that name with the merge toast', async () => {
    core.listEnvEntries.mockResolvedValue([kv('a', 'PORT', '8080', 0)]);
    core.addEnvEntries.mockResolvedValue([{ id: 'n1', type: 'entry' }]);
    await make().dropOnList('p1', dropped('.env', 'NEW=fake-value-1\n'));
    expect(core.createEnvFile).not.toHaveBeenCalled();
    expect(toasts.texts.at(-1)).toBe('Added 1 key');
  });

  it('trashes the empty file again when the import fails', async () => {
    core.createEnvFile.mockResolvedValue({ id: 'f2', name: '.env.local', ...meta });
    core.importDotenv.mockRejectedValue(new Error('offline'));
    core.trashEnvFile.mockResolvedValue(undefined);
    await make().dropOnList('p1', dropped('.env.local', 'KEY=fake-value-1\n'));
    expect(core.trashEnvFile).toHaveBeenCalledWith('f2');
    expect(toasts.texts).toEqual(['Could not reach the server']);
  });
});

describe('reading a dropped file', () => {
  it('refuses text with a NUL byte, no keys, or too big', async () => {
    expect(await readEnvText(dropped('.env', 'A=fake-value-1\n'))).not.toBeNull();
    expect(await readEnvText(dropped('.env', 'A=fake\0value\n'))).toBeNull();
    expect(await readEnvText(dropped('.env', '# nothing\n'))).toBeNull();
    const big = { name: '.env', size: 2 * 1024 * 1024, text: () => Promise.resolve('A=1') };
    expect(await readEnvText(big)).toBeNull();
  });
});
