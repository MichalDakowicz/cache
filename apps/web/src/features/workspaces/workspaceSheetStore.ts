import { useSyncExternalStore } from 'react';
import type { ContentTable, DeletePlan } from '@cache/core';
import { lockState, onLeaveOpen } from '../lock/lockStore';

export type WorkspaceSheetRequest =
  /** `move`: the note or doc whose Move menu asked for it; it goes in and the view stays. */
  | { kind: 'new'; move?: { table: ContentTable; id: string } }
  | { kind: 'rename'; id: string }
  | { kind: 'delete'; id: string; count: number }
  /** `parent` null: the top of `workspace`; `move` as for a new workspace. */
  | {
      kind: 'folder-new';
      workspace: string;
      parent: string | null;
      move?: { table: ContentTable; id: string };
    }
  | { kind: 'folder-rename'; id: string }
  | { kind: 'folder-delete'; id: string; plan: DeletePlan };

export type FolderSheetRequest = Extract<WorkspaceSheetRequest, { kind: `folder-${string}` }>;
export const isFolderRequest = (r: WorkspaceSheetRequest): r is FolderSheetRequest =>
  r.kind.startsWith('folder-');

let current: WorkspaceSheetRequest | null = null;
const listeners = new Set<() => void>();

function set(next: WorkspaceSheetRequest | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}

let hosts = 0;

/**
 * The host that draws the sheets is on screen (returns the unsubscribe). Without one, or once the
 * last one has gone, no request stands: leaving Notes drops an open sheet.
 */
export function mountWorkspaceSheets(): () => void {
  hosts += 1;
  return () => {
    hosts -= 1;
    if (hosts === 0) set(null);
  };
}

/** Ignored while nothing could show it (Notes was left) or the app is locked. */
export const openWorkspaceSheet = (request: WorkspaceSheetRequest): void => {
  if (hosts > 0 && lockState().phase === 'open') set(request);
};
export const closeWorkspaceSheet = (): void => set(null);
export const peekWorkspaceSheet = (): WorkspaceSheetRequest | null => current;
onLeaveOpen(closeWorkspaceSheet);

export const useWorkspaceSheet = (): WorkspaceSheetRequest | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
  );
