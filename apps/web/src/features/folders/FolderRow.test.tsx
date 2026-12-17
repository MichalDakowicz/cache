// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Folder } from '@cache/core';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const askDeleteFolder = vi.fn();
vi.mock('./folderWork', () => ({ askDeleteFolder: (id: string) => askDeleteFolder(id) }));
const openWorkspaceSheet = vi.fn();
vi.mock('../workspaces/workspaceSheetStore', () => ({
  openWorkspaceSheet: (r: unknown) => openWorkspaceSheet(r),
  useWorkspaceSheet: () => null,
}));

import { FolderRow } from './FolderRow';

const fo = (id: string, name: string): Folder => ({
  id,
  workspaceId: 'school',
  parentId: null,
  name,
  deletedAt: null,
  deletedContents: null,
  createdAt: 'c',
  updatedAt: 'u',
});

let root: Root;
const reached = vi.fn();
const pills = () => [...document.querySelectorAll<HTMLElement>('.fold')];
const press = (el: Element, key: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  act(() => void el.dispatchEvent(e));
  return e;
};

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  askDeleteFolder.mockClear();
  openWorkspaceSheet.mockClear();
  reached.mockClear();
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() =>
    root.render(
      createElement(FolderRow, {
        current: 'school',
        folder: null,
        folders: [fo('m', 'Maths'), fo('p', 'Physics')],
        openFolder: vi.fn(),
        rows: [],
      }),
    ),
  );
  document.addEventListener('keydown', reached);
});
afterEach(() => {
  document.removeEventListener('keydown', reached);
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('the pill row keys', () => {
  it('Delete on a pill asks about that folder and goes no further, so a hovered note is left alone', () => {
    pills()[0]?.focus();
    const e = press(pills()[0]!, 'Delete');
    expect(askDeleteFolder).toHaveBeenCalledWith('m');
    expect(e.defaultPrevented).toBe(true);
    expect(reached).not.toHaveBeenCalled();
  });
  it('F2 renames, arrows move along and stay inside the row', () => {
    pills()[0]?.focus();
    press(pills()[0]!, 'F2');
    expect(openWorkspaceSheet).toHaveBeenCalledWith({ kind: 'folder-rename', id: 'm' });
    press(pills()[0]!, 'ArrowRight');
    expect(document.activeElement).toBe(pills()[1]);
    expect(reached).not.toHaveBeenCalled();
  });
  it('lets a key it does not use through', () => {
    pills()[0]?.focus();
    press(pills()[0]!, 'p');
    expect(reached).toHaveBeenCalledOnce();
  });
});
