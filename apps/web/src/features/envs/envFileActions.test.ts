import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession } from '@cache/core';

const core = vi.hoisted(() => ({ renameEnvFile: vi.fn(), renameEnvProject: vi.fn() }));
vi.mock('@cache/core', async () => ({
  ...(await vi.importActual<object>('@cache/core')),
  ...core,
}));
const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => live.session }));

const { buildFileActions } = await import('./envFileActions');
const { envScope } = await import('./envDeps');

const session = {} as SecretSession;
const meta = { createdAt: '', updatedAt: '' };
const file = (id: string, name: string) => ({ file: { id, name, ...meta }, entries: [] });
const project = (id: string, name: string, files: ReturnType<typeof file>[]) => ({
  project: { id, name, ...meta },
  files,
});

let deps: Parameters<typeof envScope>[0]['current'];
const make = () => buildFileActions(envScope({ current: deps }));

beforeEach(() => {
  live.session = session;
  Object.values(core).forEach((f) => f.mockReset().mockResolvedValue(undefined));
  deps = {
    session,
    tree: [
      project('p1', 'App', [file('f1', '.env'), file('f2', '.env.local')]),
      project('p2', 'Site', [file('f3', '.env')]),
    ],
    reload: vi.fn().mockResolvedValue(undefined),
    reloadFile: vi.fn().mockResolvedValue(undefined),
    selectedId: 'f1',
    select: vi.fn(),
  };
});

describe('rename collisions', () => {
  it('refuses a file name the project already has, and allows one another project has', async () => {
    expect(await make().renameFile('f1', '.env.local')).toBe(false);
    expect(core.renameEnvFile).not.toHaveBeenCalled();
    expect(await make().renameFile('f2', '.env')).toBe(false);
    expect(await make().renameFile('f1', '.env.test')).toBe(true);
    expect(core.renameEnvFile).toHaveBeenCalledWith(session, 'f1', '.env.test');
  });
  it('refuses a project name another project has', async () => {
    expect(await make().renameProject('p1', ' Site ')).toBe(false);
    expect(core.renameEnvProject).not.toHaveBeenCalled();
    expect(await make().renameProject('p1', 'Shop')).toBe(true);
    expect(core.renameEnvProject).toHaveBeenCalledWith(session, 'p1', 'Shop');
  });
  it('treats the unchanged name as done without a write', async () => {
    expect(await make().renameFile('f1', '.env')).toBe(true);
    expect(await make().renameProject('p1', 'App')).toBe(true);
    expect(core.renameEnvFile).not.toHaveBeenCalled();
    expect(core.renameEnvProject).not.toHaveBeenCalled();
  });
});
