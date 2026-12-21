// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let place: { workspace_id?: string; folder_id?: string } = {};
vi.mock('./newItemPlace', () => ({ newItemPlace: () => place }));
vi.mock('./useWorkspaces', () => ({ useWorkspaces: () => ({ all: [], live: [] }) }));
vi.mock('./workspaceWork', () => ({}));
vi.mock('../folders/FolderSheets', () => ({ FolderSheets: () => null }));
vi.mock('../lock/lockStore', () => ({
  lockState: () => ({ phase: 'open' }),
  onLeaveOpen: () => () => undefined,
}));

import { emitAppEvent } from '../../lib/appEvents';
import { pageMenu } from '../shell/menus';
import type { ShellActions } from '../shell/useShellActions';
import { WorkspaceSheets } from './WorkspaceSheets';
import { closeWorkspaceSheet, peekWorkspaceSheet } from './workspaceSheetStore';

let root: Root;
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root.render(createElement(WorkspaceSheets)));
});
afterEach(() => {
  act(() => closeWorkspaceSheet());
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const pick = () => {
  const newFolder = () => emitAppEvent({ type: 'new-folder' });
  const menu = pageMenu({ newFolder } as ShellActions, vi.fn());
  const row = menu.find((m) => m.kind === 'item' && m.label === 'New folder…');
  act(() => row?.kind === 'item' && row.onSelect());
};

describe('New folder… in the page menu', () => {
  it('asks for a name for a folder inside the open one', () => {
    place = { workspace_id: 'school', folder_id: 'maths' };
    pick();
    expect(peekWorkspaceSheet()).toEqual({
      kind: 'folder-new',
      workspace: 'school',
      parent: 'maths',
    });
  });
  it('makes it at the top of the workspace when no folder is open', () => {
    place = { workspace_id: 'school' };
    pick();
    expect(peekWorkspaceSheet()).toMatchObject({ workspace: 'school', parent: null });
  });
});
