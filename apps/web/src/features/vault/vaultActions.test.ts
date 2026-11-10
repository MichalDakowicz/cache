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
const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => live.session }));

const { SecretsError } = await import('@cache/core');
const { buildVaultActions } = await import('./vaultActions');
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
const fields = { title: 'Draft', username: 'u', password: 'fake-pass', url: '', notes: '' };

let deps: Parameters<typeof buildVaultActions>[0]['current'];
const make = () => buildVaultActions({ current: deps });
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  live.session = session;
  Object.values(core).forEach((f) => f.mockReset());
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
