import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrashedEnv } from '@cache/core';

const core = vi.hoisted(() => ({
  restoreEnvFile: vi.fn(),
  trashEnvFile: vi.fn(),
  trashEnvProject: vi.fn(),
}));
vi.mock('@cache/core', async () => ({
  ...(await vi.importActual<object>('@cache/core')),
  ...core,
}));
const { trashedEnvs } = await import('./useTrashedEnvs');

const file = (projectTrashed: boolean): TrashedEnv => ({
  id: 'f',
  title: 'matro / .env',
  updatedAt: '',
  kind: 'file',
  projectId: 'p',
  projectTrashed,
});

beforeEach(() => vi.resetAllMocks());

describe('undoing the restore of an env file', () => {
  it('puts a project that came back with it into the trash again', async () => {
    await trashedEnvs.moves(file(true)).retrash();
    expect(core.trashEnvFile).toHaveBeenCalledWith('f');
    expect(core.trashEnvProject).toHaveBeenCalledWith('p');
  });
  it('leaves a live project alone', async () => {
    await trashedEnvs.moves(file(false)).retrash();
    expect(core.trashEnvProject).not.toHaveBeenCalled();
  });
});
