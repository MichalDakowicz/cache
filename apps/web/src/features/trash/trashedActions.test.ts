import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  deleteVaultItem: vi.fn(),
  deleteVaultItemOnLeave: vi.fn(),
  restoreVaultItem: vi.fn(),
  trashVaultItem: vi.fn(),
}));
vi.mock('@cache/core', async () => ({
  ...(await vi.importActual<object>('@cache/core')),
  ...core,
}));
const { dismissToast, undoToast } = await import('../../lib/toast');
const { buildTrashedActions, FOREVER_SECONDS } = await import('./trashedActions');
const { trashedMenu } = await import('./trashedMenu');
const { trashedLogins } = await import('../vault/useTrashedLogins');

const buildTrashedLoginActions = (d: ReturnType<typeof deps>) =>
  buildTrashedActions((id) => trashedLogins.moves({ id, title: '', updatedAt: '' }), d);

const deps = () => ({ reload: vi.fn(() => Promise.resolve()), removeLocal: vi.fn() });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('addEventListener', vi.fn());
  vi.stubGlobal('removeEventListener', vi.fn());
  core.deleteVaultItem.mockResolvedValue(undefined);
  core.restoreVaultItem.mockResolvedValue(undefined);
  core.trashVaultItem.mockResolvedValue(undefined);
});
afterEach(() => {
  dismissToast();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('a login in the trash', () => {
  it('restores at once and Undo puts it back', async () => {
    const d = deps();
    buildTrashedLoginActions(d).restore('a');
    expect(d.removeLocal).toHaveBeenCalledWith('a');
    expect(core.restoreVaultItem).toHaveBeenCalledWith('a');
    undoToast();
    await vi.runAllTimersAsync();
    expect(core.trashVaultItem).toHaveBeenCalledWith('a');
  });

  it('is deleted for good only after the Undo window', async () => {
    const d = deps();
    buildTrashedLoginActions(d).deleteForever('a');
    expect(d.removeLocal).toHaveBeenCalledWith('a');
    await vi.advanceTimersByTimeAsync(FOREVER_SECONDS * 1000 - 1);
    expect(core.deleteVaultItem).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(core.deleteVaultItem).toHaveBeenCalledWith('a');
  });

  it('is kept when Undo lands inside the window', async () => {
    const d = deps();
    buildTrashedLoginActions(d).deleteForever('a');
    undoToast();
    await vi.advanceTimersByTimeAsync(FOREVER_SECONDS * 1000 + 10);
    expect(core.deleteVaultItem).not.toHaveBeenCalled();
    expect(d.reload).toHaveBeenCalled();
  });

  it('on pagehide inside the window sends a keepalive delete, once', async () => {
    const add = vi.fn();
    vi.stubGlobal('addEventListener', add);
    core.deleteVaultItemOnLeave.mockReturnValue(true);
    buildTrashedLoginActions(deps()).deleteForever('a');
    const [type, leave] = add.mock.calls.at(-1) as [string, () => void];
    expect(type).toBe('pagehide');
    leave();
    leave();
    expect(core.deleteVaultItemOnLeave).toHaveBeenCalledTimes(1);
    expect(core.deleteVaultItemOnLeave).toHaveBeenCalledWith('a');
    expect(core.deleteVaultItem).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(FOREVER_SECONDS * 1000 + 10);
    expect(core.deleteVaultItem).not.toHaveBeenCalled();
  });

  it('on pagehide falls back to a plain delete when the keepalive could not be sent', () => {
    const add = vi.fn();
    vi.stubGlobal('addEventListener', add);
    core.deleteVaultItemOnLeave.mockReturnValue(false);
    buildTrashedLoginActions(deps()).deleteForever('a');
    (add.mock.calls.at(-1) as [string, () => void])[1]();
    expect(core.deleteVaultItem).toHaveBeenCalledWith('a');
  });

  it('stays off the list from the delete until the server answers', async () => {
    const actions = buildTrashedLoginActions(deps());
    actions.deleteForever('a');
    expect(actions.isPending('a')).toBe(true);
    await vi.advanceTimersByTimeAsync(FOREVER_SECONDS * 1000 + 10);
    expect(actions.isPending('a')).toBe(false);
    actions.deleteForever('b');
    undoToast();
    expect(actions.isPending('b')).toBe(false);
  });

  it('offers Restore and Delete forever, and no copy', () => {
    const items = trashedMenu({ id: 'a', title: 'Steam', updatedAt: '' }, deps() as never);
    expect(items[0]).toEqual({ kind: 'head', text: 'Steam' });
    expect(items.flatMap((i) => (i.kind === 'item' ? [i.label] : []))).toEqual([
      'Restore',
      'Delete forever',
    ]);
  });
});
