import { describe, expect, it } from 'vitest';
import type { Workspace } from '@cache/core';
import { runForgetHooks } from '../sync/forgetHooks';
import { publishWorkspaces, workspaceSnapshot } from './workspaceSnapshot';

describe('the published workspaces', () => {
  it('are gone when the phone forgets its copy, so a reconnect starts without them', () => {
    const main = { id: 'main', isMain: true } as Workspace;
    publishWorkspaces({ all: [main], live: [main] });
    runForgetHooks();
    expect(workspaceSnapshot()).toEqual({ all: [], live: [] });
  });
});
