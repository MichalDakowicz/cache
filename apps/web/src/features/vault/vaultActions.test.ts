import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession, VaultItem } from '@cache/core';
import { dismissToast, undoToast } from '../../lib/toast';

const core = vi.hoisted(() => ({
  trashVaultItem: vi.fn(),
  restoreVaultItem: vi.fn(),
  createVaultItem: vi.fn(),
  updateVaultItem: vi.fn(),
}));
vi.mock('@cache/core', async () => ({
  ...(await vi.importActual<object>('@cache/core')),
  ...core,
}));
const toasts = vi.hoisted(() => ({ calls: [] as [string, { seconds?: number } | undefined][] }));
vi.mock('../../lib/toast', async () => {
  const actual = await vi.importActual<typeof import('../../lib/toast')>('../../lib/toast');
  return {
    ...actual,
    toast: (text: string, options?: { seconds?: number }) => {
      toasts.calls.push([text, options]);
      actual.toast(text, options);
    },
  };
});
const lastToast = () => {
  const call = toasts.calls.at(-1);
  return call && { text: call[0], seconds: call[1]?.seconds };
};
const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => live.session }));

const { SecretsError } = await import('@cache/core');
const { buildVaultActions } = await import('./vaultActions');
const { dropVaultPop, openVaultPop, vaultPopSnapshot } = await import('./vaultPopStore');
const rect = { left: 0, top: 0, right: 0, bottom: 0 };
const session = {} as SecretSession;
const login = (id: string, over: Partial<VaultItem> = {}): VaultItem => ({
  id,
  title: `Login ${id}`,
  username: 'u',
  password: 'fake-pass',
  url: '',
  notes: '',
  totp: '',
  createdAt: '',
  updatedAt: '',
  ...over,
});
const fields = {
  title: 'Draft',
  username: 'u',
  password: 'fake-pass',
  url: '',
  notes: '',
  totp: '',
};

let deps: Parameters<typeof buildVaultActions>[0]['current'];
const make = () => buildVaultActions({ current: deps });
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  dropVaultPop();
  live.session = session;
  Object.values(core).forEach((f) => f.mockReset());
  toasts.calls.length = 0;
  deps = {
    session,
    items: [login('a'), login('b')],
    reload: vi.fn().mockResolvedValue(undefined),
    drop: vi.fn(),
    show: vi.fn(),
    leave: vi.fn(),
    select: vi.fn(),
  };
});
afterEach(() => dismissToast());

describe('trash and Undo', () => {
  it('Undo restores the login that was trashed, by id, and reads again', async () => {
    core.trashVaultItem.mockResolvedValue(undefined);
    core.restoreVaultItem.mockResolvedValue(undefined);
    make().trash('a');
    await flush();
    expect(core.trashVaultItem).toHaveBeenCalledWith('a');
    expect(deps.drop).toHaveBeenCalledWith('a');
    expect(deps.show).toHaveBeenCalledWith('a');
    undoToast();
    await flush();
    expect(core.restoreVaultItem).toHaveBeenCalledWith('a');
    expect(deps.reload).toHaveBeenCalledTimes(2);
    expect(deps.select).toHaveBeenCalledWith('a');
  });

  it('Undo does not select the login when secrets locked meanwhile', async () => {
    core.trashVaultItem.mockResolvedValue(undefined);
    core.restoreVaultItem.mockResolvedValue(undefined);
    make().trash('a');
    await flush();
    live.session = null;
    undoToast();
    await flush();
    expect(deps.select).not.toHaveBeenCalled();
  });

  it('a failed Undo selects nothing', async () => {
    core.trashVaultItem.mockResolvedValue(undefined);
    core.restoreVaultItem.mockRejectedValue(new SecretsError('request-failed'));
    make().trash('a');
    await flush();
    undoToast();
    await flush();
    expect(deps.select).not.toHaveBeenCalled();
  });

  it('a failed trash brings the login and the selection back', async () => {
    core.trashVaultItem.mockRejectedValue(new SecretsError('request-failed'));
    make().trash('a');
    await flush();
    expect(deps.leave).toHaveBeenCalledWith('a');
    expect(deps.show).toHaveBeenCalledWith('a');
    expect(deps.reload).toHaveBeenCalled();
    expect(deps.select).toHaveBeenCalledWith('a');
  });

  it('a second trash of the same login while one is in flight does nothing', async () => {
    core.trashVaultItem.mockResolvedValue(undefined);
    const actions = make();
    actions.trash('a');
    actions.trash('a');
    await flush();
    expect(core.trashVaultItem).toHaveBeenCalledTimes(1);
  });
});

describe('saving a login that was trashed elsewhere', () => {
  it('keeps the draft open, offers Save as new, and does not read again', async () => {
    core.updateVaultItem.mockRejectedValue(new SecretsError('not-found'));
    core.createVaultItem.mockResolvedValue(login('new'));
    const before = login('a', { title: 'Draft', password: 'old' });
    const saved = await make().save('a', fields, before);
    expect(saved).toBeNull();
    expect(deps.reload).not.toHaveBeenCalled();
    undoToast();
    await flush();
    expect(core.createVaultItem).toHaveBeenCalledWith(session, expect.objectContaining(fields));
    expect(deps.reload).toHaveBeenCalledTimes(1);
    expect(deps.select).toHaveBeenCalledWith('new');
  });

  it('does not create anything when secrets locked before Save as new was taken', async () => {
    core.updateVaultItem.mockRejectedValue(new SecretsError('not-found'));
    await make().save('a', fields, login('a', { password: 'old' }));
    live.session = null;
    undoToast();
    await flush();
    expect(core.createVaultItem).not.toHaveBeenCalled();
  });

  it('other failures still read as a network problem and offer nothing', async () => {
    core.updateVaultItem.mockRejectedValue(new SecretsError('request-failed'));
    await make().save('a', fields, login('a', { password: 'old' }));
    undoToast();
    await flush();
    expect(core.createVaultItem).not.toHaveBeenCalled();
  });
});

describe('a generated password', () => {
  it('is saved onto the login by id, reads again and says where the old one went', async () => {
    core.updateVaultItem.mockResolvedValue(login('a'));
    const saved = await make().setPassword('a', 'fake-new');
    expect(saved).toBe(true);
    expect(core.updateVaultItem).toHaveBeenCalledWith(session, 'a', { password: 'fake-new' });
    expect(deps.reload).toHaveBeenCalledTimes(1);
    expect(lastToast()).toMatchObject({
      text: 'New password saved for Login a · the old one stays in history',
      seconds: 4,
    });
  });

  it('does nothing when secrets locked or the login is gone', async () => {
    live.session = null;
    expect(await make().setPassword('a', 'fake-new')).toBe(false);
    live.session = session;
    expect(await make().setPassword('missing', 'fake-new')).toBe(false);
    expect(core.updateVaultItem).not.toHaveBeenCalled();
  });

  it('stays unsaved and quiet about the value when the server fails', async () => {
    core.updateVaultItem.mockRejectedValue(new SecretsError('request-failed'));
    expect(await make().setPassword('a', 'fake-new')).toBe(false);
    expect(deps.reload).not.toHaveBeenCalled();
    expect(lastToast()?.text ?? '').not.toContain('fake-new');
  });

  it('a login trashed meanwhile says so, closes its popover and is not a network problem', async () => {
    openVaultPop({ kind: 'generate', purpose: 'save', itemId: 'a' }, { rect });
    core.updateVaultItem.mockRejectedValue(new SecretsError('not-found'));
    expect(await make().setPassword('a', 'fake-new')).toBe(false);
    expect(lastToast()?.text).toBe('This login was moved to trash');
    expect(vaultPopSnapshot()?.open).toBe(false);
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('a late not-found leaves a popover opened for another login alone', async () => {
    openVaultPop({ kind: 'generate', purpose: 'save', itemId: 'b' }, { rect });
    core.updateVaultItem.mockRejectedValue(new SecretsError('not-found'));
    await make().setPassword('a', 'fake-new');
    expect(vaultPopSnapshot()?.open).toBe(true);
  });

  it('a lock during the save skips the read and the toast', async () => {
    core.updateVaultItem.mockImplementation(async () => {
      live.session = null;
      return login('a');
    });
    expect(await make().setPassword('a', 'fake-new')).toBe(false);
    expect(deps.reload).not.toHaveBeenCalled();
  });
});
