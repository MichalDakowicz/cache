import { describe, expect, it } from 'vitest';
import type { Folder } from '@cache/core';
import { runForgetHooks } from '../sync/forgetHooks';
import { folderSnapshot, publishFolders } from './folderSnapshot';

describe('the published folders', () => {
  it('are gone when the phone forgets its copy, so a reconnect starts without them', () => {
    publishFolders([{ id: 'maths' } as Folder]);
    runForgetHooks();
    expect(folderSnapshot()).toEqual([]);
  });
});
